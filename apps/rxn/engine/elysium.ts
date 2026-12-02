/**
 * Elysium in numbers: the arithmetic behind RXN's reads of Elysium — Kinetiq's L2 for Hyperliquid, chain
 * 99901, gas in HYPE — for agents (`lib/reads/elysium/`). Each number is worked out here, once, from what the sources
 * answered: GeckoTerminal and DexScreener for pools, DefiLlama for the bridge and TVL, Elysium's RPC for blocks,
 * Hyperliquid for HYPE's mark.
 *
 * - **Facts, never verdicts.** A token's flags are what can be counted — liquidity under $1 000, created under an hour
 *   ago, the share of the ten largest holders when a source gives it, a symbol that copies a canonical token's from
 *   another address — each with its number. No word here judges a token: an agent weighs the facts itself.
 * - **The gap** is HYPE's price in a DEX pool on Elysium against HyperCore's mark, in percent and bps of the mark. The
 *   pool's price is what that pool trades at — not an oracle's: Elysium has no price oracle yet (its documentation ships
 *   the HyperCore read precompile in a later network upgrade). A gap is not profit: it is weighed against the way out.
 * - **The way out** (`wayOutWords`) is said as it is, never as «fast and cheap», and in the same words as the bridge:
 *   two ways — a fast route (Relay), what a quote of that amount says at that moment — RXN writes no figure of its own
 *   for it, since a figure written once is wrong the day the route's price moves, and a route out and a route in are
 *   priced apart; and Elysium's own bridge, its days, with no fee for speed. No answer says whether a gap is larger or smaller than leaving costs.
 * - **Old is said as old** (`ELYSIUM_STALE`, `staleBy`): a head of the chain older than a minute, a day's figure older
 *   than two days, holders older than a day are stale — an answer says so in words, with the age.
 * - **The bridge's flows** are the day-to-day change of the HYPE the bridge holds, as DefiLlama counts it: deposits and
 *   withdrawals within one day net out, so a day says its net, and a window sums the days that rose and those that fell.
 * - **Transactions a day** are an estimate from blocks sampled evenly over the last 24 hours — the mean per block times
 *   the blocks in 24 hours — said as an estimate with how it was made, never as a count.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const HOUR = 3_600_000;
const DAY = 86_400_000;

/** Where a fact begins: a pool thinner than this, a token younger than this. */
export const ELYSIUM_FACTS = { thinLiquidityUsd: 1_000, youngMs: HOUR } as const;

/** How many blocks the transactions' estimate samples over the last 24 hours. */
export const TX_SAMPLE_BLOCKS = 24;
/** And how many when only Elysium's public RPC answers: every user shares it and it throttles, so fewer are asked. */
export const TX_SAMPLE_BLOCKS_PUBLIC = 8;

export type TokenFactCode = "liquidity-under-1k" | "created-under-1h" | "top10-holders" | "symbol-of-canonical";

/** One fact about a token: what it is, its number, and the words that say it. */
export type TokenFact = Readonly<{ code: TokenFactCode; value: number | string; fact: string }>;

export type CanonicalToken = Readonly<{ symbol: string; address: string }>;

const dollars = (x: number) => `$${x < 10 ? x.toFixed(2) : Math.round(x).toLocaleString("en-US")}`;
const minutes = (ms: number) => (ms < 120_000 ? `${Math.max(0, Math.round(ms / 1_000))} s` : `${Math.round(ms / 60_000)} min`);

/** Milliseconds since `createdAt`; null without a time, or with one from the future past a minute of clock drift. */
export function ageMsOf(createdAt: number | null, now: number): number | null {
  if (createdAt === null || !Number.isFinite(createdAt) || createdAt > now + 60_000) return null;
  return Math.max(0, now - createdAt);
}

/** The canonical token at an address, by Elysium's own list — null for any other address. */
export function canonicalAt(address: string, canonical: readonly CanonicalToken[]): CanonicalToken | null {
  const lower = address.toLowerCase();
  return canonical.find((t) => t.address.toLowerCase() === lower) ?? null;
}

/**
 * The facts about a token or a pool, in a fixed order: thin liquidity, young, the ten largest holders' share (when a
 * source gives it), a canonical token's symbol on another address. A fact that cannot be counted is left out — an
 * unknown liquidity is not «under $1 000».
 */
export function tokenFacts(input: Readonly<{
  address: string;
  symbol: string | null;
  liquidityUsd: number | null;
  createdAt: number | null;
  /** The share of the supply the ten largest holders hold, 0–100 — only when a source gives it. */
  top10Pct: number | null;
  now: number;
  canonical: readonly CanonicalToken[];
}>): TokenFact[] {
  const facts: TokenFact[] = [];
  const liquidity = input.liquidityUsd;
  if (typeof liquidity === "number" && Number.isFinite(liquidity) && liquidity >= 0 && liquidity < ELYSIUM_FACTS.thinLiquidityUsd) {
    facts.push({ code: "liquidity-under-1k", value: Math.round(liquidity * 100) / 100, fact: `Liquidity ${dollars(liquidity)}, under $1,000.` });
  }
  const age = ageMsOf(input.createdAt, input.now);
  if (age !== null && age < ELYSIUM_FACTS.youngMs) {
    facts.push({ code: "created-under-1h", value: Math.floor(age / 60_000), fact: `Created ${minutes(age)} ago, under 1 hour.` });
  }
  const top = input.top10Pct;
  if (typeof top === "number" && Number.isFinite(top) && top >= 0 && top <= 100) {
    facts.push({ code: "top10-holders", value: Math.round(top * 10) / 10, fact: `The 10 largest holders hold ${(Math.round(top * 10) / 10).toFixed(1)}% of the supply.` });
  }
  const symbol = input.symbol?.trim().toLowerCase();
  if (symbol && !canonicalAt(input.address, input.canonical)) {
    const named = input.canonical.find((t) => t.symbol.toLowerCase() === symbol);
    if (named) facts.push({ code: "symbol-of-canonical", value: named.address, fact: `Symbol ${named.symbol}, at another address than Elysium’s canonical ${named.symbol} (${named.address}).` });
  }
  return facts;
}

/** A price against a reference, in percent and bps of the reference; null without both. */
export function priceGap(price: number | null, reference: number | null): Readonly<{ pct: number; bps: number }> | null {
  if (typeof price !== "number" || typeof reference !== "number" || !Number.isFinite(price) || !Number.isFinite(reference) || price <= 0 || reference <= 0) return null;
  const share = (price - reference) / reference;
  return { pct: Number((share * 100).toFixed(3)), bps: Number((share * 10_000).toFixed(1)) };
}

/**
 * The way out of Elysium in a sentence — what a gap is weighed against, said without a figure of RXN's own — and, with a
 * gap, the gap's size beside it with what decides what is left of it:
 *
 * - **Relay**: a route's price, quoted for an amount at a moment. It moves with the amount, the hour and the direction
 *   — out of Elysium and into it are priced apart — so no percent is written here, said in an answer or put on a page:
 *   a figure read once and said as «about» goes wrong while it is still read as now. The cost is what a quote of the
 *   amount says when it is asked. Never «larger» or «smaller than Relay's cost»: RXN holds no cost to compare a gap with.
 * - **Elysium's own bridge**: `exitDays`, how long its withdrawal waits, with no fee for speed — the bridge's own figure
 *   (`lib/bridge/elysium.ts` `CANONICAL_EXIT_DAYS`), passed in: the engine imports nothing of the app.
 */
export function wayOutWords(exitDays: number, gapPct: number | null = null): string {
  const way = `Leaving Elysium has two ways. Through Relay it costs what a quote of the amount says at that moment — a price that moves with the amount, the hour and the direction, so RXN gives no figure of its own for it. Through Elysium’s own bridge it takes about ${exitDays} days, with no fee for speed.`;
  if (typeof gapPct !== "number" || !Number.isFinite(gapPct)) return way;
  const said = `${Number(Math.abs(gapPct).toFixed(2))}%`;
  return `${way} This gap of ${said} is not profit: what is left of it, if anything, is what such a quote and the pool’s depth leave.`;
}

/** When a figure is too old to stand for «now»: the chain's head a minute (a block is 100 ms), a day's figure two days, holders a day. */
export const ELYSIUM_STALE = { headMs: 60_000, dayFigureMs: 2 * DAY, holdersMs: DAY } as const;

/** A span of time in words: seconds, minutes, hours, days. */
export function spanWords(ms: number): string {
  if (ms < 120_000) return `${Math.max(0, Math.round(ms / 1_000))} s`;
  if (ms < 2 * HOUR) return `${Math.round(ms / 60_000)} min`;
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)} h`;
  return `${Math.round(ms / DAY)} days`;
}

/** How old a figure read at `at` is, and whether it is past `limitMs` — too old to stand for «now». Null without its time. */
export function staleBy(at: number | null, now: number, limitMs: number): Readonly<{ ageMs: number; stale: boolean }> | null {
  const ageMs = ageMsOf(at, now);
  return ageMs === null ? null : { ageMs, stale: ageMs > limitMs };
}

/** One day of what the bridge holds, as DefiLlama counts it: its day (UTC, seconds), HYPE and dollars. */
export type BridgeDay = Readonly<{ date: number; hype: number | null; usd: number | null }>;

export type BridgeFlowDay = Readonly<{
  /** The day, `YYYY-MM-DD` (UTC). */
  date: string;
  hypeHeld: number | null;
  usdHeld: number | null;
  /** HYPE held now less the day before: positive — more came in than left. */
  netHype: number | null;
  /** That HYPE at the day's own price (its dollars over its HYPE), or the change in dollars when HYPE is not counted. */
  netUsd: number | null;
  direction: "in" | "out" | "flat" | null;
}>;

const dayOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 10_000) / 10_000;

/**
 * The bridge's last `days` days of net flow from what it held day by day. Days are ordered and one per UTC day (the
 * last answer of a day stands for it); the first day of the window needs the day before it. Sums: `inHype` — the days
 * that rose, `outHype` — the days that fell (as a positive number), `netHype` — the two together.
 */
export function bridgeFlows(held: readonly BridgeDay[], days: number): Readonly<{
  days: BridgeFlowDay[];
  inHype: number | null;
  outHype: number | null;
  netHype: number | null;
  netUsd: number | null;
}> {
  const byDay = new Map<string, BridgeDay>();
  for (const d of [...held].filter((d) => Number.isFinite(d.date)).sort((a, b) => a.date - b.date)) byDay.set(dayOf(d.date), d);
  const ordered = [...byDay.entries()];
  const rows: BridgeFlowDay[] = [];
  for (let i = Math.max(1, ordered.length - days); i < ordered.length; i += 1) {
    const [date, now] = ordered[i]!;
    const before = ordered[i - 1]![1];
    const netHype = now.hype !== null && before.hype !== null ? now.hype - before.hype : null;
    const price = now.hype && now.usd !== null ? now.usd / now.hype : null;
    const netUsd = netHype !== null && price !== null ? netHype * price : netHype === null && now.usd !== null && before.usd !== null ? now.usd - before.usd : null;
    const sign = netHype ?? netUsd;
    rows.push({
      date,
      hypeHeld: now.hype === null ? null : r4(now.hype),
      usdHeld: now.usd === null ? null : r2(now.usd),
      netHype: netHype === null ? null : r4(netHype),
      netUsd: netUsd === null ? null : r2(netUsd),
      direction: sign === null ? null : sign > 0 ? "in" : sign < 0 ? "out" : "flat",
    });
  }
  const counted = rows.filter((r) => r.netHype !== null);
  const sum = (list: readonly BridgeFlowDay[], key: "netHype" | "netUsd") => list.reduce((s, r) => s + (r[key] ?? 0), 0);
  const whole = counted.length === rows.length && rows.length > 0;
  return {
    days: rows,
    inHype: whole ? r4(sum(counted.filter((r) => r.netHype! > 0), "netHype")) : null,
    outHype: whole ? r4(Math.abs(sum(counted.filter((r) => r.netHype! < 0), "netHype"))) : null,
    netHype: whole ? r4(sum(counted, "netHype")) : null,
    netUsd: rows.length > 0 && rows.every((r) => r.netUsd !== null) ? r2(sum(rows, "netUsd")) : null,
  };
}

/** Seconds a block, from two blocks' numbers and times; null when they say nothing (the same block, time going back). */
export function blockTimeOf(newer: Readonly<{ number: number; timestamp: number }>, older: Readonly<{ number: number; timestamp: number }>): number | null {
  const blocks = newer.number - older.number;
  const seconds = newer.timestamp - older.timestamp;
  if (!(blocks > 0) || !(seconds > 0)) return null;
  return seconds / blocks;
}

/**
 * Where a reading's earlier blocks are taken from: the head rounded down to a stride of blocks (`SAMPLE_STRIDE_BLOCKS`,
 * ten minutes of Elysium's 100 ms blocks). Every reading within one stride asks the same blocks, so their kept answers
 * serve it — without it each new head asked every sampled block again, and an RPC paid by the call was paid for each.
 * The estimate stands on a window that ends at most a stride before the head: it says so as an estimate already.
 */
export const SAMPLE_STRIDE_BLOCKS = 6_000;
export const sampleAnchor = (height: number, stride: number = SAMPLE_STRIDE_BLOCKS): number => (height > stride ? height - (height % stride) : height);

/** The block numbers to sample over the last 24 hours: `count` of them evenly from `latest` back, never below block 1. */
export function sampleBlocks(latest: number, blockTimeSec: number, count: number = TX_SAMPLE_BLOCKS): number[] {
  if (!(latest > 0) || !(blockTimeSec > 0)) return [];
  const span = Math.min(latest - 1, Math.round(86_400 / blockTimeSec));
  const out = new Set<number>();
  for (let i = 0; i < count; i += 1) out.add(latest - Math.round((i * span) / Math.max(1, count - 1)));
  return [...out].filter((n) => n >= 1).sort((a, b) => b - a);
}

/**
 * Transactions in the last 24 hours, estimated: the mean of the sampled blocks' transactions times the blocks in 24
 * hours (or since the first block, on a chain younger than a day). Null without a sample.
 */
export function txPerDayEstimate(counts: readonly number[], blockTimeSec: number | null, latest: number): Readonly<{ estimate: number; meanPerBlock: number; blocksIn24h: number; sampled: number }> | null {
  const valid = counts.filter((c) => Number.isInteger(c) && c >= 0);
  if (valid.length === 0 || blockTimeSec === null || !(blockTimeSec > 0) || !(latest > 0)) return null;
  const mean = valid.reduce((s, c) => s + c, 0) / valid.length;
  const blocksIn24h = Math.min(latest, Math.round(86_400 / blockTimeSec));
  return { estimate: Math.round(mean * blocksIn24h), meanPerBlock: Math.round(mean * 100) / 100, blocksIn24h, sampled: valid.length };
}

/** A TVL's change over a day, in percent: the last point against the one a day before it (the nearest at or before). */
export function dayChangePct(points: readonly Readonly<{ date: number; value: number }>[]): number | null {
  const ordered = points.filter((p) => Number.isFinite(p.date) && Number.isFinite(p.value)).sort((a, b) => a.date - b.date);
  const last = ordered.at(-1);
  if (!last) return null;
  const before = [...ordered].reverse().find((p) => p.date <= last.date - DAY / 1000);
  if (!before || before.value <= 0) return null;
  return Number((((last.value - before.value) / before.value) * 100).toFixed(2));
}

export type PoolFigures = Readonly<{ liquidityUsd: number | null; volume24hUsd: number | null; buys24h: number | null; sells24h: number | null; createdAt: number | null }>;

/**
 * A token's figures over the pools it trades in: liquidity and volume summed over the pools that give them (each pool's
 * both sides), trades likewise, the first pool's time. A figure no pool gives is null — never a zero.
 */
export function poolTotals(pools: readonly PoolFigures[]): Readonly<{ liquidityUsd: number | null; volume24hUsd: number | null; buys24h: number | null; sells24h: number | null; trades24h: number | null; firstAt: number | null }> {
  const sum = (pick: (p: PoolFigures) => number | null) => {
    const known = pools.map(pick).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    return known.length > 0 ? known.reduce((s, x) => s + x, 0) : null;
  };
  const buys = sum((p) => p.buys24h);
  const sells = sum((p) => p.sells24h);
  const times = pools.map((p) => p.createdAt).filter((t): t is number => typeof t === "number" && Number.isFinite(t));
  return { liquidityUsd: sum((p) => p.liquidityUsd), volume24hUsd: sum((p) => p.volume24hUsd), buys24h: buys, sells24h: sells, trades24h: buys !== null && sells !== null ? buys + sells : null, firstAt: times.length > 0 ? Math.min(...times) : null };
}
