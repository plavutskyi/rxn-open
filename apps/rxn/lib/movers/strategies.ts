'use client';

import { create } from 'zustand';
import {
  buildPresetAlert,
  bumpStrategyVersion,
  DEFAULT_STRATEGIES,
  MAX_FIRED_LOG,
  MAX_SCREENER_ALERTS,
  MAX_STRATEGIES,
  sanitizeScreenerAlerts,
  sanitizeStrategies,
  type FiredScreenerAlert,
  type ScreenerAlertPresetId,
  type ScreenerAlertRule,
  type StrategyAdherence,
  type StrategyTradeTag,
  type UserStrategy,
} from '@/engine/strategies';

/**
 * Browser stores for User Strategies, Journal Strategy Tags, and Screener Alerts.
 * Storage keys stay strictly under Cookie Policy prefixes (`rxn.screener.*` & `rxn.journal.*`).
 * Zero trading/signing imports; graceful in-memory fallback in private browsing.
 */

export const STRATEGIES_KEY = 'rxn.screener.strategies.v1';
export const JOURNAL_STRAT_TAGS_KEY = 'rxn.journal.strategies.v1';
const JOURNAL_STRAT_TAGS_AT_KEY = 'rxn.journal.strategies.at.v1';
export const SCREENER_ALERTS_KEY = 'rxn.screener.alerts.v1';

function readJson(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private mode or full quota: hold in memory for this visit. */
  }
}

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function sanitizeTradeTags(raw: unknown): Record<string, StrategyTradeTag> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, StrategyTradeTag> = {};
  for (const [tradeId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const o = val as Record<string, unknown>;
    const strategyId = typeof o.strategyId === 'string' && o.strategyId.trim() ? o.strategyId.trim().slice(0, 48) : '';
    if (!strategyId) continue;
    const version = typeof o.version === 'string' && /^v\d+\.\d+$/.test(o.version.trim()) ? o.version.trim() : 'v1.0';
    const adherence: StrategyAdherence = o.adherence === 'off' ? 'off' : 'on';
    out[tradeId] = { strategyId, version, adherence };
  }
  return out;
}

// ---------- Strategies & Journal Tags Store ----------

type StrategiesState = {
  loaded: boolean;
  strategies: readonly UserStrategy[];
  activeId: string | null;
  onlyMatching: boolean;
  tradeTags: Readonly<Record<string, StrategyTradeTag>>;
  revision: number;
  updatedAt: number;
  tagsRevision: number;
  tagsUpdatedAt: number;
  load: () => void;
  setActive: (id: string | null) => void;
  setOnlyMatching: (on: boolean) => void;
  create: (input: Omit<UserStrategy, 'id' | 'builtin' | 'version' | 'history' | 'updatedAt'>) => UserStrategy | null;
  updateVersion: (
    id: string,
    patch: Partial<Pick<UserStrategy, 'name' | 'style' | 'scope' | 'entry' | 'avoid' | 'risk'>>,
    note: string,
  ) => UserStrategy | null;
  duplicate: (id: string, name: string) => UserStrategy | null;
  remove: (id: string) => void;
  resetDefaults: () => void;
  tagTrade: (tradeId: string, tag: StrategyTradeTag | null) => void;
  applyRemoteStrategies: (strategies: readonly UserStrategy[], updatedAt: number) => void;
  applyRemoteTags: (tags: Readonly<Record<string, StrategyTradeTag>>, updatedAt: number) => void;
};

export const useStrategies = create<StrategiesState>((set, get) => ({
  loaded: false,
  strategies: DEFAULT_STRATEGIES,
  activeId: null,
  onlyMatching: false,
  tradeTags: {},
  revision: 0,
  updatedAt: 0,
  tagsRevision: 0,
  tagsUpdatedAt: 0,

  load: () => {
    if (get().loaded) return;
    const rawStrat = readJson(STRATEGIES_KEY) as { list?: unknown; activeId?: unknown; updatedAt?: unknown } | null;
    const strategies = rawStrat && Array.isArray(rawStrat.list) ? sanitizeStrategies(rawStrat.list) : DEFAULT_STRATEGIES;
    const activeId =
      typeof rawStrat?.activeId === 'string' && strategies.some((s) => s.id === rawStrat.activeId)
        ? rawStrat.activeId
        : null;
    const maxStratAt = strategies.reduce((m, s) => Math.max(m, s.updatedAt || 0), 0);
    const updatedAt =
      typeof rawStrat?.updatedAt === 'number' && Number.isFinite(rawStrat.updatedAt) && rawStrat.updatedAt > 0
        ? Math.floor(rawStrat.updatedAt)
        : rawStrat && Array.isArray(rawStrat.list)
          ? maxStratAt
          : 0;
    const tradeTags = sanitizeTradeTags(readJson(JOURNAL_STRAT_TAGS_KEY));
    const rawTagsAt = Number(readJson(JOURNAL_STRAT_TAGS_AT_KEY) ?? 0);
    const tagsUpdatedAt =
      Number.isFinite(rawTagsAt) && rawTagsAt > 0
        ? Math.floor(rawTagsAt)
        : Object.keys(tradeTags).length > 0
          ? 1
          : 0;
    set({ loaded: true, strategies, activeId, tradeTags, updatedAt, tagsUpdatedAt });
  },

  setActive: (activeId) => {
    const strategies = get().strategies;
    const valid = activeId && strategies.some((s) => s.id === activeId) ? activeId : null;
    set({ activeId: valid, onlyMatching: valid ? get().onlyMatching : false });
    writeJson(STRATEGIES_KEY, { list: strategies, activeId: valid, updatedAt: get().updatedAt });
  },

  setOnlyMatching: (onlyMatching) => set({ onlyMatching }),

  create: (input) => {
    const cur = get().strategies;
    if (cur.length >= MAX_STRATEGIES) return null;
    const now = Date.now();
    const created: UserStrategy = {
      ...input,
      id: uid('strat'),
      name: input.name.trim().slice(0, 48) || 'My Strategy',
      builtin: false,
      version: 'v1.0',
      history: [{ version: 'v1.0', at: now, note: 'created' }],
      updatedAt: now,
    };
    const next = [...cur, created];
    set((s) => ({ strategies: next, activeId: created.id, loaded: true, updatedAt: now, revision: s.revision + 1 }));
    writeJson(STRATEGIES_KEY, { list: next, activeId: created.id, updatedAt: now });
    return created;
  },

  updateVersion: (id, patch, note) => {
    const cur = get().strategies;
    const idx = cur.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const now = Date.now();
    const bumped = bumpStrategyVersion(cur[idx]!, patch, note, now);
    const next = cur.slice();
    next[idx] = bumped;
    set((s) => ({ strategies: next, loaded: true, updatedAt: now, revision: s.revision + 1 }));
    writeJson(STRATEGIES_KEY, { list: next, activeId: get().activeId, updatedAt: now });
    return bumped;
  },

  duplicate: (id, name) => {
    const src = get().strategies.find((s) => s.id === id);
    if (!src) return null;
    return get().create({
      name: name.trim().slice(0, 48) || `${src.name} copy`,
      style: src.style,
      scope: src.scope,
      entry: { ...src.entry, allowedRegimes: [...src.entry.allowedRegimes], requiredFormations: [...src.entry.requiredFormations] },
      avoid: { ...src.avoid },
      risk: { ...src.risk },
    });
  },

  remove: (id) => {
    const cur = get().strategies;
    const next = cur.filter((s) => s.id !== id);
    const list = next.length ? next : DEFAULT_STRATEGIES;
    const activeId = get().activeId === id ? null : get().activeId;
    const now = Date.now();
    set((s) => ({ strategies: list, activeId, onlyMatching: activeId ? s.onlyMatching : false, updatedAt: now, revision: s.revision + 1 }));
    writeJson(STRATEGIES_KEY, { list, activeId, updatedAt: now });
  },

  resetDefaults: () => {
    const now = Date.now();
    set((s) => ({ strategies: DEFAULT_STRATEGIES, activeId: null, onlyMatching: false, updatedAt: now, revision: s.revision + 1 }));
    writeJson(STRATEGIES_KEY, { list: DEFAULT_STRATEGIES, activeId: null, updatedAt: now });
  },

  tagTrade: (tradeId, tag) => {
    const next = { ...get().tradeTags };
    if (!tag) delete next[tradeId];
    else next[tradeId] = tag;
    const now = Date.now();
    set((s) => ({ tradeTags: next, tagsUpdatedAt: now, tagsRevision: s.tagsRevision + 1 }));
    writeJson(JOURNAL_STRAT_TAGS_KEY, next);
    writeJson(JOURNAL_STRAT_TAGS_AT_KEY, now);
  },

  applyRemoteStrategies: (strategies, updatedAt) => {
    const clean = sanitizeStrategies(strategies);
    const activeId = get().activeId && clean.some((s) => s.id === get().activeId) ? get().activeId : null;
    set({ strategies: clean, activeId, updatedAt, loaded: true });
    writeJson(STRATEGIES_KEY, { list: clean, activeId, updatedAt });
  },

  applyRemoteTags: (tags, updatedAt) => {
    const clean = sanitizeTradeTags(tags);
    set({ tradeTags: clean, tagsUpdatedAt: updatedAt, loaded: true });
    writeJson(JOURNAL_STRAT_TAGS_KEY, clean);
    writeJson(JOURNAL_STRAT_TAGS_AT_KEY, updatedAt);
  },
}));

// ---------- Screener Alerts Store ----------

type AlertsState = {
  loaded: boolean;
  rules: readonly ScreenerAlertRule[];
  fired: readonly FiredScreenerAlert[];
  unseen: number;
  sound: boolean;
  browserNotify: boolean;
  telegramNotify: boolean;
  toast: FiredScreenerAlert | null;
  revision: number;
  updatedAt: number;
  load: () => void;
  addRule: (rule: Omit<ScreenerAlertRule, 'id' | 'createdAt' | 'lastFired'>) => ScreenerAlertRule | null;
  addPreset: (preset: ScreenerAlertPresetId, coin?: string | null) => ScreenerAlertRule | null;
  toggleRule: (id: string) => void;
  removeRule: (id: string) => void;
  applyEval: (fired: readonly FiredScreenerAlert[], nextRules: readonly ScreenerAlertRule[]) => void;
  clearFired: () => void;
  markSeen: () => void;
  dismissToast: () => void;
  setSound: (on: boolean) => void;
  setBrowserNotify: (on: boolean) => void;
  setTelegramNotify: (on: boolean) => void;
  applyRemoteRules: (rules: readonly ScreenerAlertRule[], updatedAt: number) => void;
};

type KeptAlerts = Readonly<{
  rules: readonly ScreenerAlertRule[];
  fired: readonly FiredScreenerAlert[];
  sound: boolean;
  browserNotify: boolean;
  telegramNotify: boolean;
  updatedAt?: number;
}>;

function saveAlerts(st: KeptAlerts): void {
  writeJson(SCREENER_ALERTS_KEY, {
    v: 1,
    rules: st.rules,
    fired: st.fired.slice(0, MAX_FIRED_LOG),
    sound: st.sound,
    browserNotify: st.browserNotify,
    telegramNotify: st.telegramNotify,
    ...(typeof st.updatedAt === 'number' ? { updatedAt: st.updatedAt } : {}),
  });
}

/** Two crisp soft tones distinct from order fills. */
export function playScreenerChime(): void {
  try {
    const ctx = (playScreenerChime as { ctx?: AudioContext }).ctx ?? new AudioContext();
    (playScreenerChime as { ctx?: AudioContext }).ctx = ctx;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    [880, 1175].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const at = now + i * 0.11;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.06, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.22);
    });
  } catch {
    /* Silent fallback if browser blocks autoplay audio. */
  }
}

export const useScreenerAlerts = create<AlertsState>((set, get) => ({
  loaded: false,
  rules: [],
  fired: [],
  unseen: 0,
  sound: true,
  browserNotify: false,
  telegramNotify: true,
  toast: null,
  revision: 0,
  updatedAt: 0,

  load: () => {
    if (get().loaded) return;
    const raw = readJson(SCREENER_ALERTS_KEY) as Record<string, unknown> | null;
    const rules = sanitizeScreenerAlerts(raw?.rules);
    const fired = Array.isArray(raw?.fired) ? (raw.fired as FiredScreenerAlert[]).slice(0, MAX_FIRED_LOG) : [];
    const sound = raw?.sound !== false;
    const browserNotify = raw?.browserNotify === true;
    const telegramNotify = raw?.telegramNotify !== false;
    const maxAt = rules.reduce((m, r) => Math.max(m, r.createdAt || 0), 0);
    const updatedAt =
      typeof raw?.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
        ? Math.floor(raw.updatedAt)
        : maxAt;
    set({ loaded: true, rules, fired, sound, browserNotify, telegramNotify, updatedAt });
  },

  addRule: (input) => {
    const cur = get().rules;
    if (cur.length >= MAX_SCREENER_ALERTS) return null;
    const now = Date.now();
    const rule: ScreenerAlertRule = {
      ...input,
      id: uid('al'),
      createdAt: now,
      lastFired: {},
    };
    const next = [rule, ...cur];
    set((s) => ({ rules: next, loaded: true, updatedAt: now, revision: s.revision + 1 }));
    saveAlerts({ rules: next, fired: get().fired, sound: get().sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt: now });
    return rule;
  },

  addPreset: (preset, coin = null) => {
    const cur = get().rules;
    if (cur.length >= MAX_SCREENER_ALERTS) return null;
    const now = Date.now();
    const rule = buildPresetAlert(preset, coin, uid('al'), now);
    const next = [rule, ...cur];
    set((s) => ({ rules: next, loaded: true, updatedAt: now, revision: s.revision + 1 }));
    saveAlerts({ rules: next, fired: get().fired, sound: get().sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt: now });
    return rule;
  },

  toggleRule: (id) => {
    const now = Date.now();
    const next = get().rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    set((s) => ({ rules: next, updatedAt: now, revision: s.revision + 1 }));
    saveAlerts({ rules: next, fired: get().fired, sound: get().sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt: now });
  },

  removeRule: (id) => {
    const now = Date.now();
    const next = get().rules.filter((r) => r.id !== id);
    set((s) => ({ rules: next, updatedAt: now, revision: s.revision + 1 }));
    saveAlerts({ rules: next, fired: get().fired, sound: get().sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt: now });
  },

  applyEval: (fresh, nextRules) => {
    const cur = get();
    const fired = fresh.length ? [...fresh, ...cur.fired].slice(0, MAX_FIRED_LOG) : cur.fired;
    set({
      rules: nextRules,
      fired,
      unseen: cur.unseen + fresh.length,
      toast: fresh[0] ?? cur.toast,
    });
    saveAlerts({ rules: nextRules, fired, sound: cur.sound, browserNotify: cur.browserNotify, telegramNotify: cur.telegramNotify, updatedAt: cur.updatedAt });
    if (fresh.length && cur.sound) playScreenerChime();
  },

  clearFired: () => {
    set({ fired: [], unseen: 0, toast: null });
    saveAlerts({ rules: get().rules, fired: [], sound: get().sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt: get().updatedAt });
  },

  markSeen: () => set({ unseen: 0 }),
  dismissToast: () => set({ toast: null }),

  setSound: (sound) => {
    set({ sound });
    saveAlerts({ rules: get().rules, fired: get().fired, sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt: get().updatedAt });
  },

  setBrowserNotify: (browserNotify) => {
    set({ browserNotify });
    saveAlerts({ rules: get().rules, fired: get().fired, sound: get().sound, browserNotify, telegramNotify: get().telegramNotify, updatedAt: get().updatedAt });
  },

  setTelegramNotify: (telegramNotify) => {
    set({ telegramNotify });
    saveAlerts({ rules: get().rules, fired: get().fired, sound: get().sound, browserNotify: get().browserNotify, telegramNotify, updatedAt: get().updatedAt });
  },

  applyRemoteRules: (rules, updatedAt) => {
    const clean = sanitizeScreenerAlerts(rules);
    set({ rules: clean, updatedAt, loaded: true });
    saveAlerts({ rules: clean, fired: get().fired, sound: get().sound, browserNotify: get().browserNotify, telegramNotify: get().telegramNotify, updatedAt });
  },
}));
