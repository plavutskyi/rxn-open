/**
 * The algorithm journal: one page for each run of an algorithm or a bot — Chase, Scale, a grid, a TWAP, the
 * practice bots — its plan beside its fact.
 *
 * **The plan** is what the run set out to do at its start: the size, the worst price it may fill at, the middle of the
 * book then, and the full price the ticket counts for it (`lib/trading/full-price.ts`; a chase at its worst price, a TWAP
 * as a market order done whole now), in basis points of the size at that middle — kept on the device the moment it
 * starts, as a receipt's promise is (`engine/receipt.ts`).
 *
 * **The fact** is the fills alone: those of the run's child orders, each found by its id — the `cloid` it went with on
 * Hyperliquid, a practice order's key, a TWAP's id — their size, their average against the middle at the start, the share
 * that rested as a maker and the share that took, Hyperliquid's fee and RXN's, to the cent.
 *
 * **The check** sets the child orders' fills beside what the venue itself marks as the run's: the fills whose `cloid`
 * carries the algorithm's tag on that market while the run held it (`lib/algo-tags.ts`), a TWAP's slices by its id, in
 * practice every fill on the run's market while it ran (the market is the run's own then). They are equal, or the page
 * says by how much they are not. A bot that names no orders is checked against its own count of fills and fees.
 *
 * **Interrupted** is said, never «done»: a run that lives in the page (a chase, a live grid, practice's Chase and TWAP)
 * says it is alive every few seconds; one not heard of for longer was cut off by the page closing, and the device says so
 * when the page comes back. Hyperliquid's own TWAP and a scale's ladder live on the venue: a page closed stops neither.
 *
 * Pure: no clock, no network, no store. Relative imports only: `node --test` imports this module directly.
 */

import { factOf, type ReceiptFact, type ReceiptFill } from "./receipt.ts";

export type RunKind = "chase" | "scale" | "grid" | "twap" | "dca" | "trend";
export const RUN_KINDS: readonly RunKind[] = ["chase", "scale", "grid", "twap", "dca", "trend"];
export type RunPlace = "live" | "practice";
/** `interrupted` — the page that drove it closed while it ran: not done, whatever its last order did after. */
export type RunState = "running" | "paused" | "done" | "stopped" | "interrupted";

/** A run in the page says it is alive this often… */
export const RUN_ALIVE_MS = 5_000;
/** …and one not heard of this long was cut off: the page that drove it closed. */
export const RUN_LOST_MS = 30_000;
/** The runs a device keeps: the newest this many, none older than this many days. */
export const RUNS_KEPT = 200;
export const RUN_DAYS = 90;
/** Child orders a run keeps: a chase moves 120 times at most, a TWAP of a day has 2 880 slices — the newest stay. */
export const CHILDREN_KEPT = 400;
const DAY_MS = 86_400_000;

/** The full price the ticket counts for the run at its start, basis points of the size at the middle then. */
export type RunEstimate = Readonly<{
  /** The average fill it counts; the share it expects to take from the book (the rest rests). */
  average: number;
  taken: number;
  slippageBps: number;
  exchangeBps: number;
  rxnBps: number;
}>;

export type RunPlan = Readonly<{
  /** Coins in all; null while not known (a chase until its first order is answered) or never named (a bot). */
  coins: number | null;
  /** Dollars in all as asked — a TWAP's total, a bot's budget; null — asked in coins. */
  usd: number | null;
  /** The worst price it may fill at: a chase's cap, a scale's farthest rung; null — none named. */
  worst: number | null;
  /** The middle of the book at the start; null — no book then. */
  mid: number | null;
  /** A TWAP's minutes; null — none. */
  minutes: number | null;
  /** When a chase takes what is left at the market, ms after its start; null — never. */
  takeAfterMs: number | null;
  /** Orders it means to place at once: a scale's rungs, a grid's lines; null — one at a time. */
  rungs: number | null;
  /** Null — the ticket showed no full price (no book, too thin) or counts none for it (a bot). */
  estimate: RunEstimate | null;
}>;

/** One child order: its id on the venue, when it went, its price, how it met the book. */
export type RunChild = Readonly<{ id: string; at: number; price: number | null; coins: number | null; how: "rest" | "take" }>;

export type AlgoRun = Readonly<{
  v: 1;
  /** The run's own id on this device. */
  id: string;
  kind: RunKind;
  place: RunPlace;
  /** The Hyperliquid account, lower case; null in practice. */
  account: string | null;
  coin: string;
  /** Null — both ways (a bot). */
  side: "long" | "short" | null;
  /** ms: the start. */
  at: number;
  plan: RunPlan;
  children: readonly RunChild[];
  /**
   * What the venue marks as the run's: `cloid:<prefix>` — fills whose `cloid` starts so, on its market, until the next run
   * of its kind there; `key:<id>` — one order's fills (a TWAP's `twap:<coin>:<id>`); `market:<coin>` — every fill on the
   * market while it ran (practice). Null — its children alone.
   */
  tag: string | null;
  /** Lives in the page: closed, it stops. */
  page: boolean;
  state: RunState;
  endedAt: number | null;
  /** ms: when the page driving it last said it was alive. */
  alive: number;
  /** How many times a page closing cut it off. */
  interruptions: number;
  /** Why it ended, the algorithm's own code (`DONE`, `HAND`, `MOVES`…); null — not ended, or not said. */
  end: string | null;
  /** The algorithm's own last line, as it said it then (a chase's «Stopped: …»); null — none. */
  words: string | null;
  /** What the algorithm counted itself: coins filled, its fills, its fees (a bot's); null — nothing counted. */
  own: Readonly<{ coins: number | null; fills: number | null; fees: number | null }> | null;
}>;

/* ------------------------------------------------------------- the records -- */

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const positive = (v: unknown): v is number => finite(v) && v > 0;
const orNull = (v: unknown, ok: (x: unknown) => boolean): boolean => v === null || ok(v);
const share = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;
const ID = /^[\w:|~.#-]{1,120}$/;
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,31}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const TAG = /^(cloid:0x[0-9a-f]{2,32}|key:[\w:|~.#-]{1,120}|market:[A-Za-z0-9][A-Za-z0-9._:-]{0,31})$/;
const END = /^[A-Z_]{1,24}$/;
/** A line as the page said it: printable, one line, not long. */
const WORDS = /^[^\u0000-\u001f\u007f]{1,400}$/u;
const STATES: readonly RunState[] = ["running", "paused", "done", "stopped", "interrupted"];

function estimateOf(raw: unknown): RunEstimate | null | undefined {
  if (raw === null) return null;
  const e = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!e || !positive(e.average) || !share(e.taken) || !finite(e.slippageBps) || !finite(e.exchangeBps) || !finite(e.rxnBps) || e.rxnBps < 0) return undefined;
  return { average: e.average, taken: e.taken, slippageBps: e.slippageBps, exchangeBps: e.exchangeBps, rxnBps: e.rxnBps };
}

function planOf(raw: unknown): RunPlan | null {
  const p = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!p) return null;
  if (![p.coins, p.usd, p.worst, p.mid, p.minutes, p.takeAfterMs, p.rungs].every((v) => orNull(v, positive))) return null;
  const estimate = estimateOf(p.estimate);
  if (estimate === undefined) return null;
  return { coins: p.coins as number | null, usd: p.usd as number | null, worst: p.worst as number | null, mid: p.mid as number | null, minutes: p.minutes as number | null, takeAfterMs: p.takeAfterMs as number | null, rungs: p.rungs as number | null, estimate };
}

function childOf(raw: unknown): RunChild | null {
  const c = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!c || typeof c.id !== "string" || !ID.test(c.id) || !positive(c.at) || !orNull(c.price, positive) || !orNull(c.coins, positive) || (c.how !== "rest" && c.how !== "take")) return null;
  return { id: c.id, at: c.at, price: c.price as number | null, coins: c.coins as number | null, how: c.how };
}

/** A run read back from the device: a damaged or foreign record is dropped, never trusted. */
export function runOf(raw: unknown): AlgoRun | null {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!r || r.v !== 1 || typeof r.id !== "string" || !ID.test(r.id)) return null;
  if (!RUN_KINDS.includes(r.kind as RunKind) || (r.place !== "live" && r.place !== "practice")) return null;
  if (!(r.account === null || (typeof r.account === "string" && ADDRESS.test(r.account)))) return null;
  if ((r.place === "live") !== (r.account !== null)) return null;
  if (typeof r.coin !== "string" || !COIN.test(r.coin) || !(r.side === null || r.side === "long" || r.side === "short")) return null;
  if (!positive(r.at) || !positive(r.alive) || !orNull(r.endedAt, positive) || !finite(r.interruptions) || r.interruptions < 0) return null;
  if (!STATES.includes(r.state as RunState) || typeof r.page !== "boolean") return null;
  if (!(r.tag === null || (typeof r.tag === "string" && TAG.test(r.tag))) || !(r.end === null || (typeof r.end === "string" && END.test(r.end)))) return null;
  if (!(r.words === null || (typeof r.words === "string" && WORDS.test(r.words)))) return null;
  const plan = planOf(r.plan);
  if (!plan || !Array.isArray(r.children) || r.children.length > CHILDREN_KEPT) return null;
  const children = r.children.map(childOf);
  if (children.some((c) => c === null)) return null;
  let own: AlgoRun["own"] = null;
  if (r.own !== null) {
    const o = r.own && typeof r.own === "object" ? (r.own as Record<string, unknown>) : null;
    if (!o || ![o.coins, o.fills, o.fees].every((v) => v === null || (finite(v) && v >= 0))) return null;
    own = { coins: o.coins as number | null, fills: o.fills as number | null, fees: o.fees as number | null };
  }
  return {
    v: 1,
    id: r.id,
    kind: r.kind as RunKind,
    place: r.place,
    account: r.account as string | null,
    coin: r.coin,
    side: r.side as AlgoRun["side"],
    at: r.at,
    plan,
    children: children as RunChild[],
    tag: r.tag as string | null,
    page: r.page,
    state: r.state as RunState,
    endedAt: r.endedAt as number | null,
    alive: r.alive,
    interruptions: r.interruptions,
    end: r.end as string | null,
    words: r.words as string | null,
    own,
  };
}

/** The runs kept with one more, or one changed: the same id replaced, the newest `RUNS_KEPT`, none older than `RUN_DAYS`. */
export function keepRun(kept: readonly AlgoRun[], run: AlgoRun, now: number): readonly AlgoRun[] {
  return [run, ...kept.filter((r) => r.id !== run.id)].filter((r) => now - r.at <= RUN_DAYS * DAY_MS).sort((a, b) => b.at - a.at).slice(0, RUNS_KEPT);
}

/**
 * A run with one more child order — the same id once, its price filled in when it comes later (an order written down
 * before it went, then resting) — the newest `CHILDREN_KEPT` of them.
 */
export function withChild(run: AlgoRun, child: RunChild): AlgoRun {
  const at = run.children.findIndex((c) => c.id === child.id);
  if (at >= 0) {
    const was = run.children[at]!;
    if (was.price !== null || child.price === null) return run;
    return { ...run, children: run.children.map((c, i) => (i === at ? { ...c, price: child.price } : c)) };
  }
  const children = [...run.children, child];
  return { ...run, children: children.length > CHILDREN_KEPT ? children.slice(-CHILDREN_KEPT) : children };
}

/** A run ended: its state and its reason. One already ended stays as it ended; one interrupted is said as interrupted. */
export function endRun(run: AlgoRun, state: "done" | "stopped", end: string | null, at: number): AlgoRun {
  if (run.endedAt !== null) return run;
  return { ...run, state: run.state === "interrupted" ? "interrupted" : state, end, endedAt: at, alive: Math.max(run.alive, at) };
}

/**
 * A run the page that drove it closed on: interrupted, once. `at` — when the device learned it; the run ended when it was
 * last heard of. One already ended or already said is as it was.
 */
export function interruptRun(run: AlgoRun, at: number): AlgoRun {
  if (run.endedAt !== null || run.state === "interrupted") return run;
  return { ...run, state: "interrupted", interruptions: run.interruptions + 1, alive: Math.max(run.alive, Math.min(at, run.alive + RUN_LOST_MS)) };
}

/** A run taken up again after it was cut off (a chase resumed): running, its interruption remembered. */
export function resumeRun(run: AlgoRun, at: number): AlgoRun {
  if (run.endedAt !== null) return run;
  return { ...run, state: "running", alive: Math.max(run.alive, at) };
}

/**
 * The state a run is in now: one that lives in the page and was not heard of for `RUN_LOST_MS` was cut off — the page
 * that drove it closed — even before the device has said so.
 */
export function runStateNow(run: AlgoRun, now: number): RunState {
  if (run.endedAt === null && run.state === "running" && run.page && now - run.alive > RUN_LOST_MS) return "interrupted";
  return run.state;
}

/**
 * Practice's own plan for its paper Chase and TWAP, counted as the live ticket counts them (`full-price.ts`),
 * at practice's rates: a chase at its worst price — what rests at the maker's rate and RXN's algorithm rate, with «take»
 * all of it at the taker's — and a TWAP as a market order of the whole done now: the book's walk for its size
 * (`marketSlippageBps`), the taker's rate, no RXN fee. A worse price counts, a better one never.
 */
export function paperEstimate(args: Readonly<{ kind: "chase" | "twap"; side: "long" | "short"; mid: number; worst: number | null; take: boolean; slippageBps: number | null; rates: Readonly<{ taker: number; maker: number; rxnTaker: number; rxnMaker: number }> }>): RunEstimate | null {
  const { mid, side } = args;
  if (!positive(mid)) return null;
  const dir = side === "long" ? 1 : -1;
  if (args.kind === "chase") {
    if (!positive(args.worst)) return null;
    const at = args.worst / mid;
    const slippageBps = Math.max(0, dir * (args.worst - mid)) / mid * 10_000;
    return { average: args.worst, taken: args.take ? 1 : 0, slippageBps, exchangeBps: (args.take ? args.rates.taker : args.rates.maker) * at * 10_000, rxnBps: Math.max(0, args.take ? args.rates.rxnTaker : args.rates.rxnMaker) * at * 10_000 };
  }
  if (!finite(args.slippageBps)) return null;
  const slippageBps = Math.max(0, args.slippageBps);
  const at = 1 + slippageBps / 10_000;
  return { average: mid * (1 + (dir * slippageBps) / 10_000), taken: 1, slippageBps, exchangeBps: args.rates.taker * at * 10_000, rxnBps: 0 };
}

/* ---------------------------------------------------------------- the fact -- */

/** A child order's fills: how much, at what average, the share that rested. */
export type ChildFact = Readonly<{ child: RunChild; fills: number; coins: number; average: number | null; maker: number | null; exchangeUsd: number; rxnUsd: number }>;

/** Plan against fact at the size filled, dollars and basis points of that size at the middle at the start. */
export type RunCost = Readonly<{ slippageUsd: number; exchangeUsd: number; rxnUsd: number; allInUsd: number; allInBps: number }>;

export type RunCheck = Readonly<{
  /** The run's own: its child orders' fills — or, for a run that names none (a bot) or more than it keeps, its own count. */
  mine: Readonly<{ from: "children" | "own"; fills: number | null; coins: number | null; fees: number | null }>;
  /** What the venue marks as the run's: its fills by the tag. */
  venue: Readonly<{ fills: number; coins: number; fees: number }>;
  /** Whether its orders' fills are the venue's by its mark; null — no mark apart from its orders (a TWAP's own id). */
  marked: boolean | null;
  /**
   * What the algorithm counted itself, in coins — a chase from Hyperliquid's word on its orders, a TWAP's executed size in
   * Hyperliquid's history — and whether its orders' fills add up to it, once it ended; null — not counted, or still running.
   */
  counted: number | null;
  countedSame: boolean | null;
  /** Equal to a hair (a billionth of the size, a hundredth of a cent); null — nothing to check against (yet). */
  match: boolean | null;
}>;

export type RunFact = Readonly<{
  run: AlgoRun;
  state: RunState;
  /** The fills the run is known by: its children's, or the venue's mark where it names none. */
  fact: ReceiptFact | null;
  children: readonly ChildFact[];
  /** Child orders placed beyond the first that rest — a chase's moves. */
  moves: number;
  /** The share of what filled that rested as a maker; null when a fill did not say. */
  maker: number | null;
  /** The average against the middle at the start: above zero dearer, basis points and dollars. Null for both ways. */
  vsMid: Readonly<{ bps: number; usd: number }> | null;
  /** Filled against planned, 0…1 and over; null — no size planned. */
  done: number | null;
  /** The average the plan counted at the size filled: the ticket's own; a ladder's, its filled rungs' own prices. */
  planned: number | null;
  /** The plan at the size filled, what came, and came less promised (above zero dearer). */
  promised: RunCost | null;
  came: RunCost | null;
  diff: Readonly<{ usd: number; bps: number }> | null;
  check: RunCheck;
  /** From the first fill to the last, ms. */
  span: number | null;
}>;

const SAME_COINS = 1e-9;
const SAME_USD = 0.01;
/** A shared mark counts this long past a run's end (or its last word): a fill lands on the record a moment after its order. */
export const TAG_GRACE_MS = 60_000;

const sameCoins = (a: number, b: number) => Math.abs(a - b) <= SAME_COINS * Math.max(1, Math.abs(a), Math.abs(b));

/** A `cloid` mark only this run's orders carry — a scale's operation, a grid's key — not one every run of its kind shares. */
const ownMark = (run: AlgoRun) => run.tag !== null && run.tag.startsWith("cloid:") && run.kind !== "chase";

/**
 * Where the venue's mark of a run stops counting: the next run of its kind on its market, by the same hand — and a mark
 * every chase shares, a minute past this one's end or its last word: a chase of another device or an agent later on the
 * same market is never this one's. Its own orders' fills count whenever they come.
 */
function windowEnd(run: AlgoRun, runs: readonly AlgoRun[]): number {
  let end = Number.POSITIVE_INFINITY;
  for (const r of runs) if (r !== run && r.kind === run.kind && r.coin === run.coin && r.place === run.place && r.account === run.account && r.at > run.at && r.at < end) end = r.at;
  if (run.tag?.startsWith("cloid:") && !ownMark(run)) end = Math.min(end, (run.endedAt ?? run.alive) + TAG_GRACE_MS);
  return end;
}

/** Whether the venue marks a fill as the run's. `until` — the next run of its kind there (`windowEnd`). */
function marked(run: AlgoRun, fill: ReceiptFill, until: number, ids: ReadonlySet<string>): boolean {
  const tag = run.tag;
  if (!tag) return ids.has(fill.key);
  if (tag.startsWith("key:")) return fill.key === tag.slice(4);
  if (tag.startsWith("cloid:")) return ids.has(fill.key) || (fill.coin === run.coin && fill.key.startsWith(tag.slice(6)) && fill.time >= run.at - RUN_ALIVE_MS && fill.time < until);
  /* Practice: every fill on its market while it ran — the person's own entries wait there — and its own orders' after. A
     bot's or a grid's market is theirs whole: a close, a stop, a liquidation there are theirs too; an algorithm's is not. */
  const end = run.endedAt ?? Number.POSITIVE_INFINITY;
  const whole = run.kind === "dca" || run.kind === "trend" || run.kind === "grid";
  return fill.coin === tag.slice(7) && (ids.has(fill.key) || ((whole || fill.by === null) && fill.time >= run.at && fill.time <= end));
}

const sumOf = (fills: readonly ReceiptFill[]) => fills.reduce((s, f) => ({ fills: s.fills + 1, coins: s.coins + f.size, fees: s.fees + f.fee + f.builderFee }), { fills: 0, coins: 0, fees: 0 });

function makerShare(fills: readonly ReceiptFill[]): number | null {
  if (!fills.length || fills.some((f) => f.crossed === null)) return null;
  const coins = fills.reduce((s, f) => s + f.size, 0);
  return coins > 0 ? fills.reduce((s, f) => s + (f.crossed ? 0 : f.size), 0) / coins : null;
}

/** The plan's estimate at a size, at the middle at the start. */
function estimateAt(estimate: RunEstimate, coins: number, mid: number): RunCost {
  const base = coins * mid;
  const usd = (bps: number) => (bps * base) / 10_000;
  const slippageUsd = usd(estimate.slippageBps);
  const exchangeUsd = usd(estimate.exchangeBps);
  const rxnUsd = usd(estimate.rxnBps);
  const allInUsd = slippageUsd + exchangeUsd + rxnUsd;
  return { slippageUsd, exchangeUsd, rxnUsd, allInUsd, allInBps: (allInUsd / base) * 10_000 };
}

/**
 * One run's fact from the account's fills (the receipts' reading, `receiptFillsOf`, `liveReceiptFills`,
 * `practiceReceiptFills`). `runs` — every run kept, for where a tag shared by every run of a kind stops counting.
 */
export function runFact(run: AlgoRun, fills: readonly ReceiptFill[], now: number, runs: readonly AlgoRun[] = [run], from: number | null = null): RunFact {
  const ids = new Set(run.children.map((c) => c.id));
  const until = windowEnd(run, runs);
  const venueFills = fills.filter((f) => marked(run, f, until, ids));
  const childFills = run.children.length ? fills.filter((f) => ids.has(f.key)) : [];
  /* A run that names its orders is known by them; one that names none (a bot), or whose mark only its orders carry (a
     scale, a grid — which may place more orders than the journal keeps), by the venue's mark. */
  const known = run.children.length && !ownMark(run) ? childFills : venueFills;
  const fact = factOf(known);
  const children: ChildFact[] = run.children.map((child) => {
    const own = childFills.filter((f) => f.key === child.id);
    const f = factOf(own);
    return { child, fills: own.length, coins: f?.coins ?? 0, average: f?.average ?? null, maker: makerShare(own), exchangeUsd: f?.exchangeUsd ?? 0, rxnUsd: f?.rxnUsd ?? 0 };
  });
  const rests = run.children.filter((c) => c.how === "rest").length;
  const mid = run.plan.mid;
  const dir = run.side === "long" ? 1 : run.side === "short" ? -1 : 0;
  const oneWay = dir !== 0 && fact !== null && mid !== null;
  const vsMid = oneWay ? { usd: dir * (fact.average - mid) * fact.coins, bps: (dir * (fact.average - mid) * 10_000) / mid } : null;
  /* The plan at the size filled, read as a receipt reads its promise: what came is the plan, plus how far the average moved
     from the one planned, plus how far the fees moved from the ones counted — a rest better than the middle is no gain on
     either side, as on the ticket. A ladder's planned price is its filled rungs' own: a scale whose nearest rung alone
     filled is not dearer than a ladder's average it never meant to reach. */
  const estimate = run.plan.estimate;
  const promised = oneWay && estimate ? estimateAt(estimate, fact.coins, mid) : null;
  let planned: number | null = estimate?.average ?? null;
  if (run.kind === "scale" && fact) {
    const priced = children.filter((c) => c.coins > 0 && c.child.price !== null);
    const coins = priced.reduce((sum, c) => sum + c.coins, 0);
    if (coins > 0 && Math.abs(coins - fact.coins) <= SAME_COINS * Math.max(1, fact.coins)) planned = priced.reduce((sum, c) => sum + c.coins * c.child.price!, 0) / coins;
  }
  let came: RunCost | null = null;
  let diff: RunFact["diff"] = null;
  if (oneWay && promised && planned !== null && fact && mid) {
    const base = fact.coins * mid;
    const priceUsd = dir * (fact.average - planned) * fact.coins;
    const slippageUsd = promised.slippageUsd + priceUsd;
    const allInUsd = slippageUsd + fact.exchangeUsd + fact.rxnUsd;
    came = { slippageUsd, exchangeUsd: fact.exchangeUsd, rxnUsd: fact.rxnUsd, allInUsd, allInBps: (allInUsd / base) * 10_000 };
    diff = { usd: allInUsd - promised.allInUsd, bps: ((allInUsd - promised.allInUsd) / base) * 10_000 };
  }
  const venue = sumOf(venueFills);
  const mineSum = sumOf(childFills);
  /* A run older than the first fill read (a capped read, a journal that let old lines go) cannot be checked whole. */
  const whole = from === null || run.at >= from;
  /* Its count is set beside its fills once it ended: a chase's word on its last order, a TWAP's history, may lag a running one. */
  const state = runStateNow(run, now);
  const over = run.endedAt !== null || state === "interrupted" || state === "done" || state === "stopped";
  const truncated = run.children.length >= CHILDREN_KEPT;
  let check: RunCheck;
  if (run.children.length && !(ownMark(run) && truncated)) {
    /* A TWAP's key is its own orders' id: its fills by it are its children's by definition — no mark apart to check. */
    const marked = run.tag === null || run.tag.startsWith("key:") ? null : mineSum.fills === venue.fills && sameCoins(mineSum.coins, venue.coins);
    const counted = run.own?.coins ?? null;
    /* Its count stopped at its end: an order it left resting (a rest under $10, the page closed) may fill an hour later and
       is still its child — but not what it counted. Set beside its fills up to its end, or its last word, and a minute. */
    const countedUntil = (run.endedAt ?? run.alive) + TAG_GRACE_MS;
    const countedCoins = childFills.reduce((sum, f) => (f.time <= countedUntil ? sum + f.size : sum), 0);
    const countedSame = counted === null || !over ? null : sameCoins(counted, countedCoins);
    const match = !whole ? null : marked === false || countedSame === false ? false : marked === null && countedSame === null ? null : true;
    check = { mine: { from: "children", ...mineSum }, venue, marked, counted: over ? counted : null, countedSame, match };
  } else if (run.own) {
    const own = run.own;
    const fillsSame = own.fills === null || own.fills === venue.fills;
    const feesSame = own.fees === null || Math.abs(own.fees - venue.fees) < SAME_USD;
    const coinsSame = own.coins === null || sameCoins(own.coins, venue.coins);
    check = { mine: { from: "own", ...own }, venue, marked: null, counted: null, countedSame: null, match: !whole || (own.fills === null && own.fees === null && own.coins === null) ? null : fillsSame && feesSame && coinsSame };
  } else {
    check = { mine: { from: "children", ...mineSum }, venue, marked: null, counted: null, countedSame: null, match: null };
  }
  return {
    run,
    state,
    fact,
    children,
    moves: run.kind === "chase" ? Math.max(0, rests - 1) : 0,
    maker: makerShare(known),
    vsMid,
    planned,
    done: run.plan.coins && fact ? fact.coins / run.plan.coins : run.plan.coins ? 0 : null,
    promised,
    came,
    diff,
    check,
    span: fact ? fact.last - fact.first : null,
  };
}

/** Every run's fact, newest first: of one place and, live, of one account. */
export function runFacts(args: Readonly<{ runs: readonly AlgoRun[]; fills: readonly ReceiptFill[]; place: RunPlace; account?: string | null; now: number; from?: number | null }>): readonly RunFact[] {
  const account = args.account?.toLowerCase() ?? null;
  const mine = args.runs.filter((r) => r.place === args.place && (args.place === "practice" || r.account === account));
  return mine.map((r) => runFact(r, args.fills, args.now, mine, args.from ?? null)).sort((a, b) => b.run.at - a.run.at || (a.run.id < b.run.id ? -1 : 1));
}

/** The run an order belongs to — a receipt's way to its run: a child by its id, a TWAP by its key, a tag's own prefix. */
export function runOfOrder(runs: readonly AlgoRun[], key: string, coin: string, time: number): AlgoRun | null {
  const k = key.toLowerCase();
  const byChild = runs.find((r) => r.children.some((c) => c.id === key || c.id === k));
  if (byChild) return byChild;
  const byKey = runs.find((r) => r.tag === `key:${key}`);
  if (byKey) return byKey;
  /* By a mark: a run's own (a scale's, a grid's) whenever; one every chase shares, only within that run's window. */
  const tagged = runs.filter((r) => r.tag?.startsWith("cloid:") && r.coin === coin && k.startsWith(r.tag.slice(6)) && time >= r.at - RUN_ALIVE_MS && (ownMark(r) || time < windowEnd(r, runs)));
  return tagged.sort((a, b) => b.at - a.at)[0] ?? null;
}

/* ---------------------------------------------------------- practice's rates -- */

/** A line of the practice journal, as much of it as its rate is read from; `took` — a limit whose fill took. */
export type PracticeRateLine = Readonly<{ coin: string; t: number; what: string; order?: string | null; took?: boolean }>;

/**
 * RXN's practice rate on each line of the practice journal, by who placed its order: a chase's resting order and a grid's
 * or a DCA's resting order on its market while it ran pay RXN's algorithm rate; a TWAP's slice none; anything else that
 * rests or takes — a limit whose fill took included: the paper charged it the taker's rate — RXN's practice rate. And the
 * keys of the orders practice's algorithms placed: their fills are an algorithm's, as a live algorithm's are.
 */
export function practiceRunRates(runs: readonly AlgoRun[], rates: Readonly<{ rxn: number; algo: number }>): Readonly<{ rateOf: (line: PracticeRateLine) => number; algo: ReadonlySet<string> }> {
  const child = new Map<string, RunKind>();
  const markets: AlgoRun[] = [];
  for (const r of runs) {
    if (r.place !== "practice") continue;
    for (const c of r.children) child.set(c.id, r.kind);
    if (r.kind === "grid" || r.kind === "dca") markets.push(r);
  }
  const rateOf = (line: PracticeRateLine): number => {
    const kind = line.order ? child.get(line.order) : undefined;
    const rested = line.what === "limit" && line.took !== true;
    if (kind === "twap") return 0;
    if (kind === "chase") return rested ? rates.algo : rates.rxn;
    if (rested && markets.some((m) => m.coin === line.coin && line.t >= m.at && line.t <= (m.endedAt ?? Number.POSITIVE_INFINITY))) return rates.algo;
    return rates.rxn;
  };
  return { rateOf, algo: new Set(child.keys()) };
}

/* -------------------------------------------------------------------- CSV -- */

const cell = (v: string | number | null): string => {
  if (v === null) return "";
  const s = typeof v === "number" ? String(Number(v.toPrecision(12))) : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * A run's fills as CSV, one line each, oldest first: the moment (UTC), the order, how it met the book, the side, price,
 * size, Hyperliquid's fee and RXN's in USDC. Written in the browser and saved there: no server sees it.
 */
export function runCsv(run: AlgoRun, fills: readonly ReceiptFill[], runs: readonly AlgoRun[] = [run]): string {
  const ids = new Set(run.children.map((c) => c.id));
  const until = windowEnd(run, runs);
  const own = (run.children.length ? fills.filter((f) => ids.has(f.key)) : fills.filter((f) => marked(run, f, until, ids))).slice().sort((a, b) => a.time - b.time);
  const head = ["time_utc", "run", "algorithm", "market", "order", "maker", "side", "price", "size", "fee_hyperliquid_usdc", "fee_rxn_usdc"];
  const lines = own.map((f) => [new Date(f.time).toISOString(), run.id, run.kind, run.coin, f.key, f.crossed === null ? null : f.crossed ? "no" : "yes", f.side, f.price, f.size, f.fee, f.builderFee].map(cell).join(","));
  return [head.join(","), ...lines].join("\n") + "\n";
}
