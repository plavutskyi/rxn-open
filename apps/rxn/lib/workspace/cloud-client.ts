'use client';

import { create } from 'zustand';
import { useSignalLevels, type SignalLevel } from '../desklink/levels.ts';
import { useFocusPlan } from '../movers/focus-plan.ts';
import { useScreenerAlerts, useStrategies } from '../movers/strategies.ts';
import { useProDomGlobal } from '../prodom/global.ts';
import { useAlerts } from '../pwa/notify.ts';
import {
  DESK_DEVICE_KEY,
  EMPTY_DESK_CLOUD,
  deskKeyMessageOf,
  mergeDeskCloud,
  parseDeskCloud,
  type DeskCloudState,
} from './cloud-wire.ts';
import { CLOUD_META_KEY, reloadSaved, SAVED_KEY, useDesk } from './store.ts';

/**
 * Browser client for RXN Scalp Desk Cloud Sync (Desktop ↔ Web ↔ Phone):
 * - Authenticates with 1 wallet `personal_sign` signature (EVM extension, WalletConnect, Solana Seeker, or Privy) via `POST /api/desk/key`;
 * - Pushes local level edits, global DOM defaults (themes, hotkeys, quick sizes, auto-brackets), and saved layouts on a 700ms debounce;
 * - Polls `GET /api/desk/sync` every 5s while visible (plus on window focus) and merges seamlessly without echo loops;
 * - Mirrors `push: true` signal levels into RXN's existing Web Push watch (`useAlerts` -> `/api/push`) for off-screen mobile alerts.
 */

export type DeskCloudStatus = 'idle' | 'asking' | 'syncing' | 'synced' | 'declined' | 'offline' | 'error';

export type DeskSigner = Readonly<{
  request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown>;
}>;

const KEYS_STORE = 'rxn.desk.cloud.keys.v1';
const META_STORE = CLOUD_META_KEY;
const POLL_MS = 5_000;
const PUSH_DEBOUNCE_MS = 700;

type CloudClientState = Readonly<{
  account: string | null;
  status: DeskCloudStatus;
  lastSyncedAt: number | null;
  initForAccount: (address: string | null) => void;
  connect: (address: string, signer: DeskSigner) => Promise<DeskCloudStatus>;
  disconnect: () => void;
  syncNow: (pushLocal?: boolean) => Promise<void>;
}>;

function readJson(key: string): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? 'null') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing or full quota. */
  }
}

export function deskCloudKeyOf(address: string): string | null {
  const k = readJson(KEYS_STORE)[address.toLowerCase()];
  return typeof k === 'string' && DESK_DEVICE_KEY.test(k) ? k : null;
}

function saveDeskCloudKey(address: string, key: string | null): void {
  const all = readJson(KEYS_STORE);
  const addr = address.toLowerCase();
  if (key) all[addr] = key;
  else delete all[addr];
  writeJson(KEYS_STORE, all);
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const hexOf = (text: string) =>
  `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function readSavedLayouts(): { layouts: readonly unknown[] | null; at: number } {
  if (typeof window === 'undefined') return { layouts: null, at: 0 };
  try {
    const raw = window.localStorage.getItem(SAVED_KEY);
    if (!raw) return { layouts: null, at: 0 };
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return { layouts: null, at: 0 };
    const meta = readJson(META_STORE);
    const at = typeof meta.savedLayoutsAt === 'number' && Number.isFinite(meta.savedLayoutsAt) ? meta.savedLayoutsAt : 0;
    return { layouts: parsed, at };
  } catch {
    return { layouts: null, at: 0 };
  }
}

function writeSavedLayouts(layouts: readonly unknown[], at: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(layouts));
    const meta = readJson(META_STORE);
    meta.savedLayoutsAt = at;
    writeJson(META_STORE, meta);
  } catch {
    /* Storage unavailable. */
  }
}

function buildLocalSnapshot(): DeskCloudState {
  const lv = useSignalLevels.getState();
  const gd = useProDomGlobal.getState();
  const saved = readSavedLayouts();
  const fp = useFocusPlan.getState();
  const st = useStrategies.getState();
  const al = useScreenerAlerts.getState();
  const hasGlobal = Object.keys(gd.raw).length > 0;
  let maxLvAt = 0;
  for (const list of Object.values(lv.byCoin)) for (const item of list) maxLvAt = Math.max(maxLvAt, item.updatedAt);
  for (const ts of Object.values(lv.deleted)) maxLvAt = Math.max(maxLvAt, ts);

  const hasFocus = fp.updatedAt > 0 || fp.items.length > 0;
  const focusPlanAt = hasFocus ? Math.max(1, fp.updatedAt) : 0;

  const hasStrategies = st.updatedAt > 0;
  const strategiesAt = hasStrategies ? st.updatedAt : 0;

  const hasTags = st.tagsUpdatedAt > 0 || Object.keys(st.tradeTags).length > 0;
  const strategyTagsAt = hasTags ? Math.max(1, st.tagsUpdatedAt) : 0;

  const hasAlerts = al.updatedAt > 0 || al.rules.length > 0;
  const screenerAlertsAt = hasAlerts ? Math.max(1, al.updatedAt) : 0;

  return {
    v: 1,
    levels: lv.byCoin,
    deletedLevels: lv.deleted,
    globalDom: hasGlobal ? gd.raw : null,
    globalDomAt: hasGlobal ? Math.max(1, gd.updatedAt) : 0,
    savedLayouts: saved.layouts,
    savedLayoutsAt: saved.at,
    focusPlan: hasFocus ? fp.items : null,
    focusPlanAt,
    strategies: hasStrategies ? st.strategies : null,
    strategiesAt,
    strategyTags: hasTags ? st.tradeTags : null,
    strategyTagsAt,
    screenerAlerts: hasAlerts ? al.rules : null,
    screenerAlertsAt,
    updatedAt: Math.max(maxLvAt, gd.updatedAt, saved.at, focusPlanAt, strategiesAt, strategyTagsAt, screenerAlertsAt),
  };
}

function applyMergedSnapshot(merged: DeskCloudState): void {
  const localLevels = useSignalLevels.getState();
  if (
    JSON.stringify(localLevels.byCoin) !== JSON.stringify(merged.levels) ||
    JSON.stringify(localLevels.deleted) !== JSON.stringify(merged.deletedLevels)
  ) {
    localLevels.applyRemote(merged.levels, merged.deletedLevels);
  }
  const localGlobal = useProDomGlobal.getState();
  if (merged.globalDom && merged.globalDomAt > localGlobal.updatedAt) {
    localGlobal.applyRemote(merged.globalDom, merged.globalDomAt);
  }
  const localSaved = readSavedLayouts();
  if (merged.savedLayouts && merged.savedLayoutsAt > localSaved.at) {
    writeSavedLayouts(merged.savedLayouts, merged.savedLayoutsAt);
    /* The «Layouts» menu shows them at once, not after a reload — and they are not sent back where they came from. */
    takingSaved = true;
    try {
      reloadSaved();
    } finally {
      takingSaved = false;
    }
  }
  const localFp = useFocusPlan.getState();
  if (
    merged.focusPlan !== null &&
    (merged.focusPlanAt > localFp.updatedAt ||
      (merged.focusPlanAt === localFp.updatedAt && JSON.stringify(localFp.items) !== JSON.stringify(merged.focusPlan)))
  ) {
    localFp.applyRemote(merged.focusPlan, merged.focusPlanAt);
  }
  const localSt = useStrategies.getState();
  if (
    merged.strategies !== null &&
    (merged.strategiesAt > localSt.updatedAt ||
      (merged.strategiesAt === localSt.updatedAt && JSON.stringify(localSt.strategies) !== JSON.stringify(merged.strategies)))
  ) {
    localSt.applyRemoteStrategies(merged.strategies, merged.strategiesAt);
  }
  if (
    merged.strategyTags !== null &&
    (merged.strategyTagsAt > localSt.tagsUpdatedAt ||
      JSON.stringify(localSt.tradeTags) !== JSON.stringify(merged.strategyTags))
  ) {
    localSt.applyRemoteTags(merged.strategyTags, Math.max(merged.strategyTagsAt, localSt.tagsUpdatedAt));
  }
  const localAl = useScreenerAlerts.getState();
  if (
    merged.screenerAlerts !== null &&
    (merged.screenerAlertsAt > localAl.updatedAt ||
      (merged.screenerAlertsAt === localAl.updatedAt && JSON.stringify(localAl.rules) !== JSON.stringify(merged.screenerAlerts)))
  ) {
    localAl.applyRemoteRules(merged.screenerAlerts, merged.screenerAlertsAt);
  }
}

/**
 * Mirrors all `push: true` untriggered signal levels into RXN's existing Web Push watch (`useAlerts` -> `/api/push`),
 * so server-side push alerts fire on phone/desktop even while the browser tab is closed.
 */
export function bridgePushSignalLevels(priceOf: (coin: string) => number | null): void {
  const alerts = useAlerts.getState();
  if (!alerts.on) return;
  const byCoin = useSignalLevels.getState().byCoin;
  const wanted: SignalLevel[] = [];
  for (const list of Object.values(byCoin)) {
    for (const lv of list) {
      if (lv.push && !lv.triggeredAt) wanted.push(lv);
    }
  }
  for (const lv of wanted) {
    const mid = priceOf(lv.coin);
    if (mid === null || !(mid > 0)) continue;
    const exists = alerts.prices.some((p) => p.coin === lv.coin && Math.abs(p.level - lv.price) <= lv.price * 1e-6);
    if (!exists) void alerts.addPrice(lv.coin, lv.price, mid);
  }
}

let inFlight = false;
/** A change of this device's asked to be sent while a request was on its way: sent once that one is back. */
let pushWanted = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let unsubLevels: (() => void) | null = null;
let unsubGlobal: (() => void) | null = null;
let unsubFocus: (() => void) | null = null;
let unsubStrategies: (() => void) | null = null;
let unsubAlerts: (() => void) | null = null;
let unsubSaved: (() => void) | null = null;
/** Saved layouts being written from the synced copy on the server now: what arrives from there is not sent back. */
let takingSaved = false;
let unsubWake: (() => void) | null = null;
let lastLevelRev = -1;
let lastGlobalRev = -1;
let lastFocusRev = -1;
let lastStratRev = -1;
let lastTagsRev = -1;
let lastAlertsRev = -1;

function stopLoop(): void {
  pushWanted = false;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  unsubLevels?.();
  unsubLevels = null;
  unsubGlobal?.();
  unsubGlobal = null;
  unsubFocus?.();
  unsubFocus = null;
  unsubStrategies?.();
  unsubStrategies = null;
  unsubAlerts?.();
  unsubAlerts = null;
  unsubSaved?.();
  unsubSaved = null;
  unsubWake?.();
  unsubWake = null;
}

function schedulePush(): void {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void useDeskCloud.getState().syncNow(true);
  }, PUSH_DEBOUNCE_MS);
  (pushTimer as unknown as { unref?: () => void }).unref?.();
}

function startLoop(): void {
  stopLoop();
  lastLevelRev = useSignalLevels.getState().revision;
  lastGlobalRev = useProDomGlobal.getState().revision;
  lastFocusRev = useFocusPlan.getState().revision;
  const stInit = useStrategies.getState();
  lastStratRev = stInit.revision;
  lastTagsRev = stInit.tagsRevision;
  lastAlertsRev = useScreenerAlerts.getState().revision;

  unsubLevels = useSignalLevels.subscribe((st) => {
    if (st.revision !== lastLevelRev) {
      lastLevelRev = st.revision;
      schedulePush();
    }
  });
  unsubGlobal = useProDomGlobal.subscribe((st) => {
    if (st.revision !== lastGlobalRev) {
      lastGlobalRev = st.revision;
      schedulePush();
    }
  });
  unsubFocus = useFocusPlan.subscribe((st) => {
    if (st.revision !== lastFocusRev) {
      lastFocusRev = st.revision;
      schedulePush();
    }
  });
  unsubStrategies = useStrategies.subscribe((st) => {
    let dirty = false;
    if (st.revision !== lastStratRev) {
      lastStratRev = st.revision;
      dirty = true;
    }
    if (st.tagsRevision !== lastTagsRev) {
      lastTagsRev = st.tagsRevision;
      dirty = true;
    }
    if (dirty) schedulePush();
  });
  unsubAlerts = useScreenerAlerts.subscribe((st) => {
    if (st.revision !== lastAlertsRev) {
      lastAlertsRev = st.revision;
      schedulePush();
    }
  });
  /* A layout saved or deleted on the desk goes to the other devices as the others do — not only on the next poll. */
  let lastSaved = useDesk.getState().saved;
  unsubSaved = useDesk.subscribe((st) => {
    if (st.saved === lastSaved) return;
    lastSaved = st.saved;
    if (!takingSaved) schedulePush();
  });
  pollTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    void useDeskCloud.getState().syncNow(false);
  }, POLL_MS);
  (pollTimer as unknown as { unref?: () => void }).unref?.();
  if (typeof window !== 'undefined') {
    const onWake = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void useDeskCloud.getState().syncNow(false);
    };
    window.addEventListener('focus', onWake);
    window.addEventListener('rxn:app-resume', onWake);
    unsubWake = () => {
      window.removeEventListener('focus', onWake);
      window.removeEventListener('rxn:app-resume', onWake);
    };
  }
}

export const useDeskCloud = create<CloudClientState>((set, get) => ({
  account: null,
  status: 'idle',
  lastSyncedAt: null,
  initForAccount: (address) => {
    const norm = address ? address.toLowerCase() : null;
    if (norm === get().account) return;
    stopLoop();
    if (!norm) {
      set({ account: null, status: 'idle', lastSyncedAt: null });
      return;
    }
    const existing = deskCloudKeyOf(norm);
    if (existing) {
      useSignalLevels.getState().load();
      useProDomGlobal.getState().load();
      useFocusPlan.getState().load();
      useStrategies.getState().load();
      useScreenerAlerts.getState().load();
      set({ account: norm, status: 'syncing' });
      startLoop();
      void get().syncNow(true);
    } else {
      set({ account: norm, status: 'idle', lastSyncedAt: null });
    }
  },
  connect: async (address, signer) => {
    const norm = address.toLowerCase();
    set({ account: norm, status: 'asking' });
    try {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const key = b64url(bytes);
      const keyHash = await sha256Hex(key);
      const signedAt = new Date().toISOString();
      const message = deskKeyMessageOf({ host: window.location.host, address: norm, keyId: keyHash.slice(0, 16), signedAt });
      let signature: string;
      try {
        const res = await signer.request({ method: 'personal_sign', params: [hexOf(message), address] });
        if (typeof res !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(res)) {
          set({ status: 'error' });
          return 'error';
        }
        signature = res;
      } catch (err) {
        const code = (err as { code?: unknown } | null)?.code;
        const declined = code === 4001 || code === 'ACTION_REJECTED';
        set({ status: declined ? 'declined' : 'error' });
        return declined ? 'declined' : 'error';
      }
      const res = await fetch('/api/desk/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: norm, key, signedAt, signature }),
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (res.status === 503 || res.status === 404) {
        set({ status: 'offline' });
        return 'offline';
      }
      if (!res.ok) {
        set({ status: 'error' });
        return 'error';
      }
      saveDeskCloudKey(norm, key);
      useSignalLevels.getState().load();
      useProDomGlobal.getState().load();
      useFocusPlan.getState().load();
      useStrategies.getState().load();
      useScreenerAlerts.getState().load();
      set({ account: norm, status: 'syncing' });
      startLoop();
      await get().syncNow(true);
      return get().status;
    } catch {
      set({ status: 'error' });
      return 'error';
    }
  },
  disconnect: () => {
    const acc = get().account;
    if (acc) saveDeskCloudKey(acc, null);
    stopLoop();
    set({ status: 'idle', lastSyncedAt: null });
  },
  syncNow: async (pushLocal = false) => {
    const acc = get().account;
    if (!acc) return;
    if (inFlight) {
      // An edit made while a request is on its way is not dropped: it goes with the next one, once this one is back.
      if (pushLocal) pushWanted = true;
      return;
    }
    const key = deskCloudKeyOf(acc);
    if (!key) return;
    inFlight = true;
    try {
      const local = buildLocalSnapshot();
      const res = await fetch('/api/desk/sync', {
        method: pushLocal ? 'PUT' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Desk-Key': key },
        ...(pushLocal ? { body: JSON.stringify({ state: local }) } : {}),
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (res.status === 401) {
        saveDeskCloudKey(acc, null);
        stopLoop();
        set({ status: 'idle' });
        return;
      }
      if (res.status === 503 || res.status === 404) {
        set({ status: 'offline' });
        return;
      }
      if (!res.ok) {
        set({ status: 'error' });
        return;
      }
      const body = (await res.json().catch(() => null)) as { state?: unknown } | null;
      const remote = parseDeskCloud(body?.state) ?? EMPTY_DESK_CLOUD;
      // Merged with what this device holds now, not with what it held when the request left: a level added or removed
      // while the answer was on its way stays as the person left it.
      const merged = mergeDeskCloud(buildLocalSnapshot(), remote);
      applyMergedSnapshot(merged);
      set({ status: 'synced', lastSyncedAt: Date.now() });
    } catch {
      /* Keep current synced status on transient hiccup so UI does not flicker. */
    } finally {
      inFlight = false;
      if (pushWanted) {
        pushWanted = false;
        schedulePush();
      }
    }
  },
}));
