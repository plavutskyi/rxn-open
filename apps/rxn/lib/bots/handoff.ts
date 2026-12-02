/**
 * What the bots' pages hand the terminal: every way between pages here is a page load, so a start that
 * continues in the terminal — a grid with real money confirmed on its own panel, DCA in Demo, a bot's settings — leaves
 * one note in this tab (`sessionStorage`, `rxn.ticket.*`: what the ticket opens on), and the terminal's own forms read
 * it once as they are made: the grid's form (`components/grid/form.ts`) its fields and its tab, the bots' form
 * (`components/bots/form.ts`) its algorithm. A note
 * older than a minute is no one's; read, it is gone from the tab, and the page keeps it for its other reader.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const HANDOFF_KEY = 'rxn.ticket.handoff.v1';
export const HANDOFF_MS = 60_000;

/**
 * The grid's form as the terminal's panel takes it: strings as typed — and the two things the panel would otherwise take
 * from elsewhere: its side (the ticket's Long or Short) and whether its range moves with the price (the build's switch).
 * A note that does not name both is no grid: the panel never starts one on a side or a range the person did not see. Its
 * lines' spacing — equal in dollars or in percent — is said too; a note from before it was said is equal in dollars, as
 * the panel lays lines by default, and a word that is neither is no grid.
 */
export type HandoffGrid = Readonly<{ coin: string; side: 'long' | 'short'; lower: string; upper: string; lines: number; spacing: 'arithmetic' | 'geometric'; perOrder: string; leverage: number; maxLoss: string; stops: boolean; follow: boolean }>;

export type Handoff = Readonly<{
  at: number;
  /** The algorithm the ticket's «Algo» opens on. */
  algo: 'grid' | 'dca' | 'trend' | 'earnings' | 'legs';
  /** Where: Demo's ticket, or the live one. */
  where: 'practice' | 'live';
  grid?: HandoffGrid | null;
}>;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const ALGOS = new Set(['grid', 'dca', 'trend', 'earnings', 'legs']);
const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 40;
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 100;

/** A kept note, or null when it is not one: every field checked, nothing else taken. */
export function parseHandoff(raw: unknown, now: number): Handoff | null {
  const h = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!h || typeof h.at !== 'number' || !(now - h.at >= 0 && now - h.at <= HANDOFF_MS)) return null;
  if (!ALGOS.has(h.algo as string) || (h.where !== 'practice' && h.where !== 'live')) return null;
  const g = h.grid && typeof h.grid === 'object' ? (h.grid as Record<string, unknown>) : null;
  const spacing = g?.spacing === undefined ? 'arithmetic' : g.spacing === 'arithmetic' || g.spacing === 'geometric' ? g.spacing : null;
  const grid: HandoffGrid | null =
    g && spacing && text(g.coin) && (g.side === 'long' || g.side === 'short') && text(g.lower) && text(g.upper) && whole(g.lines) && text(g.perOrder) && whole(g.leverage) && text(g.maxLoss) && typeof g.stops === 'boolean' && typeof g.follow === 'boolean'
      ? { coin: g.coin, side: g.side, lower: g.lower, upper: g.upper, lines: g.lines, spacing, perOrder: g.perOrder, leverage: g.leverage, maxLoss: g.maxLoss, stops: g.stops, follow: g.follow }
      : null;
  return { at: h.at, algo: h.algo as Handoff['algo'], where: h.where, grid };
}

/** Leaves the note for the terminal's next load in this tab. */
export function leaveHandoff(store: Store, note: Omit<Handoff, 'at'>, now: number): void {
  try {
    store.setItem(HANDOFF_KEY, JSON.stringify({ ...note, at: now }));
  } catch {
    /* No storage: the terminal opens as it would. */
  }
}

let taken: Handoff | null | undefined;

/** The note, once a page: read from the tab and removed there; the page's other reader gets the same. */
export function takeHandoff(store: Store | null, now: number): Handoff | null {
  if (taken !== undefined) return taken;
  if (!store) return null;
  try {
    const raw = store.getItem(HANDOFF_KEY);
    if (raw === null) return (taken = null);
    store.removeItem(HANDOFF_KEY);
    return (taken = parseHandoff(JSON.parse(raw), now));
  } catch {
    return (taken = null);
  }
}

/** This tab's storage in a browser, none on the server. */
export const tabStore = (): Store | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** For a test: the page forgets the note it read. */
export function forgetHandoff(): void {
  taken = undefined;
}
