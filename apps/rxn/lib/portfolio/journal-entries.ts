import { create } from 'zustand';
import { sanitizePlanEntry, type PlanEntry } from '../../engine/plan.ts';

/**
 * What a trade opened from the ticket had at its press: the entry the ticket makes at that moment
 * (`engine/plan.ts` `planEntry`: the plan of that moment or none, the trend on every frame, the price, the hour's funding,
 * the checks that stood), kept in this browser (`localStorage`) by the wallet — nowhere else — so the trader journal
 * shows the plan a trade was opened with, after a reload or the next day. The ticket is its one writer; the journal
 * matches an entry to its trade by market, side and moment (`entriesOfTrades`). The card's drafts are never kept: only
 * what a sent trade opened with.
 *
 * Kept only in a build that has the journal (`RXN_JOURNAL`): without it nothing reads them, and nothing is written.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const ENTRIES_STORE = 'rxn.journal.entries.v1';
/** The most entries kept for one wallet: past it, the oldest goes. */
export const ENTRIES_KEPT = 500;

/** Entries by wallet, oldest first. */
type Kept = Readonly<Record<string, readonly PlanEntry[]>>;

const WALLET = /^0x[0-9a-f]{40}$/;

/** What the device kept, read back: a damaged or foreign record is dropped, an entry it cannot read whole too. */
export function parseEntries(text: string | null): Kept {
  if (!text) return {};
  try {
    const raw = JSON.parse(text) as unknown;
    const wallets = raw && typeof raw === 'object' && (raw as { v?: unknown }).v === 1 ? (raw as { wallets?: unknown }).wallets : null;
    if (!wallets || typeof wallets !== 'object' || Array.isArray(wallets)) return {};
    const out: Record<string, readonly PlanEntry[]> = {};
    for (const [wallet, list] of Object.entries(wallets as Record<string, unknown>)) {
      if (!WALLET.test(wallet) || !Array.isArray(list)) continue;
      const mine = list.map(sanitizePlanEntry).filter((e): e is PlanEntry => e !== null);
      if (mine.length) out[wallet] = settle(mine);
    }
    return out;
  } catch {
    return {};
  }
}

/** One entry an id, the later standing; oldest first, at most `ENTRIES_KEPT`. */
function settle(list: readonly PlanEntry[]): readonly PlanEntry[] {
  const byId = new Map<string, PlanEntry>();
  for (const e of list) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.at - b.at).slice(-ENTRIES_KEPT);
}

/** The kept entries with one more of a wallet; an entry the engine would not read back is not kept. Pure. */
export function withEntry(kept: Kept, wallet: string, entry: PlanEntry): Kept {
  const who = wallet.toLowerCase();
  const clean = sanitizePlanEntry(entry);
  if (!WALLET.test(who) || !clean) return kept;
  return { ...kept, [who]: settle([...(kept[who] ?? []), clean]) };
}

/** The entries of one wallet, as the journal hands them to the engine (`engine/trade-journal.ts` `journalOf`). */
export const entriesOf = (kept: Kept, wallet: string | null): readonly PlanEntry[] => (wallet ? (kept[wallet.toLowerCase()] ?? []) : []);

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const read = (): Kept => {
  try {
    return parseEntries(storage()?.getItem(ENTRIES_STORE) ?? null);
  } catch {
    return {};
  }
};

const ON = process.env.NEXT_PUBLIC_RXN_JOURNAL === 'on';

type State = Readonly<{
  kept: Kept;
  keep(wallet: string, entry: PlanEntry): void;
}>;

/* Another tab's entry lands in what is kept, read again before every change: two tabs never write over each other. */
export const useJournalEntries = create<State>((set, get) => ({
  kept: typeof window === 'undefined' || !ON ? {} : read(),
  keep(wallet, entry) {
    if (!ON) return;
    try {
      const store = storage();
      if (!store) throw new Error('none');
      const next = withEntry(read(), wallet, entry);
      store.setItem(ENTRIES_STORE, JSON.stringify({ v: 1, wallets: next }));
      set({ kept: next });
    } catch {
      /* A browser that keeps nothing still has it for this visit. */
      set({ kept: withEntry(get().kept, wallet, entry) });
    }
  },
}));
