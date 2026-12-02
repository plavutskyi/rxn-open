/**
 * Pure analytics engine for the RXN Predictions Journal & Edge Lab:
 * Computes honest portfolio KPIs, a 35-day realized PnL heatmap calendar, per-category edge stats,
 * and odds calibration buckets (implied entry probability vs actual realized win rate).
 *
 * Pure. Zero external imports, zero IO. Relative imports only.
 */

export type JournalOpenItem = Readonly<{
  key: string;
  title: string;
  cls: string;
  side: string;
  shares: number;
  costUsd: number | null;
  valueUsd: number | null;
  unrealizedPnl: number | null;
  entryChance: number | null;
}>;

export type JournalSettledItem = Readonly<{
  key: string;
  title: string;
  cls: string;
  side: string;
  won: boolean;
  known: boolean;
  costUsd: number | null;
  broughtUsd: number | null;
  resultUsd: number | null;
  /** Average implied entry price (costUsd / shares), 0..1, when known. */
  entryChance: number | null;
  settledAt: number;
}>;

export type DailyCalendarCell = Readonly<{
  day: string;
  netUsd: number;
  count: number;
  wins: number;
}>;

export type CategoryEdgeRow = Readonly<{
  cls: string;
  count: number;
  wins: number;
  winRate: number;
  netUsd: number;
}>;

export type CalibrationBucket = Readonly<{
  id: 'low' | 'midLow' | 'midHigh' | 'high';
  min: number;
  max: number;
  count: number;
  wins: number;
  avgImplied: number | null;
  actualWinRate: number | null;
}>;

export type JournalStats = Readonly<{
  openCount: number;
  openValueUsd: number;
  exposureUsd: number;
  unrealizedUsd: number;
  maxPayoutUsd: number;
  settledCount: number;
  knownSettledCount: number;
  wins: number;
  losses: number;
  winRate: number | null;
  realizedUsd: number;
  netTotalUsd: number;
  roiPct: number | null;
  dailyCalendar: readonly DailyCalendarCell[];
  categoryEdge: readonly CategoryEdgeRow[];
  calibration: readonly CalibrationBucket[];
}>;

const DAY_MS = 86_400_000;
const CALENDAR_DAYS = 35;

function utcDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Infer a clean category from event class or fallback title keywords when settled event is off-list. */
export function inferOutcomeClass(cls: string | null | undefined, title: string | null | undefined): string {
  const norm = (cls ?? '').trim().toLowerCase();
  if (norm && norm !== 'other') return norm;
  const text = (title ?? '').toLowerCase();
  if (/\b(btc|eth|sol|hype|xrp|doge|bnb|crypto|bitcoin|ethereum|solana)\b/.test(text)) return 'crypto';
  if (/\b(vs\.?|fc|united|city|nba|nfl|mlb|nhl|ufc|tennis|match|game|win|draw|league|cup)\b/.test(text)) return 'sports';
  if (/\b(fed|fomc|cpi|gdp|rate|inflation|bps|recession|payroll)\b/.test(text)) return 'economics';
  if (/\b(s&p|nasdaq|gold|silver|oil|nvda|tsla|aapl|msft|spcx|stock|close above)\b/.test(text)) return 'markets';
  return 'other';
}

export function computeJournalStats(
  openItems: readonly JournalOpenItem[],
  settledItems: readonly JournalSettledItem[],
  now: number = Date.now(),
): JournalStats {
  let openValueUsd = 0;
  let exposureUsd = 0;
  let unrealizedUsd = 0;
  let maxPayoutUsd = 0;
  let openKnownCost = 0;

  for (const item of openItems) {
    const val = item.valueUsd ?? 0;
    const cost = item.costUsd ?? (item.valueUsd !== null && item.unrealizedPnl !== null ? item.valueUsd - item.unrealizedPnl : val);
    openValueUsd += val;
    exposureUsd += Math.max(0, cost);
    if (item.unrealizedPnl !== null) {
      unrealizedUsd += item.unrealizedPnl;
      openKnownCost += Math.max(0, cost);
    }
    maxPayoutUsd += Math.max(0, item.shares);
  }

  let wins = 0;
  let losses = 0;
  let knownSettledCount = 0;
  let realizedUsd = 0;
  let settledCost = 0;

  const dayMap = new Map<string, { netUsd: number; count: number; wins: number }>();
  const catMap = new Map<string, { count: number; wins: number; netUsd: number }>();
  const calAcc = [
    { id: 'low' as const, min: 0, max: 0.25, count: 0, wins: 0, impliedSum: 0 },
    { id: 'midLow' as const, min: 0.25, max: 0.5, count: 0, wins: 0, impliedSum: 0 },
    { id: 'midHigh' as const, min: 0.5, max: 0.75, count: 0, wins: 0, impliedSum: 0 },
    { id: 'high' as const, min: 0.75, max: 1.01, count: 0, wins: 0, impliedSum: 0 },
  ];

  for (const s of settledItems) {
    if (s.won) wins += 1;
    else losses += 1;

    const net = s.known && s.resultUsd !== null ? s.resultUsd : 0;
    if (s.known && s.resultUsd !== null) {
      knownSettledCount += 1;
      realizedUsd += s.resultUsd;
      settledCost += Math.max(0, s.costUsd ?? 0);
    }

    const day = utcDayKey(s.settledAt);
    const curDay = dayMap.get(day) ?? { netUsd: 0, count: 0, wins: 0 };
    curDay.netUsd += net;
    curDay.count += 1;
    if (s.won) curDay.wins += 1;
    dayMap.set(day, curDay);

    const cat = inferOutcomeClass(s.cls, s.title);
    const curCat = catMap.get(cat) ?? { count: 0, wins: 0, netUsd: 0 };
    curCat.count += 1;
    if (s.won) curCat.wins += 1;
    curCat.netUsd += net;
    catMap.set(cat, curCat);

    if (s.entryChance !== null && s.entryChance > 0 && s.entryChance < 1) {
      const bucket = calAcc.find((b) => s.entryChance! >= b.min && s.entryChance! < b.max);
      if (bucket) {
        bucket.count += 1;
        if (s.won) bucket.wins += 1;
        bucket.impliedSum += s.entryChance;
      }
    }
  }

  const todayStart = Math.floor(now / DAY_MS) * DAY_MS;
  const dailyCalendar: DailyCalendarCell[] = [];
  for (let i = CALENDAR_DAYS - 1; i >= 0; i -= 1) {
    const day = utcDayKey(todayStart - i * DAY_MS);
    const hit = dayMap.get(day);
    dailyCalendar.push({
      day,
      netUsd: hit ? hit.netUsd : 0,
      count: hit ? hit.count : 0,
      wins: hit ? hit.wins : 0,
    });
  }

  const categoryEdge: CategoryEdgeRow[] = [...catMap.entries()]
    .map(([cls, v]) => ({
      cls,
      count: v.count,
      wins: v.wins,
      winRate: v.count > 0 ? v.wins / v.count : 0,
      netUsd: v.netUsd,
    }))
    .sort((a, b) => b.count - a.count || b.netUsd - a.netUsd);

  const calibration: CalibrationBucket[] = calAcc.map((b) => ({
    id: b.id,
    min: b.min,
    max: Math.min(1, b.max),
    count: b.count,
    wins: b.wins,
    avgImplied: b.count > 0 ? b.impliedSum / b.count : null,
    actualWinRate: b.count > 0 ? b.wins / b.count : null,
  }));

  const settledCount = settledItems.length;
  const totalCostBasis = openKnownCost + settledCost;
  const netTotalUsd = realizedUsd + unrealizedUsd;

  return {
    openCount: openItems.length,
    openValueUsd,
    exposureUsd,
    unrealizedUsd,
    maxPayoutUsd,
    settledCount,
    knownSettledCount,
    wins,
    losses,
    winRate: settledCount > 0 ? wins / settledCount : null,
    realizedUsd,
    netTotalUsd,
    roiPct: totalCostBasis > 0 ? (netTotalUsd / totalCostBasis) * 100 : null,
    dailyCalendar,
    categoryEdge,
    calibration,
  };
}
