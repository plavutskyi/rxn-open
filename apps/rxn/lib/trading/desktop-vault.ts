/**
 * The RXN key's sealed record in the system's key store — Windows Credential Manager, macOS Keychain — when RXN runs in
 * its desktop app (`apps/rxn-desktop`) built with the OS vault on (its build flag `os-vault`, on by default).
 * Anywhere else — every browser, the desktop app without the flag or without a store on its system — there is no such vault
 * and the page keeps its key in IndexedDB exactly as before (`engine/key-vault.ts`).
 *
 * Nothing about the key changes but the shelf of its record. The engine still seals the key with AES-GCM under the
 * page's own non-extractable WebCrypto key, bound to its wallet, address and end date; that sealing key stays in
 * IndexedDB. Only the sealed record `agent:<wallet>` goes to the system's store, as text: to open the key one needs
 * both, so a copy of the app's web storage alone no longer holds it. A record kept in IndexedDB before the flag was on
 * moves over at its first reading, with no new signature, and leaves IndexedDB once the system's store holds it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { VaultStore } from '../../engine/key-vault.ts';

/** What the desktop app hands the page (`__RXN_DESKTOP__.vault`, `apps/rxn-desktop/bridge/bridge.js`): text by id. */
export type DesktopVault = Readonly<{
  get(id: string): Promise<string | null>;
  put(id: string, value: string): Promise<void>;
  putIfAbsent(id: string, value: string): Promise<string>;
  delete(id: string): Promise<void>;
}>;

/** The ids of sealed key records; everything else the vault holds (the sealing key) stays in the browser. */
const RECORD_ID = /^agent:0x[0-9a-f]{40}$/;

type Sealed = Readonly<{ v: number; owner: string; address: string; validUntil: number; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }>;

function base64(bytes: Uint8Array): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}

function bytes(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sealed(value: unknown): value is Sealed {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.v === 'number' &&
    typeof r.owner === 'string' &&
    typeof r.address === 'string' &&
    typeof r.validUntil === 'number' &&
    r.iv instanceof Uint8Array &&
    r.data instanceof ArrayBuffer
  );
}

/** A sealed record as the system's store keeps it: JSON with the sealed bytes in base64; null for anything else. */
export function recordText(value: unknown): string | null {
  if (!sealed(value)) return null;
  return JSON.stringify({ v: value.v, owner: value.owner, address: value.address, validUntil: value.validUntil, iv: base64(value.iv), data: base64(new Uint8Array(value.data)) });
}

/** The record back from its text, in the shape the engine opens; undefined for none or anything that is not one. */
export function recordOf(text: string | null | undefined): Sealed | undefined {
  if (typeof text !== 'string') return undefined;
  try {
    const r = JSON.parse(text) as Record<string, unknown>;
    if (typeof r.v !== 'number' || typeof r.owner !== 'string' || typeof r.address !== 'string' || typeof r.validUntil !== 'number') return undefined;
    if (typeof r.iv !== 'string' || typeof r.data !== 'string') return undefined;
    return { v: r.v, owner: r.owner, address: r.address, validUntil: r.validUntil, iv: bytes(r.iv), data: bytes(r.data).buffer };
  } catch {
    return undefined;
  }
}

/**
 * The page's vault with its sealed records in the system's store: `agent:*` there, the sealing key in the browser's.
 * A record the system's store cannot read throws, as an unread IndexedDB does — the page never makes a new key on it.
 */
export function osVault(desktop: DesktopVault, browser: VaultStore | null): VaultStore {
  const inBrowser = (): VaultStore => {
    if (!browser) throw new Error('This app has no storage for the sealing key.');
    return browser;
  };
  const forgetInBrowser = async (id: string) => {
    try {
      await browser?.delete(id);
    } catch {
      // Left in IndexedDB: the system's record is read first, and the next writing tries again.
    }
  };
  return {
    async get(id) {
      if (!RECORD_ID.test(id)) return inBrowser().get(id);
      const kept = recordOf(await desktop.get(id));
      if (kept) return kept;
      // A record kept in this app's IndexedDB before the system's store was on: it moves over, once.
      const before = browser ? await browser.get(id) : undefined;
      const text = recordText(before);
      if (text === null) return before;
      try {
        const now = await desktop.putIfAbsent(id, text);
        if (now === text) await forgetInBrowser(id);
        return recordOf(now) ?? before;
      } catch {
        // Not moved this time: the record is used where it is, and moves at the next reading.
        return before;
      }
    },
    async put(id, value) {
      if (!RECORD_ID.test(id)) return inBrowser().put(id, value);
      const text = recordText(value);
      if (text === null) throw new Error('Not a sealed key record.');
      await desktop.put(id, text);
      await forgetInBrowser(id);
    },
    async putIfAbsent(id, value) {
      if (!RECORD_ID.test(id)) return inBrowser().putIfAbsent(id, value);
      const text = recordText(value);
      if (text === null) throw new Error('Not a sealed key record.');
      return recordOf(await desktop.putIfAbsent(id, text));
    },
    async delete(id) {
      if (!RECORD_ID.test(id)) return inBrowser().delete(id);
      await desktop.delete(id);
      await forgetInBrowser(id);
    },
  };
}

/** The desktop app's vault for this window, or null: a browser, the app without the flag, a block's window. */
export function desktopVaultOf(win: unknown): DesktopVault | null {
  try {
    const desktop = (win as { __RXN_DESKTOP__?: { v?: unknown; role?: unknown; vault?: Record<string, unknown> } } | null)?.__RXN_DESKTOP__;
    if (!desktop || desktop.v !== 1 || desktop.role !== 'desk' || !desktop.vault) return null;
    const vault = desktop.vault;
    return ['get', 'put', 'putIfAbsent', 'delete'].every((name) => typeof vault[name] === 'function') ? (vault as unknown as DesktopVault) : null;
  } catch {
    return null;
  }
}
