import { create } from 'zustand';

/**
 * Local per-position Journal Notes & Strategy Tags (`rxn.predictions.journal.v1`).
 * Hydrated client-side after mount so SSR and client initial state stay identical.
 */

export const JOURNAL_NOTES_KEY = 'rxn.predictions.journal.v1';

export const JOURNAL_TAGS = ['thesis', 'news', 'perp-gap', 'hedge', 'early-exit', 'mistake'] as const;
export type JournalTag = (typeof JOURNAL_TAGS)[number];

export type JournalEntry = Readonly<{
  note: string;
  tags: readonly JournalTag[];
  updatedAt: number;
}>;

type JournalStore = {
  entries: Readonly<Record<string, JournalEntry>>;
  hydrated: boolean;
  hydrate(): void;
  setNote(key: string, note: string): void;
  toggleTag(key: string, tag: JournalTag): void;
};

const TAG_SET = new Set<string>(JOURNAL_TAGS);

function saveEntries(entries: Readonly<Record<string, JournalEntry>>): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(JOURNAL_NOTES_KEY, JSON.stringify(entries));
  } catch {
    /* ignore storage limits */
  }
}

function readEntries(): Readonly<Record<string, JournalEntry>> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(JOURNAL_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, JournalEntry> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const obj = v as Record<string, unknown>;
      const note = typeof obj.note === 'string' ? obj.note.slice(0, 240) : '';
      const tags = Array.isArray(obj.tags)
        ? obj.tags.filter((t): t is JournalTag => typeof t === 'string' && TAG_SET.has(t)).slice(0, 6)
        : [];
      const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now();
      if (note || tags.length > 0) out[k.slice(0, 80)] = { note, tags, updatedAt };
    }
    return out;
  } catch {
    return {};
  }
}

export const usePredictJournalNotes = create<JournalStore>((set, get) => ({
  entries: {},
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    set({ entries: readEntries(), hydrated: true });
  },
  setNote: (key, note) => {
    const prev = get().entries[key];
    const clean = note.slice(0, 240);
    const next = {
      ...get().entries,
      [key]: { note: clean, tags: prev?.tags ?? [], updatedAt: Date.now() },
    };
    saveEntries(next);
    set({ entries: next, hydrated: true });
  },
  toggleTag: (key, tag) => {
    const prev = get().entries[key];
    const cur = prev?.tags ?? [];
    const tags = cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag];
    const next = {
      ...get().entries,
      [key]: { note: prev?.note ?? '', tags, updatedAt: Date.now() },
    };
    saveEntries(next);
    set({ entries: next, hydrated: true });
  },
}));
