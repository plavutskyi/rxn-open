/**
 * Pure contract, input sanitizer, cache-key derivation, and strict post-validation for the
 * Screener AI Market Analyst (Morning / Auto-Scan Day Brief + 4-block Coin Breakdown).
 *
 * Every number and structural anchor originates strictly from deterministic engine data
 * (`workspace-day.ts`, `screener-pro.ts`, `levels.ts`). The model explains observable facts and
 * workflow fit (manual setup vs scalp flow vs grid range vs skip) in concise trader language —
 * never gives trade signals, never promises profit, and never invents levels or tickers.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { TRADING_LENSES, type CoinRegimeKind, type FormationKind, type MarketVerdict, type ToolFit, type TradingLens } from './workspace-day.ts';

export const AI_ANALYST_LIMITS = {
  maxCandidates: 12,
  maxCatalysts: 6,
  maxFormations: 4,
  maxLevels: 4,
  maxWalls: 4,
  maxLineChars: 150,
  maxAvoidChars: 130,
  bodyBytes: 18_432,
} as const;

const REGIME_KINDS: readonly CoinRegimeKind[] = ['trend_up', 'trend_down', 'range_grid', 'chop_skip'];
const TOOL_FITS: readonly ToolFit[] = ['trend_setup', 'grid_bot', 'scalp_flow', 'wait_skip'];
const VERDICTS: readonly MarketVerdict[] = ['trend_active', 'range_bots', 'chop_caution'];
const FORMATION_KINDS: readonly FormationKind[] = [
  'sweep_low',
  'sweep_high',
  'bos_up',
  'bos_down',
  'fvg_up',
  'fvg_down',
  'level_retest',
  'scalp_burst',
  'grid_channel',
];
export const ACTION_MODES = ['selective_trend', 'grid_range', 'scalp_only', 'sit_hands'] as const;
export type AiActionMode = (typeof ACTION_MODES)[number];

const LIVE_LOCALES = new Set(['en', 'uk', 'ru', 'es', 'fr', 'pt', 'tr', 'id', 'vi', 'ja', 'ko', 'zh']);

const cleanStr = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
};

const cleanCoin = (v: unknown): string => {
  const s = cleanStr(v, 32);
  return /^[A-Za-z0-9:._-]{1,32}$/.test(s) ? s : '';
};

const optNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const reqNum = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const pickEnum = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

// ---------- Day Brief Input & Output ----------

export type AiBriefCandidateInput = Readonly<{
  coin: string;
  symbol: string;
  price: number;
  change1h: number | null;
  change24h: number | null;
  rsVsBtc: number | null;
  volumeUsd: number;
  burst: number | null;
  natr: number | null;
  fundingHourlyPct: number | null;
  regime: CoinRegimeKind;
  fit: ToolFit;
  channelLow: number | null;
  channelHigh: number | null;
  channelPct: number | null;
  formation: FormationKind | null;
  formationFrame: '5m' | '1h' | null;
  levelPx: number | null;
  invalidationPx: number | null;
  inPlay: number;
  catalyst: string | null;
}>;

export type AiBriefRequest = Readonly<{
  locale: string;
  lens: TradingLens;
  verdict: MarketVerdict;
  btcPrice: number | null;
  btcChange24h: number | null;
  breadthPct: number | null;
  advancing: number;
  declining: number;
  trendingCount: number;
  rangeGridCount: number;
  chopCount: number;
  candidates: readonly AiBriefCandidateInput[];
  catalysts: readonly Readonly<{ market: string | null; kind: string; title: string }>[];
}>;

export type AiBriefPick = Readonly<{
  coin: string;
  fit: ToolFit;
  why: string;
  keyZone: string | null;
  invalidation: string | null;
}>;

export type AiDayBrief = Readonly<{
  headline: string;
  actionMode: AiActionMode;
  picks: readonly AiBriefPick[];
  avoidNote: string;
  generatedAt: number;
  cached?: boolean;
}>;

export function sanitizeBriefRequest(raw: unknown): AiBriefRequest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const localeRaw = cleanStr(o.locale, 8).toLowerCase();
  const locale = LIVE_LOCALES.has(localeRaw) ? localeRaw : 'en';
  const lens = pickEnum(o.lens, TRADING_LENSES, 'plan');
  const verdict = pickEnum(o.verdict, VERDICTS, 'chop_caution');

  if (!Array.isArray(o.candidates) || o.candidates.length === 0) return null;
  const seen = new Set<string>();
  const candidates: AiBriefCandidateInput[] = [];
  for (const item of o.candidates) {
    if (candidates.length >= AI_ANALYST_LIMITS.maxCandidates) break;
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const coin = cleanCoin(c.coin);
    const price = optNum(c.price);
    if (!coin || price === null || price <= 0 || seen.has(coin)) continue;
    seen.add(coin);
    const symbol = cleanStr(c.symbol, 24) || coin;
    const formRaw = typeof c.formation === 'string' && (FORMATION_KINDS as readonly string[]).includes(c.formation) ? (c.formation as FormationKind) : null;
    const frameRaw = c.formationFrame === '5m' || c.formationFrame === '1h' ? c.formationFrame : null;
    candidates.push({
      coin,
      symbol,
      price,
      change1h: optNum(c.change1h),
      change24h: optNum(c.change24h),
      rsVsBtc: optNum(c.rsVsBtc),
      volumeUsd: Math.max(0, reqNum(c.volumeUsd)),
      burst: optNum(c.burst),
      natr: optNum(c.natr),
      fundingHourlyPct: optNum(c.fundingHourlyPct),
      regime: pickEnum(c.regime, REGIME_KINDS, 'chop_skip'),
      fit: pickEnum(c.fit, TOOL_FITS, 'wait_skip'),
      channelLow: optNum(c.channelLow),
      channelHigh: optNum(c.channelHigh),
      channelPct: optNum(c.channelPct),
      formation: formRaw,
      formationFrame: frameRaw,
      levelPx: optNum(c.levelPx),
      invalidationPx: optNum(c.invalidationPx),
      inPlay: Math.max(0, Math.min(100, Math.round(reqNum(c.inPlay)))),
      catalyst: cleanStr(c.catalyst, 96) || null,
    });
  }
  if (candidates.length === 0) return null;

  const catalysts: Array<{ market: string | null; kind: string; title: string }> = [];
  if (Array.isArray(o.catalysts)) {
    for (const item of o.catalysts) {
      if (catalysts.length >= AI_ANALYST_LIMITS.maxCatalysts) break;
      if (!item || typeof item !== 'object') continue;
      const cat = item as Record<string, unknown>;
      const title = cleanStr(cat.title, 100);
      if (!title) continue;
      catalysts.push({
        market: cleanCoin(cat.market) || null,
        kind: cleanStr(cat.kind, 16) || 'news',
        title,
      });
    }
  }

  return {
    locale,
    lens,
    verdict,
    btcPrice: optNum(o.btcPrice),
    btcChange24h: optNum(o.btcChange24h),
    breadthPct: optNum(o.breadthPct),
    advancing: Math.max(0, Math.round(reqNum(o.advancing))),
    declining: Math.max(0, Math.round(reqNum(o.declining))),
    trendingCount: Math.max(0, Math.round(reqNum(o.trendingCount))),
    rangeGridCount: Math.max(0, Math.round(reqNum(o.rangeGridCount))),
    chopCount: Math.max(0, Math.round(reqNum(o.chopCount))),
    candidates,
    catalysts,
  };
}

// ---------- Single Coin Breakdown Input & Output ----------

export type AiCoinRequest = Readonly<{
  locale: string;
  lens: TradingLens;
  coin: string;
  symbol: string;
  price: number;
  change5m: number | null;
  change1h: number | null;
  change24h: number | null;
  rsVsBtc: number | null;
  corrBtc: number | null;
  volumeUsd: number;
  openInterestUsd: number;
  burst: number | null;
  natr: number | null;
  fundingHourlyPct: number | null;
  squeeze: 'short' | 'long' | null;
  dayLow: number | null;
  dayHigh: number | null;
  rangePosPct: number | null;
  regime: CoinRegimeKind;
  fit: ToolFit;
  channelLow: number | null;
  channelHigh: number | null;
  channelPct: number | null;
  formations: readonly Readonly<{
    kind: FormationKind;
    side: 'up' | 'down' | 'range';
    frame: '5m' | '1h';
    levelPx: number;
    zoneLow: number;
    zoneHigh: number;
    invalidationPx: number;
  }>[];
  levels: readonly Readonly<{ price: number; touches: number }>[];
  walls: readonly Readonly<{ side: 'bid' | 'ask'; price: number; usd: number; distPct: number; eatMin: number | null }>[];
  bidSharePct: number | null;
  spreadBps: number | null;
  catalyst: string | null;
}>;

export type AiCoinBreakdown = Readonly<{
  coin: string;
  toolFit: ToolFit;
  now: string;
  structure: string;
  workflow: string;
  risk: string;
  keyLevelPx: number | null;
  invalidationPx: number | null;
  generatedAt: number;
  cached?: boolean;
}>;

export function sanitizeCoinRequest(raw: unknown): AiCoinRequest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const coin = cleanCoin(o.coin);
  const price = optNum(o.price);
  if (!coin || price === null || price <= 0) return null;

  const localeRaw = cleanStr(o.locale, 8).toLowerCase();
  const locale = LIVE_LOCALES.has(localeRaw) ? localeRaw : 'en';
  const lens = pickEnum(o.lens, TRADING_LENSES, 'plan');
  const symbol = cleanStr(o.symbol, 24) || coin;

  const formations: Array<{
    kind: FormationKind;
    side: 'up' | 'down' | 'range';
    frame: '5m' | '1h';
    levelPx: number;
    zoneLow: number;
    zoneHigh: number;
    invalidationPx: number;
  }> = [];
  if (Array.isArray(o.formations)) {
    for (const item of o.formations) {
      if (formations.length >= AI_ANALYST_LIMITS.maxFormations) break;
      if (!item || typeof item !== 'object') continue;
      const f = item as Record<string, unknown>;
      if (typeof f.kind !== 'string' || !(FORMATION_KINDS as readonly string[]).includes(f.kind)) continue;
      const levelPx = optNum(f.levelPx);
      const zoneLow = optNum(f.zoneLow);
      const zoneHigh = optNum(f.zoneHigh);
      const invalidationPx = optNum(f.invalidationPx);
      if (levelPx === null || zoneLow === null || zoneHigh === null || invalidationPx === null) continue;
      formations.push({
        kind: f.kind as FormationKind,
        side: f.side === 'up' || f.side === 'down' ? f.side : 'range',
        frame: f.frame === '5m' ? '5m' : '1h',
        levelPx,
        zoneLow,
        zoneHigh,
        invalidationPx,
      });
    }
  }

  const levels: Array<{ price: number; touches: number }> = [];
  if (Array.isArray(o.levels)) {
    for (const item of o.levels) {
      if (levels.length >= AI_ANALYST_LIMITS.maxLevels) break;
      if (!item || typeof item !== 'object') continue;
      const lv = item as Record<string, unknown>;
      const p = optNum(lv.price);
      if (p === null || p <= 0) continue;
      levels.push({ price: p, touches: Math.max(1, Math.min(99, Math.round(reqNum(lv.touches, 2)))) });
    }
  }

  const walls: Array<{ side: 'bid' | 'ask'; price: number; usd: number; distPct: number; eatMin: number | null }> = [];
  if (Array.isArray(o.walls)) {
    for (const item of o.walls) {
      if (walls.length >= AI_ANALYST_LIMITS.maxWalls) break;
      if (!item || typeof item !== 'object') continue;
      const w = item as Record<string, unknown>;
      const p = optNum(w.price);
      const usd = optNum(w.usd);
      if (p === null || p <= 0 || usd === null || usd <= 0) continue;
      walls.push({
        side: w.side === 'ask' ? 'ask' : 'bid',
        price: p,
        usd,
        distPct: reqNum(w.distPct),
        eatMin: optNum(w.eatMin),
      });
    }
  }

  return {
    locale,
    lens,
    coin,
    symbol,
    price,
    change5m: optNum(o.change5m),
    change1h: optNum(o.change1h),
    change24h: optNum(o.change24h),
    rsVsBtc: optNum(o.rsVsBtc),
    corrBtc: optNum(o.corrBtc),
    volumeUsd: Math.max(0, reqNum(o.volumeUsd)),
    openInterestUsd: Math.max(0, reqNum(o.openInterestUsd)),
    burst: optNum(o.burst),
    natr: optNum(o.natr),
    fundingHourlyPct: optNum(o.fundingHourlyPct),
    squeeze: o.squeeze === 'short' || o.squeeze === 'long' ? o.squeeze : null,
    dayLow: optNum(o.dayLow),
    dayHigh: optNum(o.dayHigh),
    rangePosPct: optNum(o.rangePosPct),
    regime: pickEnum(o.regime, REGIME_KINDS, 'chop_skip'),
    fit: pickEnum(o.fit, TOOL_FITS, 'wait_skip'),
    channelLow: optNum(o.channelLow),
    channelHigh: optNum(o.channelHigh),
    channelPct: optNum(o.channelPct),
    formations,
    levels,
    walls,
    bidSharePct: optNum(o.bidSharePct),
    spreadBps: optNum(o.spreadBps),
    catalyst: cleanStr(o.catalyst, 100) || null,
  };
}

// ---------- Deterministic Cache Keys ----------

const priceBucket = (p: number): string => {
  if (!(p > 0)) return '0';
  // Bucket to ~0.5% log grid so tiny ticks share one cached analysis.
  return String(Math.round(Math.log(p) / 0.005));
};

export function briefCacheKeyOf(req: AiBriefRequest): string {
  const top = req.candidates
    .slice(0, 4)
    .map((c) => `${c.coin}:${c.regime}:${c.formation ?? '-'}`)
    .join(',');
  return `brief:${req.locale}:${req.lens}:${req.verdict}:${top}`;
}

export function coinCacheKeyOf(req: AiCoinRequest): string {
  const topF = req.formations[0]?.kind ?? '-';
  return `coin:${req.locale}:${req.lens}:${req.coin}:${req.regime}:${topF}:${priceBucket(req.price)}`;
}

// ---------- Output Validation & Advice Guard ----------

export type AdviceChecker = (text: string) => boolean;

/**
 * Validates and clamps a model's Day Brief JSON against the request:
 * - Only tickers from `req.candidates` may appear in `picks`.
 * - Every text field is checked against `hasAdvice` (blocking buy/sell signals or profit promises).
 * - Length bounds prevent prose walls.
 */
export function validateAiBrief(
  raw: unknown,
  req: AiBriefRequest,
  now: number,
  hasAdvice?: AdviceChecker,
): AiDayBrief | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const headline = cleanStr(o.headline, AI_ANALYST_LIMITS.maxLineChars);
  const avoidNote = cleanStr(o.avoidNote, AI_ANALYST_LIMITS.maxAvoidChars);
  if (!headline) return null;
  if (hasAdvice && (hasAdvice(headline) || (avoidNote && hasAdvice(avoidNote)))) return null;

  const actionMode = pickEnum(o.actionMode, ACTION_MODES, req.verdict === 'trend_active' ? 'selective_trend' : req.verdict === 'range_bots' ? 'grid_range' : 'sit_hands');

  const allowedCoins = new Map<string, AiBriefCandidateInput>();
  for (const c of req.candidates) {
    allowedCoins.set(c.coin.toUpperCase(), c);
    allowedCoins.set(c.symbol.toUpperCase(), c);
  }

  const picks: AiBriefPick[] = [];
  const used = new Set<string>();
  if (Array.isArray(o.picks)) {
    for (const item of o.picks) {
      if (picks.length >= 4) break;
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const rawCoin = cleanCoin(p.coin).toUpperCase();
      const matched = allowedCoins.get(rawCoin);
      if (!matched || used.has(matched.coin)) continue;
      const why = cleanStr(p.why, AI_ANALYST_LIMITS.maxLineChars);
      if (!why || (hasAdvice && hasAdvice(why))) continue;
      used.add(matched.coin);
      picks.push({
        coin: matched.coin,
        fit: pickEnum(p.fit, TOOL_FITS, matched.fit),
        why,
        keyZone: cleanStr(p.keyZone, 48) || null,
        invalidation: cleanStr(p.invalidation, 40) || null,
      });
    }
  }

  return {
    headline,
    actionMode,
    picks,
    avoidNote,
    generatedAt: now,
  };
}

function nearestAnchor(value: number | null, anchors: readonly number[]): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  for (const a of anchors) {
    if (a > 0 && Math.abs(a - value) / a <= 0.005) return a;
  }
  return null;
}

/**
 * Validates and anchors a model's 4-block Coin Breakdown JSON:
 * - Every text block is checked against `hasAdvice` and clamped to compact length.
 * - `keyLevelPx` and `invalidationPx` are snapped strictly to observable engine anchors
 *   (formations, levels, channel bounds, day high/low, book walls) — never invented prices.
 */
export function validateAiCoin(
  raw: unknown,
  req: AiCoinRequest,
  now: number,
  hasAdvice?: AdviceChecker,
): AiCoinBreakdown | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const nowLine = cleanStr(o.now, AI_ANALYST_LIMITS.maxLineChars);
  const structure = cleanStr(o.structure, AI_ANALYST_LIMITS.maxLineChars);
  const workflow = cleanStr(o.workflow, AI_ANALYST_LIMITS.maxLineChars);
  const risk = cleanStr(o.risk, AI_ANALYST_LIMITS.maxLineChars);
  if (!nowLine || !structure || !workflow || !risk) return null;
  if (hasAdvice && [nowLine, structure, workflow, risk].some((line) => hasAdvice(line))) return null;

  const anchors: number[] = [req.price];
  if (req.dayLow) anchors.push(req.dayLow);
  if (req.dayHigh) anchors.push(req.dayHigh);
  if (req.channelLow) anchors.push(req.channelLow);
  if (req.channelHigh) anchors.push(req.channelHigh);
  for (const f of req.formations) anchors.push(f.levelPx, f.zoneLow, f.zoneHigh, f.invalidationPx);
  for (const lv of req.levels) anchors.push(lv.price);
  for (const w of req.walls) anchors.push(w.price);

  const fallbackLevel = req.formations[0]?.levelPx ?? req.levels[0]?.price ?? null;
  const fallbackInvalid = req.formations[0]?.invalidationPx ?? req.channelLow ?? null;

  return {
    coin: req.coin,
    toolFit: pickEnum(o.toolFit, TOOL_FITS, req.fit),
    now: nowLine,
    structure,
    workflow,
    risk,
    keyLevelPx: nearestAnchor(optNum(o.keyLevelPx), anchors) ?? fallbackLevel,
    invalidationPx: nearestAnchor(optNum(o.invalidationPx), anchors) ?? fallbackInvalid,
    generatedAt: now,
  };
}
