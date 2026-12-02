import { paperFillTook } from '../../engine/paper-maker.ts';
import type { BookSnapshot, PracticeBook } from './book.ts';
import { holdOf, keptMargin } from './hold.ts';
import { totalsOf, type Carried, type LedgerEntry, type LedgerWhat } from './ledger.ts';
import { MIN_ORDER_USD, practiceFees, plain, type MarginMode } from './rules.ts';
import type { PaperTrade } from './types.ts';

/**
 * The practice account around its books — one balance across every market — as RXN Practice keeps it, wherever it runs:
 * the page (`engine.ts`) and an agent's paper mode (`apps/rxn-mcp`, `--paper`). The books fill, charge, fund and
 * liquidate (`book.ts`); this is what holds them together, in one place, so both keep the same account:
 *
 * - the account's figures: cash from the journal, each book's open P/L and margin, the kept books not back yet;
 * - what a book stands on: the cash less what every other book holds; one cross position at a time;
 * - a book made again when its balance no longer says that (`reconcileBooks`);
 * - the product's checks before an order that may open reaches a book: Hyperliquid's $10 minimum, the margin it holds;
 * - a book's trades as the journal's lines; a kept position the account no longer backs, closed at its kept price.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** The account's figures. */
export type AccountView = Readonly<{
  start: number;
  cash: number;
  equity: number;
  unrealised: number;
  /** The account against its start: what was made or lost, fees and funding in it. */
  pnl: number;
  margin: number;
  /** What a new order may take: cross gains count, as they back a cross order. */
  available: number;
  /** What a new isolated order may take: cash nothing else holds — a gain not taken is not cash. */
  free: number;
  fees: number;
  funding: number;
  liquidations: number;
  trades: number;
}>;

/** A market's place in the account: its book, or null while it is being made. */
export type AccountEntry = Readonly<{ coin: string; book: PracticeBook | null }>;

/** Books kept from before that are not made again yet, by market. */
export type KeptBooks = Readonly<Record<string, BookSnapshot>>;

const round8 = (n: number) => Math.round(n * 1e8) / 1e8;

/** The margin of kept books whose market is not back yet (but `except`'s): nothing else spends it meanwhile. */
export function waitingMarginOf(waiting: KeptBooks, back: (coin: string) => boolean, except: string | null): number {
  const fee = practiceFees().taker;
  let held = 0;
  for (const [coin, snap] of Object.entries(waiting)) if (coin !== except && !back(coin)) held += keptMargin(snap, fee);
  return held;
}

/** The account's figures: cash from the journal, each book's open P/L and margin, and what kept books still hold. */
export function accountOf(input: Readonly<{ start: number; ledger: readonly LedgerEntry[]; carried: Carried; entries: Iterable<AccountEntry>; waitingMargin: number }>): AccountView {
  const totals = totalsOf(input.start, input.ledger, input.carried);
  let unrealised = 0;
  let crossUnrealised = 0;
  let margin = 0;
  for (const e of input.entries) {
    if (!e.book) continue;
    const a = e.book.state().account;
    unrealised += Number(a.unrealised);
    // A cross position placed again on less holds what it opened with.
    margin += Number(a.margin) + e.book.marginCut;
    if (e.book.rulesNow.margin === 'cross') crossUnrealised += Number(a.unrealised);
  }
  margin += input.waitingMargin;
  const equity = round8(totals.cash + unrealised);
  return {
    start: input.start,
    cash: totals.cash,
    equity,
    unrealised: round8(unrealised),
    pnl: round8(equity - input.start),
    margin: round8(margin),
    available: Math.max(0, round8(totals.cash + crossUnrealised - margin)),
    free: Math.max(0, round8(totals.cash - margin)),
    fees: totals.fees,
    funding: totals.funding,
    liquidations: totals.liquidations,
    trades: totals.trades,
  };
}

/** What a book stands on: the account's cash less what every other book holds (`waitingMargin` — kept books but its own). */
export function standOf(coin: string, cash: number, entries: Iterable<AccountEntry>, waitingMargin: number): number {
  let others = waitingMargin;
  for (const e of entries) if (e.coin !== coin && e.book) others += Number(e.book.state().account.margin);
  return round8(cash - others);
}

/** The market that holds cross margin now, other than `coin`; null — none. Cross is open on one market at a time. */
export function crossElsewhere(coin: string, entries: Iterable<AccountEntry>, waiting: KeptBooks): string | null {
  for (const e of entries) if (e.coin !== coin && e.book && !e.book.flat && e.book.rulesNow.margin === 'cross') return e.coin;
  for (const [c, snap] of Object.entries(waiting)) if (c !== coin && snap.margin === 'cross') return c;
  return null;
}

/** A book the account may make again: its book, and a balance it could not be made again on (not tried again until the account moves). */
export type ReconcileEntry = { readonly coin: string; readonly book: PracticeBook | null; refused: number | null };

/**
 * Every book on what it stands on: one whose balance says otherwise is made again on it, as it stands — once nothing is
 * on its way in it. A book the account cannot back (an isolated margin above what nothing else holds) is said once and
 * tried again when the account moves.
 */
export function reconcileBooks(entries: Iterable<ReconcileEntry>, io: Readonly<{ cash: () => number; stand: (coin: string, cash: number) => number; moved?: (entry: ReconcileEntry) => void; refused?: (entry: ReconcileEntry) => void }>): void {
  const list = [...entries];
  for (let pass = 0; pass < 3; pass += 1) {
    let moved = false;
    const cash = io.cash();
    for (const e of list) {
      const book = e.book;
      if (!book || book.pending || book.busy) continue;
      const stand = io.stand(e.coin, cash);
      if (Math.abs(Number(book.state().account.balance) - stand) < 1e-6 || e.refused === stand) continue;
      if (book.rebase(stand)) {
        e.refused = null;
        moved = true;
        io.moved?.(e);
      } else {
        e.refused = stand;
        io.refused?.(e);
      }
    }
    if (!moved) break;
  }
}

type Draft = Parameters<PracticeBook['take']>[0];

/**
 * What an order that may open is worth, as the product weighs it before a book takes it: its size at its price — and a
 * limit already across the market (a market order's own bound) at the market, which is what it fills at. Null for a
 * draft that opens nothing.
 */
export function entryValue(draft: Draft, book: PracticeBook): number | null {
  if (draft.action !== 'perp_order' || draft.purpose !== 'entry' || !draft.size) return null;
  const size = Number(draft.size.units) / 10 ** draft.size.decimals;
  const last = Number(book.last?.price ?? 0);
  const asked = Number(draft.params.price ?? draft.params.trigger ?? last);
  const side = draft.params.side;
  const price = draft.kind !== 'stop' && draft.kind !== 'stop_limit' && last > 0 && ((side === 'buy' && asked > last) || (side === 'sell' && asked < last)) ? last : asked;
  return size * price;
}

/** Under Hyperliquid's minimum order. */
export const underMinimum = (value: number | null): boolean => value !== null && value < MIN_ORDER_USD;

/** An order that holds more margin than the account can give it: cross gains back a cross order; an isolated one takes only cash nothing else holds. */
export function marginShort(draft: Draft, book: PracticeBook, account: AccountView): boolean {
  return holdOf(draft, book.rulesNow) > (book.rulesNow.margin === 'cross' ? account.available : account.free) + 1e-6;
}

const OPENING: readonly LedgerWhat[] = ['market', 'limit', 'stop', 'stop_limit'];

/** A book's trade as a line of the journal: once per generation of the book that made it (`key`). */
export function journalLine(coin: string, book: PracticeBook, trade: PaperTrade): Readonly<{ key: string; entry: LedgerEntry }> {
  const key = `${book.generation}:${trade.id}`;
  const what: LedgerWhat = trade.cause === 'limit' && book.kindOf(trade.order) === 'market' ? 'market' : (trade.cause as LedgerWhat);
  const leverage = OPENING.includes(what) ? Number(book.metaOf(trade.order)?.leverage ?? book.rulesNow.leverage) : null;
  /* A limit that took (placed through the price, a gap before it rested): the fee the paper charged says so — read now,
     under the rules it filled by. */
  const took = what === 'limit' && trade.price !== null && trade.size !== null && paperFillTook({ fee: Number(trade.fee), notional: Number(trade.price) * Number(trade.size), maker: Number(book.rulesNow.fee_maker), taker: Number(book.rulesNow.fee_taker) });
  return {
    key,
    entry: {
      id: `${coin}:${key}:${trade.t}`,
      coin,
      t: trade.t,
      what,
      side: trade.side,
      price: trade.price,
      size: trade.size,
      fee: trade.fee,
      realised: trade.realised,
      worst: trade.worst_case,
      after: trade.position_after,
      leverage,
      ...(took ? { took: true as const } : {}),
    },
  };
}

/**
 * A kept position that cannot be brought back (the account no longer backs it), closed at the newest price it was kept
 * at, as a taker — the journal's line, so a reload never wipes a loss. Never more lost than stood behind it: its margin
 * when isolated, the cash the other markets do not hold (`stand`) when cross. Null with no position kept.
 */
export function keptCloseLine(coin: string, kept: BookSnapshot, stand: number): LedgerEntry | null {
  const p = kept.position;
  if (!p) return null;
  const size = Math.abs(Number(p.size));
  const long = !p.size.startsWith('-');
  const behind = kept.margin === 'isolated' ? Number(p.margin) : Math.max(0, stand);
  const realised = round8(Math.max(-behind, (Number(kept.last) - Number(p.entry)) * size * (long ? 1 : -1)));
  const fee = round8(Number(kept.last) * size * practiceFees().taker);
  return {
    id: `${coin}:kept:${kept.at}`,
    coin,
    t: kept.at,
    what: 'close',
    side: long ? 'sell' : 'buy',
    price: kept.last,
    size: p.size.replace(/^-/, ''),
    fee: plain(fee, 8),
    realised: plain(realised, 8),
    worst: false,
    after: '0',
    leverage: null,
  };
}

export type { MarginMode };
