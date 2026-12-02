import { sanitizeBookSnapshot, type TradeBookSnapshots } from '../../engine/dom-snapshot.ts';
import { bookSums, joinSums, type BookBar, type BookEnd, type BookFill, type BookFunding, type BookLevel, type BookPoint, type BookSums } from '../../engine/journal-book.ts';
import { cleanNote } from '../../engine/plan.ts';

/**
 * What the trader journal keeps of a trade — the facts the venue forgets and the person's own words — and the
 * one shape the browser, the server and the cron all read and write, checked field by field wherever it comes in.
 *
 * - **The facts** (`JournalKept`): the trade's fills and funding (the venue serves an account's newest fills only), its
 *   stop and take-profit with the moments they stood (its newest orders only), the minute bars around it (a minute bar
 *   is served for a few days only), the second bars the terminal heard while it was open (the venue serves none), the
 *   lines the person had drawn on that market by its close, and the plan it was opened with. Each part may be missing:
 *   a part not kept is said so on the card, never filled in.
 * - **The person's own** (`JournalNote`): why they entered, the reasons in and out as tags, a mark out of five, what to
 *   remember, and the levels they added on the trade's chart.
 *
 * A trade is known by its market, side and opening moment (`engine/trade-journal.ts` `noteIdOf`), as the fills say them on
 * every device. Pure. Relative imports only: `node --test` imports this module directly.
 */

export const KEPT_VERSION = 1;

/** The most of each part one trade keeps: a trade of hundreds of fills keeps its first and last ones. */
export const KEPT_MOST = { fills: 400, funding: 3_000, levels: 24, minutes: 480, seconds: 1_800, drawn: 40, own: 12 } as const;

export type KeptMinutes = Readonly<{ interval: string; grain: number; bars: readonly BookBar[] }>;
export type KeptSeconds = Readonly<{ bars: readonly BookBar[]; from: number; to: number }>;

/** A line the person drew: across the chart at a price, or a segment from one point to another. */
export type DrawnLine = Readonly<{ id: string; kind: 'hline' | 'segment'; t0: number; p0: number; t1: number | null; p1: number | null }>;

/** The plan the trade was opened with, as the ticket made it. */
export type KeptPlan = Readonly<{ why: string; note: string | null; stop: number; target: number | null; size: number; lot: number; riskUsd: number; rewardUsd: number | null }>;

/** The most the trade was in profit and in loss on its way, counted from the finest bars kept (`grain`). */
export type KeptWay = Readonly<{ best: BookPoint | null; worst: BookPoint | null; grain: number }>;

/** The market at the entry, as the ticket saw it: the trend on three frames, the hour's funding, the headlines then (null — not read). */
export type KeptMarket = Readonly<{ trend: Readonly<Record<string, 'up' | 'down' | 'flat' | null>>; fundingHourly: number | null; news: number | null }>;

/**
 * The trade's figures as the engine counted them over all its fills and payments, before the lists were cut to their ends
 * (`KEPT_MOST`): a trade of hundreds of fills keeps its first and last ones, and its money from these sums.
 */
export type KeptSums = BookSums;

export type JournalKept = Readonly<{
  v: typeof KEPT_VERSION;
  id: string;
  coin: string;
  side: 'long' | 'short';
  openedAt: number;
  closedAt: number;
  /** Demo: a trade of the practice account. */
  demo: boolean;
  fills: readonly BookFill[];
  /** RXN's part of the fees, apart from the venue's: the whole fee is in the fills. */
  feeRxn: number;
  funding: readonly BookFunding[];
  /** Every hour of the trade's funding was read: false — the funding is in part, and the card says so. */
  fundingRead: boolean;
  /** The money from all the fills and payments; null — counted from the lists kept. */
  sums: KeptSums | null;
  end: BookEnd;
  levels: readonly BookLevel[];
  /** The orders read reached back to the open: false — the stop and the take-profit are not known. */
  levelsKnown: boolean;
  minutes: KeptMinutes | null;
  seconds: KeptSeconds | null;
  /** The person's lines on that market by the close; null — not taken. */
  drawn: readonly DrawnLine[] | null;
  plan: KeptPlan | null;
  market: KeptMarket | null;
  /** What the ticket promised against what came, in dollars (below zero — worse); null — no promise kept. */
  slippageUsd: number | null;
  /** Its way in profit and in loss; null — no bars counted yet. */
  way: KeptWay | null;
  /** Optional L2 order-book snapshots captured at entry and exit while the trading page was open. */
  books?: TradeBookSnapshots | null;
  savedAt: number;
}>;

/** The reasons a person ticks in one tap: in and out. Their words are the page's. */
export const ENTER_TAGS = ['breakout', 'trend', 'bounce', 'range', 'news', 'momentum', 'reversal'] as const;
export const EXIT_TAGS = ['target', 'stop', 'signal', 'fear', 'time', 'trail'] as const;
export const OWN_TAG_MOST = 8;
export const OWN_TAG_LENGTH = 24;
export const MEMO_LENGTH = 280;

export type JournalNote = Readonly<{
  why: string | null;
  enter: readonly string[];
  exit: readonly string[];
  /** One to five; null — not marked. */
  rating: number | null;
  memo: string | null;
  own: readonly DrawnLine[];
  at: number;
}>;

export const EMPTY_NOTE: JournalNote = { why: null, enter: [], exit: [], rating: null, memo: null, own: [], at: 0 };

/** A trade's key: its market, side and opening moment. */
export const KEPT_ID = /^[A-Za-z0-9:@/_-]{1,32}:(?:long|short):\d{1,16}$/;
const COIN = /^[A-Za-z0-9:@/_-]{1,32}$/;
const LINE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const INTERVAL = /^\d{1,2}[smhd]$/;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPos = (v: unknown): v is number => isNum(v) && v > 0;
const isTime = (v: unknown): v is number => isNum(v) && v > 1e12 && v < 1e13;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown, most: number): readonly unknown[] => (Array.isArray(v) ? v.slice(0, most) : []);

/** A list cut to `most` keeps its ends: the first half and the last. */
function ends<T>(xs: readonly T[], most: number): readonly T[] {
  if (xs.length <= most) return xs;
  const head = Math.ceil(most / 2);
  return [...xs.slice(0, head), ...xs.slice(xs.length - (most - head))];
}

function barOf(v: unknown): BookBar | null {
  if (!Array.isArray(v) || (v.length !== 5 && v.length !== 6)) return null;
  const [t, o, h, l, c, vol] = v as unknown[];
  if (!isTime(t) || !isPos(o) || !isPos(h) || !isPos(l) || !isPos(c) || h < l) return null;
  /* The volume where the source gave one; none is none, never zero. */
  return isNum(vol) && vol >= 0 ? [t, o, h, l, c, vol] : [t, o, h, l, c];
}

const barsOf = (v: unknown, most: number): readonly BookBar[] => {
  const out = (Array.isArray(v) ? v : []).map(barOf).filter((b): b is BookBar => b !== null);
  out.sort((a, b) => a[0] - b[0]);
  return ends(out.filter((b, i) => i === 0 || b[0] > out[i - 1]![0]), most);
};

function fillOf(v: unknown): BookFill | null {
  const o = obj(v);
  if (!o || !isTime(o.t) || !isPos(o.px) || !isPos(o.sz) || (o.side !== 'buy' && o.side !== 'sell') || !isNum(o.fee)) return null;
  const fill: BookFill = { t: o.t, px: o.px, sz: o.sz, side: o.side, fee: o.fee };
  return isNum(o.pnl) ? { ...fill, pnl: o.pnl } : fill;
}

function levelOf(v: unknown): BookLevel | null {
  const o = obj(v);
  if (!o || (o.kind !== 'stop' && o.kind !== 'take-profit') || !isPos(o.px) || !isTime(o.from) || !isTime(o.to) || o.to < o.from) return null;
  return { kind: o.kind, px: o.px, from: o.from, to: o.to };
}

export function lineOf(v: unknown): DrawnLine | null {
  const o = obj(v);
  if (!o || typeof o.id !== 'string' || !LINE_ID.test(o.id) || (o.kind !== 'hline' && o.kind !== 'segment') || !isTime(o.t0) || !isPos(o.p0)) return null;
  if (o.kind === 'hline') return { id: o.id, kind: 'hline', t0: o.t0, p0: o.p0, t1: null, p1: null };
  if (!isTime(o.t1) || !isPos(o.p1)) return null;
  return { id: o.id, kind: 'segment', t0: o.t0, p0: o.p0, t1: o.t1, p1: o.p1 };
}

const ENDS: readonly BookEnd[] = ['close', 'stop', 'take-profit', 'liquidation'];
const WAYS = new Set(['up', 'down', 'flat']);

function planOf(v: unknown): KeptPlan | null {
  const o = obj(v);
  if (!o || typeof o.why !== 'string' || !/^[a-z]{1,12}$/.test(o.why) || !isPos(o.stop) || !isPos(o.size) || !isPos(o.lot) || !isPos(o.riskUsd)) return null;
  return { why: o.why, note: cleanNote(o.note), stop: o.stop, target: isPos(o.target) ? o.target : null, size: o.size, lot: o.lot, riskUsd: o.riskUsd, rewardUsd: isNum(o.rewardUsd) ? o.rewardUsd : null };
}

const pointOf = (v: unknown): BookPoint | null => {
  const o = obj(v);
  return o && isNum(o.usd) && isTime(o.at) ? { usd: o.usd, at: o.at } : null;
};

function wayOf(v: unknown): KeptWay | null {
  const o = obj(v);
  if (!o || !isPos(o.grain)) return null;
  return { best: pointOf(o.best), worst: pointOf(o.worst), grain: o.grain };
}

function marketOf(v: unknown): KeptMarket | null {
  const o = obj(v);
  const trend = obj(o?.trend);
  if (!o || !trend) return null;
  const ways: Record<string, 'up' | 'down' | 'flat' | null> = {};
  for (const [frame, way] of Object.entries(trend).slice(0, 4)) if (/^\d{1,2}[mhd]$/.test(frame)) ways[frame] = typeof way === 'string' && WAYS.has(way) ? (way as 'up' | 'down' | 'flat') : null;
  return { trend: ways, fundingHourly: isNum(o.fundingHourly) ? o.fundingHourly : null, news: isNum(o.news) && o.news >= 0 ? Math.min(3, Math.floor(o.news)) : null };
}

function sumsOf(v: unknown): KeptSums | null {
  const o = obj(v);
  if (!o || !isPos(o.fills) || !isNum(o.price) || !isNum(o.fees) || !isNum(o.payments) || o.payments < 0 || !isNum(o.funding) || !isNum(o.peak)) return null;
  return { fills: Math.floor(o.fills), price: o.price, fees: o.fees, payments: Math.floor(o.payments), funding: o.funding, peak: o.peak, entry: isPos(o.entry) ? o.entry : null, exit: isPos(o.exit) ? o.exit : null };
}

function booksOf(v: unknown): TradeBookSnapshots | null {
  const o = obj(v);
  if (!o) return null;
  const entry = sanitizeBookSnapshot(o.entry);
  const exit = sanitizeBookSnapshot(o.exit);
  return entry || exit ? { entry, exit } : null;
}

/** A kept trade, read back: anything that does not read is null, never trusted. */
export function parseKept(raw: unknown): JournalKept | null {
  const o = obj(raw);
  if (!o || o.v !== KEPT_VERSION || typeof o.id !== 'string' || !KEPT_ID.test(o.id) || typeof o.coin !== 'string' || !COIN.test(o.coin)) return null;
  if ((o.side !== 'long' && o.side !== 'short') || !isTime(o.openedAt) || !isTime(o.closedAt) || o.closedAt < o.openedAt) return null;
  if (o.id !== `${o.coin}:${o.side}:${o.openedAt}`) return null;
  const fills = ends(list(o.fills, 10_000).map(fillOf).filter((f): f is BookFill => f !== null), KEPT_MOST.fills);
  if (!fills.length) return null;
  const minutes = obj(o.minutes);
  const seconds = obj(o.seconds);
  const keptMinutes: KeptMinutes | null = minutes && typeof minutes.interval === 'string' && INTERVAL.test(minutes.interval) && isPos(minutes.grain) ? { interval: minutes.interval, grain: minutes.grain, bars: barsOf(minutes.bars, KEPT_MOST.minutes) } : null;
  const keptSeconds: KeptSeconds | null = seconds && isTime(seconds.from) && isTime(seconds.to) && seconds.to >= seconds.from ? { bars: barsOf(seconds.bars, KEPT_MOST.seconds), from: seconds.from, to: seconds.to } : null;
  return {
    v: KEPT_VERSION,
    id: o.id,
    coin: o.coin,
    side: o.side,
    openedAt: o.openedAt,
    closedAt: o.closedAt,
    demo: o.demo === true,
    fills,
    feeRxn: isNum(o.feeRxn) ? o.feeRxn : 0,
    funding: ends(
      list(o.funding, 10_000)
        .map((f) => obj(f))
        .filter((f): f is Record<string, unknown> => !!f && isTime(f.t) && isNum(f.usdc))
        .map((f) => ({ t: f.t as number, usdc: f.usdc as number })),
      KEPT_MOST.funding,
    ),
    fundingRead: o.fundingRead === true,
    sums: sumsOf(o.sums),
    end: ENDS.includes(o.end as BookEnd) ? (o.end as BookEnd) : 'close',
    levels: list(o.levels, KEPT_MOST.levels)
      .map(levelOf)
      .filter((l): l is BookLevel => l !== null),
    levelsKnown: o.levelsKnown !== false,
    minutes: keptMinutes && keptMinutes.bars.length ? keptMinutes : null,
    seconds: keptSeconds,
    drawn: Array.isArray(o.drawn) ? list(o.drawn, KEPT_MOST.drawn).map(lineOf).filter((l): l is DrawnLine => l !== null) : null,
    plan: planOf(o.plan),
    market: marketOf(o.market),
    slippageUsd: isNum(o.slippageUsd) ? o.slippageUsd : null,
    way: wayOf(o.way),
    ...(booksOf(o.books) ? { books: booksOf(o.books) } : {}),
    savedAt: isNum(o.savedAt) ? o.savedAt : 0,
  };
}

/**
 * One kept trade from two: the facts the newer copy has, and what only the older one kept — the seconds heard on one
 * device, the lines drawn, the plan, the minute bars once the venue no longer serves them.
 */
export function mergeKept(was: JournalKept | null, next: JournalKept): JournalKept {
  if (!was || was.id !== next.id) return next;
  /* How many a copy had: its list, or — a list cut to its ends — its sums. */
  const many = (list: readonly unknown[], sum: number | undefined, most: number) => (list.length >= most && sum !== undefined ? sum : list.length);
  const fillsNext = many(next.fills, next.sums?.fills, KEPT_MOST.fills) >= many(was.fills, was.sums?.fills, KEPT_MOST.fills);
  /* The funding read whole wins; else the longer. */
  const fundingNext = next.fundingRead || (!was.fundingRead && many(next.funding, next.sums?.payments, KEPT_MOST.funding) >= many(was.funding, was.sums?.payments, KEPT_MOST.funding));
  const fillsOf = fillsNext ? next : was;
  const fundOf = fundingNext ? next : was;
  return {
    ...next,
    demo: was.demo || next.demo,
    fills: fillsOf.fills,
    feeRxn: fillsOf.feeRxn,
    funding: fundOf.funding,
    fundingRead: fundOf.fundingRead,
    sums: fillsOf.sums || fundOf.sums ? sumsJoined(fillsOf, fundOf) : null,
    minutes: next.minutes && (!was.minutes || next.minutes.grain <= was.minutes.grain) ? next.minutes : was.minutes,
    seconds: next.seconds && (!was.seconds || next.seconds.bars.length >= was.seconds.bars.length) ? next.seconds : was.seconds,
    levels: next.levelsKnown || !was.levelsKnown ? next.levels : was.levels,
    levelsKnown: next.levelsKnown || was.levelsKnown,
    drawn: next.drawn ?? was.drawn,
    plan: next.plan ?? was.plan,
    market: next.market ?? was.market,
    ...(next.books || was.books
      ? { books: { entry: next.books?.entry ?? was.books?.entry ?? null, exit: next.books?.exit ?? was.books?.exit ?? null } }
      : {}),
    slippageUsd: next.slippageUsd ?? was.slippageUsd,
    way: next.way && (!was.way || next.way.grain <= was.way.grain) ? next.way : was.way,
  };
}

/** The sums of the fills from one copy, of the funding from another: each the engine's count where the copy has none. */
const sumsJoined = (fills: JournalKept, fund: JournalKept): KeptSums => joinSums(fills.sums ?? bookSums(fills.fills, fills.funding), fund.sums ?? bookSums(fund.fills, fund.funding));

/** A kept trade without its bars: what the list needs, light enough to read every trade of an account at once. */
export const lightKept = (kept: JournalKept): JournalKept => ({ ...kept, minutes: kept.minutes ? { ...kept.minutes, bars: [] } : null, seconds: kept.seconds ? { ...kept.seconds, bars: [] } : null });

/** Whether a kept trade has the bars a card draws: minutes, and seconds for a short one when they were heard. */
export const hasBars = (kept: JournalKept | null | undefined): boolean => !!kept?.minutes?.bars.length;

const tagOf = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim().slice(0, OWN_TAG_LENGTH);
  return t && !/[<>]/.test(t) ? t : null;
};

const tagsOf = (v: unknown, known: readonly string[]): readonly string[] => {
  const out: string[] = [];
  let own = 0;
  for (const raw of list(v, 32)) {
    const t = tagOf(raw);
    if (!t || out.includes(t)) continue;
    if (!known.includes(t)) {
      if (own >= OWN_TAG_MOST) continue;
      own += 1;
    }
    out.push(t);
  }
  return out;
};

const memoOf = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim().slice(0, MEMO_LENGTH);
  return t || null;
};

/** A person's note, read back: only what reads, each part at most its length. */
export function parseNote(raw: unknown): JournalNote | null {
  const o = obj(raw);
  if (!o) return null;
  const rating = isNum(o.rating) && Number.isInteger(o.rating) && o.rating >= 1 && o.rating <= 5 ? o.rating : null;
  return {
    why: cleanNote(o.why),
    enter: tagsOf(o.enter, ENTER_TAGS),
    exit: tagsOf(o.exit, EXIT_TAGS),
    rating,
    memo: memoOf(o.memo),
    own: list(o.own, KEPT_MOST.own)
      .map(lineOf)
      .filter((l): l is DrawnLine => l !== null),
    at: isNum(o.at) ? o.at : 0,
  };
}

/** Whether a note says anything: an empty one is taken away rather than kept. */
export const noteSaysSomething = (note: JournalNote): boolean => !!(note.why || note.enter.length || note.exit.length || note.rating || note.memo || note.own.length);

/* ------------------------------------------------- the device's key -- */

/** The device's key: 32 random bytes, base64url. The server keeps only its hash. */
export const DEVICE_KEY = /^[A-Za-z0-9_-]{43}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** How long a device's key is taken after it was signed, and how far ahead of the server's clock the words may be. */
export const KEY_SIGNED_TTL_MS = 10 * 60_000;
export const KEY_SIGNED_AHEAD_MS = 2 * 60_000;
/** A device keeps the journal this long after its key was signed; then it asks for one signature again. */
export const KEY_DAYS = 365;

export type KeySigned = Readonly<{ host: string; address: string; keyId: string; signedAt: string }>;

/**
 * The words a wallet signs once on a device so the journal's notes and kept trades follow it to that device: the site,
 * the account, which key (the first 16 hex of its hash, so two devices are told apart), when — and that nothing else
 * happens. The server writes them again from the fields it is sent and takes the key only when the signature recovers
 * that account.
 */
export function keyMessageOf(s: KeySigned): string {
  return [
    `${s.host} wants this device to keep and read the trade journal of`,
    s.address.toLowerCase(),
    '',
    `Device key: ${s.keyId}`,
    `Signed at: ${s.signedAt}`,
    '',
    'This signature only opens your journal on this device. It is not a transaction: it moves no money, approves nothing and costs no gas.',
  ].join('\n');
}

/** Whether the words' moment is one the server takes now. */
export function keySignedFresh(signedAt: string, now: number): boolean {
  if (!ISO.test(signedAt)) return false;
  const at = Date.parse(signedAt);
  return Number.isFinite(at) && at <= now + KEY_SIGNED_AHEAD_MS && now - at <= KEY_SIGNED_TTL_MS;
}
