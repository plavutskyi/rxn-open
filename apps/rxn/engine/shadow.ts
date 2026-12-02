/**
 * Shadow: a bot's run on the live market with a paper executor beside the person's real
 * account — the same template, the same mandate, the same signer's checks before every order (`pilot-sign.ts`), the same
 * journal; filled on paper (`lib/practice/book.ts`), nothing sent to Hyperliquid. The bridge between the test on history
 * and money. What of it is rules, the same wherever it runs:
 *
 * - **Go live after N days** (`shadowGate`): a shadow that ran its `SHADOW.days` — or its whole course, when that is
 *   shorter: its mandate to its end, or a plan the bot finished (`NATURAL_END`: a DCA done with its buys) — with no breach
 *   of what the signer guards (`shadowBreach`) may go live. A result is no condition: a losing shadow goes live as a
 *   winning one would, its loss shown as plainly; RXN promises no profit.
 * - **Only time it was there counts**: a time away its paper book could not play back (longer than
 *   `SHADOW.catchUpMinutes` of minute candles) is a gap — not counted, written in its journal — and a shadow that held
 *   anything over such a gap ends there (`lib/pilot/shadow.ts`, `shadowAway`). Time not brought to its paper book yet —
 *   the page just opened, its market's stream broke — counts for nothing until it is: no «Go live» meanwhile, nor once
 *   it is stopped before that time is brought. A shadow whose gaps leave its mandate too short for its days never goes
 *   live, and is told so — never promised it will.
 * - **A breach** is what the bot asked that it should never ask, or that its mandate never allows: an action of money or
 *   of another kind, an entry without its stop or past its stop line, an order of another run, a market, leverage or
 *   notional beyond the mandate; a fill left bare that could not be stopped; a run that ended refused, bare or overrun.
 *   The loss limit, the day's loss, the pace, a market off the list now, the day limit — the mandate and the engine at
 *   work — are not breaches: live they would hold the run the very same way.
 * - **Go live is the same mandate** (`goLiveDraft`): the same account, network, bot, version, parameters' hash, markets
 *   and every limit — a new run id, its span from now, the key that will sign. Unsigned: the person signs it in their
 *   wallet, as any live run (`sameTerms` holds the signed one to the shadow's terms).
 * - **A shadow's result is a simulation**: it never was a fill on Hyperliquid — an agent's passport, the arena's Live
 *   league and the bots' ranking read Hyperliquid's fills only, so it can reach none of them.
 *
 * Pure: no clock, no network, no key. Relative imports only: `node --test` imports this module directly.
 */

import { draftMandate, type MandateV2 } from "./mandate.ts";

const DAY = 86_400_000;

export const SHADOW = {
  /** Days of shadow before «Go live» — or its whole course, when that is shorter. */
  days: 7,
  /**
   * The longest time away a paper book catches up on: minute candles, of which Hyperliquid keeps the last 5,000 (about
   * 3.5 days), less a margin. Longer away, the time is a gap.
   */
  catchUpMinutes: 4_900,
} as const;

/** The ends of a run's own course, not cut short: a plan the bot finished, a mandate run to its end. */
export const NATURAL_END: ReadonlySet<string> = new Set(["DONE", "EXPIRED"]);

/** A line of a run's journal, as the gate reads it. */
export type ShadowLine = Readonly<{ what: string; detail: Readonly<Record<string, string | number | null>> }>;

/** What kind of breach a line is: money or another kind of action, the stop, another's order, the mandate's limits, a bare fill, the run's end. */
export type ShadowBreach = "NEVER" | "ACTION" | "STOP" | "NOT_OWN" | "LIMIT" | "BARE_FILL" | "END";

/** The mandate's own course and the engine's conditions now: they hold a run live too, so they are no breach. */
const MANDATE_COURSE: ReadonlySet<string> = new Set(["LOSS", "DAILY", "PACE", "ENDED", "REVOKED", "FUTURE"]);
/** The run's codes that are a bot asking for what is not its own: anything else of the run is a condition now. */
const RUN_BREACH: ReadonlySet<string> = new Set(["NOT_OWN", "NO_RUN"]);
/** Ends that are a breach: refused, a fill left bare, another executor or an order not the run's on its market. */
const END_BREACH: ReadonlySet<string> = new Set(["REFUSED", "GUARD", "ELSEWHERE", "OUTSIDE"]);

/** Whether a journal line is a breach, and of what — or null. */
export function shadowBreach(line: ShadowLine): ShadowBreach | null {
  const layer = String(line.detail.layer ?? "");
  const code = String(line.detail.code ?? "");
  if (line.what === "refused") {
    if (layer === "NEVER") return "NEVER";
    if (layer === "ACTION") return "ACTION";
    if (layer === "GUARD") return "STOP";
    if (layer === "RUN") return RUN_BREACH.has(code) ? "NOT_OWN" : null;
    if (layer === "MANDATE") return MANDATE_COURSE.has(code) ? null : "LIMIT";
    return null;
  }
  if (line.what === "guard_failed") return "BARE_FILL";
  if (line.what === "end" && END_BREACH.has(String(line.detail.why ?? ""))) return "END";
  return null;
}

export type ShadowGate = Readonly<{
  ready: boolean;
  /** How long the shadow ran within its mandate, its gaps left out, and how long it must. */
  heldMs: number;
  needMs: number;
  /** It ran its whole course: a natural end (`NATURAL_END`) with no gap — what it must run is what it ran. */
  whole: boolean;
  /** Its breaches, by kind, as they came. */
  breaches: readonly ShadowBreach[];
  /**
   * Why it may not go live: a breach; its days its gaps took, which it can no longer make up before its mandate ends
   * (`SHORT` — never, whatever it does now); time its paper book has not followed yet (`PENDING` — the page just opened,
   * or its market's stream broke, and it may have been stopped since: not until that time is brought to it); its time
   * still to run, or stopped before it ran it (`TIME`). Null — it may.
   */
  why: "BREACH" | "SHORT" | "PENDING" | "TIME" | null;
}>;

/**
 * Whether a shadow may go live: it ran `SHADOW.days` — or its whole course, when that ends sooner: its mandate to its end,
 * or a plan the bot finished (a DCA done with its buys ends before its mandate does) — and not one breach. Time away it
 * could not play back (`awayMs`) is not counted, and a course with such a gap is not whole: a shadow whose gaps leave its
 * mandate too short for its days never goes live, and says so (`SHORT`). Time its paper book has not followed yet — from
 * `followedTo` on, when given — is neither counted nor taken for granted: until it is brought to the book (played back,
 * or found a gap) the shadow is not ready, whatever its days said before (`PENDING`). A stop does not end that wait: a
 * shadow stopped at a moment its paper book had not followed to yet still waits for the time up to its end. A shadow
 * stopped early — by hand, by its stop line, by its loss limit, by a gap — is not ready; its time does not go on while it
 * is stopped.
 */
export function shadowGate(input: Readonly<{ mandate: MandateV2; startedAt: number; endedAt: number | null; end?: string | null; awayMs?: number; followedTo?: number | null; breaches: readonly ShadowBreach[]; now: number }>): ShadowGate {
  const end = Math.min(input.endedAt ?? input.now, input.now, input.mandate.validUntil);
  const followedTo = input.followedTo ?? null;
  /* Running, any time not followed waits; stopped, only the time before its end does — what came after it is not its own. */
  const pending = followedTo !== null && (input.endedAt === null || followedTo < end);
  const until = pending ? Math.min(end, followedTo) : end;
  const away = Math.max(0, input.awayMs ?? 0);
  const heldMs = Math.max(0, until - input.startedAt - away);
  const whole = input.endedAt !== null && NATURAL_END.has(String(input.end ?? "")) && away === 0;
  const needMs = whole ? Math.min(heldMs, SHADOW.days * DAY) : Math.max(0, Math.min(SHADOW.days * DAY, input.mandate.validUntil - input.startedAt));
  /* The most it can hold: to its end, or to its mandate's — its gaps left out. A gap only grows, so short now is short for good. */
  const reachMs = Math.min(input.endedAt ?? input.mandate.validUntil, input.mandate.validUntil) - input.startedAt - away;
  const done = heldMs >= needMs && needMs > 0;
  const why = input.breaches.length > 0 ? "BREACH" : away > 0 && reachMs < needMs ? "SHORT" : pending ? "PENDING" : done ? null : "TIME";
  return { ready: why === null, heldMs, needMs, whole, breaches: input.breaches, why };
}

/** The terms a live run keeps from its shadow: everything but the run's id, its time, its key and the chain it is signed on. */
export const SHADOW_TERMS = ["account", "network", "strategy", "maxLossUsd", "stopLine", "riskPerTradeUsd", "dailyLossUsd", "maxNotionalUsd", "maxLeverage", "leverageConfirmed", "markets", "ordersPerHour"] as const;

/** The terms a mandate does not keep from its shadow's; empty — the same mandate. */
export function sameTerms(shadow: MandateV2, live: MandateV2): readonly string[] {
  const out: string[] = [];
  for (const k of SHADOW_TERMS) {
    const a = shadow[k];
    const b = live[k];
    const same =
      k === "strategy"
        ? shadow.strategy.id === live.strategy.id && shadow.strategy.version === live.strategy.version && shadow.strategy.paramsHash === live.strategy.paramsHash
        : k === "markets"
          ? shadow.markets.length === live.markets.length && shadow.markets.every((c, i) => c === live.markets[i])
          : k === "account"
            ? String(a).toLowerCase() === String(b).toLowerCase()
            : a === b;
    if (!same) out.push(k);
  }
  return out;
}

/**
 * «Go live»: the shadow's mandate drawn up again for money — its terms as they were, a new run's id, as long as the
 * shadow's from now (never past the key), for the key that will sign. Unsigned: nothing signs it but the person, in their
 * wallet.
 */
export function goLiveDraft(shadow: MandateV2, input: Readonly<{ runId: string; agent: string; keyValidUntil: number; chainId: number; now: number }>): MandateV2 {
  const span = Math.max(1, shadow.validUntil - shadow.issuedAt);
  return draftMandate({
    account: shadow.account,
    agent: input.agent,
    network: shadow.network,
    chainId: input.chainId,
    runId: input.runId,
    strategy: shadow.strategy,
    maxLossUsd: shadow.maxLossUsd,
    stopLine: shadow.stopLine,
    markets: shadow.markets,
    now: input.now,
    keyValidUntil: input.keyValidUntil,
    riskPerTradeUsd: shadow.riskPerTradeUsd,
    dailyLossUsd: shadow.dailyLossUsd,
    maxNotionalUsd: shadow.maxNotionalUsd,
    maxLeverage: shadow.maxLeverage,
    leverageConfirmed: shadow.leverageConfirmed,
    ordersPerHour: shadow.ordersPerHour,
    validUntil: input.now + span,
  });
}
