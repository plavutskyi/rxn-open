/**
 * Deterministic realistic sample dataset for rxn.gg/journal: lets any trader inspect the entire journal
 * workspace — Overview, Equity vs Discipline curve, Calendar heatmap, MFE/MAE scatter, What-If Simulator, Diary,
 * Playbooks, and the live Split Trade Studio with candlestick Replay — in one tap, without connecting a wallet or
 * polluting their real Demo or Live accounts.
 *
 * Pure: deterministic PRNG, no clock calls inside generation (caller passes `anchorMs`), no network, no viem.
 * Relative imports only: `node --test` imports this module directly.
 */

import { bookPath, bookSums, type BookBar, type BookEnd, type BookFill, type BookFunding, type BookLevel, type BookPoint, type BookSide } from "./journal-book.ts";

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export type SampleNote = Readonly<{
  why: string;
  enter: readonly string[];
  exit: readonly string[];
  rating: number;
  memo: string;
  playbookId: string;
}>;

export type SampleTrade = Readonly<{
  id: string;
  coin: string;
  side: BookSide;
  openedAt: number;
  closedAt: number;
  fills: readonly BookFill[];
  funding: readonly BookFunding[];
  feeRxn: number;
  end: BookEnd;
  levels: readonly BookLevel[];
  levelsKnown: boolean;
  plan: Readonly<{ why: string; note: string | null; stop: number; target: number | null; size: number; lot: number; riskUsd: number; rewardUsd: number | null }> | null;
  market: Readonly<{ trend: Readonly<Record<string, "up" | "down" | "flat" | null>>; fundingHourly: number | null; news: number | null }>;
  slippageUsd: number | null;
  price: number;
  fees: number;
  funding$: number;
  net: number;
  peak: number;
  entry: number;
  exit: number;
  bars: readonly BookBar[];
  way: Readonly<{ best: BookPoint | null; worst: BookPoint | null; grain: number }>;
  note: SampleNote;
}>;

export type SampleJournal = Readonly<{
  trades: readonly SampleTrade[];
  diary: Readonly<Record<string, Readonly<{ plan: string; review: string; mood: "calm" | "focused" | "tired" | "tilted" }>>>;
}>;

/** Mulberry32 deterministic PRNG so snapshots and tests stay 100% reproducible. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const rPx = (n: number, dec: number) => Number(n.toFixed(dec));

type MarketSpec = Readonly<{ coin: string; base: number; vol: number; dec: number; lot: number; rxnBps: number }>;

const MARKETS: readonly MarketSpec[] = [
  { coin: "BTC", base: 96400, vol: 0.0014, dec: 1, lot: 0.001, rxnBps: 2 },
  { coin: "SOL", base: 186.4, vol: 0.0026, dec: 2, lot: 0.1, rxnBps: 2 },
  { coin: "ETH", base: 3420, vol: 0.0018, dec: 2, lot: 0.01, rxnBps: 2 },
  { coin: "HYPE", base: 29.8, vol: 0.0034, dec: 3, lot: 1, rxnBps: 2 },
  { coin: "xyz:NVDA", base: 142.5, vol: 0.0016, dec: 2, lot: 0.1, rxnBps: 0.5 },
  { coin: "xyz:GOLD", base: 2684.0, vol: 0.0008, dec: 1, lot: 0.01, rxnBps: 0.5 },
];

type Archetype = "clean-win" | "clean-stop" | "trail-win" | "early-exit" | "revenge-loss" | "moved-stop" | "added-loser" | "no-plan-loss";

/** Build realistic 1m OHLCV candles that pass smoothly through the trade's entry, path excursions, exit, and post-exit. */
function synthBars(args: Readonly<{
  spec: MarketSpec;
  side: BookSide;
  openedAt: number;
  closedAt: number;
  entryPx: number;
  exitPx: number;
  arch: Archetype;
  rand: () => number;
}>): readonly BookBar[] {
  const { spec, side, openedAt, closedAt, entryPx, exitPx, arch, rand } = args;
  const dir = side === "long" ? 1 : -1;
  const start = Math.floor(openedAt / MIN) * MIN - 42 * MIN;
  const end = Math.ceil(closedAt / MIN) * MIN + 26 * MIN;
  const openIdx = Math.round((Math.floor(openedAt / MIN) * MIN - start) / MIN);
  const closeIdx = Math.max(openIdx + 3, Math.round((Math.floor(closedAt / MIN) * MIN - start) / MIN));
  const total = Math.round((end - start) / MIN) + 1;
  const bars: BookBar[] = [];

  // Walk backwards from entryPx for pre-entry context, then smoothly interpolate during trade and after exit.
  const closes = new Array<number>(total);
  closes[openIdx] = entryPx;
  for (let i = openIdx - 1; i >= 0; i -= 1) {
    const drift = -dir * spec.vol * 0.15 + (rand() - 0.5) * spec.vol * 1.4;
    closes[i] = Math.max(spec.base * 0.5, closes[i + 1]! * (1 - drift));
  }
  const span = Math.max(1, closeIdx - openIdx);
  for (let i = openIdx + 1; i <= closeIdx; i += 1) {
    const u = (i - openIdx) / span;
    let target = entryPx + (exitPx - entryPx) * u;
    // Add authentic intra-trade excursions (MFE / MAE) so RunStrip & scatter look real!
    if (arch === "clean-win" || arch === "trail-win") {
      const dip = u < 0.25 ? -dir * entryPx * spec.vol * 1.4 * Math.sin(u * Math.PI * 4) : 0;
      const overshoot = u > 0.55 && u < 0.92 ? dir * entryPx * spec.vol * 1.6 * Math.sin(((u - 0.55) / 0.37) * Math.PI) : 0;
      target += dip + overshoot;
    } else if (arch === "early-exit") {
      target += dir * entryPx * spec.vol * 1.2 * Math.sin(u * Math.PI);
    } else if (arch === "moved-stop" || arch === "added-loser" || arch === "revenge-loss") {
      const fakePop = u < 0.3 ? dir * entryPx * spec.vol * 1.1 * Math.sin((u / 0.3) * Math.PI) : 0;
      target += fakePop;
    }
    const noise = i === closeIdx ? 0 : (rand() - 0.5) * entryPx * spec.vol * 0.7;
    closes[i] = Math.max(spec.base * 0.5, target + noise);
  }
  closes[closeIdx] = exitPx;
  for (let i = closeIdx + 1; i < total; i += 1) {
    const postDrift = arch === "early-exit" ? dir * spec.vol * 0.45 : arch === "clean-win" ? -dir * spec.vol * 0.22 : (rand() - 0.5) * spec.vol * 0.4;
    closes[i] = Math.max(spec.base * 0.5, closes[i - 1]! * (1 + postDrift + (rand() - 0.5) * spec.vol * 1.1));
  }

  for (let i = 0; i < total; i += 1) {
    const t = start + i * MIN;
    const o = i === 0 ? closes[0]! : closes[i - 1]!;
    const c = closes[i]!;
    const wickUp = Math.abs(rand()) * entryPx * spec.vol * 0.65;
    const wickDn = Math.abs(rand()) * entryPx * spec.vol * 0.65;
    const h = rPx(Math.max(o, c) + wickUp, spec.dec);
    const l = rPx(Math.min(o, c) - wickDn, spec.dec);
    const vol = Math.round(120 + rand() * 580 + (i === openIdx || i === closeIdx ? 420 : 0));
    bars.push([t, rPx(o, spec.dec), h, l, rPx(c, spec.dec), vol]);
  }
  return bars;
}

/**
 * Generates 48 realistic trades over the past 28 days (anchored to `anchorMs`, rounded to day start) with:
 * - Positive overall edge (+~$1,480 net) on disciplined setups (`breakout`, `trend`, `bounce`)
 * - Clear identifiable leaks (`revenge` after loss, late-night hour 22:00-23:00 local, `added-loser`, `no-plan`)
 *   so "What costs you money", "Your #1 Edge", "Disciplined vs Actual Curve", and What-If Simulator shine instantly!
 */
export function buildSampleJournal(anchorMs: number): SampleJournal {
  const rand = rng(20261129);
  const baseDay = Math.floor(anchorMs / DAY) * DAY;
  const trades: SampleTrade[] = [];

  // 48 carefully paced scenarios across 27 days (enough for leaksFrom=30!)
  const plan: readonly { daysAgo: number; hour: number; market: number; side: BookSide; durMin: number; arch: Archetype; sizeUsd: number }[] = [
    { daysAgo: 26, hour: 10, market: 0, side: "long", durMin: 34, arch: "clean-win", sizeUsd: 5200 },
    { daysAgo: 26, hour: 14, market: 1, side: "long", durMin: 22, arch: "trail-win", sizeUsd: 3800 },
    { daysAgo: 25, hour: 9, market: 4, side: "long", durMin: 48, arch: "clean-win", sizeUsd: 4400 },
    { daysAgo: 25, hour: 22, market: 2, side: "short", durMin: 18, arch: "no-plan-loss", sizeUsd: 4200 },
    { daysAgo: 24, hour: 11, market: 0, side: "short", durMin: 28, arch: "clean-stop", sizeUsd: 4800 },
    { daysAgo: 24, hour: 11, market: 2, side: "short", durMin: 14, arch: "revenge-loss", sizeUsd: 6200 },
    { daysAgo: 23, hour: 15, market: 1, side: "long", durMin: 41, arch: "clean-win", sizeUsd: 4500 },
    { daysAgo: 23, hour: 16, market: 5, side: "long", durMin: 64, arch: "clean-win", sizeUsd: 5000 },
    { daysAgo: 22, hour: 10, market: 3, side: "long", durMin: 19, arch: "early-exit", sizeUsd: 3200 },
    { daysAgo: 21, hour: 14, market: 0, side: "long", durMin: 52, arch: "clean-win", sizeUsd: 5600 },
    { daysAgo: 21, hour: 22, market: 2, side: "long", durMin: 25, arch: "added-loser", sizeUsd: 7800 },
    { daysAgo: 20, hour: 9, market: 4, side: "long", durMin: 38, arch: "trail-win", sizeUsd: 4200 },
    { daysAgo: 20, hour: 13, market: 1, side: "short", durMin: 27, arch: "clean-win", sizeUsd: 4000 },
    { daysAgo: 19, hour: 15, market: 0, side: "short", durMin: 17, arch: "clean-stop", sizeUsd: 4600 },
    { daysAgo: 19, hour: 15, market: 2, side: "long", durMin: 16, arch: "revenge-loss", sizeUsd: 6800 },
    { daysAgo: 18, hour: 10, market: 5, side: "long", durMin: 55, arch: "clean-win", sizeUsd: 4800 },
    { daysAgo: 18, hour: 14, market: 1, side: "long", durMin: 31, arch: "clean-win", sizeUsd: 4400 },
    { daysAgo: 17, hour: 22, market: 3, side: "short", durMin: 21, arch: "moved-stop", sizeUsd: 5400 },
    { daysAgo: 16, hour: 11, market: 0, side: "long", durMin: 45, arch: "trail-win", sizeUsd: 5500 },
    { daysAgo: 16, hour: 15, market: 4, side: "short", durMin: 29, arch: "early-exit", sizeUsd: 3600 },
    { daysAgo: 15, hour: 10, market: 1, side: "long", durMin: 36, arch: "clean-win", sizeUsd: 4700 },
    { daysAgo: 15, hour: 22, market: 2, side: "short", durMin: 19, arch: "added-loser", sizeUsd: 8200 },
    { daysAgo: 14, hour: 14, market: 0, side: "long", durMin: 48, arch: "clean-win", sizeUsd: 6000 },
    { daysAgo: 14, hour: 16, market: 3, side: "long", durMin: 24, arch: "clean-win", sizeUsd: 3900 },
    { daysAgo: 13, hour: 9, market: 2, side: "short", durMin: 16, arch: "clean-stop", sizeUsd: 4200 },
    { daysAgo: 13, hour: 9, market: 2, side: "long", durMin: 15, arch: "revenge-loss", sizeUsd: 7100 },
    { daysAgo: 12, hour: 11, market: 4, side: "long", durMin: 42, arch: "clean-win", sizeUsd: 4600 },
    { daysAgo: 12, hour: 15, market: 1, side: "long", durMin: 26, arch: "trail-win", sizeUsd: 4300 },
    { daysAgo: 11, hour: 22, market: 2, side: "short", durMin: 23, arch: "no-plan-loss", sizeUsd: 5100 },
    { daysAgo: 10, hour: 10, market: 0, side: "long", durMin: 39, arch: "clean-win", sizeUsd: 5800 },
    { daysAgo: 10, hour: 14, market: 5, side: "long", durMin: 58, arch: "clean-win", sizeUsd: 5200 },
    { daysAgo: 9, hour: 16, market: 1, side: "short", durMin: 21, arch: "early-exit", sizeUsd: 3700 },
    { daysAgo: 8, hour: 11, market: 3, side: "long", durMin: 18, arch: "clean-stop", sizeUsd: 3500 },
    { daysAgo: 8, hour: 11, market: 2, side: "short", durMin: 12, arch: "revenge-loss", sizeUsd: 6900 },
    { daysAgo: 7, hour: 14, market: 0, side: "long", durMin: 46, arch: "clean-win", sizeUsd: 6200 },
    { daysAgo: 7, hour: 15, market: 4, side: "long", durMin: 35, arch: "clean-win", sizeUsd: 4800 },
    { daysAgo: 6, hour: 22, market: 2, side: "long", durMin: 28, arch: "added-loser", sizeUsd: 8600 },
    { daysAgo: 5, hour: 10, market: 1, side: "long", durMin: 33, arch: "trail-win", sizeUsd: 4600 },
    { daysAgo: 5, hour: 14, market: 5, side: "short", durMin: 49, arch: "clean-win", sizeUsd: 4900 },
    { daysAgo: 4, hour: 11, market: 0, side: "short", durMin: 24, arch: "clean-stop", sizeUsd: 4500 },
    { daysAgo: 4, hour: 11, market: 2, side: "long", durMin: 13, arch: "revenge-loss", sizeUsd: 6600 },
    { daysAgo: 3, hour: 10, market: 0, side: "long", durMin: 44, arch: "clean-win", sizeUsd: 6400 },
    { daysAgo: 3, hour: 15, market: 1, side: "long", durMin: 29, arch: "clean-win", sizeUsd: 4900 },
    { daysAgo: 2, hour: 22, market: 3, side: "short", durMin: 26, arch: "moved-stop", sizeUsd: 5900 },
    { daysAgo: 2, hour: 14, market: 4, side: "long", durMin: 37, arch: "trail-win", sizeUsd: 5100 },
    { daysAgo: 1, hour: 10, market: 0, side: "long", durMin: 41, arch: "clean-win", sizeUsd: 6500 },
    { daysAgo: 1, hour: 14, market: 1, side: "long", durMin: 32, arch: "clean-win", sizeUsd: 5200 },
    { daysAgo: 0, hour: 9, market: 0, side: "long", durMin: 27, arch: "trail-win", sizeUsd: 6100 },
  ];

  let prevClose = 0;
  for (let idx = 0; idx < plan.length; idx += 1) {
    const p = plan[idx]!;
    const spec = MARKETS[p.market]!;
    const dir = p.side === "long" ? 1 : -1;
    // Place revenge trades 6 minutes after previous loss close so afterLossIds detects them reliably!
    let openedAt = baseDay - p.daysAgo * DAY + p.hour * HOUR + Math.round((5 + rand() * 20) * MIN);
    if (p.arch === "revenge-loss" && prevClose > 0) openedAt = prevClose + 6 * MIN;
    const closedAt = openedAt + p.durMin * MIN;
    prevClose = closedAt;

    const entryPx = rPx(spec.base * (0.97 + rand() * 0.06), spec.dec);
    const qty = Math.max(spec.lot, Number((p.sizeUsd / entryPx).toFixed(spec.lot < 0.01 ? 3 : spec.lot < 1 ? 1 : 0)));
    const riskPct = spec.vol * 5.2;
    const stopPx = rPx(entryPx * (1 - dir * riskPct), spec.dec);
    const targetPx = rPx(entryPx * (1 + dir * riskPct * 2.3), spec.dec);
    const riskUsd = r2(Math.abs(entryPx - stopPx) * qty);
    const rewardUsd = r2(Math.abs(targetPx - entryPx) * qty);

    const buySide = p.side === "long" ? "buy" : "sell";
    const sellSide = p.side === "long" ? "sell" : "buy";
    const feeRate = (4.5 + spec.rxnBps) / 10_000;
    const rxnShare = spec.rxnBps / (4.5 + spec.rxnBps);

    const fills: BookFill[] = [];
    const levels: BookLevel[] = [];
    let end: BookEnd = "close";
    let hasPlan = p.arch !== "no-plan-loss" && p.arch !== "revenge-loss";
    let exitPx = entryPx;

    if (p.arch === "clean-win") {
      exitPx = targetPx;
      end = "take-profit";
      const half = Number((qty / 2).toFixed(4));
      const rest = Number((qty - half).toFixed(4));
      const midPx = rPx(entryPx + (targetPx - entryPx) * 0.52, spec.dec);
      fills.push({ t: openedAt, px: entryPx, sz: qty, side: buySide, fee: r2(entryPx * qty * feeRate) });
      fills.push({ t: openedAt + Math.round(p.durMin * 0.55) * MIN, px: midPx, sz: half, side: sellSide, fee: r2(midPx * half * feeRate * 0.6) });
      fills.push({ t: closedAt, px: targetPx, sz: rest, side: sellSide, fee: r2(targetPx * rest * feeRate * 0.5) });
      levels.push({ kind: "stop", px: stopPx, from: openedAt, to: openedAt + Math.round(p.durMin * 0.55) * MIN });
      levels.push({ kind: "stop", px: entryPx, from: openedAt + Math.round(p.durMin * 0.55) * MIN, to: closedAt });
      levels.push({ kind: "take-profit", px: targetPx, from: openedAt, to: closedAt });
    } else if (p.arch === "trail-win") {
      exitPx = rPx(entryPx * (1 + dir * riskPct * 1.85), spec.dec);
      end = "stop";
      fills.push({ t: openedAt, px: entryPx, sz: qty, side: buySide, fee: r2(entryPx * qty * feeRate) });
      fills.push({ t: closedAt, px: exitPx, sz: qty, side: sellSide, fee: r2(exitPx * qty * feeRate) });
      levels.push({ kind: "stop", px: stopPx, from: openedAt, to: openedAt + Math.round(p.durMin * 0.4) * MIN });
      levels.push({ kind: "stop", px: exitPx, from: openedAt + Math.round(p.durMin * 0.4) * MIN, to: closedAt });
      levels.push({ kind: "take-profit", px: targetPx, from: openedAt, to: closedAt });
    } else if (p.arch === "early-exit") {
      exitPx = rPx(entryPx * (1 + dir * riskPct * 0.85), spec.dec);
      end = "close";
      fills.push({ t: openedAt, px: entryPx, sz: qty, side: buySide, fee: r2(entryPx * qty * feeRate) });
      fills.push({ t: closedAt, px: exitPx, sz: qty, side: sellSide, fee: r2(exitPx * qty * feeRate) });
      levels.push({ kind: "stop", px: stopPx, from: openedAt, to: closedAt });
      levels.push({ kind: "take-profit", px: targetPx, from: openedAt, to: closedAt });
    } else if (p.arch === "clean-stop") {
      exitPx = stopPx;
      end = "stop";
      fills.push({ t: openedAt, px: entryPx, sz: qty, side: buySide, fee: r2(entryPx * qty * feeRate) });
      fills.push({ t: closedAt, px: stopPx, sz: qty, side: sellSide, fee: r2(stopPx * qty * feeRate) });
      levels.push({ kind: "stop", px: stopPx, from: openedAt, to: closedAt });
      levels.push({ kind: "take-profit", px: targetPx, from: openedAt, to: closedAt });
    } else if (p.arch === "moved-stop") {
      const movedPx = rPx(entryPx * (1 - dir * riskPct * 1.9), spec.dec);
      exitPx = movedPx;
      end = "stop";
      fills.push({ t: openedAt, px: entryPx, sz: qty, side: buySide, fee: r2(entryPx * qty * feeRate) });
      fills.push({ t: closedAt, px: movedPx, sz: qty, side: sellSide, fee: r2(movedPx * qty * feeRate) });
      levels.push({ kind: "stop", px: stopPx, from: openedAt, to: openedAt + Math.round(p.durMin * 0.45) * MIN });
      levels.push({ kind: "stop", px: movedPx, from: openedAt + Math.round(p.durMin * 0.45) * MIN, to: closedAt });
      levels.push({ kind: "take-profit", px: targetPx, from: openedAt, to: closedAt });
    } else if (p.arch === "added-loser") {
      const addPx = rPx(entryPx * (1 - dir * riskPct * 0.65), spec.dec);
      exitPx = rPx(entryPx * (1 - dir * riskPct * 1.45), spec.dec);
      end = "close";
      const first = Number((qty * 0.55).toFixed(4));
      const add = Number((qty - first).toFixed(4));
      fills.push({ t: openedAt, px: entryPx, sz: first, side: buySide, fee: r2(entryPx * first * feeRate) });
      fills.push({ t: openedAt + Math.round(p.durMin * 0.42) * MIN, px: addPx, sz: add, side: buySide, fee: r2(addPx * add * feeRate) });
      fills.push({ t: closedAt, px: exitPx, sz: qty, side: sellSide, fee: r2(exitPx * qty * feeRate) });
      levels.push({ kind: "stop", px: stopPx, from: openedAt, to: openedAt + Math.round(p.durMin * 0.42) * MIN });
    } else {
      // revenge-loss or no-plan-loss
      exitPx = rPx(entryPx * (1 - dir * riskPct * 1.35), spec.dec);
      end = "close";
      fills.push({ t: openedAt, px: entryPx, sz: qty, side: buySide, fee: r2(entryPx * qty * feeRate) });
      fills.push({ t: closedAt, px: exitPx, sz: qty, side: sellSide, fee: r2(exitPx * qty * feeRate) });
    }

    const funding: BookFunding[] = p.durMin >= 40 ? [{ t: Math.ceil(openedAt / HOUR) * HOUR, usdc: r2((rand() - 0.55) * 0.6) }] : [];
    const sums = bookSums(fills, funding);
    const feeRxn = r2(sums.fees * rxnShare);
    const bars = synthBars({ spec, side: p.side, openedAt, closedAt, entryPx, exitPx, arch: p.arch, rand });
    const path = bookPath({ fills, funding, bars, grain: MIN });

    const noteByArch: Record<Archetype, SampleNote> = {
      "clean-win": { why: "Breakout of local resistance on rising volume", enter: ["breakout", "trend"], exit: ["target"], rating: 5, memo: "Moved stop to break-even after partial take — clean execution.", playbookId: "pb-breakout" },
      "trail-win": { why: "Pullback to trend support with strong bid depth", enter: ["trend", "bounce"], exit: ["trail"], rating: 5, memo: "Let the runner work; trailing stop locked in 1.8R.", playbookId: "pb-trend" },
      "early-exit": { why: "Support bounce inside range", enter: ["bounce", "range"], exit: ["fear"], rating: 3, memo: "Closed too early on minor pullback; target filled 12m later.", playbookId: "pb-bounce" },
      "clean-stop": { why: "Level breakout failed to hold", enter: ["breakout"], exit: ["stop"], rating: 4, memo: "Good process — respected planned -1R stop without hesitation.", playbookId: "pb-breakout" },
      "moved-stop": { why: "Counter-trend reversal entry", enter: ["reversal"], exit: ["stop"], rating: 1, memo: "Widened stop hoping for bounce — turned -1R into -1.9R.", playbookId: "pb-bounce" },
      "added-loser": { why: "Averaged down against momentum late at night", enter: ["reversal"], exit: ["fear"], rating: 1, memo: "Never add to a red trade after 22:00. Set a strict daily guard.", playbookId: "pb-bounce" },
      "revenge-loss": { why: "Immediate re-entry to win back previous stop", enter: ["momentum"], exit: ["signal"], rating: 1, memo: "Revenge trade 6m after stop. Need a 15m cooldown lock.", playbookId: "pb-breakout" },
      "no-plan-loss": { why: "Late-night impulse entry without stop", enter: ["news"], exit: ["fear"], rating: 2, memo: "Entered without ticket plan — close terminal after 21:00.", playbookId: "pb-trend" },
    };

    const planObj = hasPlan
      ? { why: p.arch === "clean-win" || p.arch === "clean-stop" ? "level" : "trend", note: null, stop: stopPx, target: targetPx, size: p.arch === "added-loser" ? Number((qty * 0.55).toFixed(4)) : qty, lot: spec.lot, riskUsd, rewardUsd }
      : null;

    const trendDir = p.side === "long" ? (p.arch === "clean-win" || p.arch === "trail-win" ? "up" : "down") : p.arch === "clean-win" ? "down" : "up";

    trades.push({
      id: `${spec.coin}:${p.side}:${openedAt}`,
      coin: spec.coin,
      side: p.side,
      openedAt,
      closedAt,
      fills,
      funding,
      feeRxn,
      end,
      levels,
      levelsKnown: true,
      plan: planObj,
      market: { trend: { "1h": trendDir, "4h": trendDir, "1d": p.arch === "moved-stop" ? "flat" : trendDir }, fundingHourly: 0.00012, news: idx % 5 === 0 ? 1 : 0 },
      slippageUsd: r2(-Math.abs(rand() * 0.45)),
      price: sums.price,
      fees: sums.fees,
      funding$: sums.funding,
      net: r2(sums.price - sums.fees + sums.funding),
      peak: sums.peak,
      entry: sums.entry ?? entryPx,
      exit: sums.exit ?? exitPx,
      bars,
      way: { best: path.best, worst: path.worst, grain: MIN },
      note: noteByArch[p.arch],
    });
  }

  trades.sort((a, b) => b.closedAt - a.closedAt);

  // Sample diary entries anchored to the newest day and week
  const d0 = new Date(baseDay).toISOString().slice(0, 10);
  const d1 = new Date(baseDay - DAY).toISOString().slice(0, 10);
  const diary = {
    [d0]: { plan: "Focus on BTC & SOL breakouts during NY open. No trades after 21:00.", review: "Clean morning trail on BTC — stuck to plan and stopped on green.", mood: "focused" as const },
    [d1]: { plan: "Wait for clean level retests on BTC and SOL; strict -1R stop.", review: "Two A+ setups executed cleanly. Discipline score trending up.", mood: "calm" as const },
  };

  return { trades, diary };
}
