import { sanitizeBookSnapshot, type BookSnapshot, type TradeBookSnapshots } from '../../engine/dom-snapshot.ts';
import { SECONDS_PAD_MS, SECONDS_TRADE_MS, type BookBar, type BookLevel } from '../../engine/journal-book.ts';
import { KEPT_MOST, type KeptSeconds } from './journal-kept.ts';

/**
 * What the terminal heard while a position was open: the market's second bars from a little before the open
 * to a little after the close — the venue serves no bar finer than a minute and no trades from the past, so only a page
 * that was open then has them — and, in Demo, the practice stop and take-profit with the moments they stood. The seconds
 * only for a trade short enough to keep them (`SECONDS_TRADE_MS`): a longer one keeps its stops alone, or nothing.
 * Kept in this browser's IndexedDB (`journal-heard-db.ts`), never in the page storage the terminal keeps its own state
 * in; past `HEARD_MOST` windows or `HEARD_BYTES` of them the oldest go (`heardRoom`). The journal lays a window on the
 * trade it covers (`heardFor`) and keeps it with the trade.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** Where an earlier build kept the windows, in the page storage: cleared, so the terminal has all of it. */
export const HEARD_STORE = 'rxn.journal.heard.v1';
/** The most windows kept, and the most of them in characters: the oldest go first. */
export const HEARD_MOST = 40;
export const HEARD_BYTES = 1_500_000;

export type HeardPlace = 'live' | 'demo';

export type HeardWindow = Readonly<{
  coin: string;
  place: HeardPlace;
  /** The account for live; null in Demo. */
  account: string | null;
  /** When the position was seen open and seen flat again. */
  openAt: number;
  flatAt: number;
  bars: readonly BookBar[];
  levels: readonly BookLevel[];
  entryBook?: BookSnapshot | null;
  exitBook?: BookSnapshot | null;
}>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const COIN = /^[A-Za-z0-9:@/_-]{1,32}$/;

/** A kept window, read back: one that does not read is none. */
export function windowOf(raw: unknown): HeardWindow | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.coin !== 'string' || !COIN.test(o.coin) || (o.place !== 'live' && o.place !== 'demo') || !isNum(o.openAt) || !isNum(o.flatAt) || o.flatAt < o.openAt) return null;
  const account = typeof o.account === 'string' && /^0x[0-9a-f]{40}$/.test(o.account) ? o.account : null;
  const bars = (Array.isArray(o.bars) ? o.bars : [])
    .filter((b): b is [number, number, number, number, number] => Array.isArray(b) && (b.length === 5 || b.length === 6) && b.every(isNum) && b[1] > 0 && b[2] >= b[3])
    .slice(-KEPT_MOST.seconds);
  const levels = (Array.isArray(o.levels) ? o.levels : [])
    .filter((l): l is BookLevel => !!l && typeof l === 'object' && ((l as BookLevel).kind === 'stop' || (l as BookLevel).kind === 'take-profit') && isNum((l as BookLevel).px) && isNum((l as BookLevel).from) && isNum((l as BookLevel).to))
    .slice(0, KEPT_MOST.levels);
  const entryBook = sanitizeBookSnapshot(o.entryBook);
  const exitBook = sanitizeBookSnapshot(o.exitBook);
  return {
    coin: o.coin,
    place: o.place,
    account,
    openAt: o.openAt,
    flatAt: o.flatAt,
    bars,
    levels,
    ...(entryBook ? { entryBook } : {}),
    ...(exitBook ? { exitBook } : {}),
  };
}

/** A kept window as the room counts it: its id, when it went flat, its size in characters. */
export type HeardRow = Readonly<{ id: string; flatAt: number; bytes: number }>;

/** The windows past the room, the oldest first to go: at most `most` of them, at most `bytes` characters in all. */
export function heardRoom(rows: readonly HeardRow[], most: number = HEARD_MOST, bytes: number = HEARD_BYTES): readonly string[] {
  const drop: string[] = [];
  let count = 0;
  let size = 0;
  for (const r of [...rows].sort((a, b) => b.flatAt - a.flatAt)) {
    if (count < most && size + r.bytes <= bytes) {
      count += 1;
      size += r.bytes;
    } else drop.push(r.id);
  }
  return drop;
}

/**
 * The window the trading page keeps of a position it saw: the seconds only for a trade short enough to keep them, from
 * a little before its open to a little after its close; a longer one keeps its stops alone; one with neither — none.
 */
export function heardToKeep(w: HeardWindow): HeardWindow | null {
  const short = w.flatAt - w.openAt <= SECONDS_TRADE_MS + SEEN_SLACK_MS;
  const bars = short ? w.bars.filter(([t]) => t >= w.openAt - SECONDS_PAD_MS - SEEN_SLACK_MS && t <= w.flatAt + SECONDS_PAD_MS).slice(-KEPT_MOST.seconds) : [];
  if (!bars.length && !w.levels.length && !w.entryBook && !w.exitBook) return null;
  return { ...w, bars, levels: w.levels.slice(0, KEPT_MOST.levels) };
}

/** Slack between the moment the page saw a position and the moment of its fill: the page reads the account every few seconds. */
const SEEN_SLACK_MS = 20_000;

/**
 * The window heard over a trade: its market, place and account, open by the trade's open and flat by its close, within
 * the slack of the page's reads. The seconds are the trade's only when it is short enough to keep them
 * (`SECONDS_TRADE_MS`) and some were heard.
 */
export function heardFor(windows: readonly HeardWindow[], trade: Readonly<{ coin: string; openedAt: number; closedAt: number; place: HeardPlace; account: string | null }>): Readonly<{ seconds: KeptSeconds | null; levels: readonly BookLevel[]; books: TradeBookSnapshots | null }> | null {
  const w = windows.find((x) => x.coin === trade.coin && x.place === trade.place && (trade.place === 'demo' || x.account === trade.account?.toLowerCase()) && x.openAt <= trade.openedAt + SEEN_SLACK_MS && x.flatAt >= trade.closedAt - SEEN_SLACK_MS && x.openAt >= trade.openedAt - SECONDS_TRADE_MS * 4);
  if (!w) return null;
  const short = trade.closedAt - trade.openedAt < SECONDS_TRADE_MS;
  const from = trade.openedAt - SECONDS_PAD_MS;
  const to = trade.closedAt + SECONDS_PAD_MS;
  const bars = short ? w.bars.filter(([t]) => t >= from && t <= to) : [];
  const levels = w.levels.filter((l) => l.to >= trade.openedAt && l.from <= trade.closedAt);
  const books = w.entryBook || w.exitBook ? { entry: w.entryBook ?? null, exit: w.exitBook ?? null } : null;
  return { seconds: bars.length ? { bars, from: bars[0]![0], to: bars[bars.length - 1]![0] + 1_000 } : null, levels, books };
}

/** A practice order line as the recorder reads it: a stop, a take profit or a stop loss at its trigger. */
export type HeardLine = Readonly<{ id: string; role: string; trigger: string | null }>;

/**
 * The practice stop and take-profit lines of a market over time: each line by its id from the moment it was first seen
 * to the moment it was last seen; a moved line (another trigger under the same id) ends and a new one starts.
 */
export function trackLevels(levels: readonly BookLevel[], open: ReadonlyMap<string, BookLevel>, lines: readonly HeardLine[], now: number): Readonly<{ levels: readonly BookLevel[]; open: ReadonlyMap<string, BookLevel> }> {
  const done = [...levels];
  const next = new Map<string, BookLevel>();
  for (const line of lines) {
    const kind = line.role === 'take_profit' ? 'take-profit' : line.role === 'stop' || line.role === 'stop_loss' ? 'stop' : null;
    const px = Number(line.trigger);
    if (!kind || !(px > 0)) continue;
    const was = open.get(line.id);
    next.set(line.id, was && was.px === px && was.kind === kind ? { ...was, to: now } : { kind, px, from: now, to: now });
    if (was && (was.px !== px || was.kind !== kind)) done.push(was);
  }
  for (const [id, was] of open) if (!next.has(id)) done.push(was);
  return { levels: done, open: next };
}
