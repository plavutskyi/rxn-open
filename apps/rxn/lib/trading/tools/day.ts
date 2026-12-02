/**
 * The account's day limit as the trade tools ask it: the person's limit, the day's fills and funding read from
 * Hyperliquid, and the engine's one check (`engine/day-limit.ts`, `dayLimitCheck`) before every action that adds risk —
 * the ticket's order, a flip, a chase's step, a scale, a TWAP, the grid's orders, an outcome bought, more leverage — from
 * the page, the autopilot and an agent through RXN's MCP server alike. A way out never reaches the read: it goes as it did.
 *
 * - **The fills read whole once, then only what is new**: the first read of a day takes `userFillsByTime` from local
 *   midnight (the real one — `dayBounds`); every read after it goes on from the newest fill it has, the same moment asked
 *   again (a fill read twice is kept once — `dayFillKey`). What a read costs no longer grows with the day's fills: one
 *   list, 20, and one more for each 20 rows new since. Once in `DAY_WHOLE_MS` they are read whole from midnight again,
 *   each once: a fill Hyperliquid wrote older than one already read is counted all the same. That whole read waits for a
 *   minute the page reads nothing heavy in (`quiet`: its list of markets), `DAY_WHOLE_MS` longer at most.
 * - **Funding — a few rows an hour — whole from midnight, once after each hour** (`DAY_FUNDING_LAG_MS` past it; rows read
 *   twice kept once — `dayFundingKey`): Hyperliquid pays it on the hour, nothing in between to read.
 * - **What moved is read before the next order a person or an agent sends** (`filled`, `forget`, `observe`): a fill of
 *   RXN's own — an order of these tools, of the autopilot's engine or of another instance of them (an agent's way out),
 *   a part of a chase's, a grid's or a TWAP's order — and a move seen elsewhere — a stop, a take-profit, the Guard or a
 *   liquidation that filled on Hyperliquid itself, the positions of a dex changed since they were last seen, new fills
 *   the page saw. The next check of an order the person, the autopilot or an agent sends reads the day's new fills
 *   first, whatever was read a moment before: a loss a second after a market order stops the next that opens. A fill of
 *   RXN's own leaves its dex's positions as last seen standing for nothing: a loss that brings a position back to the
 *   size seen before the order (0.003, an order to 0.005, a stop of 0.002) is a change all the same.
 * - **An algorithm's step reads them once in `DAY_MOVED_MS` at most** (`paced`): a chase's order, the grid's batch — a
 *   chase filling in parts moves the day every second — and, while such a step asks (`pacing`), the page's view of the
 *   day; without one the view reads them at once. The fills are read again past `DAY_KEEP_MS` whatever. A new day reads
 *   from its midnight. An algorithm's first order is the person's own — «Chase» pressed, «Start grid»: a chase's goes as
 *   the ticket's order, a grid's first batch asks without the pace, once (`grid-store.ts`).
 * - **One read of the fills for the page and the day** (`fills`, `take`, `read`): the page's own read of its fills — newer
 *   than the day's and reaching back to where the day's next read would start — is kept as the day's read, and holds
 *   every move and fill of RXN's own told before it began. One that does not reach back is let be, and the day reads its
 *   own — from midnight only the part before the page's newest 2 000 (`endTime`), and what came after them when a word
 *   came after the page's read began. The day's own read is the page's in turn (`read`): while an algorithm's step paces
 *   the day (`pacing`), the page waits for it rather than read the same fills.
 * - **The look before a check that counts the day** (`sweep`): the dexes where the account holds positions as last seen —
 *   wherever they were opened, traded here or not — and, once in `DAY_FIND_MS`, every dex the venue lists, for a position
 *   opened elsewhere. A stop on «xyz:» moves the day for an order on BTC. What a page reads on its own clock (`seen`) stands
 *   for the look while fresh: on the page the look reads only the dexes the page does not. A dex holding positions is read
 *   once a second at most, n of them once in n seconds — the look spends at most `DAY_LOOK_WEIGHT` a minute, however many;
 *   a dex that does not answer is not one of the n.
 * - **A read that fails is not kept, and is not hurried**: a day not read says «not read» — never a count of nothing —
 *   and is asked again after `DAY_RETRY_MS`, twice as long each time it fails, up to `DAY_KEEP_MS`. A dex that does not
 *   answer the look waits the same way on its own — every other dex is looked at as before — and is asked again in the
 *   background, no check waiting on it; the first time it falls silent the day's fills are read once, never on each try.
 * - **Every dex, every page**: page by page while a page Hyperliquid sent is full — its rows as sent, spot fills among
 *   them; past `DAY_FILL_PAGES` pages in one read, or with a perp fill paid in a token that is not a stablecoin
 *   (`parseDayFills`), the day is not read whole — not read.
 *
 * - **A page's own limits first** (`order-gate.ts`): where the page set a gate of its own — the pro desk's risk limits —
 *   an action that adds risk asks it before the day is read, with every order it carries; a refusal there needs no read
 *   at all. The gate holds the action as on its way from its answer; the day limit refusing it after lets the hold go,
 *   and so does the caller when the action stops before it is signed (`gated`). An order the gate already let through,
 *   placed again (`moved`: a chase's next step), does not ask it again.
 *
 * No figure here of its own: the engine counts and decides. Relative imports only: `node --test` imports this module.
 */

import {
  DAY_FILL_PAGE,
  DAY_FILL_PAGES,
  DAY_FUNDING_PAGE,
  DAY_FUNDING_PAGES,
  DAY_LIMIT_NONE,
  dayBounds,
  dayFillKey,
  dayFundingKey,
  dayLimitCheck,
  dayLimitCounts,
  dayLimitSet,
  dayStanding,
  dayTally,
  nextPageFrom,
  parseDayFills,
  tallyIsToday,
  type DayAction,
  type DayLimit,
  type DayStanding,
  type DayTally,
  type DayVerdict,
} from '../../../engine/day-limit.ts';
import { parseUserFunding, type OwnFunding } from '../../../engine/funding.ts';
import { gateOrders, gatePass, gateStep, type GateCarry } from '../../order-gate.ts';
import type { PerpFill } from '../../../engine/info.ts';

/** How long a read of the day's fills is taken as it stands, while nothing says the day moved. */
export const DAY_KEEP_MS = 15_000;
/**
 * How old the day's fills may be at an algorithm's step (a chase's order, the grid's batch but its first — `paced`) while
 * the day has moved: two of the page's ticks. While a chase fills in parts the fills are read again once in ten seconds, not at every
 * step — at five, a minute with the page's list of markets on a HIP-3 chase came to 1 184 of Hyperliquid's 1 200
 * (`day-weight.test.mjs`). An order a person or an agent sends never waits for it: what moved is read first.
 */
export const DAY_MOVED_MS = 10_000;
/**
 * Funding is paid on the hour: its list is read again, whole from midnight, once after each hour, this long past it —
 * the hour's payment written by then — never every `DAY_KEEP_MS`.
 */
export const DAY_FUNDING_LAG_MS = 60_000;
/**
 * The fills are read whole from midnight again this often, each once (`dayFillKey`): a read from the newest fill trusts
 * that Hyperliquid never writes a fill older than one it already gave; the whole read does not. It waits for a quiet
 * minute (`quiet`), and past twice this long goes whatever.
 */
export const DAY_WHOLE_MS = 5 * 60_000;
/** The fewest milliseconds between two looks at a dex holding positions. */
export const DAY_SWEEP_MS = 1_000;
/**
 * The most of Hyperliquid's weight a minute the look at the dexes holding positions spends (`clearinghouseState` weighs 2):
 * with n of them each is read once in n seconds — a fifth of the project's 600 a minute, however many dexes hold positions.
 */
export const DAY_LOOK_WEIGHT = 120;
/** Every dex the venue lists is looked at this often at most, for a position opened elsewhere — the page's own rule for a dex holding nothing (`IDLE_DEX_EVERY_MS`). */
export const DAY_FIND_MS = 30_000;
/** A page's own read of its dexes stands for the look this long — two of its five-second ticks; older (a tab in the back), the look reads them itself. */
export const DAY_SEEN_MS = 10_000;
/**
 * The fewest of a page's rows that stand for the day's read whole from midnight (`take`'s other half): with fewer, the
 * page's read saves less than one more list costs — one more weight for each 20 rows, 20 a list — and the day reads whole.
 */
export const DAY_GAP_ROWS = 400;
/** After a read of the day that failed, or a dex that did not answer the look, the next waits this long; twice as long each time it fails again, at most `DAY_KEEP_MS`. */
export const DAY_RETRY_MS = 1_000;

/** The positions of a dex once an order of RXN's own filled there: never the word of any positions (`heldKey`). */
const STALE = '\u0000filled';

/** What one `clearinghouseState` weighs (Hyperliquid's docs, `lib/reads/hl.ts` `weightOf`). */
const LOOK_EACH = 2;
const HOUR_MS = 3_600_000;

/** The last moment funding was due to be read by `now`: `DAY_FUNDING_LAG_MS` past the latest hour. */
const fundingMark = (now: number): number => Math.floor((now - DAY_FUNDING_LAG_MS) / HOUR_MS) * HOUR_MS + DAY_FUNDING_LAG_MS;

/** The positions of a dex as one word (`heldKey`), and where. */
export type DexHeld = Readonly<{ dex: string; key: string }>;

export type DayOptions = Readonly<{
  info: (body: unknown) => Promise<unknown>;
  user: () => string;
  now: () => number;
  /** The person's limit; null or not given — none. */
  limit?: () => DayLimit | null | Promise<DayLimit | null>;
  /** The device's offset from UTC at a moment (`Date#getTimezoneOffset()`); this machine's when not given. */
  offset?: (at: number) => number;
  /** One dex's positions read now, as one word (`heldKey`). Not given — the day sees only what `observe` and `seen` tell it. */
  look?: (dex: string) => Promise<string>;
  /** Every dex where the account may hold a position: the venue's list where it is short enough, and the dexes traded. */
  dexes?: () => Promise<readonly string[]>;
  /** The positions of the dexes a page reads on its own clock, and when it read them: while fresh, nothing is read for them here. */
  seen?: () => Readonly<{ at: number; held: readonly DexHeld[] }> | null;
  /**
   * The account's fills a page read on its own clock (`userFills`, `userFillsByTime`): every row Hyperliquid sent from
   * `from` on (null — from the account's first fill), as sent, and when the read began. Newer than the day's own read and
   * reaching back to where its next read would start, it stands for that read (`take`).
   */
  fills?: () => PageFills | null;
  /**
   * Whether a page reads nothing heavy within a minute of `at` — its list of markets, every dex at once: the day's whole
   * read from midnight waits for such a moment, so the two never weigh on the same minute. Not given — always quiet.
   */
  quiet?: (at: number) => boolean;
}>;

/** The account's fills as a page read them: the rows as Hyperliquid sent them, every one from `from` on (null — all), read at `at`. */
export type PageFills = Readonly<{ at: number; from: number | null; rows: readonly unknown[] }>;

/** The limit, the day so far and what is left — what a page draws and an agent reads. */
export type DayView = Readonly<{ limit: DayLimit; tally: DayTally | null; standing: DayStanding }>;

/** An action's check: what stops it (none — it goes), and the release of the page's hold on it, for when it stops after. */
/**
 * An action's check: its problems (none — it goes), the release of the page's hold, and — for an algorithm's step while
 * the day is stopped — `exitOnly`: it goes only as a way out, reduce-only and within the room toward nothing the tools
 * read fresh; `code` — the day's word to refuse it with when there is no room.
 */
export type DayGated = Readonly<{ problems: readonly string[]; release: () => void; exitOnly?: Readonly<{ code: string }> }>;

const NOTHING = (): void => undefined;

/** A page as read: what it counts, how many rows Hyperliquid sent and the newest of them, and a token it could not count. */
type Page<T> = Readonly<{ rows: readonly T[]; sent: number; newest: number | null; foreign: boolean }>;

/** A list read whole from a moment on: its rows, the newest moment Hyperliquid sent — where the next read goes on — and the rows as sent. */
type Read<T> = Readonly<{ rows: readonly T[]; newest: number | null; sent?: readonly unknown[] }>;

/** One of the day's lists as read so far: each row once (`key`), where the next read starts, when it was last read, and when last read whole from midnight. */
type Kept<T> = { rows: T[]; keys: Set<string>; from: number; at: number | null; whole: number | null };

/** A day as read: its midnight, its two lists, and its count as they stand. */
type Book = { since: number; fills: Kept<PerpFill>; funding: Kept<OwnFunding>; tally: DayTally | null };

const keptFrom = <T>(since: number): Kept<T> => ({ rows: [], keys: new Set(), from: since, at: null, whole: null });

/** A read added to what was kept: rows not kept yet, the next read from its newest row — that moment asked again. */
function keep<T>(list: Kept<T>, read: Read<T>, key: (row: T) => string, at: number): void {
  for (const row of read.rows) {
    const k = key(row);
    if (list.keys.has(k)) continue;
    list.keys.add(k);
    list.rows.push(row);
  }
  if (read.newest !== null) list.from = Math.max(list.from, read.newest);
  list.at = Math.max(list.at ?? at, at);
}

/** `userFunding` as a page: its rows, and the page as sent. */
function fundingPage(raw: unknown): Page<OwnFunding> | null {
  const rows = parseUserFunding(raw);
  if (!rows || !Array.isArray(raw)) return null;
  let newest: number | null = null;
  for (const row of raw) {
    const time = Number((row as { time?: unknown } | null)?.time);
    if (Number.isFinite(time)) newest = newest === null ? time : Math.max(newest, time);
  }
  return { rows, sent: raw.length, newest, foreign: false };
}

function fillsPage(raw: unknown): Page<PerpFill> | null {
  const page = parseDayFills(raw);
  return page ? { rows: page.fills, sent: page.rows, newest: page.newest, foreign: page.foreign.length > 0 } : null;
}

type Positions = Readonly<{ positions: readonly Readonly<{ coin: string; size: number }>[] }>;

/** The positions of a dex as one word: what changed them changed the day; «» — none. */
export function heldKey(account: Positions | null | undefined): string {
  return (account?.positions ?? [])
    .filter((p) => p.size !== 0)
    .map((p) => `${p.coin}:${p.size}`)
    .sort()
    .join('|');
}

/** Each dex's positions as one word, from a page's accounts by dex. */
export function heldOf(accounts: Readonly<Record<string, Positions>> | null | undefined): readonly DexHeld[] {
  return Object.entries(accounts ?? {}).map(([dex, account]) => ({ dex, key: heldKey(account) }));
}

/** A failure's wait: the moment to ask again, and how many failed in a row. */
type Wait = Readonly<{ until: number; streak: number }>;
const waitAfter = (wait: Wait | null, now: number): Wait => {
  const streak = (wait?.streak ?? 0) + 1;
  return { until: now + Math.min(DAY_KEEP_MS, DAY_RETRY_MS * 2 ** (streak - 1)), streak };
};

export function createDay(options: DayOptions) {
  const offsetAt = (at: number) => (options.offset ? options.offset(at) : new Date(at).getTimezoneOffset());
  /** The day's rows read so far — from its midnight, each list on — and its count as they stand. */
  let book: Book | null = null;
  /** The read on its way, and the day it reads: every check of that day meanwhile takes it. */
  let reading: Readonly<{ book: Book; done: Promise<DayTally | null> }> | null = null;
  /**
   * The day may have moved since its fills were last read — a fill of RXN's own (`filled`) or a move seen elsewhere
   * (`forget`, `observe`) — as of the latest such word: only a read that began then or later holds every one told. The
   * next check of an order a person or an agent sends reads the fills first; an algorithm's step, once they are
   * `DAY_MOVED_MS` old.
   */
  let moved: number | null = null;
  /** When the page's read of the fills last taken began (`take`). */
  let taken: number | null = null;
  /** The day's newest own read of the fills from where it stood, as sent — the page's list takes it too (`read`): one read for both. */
  let lastRead: PageFills | null = null;
  /** When an algorithm's step last asked the day (`paced`): while it asks, the day reads what moved on its own pace. */
  let pacedAt: number | null = null;
  /** The day's read failed: not asked again before `until`, and not read till one succeeds. */
  let readWait: Wait | null = null;
  /** The positions last seen on each dex, and when. */
  const seen = new Map<string, Readonly<{ key: string; at: number }>>();
  /** When every dex the venue lists was last looked at, and the find on its way. */
  let foundAt: number | null = null;
  let finding: Promise<void> | null = null;
  /** The venue's list of dexes did not answer: the next find waits. */
  let findWait: Wait | null = null;
  /** Each dex being looked at now. */
  const asking = new Map<string, Promise<void>>();
  /** Each dex that did not answer the look: not asked again before its wait is out — every other dex is. */
  const dexWaits = new Map<string, Wait>();

  /** The positions of a dex as read at `at`: changed since they were last seen, the next check reads the day again — as does the first look at a dex. An older reading never overrides a newer one. */
  const observe = (dex: string, key: string, at: number = options.now()): void => {
    const before = seen.get(dex);
    /* A reading of the moment an order of RXN's own filled there may be from before it: only a later one stands. */
    if (before && (before.at > at || (before.key === STALE && before.at >= at))) return;
    seen.set(dex, { key, at });
    /* Seen changed at `at`: the fill that changed it was on Hyperliquid by then — a read of the fills that began then holds it. */
    if (before?.key !== key) forget(at);
  };

  /** One dex looked at, once at a time; one that does not answer waits on its own, and the day's fills are read once the first time. */
  function lookAt(dex: string, at: number): Promise<void> {
    const running = asking.get(dex);
    if (running) return running;
    const look = options.look!;
    const done = Promise.resolve()
      .then(() => look(dex))
      .catch(() => null)
      .then((key) => {
        if (key !== null) {
          dexWaits.delete(dex);
          /* As of the answer, not the ask: a fill that landed meanwhile is held only by a read that began after it. */
          return observe(dex, key, Math.max(at, options.now()));
        }
        const wait = waitAfter(dexWaits.get(dex) ?? null, options.now());
        dexWaits.set(dex, wait);
        /* Fallen silent, its stop may have filled: the day's fills read once — not on every try while it stays silent. */
        if (wait.streak === 1) forget();
      })
      .finally(() => asking.delete(dex));
    asking.set(dex, done);
    return done;
  }

  /** Every dex where the account may hold a position, once in `DAY_FIND_MS`: those not seen in that while are looked at. */
  function find(at: number, fresh: (dex: string, ms: number) => boolean, mine: (dex: string) => boolean): Promise<void> {
    if (finding) return finding;
    const done = (async () => {
      const every = await options.dexes!().catch(() => null);
      if (every === null) return void (findWait = waitAfter(findWait, options.now()));
      await Promise.all(every.filter((d) => !fresh(d, DAY_FIND_MS) && mine(d)).map((d) => lookAt(d, at)));
      foundAt = at;
      findWait = null;
    })().finally(() => {
      if (finding === done) finding = null;
    });
    finding = done;
    return done;
  }

  /**
   * The look before a check that counts the day: what a page read stands for the dexes it reads while fresh; then the
   * dexes holding positions as last seen (each once in `pace`), the order's dex the first time, and every dex where the
   * account may hold one once in `DAY_FIND_MS`. A position that moved — the day is read again. A dex that did not answer
   * is asked again once its own wait is out, in the background: no check waits on it, and no other dex waits for it.
   */
  function sweep(dex?: string): Promise<void> {
    const now = options.now();
    const page = options.seen?.() ?? null;
    if (page) for (const held of page.held) observe(held.dex, held.key, page.at);
    if (!options.look) return Promise.resolve();
    const paged = new Set(page && now - page.at < DAY_SEEN_MS ? page.held.map((held) => held.dex) : []);
    /* A dex that did not answer is not paced with the rest: it waits on its own, and the others are looked at as often as without it. */
    const holding = [...seen].filter(([d, s]) => s.key !== '' && !paged.has(d) && !dexWaits.has(d)).map(([d]) => d);
    const pace = Math.max(DAY_SWEEP_MS, (holding.length * LOOK_EACH * 60_000) / DAY_LOOK_WEIGHT);
    const fresh = (d: string, ms: number) => paged.has(d) || now - (seen.get(d)?.at ?? -Infinity) < ms;
    /* A dex that did not answer: asked again in the background once its own wait is out — never waited on. */
    for (const [d, wait] of dexWaits) if (!paged.has(d) && now >= wait.until) void lookAt(d, now);
    const mine = (d: string) => !dexWaits.has(d);
    const due = new Set(holding.filter((d) => !fresh(d, pace) && mine(d)));
    if (dex !== undefined && !seen.has(dex) && !paged.has(dex) && mine(dex)) due.add(dex);
    const waits = [...due].map((d) => lookAt(d, now));
    const findDue = options.dexes !== undefined && (foundAt === null || now - foundAt >= DAY_FIND_MS) && !(findWait && now < findWait.until);
    if (finding || findDue) waits.push(find(now, fresh, mine));
    return Promise.all(waits).then(() => undefined);
  }

  /** Rows from `since` on, page by page, while a page as Hyperliquid sent it is full; null when one did not answer, held a token not counted, or the rows are more than the pages read. */
  async function pages<T>(body: (from: number) => unknown, page: (raw: unknown) => Page<T> | null, size: number, most: number, since: number): Promise<Read<T> | null> {
    const rows: T[] = [];
    const sent: unknown[] = [];
    let newest: number | null = null;
    let from: number | null = since;
    for (let n = 0; n < most && from !== null; n++) {
      const raw = await options.info(body(from));
      const read = page(raw);
      if (!read || read.foreign) return null;
      rows.push(...read.rows);
      if (Array.isArray(raw)) sent.push(...raw);
      if (read.newest !== null) newest = newest === null ? read.newest : Math.max(newest, read.newest);
      from = nextPageFrom({ rows: read.sent, newest: read.newest }, size);
    }
    return from === null ? { rows, newest, sent } : null;
  }

  /** The page's own read of the fills, when it began after the day's own and on the day's day: its rows as a read. */
  function pageRead(target: Book): Readonly<{ at: number; from: number; read: Read<PerpFill> }> | null {
    const page = options.fills?.() ?? null;
    if (!page || (taken !== null && page.at <= taken) || (target.fills.at !== null && page.at <= target.fills.at)) return null;
    if (dayBounds(page.at, offsetAt).since !== target.since) return null;
    const read = fillsPage(page.rows);
    if (!read || read.foreign) return null;
    return { at: page.at, from: page.from ?? -Infinity, read: { rows: read.rows, newest: read.newest } };
  }

  /** A read kept, that began at `at`: every move and fill of RXN's own told by then is held by it — a later word is not. */
  function held(at: number): void {
    if (moved !== null && moved <= at) moved = null;
  }

  /**
   * The page's own read of the fills, when it began after the day's own and reaches back to where the day's next read
   * would start (or to midnight): its rows kept as a read of the day's own — each once — and a move or a fill of RXN's
   * own told before it began is held by it. A read that does not reach back is let be: the day reads its own.
   */
  function take(target: Book): void {
    const page = pageRead(target);
    if (!page || page.from > target.fills.from) return;
    taken = page.at;
    keep(target.fills, page.read, dayFillKey, page.at);
    if (page.from <= target.since) target.fills.whole = page.at;
    held(page.at);
    if (target.funding.at !== null && readWait === null) target.tally = dayTally(target.fills.rows, target.funding.rows, page.at, offsetAt);
  }

  /**
   * The day so far: the fills read whole from midnight once, then from their newest row on — and whole again once in
   * `DAY_WHOLE_MS`, in a quiet minute; again before the next order a person or an agent sends once the day moved, at an
   * algorithm's step once they are `DAY_MOVED_MS` old (`paced`), and once their time is up. Funding — a few rows an hour —
   * whole from midnight, once after each hour. A page's own read of the fills stands for the day's while it reaches back
   * (`take`); one that does not, for all but the part before it — read alone (`endTime`). Read again on a new day. A
   * failed read is not kept — the day says «not read» — and is not asked again before its wait is out.
   */
  function tally(paced = false, step = paced): Promise<DayTally | null> {
    const now = options.now();
    if (step) pacedAt = now;
    const { since } = dayBounds(now, offsetAt);
    if (book?.since !== since) book = { since, fills: keptFrom<PerpFill>(since), funding: keptFrom<OwnFunding>(since), tally: null };
    take(book);
    /* The day moved while a read was on its way: that read first, then the day again — for an algorithm's step, at its pace. */
    if (reading?.book === book) return moved !== null ? reading.done.then(() => tally(paced, false)) : reading.done;
    if (readWait && now < readWait.until) return Promise.resolve(null);
    const target = book;
    const failed = readWait !== null;
    const quiet = options.quiet?.(now) ?? true;
    const last = target.fills.whole;
    const whole = last === null || (now - last >= DAY_WHOLE_MS && quiet) || now - last >= 2 * DAY_WHOLE_MS;
    const kept = target.fills.at !== null && now - target.fills.at < DAY_KEEP_MS;
    const byMove = moved !== null && (!paced || target.fills.at === null || now - target.fills.at >= DAY_MOVED_MS);
    const fillsDue = failed || whole || !kept || byMove;
    const fundingDue = failed || target.funding.at === null || target.funding.at < fundingMark(now);
    if (!fillsDue && !fundingDue) return Promise.resolve(target.tally);
    /*
     * Read whole from midnight with the page's newest fills in hand — its `userFills` as it opened, the newest 2 000 — only
     * the part before them (`endTime`), and, when a word came after the page's read began or it is past its time, what
     * came after it (from its newest fill, that moment again): the same day, each fill once, for a list and a part.
     */
    const page = fillsDue && whole ? pageRead(target) : null;
    const gap = page && page.from > target.since && page.read.rows.length >= DAY_GAP_ROWS ? page : null;
    const after = gap !== null && ((moved !== null && moved > gap.at) || now - gap.at >= DAY_KEEP_MS || failed);
    /* The read holds every word told before it began: the page's, when it stands for all of the read. */
    const began = gap && !after ? gap.at : now;
    if (fillsDue) held(began);
    const user = options.user().toLowerCase();
    const fillsFrom = gap ? (gap.read.newest ?? gap.from) : whole ? target.since : target.fills.from;
    const fillsBody = (until: number | null) => (from: number) => ({ type: 'userFillsByTime', user, startTime: Math.floor(from), ...(until !== null ? { endTime: until } : {}), aggregateByTime: false });
    const readFills = (from: number, until: number | null = null) => pages(fillsBody(until), fillsPage, DAY_FILL_PAGE, DAY_FILL_PAGES, from);
    const ask = <T>(due: boolean, read: () => Promise<Read<T> | null>): Promise<Read<T> | null | undefined> => (due ? read().catch(() => null) : Promise.resolve(undefined));
    const run = (async (): Promise<DayTally | null> => {
      const [part, rest, funding] = await Promise.all([
        /* Up to the page's `from` itself: whether Hyperliquid's `endTime` holds its own moment or not, nothing between is left out — a row read twice is kept once. */
        ask(gap !== null, () => readFills(target.since, Math.ceil(gap!.from))),
        ask(fillsDue && (gap === null || after), () => readFills(fillsFrom)),
        ask(fundingDue, () => pages((from) => ({ type: 'userFunding', user, startTime: Math.floor(from) }), fundingPage, DAY_FUNDING_PAGE, DAY_FUNDING_PAGES, target.since)),
      ]);
      /* Every part of the fills that was due, read; the page's rows stand for the rest. */
      const fills = part === null || rest === null ? null : part === undefined && rest === undefined ? undefined : true;
      if (fills) {
        if (gap) {
          keep(target.fills, part!, dayFillKey, began);
          keep(target.fills, gap.read, dayFillKey, began);
          taken = gap.at;
        }
        if (rest) {
          keep(target.fills, rest, dayFillKey, began);
          lastRead = { at: began, from: fillsFrom, rows: rest.sent ?? [] };
        }
        if (whole) target.fills.whole = began;
      }
      if (funding) {
        keep(target.funding, funding, dayFundingKey, now);
        target.funding.whole = now;
      }
      if (fills === null || funding === null) {
        readWait = waitAfter(readWait, options.now());
        return null;
      }
      readWait = null;
      /* Counted for the day it read: a read that ends past midnight is yesterday's, and the next check reads today's. */
      target.tally = dayTally(target.fills.rows, target.funding.rows, now, offsetAt);
      return target.tally;
    })();
    /* Ended past midnight: today is read at once — from its own midnight, not counted from yesterday's rows. */
    const done: Promise<DayTally | null> = run
      .finally(() => {
        if (reading?.done === done) reading = null;
      })
      .then((t) => (dayBounds(options.now(), offsetAt).since === target.since ? t : tally(paced, false)));
    reading = { book: target, done };
    return done;
  }

  /** Whether an algorithm's step asked the day within `DAY_MOVED_MS`: the day reads what moved on its pace then. */
  const pacing = (): boolean => pacedAt !== null && options.now() - pacedAt < DAY_MOVED_MS;

  const limitNow = async (): Promise<DayLimit> => (options.limit ? ((await options.limit()) ?? DAY_LIMIT_NONE) : DAY_LIMIT_NONE);

  /**
   * The one check before an action that adds risk — `dex`, the dex it goes to; a way out, or no limit, goes without a
   * read. `paced` — an algorithm's step (a chase's order, the grid's batch after its first): what moved is read once the
   * fills are `DAY_MOVED_MS` old, not at every step; an order a person, the autopilot or an agent sends reads it first.
   */
  async function check(action: DayAction, dex?: string, paced = false): Promise<DayVerdict> {
    if (!action.opens) return dayLimitCheck(null, null, action, options.now());
    const limit = await limitNow();
    if (!dayLimitCounts(limit)) return dayLimitCheck(limit, null, action, options.now());
    await sweep(dex);
    return dayLimitCheck(limit, await tally(paced), action, options.now());
  }

  /**
   * An action's check: the page's own gate first, with every order it carries, then the day limit. Where the gate let it
   * go and the day limit stops it, the gate's hold on it is let go here; where it goes, the release is the caller's —
   * called when the action stops before it is signed. An order already let through, placed again (`moved`), asks only
   * the day limit; an algorithm's step (`step`) asks the gate only what stops the day — its loss, a day not read.
   */
  async function gated(action: DayAction & GateCarry, dex?: string, paced = false): Promise<DayGated> {
    const stepped = action.opens && action.step === true ? gateStep('live', gateOrders(action)) : null;
    if (stepped?.problem) return { problems: [stepped.problem], release: NOTHING };
    /* The day is stopped and the step closes: it goes only as a way out — the account's own check asks nothing of it. */
    if (stepped?.exitOnly && stepped.code) return { problems: [], release: NOTHING, exitOnly: { code: stepped.code } };
    const pass = action.opens && action.moved !== true && action.step !== true ? gatePass('live', gateOrders(action)) : null;
    if (pass?.problem) return { problems: [pass.problem], release: NOTHING };
    const verdict = await check(action, dex, paced).catch((error: unknown) => {
      pass?.release();
      throw error;
    });
    if (verdict.problem) {
      pass?.release();
      return { problems: [verdict.problem], release: NOTHING };
    }
    return { problems: [], release: pass?.release ?? NOTHING };
  }

  /**
   * The day may have moved, seen at `at`: the next check reads its fills again, unless a read that began at `at` or later
   * holds it. The latest word is kept: a read that began between two words holds the first, never the second.
   */
  function forget(at: number = options.now()): void {
    moved = moved === null ? at : Math.max(moved, at);
  }

  /**
   * A fill of RXN's own, now — on `dexes`, when known: their positions as last seen are no longer what they hold, so the
   * next look at them reads as a change whatever it finds. A loss that brings a position back to the size seen before an
   * order filled (0.003, an order to 0.005, a stop of 0.002) is not taken for nothing having moved.
   */
  function filled(dexes: readonly string[] = []): void {
    const at = options.now();
    for (const dex of dexes) if (seen.has(dex)) seen.set(dex, { key: STALE, at });
    forget(at);
  }

  return {
    check,
    /**
     * The day's newest own read of the account's fills — every row Hyperliquid sent from `from` on, as sent, and when it
     * began: a page that reads its fills takes it as its own (`dayFills` the other way) — one read of the fills for both.
     */
    read: (): PageFills | null => lastRead,
    /**
     * Whether an algorithm's step asked within `DAY_MOVED_MS`: the day reads what moved on its own pace then, and a page
     * waiting for its fills may wait for that read rather than make one of its own.
     */
    pacing,
    /**
     * The check's code, as a tool's refusal names it: none when it goes. `paced` — an algorithm's step. An action that adds
     * risk asks the page's own gate first, with the orders it carries (`order`, `orders`); the gate's hold on an action
     * that goes is let go only by its own time — `gated` gives the release to a caller that can tell.
     */
    async problems(action: DayAction & GateCarry, dex?: string, paced = false): Promise<readonly string[]> {
      return (await gated(action, dex, paced)).problems;
    },
    gated,
    /**
     * Leverage changed on purpose: only the limit's ceiling is asked, and only when it raises it — over `held`, the
     * leverage the market's position has now. Lowering it lessens the risk: never stopped, nor by a day's loss.
     */
    async leverage(leverage: number, held: number | null = null): Promise<readonly string[]> {
      if (held !== null && leverage <= held) return [];
      const limit = await limitNow();
      const verdict = dayLimitCheck({ ...DAY_LIMIT_NONE, leverage: limit.leverage }, null, { opens: true, leverage }, options.now());
      return verdict.problem ? [verdict.problem] : [];
    },
    /**
     * The limit and the day as they stand: read only when a loss or volume limit is set. What moved is read at once —
     * «Daily limit reached» shows within a tick of a stop — or, while an algorithm's step paces the day, at its pace: the
     * view sends nothing, and the step reads it.
     */
    async view(): Promise<DayView> {
      const limit = await limitNow();
      if (dayLimitCounts(limit)) await sweep();
      const tallied = dayLimitCounts(limit) ? await tally(pacing(), false) : null;
      const now = options.now();
      return { limit, tally: tallyIsToday(tallied, now) ? tallied : null, standing: dayStanding(dayLimitSet(limit) ? limit : null, tallied, now) };
    },
    /**
     * The positions of a dex as just read: changed since they were last seen — a stop, a take-profit, the Guard, a
     * liquidation or a hand elsewhere filled — the next check reads the day again. The first look at a dex reads it too.
     */
    observe: (dex: string, key: string): void => observe(dex, key),
    /**
     * The day moved where RXN did not send it — new fills the page saw, positions changed — by `at` (now, when not given):
     * the next order a person or an agent sends reads its fills first, unless a read that began at `at` or later holds
     * it; an algorithm's step, at its pace (a failed read still waits its turn).
     */
    forget: (at?: number): void => forget(at),
    /**
     * An order of RXN's own filled, whole or in part — through these tools, the autopilot's engine, another instance of
     * these tools on the same account, a chase's, a grid's or a TWAP's order on Hyperliquid — on `dexes`, when known: as
     * `forget`, from now, and their positions as last seen no longer stand for them.
     */
    filled: (dexes?: readonly string[]): void => filled(dexes),
  };
}

export type Day = ReturnType<typeof createDay>;
