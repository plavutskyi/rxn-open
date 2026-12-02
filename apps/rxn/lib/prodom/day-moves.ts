import { ledgerKeeps, ledgerNextPage, ledgerNum, spotLedgerMoves, type SpotLedgerMove } from '../../engine/desk-risk.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';

/**
 * The live account's spot tokens that came or left today with no trade, for spot's day on the desk (`spotDayResult`):
 * sent to another account or to HyperEVM, staked, unstaked, lent — from the account's ledger
 * (`userNonFundingLedgerUpdates`, `spotLedgerMoves`). Without them a coin sent away would read as a loss, and a bag down
 * on the day sent away as no loss at all.
 *
 * - **Read as it grows, kept for the day**: from midnight once, then only from the newest row read — page after page
 *   with no ceiling, the rows of the newest moment once. Only rows that may move a spot token are kept (`ledgerKeeps`):
 *   dollars anyone sends in — dust of USDC by the thousand — never fill the day, and a long ledger is read on over a few
 *   reads, the day not read until it is.
 * - **The ledger and the spot balances are told as one moment**: a row later than the balances, on Hyperliquid's clock,
 *   waits for their next read (`until`); balances that changed since the ledger was asked wait for a read asked after
 *   the change — meanwhile the desk keeps the result it last read (`behind`), never a loss or a gain the ledger has not
 *   caught up with.
 *
 * Read again every `MOVES_MS`, and at once when the balances change; a ledger longer than one read goes on a few pages
 * at a time (`GO_ON_MS`), and what was read is kept for the day across reloads (`STORE`). Until the day is read, or
 * while the ledger cannot be read, spot's day is not read (null).
 */

export type DayMoves = Readonly<{ moves: readonly SpotLedgerMove[]; unknown: readonly string[] }>;

/**
 * What the page holds of the account's spot balances: their coins as one key (dollars aside), and when they came, on
 * Hyperliquid's clock — the ledger's rows carry its time (null — its clock not seen: no row is left out by time).
 */
export type DayBalances = Readonly<{ key: string; at: number | null }>;

/** How old the day's read of the ledger may be before it is read again, ms. */
const MOVES_MS = 20_000;
/** A read that failed is asked again after this long. */
const RETRY_MS = 15_000;
/** Pages the first read of a day asks at most — 4 000 rows. */
const FIRST_PAGES = 8;
/**
 * A ledger longer still is read on this many pages at a time, every `GO_ON_MS`: a ledger flooded by someone's transfers
 * never takes the venue's limit of requests from the page (a full page weighs about 45 of its 1 200 a minute).
 */
const GO_ON_PAGES = 4;
const GO_ON_MS = 30_000;
/** Where the day's read is kept between reloads: a reload goes on from the newest row read, never from midnight. */
const STORE = 'rxn.desk.ledger.v1';
/** A day's read kept only while it is this small, in characters. */
const STORE_MAX = 400_000;
/**
 * Moves older than this, before the newest read, are kept summed — by token, way and whether the ledger gave their worth
 * — never row by row: a token sent in by the thousand fills neither memory nor the device's store.
 */
const SUM_MS = 10 * 60_000;

type Kept = {
  key: string;
  /** The day's moves of spot tokens read so far — the older summed (`SUM_MS`) — and the tokens moved in a way not known. */
  moves: SpotLedgerMove[];
  unknown: Set<string>;
  /** The time to ask from next, and the rows of that moment already read (a page from it repeats them). */
  from: number;
  edge: Set<string>;
  /** The day's start. */
  since: number;
  /** Whether the ledger was read to its end, and whether a read of it began on this page. */
  whole: boolean;
  read: boolean;
  /** The balances' key when the last read that reached the end was asked. */
  balances: string | null;
  at: number;
  failedAt: number;
  /** Not before this does a read go on with a ledger not read to its end. */
  goOnAt: number;
  reading: boolean;
  again: boolean;
  wanted: string | null;
  /** The moves as last told, with the moves and the moment they were told with. */
  counted: Readonly<{ moves: number; until: number; told: DayMoves }> | null;
};
let kept: Kept | null = null;

function loadKept(key: string, since: number): Kept {
  const blank: Kept = { key, since, moves: [], unknown: new Set(), from: since, edge: new Set(), whole: false, read: false, balances: null, at: 0, failedAt: -Infinity, goOnAt: 0, reading: false, again: false, wanted: null, counted: null };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { key?: unknown; from?: unknown; edge?: unknown; moves?: unknown; unknown?: unknown } | null;
    if (!raw || raw.key !== key || typeof raw.from !== 'number' || !Array.isArray(raw.edge) || !Array.isArray(raw.moves) || !Array.isArray(raw.unknown)) return blank;
    const moves = raw.moves.filter((m): m is SpotLedgerMove => !!m && typeof m === 'object' && typeof (m as SpotLedgerMove).token === 'string' && typeof (m as SpotLedgerMove).size === 'number' && typeof (m as SpotLedgerMove).time === 'number');
    return { ...blank, moves, unknown: new Set(raw.unknown.filter((u): u is string => typeof u === 'string')), from: raw.from, edge: new Set(raw.edge.filter((e): e is string => typeof e === 'string')) };
  } catch {
    return blank;
  }
}

function keepRead(entry: Kept): void {
  try {
    const text = JSON.stringify({ key: entry.key, from: entry.from, edge: [...entry.edge], moves: entry.moves, unknown: [...entry.unknown] });
    if (text.length <= STORE_MAX) localStorage.setItem(STORE, text);
    else localStorage.removeItem(STORE);
  } catch {
    /* Kept for this page only. */
  }
}

/**
 * The moves older than `SUM_MS` before `newest`, summed: one move a token, way, and whether the ledger gave its worth (its
 * time the newest of them); the newer kept as they are — a row later than the balances is told by its own time.
 */
function summed(moves: readonly SpotLedgerMove[], newest: number): SpotLedgerMove[] {
  const by = new Map<string, SpotLedgerMove>();
  const recent: SpotLedgerMove[] = [];
  for (const m of moves) {
    if (m.time > newest - SUM_MS) {
      recent.push(m);
      continue;
    }
    const key = `${m.token}|${m.size > 0 ? 'in' : 'out'}|${m.usd === null ? 'now' : 'then'}`;
    const was = by.get(key);
    by.set(key, was ? { time: Math.max(was.time, m.time), token: m.token, size: was.size + m.size, usd: was.usd === null || m.usd === null ? null : was.usd + m.usd } : m);
  }
  return [...by.values(), ...recent];
}

async function readLedger(user: string, entry: Kept): Promise<void> {
  entry.reading = true;
  entry.again = false;
  const balances = entry.wanted;
  const pages = entry.read ? GO_ON_PAGES : FIRST_PAGES;
  entry.read = true;
  try {
    let whole = false;
    for (let page = 0; page < pages && !whole; page += 1) {
      const body = { type: 'userNonFundingLedgerUpdates', user: user.toLowerCase(), startTime: Math.max(0, Math.floor(entry.from)) };
      const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
      if (!res.ok) throw new Error(`ledger ${res.status}`);
      const answer = (await res.json()) as unknown;
      if (!Array.isArray(answer)) throw new Error('ledger not read');
      /* The page is read whole before anything of it is kept: a row that cannot be read leaves where the ledger is read
         from as it was — the next read asks it again, never skips it (not read is never «nothing moved»). */
      const asked = entry.from;
      let from = entry.from;
      let edge = new Set(entry.edge);
      const keep: unknown[] = [];
      for (const raw of answer) {
        const time = ledgerNum((raw as { time?: unknown } | null)?.time);
        if (time === null) throw new Error('ledger row not read');
        const id = JSON.stringify(raw);
        if (time < from || (time === from && edge.has(id))) continue;
        if (time > from) {
          from = time;
          edge = new Set();
        }
        edge.add(id);
        if (ledgerKeeps(raw)) keep.push(raw);
      }
      const next = ledgerNextPage(answer);
      /* A full page of one moment: the ledger gives no more of that moment. Dollars only — dust — the moment is passed;
         a row of a token among them: what else moved then cannot be told — a row of no known kind marks it. */
      if (next !== null && from === asked) {
        if (answer.some((raw) => ledgerKeeps(raw))) keep.push({ time: asked, delta: { type: 'crowded' } });
        from = asked + 1;
        edge = new Set();
      }
      /* The page's rows that may move a spot token, told as moves now: rows are never kept, their moves summed once old. */
      const read = spotLedgerMoves(keep, user, entry.since);
      if (!read) throw new Error('ledger row not read');
      entry.from = from;
      entry.edge = edge;
      entry.moves = summed([...entry.moves, ...read.moves], entry.from);
      for (const u of read.unknown) entry.unknown.add(u);
      whole = next === null;
    }
    entry.whole = whole;
    keepRead(entry);
    if (whole) {
      entry.balances = balances;
      entry.at = Date.now();
    } else entry.goOnAt = Date.now() + GO_ON_MS;
  } catch {
    /* A ledger that cannot be read leaves spot's day unread: never «nothing moved». */
    entry.whole = false;
    entry.failedAt = Date.now();
  } finally {
    entry.reading = false;
  }
  if (entry.again && kept === entry) void readLedger(user, entry);
}

/**
 * Today's moves of spot tokens with no trade for `user` since `since` (local midnight), told with the balances the page
 * holds (`balances`): `behind` — the balances changed since the ledger was asked, a read asked after them on its way
 * (the desk keeps what it last read); null — not read: the day's ledger not read to its end yet, or not readable.
 */
export function dayMoves(user: string | null, since: number, balances: DayBalances): DayMoves | 'behind' | null {
  if (!user) return null;
  const key = `${user.toLowerCase()}|${since}`;
  if (!kept || kept.key !== key) kept = loadKept(key, since);
  const entry = kept;
  const now = Date.now();
  entry.wanted = balances.key;
  const behind = entry.balances !== balances.key;
  const due = entry.whole ? behind || now - entry.at >= MOVES_MS : now >= entry.goOnAt;
  if (entry.reading) {
    if (behind && entry.whole) entry.again = true;
  } else if (due && now - entry.failedAt >= RETRY_MS) void readLedger(user, entry);
  /* The day's ledger not read to its end once yet: not read. */
  if (entry.balances === null) return null;
  /* Read on over a few reads (a long ledger), or the balances moved: the desk keeps what it last read — unless the read failed. */
  if (!entry.whole) return entry.failedAt > entry.at ? null : 'behind';
  if (behind) return 'behind';
  /* Told again only when the moves or the balances' moment changed — never at every look at the day. */
  const until = balances.at ?? Number.POSITIVE_INFINITY;
  if (!entry.counted || entry.counted.moves !== entry.moves.length || entry.counted.until !== until) entry.counted = { moves: entry.moves.length, until, told: { moves: entry.moves.filter((m) => m.time <= until), unknown: [...entry.unknown] } };
  return entry.counted.told;
}
