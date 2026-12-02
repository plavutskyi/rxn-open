/**
 * The autopilot's signer (invariants): the one place an action of
 * a bot becomes a signature — and the check the engine makes right before it, every time, whatever asked for it (the
 * bot's step, «Stop all», a page that went wrong). Hyperliquid does not hold a bot's limits; this does.
 *
 * In order, for every action:
 * 1. **`NEVER`** (`allow.ts`) — money moving, approvals, accounts, the timed cancel-all: refused by name, whatever
 *    else is said.
 * 2. **`botActionProblem`** (`bot-sign.ts`) — one of the six trading actions a bot signs, in the shape the key takes.
 * 3. **The run's markets** — an order, a change, a leverage only on the run's own markets: a bot never touches the
 *    person's other positions. A cancel only of an order of a bot (its tag) or one the run placed (its oid). **One action
 *    — one dex, one builder rate**: an `order` whose orders stand on two dexes, or carry two of RXN's
 *    rates — 0.5 bps in growth mode, 1 bp post-only, 2 bps taking (`bot-rates.ts`) — is refused: two legs go as two
 *    actions. Each limit is rated by its own kind, a stop by the orders it goes with (its entry's); **the builder fee
 *    `f` the action names is that rate**, never another.
 * 4. **A way out goes** — a reduce-only order, a cancel, a stop moved, margin added: never stopped by the loss
 *    limit, the day, the pace, the switch or a market's facts. But **a held position keeps its stop**: while it is open, a
 *    stop is only ever moved closer (a long's up, a short's down) and never below the position's size, and a stop is
 *    cancelled only when the stops left still cover the position (`held`). **Earnings Guard's closes are its work, not a
 *    way out** of a risk it took — the position is the person's: each keeps to the Guard's band, within 0.5 % of the mark
 *    read now (`guardLimitHeld`), the fee being the taker's rate above; an unread mark — nothing closes.
 * 5. For an order that opens:
 *    - the run may open now (the switch on, the run running, this executor holding it);
 *    - **this executor may run this bot on this market** (`hostProblem`): a bot that needs a live executor never from a
 *      tab, a HIP-3 market never from a tab — whatever the page that started it said;
 *    - **`marketRefusal`** (`allow.ts`) on the market's facts read now — an unread market is refused, never
 *      guessed;
 *    - **a stop at the fill**: its stop leg in the same action (`normalTpsl`), reduce-only, of the whole size, on
 *      the losing side — and never beyond the run's stop line;
 *    - **the mandate** (`orderProblem`) — the run's markets, leverage, pace, the day's loss, its loss limit and what
 *      it may hold, each order of the action counted on top of the ones before it.
 *
 * A refusal throws `PilotRefused` out of the signing call: nothing is signed, nothing is sent, and the executor writes the
 * refusal in the run's journal and stops the action.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { NEVER, botActionsOf, dexOf, marketRefusal, type MarketFacts } from "./allow.ts";
import { botKindOf, botTenths } from "./bot-rates.ts";
import { botActionProblem } from "./bot-sign.ts";
import { guardLimitHeld } from "./bots/earnings-guard.ts";
import { RYNTRA_PERP_FEE_TENTHS_BPS } from "./market.ts";
import { BOT_RULES, orderProblem, type BotOrder, type MandateV2, type Revoked, type RunUsage, type Venue } from "./mandate.ts";
import { hostProblem, taggedWith, toStopUsd, type PilotHost } from "./pilot.ts";
import type { HlSignature, L1Action } from "./signing.ts";

/** Which check refused: money (`NEVER`), the action's kind or shape, the market, the run, the stop at the fill, the mandate. */
export type PilotLayer = "NEVER" | "ACTION" | "MARKET" | "RUN" | "GUARD" | "MANDATE";
export type PilotRefusal = Readonly<{ layer: PilotLayer; code: string; words: string }>;

/**
 * A market the signer knows; `growth` — in growth mode on its HIP-3 dex (RXN's 0.5 bps), when read; `mark` and
 * `szDecimals` — its mark now and its lot, what a close of Earnings Guard is held to (unread — it does not close).
 */
export type PilotGateMarket = Readonly<{ asset: number; coin: string; facts: MarketFacts | null; growth?: boolean; mark?: number | null; szDecimals?: number }>;

/** A run as its signer reads it right before a signature. */
export type PilotGateRun = Readonly<{
  mandate: MandateV2;
  usage: RunUsage;
  revoked: Revoked;
  /** The network, the key and the chain that sign: a mandate for another is refused. */
  venue: Venue;
  /** The leverage the run's market stands at on Hyperliquid now (isolated); null — not read, or not isolated: nothing opens. */
  leverage: number | null;
  /** The fee of an exit at the stop, as a fraction. */
  exitRate: number;
  /** The switch is on, the run runs and this executor holds it: false — nothing opens, a way out still goes. */
  opens: boolean;
  /**
   * A copy's own rate («Follow»), tenths of a bp: the one its signed parameters name (`follow.ts`, set by
   * configuration), the builder fee of its every order in place of a bot's (`bot-rates.ts`) — never above the 5 bps the
   * person approved once. Absent — a bot's rates.
   */
  rateTenths?: number;
}>;

export type PilotGate = Readonly<{
  now: number;
  /** Where this executor runs: what a bot and a market are held to (`hostProblem`). */
  host: PilotHost;
  /**
   * A shadow's gate: its orders go on paper — a DCA or a Trend may open from a tab there (`PAPER_HOSTS`). A paper
   * gate never signs: the signing call refuses it outright (`gatedSign`, `PAPER_GATE` — apart from the shadow's own `PAPER`,
   * its paper book not opening), so a shadow's word never opens real money.
   */
  paper?: true;
  /** The markets the signer knows: a run's own, or every bot's market for «Stop all». */
  markets: readonly PilotGateMarket[];
  /** The run whose action this is; null — an action of no run («Stop all»): a way out only. */
  run: PilotGateRun | null;
  /** Whose orders it may cancel or change by cloid: the bots' tags. */
  tags: readonly string[];
  /** Orders the run placed, by Hyperliquid's id (a stop leg whose cloid Hyperliquid did not keep). */
  ownOids: ReadonlySet<number>;
  /** RXN's builder: the only one an order may name. */
  builder: string | null;
  /** What each bot market holds on Hyperliquid now and the stops resting there, by coin — what a stop's change is held to. */
  held?: ReadonlyMap<string, HeldMarket>;
}>;

/** A reduce-only trigger resting on a held market; `tpsl` — what Hyperliquid names it: only a stop (`sl`) covers a position. */
export type HeldStop = Readonly<{ oid: number; cloid: string | null; triggerPx: number | null; size: number; isBuy: boolean; tpsl?: "sl" | "tp" | null }>;
export type HeldMarket = Readonly<{ coins: number; stops: readonly HeldStop[] }>;

type WireOrder = Readonly<{ a: number; b: boolean; p: string; s: string; r: boolean; t: Readonly<{ limit?: Readonly<{ tif: string }>; trigger?: Readonly<{ isMarket: boolean; triggerPx: string; tpsl: string }> }>; c?: string }>;

const no = (layer: PilotLayer, code: string, words: string): PilotRefusal => ({ layer, code, words });

/** Why the autopilot's signer will not sign this action now — or null when it may. */
export function pilotSignProblem(action: L1Action, gate: PilotGate): PilotRefusal | null {
  const type = String((action as { type?: unknown } | null | undefined)?.type);
  if ((NEVER as readonly string[]).includes(type)) return no("NEVER", "NEVER", `The autopilot’s key never signs «${type}»: it never moves money.`);
  const shape = botActionProblem(action);
  if (shape) return no("ACTION", "ACTION", shape);
  /* A run signs only its bot's own actions: a copy never `modify` (`allow.ts`, `COPY_ACTIONS`). */
  const bot = gate.run?.mandate.strategy.id;
  if (bot && !(botActionsOf(bot) as readonly string[]).includes(type)) return no("ACTION", "ACTION", `A ${bot} run never signs «${type}».`);
  const a = action as unknown as Readonly<Record<string, unknown>>;
  switch (type) {
    case "order":
      return ordersProblem(a.orders as readonly WireOrder[], String(a.grouping), a.builder as Readonly<{ b: string }> | undefined, gate);
    case "cancel": {
      const cancels = a.cancels as readonly Readonly<{ o: number }>[];
      if (!cancels.every((c) => gate.ownOids.has(c.o))) return no("RUN", "NOT_OWN", "A bot cancels only its own orders.");
      return stopsKept(gate, (s) => cancels.some((c) => c.o === s.oid));
    }
    case "cancelByCloid": {
      const cancels = a.cancels as readonly Readonly<{ cloid: string }>[];
      if (!cancels.every((c) => taggedWith(c.cloid, gate.tags))) return no("RUN", "NOT_OWN", "A bot cancels only its own orders.");
      return stopsKept(gate, (s) => s.cloid !== null && cancels.some((c) => c.cloid.toLowerCase() === s.cloid!.toLowerCase()));
    }
    case "modify": {
      const target = a.oid;
      const own = typeof target === "number" ? gate.ownOids.has(target) : taggedWith(target, gate.tags);
      if (!own) return no("RUN", "NOT_OWN", "A bot changes only its own orders.");
      const order = a.order as WireOrder;
      const market = marketOf(gate, order.a);
      if ("layer" in market) return market;
      /* Only a stop that reduces is moved: an entry is cancelled and placed again, through every check. */
      if (!(order.r === true && order.t.trigger)) return no("MANDATE", "MODIFY_OPENS", "A bot moves only its stops; an entry goes again, checked again.");
      return stopMove(gate, market.coin, target as number | string, order);
    }
    case "updateLeverage": {
      const market = marketOf(gate, a.asset as number);
      if (typeof market === "object" && "layer" in market) return market;
      if (a.isCross !== false) return no("MANDATE", "CROSS", "A bot trades isolated: its position can lose no more than its margin.");
      const max = gate.run?.mandate.maxLeverage ?? 1;
      return Number.isInteger(a.leverage) && (a.leverage as number) >= 1 && (a.leverage as number) <= max ? null : no("MANDATE", "LEVERAGE", `Leverage ${String(a.leverage)}× is above the run’s ${max}×.`);
    }
    case "updateIsolatedMargin": {
      const market = marketOf(gate, a.asset as number);
      if (typeof market === "object" && "layer" in market) return market;
      /* More margin only moves a liquidation away; taking it out never goes from a bot. */
      return typeof a.ntli === "number" && a.ntli > 0 ? null : no("MANDATE", "MARGIN_OUT", "A bot only adds margin, never takes it out.");
    }
  }
  return no("ACTION", "ACTION", `A bot never signs «${type}».`);
}

/**
 * While a position is held, the stops left after a cancel still cover it — or the cancel does not go. A take-profit
 * left covers nothing. With nothing held, a stop goes: left there, it would sell what the person opens by hand.
 */
function stopsKept(gate: PilotGate, cancelled: (stop: HeldStop) => boolean): PilotRefusal | null {
  for (const [coin, market] of gate.held ?? []) {
    const held = Math.abs(market.coins);
    if (!(held > 0)) continue;
    const going = market.stops.filter(cancelled);
    if (going.length === 0) continue;
    const left = market.stops.filter((s) => !cancelled(s) && s.tpsl === "sl" && s.isBuy === market.coins < 0).reduce((sum, s) => sum + s.size, 0);
    if (left + 1e-12 < held) return no("GUARD", "STOP_HELD", `${coin} holds a position: its stop stays until it is closed.`);
  }
  return null;
}

/** A stop moved while its position is held: only closer, on the right side, never smaller than the position. */
function stopMove(gate: PilotGate, coin: string, target: number | string, order: WireOrder): PilotRefusal | null {
  const market = gate.held?.get(coin);
  const held = market ? Math.abs(market.coins) : 0;
  if (!market || !(held > 0)) return null;
  const old = market.stops.find((s) => (typeof target === "number" ? s.oid === target : s.cloid?.toLowerCase() === String(target).toLowerCase()));
  if (!old || old.triggerPx === null) return no("GUARD", "STOP_UNKNOWN", "A stop of a held position moves only once Hyperliquid has shown where it stands.");
  const long = market.coins > 0;
  const px = Number(order.t.trigger!.triggerPx);
  if (order.b === long) return no("GUARD", "STOP_SIDE", "A position's stop sells a long and buys a short.");
  if (Number(order.s) + 1e-12 < held) return no("GUARD", "STOP_SIZE", "A position's stop covers all of it.");
  if (long ? px < old.triggerPx - 1e-12 : px > old.triggerPx + 1e-12) return no("GUARD", "STOP_LOOSER", "A held position's stop only ever moves closer.");
  return null;
}

/** The market of an asset index, if it is one the signer knows and the run's own. */
function marketOf(gate: PilotGate, asset: number): PilotGateMarket | PilotRefusal {
  const market = gate.markets.find((m) => m.asset === asset);
  if (!market) return no("MARKET", "UNKNOWN", "The signer does not know this market.");
  if (gate.run && !gate.run.mandate.markets.includes(market.coin)) return no("MANDATE", "MARKET", `${market.coin} is not this run’s market.`);
  return market;
}

/**
 * RXN's rates the orders of an action carry, tenths of a bp: each limit by its own kind on its market (`bot-rates.ts`); a
 * trigger — a stop, paid only if it fires — rides at the rate of the orders it goes with (its entry's, in `normalTpsl`),
 * and triggers alone at the taker's. Orders on markets the signer does not know are left to `marketOf`.
 */
function actionTenths(orders: readonly WireOrder[], markets: readonly PilotGateMarket[]): ReadonlySet<number> {
  const known = orders.flatMap((o) => {
    const m = markets.find((x) => x.asset === o.a);
    return m ? [{ o, m }] : [];
  });
  const limits = known.filter(({ o }) => !o.t.trigger);
  return new Set((limits.length > 0 ? limits : known).map(({ o, m }) => botTenths(botKindOf(o.t), m.growth === true)));
}

function ordersProblem(orders: readonly WireOrder[], grouping: string, builder: Readonly<{ b: string; f?: unknown }> | undefined, gate: PilotGate): PilotRefusal | null {
  if (grouping !== "na" && grouping !== "normalTpsl") return no("ACTION", "GROUPING", "A bot’s stops go with its own entries, never on a whole position.");
  if (builder && (!gate.builder || builder.b.toLowerCase() !== gate.builder.toLowerCase())) return no("ACTION", "BUILDER", "An order names RXN’s builder or none.");
  /* One action, one dex and one builder rate: Hyperliquid's own perps are a dex of their own here. */
  const known = orders.map((o) => gate.markets.find((m) => m.asset === o.a)).filter((m): m is PilotGateMarket => m !== undefined);
  if (new Set(known.map((m) => dexOf(m.coin))).size > 1) return no("ACTION", "DEX_MIXED", "One action trades one dex: legs on two dexes go as two actions.");
  const tenths = actionTenths(orders, gate.markets);
  if (tenths.size > 1) return no("ACTION", "RATE_MIXED", "One action carries one builder rate: an order that rests (1 bp), one that takes (2 bps) and one in growth mode (0.5 bps) go as separate actions.");
  /* The builder's fee is RXN's rate on these orders — never another, never more; a copy's, the rate it was signed at. */
  const own = gate.run?.rateTenths;
  if (own !== undefined && !(Number.isInteger(own) && own >= 0 && own <= RYNTRA_PERP_FEE_TENTHS_BPS)) return no("ACTION", "RATE", `A copy’s rate is 0 to ${RYNTRA_PERP_FEE_TENTHS_BPS} tenths of a bp, as the person approved; this one names ${String(own)}.`);
  const rate = own ?? [...tenths][0];
  if (builder && rate !== undefined && builder.f !== rate) return no("ACTION", "RATE", `RXN’s rate on these orders is ${rate} tenths of a bp; the action names ${String(builder.f)}.`);
  let usage = gate.run?.usage ?? null;
  for (let i = 0; i < orders.length; i += 1) {
    const o = orders[i]!;
    const market = marketOf(gate, o.a);
    if ("layer" in market) return market;
    const run = gate.run;
    if (o.r === true) {
      /* Earnings Guard's close is its work, on the person's own position: within its band of the mark now. */
      if (run && BOT_RULES[run.mandate.strategy.id]?.reduceOnly && !o.t.trigger) {
        const band = guardCloseProblem(o, market);
        if (band) return band;
      }
      /* A way out — it only reduces: never stopped. */
      continue;
    }
    if (!run || !usage) return no("RUN", "NO_RUN", "Nothing opens outside a run.");
    if (o.t.trigger) return no("ACTION", "TRIGGER_OPENS", "An entry rests as a limit or goes at the market, never as a trigger.");
    if (!run.opens) return no("RUN", "STOPPED", "This run opens nothing now: it is stopped, the switch is off, another executor holds it, or its position changed and its fills are being read.");
    if (hostProblem(run.mandate.strategy.id, gate.host, [market.coin], gate.paper ? "paper" : "live")) return no("RUN", "HOST", `This bot does not open on ${market.coin} from here: it needs an executor that lives on with the page closed (the RXN desktop app).`);
    if (run.leverage === null) return no("RUN", "LEVERAGE_UNREAD", "The market's leverage on Hyperliquid was not read, or it is not isolated: nothing opens.");
    if (!market.facts) return no("MARKET", "UNREAD", `${market.coin} was not read: nothing opens on a market not read now.`);
    const refusal = marketRefusal(market.facts);
    if (refusal) return no("MARKET", refusal, `${market.coin} is off the bots’ list now (${refusal}).`);
    /* The stop at the fill: its leg in this action, reduce-only, the whole size, the other side. */
    const leg = grouping === "normalTpsl" ? orders.find((x, j) => j !== i && x.a === o.a && x.r === true && x.t.trigger?.tpsl === "sl" && x.b !== o.b && Number(x.s) >= Number(o.s)) : undefined;
    const stop = leg ? Number(leg.t.trigger!.triggerPx) : Number.NaN;
    if (!(stop > 0)) return no("GUARD", "NO_STOP", "An entry goes with its stop in the same action, so the stop stands on Hyperliquid the moment it fills.");
    const m = run.mandate;
    if (m.stopLine !== null && (o.b ? stop < m.stopLine - 1e-12 : stop > m.stopLine + 1e-12)) return no("GUARD", "STOP_BEYOND_LINE", "An entry’s stop is never beyond the run’s stop line.");
    const order: BotOrder = { coin: market.coin, side: o.b ? "buy" : "sell", price: Number(o.p), size: Number(o.s), leverage: run.leverage!, reduces: false, stop, exitRate: run.exitRate };
    const problem = orderProblem(m, order, usage, gate.now, run.revoked, run.venue);
    if (problem) return no("MANDATE", problem.code, problem.words);
    /* The next order of the action is counted on top of this one. */
    usage = { ...usage, openRiskUsd: usage.openRiskUsd + toStopUsd(order.price, stop, order.size, run.exitRate), heldNotionalUsd: usage.heldNotionalUsd + order.price * order.size, opensLastHour: usage.opensLastHour + 1 };
  }
  return null;
}

/** A close of Earnings Guard past its band — or on a market whose mark or lot was not read: refused. */
function guardCloseProblem(o: WireOrder, market: PilotGateMarket): PilotRefusal | null {
  const mark = market.mark ?? null;
  if (mark === null || !(mark > 0) || typeof market.szDecimals !== "number") return no("MARKET", "MARK_UNREAD", `${market.coin}’s mark was not read: Earnings Guard closes nothing it cannot hold to its band.`);
  return guardLimitHeld({ isBuy: o.b, price: Number(o.p), mark, szDecimals: market.szDecimals }) ? null : no("GUARD", "BAND", "Earnings Guard closes within 0.5 % of the mark: this close reaches further.");
}

/** A signature the autopilot's signer refused: nothing was signed. */
export class PilotRefused extends Error {
  readonly refusal: PilotRefusal;
  constructor(refusal: PilotRefusal) {
    super(refusal.words);
    this.name = "PilotRefused";
    this.refusal = refusal;
  }
}

export type PilotSign = (action: L1Action, expiresAfter: number | null) => Promise<Readonly<{ nonce: number; signature: HlSignature }>>;

/**
 * The signing call of the autopilot's trade tools: the gate is read fresh at each signature — the run's usage, the switch,
 * the market's facts now — and checked before the key is touched; a refusal throws and is told to `refused`. No gate —
 * nothing signs.
 */
export function gatedSign(sign: PilotSign, gate: (action: L1Action) => PilotGate | null, refused?: (refusal: PilotRefusal, action: L1Action) => void): PilotSign {
  return async (action, expiresAfter) => {
    const now = gate(action);
    /* A shadow's gate opens paper, never a signature: whatever the action, nothing signs under it. */
    const refusal = !now ? no("RUN", "NO_GATE", "Nothing signs without the autopilot’s word.") : now.paper ? no("RUN", "PAPER_GATE", "A shadow’s gate signs nothing: shadow trades on paper.") : pilotSignProblem(action, now);
    if (refusal) {
      refused?.(refusal, action);
      throw new PilotRefused(refusal);
    }
    return sign(action, expiresAfter);
  };
}
