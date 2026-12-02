/**
 * The RXN Cup: a season of 28 days in which volume through RXN opens a prize pool — and the pool is only ever a
 * share of what RXN truly earned on that volume. Nothing here is a promise from elsewhere, and nothing here moves money:
 * the operator pays the prizes by hand after the season, once the table is checked.
 *
 * - **What counts — only what is proven RXN's** (`cupTallyOn`, the proof in `fill-proof.ts`). A wallet's own perp fills
 *   (`userFillsByTime`) that paid a builder fee in a dollar coin, whose placing transaction is the wallet's own order with
 *   RXN's builder at RXN's own rate (`maxRxnBps`) — and nothing else. A fill whose placing transaction is another
 *   builder's is not RXN's; one whose proof cannot be read is preliminary — listed apart, never counted.
 * - **The pool instead of the cashback.** A wallet in the cup earns no cashback on its fills from the moment it joins to
 *   the season's end (`Terms.cashback` false; the cashback's own count leaves those fills out by the join itself, `cashback.ts`
 *   `pausedAt`): its share of RXN's fee goes to the pool instead.
 * - **The pool, fill by fill** (`fillPartOf`). Of RXN's own fee on a fill, the cashback the fill earns, if any, and the
 *   most a partner who brought the trader may earn of it come off first; the pool takes the operator's share of RXN's fee
 *   (`shareBps`, off until set), never more than what is left. So on every fill `pool + cashback + partner ≤ RXN's fee`.
 * - **Never past RXN's own income** (`dayAllowanceOf`, `poolOf`). Every day of every cup together, RXN's fee on the fills
 *   counted is held to what RXN's builder truly earned that day, as an indexer of the venue reports it: should the fills
 *   say more, the day's pool is cut in proportion, and a day not reported yet adds nothing until it is.
 * - **Steps.** The pool shows in whole steps (`stepMicro`); «every ≈ N of volume adds M» is read back from the share and the
 *   volume counted, never set apart from them.
 * - **Places** (`standingsOf`). Wallets that pass the gate — volume, and days with at least `minDayVolumeMicro` traded — are
 *   ranked by volume through RXN. The quality table ranks the same wallets by the result of all their perp fills of the
 *   season (closed PnL less every fee), wherever placed, over the deepest fall of that result: a careful trader with less
 *   volume has a way in, and a loss closed on another page is never left out. A wallet whose history the venue cannot give
 *   whole (`complete` false) takes no place.
 * - **Prizes** (`payoutsOf`). The pool is split into the place part (by bands of places), a part by the square root of
 *   volume and the quality part. Places no one holds give their share to the places held, in proportion; a quality part no
 *   one qualifies for goes to the places; a share under `minPayoutMicro` goes to the shares above it. Never more than the
 *   pool.
 *
 * Whole micro-USDC throughout, never a float sum. Pure. Relative imports only: `node --test` imports this module directly.
 */

import { cashFillOf, DOLLAR_COINS, fillCashbackMicro, microOf, type CashFill } from "./cashback.ts";
import type { Verdict } from "./fill-proof.ts";

const BPS = 10_000;
const MICRO = 1_000_000;
const DAY_MS = 86_400_000;

/** A band of places and its share of a track, in basis points of the track. */
export type Band = Readonly<{ from: number; to: number; bps: number }>;

export type CupPoolRules = Readonly<{
  /** The season's length in whole UTC days. */
  days: number;
  /** The most of RXN's fee on a fill the operator may give the pool. */
  maxShareBps: number;
  /** The pool shows in whole steps of this much. */
  stepMicro: number;
  /** The most a pool may hold, or null: only what was earned bounds it. */
  capMicro: number | null;
  /** What a wallet needs to take a place: volume that paid RXN's fee, on so many UTC days of at least `minDayVolumeMicro`. */
  gate: Readonly<{ minVolumeMicro: number; minDays: number; minDayVolumeMicro: number }>;
  /** The pool's parts: by place, by the square root of volume, by quality. Sum 10,000. */
  split: Readonly<{ placeBps: number; rootBps: number; qualityBps: number }>;
  /** The place part by bands of places. Sum 10,000. */
  placeBands: readonly Band[];
  /** What the quality table asks on top of the gate: days traded, and the least fall a result is set against; its bands. */
  quality: Readonly<{ minDays: number; floorDrawdownMicro: number; bands: readonly Band[] }>;
  /** A wallet's prize under this much is not sent: it goes to the prizes above it. */
  minPayoutMicro: number;
  /** The rates a fill at Hyperliquid's first tier pays, for the projection before any volume is counted, bps. */
  nominal: Readonly<{ rxnBps: number; exchangeBps: number }>;
  /** The most RXN takes on a fill, bps: an order carrying RXN's builder at a higher rate was not RXN's own. */
  maxRxnBps: number;
}>;

/**
 * Every number of the cup's rules, in one place — a proposal until the operator sets them. The bands are those of a large
 * exchange's cup: the 1st place 20 %, the 2nd 12 %, the 3rd 8 %, places 4–10 25 %, 11–50 20 %, 51–100 10 %, 101–200 5 %.
 */
export const CUP_POOL: CupPoolRules = {
  days: 28,
  maxShareBps: BPS,
  stepMicro: 100 * MICRO,
  capMicro: null,
  gate: { minVolumeMicro: 10_000 * MICRO, minDays: 2, minDayVolumeMicro: 1_000 * MICRO },
  split: { placeBps: 6_000, rootBps: 1_000, qualityBps: 3_000 },
  placeBands: [
    { from: 1, to: 1, bps: 2_000 },
    { from: 2, to: 2, bps: 1_200 },
    { from: 3, to: 3, bps: 800 },
    { from: 4, to: 10, bps: 2_500 },
    { from: 11, to: 50, bps: 2_000 },
    { from: 51, to: 100, bps: 1_000 },
    { from: 101, to: 200, bps: 500 },
  ],
  quality: {
    minDays: 3,
    floorDrawdownMicro: 50 * MICRO,
    bands: [
      { from: 1, to: 1, bps: 3_000 },
      { from: 2, to: 2, bps: 2_000 },
      { from: 3, to: 3, bps: 1_200 },
      { from: 4, to: 10, bps: 3_800 },
    ],
  },
  minPayoutMicro: 1 * MICRO,
  nominal: { rxnBps: 2, exchangeBps: 4.5 },
  maxRxnBps: 2,
};

/* ———— the season ———— */

export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The season from its first UTC day: its first moment and the first after its last day. */
export function seasonOf(from: string, rules: CupPoolRules = CUP_POOL): Readonly<{ start: number; end: number; last: string }> {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = start + rules.days * DAY_MS;
  return { start, end, last: dayOf(end - DAY_MS) };
}

/**
 * Where the season stands: before its first day; running; ended, with the fills of its last days still settling; ended and
 * counted whole — the table waits for the check by hand and the payout.
 */
export type SeasonPhase = "soon" | "live" | "settling" | "review";

export function phaseOf(from: string, now: number, settleMs: number, rules: CupPoolRules = CUP_POOL): SeasonPhase {
  const { start, end } = seasonOf(from, rules);
  if (now < start) return "soon";
  if (now < end) return "live";
  return now < end + settleMs ? "settling" : "review";
}

/* ———— a fill, and whose it is ———— */

const HIP3_COIN = /^[a-z0-9]{1,16}:[^:/@#\s]+$/;

/** A perp market's coin — the main dex's or a HIP-3 dex's (`xyz:NVDA`) —, never spot (`@107`, `PURR/USDC`) nor an outcome. */
export const isPerpCoin = (coin: string): boolean => HIP3_COIN.test(coin) || (coin.length > 0 && !/[:/@#\s]/.test(coin));

/** A plain non-negative decimal as digits and a scale: «60733.0» → 607330 and 1. */
function decimalOf(text: string): Readonly<{ digits: bigint; scale: number }> | null {
  const m = /^(\d{1,20})(?:\.(\d{1,20}))?$/.exec(text.trim());
  if (!m) return null;
  return { digits: BigInt(`${m[1]}${m[2] ?? ""}`), scale: (m[2] ?? "").length };
}

/** Price × size in whole micro-USD, exactly from the two decimals as written, rounded down; null when either is not one. */
export function notionalMicroOf(px: string, sz: string): number | null {
  const a = decimalOf(px);
  const b = decimalOf(sz);
  if (!a || !b) return null;
  const product = a.digits * b.digits;
  const scale = a.scale + b.scale;
  const micro = scale >= 6 ? product / 10n ** BigInt(scale - 6) : product * 10n ** BigInt(6 - scale);
  return micro <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(micro) : null;
}

/** One of the wallet's own fills as the cup reads it: the cashback's fields, and its closed result (signed micro-USDC). */
export type CupFill = CashFill & Readonly<{ pnlMicro: number; oid: number; hash: string; crossed: boolean }>;

/**
 * A `userFillsByTime` row as the cup reads it; null when it is not one. Its order (`oid`), the transaction that made it
 * (`hash`) and whether it took liquidity (`crossed`) are what its proof reads (`fill-proof.ts`): a row without them proves
 * nothing.
 */
export function cupFillOf(raw: unknown): CupFill | null {
  const fill = cashFillOf(raw);
  if (!fill) return null;
  const r = raw as Record<string, unknown>;
  const pnl = r.closedPnl === undefined || r.closedPnl === null ? 0 : microOf(r.closedPnl);
  if (pnl === null) return null;
  return { ...fill, pnlMicro: pnl, oid: Number.isSafeInteger(r.oid) ? (r.oid as number) : -1, hash: typeof r.hash === "string" ? r.hash : "", crossed: r.crossed === true };
}

/**
 * What the season keeps back and gives on every fill: the operator's share of RXN's fee, the partner's ceiling, and whether
 * the fill earns cashback too (a wallet in the cup does not: absent — it does).
 */
export type Terms = Readonly<{ shareBps: number; partnerBps: number; cashback?: boolean }>;

/** One fill of RXN's order, as the pool counts it. */
export type FillPart = Readonly<{ volumeMicro: number; rxnMicro: number; cashbackMicro: number; partnerMicro: number; poolMicro: number }>;

/**
 * What one fill of RXN's order (proven so by the caller) gives: its volume, RXN's fee, the cashback it earns, the most a
 * partner may earn of it, and the pool's part — the operator's share of RXN's fee, never more than what is left after the
 * cashback and the partner. Null when the fill opens nothing: not a perp, RXN's fee not in a dollar coin, or none.
 */
export function fillPartOf(fill: CashFill, terms: Terms, rules: CupPoolRules = CUP_POOL): FillPart | null {
  if (!isPerpCoin(fill.coin) || !DOLLAR_COINS.has(fill.feeToken) || !(fill.builderFeeMicro > 0)) return null;
  const volumeMicro = notionalMicroOf(fill.px, fill.sz);
  if (volumeMicro === null || volumeMicro <= 0) return null;
  const rxnMicro = fill.builderFeeMicro;
  const share = Math.min(Math.max(0, Math.floor(terms.shareBps)), rules.maxShareBps);
  const partnerBps = Math.min(Math.max(0, Math.floor(terms.partnerBps)), BPS);
  const cashbackMicro = terms.cashback === false ? 0 : fillCashbackMicro(fill);
  const partnerMicro = Math.floor((rxnMicro * partnerBps) / BPS);
  const room = Math.max(0, rxnMicro - cashbackMicro - partnerMicro);
  const poolMicro = Math.min(Math.floor((rxnMicro * share) / BPS), room);
  return { volumeMicro, rxnMicro, cashbackMicro, partnerMicro, poolMicro };
}

/* ———— a wallet's season, fill by fill ———— */

/** A wallet's season counted so far: up to `through`, never again. */
export type CupTally = Readonly<{
  user: string;
  /** The season's first moment: nothing before it counts. */
  from: number;
  /** Fills at or before this moment are counted; the next count starts after it. */
  through: number;
  /** The fills at `through` itself already counted: a page of fills may end inside one millisecond. */
  edge: readonly number[];
  /** Fills counted, and what they gave (`FillPart`), summed. */
  fills: number;
  volumeMicro: number;
  rxnMicro: number;
  cashbackMicro: number;
  partnerMicro: number;
  poolMicro: number;
  /** Volume and the pool's part by UTC day. */
  dayVolume: Readonly<Record<string, number>>;
  dayPool: Readonly<Record<string, number>>;
  /** RXN's fee on the counted fills by UTC day: the day's pool is held to RXN's income of the day by it (`dayAllowanceOf`). */
  dayRxn: Readonly<Record<string, number>>;
  /**
   * The result of every perp fill of the wallet since `from` — closed PnL less each one's whole fee —, wherever placed, its
   * highest, and its deepest fall from a high: only the volume needs proof, the result takes every trade.
   */
  pnlMicro: number;
  peakMicro: number;
  drawdownMicro: number;
  /** The first counted fill's moment, or null before one. */
  firstAt: number | null;
  /** Volume of fills with a builder fee nothing proves RXN's: listed, never counted. */
  unprovenMicro: number;
}>;

export const emptyCupTally = (user: string, from: number): CupTally => ({
  user: user.toLowerCase(),
  from,
  through: from - 1,
  edge: [],
  fills: 0,
  volumeMicro: 0,
  rxnMicro: 0,
  cashbackMicro: 0,
  partnerMicro: 0,
  poolMicro: 0,
  dayVolume: {},
  dayPool: {},
  dayRxn: {},
  pnlMicro: 0,
  peakMicro: 0,
  drawdownMicro: 0,
  firstAt: null,
  unprovenMicro: 0,
});

/** The days a tally traded at least the gate's day: the days that count. */
export const daysOf = (t: Pick<CupTally, "dayVolume">, rules: CupPoolRules = CUP_POOL): number => Object.values(t.dayVolume).filter((v) => v >= rules.gate.minDayVolumeMicro).length;

/** Where a fill stands for the cup: RXN's; not RXN's; preliminary — its proof could not be read. */
export type FillVerdict = Verdict;

type Sums = { fills: number; volumeMicro: number; rxnMicro: number; cashbackMicro: number; partnerMicro: number; poolMicro: number; unprovenMicro: number; firstAt: number | null; dayVolume: Record<string, number>; dayPool: Record<string, number>; dayRxn: Record<string, number> };

const sumsOf = (t: CupTally): Sums => ({ fills: t.fills, volumeMicro: t.volumeMicro, rxnMicro: t.rxnMicro, cashbackMicro: t.cashbackMicro, partnerMicro: t.partnerMicro, poolMicro: t.poolMicro, unprovenMicro: t.unprovenMicro, firstAt: t.firstAt, dayVolume: { ...t.dayVolume }, dayPool: { ...t.dayPool }, dayRxn: { ...(t.dayRxn ?? {}) } });

/** One fill with a builder fee, as its verdict says: RXN's counts, a preliminary one is listed, another's adds nothing. */
function addFill(s: Sums, fill: CupFill, verdict: Verdict, terms: Terms, rules: CupPoolRules): void {
  if (verdict === "not") return;
  if (verdict === "preliminary") {
    s.unprovenMicro += notionalMicroOf(fill.px, fill.sz) ?? 0;
    return;
  }
  const part = fillPartOf(fill, terms, rules);
  if (!part) return;
  s.firstAt = s.firstAt === null ? fill.at : Math.min(s.firstAt, fill.at);
  s.fills += 1;
  s.volumeMicro += part.volumeMicro;
  s.rxnMicro += part.rxnMicro;
  s.cashbackMicro += part.cashbackMicro;
  s.partnerMicro += part.partnerMicro;
  s.poolMicro += part.poolMicro;
  const day = dayOf(fill.at);
  s.dayVolume[day] = (s.dayVolume[day] ?? 0) + part.volumeMicro;
  s.dayPool[day] = (s.dayPool[day] ?? 0) + part.poolMicro;
  s.dayRxn[day] = (s.dayRxn[day] ?? 0) + part.rxnMicro;
}

/**
 * The tally after more of the wallet's fills, all before `until` — each fill counted once: those after `through`, and at
 * `through` itself only those not in `edge`. Every perp fill adds to the result; a fill with a builder fee counts as its
 * verdict says (`verdict`, `fill-proof.ts`).
 */
export function cupTallyOn(tally: CupTally, fills: readonly CupFill[], until: number, verdict: (fill: CupFill) => FillVerdict, terms: Terms, rules: CupPoolRules = CUP_POOL): CupTally {
  let { through, pnlMicro, peakMicro, drawdownMicro } = tally;
  let edge = new Set(tally.edge);
  const sums = sumsOf(tally);
  for (const fill of [...fills].sort((a, b) => a.at - b.at || a.tid - b.tid)) {
    if (fill.at >= until || fill.at < through || (fill.at === through && edge.has(fill.tid))) continue;
    if (fill.at > through) {
      through = fill.at;
      edge = new Set();
    }
    edge.add(fill.tid);
    if (fill.at < tally.from || !isPerpCoin(fill.coin)) continue;
    // The result is of every perp fill of the wallet, wherever placed: a loss closed on another venue's page still counts.
    pnlMicro += fill.pnlMicro - fill.feeMicro;
    peakMicro = Math.max(peakMicro, pnlMicro);
    drawdownMicro = Math.max(drawdownMicro, peakMicro - pnlMicro);
    if (!(fill.builderFeeMicro > 0)) continue;
    addFill(sums, fill, verdict(fill), terms, rules);
  }
  if (until - 1 > through) {
    through = until - 1;
    edge = new Set();
  }
  return { ...tally, ...sums, through, edge: [...edge], pnlMicro, peakMicro, drawdownMicro };
}

/** Whether a fill is past what a tally counted: after `through`, or at it and not among its `edge`. */
export const isNewFill = (t: Pick<CupTally, "through" | "edge">, fill: Pick<CupFill, "at" | "tid">): boolean => fill.at > t.through || (fill.at === t.through && !t.edge.includes(fill.tid));

/* ———— the pool ———— */

/** Each day: what all cups' fills gave the pool, what RXN's own income of the day lets it take, and whether it is reported. */
export type DayAllowance = Readonly<Record<string, Readonly<{ total: number; allowed: number; reported: boolean }>>>;

/**
 * The days' allowance across every cup: on each day the pool takes what its fills gave at the share each was counted at,
 * cut in proportion should RXN's fee on those fills say more than RXN's builder income that day (`income`, micro-USDC; a
 * day not reported yet — 0 until it is). The share now never reaches back: a share lowered or taken away mid-season cuts
 * no day before. `tallies` — every counted wallet of every cup.
 */
export function dayAllowanceOf(tallies: readonly CupTally[], income: Readonly<Record<string, number>>): DayAllowance {
  const pools: Record<string, number> = {};
  const fees: Record<string, number> = {};
  for (const t of tallies) {
    for (const [day, v] of Object.entries(t.dayPool)) pools[day] = (pools[day] ?? 0) + v;
    for (const [day, v] of Object.entries(t.dayRxn ?? {})) fees[day] = (fees[day] ?? 0) + v;
  }
  const out: Record<string, { total: number; allowed: number; reported: boolean }> = {};
  for (const [day, total] of Object.entries(pools)) {
    const earned = Math.max(0, income[day] ?? 0);
    const counted = fees[day] ?? 0;
    // The day's pool as its own fills' share of RXN's fee says it, held to what RXN truly earned that day: the share each
    // fill was counted at stands, whatever the share is now.
    const allowed = counted <= earned ? total : Number((BigInt(total) * BigInt(earned)) / BigInt(Math.max(1, counted)));
    out[day] = { total, allowed: Math.min(total, allowed), reported: income[day] !== undefined };
  }
  return out;
}

export type Pool = Readonly<{
  /** Volume counted, and RXN's fee on it. */
  volumeMicro: number;
  earnedMicro: number;
  /** Off RXN's fee first: the cashback the fills earn, and the partners' most. */
  cashbackMicro: number;
  partnerMicro: number;
  /** The pool's parts of every fill, summed, as RXN's daily income allows them: what the pool may hold. */
  accruedMicro: number;
  /** Counted from the fills of days whose income is not reported yet: it may still come in. */
  heldMicro: number;
  /** Counted from the fills of reported days past what that day's income allows: cut for good. */
  cutMicro: number;
  /** What it holds: whole steps of what accrued, under the ceiling. */
  poolMicro: number;
  /** Whole steps opened. */
  steps: number;
  /** What the next step still needs, and the volume that would bring it at the rate counted so far; null at the ceiling. */
  toNextMicro: number | null;
  toNextVolumeMicro: number | null;
  /** The volume one step takes at the rate counted so far; null before any. */
  stepVolumeMicro: number | null;
  /** RXN's fee less the cashback, the partners' most and the pool — what RXN keeps; never below 0. */
  keptMicro: number;
}>;

/** `part` of a day's pool, as the day allows: `part × allowed ÷ total`, rounded down, exactly. */
const allowedPart = (part: number, a: Readonly<{ total: number; allowed: number; reported: boolean }> | undefined): number =>
  !a || a.total <= 0 ? 0 : Number((BigInt(part) * BigInt(a.allowed)) / BigInt(a.total));

/** A cup's pool from its wallets' tallies; `allowance` — RXN's income each day (none — no ceiling: a made-up season, a test). */
export function poolOf(tallies: readonly CupTally[], rules: CupPoolRules = CUP_POOL, allowance: DayAllowance | null = null): Pool {
  let volume = 0;
  let earned = 0;
  let cashback = 0;
  let partner = 0;
  let counted = 0;
  const days: Record<string, number> = {};
  for (const t of tallies) {
    volume += t.volumeMicro;
    earned += t.rxnMicro;
    cashback += t.cashbackMicro;
    partner += t.partnerMicro;
    counted += t.poolMicro;
    for (const [day, v] of Object.entries(t.dayPool)) days[day] = (days[day] ?? 0) + v;
  }
  let accrued = counted;
  let held = 0;
  let cut = 0;
  if (allowance !== null) {
    accrued = 0;
    for (const [day, v] of Object.entries(days)) {
      const allowed = allowedPart(v, allowance[day]);
      accrued += allowed;
      if (allowance[day]?.reported) cut += v - allowed;
      else held += v - allowed;
    }
  }
  const step = Math.max(1, rules.stepMicro);
  const stepped = Math.floor(accrued / step) * step;
  const pool = rules.capMicro === null ? stepped : Math.min(stepped, rules.capMicro);
  const atCap = rules.capMicro !== null && pool >= rules.capMicro;
  const toNext = atCap ? null : step - (accrued - stepped);
  const per = (micro: number): number | null => (accrued > 0 && volume > 0 ? Math.ceil((micro * volume) / accrued) : null);
  return {
    volumeMicro: volume,
    earnedMicro: earned,
    cashbackMicro: cashback,
    partnerMicro: partner,
    accruedMicro: accrued,
    heldMicro: held,
    cutMicro: cut,
    poolMicro: pool,
    steps: Math.floor(pool / step),
    toNextMicro: toNext,
    toNextVolumeMicro: toNext === null ? null : per(toNext),
    stepVolumeMicro: per(step),
    keptMicro: Math.max(0, earned - cashback - partner - pool),
  };
}

/**
 * What a million dollars of taker volume at Hyperliquid's first tier gives, at the nominal rates (`rules.nominal`): RXN's
 * fee, the cashback, the partner's part, the pool's and what RXN keeps — the projection before any volume is counted, and
 * the operator's numbers before a share is set. `partnerBps` — the partner's share of a trader who came through one.
 */
export function perMillionOf(shareBps: number, partnerBps: number, rules: CupPoolRules = CUP_POOL, cashback = true): Readonly<{ rxnMicro: number; cashbackMicro: number; partnerMicro: number; poolMicro: number; keptMicro: number; stepVolumeMicro: number | null }> {
  const million = 1_000_000 * MICRO;
  const fill: CashFill = {
    at: 0,
    coin: "BTC",
    side: "B",
    px: "1",
    sz: "1000000",
    tid: 0,
    feeMicro: Math.round((million * (rules.nominal.rxnBps + rules.nominal.exchangeBps)) / BPS),
    builderFeeMicro: Math.round((million * rules.nominal.rxnBps) / BPS),
    feeToken: "USDC",
  };
  const part = fillPartOf(fill, { shareBps, partnerBps, cashback }, rules);
  if (!part) return { rxnMicro: 0, cashbackMicro: 0, partnerMicro: 0, poolMicro: 0, keptMicro: 0, stepVolumeMicro: null };
  return {
    rxnMicro: part.rxnMicro,
    cashbackMicro: part.cashbackMicro,
    partnerMicro: part.partnerMicro,
    poolMicro: part.poolMicro,
    keptMicro: part.rxnMicro - part.cashbackMicro - part.partnerMicro - part.poolMicro,
    stepVolumeMicro: part.poolMicro > 0 ? Math.ceil((rules.stepMicro * million) / part.poolMicro) : null,
  };
}

/* ———— the tables ———— */

/** A wallet's quality, from all its perp fills of the season: their result, its deepest fall, and the one over the other. */
export type Quality = Readonly<{ pnlMicro: number; drawdownMicro: number; scoreMilli: number }>;

/** Result over the deepest fall (the fall at least `floorDrawdownMicro`), in thousandths. */
export function qualityOf(t: Pick<CupTally, "pnlMicro" | "drawdownMicro">, rules: CupPoolRules = CUP_POOL): Quality {
  const floor = Math.max(t.drawdownMicro, rules.quality.floorDrawdownMicro, 1);
  return { pnlMicro: t.pnlMicro, drawdownMicro: t.drawdownMicro, scoreMilli: Number((BigInt(t.pnlMicro) * 1000n) / BigInt(floor)) };
}

export type GateMiss = "excluded" | "incomplete" | "volume" | "days";
export type QualityMiss = "days" | "loss";

/** A wallet to place: its tally, and whether the venue gave its history whole. */
export type Entry = Readonly<{ address: string; tally: CupTally; complete: boolean }>;

export type Standing = Readonly<{
  address: string;
  volumeMicro: number;
  days: number;
  /** Why the wallet takes no place, or null. */
  miss: GateMiss | null;
  /** Its place by volume; equal volumes share one. */
  place: number | null;
  quality: Quality;
  qualityMiss: QualityMiss | null;
  qualityPlace: number | null;
}>;

/** Places by a figure, highest first: equal figures share the first place they hold. */
function placesOf<T>(rows: readonly T[], figure: (row: T) => number): Map<T, number> {
  const sorted = [...rows].sort((a, b) => figure(b) - figure(a));
  const out = new Map<T, number>();
  sorted.forEach((row, i) => out.set(row, i > 0 && figure(sorted[i - 1]) === figure(row) ? out.get(sorted[i - 1])! : i + 1));
  return out;
}

/**
 * The season's tables: every wallet with volume counted, each with why it takes no place (never hidden); the wallets that
 * pass the gate placed by volume, and those of them that pass the quality table's own gate placed by result over fall.
 * Placed wallets first, by place; then the rest by volume. `excluded` — wallets the check by hand took out.
 */
export function standingsOf(entries: readonly Entry[], rules: CupPoolRules = CUP_POOL, excluded: ReadonlySet<string> = new Set()): Standing[] {
  // Listed: every wallet with volume counted, or with trades no proof was found for — shown with them, never placed.
  const listed = entries.filter((e) => e.tally.volumeMicro > 0 || e.tally.unprovenMicro > 0);
  const missOf = (e: Entry): GateMiss | null =>
    excluded.has(e.address.toLowerCase()) ? "excluded" : !e.complete ? "incomplete" : e.tally.volumeMicro < rules.gate.minVolumeMicro ? "volume" : daysOf(e.tally, rules) < rules.gate.minDays ? "days" : null;
  const qualityMissOf = (e: Entry): QualityMiss | null => (daysOf(e.tally, rules) < rules.quality.minDays ? "days" : e.tally.pnlMicro <= 0 ? "loss" : null);
  const gated = listed.filter((e) => missOf(e) === null);
  const places = placesOf(gated, (e) => e.tally.volumeMicro);
  const fine = gated.filter((e) => qualityMissOf(e) === null);
  const qualityPlaces = placesOf(fine, (e) => qualityOf(e.tally, rules).scoreMilli);
  const rows = listed.map(
    (e): Standing => ({
      address: e.address.toLowerCase(),
      volumeMicro: e.tally.volumeMicro,
      days: daysOf(e.tally, rules),
      miss: missOf(e),
      place: places.get(e) ?? null,
      quality: qualityOf(e.tally, rules),
      qualityMiss: missOf(e) === null ? qualityMissOf(e) : null,
      qualityPlace: qualityPlaces.get(e) ?? null,
    }),
  );
  return rows.sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || b.volumeMicro - a.volumeMicro || (a.address < b.address ? -1 : 1));
}

/* ———— prizes ———— */

/** A place's nominal share of its track, from the bands: its band's share over the band's places; 0 past the last band. */
export function bandWeight(place: number, bands: readonly Band[]): number {
  const band = bands.find((b) => place >= b.from && place <= b.to);
  return band ? band.bps / (band.to - band.from + 1) : 0;
}

/** Places shared by `count` wallets from `place` on: each takes the average of the places they hold. */
const sharedWeight = (place: number, count: number, bands: readonly Band[]): number => {
  let sum = 0;
  for (let p = place; p < place + count; p += 1) sum += bandWeight(p, bands);
  return sum / count;
};

/**
 * `total` split over weights, in whole micro, the sum exact: each its floor, and the micro left one by one to the largest
 * remainders (the earlier on a tie). No weight above zero — nothing given.
 */
export function splitMicro(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + (w > 0 ? w : 0), 0);
  if (!(total > 0) || !(sum > 0)) return weights.map(() => 0);
  const raw = weights.map((w) => (w > 0 ? (total * w) / sum : 0));
  const out = raw.map((r) => Math.floor(r));
  let left = total - out.reduce((s, v) => s + v, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).filter(({ i }) => weights[i] > 0).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0 && order.length > 0; k = (k + 1) % order.length, left -= 1) out[order[k].i] += 1;
  return out;
}

/** Weights of a table by its places: tied wallets take the average of the places they hold. */
function placeWeights(rows: readonly Standing[], placeOf: (s: Standing) => number | null, bands: readonly Band[]): number[] {
  const counts = new Map<number, number>();
  for (const r of rows) {
    const p = placeOf(r);
    if (p !== null) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  return rows.map((r) => {
    const p = placeOf(r);
    return p === null ? 0 : sharedWeight(p, counts.get(p)!, bands);
  });
}

export type Payout = Readonly<{ address: string; placeMicro: number; rootMicro: number; qualityMicro: number; micro: number }>;

export type Payouts = Readonly<{
  /** Every wallet that passed the gate, in the tables' order; a share under the floor is 0, given to the shares above it. */
  payouts: readonly Payout[];
  paidMicro: number;
  /** Not given at all: no wallet passed the gate, or none reached the floor. */
  leftMicro: number;
}>;

/**
 * The pool split as the season stands: the place part by bands, the root part by √volume over every wallet that passed
 * the gate, the quality part by its bands — or into the place part when no one qualifies for it; shares under the floor
 * go to the shares above it, in proportion. Never more than the pool.
 */
export function payoutsOf(poolMicro: number, standings: readonly Standing[], rules: CupPoolRules = CUP_POOL): Payouts {
  const pool = Math.max(0, Math.floor(poolMicro));
  const gated = standings.filter((s) => s.miss === null && s.place !== null);
  const none = (s: Standing): Payout => ({ address: s.address, placeMicro: 0, rootMicro: 0, qualityMicro: 0, micro: 0 });
  if (pool === 0 || gated.length === 0) return { payouts: gated.map(none), paidMicro: 0, leftMicro: pool };
  let placePart = Math.floor((pool * rules.split.placeBps) / BPS);
  const rootPart = Math.floor((pool * rules.split.rootBps) / BPS);
  let qualityPart = pool - placePart - rootPart;
  const qualityWeights = placeWeights(gated, (s) => s.qualityPlace, rules.quality.bands);
  if (!qualityWeights.some((w) => w > 0)) {
    placePart += qualityPart;
    qualityPart = 0;
  }
  const place = splitMicro(placePart, placeWeights(gated, (s) => s.place, rules.placeBands));
  const root = splitMicro(rootPart, gated.map((s) => Math.sqrt(s.volumeMicro / MICRO)));
  const quality = splitMicro(qualityPart, qualityWeights);
  const sums = gated.map((_, i) => place[i] + root[i] + quality[i]);
  const kept = sums.map((v) => (v >= rules.minPayoutMicro ? v : 0));
  if (!kept.some((v) => v > 0)) return { payouts: gated.map(none), paidMicro: 0, leftMicro: pool };
  // What fell under the floor goes to the shares above it, in proportion — as a part of their place track.
  const under = sums.reduce((s, v, i) => s + (kept[i] === 0 ? v : 0), 0);
  const extra = splitMicro(under, kept);
  const payouts = gated.map((s, i): Payout => (kept[i] === 0 ? none(s) : { address: s.address, placeMicro: place[i] + extra[i], rootMicro: root[i], qualityMicro: quality[i], micro: kept[i] + extra[i] }));
  return { payouts, paidMicro: payouts.reduce((s, p) => s + p.micro, 0), leftMicro: 0 };
}
