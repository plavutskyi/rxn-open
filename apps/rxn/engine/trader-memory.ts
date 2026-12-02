/**
 * Pure Trader Memory & Personal Focus Engine.
 *
 * Computes deterministic, post-fee, sample-gated trading memory directly from the trader's own
 * closed trades, strategies, strategy adherence tags, and rule breaks:
 * - Best & weakest markets, 4-hour local sessions, and setup tags (>= 3 trades per bucket)
 * - Strategy adherence edge (On-Strategy vs Off-Strategy & top strategy version)
 * - Recurring costly mistakes with concrete trade IDs so the trader can inspect examples in 1 click
 * - Compact device-local focus snapshot (`DeviceFocusSnapshot`) shared with `/screener`
 * - Strict, non-advisory AI Memory Review request/response validation
 * - Pre-trade strategy & intent matching from Ticket2 -> Journal
 *
 * Pure module: zero DOM, React, storage, or network dependencies. Relative imports only.
 */

import type { ProTrade } from './journal-pro.ts';
import { strategyJournalStatsOf, type StrategyTradeTag, type UserStrategy } from './strategies.ts';
import type { HourBlockKey } from './workspace-day.ts';

export const MIN_MEMORY_BUCKET = 3;
export const SUFFICIENT_MEMORY_TRADES = 10;
export const HOUR_BLOCKS: readonly HourBlockKey[] = ['00-04', '04-08', '08-12', '12-16', '16-20', '20-24'];

const round2 = (n: number) => Math.round(n * 100) / 100;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function localHourBlockOf(ms: number, tzOffsetMin = 0): HourBlockKey {
  const localMs = ms - tzOffsetMin * 60_000;
  const h = new Date(localMs).getUTCHours();
  return HOUR_BLOCKS[Math.min(5, Math.max(0, Math.floor(h / 4)))]!;
}

export type MemoryCoinStat = Readonly<{
  coin: string;
  trades: number;
  wins: number;
  winShare: number;
  netUsd: number;
}>;

export type MemoryHourStat = Readonly<{
  block: HourBlockKey;
  trades: number;
  wins: number;
  winShare: number;
  netUsd: number;
}>;

export type MemoryTagStat = Readonly<{
  tag: string;
  trades: number;
  wins: number;
  winShare: number;
  netUsd: number;
}>;

export type MemoryMistakeKind =
  | 'off_strategy'
  | 'no_plan'
  | 'rule_breaks'
  | 'weak_session'
  | 'weak_coin'
  | 'fear_exit';

export type MemoryMistakeExample = Readonly<{
  id: string;
  coin: string;
  netUsd: number;
  closedAt: number;
}>;

export type MemoryMistake = Readonly<{
  kind: MemoryMistakeKind;
  /** Optional subject key (e.g. coin symbol or 4-hour block). */
  subject: string | null;
  count: number;
  netUsd: number;
  examples: readonly MemoryMistakeExample[];
}>;

export type MemoryStrategyEdge = Readonly<{
  onCount: number;
  onNetUsd: number;
  onWinShare: number;
  offCount: number;
  offNetUsd: number;
  offWinShare: number;
  untaggedCount: number;
  topStrategy: Readonly<{
    strategyId: string;
    name: string;
    builtin: boolean;
    version: string;
    trades: number;
    netUsd: number;
    winShare: number;
  }> | null;
}>;

export type TraderMemoryReport = Readonly<{
  totalTrades: number;
  sufficient: boolean;
  netUsd: number;
  winShare: number;
  currentBlock: HourBlockKey;
  currentBlockTone: 'strong' | 'weak' | 'neutral';
  bestCoins: readonly MemoryCoinStat[];
  weakCoins: readonly MemoryCoinStat[];
  hours: readonly MemoryHourStat[];
  bestHour: MemoryHourStat | null;
  weakHour: MemoryHourStat | null;
  bestTag: MemoryTagStat | null;
  weakTag: MemoryTagStat | null;
  strategyEdge: MemoryStrategyEdge;
  mistakes: readonly MemoryMistake[];
}>;

export type TraderMemoryInput = Readonly<{
  trades: readonly ProTrade[];
  strategies: readonly UserStrategy[];
  strategyTags: Readonly<Record<string, StrategyTradeTag>>;
  broke: ReadonlyMap<string, readonly string[]>;
  tzOffsetMin?: number;
  nowMs?: number;
}>;

function topExamples(list: readonly ProTrade[], limit = 3): readonly MemoryMistakeExample[] {
  return [...list]
    .sort((a, b) => a.net - b.net || b.closedAt - a.closedAt)
    .slice(0, limit)
    .map((t) => ({ id: t.id, coin: t.coin, netUsd: round2(t.net), closedAt: t.closedAt }));
}

export function buildTraderMemory(input: TraderMemoryInput): TraderMemoryReport {
  const tzOffsetMin = finite(input.tzOffsetMin) ? input.tzOffsetMin : 0;
  const nowMs = finite(input.nowMs) ? input.nowMs : Date.now();
  const currentBlock = localHourBlockOf(nowMs, tzOffsetMin);

  const trades = input.trades.filter((t) => finite(t.net) && finite(t.openedAt) && finite(t.closedAt));
  const totalTrades = trades.length;
  const totalNet = round2(trades.reduce((sum, t) => sum + t.net, 0));
  const totalWins = trades.filter((t) => t.net > 0).length;
  const winShare = totalTrades > 0 ? totalWins / totalTrades : 0;

  // 1. Markets
  const byCoin = new Map<string, { trades: number; wins: number; net: number; list: ProTrade[] }>();
  // 2. 4-hour local blocks (all 6 initialized for crisp chart rendering)
  const byHour = new Map<HourBlockKey, { trades: number; wins: number; net: number; list: ProTrade[] }>();
  for (const b of HOUR_BLOCKS) byHour.set(b, { trades: 0, wins: 0, net: 0, list: [] });
  // 3. Setup tags
  const byTag = new Map<string, { trades: number; wins: number; net: number }>();

  for (const t of trades) {
    const coinKey = t.coin.toUpperCase();
    const c = byCoin.get(coinKey) ?? { trades: 0, wins: 0, net: 0, list: [] };
    c.trades += 1;
    if (t.net > 0) c.wins += 1;
    c.net += t.net;
    c.list.push(t);
    byCoin.set(coinKey, c);

    const hKey = localHourBlockOf(t.openedAt, tzOffsetMin);
    const h = byHour.get(hKey)!;
    h.trades += 1;
    if (t.net > 0) h.wins += 1;
    h.net += t.net;
    h.list.push(t);

    for (const rawTag of t.tags) {
      const tag = rawTag.trim();
      if (!tag) continue;
      const g = byTag.get(tag) ?? { trades: 0, wins: 0, net: 0 };
      g.trades += 1;
      if (t.net > 0) g.wins += 1;
      g.net += t.net;
      byTag.set(tag, g);
    }
  }

  const coinStats: MemoryCoinStat[] = [...byCoin.entries()]
    .filter(([, a]) => a.trades >= MIN_MEMORY_BUCKET)
    .map(([coin, a]) => ({
      coin,
      trades: a.trades,
      wins: a.wins,
      winShare: a.wins / a.trades,
      netUsd: round2(a.net),
    }));

  const bestCoins = coinStats
    .filter((c) => c.netUsd > 0)
    .sort((a, b) => b.netUsd - a.netUsd || b.trades - a.trades)
    .slice(0, 3);

  const weakCoins = coinStats
    .filter((c) => c.netUsd < 0)
    .sort((a, b) => a.netUsd - b.netUsd || b.trades - a.trades)
    .slice(0, 3);

  const hours: MemoryHourStat[] = HOUR_BLOCKS.map((block) => {
    const a = byHour.get(block)!;
    return {
      block,
      trades: a.trades,
      wins: a.wins,
      winShare: a.trades > 0 ? a.wins / a.trades : 0,
      netUsd: round2(a.net),
    };
  });

  const qualifiedHours = hours.filter((h) => h.trades >= MIN_MEMORY_BUCKET);
  const bestHour =
    qualifiedHours
      .filter((h) => h.netUsd > 0)
      .sort((a, b) => b.netUsd - a.netUsd || b.trades - a.trades)[0] ?? null;
  const weakHour =
    qualifiedHours
      .filter((h) => h.netUsd < 0)
      .sort((a, b) => a.netUsd - b.netUsd || b.trades - a.trades)[0] ?? null;

  const curStat = hours.find((h) => h.block === currentBlock);
  const currentBlockTone: 'strong' | 'weak' | 'neutral' =
    curStat && curStat.trades >= MIN_MEMORY_BUCKET
      ? curStat.netUsd > 0
        ? 'strong'
        : curStat.netUsd < 0
          ? 'weak'
          : 'neutral'
      : 'neutral';

  const tagStats: MemoryTagStat[] = [...byTag.entries()]
    .filter(([, a]) => a.trades >= MIN_MEMORY_BUCKET)
    .map(([tag, a]) => ({
      tag,
      trades: a.trades,
      wins: a.wins,
      winShare: a.wins / a.trades,
      netUsd: round2(a.net),
    }));

  const bestTag =
    tagStats
      .filter((g) => g.netUsd > 0)
      .sort((a, b) => b.netUsd - a.netUsd || b.trades - a.trades)[0] ?? null;
  const weakTag =
    tagStats
      .filter((g) => g.netUsd < 0)
      .sort((a, b) => a.netUsd - b.netUsd || b.trades - a.trades)[0] ?? null;

  // 4. Strategy adherence edge
  const stratSum = strategyJournalStatsOf(trades, input.strategyTags, input.strategies);
  let topStrategy: MemoryStrategyEdge['topStrategy'] = null;
  for (const card of stratSum.cards) {
    if (card.on.count < MIN_MEMORY_BUCKET) continue;
    // Prefer best specific version with >= 2 trades, else card aggregate
    const bestVer = [...card.versions]
      .filter((ver) => ver.on.count >= 2)
      .sort((a, b) => b.on.net - a.on.net)[0];
    const candidate = {
      strategyId: card.strategyId,
      name: card.name,
      builtin: card.builtin,
      version: bestVer ? bestVer.version : card.currentVersion,
      trades: bestVer ? bestVer.on.count : card.on.count,
      netUsd: round2(bestVer ? bestVer.on.net : card.on.net),
      winShare: bestVer ? bestVer.on.winShare : card.on.winShare,
    };
    if (candidate.netUsd > 0 && (!topStrategy || candidate.netUsd > topStrategy.netUsd)) {
      topStrategy = candidate;
    }
  }

  const strategyEdge: MemoryStrategyEdge = {
    onCount: stratSum.onAll.count,
    onNetUsd: round2(stratSum.onAll.net),
    onWinShare: stratSum.onAll.winShare,
    offCount: stratSum.offAll.count,
    offNetUsd: round2(stratSum.offAll.net),
    offWinShare: stratSum.offAll.winShare,
    untaggedCount: stratSum.untagged.count,
    topStrategy,
  };

  // 5. Recurring costly mistakes (honest, thresholded, concrete trade examples)
  const mistakes: MemoryMistake[] = [];

  const offTrades = trades.filter((t) => input.strategyTags[t.id]?.adherence === 'off');
  const offNet = round2(offTrades.reduce((s, t) => s + t.net, 0));
  if (offTrades.length >= 2 && offNet < 0) {
    mistakes.push({
      kind: 'off_strategy',
      subject: null,
      count: offTrades.length,
      netUsd: offNet,
      examples: topExamples(offTrades),
    });
  }

  const brokenTrades = trades.filter((t) => (input.broke.get(t.id)?.length ?? 0) > 0);
  const brokenNet = round2(brokenTrades.reduce((s, t) => s + t.net, 0));
  if (brokenTrades.length >= 2 && brokenNet < 0) {
    mistakes.push({
      kind: 'rule_breaks',
      subject: null,
      count: brokenTrades.length,
      netUsd: brokenNet,
      examples: topExamples(brokenTrades),
    });
  }

  const noPlanTrades = trades.filter((t) => t.plan === null);
  const noPlanNet = round2(noPlanTrades.reduce((s, t) => s + t.net, 0));
  if (noPlanTrades.length >= MIN_MEMORY_BUCKET && noPlanNet < 0) {
    mistakes.push({
      kind: 'no_plan',
      subject: null,
      count: noPlanTrades.length,
      netUsd: noPlanNet,
      examples: topExamples(noPlanTrades),
    });
  }

  if (weakHour) {
    const hList = byHour.get(weakHour.block)?.list ?? [];
    mistakes.push({
      kind: 'weak_session',
      subject: weakHour.block,
      count: weakHour.trades,
      netUsd: weakHour.netUsd,
      examples: topExamples(hList),
    });
  }

  if (weakCoins[0]) {
    const cList = byCoin.get(weakCoins[0].coin)?.list ?? [];
    mistakes.push({
      kind: 'weak_coin',
      subject: weakCoins[0].coin,
      count: weakCoins[0].trades,
      netUsd: weakCoins[0].netUsd,
      examples: topExamples(cList),
    });
  }

  const fearTrades = trades.filter((t) => t.tags.includes('fear'));
  const fearNet = round2(fearTrades.reduce((s, t) => s + t.net, 0));
  if (fearTrades.length >= 2 && fearNet < 0) {
    mistakes.push({
      kind: 'fear_exit',
      subject: null,
      count: fearTrades.length,
      netUsd: fearNet,
      examples: topExamples(fearTrades),
    });
  }

  mistakes.sort((a, b) => a.netUsd - b.netUsd || b.count - a.count);

  return {
    totalTrades,
    sufficient: totalTrades >= SUFFICIENT_MEMORY_TRADES,
    netUsd: totalNet,
    winShare,
    currentBlock,
    currentBlockTone,
    bestCoins,
    weakCoins,
    hours,
    bestHour,
    weakHour,
    bestTag,
    weakTag,
    strategyEdge,
    mistakes: mistakes.slice(0, 4),
  };
}

// ---------- Compact Device-Local Focus Snapshot (Journal -> Screener Bridge) ----------

export type DeviceFocusSnapshot = Readonly<{
  v: 1;
  source: 'live' | 'demo';
  updatedAt: number;
  totalTrades: number;
  winRatePct: number;
  netUsd: number;
  bestCoin: Readonly<{ coin: string; trades: number; winRatePct: number; netUsd: number }> | null;
  weakCoin: Readonly<{ coin: string; trades: number; winRatePct: number; netUsd: number }> | null;
  bestBlock: Readonly<{ block: HourBlockKey; trades: number; netUsd: number }> | null;
  weakBlock: Readonly<{ block: HourBlockKey; trades: number; netUsd: number }> | null;
  topStrategy: Readonly<{ name: string; builtin: boolean; version: string; netUsd: number; trades: number }> | null;
  onStrategyNetUsd: number | null;
  offStrategyNetUsd: number | null;
}>;

export function buildDeviceFocusSnapshot(
  report: TraderMemoryReport,
  source: 'live' | 'demo',
  nowMs = Date.now(),
): DeviceFocusSnapshot | null {
  if (report.totalTrades < MIN_MEMORY_BUCKET) return null;
  const bestC = report.bestCoins[0] ?? null;
  const weakC = report.weakCoins[0] ?? null;
  return {
    v: 1,
    source,
    updatedAt: nowMs,
    totalTrades: report.totalTrades,
    winRatePct: Math.round(report.winShare * 100),
    netUsd: report.netUsd,
    bestCoin: bestC
      ? { coin: bestC.coin, trades: bestC.trades, winRatePct: Math.round(bestC.winShare * 100), netUsd: bestC.netUsd }
      : null,
    weakCoin: weakC
      ? { coin: weakC.coin, trades: weakC.trades, winRatePct: Math.round(weakC.winShare * 100), netUsd: weakC.netUsd }
      : null,
    bestBlock: report.bestHour
      ? { block: report.bestHour.block, trades: report.bestHour.trades, netUsd: report.bestHour.netUsd }
      : null,
    weakBlock: report.weakHour
      ? { block: report.weakHour.block, trades: report.weakHour.trades, netUsd: report.weakHour.netUsd }
      : null,
    topStrategy: report.strategyEdge.topStrategy
      ? {
          name: report.strategyEdge.topStrategy.name,
          builtin: report.strategyEdge.topStrategy.builtin,
          version: report.strategyEdge.topStrategy.version,
          netUsd: report.strategyEdge.topStrategy.netUsd,
          trades: report.strategyEdge.topStrategy.trades,
        }
      : null,
    onStrategyNetUsd: report.strategyEdge.onCount >= 2 ? report.strategyEdge.onNetUsd : null,
    offStrategyNetUsd: report.strategyEdge.offCount >= 2 ? report.strategyEdge.offNetUsd : null,
  };
}

const VALID_BLOCKS = new Set<string>(HOUR_BLOCKS);

export function parseDeviceFocusSnapshot(raw: unknown): DeviceFocusSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return null;
  const source = r.source === 'live' || r.source === 'demo' ? r.source : null;
  if (!source || !finite(r.updatedAt) || !finite(r.totalTrades) || r.totalTrades < MIN_MEMORY_BUCKET) return null;
  if (!finite(r.winRatePct) || !finite(r.netUsd)) return null;

  const parseCoin = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.coin !== 'string' || !o.coin || !finite(o.trades) || !finite(o.winRatePct) || !finite(o.netUsd)) return null;
    return { coin: o.coin.slice(0, 24), trades: Math.round(o.trades), winRatePct: Math.round(o.winRatePct), netUsd: round2(o.netUsd) };
  };
  const parseBlock = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.block !== 'string' || !VALID_BLOCKS.has(o.block) || !finite(o.trades) || !finite(o.netUsd)) return null;
    return { block: o.block as HourBlockKey, trades: Math.round(o.trades), netUsd: round2(o.netUsd) };
  };
  const parseTopStrat = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.name !== 'string' || !o.name || typeof o.version !== 'string' || !finite(o.netUsd) || !finite(o.trades)) return null;
    return {
      name: o.name.slice(0, 48),
      builtin: o.builtin === true,
      version: o.version.slice(0, 12),
      netUsd: round2(o.netUsd),
      trades: Math.round(o.trades),
    };
  };

  return {
    v: 1,
    source,
    updatedAt: r.updatedAt,
    totalTrades: Math.round(r.totalTrades),
    winRatePct: Math.round(r.winRatePct),
    netUsd: round2(r.netUsd),
    bestCoin: parseCoin(r.bestCoin),
    weakCoin: parseCoin(r.weakCoin),
    bestBlock: parseBlock(r.bestBlock),
    weakBlock: parseBlock(r.weakBlock),
    topStrategy: parseTopStrat(r.topStrategy),
    onStrategyNetUsd: finite(r.onStrategyNetUsd) ? round2(r.onStrategyNetUsd) : null,
    offStrategyNetUsd: finite(r.offStrategyNetUsd) ? round2(r.offStrategyNetUsd) : null,
  };
}

// ---------- Pre-Trade Strategy Intent (Ticket2 -> Journal Auto-Carry) ----------

export type PendingTradeIntent = Readonly<{
  coin: string;
  strategyId: string | null;
  version: string;
  adherence: 'on' | 'off';
  enterTag: string | null;
  note: string;
  updatedAt: number;
}>;

const INTENT_TTL_MS = 24 * 3_600_000;

export function sanitizePendingIntents(raw: unknown, nowMs = Date.now()): Record<string, PendingTradeIntent> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, PendingTradeIntent> = {};
  for (const [k, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const o = val as Record<string, unknown>;
    const coin = typeof o.coin === 'string' && o.coin.trim() ? o.coin.trim().slice(0, 32) : k.slice(0, 32);
    const updatedAt = finite(o.updatedAt) ? o.updatedAt : 0;
    if (!coin || updatedAt <= 0 || nowMs - updatedAt > INTENT_TTL_MS) continue;
    const strategyId = typeof o.strategyId === 'string' && o.strategyId.trim() ? o.strategyId.trim().slice(0, 64) : null;
    const version = typeof o.version === 'string' && o.version.trim() ? o.version.trim().slice(0, 12) : 'v1.0';
    const adherence: 'on' | 'off' = o.adherence === 'off' ? 'off' : 'on';
    const enterTag = typeof o.enterTag === 'string' && o.enterTag.trim() ? o.enterTag.trim().slice(0, 24) : null;
    const note = typeof o.note === 'string' ? o.note.trim().slice(0, 140) : '';
    if (!strategyId && !enterTag && !note) continue;
    out[coin.toUpperCase()] = { coin, strategyId, version, adherence, enterTag, note, updatedAt };
  }
  return out;
}

/**
 * Matches a pre-trade intent saved in the ticket against a newly recorded trade on the same coin
 * when the trade opened within 2 hours of the intent (before or shortly after setting it).
 */
export function matchPendingIntent(
  intents: Readonly<Record<string, PendingTradeIntent>>,
  coin: string,
  openedAt: number,
): PendingTradeIntent | null {
  const hit = intents[coin.toUpperCase()];
  if (!hit) return null;
  const delta = openedAt - hit.updatedAt;
  if (delta < -10 * 60_000 || delta > 2 * 3_600_000) return null;
  return hit;
}

/**
 * Merges a matched pre-trade intent's 1-line plan note and entry tag into a closed trade's journal note
 * without ever overwriting text the trader already wrote or duplicating existing tags.
 */
export function carryPendingIntentNote(
  existing: Readonly<{ why: string | null; enter: readonly string[] }>,
  intent: PendingTradeIntent,
): Readonly<{ why: string | null; enter: readonly string[]; changed: boolean }> {
  const curWhy = existing.why?.trim() ?? '';
  const pendingNote = intent.note.trim();
  const nextWhy = curWhy ? existing.why : pendingNote || existing.why;
  const hasTag = intent.enterTag ? existing.enter.includes(intent.enterTag) : true;
  const nextEnter = intent.enterTag && !hasTag ? [...existing.enter, intent.enterTag] : existing.enter;
  const changed = nextWhy !== existing.why || nextEnter.length !== existing.enter.length;
  return { why: nextWhy, enter: nextEnter, changed };
}

// ---------- Trader Memory AI Review Contract (Zero PII, Zero Trade Advice) ----------

export type MemoryAiRequest = Readonly<{
  locale: string;
  totalTrades: number;
  sufficient: boolean;
  netUsd: number;
  winRatePct: number;
  currentBlock: HourBlockKey;
  bestCoin: Readonly<{ coin: string; trades: number; winRatePct: number; netUsd: number }> | null;
  weakCoin: Readonly<{ coin: string; trades: number; winRatePct: number; netUsd: number }> | null;
  bestHour: Readonly<{ block: HourBlockKey; trades: number; netUsd: number }> | null;
  weakHour: Readonly<{ block: HourBlockKey; trades: number; netUsd: number }> | null;
  bestTag: Readonly<{ tag: string; trades: number; netUsd: number }> | null;
  onStrategy: Readonly<{ trades: number; netUsd: number; winRatePct: number }> | null;
  offStrategy: Readonly<{ trades: number; netUsd: number; winRatePct: number }> | null;
  topStrategyName: string | null;
  mistakes: readonly Readonly<{ kind: MemoryMistakeKind; subject: string | null; count: number; netUsd: number }>[];
}>;

export type MemoryAiResponse = Readonly<{
  headline: string;
  strength: string;
  leak: string;
  todayFocus: string;
}>;

const VALID_MISTAKES = new Set<string>(['off_strategy', 'no_plan', 'rule_breaks', 'weak_session', 'weak_coin', 'fear_exit']);

export function sanitizeMemoryAiRequest(raw: unknown): MemoryAiRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const locale = typeof r.locale === 'string' && /^[a-z]{2}(?:-[A-Z]{2})?$/.test(r.locale) ? r.locale : 'en';
  if (!finite(r.totalTrades) || r.totalTrades < MIN_MEMORY_BUCKET || r.totalTrades > 50_000) return null;
  if (!finite(r.netUsd) || !finite(r.winRatePct)) return null;
  const currentBlock = typeof r.currentBlock === 'string' && VALID_BLOCKS.has(r.currentBlock) ? (r.currentBlock as HourBlockKey) : '12-16';

  const cleanCoin = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.coin !== 'string' || !o.coin || !finite(o.trades) || !finite(o.winRatePct) || !finite(o.netUsd)) return null;
    return { coin: o.coin.replace(/[^A-Za-z0-9:_-]/g, '').slice(0, 20), trades: Math.round(o.trades), winRatePct: Math.round(o.winRatePct), netUsd: round2(o.netUsd) };
  };
  const cleanHour = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.block !== 'string' || !VALID_BLOCKS.has(o.block) || !finite(o.trades) || !finite(o.netUsd)) return null;
    return { block: o.block as HourBlockKey, trades: Math.round(o.trades), netUsd: round2(o.netUsd) };
  };
  const cleanTag = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (typeof o.tag !== 'string' || !o.tag || !finite(o.trades) || !finite(o.netUsd)) return null;
    return { tag: o.tag.trim().slice(0, 24), trades: Math.round(o.trades), netUsd: round2(o.netUsd) };
  };
  const cleanStrat = (v: unknown) => {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    if (!finite(o.trades) || o.trades < 1 || !finite(o.netUsd) || !finite(o.winRatePct)) return null;
    return { trades: Math.round(o.trades), netUsd: round2(o.netUsd), winRatePct: Math.round(o.winRatePct) };
  };

  const mistakes: { kind: MemoryMistakeKind; subject: string | null; count: number; netUsd: number }[] = [];
  if (Array.isArray(r.mistakes)) {
    for (const item of r.mistakes.slice(0, 4)) {
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      if (typeof m.kind !== 'string' || !VALID_MISTAKES.has(m.kind)) continue;
      if (!finite(m.count) || !finite(m.netUsd)) continue;
      mistakes.push({
        kind: m.kind as MemoryMistakeKind,
        subject: typeof m.subject === 'string' && m.subject.trim() ? m.subject.trim().slice(0, 24) : null,
        count: Math.round(m.count),
        netUsd: round2(m.netUsd),
      });
    }
  }

  return {
    locale,
    totalTrades: Math.round(r.totalTrades),
    sufficient: r.sufficient === true,
    netUsd: round2(r.netUsd),
    winRatePct: Math.round(r.winRatePct),
    currentBlock,
    bestCoin: cleanCoin(r.bestCoin),
    weakCoin: cleanCoin(r.weakCoin),
    bestHour: cleanHour(r.bestHour),
    weakHour: cleanHour(r.weakHour),
    bestTag: cleanTag(r.bestTag),
    onStrategy: cleanStrat(r.onStrategy),
    offStrategy: cleanStrat(r.offStrategy),
    topStrategyName: typeof r.topStrategyName === 'string' && r.topStrategyName.trim() ? r.topStrategyName.trim().slice(0, 48) : null,
    mistakes,
  };
}

export function validateMemoryAiResponse(raw: unknown): MemoryAiResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const headline = clean(r.headline, 180);
  const strength = clean(r.strength, 280);
  const leak = clean(r.leak, 280);
  const todayFocus = clean(r.todayFocus, 280);
  if (headline.length < 8 || strength.length < 8 || leak.length < 8 || todayFocus.length < 8) return null;
  return { headline, strength, leak, todayFocus };
}

// ---------- Interactive AI Journal Coach Chat Contract (Zero PII, Zero Trade Advice) ----------

export type JournalChatTurn = Readonly<{
  role: 'user' | 'assistant';
  text: string;
}>;

export type JournalChatCoinRow = Readonly<{
  coin: string;
  trades: number;
  winRatePct: number;
  netUsd: number;
}>;

export type JournalChatHourRow = Readonly<{
  block: HourBlockKey;
  trades: number;
  winRatePct: number;
  netUsd: number;
}>;

export type JournalChatStrategyRow = Readonly<{
  name: string;
  version: string;
  onTrades: number;
  onNetUsd: number;
  offTrades: number;
  offNetUsd: number;
}>;

export type JournalChatRequest = Readonly<{
  locale: string;
  question: string;
  history: readonly JournalChatTurn[];
  summary: MemoryAiRequest;
  coins: readonly JournalChatCoinRow[];
  hours: readonly JournalChatHourRow[];
  strategies: readonly JournalChatStrategyRow[];
}>;

export type JournalChatResponse = Readonly<{
  answer: string;
  takeaway: string;
  citedMetric: string;
  fallback?: boolean;
}>;

export function sanitizeJournalChatRequest(raw: unknown): JournalChatRequest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const summary = sanitizeMemoryAiRequest(r.summary);
  if (!summary) return null;
  const locale = typeof r.locale === 'string' && /^[a-z]{2}(?:-[A-Z]{2})?$/.test(r.locale) ? r.locale : summary.locale;
  const question = typeof r.question === 'string' ? r.question.replace(/\s+/g, ' ').trim().slice(0, 260) : '';
  if (question.length < 2) return null;

  const history: JournalChatTurn[] = [];
  if (Array.isArray(r.history)) {
    for (const item of r.history.slice(-4)) {
      if (!item || typeof item !== 'object') continue;
      const t = item as Record<string, unknown>;
      if (t.role !== 'user' && t.role !== 'assistant') continue;
      const text = typeof t.text === 'string' ? t.text.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
      if (text.length > 0) history.push({ role: t.role, text });
    }
  }

  const coins: JournalChatCoinRow[] = [];
  if (Array.isArray(r.coins)) {
    for (const item of r.coins.slice(0, 8)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      if (typeof o.coin !== 'string' || !o.coin || !finite(o.trades) || !finite(o.winRatePct) || !finite(o.netUsd)) continue;
      coins.push({
        coin: o.coin.replace(/[^A-Za-z0-9:_-]/g, '').slice(0, 20),
        trades: Math.round(o.trades),
        winRatePct: Math.round(o.winRatePct),
        netUsd: round2(o.netUsd),
      });
    }
  }

  const hours: JournalChatHourRow[] = [];
  if (Array.isArray(r.hours)) {
    for (const item of r.hours.slice(0, 6)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      if (typeof o.block !== 'string' || !VALID_BLOCKS.has(o.block) || !finite(o.trades) || !finite(o.winRatePct) || !finite(o.netUsd)) continue;
      hours.push({
        block: o.block as HourBlockKey,
        trades: Math.round(o.trades),
        winRatePct: Math.round(o.winRatePct),
        netUsd: round2(o.netUsd),
      });
    }
  }

  const strategies: JournalChatStrategyRow[] = [];
  if (Array.isArray(r.strategies)) {
    for (const item of r.strategies.slice(0, 6)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().slice(0, 48) : '';
      const version = typeof o.version === 'string' && /^v\d+\.\d+$/.test(o.version.trim()) ? o.version.trim() : 'v1.0';
      if (!name || !finite(o.onTrades) || !finite(o.onNetUsd) || !finite(o.offTrades) || !finite(o.offNetUsd)) continue;
      strategies.push({
        name,
        version,
        onTrades: Math.max(0, Math.round(o.onTrades)),
        onNetUsd: round2(o.onNetUsd),
        offTrades: Math.max(0, Math.round(o.offTrades)),
        offNetUsd: round2(o.offNetUsd),
      });
    }
  }

  return { locale, question, history, summary, coins, hours, strategies };
}

export function validateJournalChatResponse(raw: unknown): JournalChatResponse | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const answer = clean(r.answer, 650);
  const takeaway = clean(r.takeaway, 180);
  const citedMetric = clean(r.citedMetric, 90);
  if (answer.length < 10 || takeaway.length < 6) return null;
  return { answer, takeaway, citedMetric };
}
