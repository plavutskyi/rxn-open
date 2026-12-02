/**
 * User Trading Strategies & Screener Alert Evaluator:
 * - Personal rule cards with market scope, style, observable entry conditions, "do not enter" avoid filters,
 *   stop/risk rules, and immutable version history (`v1.0` -> `v1.1`).
 * - Real-time honest checklist evaluation per coin ("matched 4 of 5", zero fabricated winrates, zero buy/sell advice).
 * - Journal strategy scorecard comparing on-strategy vs off-strategy and version-by-version net PnL after fees.
 * - Screener alert rules (price level cross, approaching auto-level, volume burst, funding/move extreme, and
 *   custom strategy match) with scalp/swing presets and anti-spam cooldown deduplication.
 *
 * Pure: no DOM, no network, no clock, no viem. Relative imports only so `node --test` imports directly.
 */

import { rOf } from './r-multiple.ts';
import type { ProTrade } from './journal-pro.ts';
import { isTradfiClass, type ProRow } from './screener-pro.ts';
import type { CoinRegime, CoinRegimeKind, FormationHit, FormationKind, TradingLens } from './workspace-day.ts';

const EPS = 1e-9;
const round = (n: number, digits = 2): number => {
  const v = Number(n.toFixed(digits));
  return Object.is(v, -0) ? 0 : v;
};
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

// ---------- User Strategy Types ----------

export type StrategyScope = 'all' | 'crypto' | 'tradfi';
export type StrategyFundingMode = 'any' | 'squeeze_only' | 'calm_only';
export type StrategyStopRule = 'invalidation' | 'level' | 'atr';
export type StrategyAdherence = 'on' | 'off';

export type StrategyVersionEntry = Readonly<{
  version: string;
  at: number;
  note: string;
}>;

export type StrategyEntryRules = Readonly<{
  /** Minimum 24h USD volume (null = off). */
  minVolumeUsd: number | null;
  /** Minimum 5m volume burst multiplier, e.g. 1.8 (null = off). */
  minBurst: number | null;
  /** Minimum 5m NATR %, e.g. 0.35 (null = off). */
  minNatr: number | null;
  /** Maximum 5m NATR %, e.g. 1.4 for calm grid ranges (null = off). */
  maxNatr: number | null;
  /** Maximum distance % to nearest hourly auto-level, e.g. 1.2 (null = off). */
  nearLevelMaxPct: number | null;
  /** Allowed market regimes (empty = any regime). */
  allowedRegimes: readonly CoinRegimeKind[];
  /** Structural formations — coin passes when at least one required formation is active (empty = not required). */
  requiredFormations: readonly FormationKind[];
  /** Funding state filter. */
  fundingMode: StrategyFundingMode;
}>;

export type StrategyAvoidRules = Readonly<{
  /** Do not enter when coin is in choppy / low-efficiency noise. */
  skipChop: boolean;
  /** Do not enter when |hourly funding| >= 0.03% (crowded positioning). */
  skipCrowdedFunding: boolean;
  /** Do not enter when 24h volume < $2M. */
  skipLowLiquidity: boolean;
  /** Do not chase when price sits in the extreme top (>92%) or bottom (<8%) of the 24h range. */
  skipExtremeRange: boolean;
}>;

export type StrategyRiskRules = Readonly<{
  /** Planned max risk per trade as % of equity (null = unset). */
  maxRiskPct: number | null;
  stopRule: StrategyStopRule;
  notes: string;
}>;

export type UserStrategy = Readonly<{
  id: string;
  /** For builtin templates, stores a stable key (`scalp_breakout`, etc.); for custom strategies, user title. */
  name: string;
  builtin: boolean;
  version: string;
  history: readonly StrategyVersionEntry[];
  style: TradingLens;
  scope: StrategyScope;
  entry: StrategyEntryRules;
  avoid: StrategyAvoidRules;
  risk: StrategyRiskRules;
  updatedAt: number;
}>;

export type StrategyCheckId =
  | 'scope'
  | 'volume'
  | 'burst'
  | 'natr_min'
  | 'natr_max'
  | 'near_level'
  | 'regime'
  | 'formation'
  | 'funding';

export type AvoidRuleId = 'skipChop' | 'skipCrowdedFunding' | 'skipLowLiquidity' | 'skipExtremeRange';

export type StrategyCheck = Readonly<{
  id: StrategyCheckId;
  ok: boolean;
  /** Observable value measured right now (e.g. `×2.4`, `0.62%`, `$42M`). */
  measured: string;
}>;

export type StrategyEvaluation = Readonly<{
  strategyId: string;
  version: string;
  passed: number;
  total: number;
  ratio: number;
  /** True only when every active entry condition passed and zero avoid guardrails tripped. */
  fullMatch: boolean;
  /** True when at most one entry condition is missing and zero avoid guardrails tripped. */
  nearMatch: boolean;
  blockedBy: readonly AvoidRuleId[];
  checks: readonly StrategyCheck[];
}>;

export const MAX_STRATEGIES = 20;
export const MAX_STRATEGY_HISTORY = 12;

export const DEFAULT_STRATEGIES: readonly UserStrategy[] = [
  {
    id: 'strat-scalp-breakout',
    name: 'scalp_breakout',
    builtin: true,
    version: 'v1.0',
    history: [{ version: 'v1.0', at: 0, note: 'init' }],
    style: 'scalper',
    scope: 'all',
    entry: {
      minVolumeUsd: 10_000_000,
      minBurst: 1.8,
      minNatr: 0.35,
      maxNatr: null,
      nearLevelMaxPct: 1.2,
      allowedRegimes: ['trend_up', 'trend_down'],
      requiredFormations: [],
      fundingMode: 'any',
    },
    avoid: {
      skipChop: true,
      skipCrowdedFunding: false,
      skipLowLiquidity: true,
      skipExtremeRange: false,
    },
    risk: { maxRiskPct: 0.5, stopRule: 'level', notes: '' },
    updatedAt: 0,
  },
  {
    id: 'strat-smc-sweep',
    name: 'smc_sweep',
    builtin: true,
    version: 'v1.0',
    history: [{ version: 'v1.0', at: 0, note: 'init' }],
    style: 'smart_money',
    scope: 'all',
    entry: {
      minVolumeUsd: 5_000_000,
      minBurst: null,
      minNatr: 0.25,
      maxNatr: null,
      nearLevelMaxPct: 1.5,
      allowedRegimes: [],
      requiredFormations: ['sweep_low', 'sweep_high', 'fvg_up', 'fvg_down', 'bos_up', 'bos_down'],
      fundingMode: 'any',
    },
    avoid: {
      skipChop: true,
      skipCrowdedFunding: true,
      skipLowLiquidity: true,
      skipExtremeRange: false,
    },
    risk: { maxRiskPct: 1.0, stopRule: 'invalidation', notes: '' },
    updatedAt: 0,
  },
  {
    id: 'strat-grid-range',
    name: 'grid_range',
    builtin: true,
    version: 'v1.0',
    history: [{ version: 'v1.0', at: 0, note: 'init' }],
    style: 'bots',
    scope: 'all',
    entry: {
      minVolumeUsd: 8_000_000,
      minBurst: null,
      minNatr: 0.2,
      maxNatr: 1.2,
      nearLevelMaxPct: null,
      allowedRegimes: ['range_grid'],
      requiredFormations: ['grid_channel'],
      fundingMode: 'calm_only',
    },
    avoid: {
      skipChop: false,
      skipCrowdedFunding: true,
      skipLowLiquidity: true,
      skipExtremeRange: true,
    },
    risk: { maxRiskPct: 1.5, stopRule: 'level', notes: '' },
    updatedAt: 0,
  },
  {
    id: 'strat-trend-pullback',
    name: 'trend_pullback',
    builtin: true,
    version: 'v1.0',
    history: [{ version: 'v1.0', at: 0, note: 'init' }],
    style: 'plan',
    scope: 'all',
    entry: {
      minVolumeUsd: 15_000_000,
      minBurst: null,
      minNatr: 0.25,
      maxNatr: 1.8,
      nearLevelMaxPct: 1.5,
      allowedRegimes: ['trend_up', 'trend_down'],
      requiredFormations: ['level_retest', 'fvg_up', 'fvg_down', 'bos_up', 'bos_down'],
      fundingMode: 'calm_only',
    },
    avoid: {
      skipChop: true,
      skipCrowdedFunding: true,
      skipLowLiquidity: true,
      skipExtremeRange: true,
    },
    risk: { maxRiskPct: 1.0, stopRule: 'invalidation', notes: '' },
    updatedAt: 0,
  },
];

// ---------- Versioning & Sanitization ----------

const VERSION_RE = /^v(\d+)\.(\d+)$/;

/** Increments minor version (`v1.0` -> `v1.1`, `v1.9` -> `v1.10`) and logs the single change note. */
export function nextVersionOf(version: string): string {
  const m = VERSION_RE.exec(version.trim());
  if (!m) return 'v1.1';
  const major = Number(m[1]);
  const minor = Number(m[2]) + 1;
  return `v${major}.${minor}`;
}

export function bumpStrategyVersion(
  strategy: UserStrategy,
  patch: Partial<Pick<UserStrategy, 'name' | 'style' | 'scope' | 'entry' | 'avoid' | 'risk'>>,
  note: string,
  now: number,
): UserStrategy {
  const version = nextVersionOf(strategy.version);
  const cleanNote = note.trim().slice(0, 120);
  const entry: StrategyVersionEntry = { version, at: Math.max(0, Math.floor(now)), note: cleanNote || 'updated' };
  const history = [...strategy.history, entry].slice(-MAX_STRATEGY_HISTORY);
  return {
    ...strategy,
    ...patch,
    builtin: patch.name !== undefined && patch.name !== strategy.name ? false : strategy.builtin,
    version,
    history,
    updatedAt: Math.max(0, Math.floor(now)),
  };
}

const VALID_STYLES: readonly TradingLens[] = ['plan', 'scalper', 'smart_money', 'bots'];
const VALID_SCOPES: readonly StrategyScope[] = ['all', 'crypto', 'tradfi'];
const VALID_FUNDING: readonly StrategyFundingMode[] = ['any', 'squeeze_only', 'calm_only'];
const VALID_STOPS: readonly StrategyStopRule[] = ['invalidation', 'level', 'atr'];
const VALID_REGIMES: readonly CoinRegimeKind[] = ['trend_up', 'trend_down', 'range_grid', 'chop_skip'];
const VALID_FORMATIONS: readonly FormationKind[] = [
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
const STRAT_ID_RE = /^[A-Za-z0-9_-]{2,48}$/;

function posOrNull(v: unknown, max: number): number | null {
  if (!finite(v) || v <= 0) return null;
  return Math.min(max, v);
}

export function sanitizeStrategy(raw: unknown): UserStrategy | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const name = typeof o.name === 'string' ? o.name.trim().slice(0, 48) : '';
  if (!STRAT_ID_RE.test(id) || !name) return null;
  const version = typeof o.version === 'string' && VERSION_RE.test(o.version.trim()) ? o.version.trim() : 'v1.0';
  const style: TradingLens = VALID_STYLES.includes(o.style as TradingLens) ? (o.style as TradingLens) : 'plan';
  const scope: StrategyScope = VALID_SCOPES.includes(o.scope as StrategyScope) ? (o.scope as StrategyScope) : 'all';
  const re = o.entry && typeof o.entry === 'object' ? (o.entry as Record<string, unknown>) : {};
  const ra = o.avoid && typeof o.avoid === 'object' ? (o.avoid as Record<string, unknown>) : {};
  const rr = o.risk && typeof o.risk === 'object' ? (o.risk as Record<string, unknown>) : {};

  const allowedRegimes = Array.isArray(re.allowedRegimes)
    ? [...new Set(re.allowedRegimes.filter((r): r is CoinRegimeKind => VALID_REGIMES.includes(r as CoinRegimeKind)))]
    : [];
  const requiredFormations = Array.isArray(re.requiredFormations)
    ? [...new Set(re.requiredFormations.filter((f): f is FormationKind => VALID_FORMATIONS.includes(f as FormationKind)))]
    : [];
  const fundingMode: StrategyFundingMode = VALID_FUNDING.includes(re.fundingMode as StrategyFundingMode)
    ? (re.fundingMode as StrategyFundingMode)
    : 'any';

  const history: StrategyVersionEntry[] = Array.isArray(o.history)
    ? o.history
        .map((h): StrategyVersionEntry | null => {
          if (!h || typeof h !== 'object') return null;
          const ho = h as Record<string, unknown>;
          const hv = typeof ho.version === 'string' && VERSION_RE.test(ho.version.trim()) ? ho.version.trim() : null;
          if (!hv) return null;
          return {
            version: hv,
            at: finite(ho.at) && ho.at >= 0 ? Math.floor(ho.at) : 0,
            note: typeof ho.note === 'string' ? ho.note.trim().slice(0, 120) : '',
          };
        })
        .filter((h): h is StrategyVersionEntry => h !== null)
        .slice(-MAX_STRATEGY_HISTORY)
    : [{ version, at: 0, note: 'init' }];

  return {
    id,
    name,
    builtin: o.builtin === true,
    version,
    history: history.length ? history : [{ version, at: 0, note: 'init' }],
    style,
    scope,
    entry: {
      minVolumeUsd: posOrNull(re.minVolumeUsd, 1e12),
      minBurst: posOrNull(re.minBurst, 50),
      minNatr: posOrNull(re.minNatr, 50),
      maxNatr: posOrNull(re.maxNatr, 50),
      nearLevelMaxPct: posOrNull(re.nearLevelMaxPct, 25),
      allowedRegimes,
      requiredFormations,
      fundingMode,
    },
    avoid: {
      skipChop: ra.skipChop === true,
      skipCrowdedFunding: ra.skipCrowdedFunding === true,
      skipLowLiquidity: ra.skipLowLiquidity === true,
      skipExtremeRange: ra.skipExtremeRange === true,
    },
    risk: {
      maxRiskPct: posOrNull(rr.maxRiskPct, 25),
      stopRule: VALID_STOPS.includes(rr.stopRule as StrategyStopRule) ? (rr.stopRule as StrategyStopRule) : 'invalidation',
      notes: typeof rr.notes === 'string' ? rr.notes.trim().slice(0, 160) : '',
    },
    updatedAt: finite(o.updatedAt) && o.updatedAt >= 0 ? Math.floor(o.updatedAt) : 0,
  };
}

export function sanitizeStrategies(raw: unknown): readonly UserStrategy[] {
  if (!Array.isArray(raw)) return DEFAULT_STRATEGIES;
  const out: UserStrategy[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_STRATEGIES) break;
    const s = sanitizeStrategy(item);
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push(s);
  }
  return out.length ? out : DEFAULT_STRATEGIES;
}

// ---------- Real-Time Checklist Evaluation ----------

function fmtCompactUsd(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

/**
 * Evaluates a user's strategy against live observable Screener data for one coin.
 * Counts only the strategy's active conditions — never fabricates winrates or directional advice.
 */
export function evaluateStrategy(
  strategy: UserStrategy,
  row: ProRow,
  regime: CoinRegime | null,
  formations: readonly FormationHit[],
): StrategyEvaluation {
  const checks: StrategyCheck[] = [];
  const { entry, avoid, scope } = strategy;

  if (scope !== 'all') {
    const tradfi = isTradfiClass(row.cls);
    const ok = scope === 'tradfi' ? tradfi : !tradfi;
    checks.push({ id: 'scope', ok, measured: tradfi ? 'TradFi' : 'Crypto' });
  }

  if (entry.minVolumeUsd !== null) {
    checks.push({
      id: 'volume',
      ok: row.volume >= entry.minVolumeUsd,
      measured: fmtCompactUsd(row.volume),
    });
  }

  if (entry.minBurst !== null) {
    const ok = row.burst !== null && row.burst >= entry.minBurst;
    checks.push({
      id: 'burst',
      ok,
      measured: row.burst !== null ? `×${row.burst.toFixed(1)}` : '—',
    });
  }

  if (entry.minNatr !== null) {
    const ok = row.natr !== null && row.natr >= entry.minNatr;
    checks.push({
      id: 'natr_min',
      ok,
      measured: row.natr !== null ? `${row.natr.toFixed(2)}%` : '—',
    });
  }

  if (entry.maxNatr !== null) {
    const ok = row.natr !== null && row.natr <= entry.maxNatr;
    checks.push({
      id: 'natr_max',
      ok,
      measured: row.natr !== null ? `${row.natr.toFixed(2)}%` : '—',
    });
  }

  if (entry.nearLevelMaxPct !== null) {
    const ok = row.nearLevel !== null && row.nearLevel.pct <= entry.nearLevelMaxPct;
    checks.push({
      id: 'near_level',
      ok,
      measured: row.nearLevel !== null ? `${row.nearLevel.pct.toFixed(2)}%` : '—',
    });
  }

  if (entry.allowedRegimes.length > 0) {
    const ok = regime !== null && entry.allowedRegimes.includes(regime.kind);
    checks.push({
      id: 'regime',
      ok,
      measured: regime ? regime.kind : '—',
    });
  }

  if (entry.requiredFormations.length > 0) {
    const hit = formations.find((f) => entry.requiredFormations.includes(f.kind)) ?? null;
    checks.push({
      id: 'formation',
      ok: hit !== null,
      measured: hit ? hit.kind : '—',
    });
  }

  if (entry.fundingMode !== 'any') {
    const absRate = row.funding !== null ? Math.abs(row.funding) : null;
    const ok =
      absRate !== null &&
      (entry.fundingMode === 'squeeze_only' ? absRate >= 0.0002 : absRate <= 0.00015);
    checks.push({
      id: 'funding',
      ok,
      measured: row.funding !== null ? `${(row.funding * 100).toFixed(4)}%` : '—',
    });
  }

  // "Do not enter" avoid guardrails.
  const blockedBy: AvoidRuleId[] = [];
  if (avoid.skipChop && regime?.kind === 'chop_skip') {
    blockedBy.push('skipChop');
  }
  if (avoid.skipCrowdedFunding && row.funding !== null && Math.abs(row.funding) >= 0.0003) {
    blockedBy.push('skipCrowdedFunding');
  }
  if (avoid.skipLowLiquidity && row.volume < 2_000_000) {
    blockedBy.push('skipLowLiquidity');
  }
  if (avoid.skipExtremeRange && row.rangePos !== null && (row.rangePos >= 0.92 || row.rangePos <= 0.08)) {
    blockedBy.push('skipExtremeRange');
  }

  const total = checks.length;
  const passed = checks.filter((c) => c.ok).length;
  const ratio = total > 0 ? round(passed / total, 4) : 0;
  const clean = blockedBy.length === 0;
  const fullMatch = total > 0 && passed === total && clean;
  const nearMatch = total > 0 && passed >= Math.max(1, total - 1) && clean;

  return {
    strategyId: strategy.id,
    version: strategy.version,
    passed,
    total,
    ratio,
    fullMatch,
    nearMatch,
    blockedBy,
    checks,
  };
}

// ---------- Journal Strategy Scorecard (On vs Off Strategy & Per Version) ----------

export type StrategyTradeTag = Readonly<{
  strategyId: string;
  version: string;
  adherence: StrategyAdherence;
}>;

export type BucketMetrics = Readonly<{
  count: number;
  wins: number;
  winShare: number;
  net: number;
  avg: number;
  profitFactor: number | null;
  avgR: number | null;
}>;

export type StrategyVersionStat = Readonly<{
  version: string;
  on: BucketMetrics;
  off: BucketMetrics;
}>;

export type StrategyScorecard = Readonly<{
  strategyId: string;
  name: string;
  builtin: boolean;
  currentVersion: string;
  on: BucketMetrics;
  off: BucketMetrics;
  versions: readonly StrategyVersionStat[];
}>;

export type JournalStrategySummary = Readonly<{
  cards: readonly StrategyScorecard[];
  onAll: BucketMetrics;
  offAll: BucketMetrics;
  untagged: BucketMetrics;
}>;

function bucketOf(list: readonly ProTrade[]): BucketMetrics {
  if (!list.length) {
    return { count: 0, wins: 0, winShare: 0, net: 0, avg: 0, profitFactor: null, avgR: null };
  }
  const wins = list.filter((t) => t.net > EPS);
  const losses = list.filter((t) => t.net < -EPS);
  const grossWin = wins.reduce((a, t) => a + t.net, 0);
  const grossLoss = Math.abs(losses.reduce((a, t) => a + t.net, 0));
  const net = list.reduce((a, t) => a + t.net, 0);
  const rs = list.map((t) => rOf(t.net, t.plan?.riskUsd)).filter((v): v is number => v !== null);
  return {
    count: list.length,
    wins: wins.length,
    winShare: round(wins.length / list.length, 4),
    net: round(net),
    avg: round(net / list.length),
    profitFactor: grossLoss > EPS ? round(grossWin / grossLoss, 2) : null,
    avgR: rs.length ? round(rs.reduce((a, v) => a + v, 0) / rs.length, 2) : null,
  };
}

/**
 * Computes honest post-fee Journal metrics comparing trades taken on-strategy vs off-strategy
 * and per strategy version (`v1.0` vs `v1.1`).
 */
export function strategyJournalStatsOf(
  trades: readonly ProTrade[],
  tags: Readonly<Record<string, StrategyTradeTag>>,
  strategies: readonly UserStrategy[],
): JournalStrategySummary {
  const onAllList: ProTrade[] = [];
  const offAllList: ProTrade[] = [];
  const untaggedList: ProTrade[] = [];
  const byStrategy = new Map<string, { on: ProTrade[]; off: ProTrade[]; byVer: Map<string, { on: ProTrade[]; off: ProTrade[] }> }>();

  for (const s of strategies) {
    byStrategy.set(s.id, { on: [], off: [], byVer: new Map() });
  }

  for (const trade of trades) {
    const tag = tags[trade.id];
    if (!tag || !tag.strategyId) {
      untaggedList.push(trade);
      continue;
    }
    const bucket: { on: ProTrade[]; off: ProTrade[]; byVer: Map<string, { on: ProTrade[]; off: ProTrade[] }> } =
      byStrategy.get(tag.strategyId) ?? { on: [], off: [], byVer: new Map() };
    if (!byStrategy.has(tag.strategyId)) byStrategy.set(tag.strategyId, bucket);
    const ver = tag.version || 'v1.0';
    const vb: { on: ProTrade[]; off: ProTrade[] } = bucket.byVer.get(ver) ?? { on: [], off: [] };
    if (!bucket.byVer.has(ver)) bucket.byVer.set(ver, vb);

    if (tag.adherence === 'off') {
      offAllList.push(trade);
      bucket.off.push(trade);
      vb.off.push(trade);
    } else {
      onAllList.push(trade);
      bucket.on.push(trade);
      vb.on.push(trade);
    }
  }

  const cards: StrategyScorecard[] = strategies.map((s) => {
    const b = byStrategy.get(s.id)!;
    const versions: StrategyVersionStat[] = [...b.byVer.entries()]
      .sort((a, z) => a[0].localeCompare(z[0], undefined, { numeric: true }))
      .map(([version, vb]) => ({
        version,
        on: bucketOf(vb.on),
        off: bucketOf(vb.off),
      }));
    return {
      strategyId: s.id,
      name: s.name,
      builtin: s.builtin,
      currentVersion: s.version,
      on: bucketOf(b.on),
      off: bucketOf(b.off),
      versions,
    };
  });

  return {
    cards,
    onAll: bucketOf(onAllList),
    offAll: bucketOf(offAllList),
    untagged: bucketOf(untaggedList),
  };
}

// ---------- Screener Alert Rules & Presets ----------

export type ScreenerAlertKind = 'price_cross' | 'near_level' | 'volume_burst' | 'funding_extreme' | 'strategy_match';
export type ScreenerAlertPresetId = 'scalp_burst' | 'swing_level' | 'funding_squeeze';

export type ScreenerAlertRule = Readonly<{
  id: string;
  kind: ScreenerAlertKind;
  /** Specific coin (`BTC`, `xyz:NVDA`) or null for any coin in Screener. */
  coin: string | null;
  label: string;
  /** Target price for `price_cross`. */
  price?: number | null;
  /** Direction for `price_cross`. */
  way?: 'above' | 'below';
  /** Threshold value: max % for `near_level`, min burst x for `volume_burst`, min bps/h for `funding_extreme`. */
  threshold?: number | null;
  /** Min 24h volume USD filter for multi-coin alerts. */
  minVolumeUsd?: number | null;
  /** Linked strategy id for `strategy_match`. */
  strategyId?: string | null;
  /** Whether to also mirror price crossings to server Web Push (works with tab closed). */
  push: boolean;
  enabled: boolean;
  /** Cooldown in seconds before the same (rule, coin) can fire again. */
  cooldownSec: number;
  createdAt: number;
  /** Last fired timestamps keyed by coin symbol (`BTC` -> ms). */
  lastFired: Readonly<Record<string, number>>;
}>;

export type FiredScreenerAlert = Readonly<{
  id: string;
  ruleId: string;
  kind: ScreenerAlertKind;
  coin: string;
  symbol: string;
  price: number | null;
  szDecimals: number;
  /** Numeric detail (e.g. burst `3.2`, distance `0.42`, funding bps `2.8`, passed count `5`). */
  value: number;
  /** Secondary numeric detail (e.g. total checks `5` for `strategy_match`). */
  total?: number;
  way?: 'above' | 'below';
  strategyName?: string;
  at: number;
  /** Direct deep link into RXN (`screener` or `trade`). */
  href: string;
}>;

export const MAX_SCREENER_ALERTS = 30;
export const MAX_FIRED_LOG = 40;

export function buildPresetAlert(
  preset: ScreenerAlertPresetId,
  coin: string | null,
  id: string,
  now: number,
): ScreenerAlertRule {
  switch (preset) {
    case 'scalp_burst':
      return {
        id,
        kind: 'volume_burst',
        coin,
        label: 'scalp_burst',
        threshold: 2.5,
        minVolumeUsd: 10_000_000,
        push: false,
        enabled: true,
        cooldownSec: 600,
        createdAt: now,
        lastFired: {},
      };
    case 'swing_level':
      return {
        id,
        kind: 'near_level',
        coin,
        label: 'swing_level',
        threshold: 0.7,
        minVolumeUsd: 15_000_000,
        push: false,
        enabled: true,
        cooldownSec: 900,
        createdAt: now,
        lastFired: {},
      };
    case 'funding_squeeze':
      return {
        id,
        kind: 'funding_extreme',
        coin,
        label: 'funding_squeeze',
        threshold: 2.5, // bps/h = 0.025%/h
        minVolumeUsd: 5_000_000,
        push: false,
        enabled: true,
        cooldownSec: 1800,
        createdAt: now,
        lastFired: {},
      };
  }
}

const VALID_ALERT_KINDS: readonly ScreenerAlertKind[] = [
  'price_cross',
  'near_level',
  'volume_burst',
  'funding_extreme',
  'strategy_match',
];

export function sanitizeScreenerAlert(raw: unknown): ScreenerAlertRule | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' && STRAT_ID_RE.test(o.id.trim()) ? o.id.trim() : null;
  if (!id || !VALID_ALERT_KINDS.includes(o.kind as ScreenerAlertKind)) return null;
  const kind = o.kind as ScreenerAlertKind;
  const coin = typeof o.coin === 'string' && o.coin.trim().length > 0 && o.coin.trim().length <= 32 ? o.coin.trim() : null;
  const label = typeof o.label === 'string' ? o.label.trim().slice(0, 64) : '';
  const price = posOrNull(o.price, 1e9);
  const way = o.way === 'below' ? 'below' : 'above';
  if (kind === 'price_cross' && (!coin || price === null)) return null;
  const threshold = posOrNull(o.threshold, 10_000);
  const minVolumeUsd = posOrNull(o.minVolumeUsd, 1e12);
  const strategyId = typeof o.strategyId === 'string' && STRAT_ID_RE.test(o.strategyId.trim()) ? o.strategyId.trim() : null;
  if (kind === 'strategy_match' && !strategyId) return null;
  const cooldownSec = finite(o.cooldownSec) && o.cooldownSec >= 30 ? Math.min(86_400, Math.floor(o.cooldownSec)) : 600;
  const createdAt = finite(o.createdAt) && o.createdAt >= 0 ? Math.floor(o.createdAt) : 0;
  const lastFired: Record<string, number> = {};
  if (o.lastFired && typeof o.lastFired === 'object' && !Array.isArray(o.lastFired)) {
    for (const [k, v] of Object.entries(o.lastFired as Record<string, unknown>)) {
      if (k.length <= 32 && finite(v) && v > 0) lastFired[k] = Math.floor(v);
    }
  }
  return {
    id,
    kind,
    coin,
    label,
    price,
    way: kind === 'price_cross' ? way : undefined,
    threshold,
    minVolumeUsd,
    strategyId,
    push: o.push === true,
    enabled: o.enabled !== false,
    cooldownSec,
    createdAt,
    lastFired,
  };
}

export function sanitizeScreenerAlerts(raw: unknown): readonly ScreenerAlertRule[] {
  if (!Array.isArray(raw)) return [];
  const out: ScreenerAlertRule[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_SCREENER_ALERTS) break;
    const rule = sanitizeScreenerAlert(item);
    if (!rule || seen.has(rule.id)) continue;
    seen.add(rule.id);
    out.push(rule);
  }
  return out;
}

/**
 * Pure deterministic pass evaluating active Screener alert rules against current rows, regimes, formations
 * and strategies. Enforces per-(rule, coin) cooldown so repeated ticks never spam.
 * One-shot `price_cross` alerts auto-disable once triggered.
 */
export function evaluateScreenerAlerts(args: Readonly<{
  rules: readonly ScreenerAlertRule[];
  rows: readonly ProRow[];
  regimes: ReadonlyMap<string, CoinRegime>;
  formations: ReadonlyMap<string, readonly FormationHit[]>;
  strategies: readonly UserStrategy[];
  now: number;
  maxPerPass?: number;
}>): Readonly<{ fired: readonly FiredScreenerAlert[]; nextRules: readonly ScreenerAlertRule[] }> {
  const { rules, rows, regimes, formations, strategies, now, maxPerPass = 4 } = args;
  const stratById = new Map(strategies.map((s) => [s.id, s] as const));
  const fired: FiredScreenerAlert[] = [];
  const nextRules: ScreenerAlertRule[] = [];

  for (const rule of rules) {
    if (!rule.enabled) {
      nextRules.push(rule);
      continue;
    }
    const candidates = rule.coin ? rows.filter((r) => r.coin === rule.coin) : rows;
    let updatedLast: Record<string, number> | null = null;
    let disableRule = false;

    for (const row of candidates) {
      if (fired.length >= maxPerPass) break;
      if (!rule.coin && rule.minVolumeUsd && row.volume < rule.minVolumeUsd) continue;
      const last = rule.lastFired[row.coin] ?? 0;
      if (last > 0 && now - last < rule.cooldownSec * 1_000) continue;

      let hit: FiredScreenerAlert | null = null;

      if (rule.kind === 'price_cross' && rule.price && row.price !== null) {
        const crossed = rule.way === 'below' ? row.price <= rule.price : row.price >= rule.price;
        if (crossed) {
          hit = {
            id: `${rule.id}:${row.coin}:${now}`,
            ruleId: rule.id,
            kind: rule.kind,
            coin: row.coin,
            symbol: row.symbol,
            price: row.price,
            szDecimals: row.szDecimals,
            value: rule.price,
            way: rule.way ?? 'above',
            at: now,
            href: `/trade?market=${encodeURIComponent(row.coin)}`,
          };
          disableRule = true;
        }
      } else if (rule.kind === 'near_level' && row.nearLevel) {
        const maxPct = rule.threshold ?? 0.7;
        if (row.nearLevel.pct <= maxPct) {
          hit = {
            id: `${rule.id}:${row.coin}:${now}`,
            ruleId: rule.id,
            kind: rule.kind,
            coin: row.coin,
            symbol: row.symbol,
            price: row.price,
            szDecimals: row.szDecimals,
            value: round(row.nearLevel.pct, 2),
            at: now,
            href: `/screener?coin=${encodeURIComponent(row.coin)}`,
          };
        }
      } else if (rule.kind === 'volume_burst' && row.burst !== null) {
        const minBurst = rule.threshold ?? 2.5;
        if (row.burst >= minBurst) {
          hit = {
            id: `${rule.id}:${row.coin}:${now}`,
            ruleId: rule.id,
            kind: rule.kind,
            coin: row.coin,
            symbol: row.symbol,
            price: row.price,
            szDecimals: row.szDecimals,
            value: round(row.burst, 1),
            at: now,
            href: `/screener?coin=${encodeURIComponent(row.coin)}`,
          };
        }
      } else if (rule.kind === 'funding_extreme' && row.funding !== null) {
        const minBps = rule.threshold ?? 2.5;
        const bps = Math.abs(row.funding) * 10_000;
        if (bps >= minBps) {
          hit = {
            id: `${rule.id}:${row.coin}:${now}`,
            ruleId: rule.id,
            kind: rule.kind,
            coin: row.coin,
            symbol: row.symbol,
            price: row.price,
            szDecimals: row.szDecimals,
            value: round(row.funding * 10_000, 2),
            at: now,
            href: `/screener?coin=${encodeURIComponent(row.coin)}`,
          };
        }
      } else if (rule.kind === 'strategy_match' && rule.strategyId) {
        const strat = stratById.get(rule.strategyId);
        if (strat) {
          const ev = evaluateStrategy(strat, row, regimes.get(row.coin) ?? null, formations.get(row.coin) ?? []);
          if (ev.fullMatch) {
            hit = {
              id: `${rule.id}:${row.coin}:${now}`,
              ruleId: rule.id,
              kind: rule.kind,
              coin: row.coin,
              symbol: row.symbol,
              price: row.price,
              szDecimals: row.szDecimals,
              value: ev.passed,
              total: ev.total,
              strategyName: strat.name,
              at: now,
              href: `/screener?coin=${encodeURIComponent(row.coin)}`,
            };
          }
        }
      }

      if (hit) {
        fired.push(hit);
        updatedLast ??= { ...rule.lastFired };
        updatedLast[row.coin] = now;
      }
    }

    if (updatedLast || disableRule) {
      nextRules.push({
        ...rule,
        enabled: disableRule ? false : rule.enabled,
        lastFired: updatedLast ?? rule.lastFired,
      });
    } else {
      nextRules.push(rule);
    }
  }

  return { fired, nextRules };
}
