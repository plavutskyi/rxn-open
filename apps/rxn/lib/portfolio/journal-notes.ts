import { create } from 'zustand';
import { cleanNote } from '../../engine/plan.ts';

/**
 * The person's own line on a trade of the journal: one line, kept in this browser (`localStorage`) by the
 * wallet and the trade (`engine/trade-journal.ts` `noteIdOf`: its market, side and opening moment, as the fills say them
 * on every device — not the entry of the press, which may be gone or kept on another device) — nowhere else, so it is
 * on this device only and the journal says so. A line written before under an entry's moment is still found for its
 * trade (`notesOfTrades`), and moves to the trade's key when rewritten (`withNote`, `was`). Everything else of an entry
 * is rebuilt from Hyperliquid and the news archive at each visit; this is the one thing the person adds. The line itself
 * is the engine's (`cleanNote`: one line, trimmed, at most its length); empty takes it away.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const NOTES_STORE = 'rxn.journal.notes.v1';
/** The most lines kept for one wallet: past it, the oldest written goes. */
export const NOTES_KEPT = 1_000;

export type KeptNote = Readonly<{ note: string; at: number }>;
/** Lines by the entry's id, of one wallet. */
export type WalletNotes = Readonly<Record<string, KeptNote>>;
type Kept = Readonly<Record<string, WalletNotes>>;

const WALLET = /^0x[0-9a-f]{40}$/;
const ENTRY_ID = /^[A-Za-z0-9:@/_-]{1,32}:(?:long|short):\d{1,16}$/;

/** What the device kept, read back: a damaged or foreign record is dropped, never trusted. */
export function parseNotes(text: string | null): Kept {
  if (!text) return {};
  try {
    const raw = JSON.parse(text) as unknown;
    const wallets = raw && typeof raw === 'object' && (raw as { v?: unknown }).v === 1 ? (raw as { wallets?: unknown }).wallets : null;
    if (!wallets || typeof wallets !== 'object' || Array.isArray(wallets)) return {};
    const out: Record<string, WalletNotes> = {};
    for (const [wallet, notes] of Object.entries(wallets as Record<string, unknown>)) {
      if (!WALLET.test(wallet) || !notes || typeof notes !== 'object' || Array.isArray(notes)) continue;
      const mine: Record<string, KeptNote> = {};
      for (const [id, kept] of Object.entries(notes as Record<string, unknown>)) {
        const k = (kept ?? {}) as { note?: unknown; at?: unknown };
        const note = cleanNote(k.note);
        if (ENTRY_ID.test(id) && note && typeof k.at === 'number' && Number.isFinite(k.at)) mine[id] = { note, at: k.at };
      }
      if (Object.keys(mine).length) out[wallet] = mine;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * The kept lines with one written, changed or taken away (`text` empty); `was` — the key the line was found under before
 * (an entry's of the press), taken away with it; the oldest past `NOTES_KEPT` go. Pure.
 */
export function withNote(kept: Kept, wallet: string, id: string, text: unknown, at: number, was: string | null = null): Kept {
  const who = wallet.toLowerCase();
  if (!WALLET.test(who) || !ENTRY_ID.test(id)) return kept;
  const note = cleanNote(text);
  const rest: Record<string, KeptNote> = { ...(kept[who] ?? {}) };
  delete rest[id];
  if (was !== null) delete rest[was];
  const next: Record<string, KeptNote> = note ? { ...rest, [id]: { note, at } } : rest;
  const ids = Object.keys(next);
  if (ids.length > NOTES_KEPT) for (const old of ids.sort((a, b) => next[a]!.at - next[b]!.at).slice(0, ids.length - NOTES_KEPT)) delete next[old];
  const { [who]: _was, ...others } = kept;
  return Object.keys(next).length ? { ...others, [who]: next } : others;
}

/** The lines of one wallet as the engine lays them on entries (`engine/trade-journal.ts` `journalOf`). */
export const notesOf = (kept: Kept, wallet: string | null): Readonly<Record<string, string>> => Object.fromEntries(Object.entries(wallet ? (kept[wallet.toLowerCase()] ?? {}) : {}).map(([id, k]) => [id, k.note]));

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const read = (): Kept => {
  try {
    return parseNotes(storage()?.getItem(NOTES_STORE) ?? null);
  } catch {
    return {};
  }
};

type State = Readonly<{
  kept: Kept;
  /** Whether the device keeps them: in a private window a line lasts this visit only. */
  saved: boolean;
  write(wallet: string, id: string, text: string, was?: string | null): void;
}>;

/* Another tab's line lands in what is kept, read again before every change: two tabs never write over each other. */
export const useJournalNotes = create<State>((set) => ({
  kept: typeof window === 'undefined' ? {} : read(),
  saved: true,
  write(wallet, id, text, was = null) {
    const next = withNote(read(), wallet, id, text, Date.now(), was);
    let saved = true;
    try {
      const store = storage();
      if (!store) saved = false;
      else store.setItem(NOTES_STORE, JSON.stringify({ v: 1, wallets: next }));
    } catch {
      saved = false;
    }
    set({ kept: saved ? next : withNote(useJournalNotes.getState().kept, wallet, id, text, Date.now(), was), saved });
  },
}));
