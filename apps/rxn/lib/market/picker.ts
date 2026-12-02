import { MARKET_CLASSES, type MarketClass, type Notes } from './classes.ts';
import { searchRows, type MarketRow } from './markets.ts';

/**
 * The market picker as a screener of its own: the window the market's name opens in the terminal — tabs of
 * the favourites, all, the classes as the venue files them and RXN's memes; quick filters (gainers, losers, new); any
 * column ordered by a press; the columns the person keeps. The favourites are the same star as on /markets and in the
 * screener (`favourites.ts`). The choice of tab, order and columns is kept on this device.
 *
 * As the leading venues and screeners do it: the market cap stands right after the price and the day's move; a
 * head pressed orders by it largest first (names A to Z), again the other way, a third time not at all — a market without
 * that figure stays at the bottom either way; the window is drawn wider or narrower by its edge or corner, kept on this
 * device, and on a narrow window the columns furthest right step out first.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/**
 * Meme coins among Hyperliquid's own perps, as traders and the aggregators' «Meme» categories know them — RXN's list,
 * checked against the venue's list on 5.11.2026 (a `k` prefix is the venue's thousand-coin unit). A coin not in it stands
 * under Crypto only, never guessed into Memes; a new meme comes in by a line here.
 */
export const MEMES: ReadonlySet<string> = new Set([
  'DOGE', 'kPEPE', 'kSHIB', 'kBONK', 'kFLOKI', 'MEME', 'WIF', 'PEOPLE', 'BOME', 'POPCAT', 'TURBO', 'BRETT', 'kNEIRO', 'GOAT',
  'MOODENG', 'PNUT', 'PENGU', 'FARTCOIN', 'SPX', 'TRUMP', 'MELANIA', 'PURR', 'USELESS',
]);

export const isMeme = (coin: string): boolean => MEMES.has(coin);

export type PickerTab = 'favourites' | 'all' | 'memes' | 'other' | MarketClass;
export const QUICK = ['gainers', 'losers', 'new'] as const;
export type Quick = (typeof QUICK)[number];

export const PICKER_SORT_KEYS = ['symbol', 'price', 'change', 'volume', 'openInterest', 'funding', 'cap'] as const;
export type PickerSortKey = (typeof PICKER_SORT_KEYS)[number];
export type PickerSort = Readonly<{ key: PickerSortKey; dir: 'asc' | 'desc' }>;

/** The columns a person may keep beside the price and the day's move, in the order they stand: the market cap first. */
export const PICKER_COLUMNS = ['cap', 'volume', 'openInterest', 'funding'] as const;
export type PickerColumn = (typeof PICKER_COLUMNS)[number];

export type PickerRow = MarketRow & Readonly<{ fresh?: boolean; listed?: Readonly<{ t: number }> | null }>;

export type PickerQuery = Readonly<{
  tab: PickerTab;
  quick: Quick | null;
  query: string;
  sort: PickerSort | null;
  favourites: ReadonlySet<string>;
  notes: Notes;
  /** A market's cap, where it is known (`cap.ts`). */
  capOf: (row: MarketRow) => number | null;
}>;

/** The tabs a list holds: the favourites and All always, Memes where one is listed, each class with a market, «Other». */
export function pickerTabs(rows: readonly MarketRow[]): PickerTab[] {
  const classes = new Set(rows.map((r) => r.cls));
  return ['favourites', 'all', ...MARKET_CLASSES.filter((c) => c === 'crypto' && classes.has(c)), ...(rows.some((r) => isMeme(r.coin)) ? (['memes'] as const) : []), ...MARKET_CLASSES.filter((c) => c !== 'crypto' && classes.has(c)), ...(classes.has(null) ? (['other'] as const) : [])];
}

export function inTab(row: MarketRow, tab: PickerTab, favourites: ReadonlySet<string>): boolean {
  if (tab === 'all') return true;
  if (tab === 'favourites') return favourites.has(row.coin);
  if (tab === 'memes') return isMeme(row.coin);
  if (tab === 'other') return row.cls === null;
  return row.cls === tab;
}

/** The least a market trades in a day to stand among the gainers and losers — the screener's Movers floor. */
export const QUICK_LIQUID_USD = 1_000_000;

export function inQuick(row: PickerRow, quick: Quick | null): boolean {
  if (quick === 'gainers') return row.change !== null && row.change > 0 && row.volume >= QUICK_LIQUID_USD;
  if (quick === 'losers') return row.change !== null && row.change < 0 && row.volume >= QUICK_LIQUID_USD;
  if (quick === 'new') return row.fresh === true;
  return true;
}

/** A column's natural order: names A to Z, figures largest first. */
export const naturalPickerSort = (key: PickerSortKey): PickerSort => ({ key, dir: key === 'symbol' ? 'asc' : 'desc' });

/**
 * A head pressed: another column starts on its natural order; the same column turns round once, and the third press
 * lets the list go back to its own order (the day's volume) — as the leading venues' tables cycle.
 */
export function nextPickerSort(sort: PickerSort | null, key: PickerSortKey): PickerSort | null {
  const natural = naturalPickerSort(key);
  if (sort?.key !== key) return natural;
  return sort.dir === natural.dir ? { key, dir: natural.dir === 'asc' ? 'desc' : 'asc' } : null;
}

/** The order a quick filter keeps until a head is pressed: gainers the biggest rise first, losers the biggest fall. */
export function orderOfPicker(sort: PickerSort | null, quick: Quick | null): PickerSort | null {
  if (sort) return sort;
  if (quick === 'gainers') return { key: 'change', dir: 'desc' };
  if (quick === 'losers') return { key: 'change', dir: 'asc' };
  return null;
}

function figureOf(row: PickerRow, key: Exclude<PickerSortKey, 'symbol'>, capOf: PickerQuery['capOf']): number | null {
  if (key === 'cap') return capOf(row);
  return row[key];
}

/** The rows by a column: a market without that figure goes last either way; the day's volume settles a tie. */
export function sortPicker<R extends PickerRow>(rows: readonly R[], sort: PickerSort, capOf: PickerQuery['capOf']): R[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === 'symbol') return sign * a.name.localeCompare(b.name) || a.symbol.localeCompare(b.symbol) || a.dex.localeCompare(b.dex);
    const x = figureOf(a, sort.key, capOf);
    const y = figureOf(b, sort.key, capOf);
    if (x === null || y === null) return x === y ? b.volume - a.volume : x === null ? 1 : -1;
    return sign * (x - y) || b.volume - a.volume;
  });
}

/**
 * What the picker shows: the tab, the quick filter, the search, in order — a search with no head pressed keeps the
 * search's own order (how well each matches), New the newest listing first, everything else the day's volume.
 */
export function pickerRows<R extends PickerRow>(rows: readonly R[], q: PickerQuery): R[] {
  const kept = rows.filter((r) => inTab(r, q.tab, q.favourites) && inQuick(r, q.quick));
  const order = orderOfPicker(q.sort, q.quick);
  if (q.query.trim()) {
    const found = searchRows(kept, q.query, q.notes);
    return order ? sortPicker(found, order, q.capOf) : found;
  }
  if (order) return sortPicker(kept, order, q.capOf);
  if (q.quick === 'new') return [...kept].sort((a, b) => (b.listed?.t ?? 0) - (a.listed?.t ?? 0) || b.volume - a.volume);
  return [...kept].sort((a, b) => b.volume - a.volume);
}

/**
 * Whether a key press opens the market search: Ctrl+K or ⌘K by the key's place as well as its letter — a Cyrillic or
 * Greek layout writes no «k» there — and «/» outside a field. Never over a dialog already open: RXN's own
 * (`aria-modal`) or a native one (the order's Confirm, Keys, Deposit, Withdraw). Pure.
 */
export function opensSearch(press: Readonly<{ key: string; code: string; ctrl: boolean; meta: boolean; alt: boolean; shift: boolean; repeat: boolean; typing: boolean; overDialog: boolean }>): boolean {
  if (press.alt || press.repeat || press.overDialog) return false;
  const byChord = (press.ctrl || press.meta) && !press.shift && (press.key.toLowerCase() === 'k' || press.code === 'KeyK');
  const bySlash = press.key === '/' && !press.ctrl && !press.meta && !press.typing;
  return byChord || bySlash;
}

/* ———— the window's width: the columns that fit ———— */

/** How wide each kept column is drawn, in pixels; the market's name takes the rest, never under `NAME_MIN`. */
export const COLUMN_PX: Readonly<Record<PickerColumn, number>> = { cap: 84, volume: 70, openInterest: 70, funding: 78 };
/** The star, the price and the day's move, the gap between columns and the row's sides, as `search.module.css` draws them. */
export const FIXED_PX = { star: 24, price: 92, change: 64, gap: 8, padding: 22 } as const;
export const NAME_MIN = 150;

/** The kept columns a window this wide shows: in their order, until one does not fit — the furthest right step out first. */
export function fitColumns(columns: readonly PickerColumn[], width: number): PickerColumn[] {
  let used = FIXED_PX.padding + FIXED_PX.star + NAME_MIN + FIXED_PX.price + FIXED_PX.change + 3 * FIXED_PX.gap;
  const out: PickerColumn[] = [];
  for (const c of columns) {
    used += FIXED_PX.gap + COLUMN_PX[c];
    if (used > width) break;
    out.push(c);
  }
  return out;
}

/** The window's size: as it opens, and how far a hand may draw it. */
export const PICKER_SIZE = { width: 720, height: 640, minWidth: 420, maxWidth: 1280, minHeight: 320 } as const;
export type PickerSize = Readonly<{ width: number; height: number }>;

/** A size within the bounds and within the room the screen leaves (`room`): never below the least, never past the room. */
export function clampSize(size: PickerSize, room: Readonly<{ width: number; height: number }>): PickerSize {
  const maxW = Math.max(PICKER_SIZE.minWidth, Math.min(PICKER_SIZE.maxWidth, room.width));
  const maxH = Math.max(PICKER_SIZE.minHeight, room.height);
  return { width: Math.round(Math.min(maxW, Math.max(PICKER_SIZE.minWidth, size.width))), height: Math.round(Math.min(maxH, Math.max(PICKER_SIZE.minHeight, size.height))) };
}

/* ———— what the device keeps ———— */

/** v2 keeps the columns put away, so a new column shows by itself, and the window's size; v1 kept the ones shown. */
export const PICKER_KEY = 'rxn.picker.v2';
export const PICKER_KEY_V1 = 'rxn.picker.v1';

export type PickerKept = Readonly<{ tab: PickerTab; sort: PickerSort | null; hidden: readonly PickerColumn[]; size: PickerSize | null }>;

export const PICKER_DEFAULTS: PickerKept = { tab: 'all', sort: null, hidden: [], size: null };

const isTab = (v: unknown): v is PickerTab => v === 'favourites' || v === 'all' || v === 'memes' || v === 'other' || (MARKET_CLASSES as readonly unknown[]).includes(v);

/** The columns shown, in their order: every column but the ones put away. */
export const shownColumns = (kept: PickerKept): PickerColumn[] => PICKER_COLUMNS.filter((c) => !kept.hidden.includes(c));

function objectOf(text: string | null): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function sortOf(value: unknown): PickerSort | null {
  const s = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  return s && (PICKER_SORT_KEYS as readonly unknown[]).includes(s.key) && (s.dir === 'asc' || s.dir === 'desc') ? ({ key: s.key as PickerSortKey, dir: s.dir } as PickerSort) : null;
}

function sizeOf(value: unknown): PickerSize | null {
  const s = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  const w = s?.width;
  const h = s?.height;
  if (typeof w !== 'number' || typeof h !== 'number' || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return clampSize({ width: w, height: h }, { width: PICKER_SIZE.maxWidth, height: 4000 });
}

/**
 * What the device kept, checked field by field; anything else stands at its default. Without a v2 record, the v1 one
 * (`text1`) gives its tab, order and columns: a column it did not show is put away — but the market cap, which v1 kept
 * off while it was known for two markets only, now shows.
 */
export function readPicker(text: string | null, text1: string | null = null): PickerKept {
  const raw = objectOf(text);
  if (raw) {
    const hidden = Array.isArray(raw.hidden) ? PICKER_COLUMNS.filter((c) => (raw.hidden as unknown[]).includes(c)) : [];
    return { tab: isTab(raw.tab) ? raw.tab : PICKER_DEFAULTS.tab, sort: sortOf(raw.sort), hidden, size: sizeOf(raw.size) };
  }
  const v1 = objectOf(text1);
  if (!v1) return PICKER_DEFAULTS;
  const shown = Array.isArray(v1.columns) ? (v1.columns as unknown[]) : null;
  return { tab: isTab(v1.tab) ? v1.tab : PICKER_DEFAULTS.tab, sort: sortOf(v1.sort), hidden: shown ? PICKER_COLUMNS.filter((c) => c !== 'cap' && !shown.includes(c)) : [], size: null };
}
