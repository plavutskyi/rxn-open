'use client';

import { create } from 'zustand';
import { ownWith } from './settings.ts';

/**
 * The desk's global settings for its order books (Cloud Sync): what «All books» in a book's gear sets —
 * every book follows them except what it changed for itself. Kept on this device across tabs/windows (`storage` event)
 * and synced across Desktop ↔ Web ↔ Phone via RXN Cloud Desk Sync.
 */
export const GLOBAL_STORE = 'rxn.desk.prodom-global.v1';
const GLOBAL_META_STORE = 'rxn.desk.prodom-global-at.v1';

type State = {
  raw: Readonly<Record<string, unknown>>;
  updatedAt: number;
  revision: number;
  loaded: boolean;
  load: () => void;
  set: (patch: Readonly<Record<string, unknown>>) => void;
  applyRemote: (raw: Readonly<Record<string, unknown>>, updatedAt: number) => void;
};

function read(): Readonly<Record<string, unknown>> {
  try {
    const raw = JSON.parse(localStorage.getItem(GLOBAL_STORE) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? ownWith(raw, {}) : {};
  } catch {
    return {};
  }
}

function readAt(): number {
  try {
    const n = Number(localStorage.getItem(GLOBAL_META_STORE) ?? '0');
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export const useProDomGlobal = create<State>((set, get) => ({
  raw: {},
  updatedAt: 0,
  revision: 0,
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ raw: read(), updatedAt: readAt(), loaded: true });
    try {
      window.addEventListener('storage', (event) => {
        if (event.key === GLOBAL_STORE) set({ raw: read(), updatedAt: readAt() });
      });
    } catch {
      /* One tab only. */
    }
  },
  set: (patch) => {
    const raw = ownWith(get().raw, patch);
    const updatedAt = Date.now();
    set({ raw, updatedAt, revision: get().revision + 1 });
    try {
      localStorage.setItem(GLOBAL_STORE, JSON.stringify(raw));
      localStorage.setItem(GLOBAL_META_STORE, String(updatedAt));
    } catch {
      /* Kept for this page only. */
    }
  },
  applyRemote: (incoming, updatedAt) => {
    const raw = ownWith(incoming, {});
    const stamp = Math.max(0, Math.floor(updatedAt));
    set({ raw, updatedAt: stamp, loaded: true });
    try {
      localStorage.setItem(GLOBAL_STORE, JSON.stringify(raw));
      localStorage.setItem(GLOBAL_META_STORE, String(stamp));
    } catch {
      /* Storage unavailable. */
    }
  },
}));
