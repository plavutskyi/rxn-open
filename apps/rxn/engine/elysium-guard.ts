/**
 * The stop's guard: what keeps an agent's position on Elysium bounded by its stop whatever is cancelled, killed
 * or runs out — the rules the keeper (`apps/rxn-keeper`) and the contract (`RxnMandates.sol`, code for code) hold.
 *
 * - **An order that opens takes at once** (IOC, `intentShapeProblem`): nothing of it rests, so no cancel, kill or end can
 *   take a partly filled entry off together with its stop (Hyperliquid's `normalTpsl` takes the stop with its order).
 *   A cancel of an opening's own leg is refused for the same reason (`STOP_HELD`).
 * - **A stop stays while its market holds a position** (`stopCancelProblem`): the keeper takes a stop off only when the
 *   account holds nothing on that market, read now; unread is a no.
 * - **A stop is only ever moved closer to the price** (`stopMoveCode`): higher for a long, lower for a short — the risk
 *   only goes down. Moved in one action (`stopMoveAction`, Hyperliquid's `modify` by the stop's cloid), so there is no
 *   moment without it.
 * - **The sweep after a kill or the end** (`sweepPlan`): every order of the mandate that could still open — marked as its
 *   intent, not reduce-only, not a trigger — is taken off; a stop and a way out stay. An order already partly filled gets
 *   its own reduce-only stop first (leg `02`, of its whole size, at its intent's stop now), so that a stop riding with
 *   it cannot leave with it. In v1 such an order is never one the keeper sent (IOC); it is the agent key outside the
 *   journal, or a venue that rested what was sent IOC — and the keeper does not guess why.
 * - **Before live** — an entry older than a minute is not opened (`intentAgeProblem`); a kill or a pause in the blocks
 *   not yet confirmed already holds entries back (`tailState`); every leg of Hyperliquid's answer is read, not only its
 *   envelope (`answerProblem`); a sweep that did not go waits longer each time before the next try (`sweepDueAt`).
 *
 * Pure — no fetch, no key. Relative imports only: `node --test` imports this module directly.
 */

import { cancelByCloidAction, modifyAction, orderWire, type TradeOrderWire } from "./actions.ts";
import { e8Text, elysiumCloid, intentOfCloid } from "./elysium-mandate.ts";
import type { PerpOrder, PerpPosition } from "./info.ts";
import { readAnswer } from "./intent.ts";
import { wirePrice } from "./market.ts";
import { movedStop } from "./pilot.ts";

/** The leg of the keeper's own stop for a partly filled order it takes off: after the order (`00`) and its stop (`01`). */
export const SWEEP_STOP_LEG = 2;

export type GuardCode = "STOP_HELD" | "STOP_FAR" | "UNREAD" | "TICK";

/**
 * Whether a stop may move from `from` to `to` (1e8): only closer to the price — higher for a long (an entry that bought),
 * lower for a short; never to zero. The contract's `stopMoveCode`, code for code.
 */
export function stopMoveCode(isBuy: boolean, from: bigint, to: bigint): "STOP_FAR" | null {
  if (to <= 0n) return "STOP_FAR";
  return (isBuy ? to > from : to < from) ? null : "STOP_FAR";
}

/** Why the keeper does not take a stop off on `coin` now — the account holds a position there, or its positions were not read — or null. */
export function stopCancelProblem(positions: readonly PerpPosition[] | null, coin: string | null): Readonly<{ code: GuardCode; words: string }> | null {
  if (!positions || coin === null) return { code: "UNREAD", words: "The account's positions were not read: a stop stays until they are." };
  if (positions.some((p) => p.coin === coin && p.size !== 0)) return { code: "STOP_HELD", words: `The account holds ${coin}: its stop stays; it may only move closer to the price.` };
  return null;
}

/** An intent of the journal, as the sweep needs it. */
export type SweepIntent = Readonly<{ id: bigint; asset: number; isBuy: boolean; reduceOnly: boolean; stopPx: bigint | null }>;

export type SweepKept = Readonly<{ cloid: string; coin: string; why: "stop" | "exit" }>;

export type SweepPlan = Readonly<{
  /** What could still open: taken off. */
  cancels: readonly Readonly<{ asset: number; cloid: string; coin: string; filled: number }>[];
  /** Reduce-only stops placed before the cancels: one for every order taken off that was already partly filled. */
  stops: readonly TradeOrderWire[];
  /** What stays: stops and ways out. */
  kept: readonly SweepKept[];
  /** A partly filled order taken off with no stop known for it (not an opening of the journal): named, not guessed. */
  unbounded: readonly string[];
}>;

/**
 * What a sweep takes off of a stopped or ended mandate, from the account's open orders: every order marked as one of the
 * mandate's intents that could open; a stop first for what of it has filled. `intentOf` — the journal's intent by its
 * number (null — not this mandate's); `szDecimals` — the market's lot by asset id (null — not read: no stop is built and
 * the order is named unbounded).
 */
export function sweepPlan(input: Readonly<{
  orders: readonly PerpOrder[];
  id: bigint;
  agentN: number;
  intentOf: (seq: bigint) => SweepIntent | null;
  szDecimals: (asset: number) => number | null;
}>): SweepPlan {
  const cancels: { asset: number; cloid: string; coin: string; filled: number }[] = [];
  const stops: TradeOrderWire[] = [];
  const kept: SweepKept[] = [];
  const unbounded: string[] = [];
  const resting = new Set(input.orders.map((o) => o.cloid).filter((c): c is string => c !== null));
  for (const o of input.orders) {
    const mark = intentOfCloid(o.cloid);
    const j = mark ? input.intentOf(mark.seq) : null;
    if (!mark || !j || !o.cloid || j.id !== input.id || mark.agentN !== input.agentN) continue;
    const opens = !o.reduceOnly && o.triggerPrice === null;
    if (!opens) {
      kept.push({ cloid: o.cloid, coin: o.coin, why: mark.leg !== 0 || o.triggerPrice !== null ? "stop" : "exit" });
      continue;
    }
    const filled = Math.max(0, o.originalSize - o.size);
    cancels.push({ asset: j.asset, cloid: o.cloid, coin: o.coin, filled });
    if (filled <= 0) continue;
    const decimals = input.szDecimals(j.asset);
    if (j.reduceOnly || j.stopPx === null || j.stopPx <= 0n || decimals === null) {
      unbounded.push(o.cloid);
      continue;
    }
    /* Placed by an earlier try whose cancel did not go: it stands, so it is not placed twice (a cloid is one order). */
    const own = elysiumCloid(input.agentN, mark.seq, SWEEP_STOP_LEG);
    if (resting.has(own)) continue;
    /* The stop of the whole original size: what fills between the read and the cancel is covered too — reduce-only, it never opens. */
    const long = o.side === "buy";
    const leg = movedStop({ long, stop: Number(e8Text(j.stopPx)), size: o.originalSize, szDecimals: decimals });
    stops.push(orderWire({ asset: j.asset, ...leg, cloid: own }));
  }
  return { cancels, stops, kept, unbounded };
}

/** The actions a sweep becomes, in order: its stops first, then the cancels — a cancel never goes without the stop before it. */
export function sweepActions(plan: SweepPlan): readonly Readonly<{ type: string }>[] {
  const out: Readonly<{ type: string }>[] = [];
  if (plan.stops.length) out.push({ type: "order", orders: plan.stops, grouping: "na" } as Readonly<{ type: string }>);
  if (plan.cancels.length) out.push(cancelByCloidAction(plan.cancels.map((c) => ({ asset: c.asset, cloid: c.cloid }))));
  return out;
}

/**
 * A stop moved closer, in one action: Hyperliquid's `modify` of the resting stop by its cloid — the same reduce-only
 * trigger at the new price, of the size it has now, the same cloid. Null with why when the price is off the tick or the
 * move is not closer than the stop as it rests now.
 */
export function stopMoveAction(input: Readonly<{
  asset: number;
  /** The side of the entry the stop guards: true — a long. */
  entryIsBuy: boolean;
  cloid: string;
  /** The stop as it rests on Hyperliquid now. */
  restingPx: number;
  restingSize: number;
  to: bigint;
  szDecimals: number;
}>): Readonly<{ action: Readonly<{ type: "modify" }> }> | Readonly<{ code: GuardCode; words: string }> {
  const to = e8Text(input.to);
  if (!(Number(to) > 0) || wirePrice(Number(to), input.szDecimals) !== to) return { code: "TICK", words: "The new stop is off the market's tick." };
  if (input.entryIsBuy ? Number(to) <= input.restingPx : Number(to) >= input.restingPx) return { code: "STOP_FAR", words: "The new stop is not closer to the price than the one resting: a stop only moves to less risk." };
  const leg = movedStop({ long: input.entryIsBuy, stop: Number(to), size: input.restingSize, szDecimals: input.szDecimals });
  return { action: modifyAction(input.cloid, orderWire({ asset: input.asset, ...leg, cloid: input.cloid })) };
}

/* ------------------------------------------------------------- before live -- */

/**
 * How old an intent that opens may be when the keeper acts on it, in seconds since its block: past it, the agent asked
 * for a market that is no longer there, and the entry is refused (`STALE`) — a keeper that was down, a chain that
 * stood. A way out is never refused for its age: it only lowers risk, and an IOC limit fills at its price or not at all.
 */
export const INTENT_MAX_AGE_S = 60;

/** Why an intent is too old to act on now — `STALE`, with its age — or null. `postedAtS` — its block's time (seconds). */
export function intentAgeProblem(postedAtS: bigint, nowMs: number, reduceOnly: boolean, maxAgeS: number = INTENT_MAX_AGE_S): Readonly<{ code: "STALE"; words: string }> | null {
  if (reduceOnly) return null;
  const age = Math.floor(nowMs / 1000) - Number(postedAtS);
  if (age <= maxAgeS) return null;
  return { code: "STALE", words: `Posted ${age} s ago, more than ${maxAgeS} s: an entry is not opened on a market that has moved on — the agent asks again.` };
}

/**
 * What the blocks not yet confirmed already say against an entry (`tailState`): a kill of the mandate or the registry's
 * pause there is not applied to the state — it may still be undone by a reorganisation — but no entry opens while it
 * stands. A way out still goes: neither a kill nor a pause stops one.
 */
export type TailState = Readonly<{ killed: ReadonlySet<bigint>; paused: boolean | null }>;

/** The tail's kills and its last word on the pause, from its events in order: `MandateKilled` (`id`) and `PausedSet` (`paused`). */
export function tailState(events: readonly Readonly<{ name: string; args: Readonly<Record<string, unknown>> }>[]): TailState {
  const killed = new Set<bigint>();
  let paused: boolean | null = null;
  for (const ev of events) {
    if (ev.name === "MandateKilled" && typeof ev.args.id === "bigint") killed.add(ev.args.id);
    if (ev.name === "PausedSet") paused = ev.args.paused === true;
  }
  return { killed, paused };
}

/**
 * Hyperliquid's answer to one action, as the keeper must read it: `status: "ok"` is only the envelope — each order or
 * cancel of the action answers on its own in `response.data.statuses`, and one of them may be `{ error }` while the
 * rest went (an entry filled, its stop refused). Null — every leg went; else `LEG` (some legs refused, which and why)
 * or `REFUSED` (the whole action).
 */
export function answerProblem(body: unknown): Readonly<{ code: "LEG" | "REFUSED"; words: string; refused: readonly number[] }> | null {
  const answer = readAnswer(body);
  if (answer.state !== "confirmed") return { code: "REFUSED", words: `Hyperliquid refused the action: ${answer.detail ?? "no reason given"}.`, refused: answer.legs.map((_, i) => i) };
  const refused = answer.legs.flatMap((leg, i) => (leg.kind === "error" ? [i] : []));
  if (refused.length === 0) return null;
  return { code: "LEG", words: `Hyperliquid refused ${refused.length} of the ${answer.legs.length} legs (${refused.map((i) => `#${i}`).join(", ")}): ${answer.detail ?? "no reason given"}.`, refused };
}

/**
 * When a sweep is tried again after a try that did not go (refused, a key, a failure): 5 s, then twice as long each
 * time, at most five minutes — never every step without a pause, which would spend the address's rate of
 * Hyperliquid that a way out of every other mandate also needs. A sweep whose try went is read again the next step.
 */
export const SWEEP_RETRY = { firstS: 5, maxS: 300 } as const;

/** The time (seconds) a sweep that failed `fails` times in a row, last at `lastS`, may be tried again — `lastS` itself before any failure. */
export function sweepDueAt(lastS: bigint, fails: number): bigint {
  if (fails <= 0) return lastS;
  return lastS + BigInt(Math.min(SWEEP_RETRY.maxS, SWEEP_RETRY.firstS * 2 ** Math.min(16, fails - 1)));
}
