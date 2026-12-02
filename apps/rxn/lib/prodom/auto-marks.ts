/**
 * Which automatic exits the order books already set for a position: the breakeven, and the stop-loss with the
 * take-profit a fresh entry gets. One mark per kind, mode (Demo or live), market and entry price, kept in this browser —
 * a reload, a trip to another coin and back, another book or window of the same market never set them a second time —
 * and taken by the first book that claims it, so two books of one market place one set. A mark a book could not act on
 * (no hand yet, a refusal) is given back and claimed again on the next beat; a position closed clears its market's marks.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type AutoKind = 'be' | 'bracket';
export type AutoMode = 'paper' | 'live';

/** Where the marks are kept, and how long one stands: a position held longer than a week is set again, once. */
export const AUTO_MARKS_KEY = 'rxn.prodom.auto.v1';
export const AUTO_MARK_MS = 7 * 86_400_000;
const MOST = 200;

export type MarkStore = Readonly<{ read: () => string | null; write: (text: string) => void }>;

export type AutoMarks = Readonly<{
  /** Whether a mark stands. */
  done: (kind: AutoKind, mode: AutoMode, coin: string, entry: number) => boolean;
  /** Takes the mark: true for the first that asks, false while it stands. */
  claim: (kind: AutoKind, mode: AutoMode, coin: string, entry: number) => boolean;
  /** Gives a mark back: what it marked was not done after all. */
  release: (kind: AutoKind, mode: AutoMode, coin: string, entry: number) => void;
  /** A market's position closed in a mode: its marks go. */
  clear: (mode: AutoMode, coin: string) => void;
}>;

const keyOf = (kind: AutoKind, mode: AutoMode, coin: string, entry: number) => `${kind}|${mode}|${coin}|${entry}`;

export function createAutoMarks(given: MarkStore | null, now: () => number = Date.now): AutoMarks {
  /* A store that refuses a write (full, closed) is left for the page's own memory from then on. */
  let store = given;
  /* Read afresh on every question: another tab or window of the desk may have set a mark a moment ago. */
  const load = (): Map<string, number> => {
    const out = new Map<string, number>();
    let raw: unknown = null;
    try {
      raw = JSON.parse(store?.read() ?? 'null');
    } catch {
      raw = null;
    }
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const from = now() - AUTO_MARK_MS;
      for (const [k, at] of Object.entries(raw as Record<string, unknown>)) if (typeof at === 'number' && Number.isFinite(at) && at > from) out.set(k, at);
    }
    return out;
  };
  /* Without a store (a browser that keeps nothing) the marks live for this page. */
  let page = new Map<string, number>();
  const read = () => (store ? load() : page);
  const save = (marks: Map<string, number>) => {
    const kept = [...marks.entries()].sort((a, b) => b[1] - a[1]).slice(0, MOST);
    if (!store) {
      page = new Map(kept);
      return;
    }
    try {
      store.write(JSON.stringify(Object.fromEntries(kept)));
    } catch {
      store = null;
      page = new Map(kept);
    }
  };
  return {
    done: (kind, mode, coin, entry) => read().has(keyOf(kind, mode, coin, entry)),
    claim: (kind, mode, coin, entry) => {
      const marks = read();
      const key = keyOf(kind, mode, coin, entry);
      if (marks.has(key)) return false;
      marks.set(key, now());
      save(marks);
      return true;
    },
    release: (kind, mode, coin, entry) => {
      const marks = read();
      if (marks.delete(keyOf(kind, mode, coin, entry))) save(marks);
    },
    clear: (mode, coin) => {
      const marks = read();
      let changed = false;
      for (const key of [...marks.keys()]) {
        const [, m, c] = key.split('|');
        if (m === mode && c === coin) changed = marks.delete(key) || changed;
      }
      if (changed) save(marks);
    },
  };
}

let shared: AutoMarks | null = null;

/** The page's marks, in this browser's storage. */
export function autoMarks(): AutoMarks {
  shared ??= createAutoMarks(
    typeof localStorage === 'undefined'
      ? null
      : {
          read: () => {
            try {
              return localStorage.getItem(AUTO_MARKS_KEY);
            } catch {
              return null;
            }
          },
          write: (text) => localStorage.setItem(AUTO_MARKS_KEY, text),
        },
  );
  return shared;
}
