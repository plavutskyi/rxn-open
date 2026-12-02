/**
 * Wire format, validation, signing message, size-budget enforcement and conflict-free multi-device merge
 * for RXN Trader Workspace Cloud Sync (Desktop ↔ Web ↔ Phone):
 * - Synced horizontal Signal Levels (price, coin, color, label, push alert flag, triggeredAt, deletion tombstones — up to 100 active levels);
 * - Global Pro DOM defaults (themes, custom colors, quick sizes 1–5, hotkeys, wall thresholds, auto-brackets, sounds);
 * - Saved Workspace Layouts (named page presets);
 * - Trading Day Focus Plan (`★` 1–5 pinned coins with bias, setup, note & refPrice);
 * - Custom User Strategies (`v1.0 → v1.1` versioned rule cards), Journal Strategy Tags & Screener Alert Rules.
 *
 * Shared between server (`cloud-store.ts`, `cloud-serve.ts`) and browser (`cloud-client.ts`).
 * Pure module, relative imports only — runs directly under `node --test`.
 */

import { parseFocusPlan, type FocusItem } from '../../engine/screener-pro.ts';
import {
  sanitizeScreenerAlerts,
  sanitizeStrategies,
  type ScreenerAlertRule,
  type StrategyAdherence,
  type StrategyTradeTag,
  type UserStrategy,
} from '../../engine/strategies.ts';
import type { SignalLevel } from '../desklink/levels.ts';

export const DESK_DEVICE_KEY = /^[A-Za-z0-9_-]{32,96}$/;
export const DESK_KEY_DAYS = 90;

export const DESK_CLOUD_LIMITS = {
  levelsTotal: 100,
  levelsPerCoin: 24,
  deletedMost: 200,
  labelMost: 32,
  savedLayoutsMost: 24,
  strategyTagsMost: 2_000,
  jsonMost: 350_000,
} as const;

export type DeskCloudState = Readonly<{
  v: 1;
  levels: Readonly<Record<string, readonly SignalLevel[]>>;
  deletedLevels: Readonly<Record<string, number>>;
  globalDom: Readonly<Record<string, unknown>> | null;
  globalDomAt: number;
  savedLayouts: readonly unknown[] | null;
  savedLayoutsAt: number;
  focusPlan: readonly FocusItem[] | null;
  focusPlanAt: number;
  strategies: readonly UserStrategy[] | null;
  strategiesAt: number;
  strategyTags: Readonly<Record<string, StrategyTradeTag>> | null;
  strategyTagsAt: number;
  screenerAlerts: readonly ScreenerAlertRule[] | null;
  screenerAlertsAt: number;
  updatedAt: number;
}>;

export const EMPTY_DESK_CLOUD: DeskCloudState = {
  v: 1,
  levels: {},
  deletedLevels: {},
  globalDom: null,
  globalDomAt: 0,
  savedLayouts: null,
  savedLayoutsAt: 0,
  focusPlan: null,
  focusPlanAt: 0,
  strategies: null,
  strategiesAt: 0,
  strategyTags: null,
  strategyTagsAt: 0,
  screenerAlerts: null,
  screenerAlertsAt: 0,
  updatedAt: 0,
};

function parseStrategyTags(raw: unknown): Readonly<Record<string, StrategyTradeTag>> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, StrategyTradeTag> = {};
  let count = 0;
  for (const [tradeId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= DESK_CLOUD_LIMITS.strategyTagsMost) break;
    if (!tradeId || tradeId.length > 96 || !val || typeof val !== 'object' || Array.isArray(val)) continue;
    const o = val as Record<string, unknown>;
    const strategyId = typeof o.strategyId === 'string' && o.strategyId.trim() ? o.strategyId.trim().slice(0, 48) : '';
    if (!strategyId) continue;
    const version = typeof o.version === 'string' && /^v\d+\.\d+$/.test(o.version.trim()) ? o.version.trim() : 'v1.0';
    const adherence: StrategyAdherence = o.adherence === 'off' ? 'off' : 'on';
    out[tradeId] = { strategyId, version, adherence };
    count += 1;
  }
  return out;
}

const COIN_RE = /^[A-Za-z0-9:@/_-]{1,32}$/;
const LEVEL_ID_RE = /^[A-Za-z0-9_-]{3,48}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

const cleanStamp = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/**
 * EIP-191 sign-in message for opening a device key on `/api/desk/key`:
 * plain words, no trade/transfer/withdrawal, bound to this host and key hash prefix.
 */
export function deskKeyMessageOf(input: Readonly<{ host: string; address: string; keyId: string; signedAt: string }>): string {
  return [
    'RXN Scalp Desk Cloud Sync',
    `Host: ${input.host}`,
    `Account: ${input.address.toLowerCase()}`,
    `Device key: ${input.keyId}`,
    `Signed at: ${input.signedAt}`,
    '',
    'No trade, no transfer, no withdrawal — syncs your signal levels, DOM settings and saved layouts across your devices.',
  ].join('\n');
}

/** Whether a device-key sign-in timestamp is within ±10 minutes of server clock. */
export function deskKeySignedFresh(signedAt: string, now: number): boolean {
  if (typeof signedAt !== 'string' || signedAt.length < 18 || signedAt.length > 36) return false;
  const parsed = Date.parse(signedAt);
  return Number.isFinite(parsed) && Math.abs(now - parsed) <= 10 * 60_000;
}

function parseLevel(coin: string, raw: unknown): SignalLevel | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  const price = typeof o.price === 'number' && Number.isFinite(o.price) && o.price > 0 ? o.price : 0;
  if (!LEVEL_ID_RE.test(id) || !(price > 0)) return null;
  const createdAt = cleanStamp(o.createdAt);
  const updatedAt = Math.max(createdAt, cleanStamp(o.updatedAt));
  const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim().slice(0, DESK_CLOUD_LIMITS.labelMost) : undefined;
  const color = typeof o.color === 'string' && HEX_RE.test(o.color) ? o.color.toLowerCase() : undefined;
  const triggeredAt = typeof o.triggeredAt === 'number' && Number.isFinite(o.triggeredAt) && o.triggeredAt > 0 ? Math.floor(o.triggeredAt) : null;
  return {
    id,
    coin,
    price,
    ...(label ? { label } : {}),
    ...(color ? { color } : {}),
    ...(o.push === true ? { push: true } : {}),
    createdAt,
    updatedAt,
    triggeredAt,
  };
}

function capLevels(byCoin: Record<string, readonly SignalLevel[]>): Readonly<Record<string, readonly SignalLevel[]>> {
  const flat: SignalLevel[] = [];
  for (const list of Object.values(byCoin)) flat.push(...list);
  if (flat.length <= DESK_CLOUD_LIMITS.levelsTotal) return byCoin;
  flat.sort((a, b) => b.updatedAt - a.updatedAt);
  const keep = new Set(flat.slice(0, DESK_CLOUD_LIMITS.levelsTotal).map((l) => l.id));
  const out: Record<string, readonly SignalLevel[]> = {};
  for (const [coin, list] of Object.entries(byCoin)) {
    const kept = list.filter((l) => keep.has(l.id));
    if (kept.length) out[coin] = kept;
  }
  return out;
}

/** Strict validation and sanitization of untrusted DeskCloudState JSON from network or local storage. */
export function parseDeskCloud(raw: unknown): DeskCloudState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;

  const levelsRaw: Record<string, readonly SignalLevel[]> = {};
  if (o.levels && typeof o.levels === 'object' && !Array.isArray(o.levels)) {
    for (const [coin, list] of Object.entries(o.levels as Record<string, unknown>)) {
      if (!COIN_RE.test(coin) || !Array.isArray(list)) continue;
      const seen = new Set<string>();
      const valid: SignalLevel[] = [];
      for (const item of list) {
        if (valid.length >= DESK_CLOUD_LIMITS.levelsPerCoin) break;
        const lv = parseLevel(coin, item);
        if (!lv || seen.has(lv.id)) continue;
        seen.add(lv.id);
        valid.push(lv);
      }
      if (valid.length) levelsRaw[coin] = valid;
    }
  }
  const levels = capLevels(levelsRaw);

  const delPairs: [string, number][] = [];
  if (o.deletedLevels && typeof o.deletedLevels === 'object' && !Array.isArray(o.deletedLevels)) {
    for (const [id, ts] of Object.entries(o.deletedLevels as Record<string, unknown>)) {
      if (!LEVEL_ID_RE.test(id)) continue;
      const stamp = cleanStamp(ts);
      if (stamp > 0) delPairs.push([id, stamp]);
    }
  }
  delPairs.sort((a, b) => b[1] - a[1]);
  const deletedLevels: Record<string, number> = Object.fromEntries(delPairs.slice(0, DESK_CLOUD_LIMITS.deletedMost));

  const globalDom = o.globalDom && typeof o.globalDom === 'object' && !Array.isArray(o.globalDom) ? (o.globalDom as Record<string, unknown>) : null;
  const globalDomAt = globalDom ? cleanStamp(o.globalDomAt) : 0;

  const savedLayouts = Array.isArray(o.savedLayouts) ? o.savedLayouts.slice(0, DESK_CLOUD_LIMITS.savedLayoutsMost) : null;
  const savedLayoutsAt = savedLayouts ? cleanStamp(o.savedLayoutsAt) : 0;

  const focusPlan = Array.isArray(o.focusPlan) ? parseFocusPlan(o.focusPlan) : null;
  const focusPlanAt = focusPlan !== null ? cleanStamp(o.focusPlanAt) : 0;

  const strategies = Array.isArray(o.strategies) ? sanitizeStrategies(o.strategies) : null;
  const strategiesAt = strategies !== null ? cleanStamp(o.strategiesAt) : 0;

  const strategyTags = parseStrategyTags(o.strategyTags);
  const strategyTagsAt = strategyTags !== null ? cleanStamp(o.strategyTagsAt) : 0;

  const screenerAlerts = Array.isArray(o.screenerAlerts) ? sanitizeScreenerAlerts(o.screenerAlerts) : null;
  const screenerAlertsAt = screenerAlerts !== null ? cleanStamp(o.screenerAlertsAt) : 0;

  const updatedAt = Math.max(
    cleanStamp(o.updatedAt),
    globalDomAt,
    savedLayoutsAt,
    focusPlanAt,
    strategiesAt,
    strategyTagsAt,
    screenerAlertsAt,
  );
  const candidate: DeskCloudState = {
    v: 1,
    levels,
    deletedLevels,
    globalDom,
    globalDomAt,
    savedLayouts,
    savedLayoutsAt,
    focusPlan,
    focusPlanAt,
    strategies,
    strategiesAt,
    strategyTags,
    strategyTagsAt,
    screenerAlerts,
    screenerAlertsAt,
    updatedAt,
  };
  if (JSON.stringify(candidate).length > DESK_CLOUD_LIMITS.jsonMost) {
    /* If savedLayouts pushes payload past budget, trim savedLayouts first while keeping levels, day plan, strategies & globalDom intact. */
    const slim: DeskCloudState = { ...candidate, savedLayouts: null, savedLayoutsAt: 0 };
    if (JSON.stringify(slim).length > DESK_CLOUD_LIMITS.jsonMost) return null;
    return slim;
  }
  return candidate;
}

/**
 * Deterministic, commutative CRDT-like LWW merge between two device states:
 * - Signal levels merge per ID: higher `updatedAt` wins; a deletion tombstone with `deletedAt >= level.updatedAt` removes the level on every device.
 * - Global DOM settings, Saved Layouts, Focus Plan, Strategies & Screener Alerts each follow their own `updatedAt` timestamp so editing on Phone never clobbers an independent Desktop edit.
 * - Journal Strategy Tags union-merge across devices with the fresher timestamp winning per trade ID.
 */
export function mergeDeskCloud(local: DeskCloudState, remote: DeskCloudState): DeskCloudState {
  const deletedMap = new Map<string, number>();
  for (const [id, ts] of Object.entries(local.deletedLevels)) deletedMap.set(id, ts);
  for (const [id, ts] of Object.entries(remote.deletedLevels)) deletedMap.set(id, Math.max(deletedMap.get(id) ?? 0, ts));

  const byId = new Map<string, SignalLevel>();
  const ingest = (src: Readonly<Record<string, readonly SignalLevel[]>>, preferOnTie: boolean) => {
    for (const list of Object.values(src)) {
      for (const lv of list) {
        const prev = byId.get(lv.id);
        if (!prev || lv.updatedAt > prev.updatedAt || (preferOnTie && lv.updatedAt === prev.updatedAt)) {
          byId.set(lv.id, lv);
        }
      }
    }
  };
  ingest(local.levels, false);
  ingest(remote.levels, true);

  const mergedByCoin: Record<string, SignalLevel[]> = {};
  for (const lv of byId.values()) {
    const delAt = deletedMap.get(lv.id) ?? 0;
    if (delAt >= lv.updatedAt) continue;
    (mergedByCoin[lv.coin] ??= []).push(lv);
  }
  for (const list of Object.values(mergedByCoin)) list.sort((a, b) => a.createdAt - b.createdAt);
  const levels = capLevels(mergedByCoin);

  const delSorted = [...deletedMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, DESK_CLOUD_LIMITS.deletedMost);
  const deletedLevels = Object.fromEntries(delSorted);

  const pickRemoteDom = remote.globalDom !== null && (local.globalDom === null || remote.globalDomAt >= local.globalDomAt);
  const globalDom = pickRemoteDom ? remote.globalDom : local.globalDom;
  const globalDomAt = pickRemoteDom ? remote.globalDomAt : local.globalDomAt;

  const pickRemoteLayouts = remote.savedLayouts !== null && (local.savedLayouts === null || remote.savedLayoutsAt >= local.savedLayoutsAt);
  const savedLayouts = pickRemoteLayouts ? remote.savedLayouts : local.savedLayouts;
  const savedLayoutsAt = pickRemoteLayouts ? remote.savedLayoutsAt : local.savedLayoutsAt;

  const pickRemoteFocus = remote.focusPlan !== null && (local.focusPlan === null || remote.focusPlanAt >= local.focusPlanAt);
  const focusPlan = pickRemoteFocus ? remote.focusPlan : local.focusPlan;
  const focusPlanAt = pickRemoteFocus ? remote.focusPlanAt : local.focusPlanAt;

  const pickRemoteStrats = remote.strategies !== null && (local.strategies === null || remote.strategiesAt >= local.strategiesAt);
  const strategies = pickRemoteStrats ? remote.strategies : local.strategies;
  const strategiesAt = pickRemoteStrats ? remote.strategiesAt : local.strategiesAt;

  const pickRemoteAlerts = remote.screenerAlerts !== null && (local.screenerAlerts === null || remote.screenerAlertsAt >= local.screenerAlertsAt);
  const screenerAlerts = pickRemoteAlerts ? remote.screenerAlerts : local.screenerAlerts;
  const screenerAlertsAt = pickRemoteAlerts ? remote.screenerAlertsAt : local.screenerAlertsAt;

  let strategyTags: Readonly<Record<string, StrategyTradeTag>> | null = null;
  let strategyTagsAt = 0;
  if (local.strategyTags !== null || remote.strategyTags !== null) {
    const remoteWins = remote.strategyTagsAt >= local.strategyTagsAt;
    const base = remoteWins ? (local.strategyTags ?? {}) : (remote.strategyTags ?? {});
    const over = remoteWins ? (remote.strategyTags ?? {}) : (local.strategyTags ?? {});
    const entries = Object.entries({ ...base, ...over }).slice(0, DESK_CLOUD_LIMITS.strategyTagsMost);
    strategyTags = Object.fromEntries(entries);
    strategyTagsAt = Math.max(local.strategyTagsAt, remote.strategyTagsAt);
  }

  const updatedAt = Math.max(
    local.updatedAt,
    remote.updatedAt,
    globalDomAt,
    savedLayoutsAt,
    focusPlanAt,
    strategiesAt,
    strategyTagsAt,
    screenerAlertsAt,
  );
  return {
    v: 1,
    levels,
    deletedLevels,
    globalDom,
    globalDomAt,
    savedLayouts,
    savedLayoutsAt,
    focusPlan,
    focusPlanAt,
    strategies,
    strategiesAt,
    strategyTags,
    strategyTagsAt,
    screenerAlerts,
    screenerAlertsAt,
    updatedAt,
  };
}
