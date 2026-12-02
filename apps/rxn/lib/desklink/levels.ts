import { create } from 'zustand';

/**
 * Synced Chart ↔ DOM horizontal signal levels (RXN Pro DOM v2 + Cloud Desk Sync):
 * - Pressing `Z` on a DOM row (or editing in the Alerts → Levels tab) manages horizontal price levels across coins.
 * - Synced instantaneously across DOM, Chart, and multi-monitor popout windows via BroadcastChannel + localStorage,
 *   and across Desktop ↔ Web ↔ Phone when RXN Cloud Desk Sync is enabled.
 * - Supports custom colors, labels, deletion tombstones (for conflict-free multi-device merge), and per-level Push alerts
 *   (up to 100 active levels across all coins).
 */

export const LEVEL_COLORS = ['#ff9f1c', '#14f195', '#f43f5e', '#38bdf8', '#a855f7'] as const;
export type LevelColor = (typeof LEVEL_COLORS)[number];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export type SignalLevel = Readonly<{
  id: string;
  coin: string;
  price: number;
  label?: string;
  color?: string;
  push?: boolean;
  createdAt: number;
  updatedAt: number;
  triggeredAt?: number | null;
}>;

export type LevelOptions = Readonly<{
  label?: string;
  color?: string;
  push?: boolean;
}>;

export const EMPTY_LEVELS: readonly SignalLevel[] = [];
export const MAX_TOTAL_LEVELS = 100;

const STORAGE_KEY = 'rxn.desk.levels.v1';
const DELETED_KEY = 'rxn.desk.levels-del.v1';
const CHANNEL_NAME = 'rxn.desk.levels.bc.v1';
const MAX_PER_COIN = 24;
const MAX_DELETED = 200;

type LevelsState = Readonly<{
  byCoin: Readonly<Record<string, readonly SignalLevel[]>>;
  deleted: Readonly<Record<string, number>>;
  /** Monotonic local-mutation counter (remote sync updates do not bump this, avoiding echo loops). */
  revision: number;
  loaded: boolean;
  load: () => void;
  toggle: (coin: string, price: number, tolerance: number, opts?: string | LevelOptions) => 'added' | 'removed';
  add: (coin: string, price: number, opts?: LevelOptions) => SignalLevel | null;
  update: (coin: string, id: string, patch: Partial<Pick<SignalLevel, 'price' | 'label' | 'color' | 'push' | 'triggeredAt'>>) => void;
  remove: (coin: string, id: string) => void;
  clearCoin: (coin: string) => void;
  markTriggered: (coin: string, id: string, at: number) => void;
  /** Inserts shared levels (e.g. Squad Alert / Megaphone link), skipping duplicates within `tolerance`. */
  upsertBatch: (coin: string, items: readonly Readonly<{ price: number; label?: string; color?: string; push?: boolean }>[], tolerance?: number) => number;
  /** Applies a merged cloud snapshot without bumping `revision`. */
  applyRemote: (byCoin: Readonly<Record<string, readonly SignalLevel[]>>, deleted: Readonly<Record<string, number>>) => void;
}>;

let bc: BroadcastChannel | null = null;

function cleanColor(c: unknown): string | undefined {
  return typeof c === 'string' && HEX_COLOR.test(c) ? c.toLowerCase() : undefined;
}

function cleanLabel(s: unknown): string | undefined {
  if (typeof s !== 'string') return undefined;
  const trimmed = s.trim().slice(0, 32);
  return trimmed || undefined;
}

function trimTotalLevels(byCoin: Record<string, readonly SignalLevel[]>): Record<string, readonly SignalLevel[]> {
  const flat: SignalLevel[] = [];
  for (const list of Object.values(byCoin)) flat.push(...list);
  if (flat.length <= MAX_TOTAL_LEVELS) return byCoin;
  flat.sort((a, b) => b.updatedAt - a.updatedAt);
  const keep = new Set(flat.slice(0, MAX_TOTAL_LEVELS).map((l) => l.id));
  const out: Record<string, readonly SignalLevel[]> = {};
  for (const [coin, list] of Object.entries(byCoin)) {
    const kept = list.filter((l) => keep.has(l.id));
    if (kept.length) out[coin] = kept;
  }
  return out;
}

function trimDeleted(deleted: Record<string, number>): Record<string, number> {
  const entries = Object.entries(deleted).filter(([, t]) => typeof t === 'number' && Number.isFinite(t) && t > 0);
  if (entries.length <= MAX_DELETED) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, MAX_DELETED));
}

function readStored(): Record<string, readonly SignalLevel[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SignalLevel[]> = {};
    for (const [coin, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const valid: SignalLevel[] = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        if (typeof r.id === 'string' && typeof r.price === 'number' && Number.isFinite(r.price) && r.price > 0) {
          const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now();
          const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : createdAt;
          const label = cleanLabel(r.label);
          const color = cleanColor(r.color);
          valid.push({
            id: r.id,
            coin,
            price: r.price,
            ...(label ? { label } : {}),
            ...(color ? { color } : {}),
            ...(r.push === true ? { push: true } : {}),
            createdAt,
            updatedAt,
            triggeredAt: typeof r.triggeredAt === 'number' ? r.triggeredAt : null,
          });
        }
      }
      if (valid.length) out[coin] = valid.slice(-MAX_PER_COIN);
    }
    return trimTotalLevels(out);
  } catch {
    return {};
  }
}

function readDeleted(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DELETED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return trimDeleted(parsed as Record<string, number>);
  } catch {
    return {};
  }
}

function saveStored(byCoin: Readonly<Record<string, readonly SignalLevel[]>>, deleted: Readonly<Record<string, number>>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(byCoin));
    window.localStorage.setItem(DELETED_KEY, JSON.stringify(deleted));
  } catch {
    /* Storage full or unavailable. */
  }
  try {
    bc?.postMessage({ type: 'sync', byCoin, deleted });
  } catch {
    /* BroadcastChannel closed. */
  }
}

const newLevelId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const useSignalLevels = create<LevelsState>((set, get) => ({
  byCoin: {},
  deleted: {},
  revision: 0,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    const stored = readStored();
    const deleted = readDeleted();
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' && !bc) {
      try {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = (ev) => {
          if (ev.data?.type === 'sync' && ev.data.byCoin && typeof ev.data.byCoin === 'object') {
            set({
              byCoin: ev.data.byCoin,
              ...(ev.data.deleted && typeof ev.data.deleted === 'object' ? { deleted: ev.data.deleted } : {}),
            });
          }
        };
      } catch {
        bc = null;
      }
    }
    set({ byCoin: stored, deleted, loaded: true });
  },
  toggle: (coin, price, tolerance, opts) => {
    if (!(price > 0) || !Number.isFinite(price)) return 'removed';
    const options: LevelOptions = typeof opts === 'string' ? { label: opts } : (opts ?? {});
    const cur = get().byCoin[coin] ?? [];
    const tol = Math.max(0, tolerance);
    const hit = cur.find((l) => Math.abs(l.price - price) <= tol + 1e-12);
    const now = Date.now();
    let next: readonly SignalLevel[];
    let result: 'added' | 'removed';
    const nextDeleted = { ...get().deleted };
    if (hit) {
      next = cur.filter((l) => l.id !== hit.id);
      nextDeleted[hit.id] = now;
      result = 'removed';
    } else {
      const label = cleanLabel(options.label);
      const color = cleanColor(options.color);
      const created: SignalLevel = {
        id: newLevelId(),
        coin,
        price,
        ...(label ? { label } : {}),
        ...(color ? { color } : {}),
        ...(options.push ? { push: true } : {}),
        createdAt: now,
        updatedAt: now,
        triggeredAt: null,
      };
      next = [...cur, created].slice(-MAX_PER_COIN);
      result = 'added';
    }
    const rawByCoin: Record<string, readonly SignalLevel[]> = { ...get().byCoin, [coin]: next };
    if (next.length === 0) delete rawByCoin[coin];
    const byCoin = trimTotalLevels(rawByCoin);
    const deleted = trimDeleted(nextDeleted);
    set({ byCoin, deleted, revision: get().revision + 1, loaded: true });
    saveStored(byCoin, deleted);
    return result;
  },
  add: (coin, price, opts) => {
    if (!(price > 0) || !Number.isFinite(price)) return null;
    const now = Date.now();
    const label = cleanLabel(opts?.label);
    const color = cleanColor(opts?.color);
    const created: SignalLevel = {
      id: newLevelId(),
      coin,
      price,
      ...(label ? { label } : {}),
      ...(color ? { color } : {}),
      ...(opts?.push ? { push: true } : {}),
      createdAt: now,
      updatedAt: now,
      triggeredAt: null,
    };
    const cur = get().byCoin[coin] ?? [];
    const next = [...cur, created].slice(-MAX_PER_COIN);
    const byCoin = trimTotalLevels({ ...get().byCoin, [coin]: next });
    const deleted = get().deleted;
    set({ byCoin, revision: get().revision + 1, loaded: true });
    saveStored(byCoin, deleted);
    return created;
  },
  update: (coin, id, patch) => {
    const cur = get().byCoin[coin];
    if (!cur) return;
    const now = Date.now();
    let changed = false;
    const next = cur.map((l) => {
      if (l.id !== id) return l;
      changed = true;
      const price = patch.price !== undefined && Number.isFinite(patch.price) && patch.price > 0 ? patch.price : l.price;
      const label = patch.label !== undefined ? cleanLabel(patch.label) : l.label;
      const color = patch.color !== undefined ? cleanColor(patch.color) : l.color;
      const push = patch.push !== undefined ? (patch.push ? true : undefined) : l.push;
      const triggeredAt = patch.triggeredAt !== undefined ? patch.triggeredAt : price !== l.price ? null : l.triggeredAt;
      return {
        id: l.id,
        coin: l.coin,
        price,
        ...(label ? { label } : {}),
        ...(color ? { color } : {}),
        ...(push ? { push: true } : {}),
        createdAt: l.createdAt,
        updatedAt: now,
        triggeredAt: triggeredAt ?? null,
      };
    });
    if (!changed) return;
    const byCoin = { ...get().byCoin, [coin]: next };
    const deleted = get().deleted;
    set({ byCoin, revision: get().revision + 1 });
    saveStored(byCoin, deleted);
  },
  remove: (coin, id) => {
    const cur = get().byCoin[coin] ?? [];
    const next = cur.filter((l) => l.id !== id);
    const byCoin = { ...get().byCoin, [coin]: next };
    if (next.length === 0) delete byCoin[coin];
    const deleted = trimDeleted({ ...get().deleted, [id]: Date.now() });
    set({ byCoin, deleted, revision: get().revision + 1 });
    saveStored(byCoin, deleted);
  },
  clearCoin: (coin) => {
    const cur = get().byCoin[coin] ?? [];
    const byCoin = { ...get().byCoin };
    delete byCoin[coin];
    const now = Date.now();
    const nextDel = { ...get().deleted };
    for (const l of cur) nextDel[l.id] = now;
    const deleted = trimDeleted(nextDel);
    set({ byCoin, deleted, revision: get().revision + 1 });
    saveStored(byCoin, deleted);
  },
  markTriggered: (coin, id, at) => {
    const cur = get().byCoin[coin];
    if (!cur) return;
    const next = cur.map((l) => (l.id === id ? { ...l, triggeredAt: at, updatedAt: Math.max(l.updatedAt, at) } : l));
    const byCoin = { ...get().byCoin, [coin]: next };
    const deleted = get().deleted;
    set({ byCoin, revision: get().revision + 1 });
    saveStored(byCoin, deleted);
  },
  upsertBatch: (coin, items, tolerance = 0) => {
    if (!coin || items.length === 0) return 0;
    const cur = [...(get().byCoin[coin] ?? [])];
    const now = Date.now();
    let added = 0;
    for (const item of items) {
      if (!(item.price > 0) || !Number.isFinite(item.price)) continue;
      const tol = tolerance > 0 ? tolerance : item.price * 0.0001;
      if (cur.some((l) => Math.abs(l.price - item.price) <= tol)) continue;
      const label = cleanLabel(item.label);
      const color = cleanColor(item.color);
      cur.push({
        id: newLevelId(),
        coin,
        price: item.price,
        ...(label ? { label } : {}),
        ...(color ? { color } : {}),
        ...(item.push ? { push: true } : {}),
        createdAt: now + added,
        updatedAt: now + added,
        triggeredAt: null,
      });
      added += 1;
    }
    if (added === 0) return 0;
    const byCoin = trimTotalLevels({ ...get().byCoin, [coin]: cur.slice(-MAX_PER_COIN) });
    const deleted = get().deleted;
    set({ byCoin, revision: get().revision + 1, loaded: true });
    saveStored(byCoin, deleted);
    return added;
  },
  applyRemote: (byCoin, deleted) => {
    const trimmed = trimTotalLevels({ ...byCoin });
    const cleanDel = trimDeleted({ ...deleted });
    set({ byCoin: trimmed, deleted: cleanDel, loaded: true });
    saveStored(trimmed, cleanDel);
  },
}));
