/**
 * The leverage a live trade was held at. Hyperliquid's fills do not carry it; the account's state does, but only while
 * the position is open. So while the page reads an open position it notes the leverage here — in the person's browser
 * (`localStorage`), nowhere else — and a closed trade's card takes the leverage noted during that trade. A trade the
 * page never saw open has none noted, and its card says no leverage rather than guess one.
 *
 * Pure but for `load` and `save`; tested by `leverage.test.mjs`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const LEVERAGE_STORE_KEY = 'rxn.share.v1';
/** The newest this many notes are kept: a few months of an active account's positions. */
export const NOTES_KEPT = 400;

/** A stretch of time the page saw a position of one market held at one leverage, without a break. */
export type LeverageNote = Readonly<{
  owner: string;
  coin: string;
  side: 'long' | 'short';
  value: number;
  /** ms: first and last time the page saw it so. */
  first: number;
  last: number;
  /** The page saw the market flat after it: the stretch never goes on — the next position is a new one. */
  ended?: boolean;
  /** The most margin the page saw an isolated position hold in this stretch (margin added to it counts). */
  margin?: number;
}>;

export type HeldPosition = Readonly<{ coin: string; size: number; leverage: Readonly<{ value: number; type?: string }> | null; margin?: number | null; pnl?: number | null }>;

/** The money an isolated position holds, its unrealised P/L apart; a cross position shares its margin and has none of its own. */
export function isolatedMargin(p: HeldPosition): number | null {
  return p.leverage?.type === 'isolated' && typeof p.margin === 'number' ? Math.max(0, p.margin - (p.pnl ?? 0)) : null;
}

/**
 * A stretch goes on only while the page keeps watching: a sighting further than this from the last one starts a new
 * stretch, since what happened between was not seen. The page reads the account every few seconds; the browser keeps
 * the end of a stretch to the minute (`rememberLeverage`).
 */
export const NOTE_GAP_MS = 3 * 60_000;
/**
 * A note speaks for a trade only if the page saw it from about its start: seen first a minute before the close of a trade
 * held for days, it says what the leverage was for that minute, and the whole trade's percent would stand on it.
 */
export const NOTE_FROM_START_MS = NOTE_GAP_MS;

/**
 * The notes with what the page sees now: a stretch goes on while the same position is seen at the same leverage without a
 * break; it ends when the market is seen flat, and a new one starts on a change, after a break, or after the end.
 */
export function noteLeverage(notes: readonly LeverageNote[], owner: string, positions: readonly HeldPosition[], now: number): LeverageNote[] {
  const who = owner.toLowerCase();
  const out = [...notes];
  const latestOf = (coin: string) => {
    for (let i = out.length - 1; i >= 0; i -= 1) if (out[i]!.owner === who && out[i]!.coin === coin) return i;
    return -1;
  };
  const held = new Set<string>();
  for (const p of positions) {
    if (p.size === 0) continue;
    held.add(p.coin);
    const value = p.leverage?.value;
    if (!value || !(value > 0)) continue;
    const side = p.size > 0 ? 'long' : 'short';
    const at = latestOf(p.coin);
    const latest = at >= 0 ? out[at]! : null;
    const margin = isolatedMargin(p);
    if (latest && !latest.ended && latest.side === side && latest.value === value && now - latest.last <= NOTE_GAP_MS) out[at] = { ...latest, last: now, ...(margin !== null && margin > (latest.margin ?? 0) ? { margin } : {}) };
    else out.push({ owner: who, coin: p.coin, side, value, first: now, last: now, ...(margin !== null ? { margin } : {}) });
  }
  // A market the account no longer holds: its stretch is over.
  for (let i = 0; i < out.length; i += 1) {
    const n = out[i]!;
    if (n.owner === who && !n.ended && !held.has(n.coin) && latestOf(n.coin) === i) out[i] = { ...n, ended: true };
  }
  return out.slice(-NOTES_KEPT);
}

function notesOver(notes: readonly LeverageNote[], who: string, coin: string, side: 'long' | 'short', from: number, to: number): LeverageNote[] {
  return notes.filter((n) => n.owner === who && n.coin === coin && n.side === side && n.last >= from && n.first <= to);
}

/**
 * The leverage noted while a trade was held — between its first fill and its last — the lowest seen, so raising it a
 * minute before the close never multiplies the whole trade's percent; null when the page did not see it from its start.
 */
export function leverageFor(notes: readonly LeverageNote[], owner: string, coin: string, side: 'long' | 'short', from: number, to: number): number | null {
  const who = owner.toLowerCase();
  let lowest: number | null = null;
  let seen = Number.POSITIVE_INFINITY;
  for (const n of notesOver(notes, who, coin, side, from, to)) {
    if (lowest === null || n.value < lowest) lowest = n.value;
    seen = Math.min(seen, n.first);
  }
  return seen <= from + NOTE_FROM_START_MS ? lowest : null;
}

/** The most margin noted while a trade was held; null where none was (a cross position, a trade the page did not see). */
export function marginFor(notes: readonly LeverageNote[], owner: string, coin: string, side: 'long' | 'short', from: number, to: number): number | null {
  let most: number | null = null;
  for (const n of notesOver(notes, owner.toLowerCase(), coin, side, from, to)) if (typeof n.margin === 'number' && (most === null || n.margin > most)) most = n.margin;
  return most;
}

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,31}$/;
const OWNER = /^0x[0-9a-f]{40}$/;

/** What the browser kept, read back: a damaged or foreign note is dropped, never trusted. */
export function parseNotes(text: string | null): LeverageNote[] {
  if (!text) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  const r = record(raw);
  if (!r || r.v !== 1 || !Array.isArray(r.notes)) return [];
  const out: LeverageNote[] = [];
  for (const item of r.notes) {
    const n = record(item);
    if (!n || typeof n.owner !== 'string' || !OWNER.test(n.owner) || typeof n.coin !== 'string' || !COIN.test(n.coin)) continue;
    if ((n.side !== 'long' && n.side !== 'short') || !isNum(n.value) || n.value <= 0 || n.value > 100 || !isNum(n.first) || !isNum(n.last) || n.last < n.first) continue;
    out.push({ owner: n.owner, coin: n.coin, side: n.side, value: n.value, first: n.first, last: n.last, ...(n.ended === true ? { ended: true } : {}), ...(isNum(n.margin) && n.margin > 0 ? { margin: n.margin } : {}) });
  }
  return out.slice(-NOTES_KEPT);
}

export function loadNotes(): LeverageNote[] {
  try {
    return parseNotes(localStorage.getItem(LEVERAGE_STORE_KEY));
  } catch {
    return [];
  }
}

export function saveNotes(notes: readonly LeverageNote[]): void {
  try {
    localStorage.setItem(LEVERAGE_STORE_KEY, JSON.stringify({ v: 1, notes }));
  } catch {
    /* A full or closed storage: the next card says no leverage, never a wrong one. */
  }
}

/** Notes what the page sees now, writing only when something changed or a stretch's end moved by a minute. */
export function rememberLeverage(owner: string, positions: readonly HeldPosition[], now = Date.now()): void {
  try {
    if (typeof localStorage === 'undefined' || !OWNER.test(owner.toLowerCase())) return;
    const kept = loadNotes();
    const next = noteLeverage(kept, owner, positions, now);
    const changed = next.length !== kept.length || next.some((n, i) => n.value !== kept[i]?.value || n.coin !== kept[i]?.coin || n.ended !== kept[i]?.ended || n.margin !== kept[i]?.margin || n.last - (kept[i]?.last ?? 0) >= 60_000);
    if (changed) saveNotes(next);
  } catch {
    /* A browser that refuses even the question: no note, and the terminal never knows. */
  }
}
