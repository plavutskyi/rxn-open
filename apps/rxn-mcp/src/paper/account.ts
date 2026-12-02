/**
 * The paper account an agent trades on with `--paper`: RXN Practice, run by this server instead of a browser. Imaginary
 * dollars on Hyperliquid's live prices, by Practice's own rules and its own code — the practice book
 * (`apps/rxn/lib/practice/book.ts`, the core's paper executor behind it), its rules (`rules.ts`), its orders
 * (`drafts.ts`), its journal (`ledger.ts`), its Guard's place (`guard.ts`) and the account around the books
 * (`account.ts`: the figures, what a book stands on, one cross position, the checks before an order, the journal's lines)
 * — the same modules the page's practice runs on. Nothing here fills, prices, charges or liquidates: the books do.
 *
 * - **Never live.** Nothing here signs, holds a key or reaches `/exchange`: it reads Hyperliquid's public prices (`/info`)
 *   and keeps the account in one file on the agent's machine (`PaperFile`). The file says it is paper; no live tool reads it.
 * - **One server keeps the file.** A lock beside it names the process that keeps the account; another server on the same
 *   file only reads it, and says so, until the first is gone. A file that is not a whole paper account is never read nor
 *   overwritten.
 * - **The Guard** stands on every paper position, as on a live one the agent opens: a stop on the book where Practice's
 *   Guard stands (`practiceGuardAt`), moved with the position. The agent cannot cancel it.
 * - **Time is Hyperliquid's candles.** A book is played Hyperliquid's closed minute candles whole (hours, past what
 *   Hyperliquid keeps) — a read never moves it on, so a wick inside any minute reaches the stops, the Guard and the
 *   liquidation however often the agent asks. An action plays the minute in progress up to now, then the price now, and
 *   fills at it; when that minute closes, what its candle says happened after the action plays too.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { marketsBody, parseDexMarkets, type DexMarket, type PerpDex } from '../../../rxn/engine/dexes.ts';
import type { PerpAccount, PerpPosition } from '../../../rxn/engine/info.ts';
import { instrumentOf, parseCandles } from '../../../rxn/lib/chart/hyperliquid.ts';
import { accountOf, crossElsewhere as crossOf, entryValue, journalLine, keptCloseLine, marginShort, reconcileBooks, standOf as standingOf, underMinimum, waitingMarginOf } from '../../../rxn/lib/practice/account.ts';
import type { BookNote, BookSnapshot, PracticeBook } from '../../../rxn/lib/practice/book.ts';
import { cancelDraft, closeDraft, entryDraft, exitsDraft, lotSize, marketLimit, modifyDraft, type EntryOrder, type Side } from '../../../rxn/lib/practice/drafts.ts';
import { practiceGuardAt } from '../../../rxn/lib/practice/guard.ts';
import { appendLedger, emptyStored, LEDGER_KEPT, parseStored, totalsOf, type LedgerEntry, type Stored } from '../../../rxn/lib/practice/ledger.ts';
import { marketSlippageBps, MIN_ORDER_USD, PRACTICE_LATENCY_MS, PRACTICE_SLIPPAGE_BPS, practiceOpens, practiceRules, plain, type MarginMode } from '../../../rxn/lib/practice/rules.ts';
import type { PaperAnswer, PaperRefusal, PaperRules, PaperState } from '../../../rxn/lib/practice/types.ts';
import type { DepthBook } from '../../../rxn/lib/trading/tools/quote.ts';
import { WeightSpentError, type Hl, type Network } from '../hl.ts';
import { ToolError } from '../protocol.ts';
import { depthOf } from '../tools/read.ts';

/** What a paper account file says it is: a practice account, never anything live. */
export const PAPER_KIND = 'rxn-paper';

/** The minute an action fell in: the range of it already played to the book. */
type Minute = Readonly<{ t: number; h: number; l: number }>;

/** The file the account lives in on the agent's machine. */
export type PaperFile = Readonly<{
  kind: typeof PAPER_KIND;
  v: 1;
  /** Practice: imaginary money. Nothing live reads this file or counts what is in it. */
  practice: true;
  network: Network;
  /** The account as RXN Practice keeps it in a browser (`ledger.ts`): the start, the journal, each market's book. */
  account: Stored;
  /** Where each market's Guard stands: its stop on the book, told apart from the agent's own. */
  guards: Readonly<Record<string, string>>;
  /** The minute each market's last action fell in, and the range of it played then. */
  minutes?: Readonly<Record<string, Minute>>;
}>;

/** Hyperliquid's own perps: the dex Practice trades (`practiceOpens`). */
const MAIN: PerpDex = { index: 0, name: '', fullName: '', deployer: null, oracleUpdater: null, feeRecipient: null, oiCaps: {} };
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
/** Minute candles Hyperliquid keeps: farther back, the time away is played in hours — as Practice plays it. */
const MINUTES_KEPT = 4_900;
/** Candles one read gives at most. */
const CANDLES_A_READ = 5_000;

export const HIP3_WORDS = 'Paper trades Hyperliquid’s own perps (BTC, ETH, SOL, …), as RXN Practice does; HIP-3 markets such as xyz:TSLA are not on paper yet.';

/** The paper account's refusals, in words. */
export const REFUSED: Readonly<Record<PaperRefusal, string>> = {
  not_practice: 'Not a paper order.',
  other_instrument: 'That order is for another market.',
  not_offered: 'Paper does not take this order.',
  no_price: 'No price for this market yet; try again in a moment.',
  insufficient_margin: 'Not enough free margin on the paper account.',
  leverage_above_max: 'Above the leverage RXN allows on this market.',
  no_position: 'No paper position on this market.',
  no_order: 'No such paper order.',
};

export type Fresh = Readonly<{ market: DexMarket; depth: DepthBook | null; mid: number; mark: number | null }>;

type Entry = {
  readonly coin: string;
  readonly book: PracticeBook;
  market: DexMarket;
  /** Trades already in the journal, by the book's generation. */
  readonly seen: Set<string>;
  /** The Guard's trigger, what of the position it was placed for, and its line now. */
  guard: string | null;
  guardFor: string;
  guardLine: string | null;
  /** A balance the book could not be made again on: not tried again until the account moves. */
  refused: number | null;
};

export type PaperOrder = Readonly<{
  side: Side;
  kind: 'market' | 'limit' | 'stop';
  size: string;
  price: string | null;
  trigger: string | null;
  tp: string | null;
  sl: string | null;
  leverage: number;
  margin: MarginMode;
}>;

/**
 * What an action on the paper account did: refused in words, or what filled and rests — and, if the file could not be
 * written after it, why: what filled stands either way, and is never to be sent again.
 */
export type Outcome = Readonly<{ ok: boolean; refused: string | null; trades: readonly LedgerEntry[]; resting: readonly PaperOrderView[]; fileProblem: string | null }>;

export type PaperOrderView = Readonly<{
  oid: number;
  coin: string;
  kind: string;
  side: 'long' | 'short';
  price: number | null;
  trigger: number | null;
  size: number | null;
  tp: number | null;
  sl: number | null;
  reduceOnly: boolean;
  guard: boolean;
  /** The line's id on the book — never shown: the agent names an order by its oid. */
  line: string;
  group: string;
  entry: boolean;
}>;

const r8 = (n: number) => Math.round(n * 1e8) / 1e8;
const abs = (size: string) => size.replace(/^-/, '');
const closing = (size: string): Side => (size.startsWith('-') ? 'buy' : 'sell');
const still = (price: string) => ({ o: price, h: price, l: price, c: price });
const num = (value: string | null | undefined): number | null => (value === null || value === undefined || value === '' ? null : Number(value));
/** A line's id in its executor, as a trade names it: the page's id without the book's generation before it (`book.ts`). */
const local = (line: string) => line.slice(line.indexOf('~') + 1);
const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** An order's number for the agent: the same for the same order, whatever the book renamed it to between calls. */
export function paperOid(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}

const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;
const PRICE = /^\d{1,15}(\.\d{1,18})?$/;

/** The default file of a network's paper account, under the person's home (beside the agent key `connect` makes), in this system's own separators. */
export const paperFileIn = (home: string, network: Network) => join(home, '.rxn', `${network === 'testnet' ? 'paper-testnet' : 'paper'}.json`);

/* ------------------------------------------------------------ the file -- */

/**
 * The account in a file, read back defensively: no file — a new account of $10 000; the journal and books as Practice
 * reads its own (`parseStored`). A file that is not a paper account of this network, or one whose account does not read
 * back whole, is refused — never started over, never overwritten.
 */
export function readPaperFile(file: string | null, network: Network, now: number): Readonly<{ stored: Stored; guards: Record<string, string>; minutes: Record<string, Minute> }> {
  const fresh = { stored: emptyStored(now, true), guards: {}, minutes: {} };
  if (!file) return fresh;
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') return fresh;
    throw new Error(`the paper account ${file} cannot be read: ${(error as Error).message}`);
  }
  const away = 'move it away, or name another file in RXN_MCP_PAPER_FILE';
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new Error(`${file} is not a paper account (not JSON): ${away}.`);
  }
  const r = record(raw);
  if (!r || r.kind !== PAPER_KIND || r.practice !== true) throw new Error(`${file} is not a paper account: ${away}.`);
  if (r.network !== network) throw new Error(`${file} is a paper account on ${String(r.network)}: run with${r.network === 'testnet' ? '' : 'out'} --testnet, or name another file in RXN_MCP_PAPER_FILE.`);
  /* The account must read back whole: a journal line, a book or the sums carried that do not are a damaged account, not a new one. */
  const a = record(r.account);
  const c = record(a?.carried);
  const damaged = (what: string) => new Error(`${file} is a damaged paper account (${what}): it is not read and never overwritten — ${away}.`);
  if (!a || a.v !== 1 || typeof a.start !== 'number' || !Array.isArray(a.ledger) || !record(a.books)) throw damaged('no account in it');
  if (!c || !['realised', 'fees', 'funding', 'liquidations', 'trades'].every((k) => typeof c[k] === 'number' && Number.isFinite(c[k]))) throw damaged('its carried sums');
  const stored = parseStored(JSON.stringify(a), now);
  if (stored.start !== a.start) throw damaged('its start');
  const lines = Math.min(a.ledger.length, LEDGER_KEPT);
  if (stored.ledger.length !== lines) throw damaged(`${lines - stored.ledger.length} journal line(s) unreadable`);
  const books = Object.keys(record(a.books)!);
  if (Object.keys(stored.books).length !== books.length) throw damaged(`${books.length - Object.keys(stored.books).length} market(s) unreadable`);
  const guards: Record<string, string> = {};
  for (const [coin, trigger] of Object.entries(record(r.guards) ?? {})) if (COIN.test(coin) && typeof trigger === 'string' && PRICE.test(trigger)) guards[coin] = trigger;
  const minutes: Record<string, Minute> = {};
  for (const [coin, m] of Object.entries(record(r.minutes) ?? {})) {
    const v = record(m);
    if (COIN.test(coin) && v && [v.t, v.h, v.l].every((x) => typeof x === 'number' && Number.isFinite(x))) minutes[coin] = { t: v.t as number, h: v.h as number, l: v.l as number };
  }
  return { stored: { ...stored, on: true }, guards, minutes };
}

/** The account into its file: whole or not at all (a file beside it, then renamed), readable by the person's user only. */
export function writePaperFile(path: string, network: Network, account: Stored, guards: Readonly<Record<string, string>>, minutes: Readonly<Record<string, Minute>> = {}): void {
  const file: PaperFile = { kind: PAPER_KIND, v: 1, practice: true, network, account, guards, minutes };
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(file, null, 1)}\n`, { mode: 0o600 });
  renameSync(temp, path);
}

/* ------------------------------------------------------------ the lock -- */

/** Who keeps a paper account: a process on this machine, and the one account in it. */
export type PaperLock = Readonly<{ pid: number; token: string; at: number }>;

const lockOf = (file: string) => `${file}.lock`;
/** Locks this process holds, by file — let go when it ends. */
const HELD = new Map<string, string>();
let letGoOnExit = false;

function readLock(path: string): PaperLock | null {
  try {
    const r = record(JSON.parse(readFileSync(path, 'utf8')));
    return r && typeof r.pid === 'number' && typeof r.token === 'string' ? { pid: r.pid, token: r.token, at: Number(r.at) || 0 } : null;
  } catch {
    return null;
  }
}

function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as { code?: string }).code === 'EPERM';
  }
}

/** Who keeps the paper account in `file` now, other than `token`: a process still running — or null. */
export function paperHolder(file: string, token = ''): PaperLock | null {
  const lock = readLock(lockOf(file));
  if (!lock || lock.token === token) return null;
  /* In this process: only an account that still holds it. */
  if (lock.pid === process.pid) return HELD.get(file) === lock.token ? lock : null;
  return running(lock.pid) ? lock : null;
}

/** Takes the lock of `file` for `token`: null — taken (or ours already); else who keeps it. A lock no running process holds is taken over. */
export function takePaperLock(file: string, token: string): PaperLock | null {
  const path = lockOf(file);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(path, JSON.stringify({ pid: process.pid, token, at: Date.now() }), { flag: 'wx', mode: 0o600 });
      HELD.set(file, token);
      if (!letGoOnExit) {
        letGoOnExit = true;
        process.once('exit', () => {
          for (const [held, own] of HELD) letGoPaperLock(held, own);
        });
      }
      return null;
    } catch (error) {
      if ((error as { code?: string }).code !== 'EEXIST') throw error;
    }
    if (readLock(path)?.token === token) return (HELD.set(file, token), null);
    const holder = paperHolder(file, token);
    if (holder) return holder;
    try {
      unlinkSync(path);
    } catch {
      /* Another server took it over in between: the next attempt says who. */
    }
  }
  return readLock(path) ?? { pid: 0, token: '', at: 0 };
}

/** Lets the lock go — only if it is still `token`'s. */
export function letGoPaperLock(file: string, token: string): void {
  if (readLock(lockOf(file))?.token === token) {
    try {
      unlinkSync(lockOf(file));
    } catch {
      /* Already gone. */
    }
  }
  if (HELD.get(file) === token) HELD.delete(file);
}

const heldWords = (file: string, holder: PaperLock) =>
  `The paper account ${file} is kept by another RXN server on this computer (process ${holder.pid}): this one only reads it. Close that one, or name another file in RXN_MCP_PAPER_FILE, and ask again.`;

/* --------------------------------------------------------- the account -- */

export type PaperOptions = Readonly<{ hl: Hl; network: Network; now: () => number; file: string | null }>;

/**
 * The practice book's module, loaded on a paper order's first need: the book runs on the chart core's paper executor, so
 * a server whose tree has no chart core still starts and reads — only its paper tools then answer with an error.
 */
let bookModule: Promise<typeof import('../../../rxn/lib/practice/book.ts')> | null = null;
const practiceBook = () => (bookModule ??= import('../../../rxn/lib/practice/book.ts'));

export function createPaperAccount(options: PaperOptions) {
  const { hl, now, network } = options;
  const file = options.file;
  const token = randomUUID();
  let stored: Stored;
  /** Books kept in the file that are not made again yet. */
  let waiting: Record<string, BookSnapshot>;
  let keptGuards: Record<string, string>;
  let minutes: Record<string, Minute>;
  const entries = new Map<string, Entry>();
  const load = () => {
    const loaded = readPaperFile(file, network, now());
    stored = loaded.stored;
    waiting = { ...stored.books };
    keptGuards = { ...loaded.guards };
    minutes = { ...loaded.minutes };
  };
  load();
  /** Who else keeps the file; null — this server does (or there is no file). */
  let holder: PaperLock | null = file ? takePaperLock(file, token) : null;
  /** What the account has to tell the agent: a liquidation, the Guard's close, an order a new balance could not keep. */
  let notes: string[] = [];
  /** The product's own refusal, in its words: a book's refusal code says less. */
  let said: string | null = null;
  /** The journal's new lines while an action runs: what it did. */
  let capturing: LedgerEntry[] | null = null;

  /* ------------------------------------------------------- the account -- */

  const totals = () => totalsOf(stored.start, stored.ledger, stored.carried);
  const waitingMargin = (except: string | null) => waitingMarginOf(waiting, (coin) => entries.has(coin), except);
  const standOf = (coin: string, cash = totals().cash) => standingOf(coin, cash, entries.values(), waitingMargin(coin));
  const crossElsewhere = (coin: string) => crossOf(coin, entries.values(), waiting);
  const summary = () => {
    const t = totals();
    return { ...accountOf({ start: stored.start, ledger: stored.ledger, carried: stored.carried, entries: entries.values(), waitingMargin: waitingMargin(null) }), realised: t.realised, since: stored.since };
  };

  /** The rules a book trades by: the order's leverage and margin while it is flat, the position's while it holds one. */
  function rulesFor(market: DexMarket, book: PracticeBook | null, start: number, want?: Readonly<{ leverage: number; margin: MarginMode }>): PaperRules {
    const held = book?.state().position?.leverage ?? null;
    const margin: MarginMode = book && !book.flat ? book.rulesNow.margin : (want?.margin ?? book?.rulesNow.margin ?? 'isolated');
    const leverage = held !== null ? Math.max(1, Math.round(held)) : (want?.leverage ?? Number(book?.rulesNow.leverage ?? 1));
    return practiceRules({ coin: market.coin, marketMax: market.maxLeverage, onlyIsolated: market.isolatedOnly, leverage, margin, funding: market.fundingHourly, start, slippageBps: PRACTICE_SLIPPAGE_BPS });
  }

  const say = (words: string, reason: PaperRefusal): PaperRefusal => ((said = words), reason);

  /** The product's own checks before a draft reaches a book — Practice's (`account.ts`), in its order, with an agent's words. */
  function precheck(draft: Parameters<PracticeBook['take']>[0], book: PracticeBook): PaperRefusal | null {
    const coin = book.instrument.id;
    if (!practiceOpens(coin)) return say(HIP3_WORDS, 'not_offered');
    const value = entryValue(draft, book);
    if (value === null) return null;
    if (underMinimum(value)) return say(`Under Hyperliquid’s $${MIN_ORDER_USD} minimum order.`, 'not_offered');
    const other = book.rulesNow.margin === 'cross' ? crossElsewhere(coin) : null;
    if (other) return say(`Paper holds one cross position at a time, as RXN Practice does, and ${other} holds it: use isolated margin, or close ${other} first.`, 'not_offered');
    return marginShort(draft, book, summary()) ? say(REFUSED.insufficient_margin, 'insufficient_margin') : null;
  }

  function onNote(note: BookNote): void {
    if (note.kind === 'unfilled') notes.push(`${note.coin}: the market order did not fill within its bound on the first price after it, and was cancelled (immediate-or-cancel).`);
    if (note.kind === 'dropped') notes.push(`${note.coin}: ${note.count} order(s) could not be kept on the paper balance as it is now, and were cancelled.`);
  }

  /** The book's new trades into the journal — once each, whatever generation of the book made them (`journalLine`). */
  function journal(e: Entry): void {
    const added: LedgerEntry[] = [];
    const guardLine = e.guard ? guardOf(e.book.state(), e.guard) : null;
    for (const t of e.book.state().trades) {
      const { key, entry } = journalLine(e.coin, e.book, t);
      if (e.seen.has(key)) continue;
      e.seen.add(key);
      added.push(entry);
      if (entry.what === 'liquidation') notes.push(`${e.coin}: the paper position was liquidated at ${t.price}.`);
      if (entry.what === 'rejected') notes.push(`${e.coin}: an order reached its price and was turned away there — the paper balance could not back it.`);
      if (entry.what === 'stop_loss' && t.order !== null && [guardLine?.line, e.guardLine].some((line) => line && local(line) === t.order)) notes.push(`${e.coin}: RXN’s Guard closed the paper position at ${t.price}, ahead of its liquidation.`);
    }
    if (added.length === 0) return;
    const next = appendLedger(stored.ledger, stored.carried, added);
    stored = { ...stored, ledger: next.ledger, carried: next.carried };
    capturing?.push(...added);
  }

  /** Every book on what it stands on (`reconcileBooks`). */
  function reconcile(): void {
    reconcileBooks(entries.values(), {
      cash: () => totals().cash,
      stand: (coin, cash) => standOf(coin, cash),
      moved: (e) => journal(e as Entry),
      refused: (e) => notes.push(`${e.coin}: the paper balance can no longer back this position as it is; close it or add nothing more.`),
    });
  }

  /* ---------------------------------------------------------- the Guard -- */

  /** The Guard's line on a book: a stop alone in its group, at the Guard's trigger. */
  function guardOf(state: PaperState, trigger: string): Readonly<{ line: string }> | null {
    const line = state.lines.find((l) => l.role === 'stop_loss' && l.leg > 0 && l.trigger === trigger && !state.lines.some((x) => x !== l && x.intent_id === l.intent_id));
    return line ? { line: line.id } : null;
  }

  /** The Guard where it belongs on the book's position: placed, moved with the position, gone with it. */
  function keepGuard(e: Entry): void {
    const st = e.book.state();
    const p = st.position;
    if (!p || e.book.pending) {
      if (!p) [e.guard, e.guardFor, e.guardLine] = [null, '', null];
      return;
    }
    const line = e.guard ? guardOf(st, e.guard) : null;
    /* A book made again names its lines anew: the Guard's line is read again each time. */
    if (line) e.guardLine = line.line;
    const of = `${p.size}|${p.entry}|${p.liquidation}`;
    if (line && of === e.guardFor) return;
    e.guardFor = of;
    const at = practiceGuardAt({ side: p.size.startsWith('-') ? 'short' : 'long', entry: Number(p.entry), liquidation: num(p.liquidation), szDecimals: e.market.szDecimals });
    if (at === null) {
      if (line) e.book.take(cancelDraft(e.coin, line.line));
      [e.guard, e.guardLine] = [null, null];
      return;
    }
    const trigger = plain(at, 10);
    if (line && e.guard === trigger) return;
    const draft = line ? modifyDraft(e.coin, line.line, { trigger }) : exitsDraft(e.coin, closing(p.size), null, trigger, 'mark');
    if (draft && e.book.take(draft).ok) {
      e.guard = trigger;
      e.guardLine = guardOf(e.book.state(), trigger)?.line ?? null;
    }
  }

  /* ------------------------------------------------------------ prices -- */

  /** Hyperliquid's own perps with their marks, funding and limits now (one read, shared a few seconds). */
  async function mainMarkets(): Promise<readonly DexMarket[]> {
    const markets = parseDexMarkets(await hl.info(marketsBody(MAIN)), MAIN);
    if (!markets) throw new ToolError('Hyperliquid did not answer with its markets; try again in a moment.');
    return markets;
  }

  function marketIn(markets: readonly DexMarket[], coin: string): DexMarket {
    if (!practiceOpens(coin)) throw new ToolError(HIP3_WORDS);
    const market = markets.find((m) => m.coin === coin) ?? markets.find((m) => m.coin.toLowerCase() === coin.toLowerCase());
    if (!market) throw new ToolError(`No market "${coin}" among Hyperliquid’s own perps on ${network}. Use list_markets to find its name.`);
    return market;
  }

  /** A market's price now: the book's middle (else its list's), and the mark beside it. */
  async function freshOf(market: DexMarket): Promise<Fresh> {
    const depth = await depthOf(hl, market.coin);
    const [bid, ask] = [depth?.bids[0]?.price ?? null, depth?.asks[0]?.price ?? null];
    const mid = bid !== null && ask !== null ? (bid + ask) / 2 : (market.mid ?? market.mark);
    if (!mid || !(mid > 0)) throw new ToolError(`No price for ${market.coin} now; try again in a moment.`);
    return { market, depth, mid, mark: market.mark };
  }

  /** What of the minute `at` falls in has been played: widened by a range played in it. */
  function played(coin: string, at: number, low: number, high: number): void {
    const t = Math.floor(at / MINUTE_MS) * MINUTE_MS;
    const m = minutes[coin];
    minutes[coin] = m && m.t === t ? { t, h: Math.max(m.h, high), l: Math.min(m.l, low) } : { t, h: high, l: low };
  }

  /** The price now on a book: a still bar of the middle, with the mark — a moment after the newest price it has. */
  function tick(e: Entry, f: Fresh, after = 0): void {
    const at = Math.max(now(), (e.book.last?.at ?? 0) + 1 + after);
    const px = plain(f.mid, 10);
    e.book.push({ at, bar: still(px), prices: f.mark ? { mark: plain(f.mark, 10), mid: px } : { mid: px } });
    played(e.coin, at, f.mid, f.mid);
  }

  /** An order or a close just taken: the prices after its latency, so it fills (or, at the market, is cancelled) now. */
  function settle(e: Entry, f: Fresh): void {
    tick(e, f, PRACTICE_LATENCY_MS);
    tick(e, f, PRACTICE_LATENCY_MS);
    journal(e);
    keepGuard(e);
  }

  /**
   * The part of a candle a book has not been played: the whole candle when it began after the book's newest price; the
   * minute an action fell in, from the price then — with the high and the low its candle reached past what was played
   * before the action (a new extreme can only have come after it); without that, its close (Practice's own rule).
   */
  function rest(e: Entry, b: Readonly<{ t: number; o: string; h: string; l: string; c: string }>, period: number) {
    const last = e.book.last!;
    if (b.t >= last.at) return { o: b.o, h: b.h, l: b.l, c: b.c };
    const m = minutes[e.coin];
    if (period !== MINUTE_MS || !m || m.t !== b.t) return still(b.c);
    const [o, c] = [Number(last.price), Number(b.c)];
    return { o: last.price, h: Number(b.h) > m.h ? b.h : plain(Math.max(o, c), 10), l: Number(b.l) < m.l ? b.l : plain(Math.min(o, c), 10), c: b.c };
  }

  /**
   * A book played Hyperliquid's candles from its newest price to `to`: every closed one whole — minutes, or hours first
   * when it was away longer than Hyperliquid keeps minutes — and, for an action (`open`), the minute in progress up to now.
   * A read never moves a book past a closed minute: what a minute's high and low reached plays whenever it is read.
   */
  async function catchUp(e: Entry, to: number, open: boolean): Promise<void> {
    for (let round = 0; round < 2; round += 1) {
      const last = e.book.last;
      if (!last || e.book.flat) return;
      const minutesNow = to - last.at <= MINUTES_KEPT * MINUTE_MS;
      const period = minutesNow ? MINUTE_MS : HOUR_MS;
      const closed = (Math.floor(last.at / period) + 1) * period <= to;
      if (!closed && !(open && minutesNow)) return;
      let body: unknown;
      try {
        body = await hl.info({ type: 'candleSnapshot', req: { coin: e.coin, interval: minutesNow ? '1m' : '1h', startTime: Math.max(last.at - period, to - CANDLES_A_READ * period), endTime: to } });
      } catch (error) {
        /* A spent budget is said, and nothing has moved: the next call plays the same time. Silence is a gap, as Practice takes it. */
        if (error instanceof WeightSpentError) throw error;
        return;
      }
      for (const b of parseCandles(body)) {
        const end = b.t + period;
        const at = e.book.last!.at;
        if (end <= at) continue;
        if (end > to) {
          /* The minute in progress, for an action: what it has done so far, up to now. */
          if (open && minutesNow) {
            const bar = rest(e, b, period);
            const when = Math.max(to, at + 1);
            e.book.push({ at: when, bar });
            played(e.coin, when, Number(b.l), Number(b.h));
            journal(e);
            keepGuard(e);
          }
          break;
        }
        e.book.push({ at: end, bar: rest(e, b, period) });
        if (minutes[e.coin] && minutes[e.coin]!.t < end) delete minutes[e.coin];
        journal(e);
        keepGuard(e);
        if (e.book.flat) return;
      }
      if (minutesNow) return;
    }
  }

  /** A market's book: made on first need — and, kept in the file, made again on the balance it stands on now. */
  async function ensure(market: DexMarket): Promise<Entry> {
    const { PracticeBook: Book } = await practiceBook();
    const coin = market.coin;
    const known = entries.get(coin);
    if (known) return known;
    const instrument = instrumentOf({ coin, szDecimals: market.szDecimals, symbol: market.symbol }, market.mid ?? market.mark);
    const kept = waiting[coin];
    const stand = standOf(coin);
    const book = new Book({ instrument, rules: rulesFor(market, null, stand, kept ? { leverage: 1, margin: kept.margin } : undefined), mode: 'live', precheck, onNote });
    const e: Entry = { coin, book, market, seen: new Set(), guard: null, guardFor: '', guardLine: null, refused: null };
    entries.set(coin, e);
    if (kept) {
      delete waiting[coin];
      if (book.rebase(stand, kept)) {
        e.guard = keptGuards[coin] ?? null;
        e.guardLine = e.guard ? (guardOf(book.state(), e.guard)?.line ?? null) : null;
        journal(e);
      } else {
        /* A kept position the account no longer backs (a file changed by hand): closed at its kept price, as Practice closes one. */
        const line = keptCloseLine(coin, kept, stand);
        if (line) {
          const next = appendLedger(stored.ledger, stored.carried, [line]);
          stored = { ...stored, ledger: next.ledger, carried: next.carried };
        }
        notes.push(`${coin}: the kept paper position could not stand on the paper balance and was closed at its last kept price.`);
      }
    }
    return e;
  }

  /* -------------------------------------------------------------- file -- */

  /** The account into its file — only while this server keeps it. What it could not write is said, never thrown: a fill already made stands. */
  function save(): string | null {
    const books: Record<string, BookSnapshot> = { ...waiting };
    const guards: Record<string, string> = {};
    for (const coin of Object.keys(waiting)) if (keptGuards[coin]) guards[coin] = keptGuards[coin]!;
    for (const e of entries.values()) {
      const snap = e.book.snapshot();
      if (snap) books[e.coin] = snap;
      else delete books[e.coin];
      if (snap && e.guard) guards[e.coin] = e.guard;
    }
    stored = { ...stored, on: true, books };
    keptGuards = guards;
    if (!file) return null;
    if (readLock(lockOf(file))?.token !== token) {
      holder = paperHolder(file, token) ?? readLock(lockOf(file)) ?? { pid: 0, token: '', at: 0 };
      const words = `${heldWords(file, holder)} What this call did is not written to the file.`;
      notes.push(words);
      return words;
    }
    try {
      writePaperFile(file, network, stored, guards, minutes);
      return null;
    } catch (error) {
      const words = `The paper account could not be written to ${file} (${error instanceof Error ? error.message : 'unknown'}). What this call did stands in this server and is written at its next call — do not send it again.`;
      notes.push(words);
      return words;
    }
  }

  /** Reread from the file: when this server takes the file over from another. */
  function reload(): void {
    for (const e of entries.values()) e.book.dispose();
    entries.clear();
    load();
  }

  /* ------------------------------------------------------------- views -- */

  function ordersOf(e: Entry): PaperOrderView[] {
    const st = e.book.state();
    const guard = e.guard ? guardOf(st, e.guard) : null;
    const out: PaperOrderView[] = [];
    const groups = new Map<string, typeof st.lines>();
    for (const l of st.lines) {
      const g = l.intent_id ?? l.id;
      groups.set(g, [...(groups.get(g) ?? []), l]);
    }
    for (const [group, lines] of groups) {
      const entry = lines.find((l) => l.leg === 0);
      if (entry) {
        const tp = lines.find((l) => l.role === 'take_profit')?.trigger ?? null;
        const sl = lines.find((l) => l.role === 'stop_loss')?.trigger ?? null;
        const kind = entry.role === 'limit' ? 'limit' : entry.price !== null && entry.price !== entry.trigger ? 'stop_limit' : 'stop';
        out.push({ oid: paperOid(`${e.coin}|${kind}|${entry.side}|${entry.price}|${entry.trigger}|${entry.size}|${tp}|${sl}`), coin: e.coin, kind, side: entry.side === 'buy' ? 'long' : 'short', price: num(entry.price), trigger: num(entry.trigger), size: num(entry.size), tp: num(tp), sl: num(sl), reduceOnly: false, guard: false, line: entry.id, group, entry: true });
        continue;
      }
      for (const l of lines) {
        const isGuard = guard?.line === l.id;
        out.push({ oid: paperOid(`${e.coin}|${isGuard ? 'guard' : l.role}|${l.side}|${l.trigger}`), coin: e.coin, kind: isGuard ? 'guard' : String(l.role), side: l.side === 'buy' ? 'long' : 'short', price: null, trigger: num(l.trigger), size: null, tp: null, sl: null, reduceOnly: true, guard: isGuard, line: l.id, group, entry: false });
      }
    }
    return out;
  }

  function positionsView() {
    const out = [];
    for (const e of entries.values()) {
      const st = e.book.state();
      const p = st.position;
      if (!p) continue;
      out.push({
        coin: e.coin,
        side: p.size.startsWith('-') ? 'short' : 'long',
        size: Number(abs(p.size)),
        entry: Number(p.entry),
        price: num(e.book.last?.price),
        liquidation: num(p.liquidation),
        leverage: p.leverage,
        margin: e.book.rulesNow.margin,
        marginUsd: r8(Number(st.account.margin) + e.book.marginCut),
        unrealisedPnlUsd: Number(st.account.unrealised),
        guard: e.guard ? Number(e.guard) : null,
        /** The moment the book was last played to: the last closed minute, or the last action. */
        asOf: e.book.last ? new Date(e.book.last.at).toISOString() : null,
      });
    }
    return out;
  }

  /** The paper account as quote_order reads an account: so a quote sees what the paper position adds to or reduces. */
  function perpAccount(cross: boolean): PerpAccount {
    const s = summary();
    const positions: PerpPosition[] = [];
    for (const e of entries.values()) {
      const st = e.book.state();
      const p = st.position;
      if (!p) continue;
      const size = Number(p.size);
      positions.push({ coin: e.coin, size, entry: Number(p.entry), value: Math.abs(size) * Number(e.book.last?.price ?? p.entry), pnl: Number(st.account.unrealised), liquidation: num(p.liquidation), margin: Number(st.account.margin) + e.book.marginCut, leverage: { type: e.book.rulesNow.margin, value: p.leverage ?? Number(e.book.rulesNow.leverage) }, roe: null, fundingPaid: null });
    }
    return { accountValue: s.equity, withdrawable: cross ? s.available : s.free, positions, crossValue: null, crossMaintenance: null };
  }

  /* ----------------------------------------------------------- actions -- */

  const refusedOutcome = (refused: string): Outcome => ({ ok: false, refused, trades: [], resting: [], fileProblem: null });

  /**
   * An action on a market: its book played up to now — the closed minutes, the minute in progress, the price now — then
   * the action, then the prices after its latency; what the journal says it did across every book (a new balance may
   * liquidate elsewhere), and whether the file took it.
   */
  async function act(f: Fresh, work: (e: Entry) => PaperAnswer | string): Promise<Outcome> {
    const e = await ensure(f.market);
    e.market = f.market;
    e.book.rules({ ...rulesFor(f.market, e.book, Number(e.book.rulesNow.start)), start: e.book.rulesNow.start, margin: e.book.rulesNow.margin });
    said = null;
    capturing = [];
    let outcome: Omit<Outcome, 'fileProblem'>;
    try {
      await catchUp(e, now(), true);
      tick(e, f);
      journal(e);
      keepGuard(e);
      const before = new Set(e.book.state().lines.map((l) => l.intent_id ?? l.id));
      const answer = work(e);
      if (typeof answer === 'string') outcome = { ok: false, refused: answer, trades: [], resting: [] };
      else {
        if (answer.ok) settle(e, f);
        reconcile();
        for (const other of entries.values()) {
          journal(other);
          keepGuard(other);
        }
        outcome = answer.ok ? { ok: true, refused: null, trades: [...capturing], resting: ordersOf(e).filter((o) => !before.has(o.group) && !o.guard) } : { ok: false, refused: said ?? REFUSED[answer.reason], trades: [...capturing], resting: [] };
      }
    } finally {
      capturing = null;
    }
    return { ...outcome, fileProblem: save() };
  }

  /** Executes run one after another: each sees the account as the one before left it. */
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  }

  return {
    network,
    file,
    serial,
    summary,
    perpAccount,
    positions: positionsView,
    orders: () => [...entries.values()].flatMap(ordersOf),
    recent: (count: number) => stored.ledger.slice(-count),
    crossElsewhere,
    /** What the account has said since it was last asked. */
    takeNotes(): string[] {
      const out = notes;
      notes = [];
      return out;
    },

    /**
     * Whether this server keeps the file — taking it over when the server that kept it is gone (and reading it again
     * then). Null — it does; else the words why it only reads.
     */
    claim(): string | null {
      if (!file) return null;
      if (holder === null && readLock(lockOf(file))?.token === token) return null;
      const other = takePaperLock(file, token);
      if (other) {
        holder = other;
        return heldWords(file, other);
      }
      holder = null;
      reload();
      return null;
    },
    /** Lets the file go: another server may keep it. */
    letGo(): void {
      if (file) letGoPaperLock(file, token);
      holder = file ? (paperHolder(file, token) ?? null) : null;
    },
    /** The account as kept in the file, read now: what a server that only reads it can show. */
    kept() {
      const now_ = now();
      const read = readPaperFile(file, network, now_);
      const t = totalsOf(read.stored.start, read.stored.ledger, read.stored.carried);
      return {
        startUsd: read.stored.start,
        balanceUsd: Math.round(t.cash * 100) / 100,
        realisedPnlUsd: Math.round(t.realised * 100) / 100,
        feesUsd: Math.round(t.fees * 100) / 100,
        fundingPaidUsd: Math.round(t.funding * 100) / 100,
        trades: t.trades,
        liquidations: t.liquidations,
        positions: Object.values(read.stored.books)
          .filter((b) => b.position)
          .map((b) => ({ coin: b.coin, side: b.position!.size.startsWith('-') ? 'short' : 'long', size: Number(abs(b.position!.size)), entry: Number(b.position!.entry), lastPrice: Number(b.last), asOf: new Date(b.at).toISOString() })),
        orders: Object.values(read.stored.books).reduce((n, b) => n + b.orders.length, 0),
      };
    },

    /**
     * Every book that holds something — and `coins` — played Hyperliquid's closed candles up to now; the markets of
     * `coins` read now, with their books' price. A read never plays the minute in progress: only an action does.
     */
    async sync(coins: readonly string[] = []): Promise<Map<string, Fresh>> {
      const markets = await mainMarkets();
      const fresh = new Map<string, Fresh>();
      const held = [...entries.values()].filter((e) => !e.book.flat).map((e) => e.coin);
      for (const coin of [...new Set([...Object.keys(waiting), ...held, ...coins])]) {
        let market: DexMarket;
        try {
          market = marketIn(markets, coin);
        } catch (error) {
          if (coins.includes(coin) || !(error instanceof ToolError)) throw error;
          notes.push(`${coin}: ${error.message}`);
          continue;
        }
        const e = await ensure(market);
        e.market = market;
        e.book.rules({ ...rulesFor(market, e.book, Number(e.book.rulesNow.start)), start: e.book.rulesNow.start, margin: e.book.rulesNow.margin });
        await catchUp(e, now(), false);
        if (coins.includes(coin)) {
          const f = await freshOf(market);
          fresh.set(coin, f);
          fresh.set(market.coin, f);
        }
      }
      reconcile();
      for (const e of entries.values()) {
        journal(e);
        keepGuard(e);
      }
      save();
      return fresh;
    },

    /** A new order: at the market (immediate-or-cancel, at the slippage its size has in the book now), a limit or a stop. */
    place(f: Fresh, o: PaperOrder): Promise<Outcome> {
      const order: EntryOrder =
        o.kind === 'market'
          ? { kind: 'market', side: o.side, size: o.size, limit: marketLimit(f.mid, o.side, f.market.szDecimals), tp: o.tp, sl: o.sl }
          : o.kind === 'limit'
            ? { kind: 'limit', side: o.side, size: o.size, price: o.price ?? '0', tp: o.tp, sl: o.sl }
            : { kind: 'stop', side: o.side, size: o.size, trigger: o.trigger ?? '0' };
      const draft = entryDraft(f.market.coin, order, 'mark');
      if (!draft) return Promise.resolve(refusedOutcome('The size is not on the market’s lot.'));
      const levels = f.depth ? { bids: f.depth.bids.map((l) => [l.price, l.size] as const), asks: f.depth.asks.map((l) => [l.price, l.size] as const) } : null;
      return act(f, (e) => {
        /* Flat, the order's terms — as the market allows them (an isolated-only market stays isolated); holding, the position's. */
        const next = rulesFor(f.market, e.book, Number(e.book.rulesNow.start), { leverage: o.leverage, margin: o.margin });
        e.book.rules({ ...next, start: e.book.rulesNow.start, margin: e.book.flat ? next.margin : e.book.rulesNow.margin });
        return o.kind === 'market' ? e.book.takeMarket(draft, marketSlippageBps(o.side, Number(o.size), levels)) : e.book.take(draft);
      });
    },

    /** A share of the position closed at the market (1 — all of it), or `size` coins of it: an order that only reduces. */
    close(f: Fresh, share: number, size: string | null = null): Promise<Outcome> {
      return act(f, (e) => {
        const p = e.book.state().position;
        if (!p) return REFUSED.no_position;
        const whole = Number(abs(p.size));
        const part = size !== null ? (Number(size) >= whole ? abs(p.size) : lotSize(Number(size), f.market.szDecimals)) : share >= 1 ? abs(p.size) : lotSize(whole * share, f.market.szDecimals);
        const draft = Number(part) > 0 ? closeDraft(e.coin, closing(p.size), part) : null;
        return draft ? e.book.take(draft) : 'That share of the position is smaller than the market’s lot.';
      });
    },

    /** A take-profit and/or a stop-loss on the whole position: the new ones first, then those they replace — never the Guard. */
    async protect(f: Fresh, tp: string | null, sl: string | null): Promise<Outcome & Readonly<{ replaced: number }>> {
      let replaced = 0;
      const outcome = await act(f, (e) => {
        const st = e.book.state();
        const p = st.position;
        if (!p) return REFUSED.no_position;
        const guard = e.guard ? guardOf(st, e.guard)?.line : null;
        const old = st.lines.filter((l) => l.reduce_only && l.leg > 0 && l.id !== guard && !st.lines.some((x) => x.intent_id === l.intent_id && x.leg === 0)).map((l) => l.id);
        const draft = exitsDraft(e.coin, closing(p.size), tp, sl, 'mark');
        if (!draft) return 'Give a take-profit or a stop-loss.';
        const answer = e.book.take(draft);
        if (answer.ok) for (const id of old) e.book.take(cancelDraft(e.coin, id));
        replaced = answer.ok ? old.length : 0;
        return answer;
      });
      return { ...outcome, replaced };
    },

    /** An order cancelled by its oid — never the Guard. */
    cancel(f: Fresh, oid: number): Promise<Outcome> {
      return act(f, (e) => {
        const order = ordersOf(e).find((o) => o.oid === oid);
        if (!order) return REFUSED.no_order;
        if (order.guard) return 'That is RXN’s Guard: it stays while the position is open.';
        return e.book.take(cancelDraft(e.coin, order.entry ? order.group : order.line));
      });
    },
  };
}

export type PaperAccount = ReturnType<typeof createPaperAccount>;
