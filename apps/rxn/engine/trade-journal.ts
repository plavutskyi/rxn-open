/**
 * The trader journal: the person's own trades, rebuilt from their fills on Hyperliquid wherever they were
 * made, each with what the market showed at its entry, and the week's mirror over them. Every entry is `plan.ts`'s
 * (`planEntry`), every figure of the mirror its `weekMirror`; here only what an entry is rebuilt from, and how.
 *
 * - **Whose trades** (`ownTrades`): the trades the fills add up to (`journal.ts` `tradesOf`) whose opening fill the
 *   person placed — by hand, in RXN or any other app — not an algorithm, a bot or an agent (`receipt.ts` `ReceiptBy`),
 *   and that opened within what was read: a trade already open at the first fill read (`partial`) is not one. Each
 *   trade's result is after both fees and the funding of every hour it was open (`userFunding`, laid on the trades by
 *   market and the time each was open: `tradesOf`) — where those hours were read whole (`fundedTrades`); else after fees
 *   only, and not among the funded. Each payment lies on one trade or on none (`fundingLaid`), never on two.
 * - **The account's funding to read** (`ownFundingSpans`, `unreadParts`): only the hours the person's own trades were open,
 *   merged where close, less what was read before — and none of a market whose hours `userFunding` is not known to serve
 *   under the fills' name (`ownFundingKnown`).
 * - **What is not counted** (`tradesOutside`, `weekGap`): the trades that did not open within what was read — older than
 *   the reach, or before the oldest fill Hyperliquid served — and what of a week that leaves out, so the week says so.
 * - **The trend at an entry** (`trendAt`): each frame's candles that closed before it, the last `ENTRY.trendBars` of
 *   them, through `trend.ts` `trendFrames` — the same reading whatever else was read beside it.
 * - **The hour's funding** (`fundingAt`): the rate Hyperliquid settled at the end of the hour the entry fell in — what a
 *   position opened then paid, or was paid, first.
 * - **The news** (`newsAt`): up to `PLAN.news` headlines of RXN's archive published in the hour before the entry, the
 *   trade's own market first, then the newest.
 * - **The entry** (`rebuiltEntry`): `planEntry` from all of it, with the two checks the fills alone show — against the
 *   trend on all three frames, and a re-entry after the Guard (`trendCheck`, `reentryCheck`). An entry the device kept
 *   at the press, with its plan, stands for its trade instead (`journalOf`, `entriesOfTrades`); the person's own line is
 *   laid on either (`notedEntry`), kept by the trade — its market, side and opening moment, the same on every device
 *   whichever entry stands for it (`noteIdOf`, `notesOfTrades`).
 * - **What to read** (`candleSpans`, `fundingSpans`): the candles and the funding the entries need, as spans of time — merged where one
 *   more read would cost more than the rows between, none longer than Hyperliquid answers at once.
 *
 * A trend is what the price did, not a forecast. Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Bar, FundingRow } from "./backtest.ts";
import { parseDexFills } from "./dexes.ts";
import type { OwnFunding } from "./funding.ts";
import type { PerpFill } from "./info.ts";
import { fillRecordOf, tradesAndLoose, type JournalTrade } from "./journal-trades.ts";
import { entriesOfTrades, notedEntry, PLAN, planEntry, reentryCheck, trendCheck, weekBounds, weekMirror, type GuardExit, type Mirror, type PlanCheckCode, type PlanEntry } from "./plan.ts";
import type { DayOffset } from "./day-limit.ts";
import { receiptFillsOf, type ReceiptBy } from "./receipt.ts";
import { TREND_FRAME_MS, TREND_FRAMES, closedBars, trendFrames, type TrendBoard, type TrendFrame } from "./trend.ts";

const HOUR_MS = 3_600_000;

export const ENTRY = {
  /** Candles of each frame an entry's trend is read on: the last this many that closed before it. */
  trendBars: 120,
  /** The headlines of this long before an entry. */
  newsMs: HOUR_MS,
  /** The most candles one `candleSnapshot` answers, and one `fundingHistory` answers rows. */
  candlesMax: 5_000,
  fundingMax: 500,
  /**
   * Two spans this close are read as one: a read weighs 20 on Hyperliquid, and one more weighs 1 for each 60 candles (or
   * 20 rows of funding) it returns — so the gap is cheaper read through than asked for again.
   */
  joinCandles: 600,
  joinFunding: 200,
  /**
   * Two trades' hours are read as one `userFunding` while the hours between hold at most this many rows: a read weighs 20,
   * each 20 rows one more — so fewer rows between are cheaper read through than asked for again.
   */
  joinOwnFundingRows: 400,
  /** A span of the account's funding is read in pieces of about this many rows: fewer than the 500 a page holds. */
  ownFundingPieceRows: 450,
} as const;

/* ------------------------------------------------------------ the fills -- */

/** A fill of the account and who placed its order: the person (null), or RXN's Guard, an exit, an algorithm, an agent. */
export type JournalFill = Readonly<{ fill: PerpFill; by: ReceiptBy | null }>;

/**
 * `userFills` as the journal reads it: each perp fill of every dex (`dexes.ts` `parseDexFills`) with who placed it, read
 * from the same row (`receipt.ts` `receiptFillsOf`, `byOf` naming RXN's own tags) — so a fill and its author never part.
 * Null when the answer is not a list.
 */
export function journalFillsOf(body: unknown, owner: string, byOf?: (cloid: string | null, closes: boolean) => ReceiptBy | null): readonly JournalFill[] | null {
  if (!Array.isArray(body)) return null;
  const out: JournalFill[] = [];
  for (const raw of body) {
    const fill = parseDexFills([raw])?.[0];
    const receipt = receiptFillsOf([raw], owner, byOf)?.[0];
    if (fill && receipt) out.push({ fill, by: receipt.by });
  }
  return out;
}

/** Who opened a trade: an algorithm's, a bot's or an agent's opening is not the person's own. */
const NOT_OWN: ReadonlySet<ReceiptBy> = new Set<ReceiptBy>(["algo", "agent"]);

/** A trade's opening fill, by the id `journal.ts` gives a trade: its market and its first fill's trade id. */
const openingKey = (coin: string, tradeId: number, at: number) => `${coin}:${tradeId || at}`;

/** An own trade: what the fills add up to, and the fill that opened it. */
export type OwnTrade = Readonly<{ trade: JournalTrade; opening: PerpFill }>;

/** Every trade of the fills, each with its opening fill where it opened within them, and the funding laid on them. */
const sourcesOf = (subject: string, fills: readonly JournalFill[], funding: readonly OwnFunding[]) => [
  ...fills.map((f, i) => ({ id: `${subject}:${i}`, at: f.fill.time, perps: fillRecordOf(f.fill) })),
  ...funding.map((row, i) => ({ id: `${subject}:funding:${i}`, at: row.time, perps: { type: "funding" as const, coin: row.coin, usdc: row.usdc, size: row.size, rate: row.rate } })),
];

function allTrades(subject: string, fills: readonly JournalFill[], funding: readonly OwnFunding[]): readonly Readonly<{ trade: JournalTrade; first: JournalFill | null }>[] {
  const opening = new Map<string, JournalFill>();
  for (const f of fills) opening.set(openingKey(f.fill.coin, f.fill.tradeId, f.fill.time), f);
  return tradesAndLoose(sourcesOf(subject, fills, funding)).trades.map((trade) => ({ trade, first: trade.partial ? null : (opening.get(trade.id.replace(/:flip$/, "")) ?? null) }));
}

/**
 * Where the account's funding went: on the trades of the fills (the person's own or not), or on none — a position open
 * before its market's first fill read, an hour no trade held. The two add up to the whole (`total`), each payment once
 * however often it was read.
 */
export function fundingLaid(subject: string, fills: readonly JournalFill[], funding: readonly OwnFunding[]): Readonly<{ onTrades: number; loose: number; total: number }> {
  const { trades, loose } = tradesAndLoose(sourcesOf(subject, fills, funding));
  const once = new Map<string, number>();
  for (const row of funding) once.set(`${row.coin}:${row.time}`, row.usdc);
  return {
    onTrades: trades.reduce((sum, t) => sum + t.funding, 0),
    loose: loose.reduce((sum, e) => sum + e.perps.usdc, 0),
    total: [...once.values()].reduce((sum, usdc) => sum + usdc, 0),
  };
}

const othersOpened = (first: JournalFill | null) => first !== null && first.by !== null && NOT_OWN.has(first.by);

/**
 * The person's own trades among the fills, newest first: opened by their own order — not an algorithm's, a bot's or an
 * agent's — and from flat within what was read. `since` — opened at or after it. `funding` — the account's `userFunding`
 * over the same time: each trade's `funding` and `net` carry the hours it was open (none given — fees only).
 */
export function ownTrades(subject: string, fills: readonly JournalFill[], since: number = -Infinity, funding: readonly OwnFunding[] = []): readonly OwnTrade[] {
  const out: OwnTrade[] = [];
  for (const { trade, first } of allTrades(subject, fills, funding)) {
    if (!first || trade.openedAt < since || othersOpened(first)) continue;
    out.push({ trade, opening: first.fill });
  }
  return out.sort((a, b) => b.trade.openedAt - a.trade.openedAt);
}

/**
 * The trades the journal cannot count as the person's: not opened within what was read — already open at the oldest fill
 * Hyperliquid served (who opened them is not known), or opened before `since` by the person. An algorithm's, a bot's or
 * an agent's trade is never the person's, and is not among them.
 */
export function tradesOutside(subject: string, fills: readonly JournalFill[], since: number): readonly JournalTrade[] {
  return allTrades(subject, fills, [])
    .filter(({ trade, first }) => !othersOpened(first) && (first === null || trade.openedAt < since))
    .map(({ trade }) => trade);
}

/**
 * What the week's mirror leaves out: the trades closed in the week that it cannot count (`tradesOutside`), and — when
 * Hyperliquid served only its newest fills (`capped`) and the oldest of them (`readFrom`) is inside the week — the moment
 * before which the week's fills were not read at all (null — the week was read from its start).
 */
export type WeekGap = Readonly<{ trades: number; before: number | null }>;

export function weekGap(input: Readonly<{ outside: readonly JournalTrade[]; readFrom: number | null; capped: boolean; now: number; offset: DayOffset }>): WeekGap {
  const { since, until } = weekBounds(input.now, input.offset);
  const trades = input.outside.filter((t) => t.closedAt !== null && t.closedAt >= since && t.closedAt < until).length;
  const before = input.capped && input.readFrom !== null && input.readFrom > since ? input.readFrom : null;
  return { trades, before };
}

/* -------------------------------------------------------- the lines -- */

/** Where the person's line on a trade is kept: its market, side and opening moment — the fills say it the same on every device. */
export const noteIdOf = (trade: Pick<JournalTrade, "coin" | "side" | "openedAt">): string => `${trade.coin}:${trade.side}:${trade.openedAt}`;

/** A line found for a trade: the line, and the key it was kept under (the trade's own, or an entry's of the moment of the press). */
export type TradeNote = Readonly<{ note: string; key: string }>;

const NOTE_KEY = /^(.+):(long|short):(\d{1,16})$/;

/**
 * Each trade's line among the kept ones (`notes`, by key): kept by the trade itself (`noteIdOf`); else — a line written
 * on the entry the ticket kept at the press, under its moment — the one of its market and side nearest its opening
 * within `PLAN.matchMs`. Each line stands for one trade; a trade's own key always wins.
 */
export function notesOfTrades(trades: readonly JournalTrade[], notes: Readonly<Record<string, string>>): ReadonlyMap<string, TradeNote> {
  const out = new Map<string, TradeNote>();
  const used = new Set<string>();
  for (const trade of trades) {
    const key = noteIdOf(trade);
    const note = notes[key];
    if (note !== undefined) {
      out.set(trade.id, { note, key });
      used.add(key);
    }
  }
  const loose = Object.keys(notes)
    .filter((key) => !used.has(key))
    .flatMap((key) => {
      const m = NOTE_KEY.exec(key);
      return m ? [{ key, coin: m[1], side: m[2], at: Number(m[3]) }] : [];
    });
  for (const trade of [...trades].sort((a, b) => a.openedAt - b.openedAt)) {
    if (out.has(trade.id)) continue;
    let best: (typeof loose)[number] | null = null;
    for (const n of loose) {
      if (used.has(n.key) || n.coin !== trade.coin || n.side !== trade.side || Math.abs(n.at - trade.openedAt) > PLAN.matchMs) continue;
      if (!best || Math.abs(n.at - trade.openedAt) < Math.abs(best.at - trade.openedAt)) best = n;
    }
    if (best) {
      out.set(trade.id, { note: notes[best.key], key: best.key });
      used.add(best.key);
    }
  }
  return out;
}

/* ------------------------------------------------------ the market then -- */

/** Each frame's candles, oldest first, as Hyperliquid gave them (`backtest.ts` `candlesOf`): any span around the entries. */
export type FrameCandles = Readonly<Partial<Record<TrendFrame, readonly Bar[]>>>;

/** The trend at a moment past: each frame on its last `ENTRY.trendBars` candles closed before `at` (`trendFrames`). */
export function trendAt(candles: FrameCandles, at: number): TrendBoard {
  const read: Partial<Record<TrendFrame, readonly Bar[]>> = {};
  for (const frame of TREND_FRAMES) read[frame] = closedBars(candles[frame] ?? [], TREND_FRAME_MS[frame], at).slice(-ENTRY.trendBars);
  return trendFrames(read, at);
}

/** The hour's funding at an entry: the rate settled at the end of the hour it fell in; null — not read, or none yet. */
export function fundingAt(rows: readonly FundingRow[], at: number): number | null {
  const row = rows.find((r) => r.t > at && r.t <= at + HOUR_MS);
  return row ? row.rate : null;
}

/** A headline of RXN's archive as an entry keeps it: its id, when it was published, the market it is about. */
export type JournalHeadline = Readonly<{ id: string; at: number; market: string | null }>;

/** The ids of up to `PLAN.news` headlines of the hour before `at`: the trade's own market first, then the newest. */
export function newsAt(headlines: readonly JournalHeadline[], coin: string, at: number): readonly string[] {
  return headlines
    .filter((h) => h.at <= at && h.at > at - ENTRY.newsMs)
    .sort((a, b) => Number(b.market === coin) - Number(a.market === coin) || b.at - a.at)
    .slice(0, PLAN.news)
    .map((h) => h.id);
}

/** What the market showed around the entries, as read: each market's candles of every frame and its funding. */
export type JournalMarket = Readonly<{
  candles: Readonly<Record<string, FrameCandles>>;
  funding: Readonly<Record<string, readonly FundingRow[]>>;
  headlines: readonly JournalHeadline[];
}>;

/**
 * An own trade's entry rebuilt from what was read: its market, side and first fill, the trend on every frame, the
 * hour's funding, the hour's headlines, and the checks its fills show. No plan: a plan is only what the device kept.
 */
export function rebuiltEntry(own: OwnTrade, market: JournalMarket, exits: readonly GuardExit[] = []): PlanEntry {
  const { trade, opening } = own;
  const at = trade.openedAt;
  const board = trendAt(market.candles[trade.coin] ?? {}, at);
  const checks: PlanCheckCode[] = [];
  if (trendCheck(trade.side, board)) checks.push("AGAINST_TREND");
  if (reentryCheck(trade.coin, trade.side, exits.filter((e) => e.at < at), at)) checks.push("REENTRY_AFTER_GUARD");
  return planEntry({
    coin: trade.coin,
    side: trade.side,
    at,
    plan: null,
    price: opening.price,
    fundingHourly: fundingAt(market.funding[trade.coin] ?? [], at),
    board,
    news: newsAt(market.headlines, trade.coin, at),
    replay: null,
    checks,
  });
}

/**
 * A row of the journal: the trade, and its entry. `noteId` — where the person's line on it is written (`noteIdOf`);
 * `noteFrom` — the other key its line was found under (an entry's of the press), to be taken away when it is rewritten.
 */
export type JournalRow = Readonly<{ trade: JournalTrade; entry: PlanEntry; noteId: string; noteFrom: string | null }>;

/**
 * The journal: each own trade with its entry — the one the device kept at the press where there is one (`kept`, matched
 * by market, side and moment: `entriesOfTrades`), else rebuilt — and the person's own line on it (`notes`, by the trade:
 * `notesOfTrades`), whichever entry stands for it. Newest first.
 */
export function journalOf(input: Readonly<{ trades: readonly OwnTrade[]; market: JournalMarket; exits?: readonly GuardExit[]; kept?: readonly PlanEntry[]; notes?: Readonly<Record<string, string>> }>): readonly JournalRow[] {
  const trades = input.trades.map((t) => t.trade);
  const kept = entriesOfTrades(trades, input.kept ?? []);
  const notes = notesOfTrades(trades, input.notes ?? {});
  return input.trades.map((own) => {
    const entry = kept.get(own.trade.id) ?? rebuiltEntry(own, input.market, input.exits ?? []);
    const noteId = noteIdOf(own.trade);
    const note = notes.get(own.trade.id);
    return { trade: own.trade, entry: note === undefined ? entry : notedEntry(entry, note.note), noteId, noteFrom: note && note.key !== noteId ? note.key : null };
  });
}

/** The week in facts over the journal (`plan.ts` `weekMirror`): its rows' entries and trades, and the Guard's closes. */
export function journalMirror(rows: readonly JournalRow[], exits: readonly GuardExit[], now: number, offset: DayOffset): Mirror {
  return weekMirror({
    entries: rows.map((r) => r.entry),
    trades: rows.map((r) => r.trade),
    exits,
    now,
    offset,
  });
}

/** Whether the week's mirror counts a trade: closed in the week, or opened in it and still open (`weekMirror`). */
export function inWeek(trade: JournalTrade, week: Readonly<{ since: number; until: number }>): boolean {
  return trade.closedAt === null ? trade.openedAt >= week.since && trade.openedAt < week.until : trade.closedAt >= week.since && trade.closedAt < week.until;
}

/* ------------------------------------------------------- what to read -- */

export type Span = Readonly<{ from: number; to: number }>;

/** Spans of `[at − before, at + after]` for every moment, merged where they meet or lie within `join` of each other, each at most `longest`. */
function spansOf(ats: readonly number[], before: number, after: number, join: number, longest: number): readonly Span[] {
  const raw = [...ats].sort((a, b) => a - b).map((at) => ({ from: at - before, to: at + after }));
  const merged: { from: number; to: number }[] = [];
  for (const s of raw) {
    const last = merged.at(-1);
    if (last && s.from - last.to <= join && Math.max(last.to, s.to) - last.from <= longest) last.to = Math.max(last.to, s.to);
    else merged.push({ ...s });
  }
  return merged;
}

/** The spans of a frame's candles that read the trend at every moment of `ats` (`trendAt`). */
export function candleSpans(ats: readonly number[], frame: TrendFrame): readonly Span[] {
  const ms = TREND_FRAME_MS[frame];
  return spansOf(ats, (ENTRY.trendBars + 2) * ms, 0, ENTRY.joinCandles * ms, (ENTRY.candlesMax - 1) * ms);
}

/** The spans of a market's funding that hold the hour of every moment of `ats` (`fundingAt`). */
export function fundingSpans(ats: readonly number[]): readonly Span[] {
  return spansOf(ats, 0, HOUR_MS, ENTRY.joinFunding * HOUR_MS, (ENTRY.fundingMax - 1) * HOUR_MS);
}

/** Whether a span lies within what was read already. */
export const spanRead = (span: Span, read: readonly Span[]): boolean => read.some((r) => r.from <= span.from && r.to >= span.to);

/* ------------------------------------------------ the account's funding -- */

/**
 * The HIP-3 dexes whose markets' hours `userFunding` (asked without a `dex`) is shown live to give whole, under the names
 * their fills carry: on public accounts, an open position's funding since it opened, summed from `userFunding`, the same
 * to the cent as the dex's own account state says (`clearinghouseState` with `dex`, `cumFunding.sinceOpen`), and closed
 * trades with one row for every hour they were held, each at the market's own published rate (`fundingHistory`) — every
 * dex that traded when it was read. A market of any other dex — a new one, or one not read so — is not known: its trades
 * are after fees only and say the venue does not give its funding in full, never a result without its funding under the
 * words «after funding». A dex joins only on a read like those.
 */
export const HIP3_FUNDING_DEXES: ReadonlySet<string> = new Set(["xyz", "io", "para", "mkts"]);

/** A HIP-3 market's dex (`xyz` of `xyz:NVDA`); null for Hyperliquid's own perps. */
export const dexOf = (coin: string): string | null => (coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : null);

/** Whether `userFunding` is known to give a market's hours under the name its fills carry: Hyperliquid's own perps, and the HIP-3 dexes shown so (`HIP3_FUNDING_DEXES`). */
export const ownFundingKnown = (coin: string): boolean => {
  const dex = dexOf(coin);
  return dex === null || HIP3_FUNDING_DEXES.has(dex);
};

/** A payment lands within this long after its hour. */
export const FUNDING_PAID_WITHIN_MS = 60_000;

/**
 * Whether a span holds no hour mark — none from a minute before it opens to its end: a position held only within it is
 * never paid nor charged funding, so there is nothing to read for it.
 */
export const noHourMark = (span: Span): boolean => Math.floor(span.to / HOUR_MS) * HOUR_MS + FUNDING_PAID_WITHIN_MS < span.from;

/** Spans joined where they meet or overlap, oldest first. */
export function joinSpans(spans: readonly Span[]): readonly Span[] {
  const out: { from: number; to: number }[] = [];
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last && s.from <= last.to) last.to = Math.max(last.to, s.to);
    else out.push({ from: s.from, to: s.to });
  }
  return out;
}

/** Every trade of the fills — the person's, an algorithm's, a position open before the first fill read: what was held, and when. */
export function heldTrades(subject: string, fills: readonly JournalFill[]): readonly JournalTrade[] {
  return allTrades(subject, fills, []).map(({ trade }) => trade);
}

/**
 * The account's `userFunding` the trades stand on: each own trade's hours from its opening to its close — to `until`
 * at the latest, the moment its hours are settled — of the markets whose funding is known (`ownFundingKnown`). Two
 * spans are read as one only where the hours between hold fewer rows than one more read weighs (`ENTRY.joinOwnFundingRows`):
 * a row is one market held an hour, counted from what the fills show was held (`held`, `heldTrades`). A position held
 * for weeks beside the trades is never read past them. A span of more rows than a page is cut into pieces of about a
 * page (`ENTRY.ownFundingPieceRows`), so the newest hours can be read first.
 */
export function ownFundingSpans(own: readonly JournalTrade[], held: readonly JournalTrade[], until: number): readonly Span[] {
  const rowsIn = (from: number, to: number) =>
    held.reduce((sum, t) => sum + Math.max(0, Math.ceil((Math.min(to, t.closedAt ?? until) - Math.max(from, t.openedAt)) / HOUR_MS)), 0);
  const spans = own
    .filter((t) => ownFundingKnown(t.coin))
    .map((t) => ({ from: t.openedAt, to: Math.min(until, t.closedAt ?? until) }))
    .filter((s) => s.to > s.from);
  const joined: { from: number; to: number }[] = [];
  for (const s of spans.sort((a, b) => a.from - b.from)) {
    const last = joined.at(-1);
    if (last && (s.from <= last.to || rowsIn(last.to, s.from) <= ENTRY.joinOwnFundingRows)) last.to = Math.max(last.to, s.to);
    else joined.push({ ...s });
  }
  /* A span of more rows than a page holds is cut at the half hours into pieces of about a page each: the same reads as
     paging through it, but the newest can be read first. */
  const out: Span[] = [];
  for (const span of joined) {
    let from = span.from;
    while (rowsIn(from, span.to) > ENTRY.ownFundingPieceRows) {
      let end = Math.floor(from / HOUR_MS) * HOUR_MS + HOUR_MS + HOUR_MS / 2;
      while (end + HOUR_MS < span.to && rowsIn(from, end + HOUR_MS) <= ENTRY.ownFundingPieceRows) end += HOUR_MS;
      if (end >= span.to) break;
      out.push({ from, to: end });
      from = end;
    }
    out.push({ from, to: span.to });
  }
  return out;
}

/** The parts of `spans` that `read` does not hold: what is left to ask for. */
export function unreadParts(spans: readonly Span[], read: readonly Span[]): readonly Span[] {
  const held = joinSpans(read);
  const out: Span[] = [];
  for (const span of spans) {
    let from = span.from;
    for (const r of held) {
      if (r.to < from || r.from > span.to) continue;
      if (r.from > from) out.push({ from, to: r.from });
      from = Math.max(from, r.to);
      if (from >= span.to) break;
    }
    if (from < span.to) out.push({ from, to: span.to });
  }
  return out;
}

/**
 * Whether every hour of a trade's funding was read: a market whose funding `userFunding` gives under its fills' name
 * (`ownFundingKnown`), and its hours — from its opening to its close, or to `until` while open — within what was read.
 * A trade that held no hour mark (`noHourMark`) paid none: its funding is known without a read.
 */
export function tradeFundingRead(trade: Readonly<{ coin: string; openedAt: number; closedAt: number | null }>, read: readonly Span[], until: number): boolean {
  const to = Math.max(trade.openedAt, trade.closedAt ?? until);
  if (!ownFundingKnown(trade.coin)) return false;
  return noHourMark({ from: trade.openedAt, to }) || joinSpans(read).some((r) => r.from <= trade.openedAt && r.to >= to);
}

/**
 * The trades with their funding only where it was read whole: a trade of a known market (`ownFundingKnown`) whose every
 * hour — from its opening to its close, or to `until` while open — lies within what was read carries its funding and is
 * among `funded` (`tradeFundingRead`); any other is after fees only (`funding` 0, `net` without it) and not among them,
 * so the page says «before funding», never a part of its funding as if it were all of it.
 */
export function fundedTrades(own: readonly OwnTrade[], read: readonly Span[], until: number): Readonly<{ own: readonly OwnTrade[]; funded: ReadonlySet<string> }> {
  const funded = new Set<string>();
  const out = own.map((o) => {
    const { trade } = o;
    if (tradeFundingRead(trade, read, until)) {
      funded.add(trade.id);
      return o;
    }
    return trade.funding === 0 ? o : { ...o, trade: { ...trade, funding: 0, net: trade.closedPnl - trade.feeHyperliquid - trade.feeRyntra } };
  });
  return { own: out, funded };
}
