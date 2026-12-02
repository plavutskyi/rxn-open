/**
 * «Hold this plan for me» in Demo: what the paper account says, in the engine's own shapes — so a plan held on
 * paper hears «My rules» the way an order of real money does (`engine/plan.ts`, `rulesCheck`), and its bot reads its own
 * fills the way a signer would (`engine/hold.ts`).
 *
 * - **The week and the day of the paper account** (`demoTallies`): the journal's fills and funding counted by the day
 *   limit's own count (`tallyBetween`) — closed results less the fee, plus funding. A journal cut before the week began
 *   (it keeps the newest lines) cannot say the week whole: not read, never zero.
 * - **What the bot's market did** (`holdAfterTrades`): its entry filled (an order at the market while it waited and had
 *   sent one), its position closed — by its stop, its take, the Guard, a liquidation, by hand, or its own exit — and
 *   every fee and funding of it after the entry. Trades from before it began, and those already read, are not read twice.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { dayBounds, tallyBetween, type DayOffset, type DayTally } from '../../engine/day-limit.ts';
import type { OwnFunding } from '../../engine/funding.ts';
import { holdClosed, holdEntered, type HoldBooks, type HoldClose, type HoldState } from '../../engine/hold.ts';
import type { PerpFill } from '../../engine/info.ts';
import { weekBounds } from '../../engine/plan.ts';

/** A line of Demo's journal as this module reads it (`lib/practice/ledger.ts`, `LedgerEntry`). */
export type DemoLine = Readonly<{ id: string; coin: string; t: number; what: string; side: 'buy' | 'sell' | null; price: string | null; size: string | null; fee: string; realised: string }>;

/** The journal's lines as the day limit counts them: fills and funding; a rejected order is nothing. */
export function demoRows(ledger: readonly DemoLine[]): Readonly<{ fills: readonly PerpFill[]; funding: readonly OwnFunding[] }> {
  const fills: PerpFill[] = [];
  const funding: OwnFunding[] = [];
  ledger.forEach((line, i) => {
    if (line.what === 'rejected') return;
    if (line.what === 'funding') {
      funding.push({ time: line.t, coin: line.coin, usdc: Number(line.realised) || 0, size: 0, rate: null });
      return;
    }
    const price = Number(line.price);
    const size = Number(line.size);
    if (!(price > 0) || !(size > 0) || (line.side !== 'buy' && line.side !== 'sell')) return;
    fills.push({ coin: line.coin, time: line.t, price, size, side: line.side, direction: '', fee: Number(line.fee) || 0, builderFee: 0, closedPnl: Number(line.realised) || 0, startPosition: null, hash: `demo:${line.id}`, orderId: i, tradeId: i });
  });
  return { fills, funding };
}

/**
 * The paper account's week and day as the rules count them; a span the journal does not hold whole — lines cut away
 * (`cut`) and the oldest kept after its start — is null: not read.
 */
export function demoTallies(ledger: readonly DemoLine[], cut: boolean, now: number, offset: DayOffset): Readonly<{ week: DayTally | null; day: DayTally | null }> {
  const { fills, funding } = demoRows(ledger);
  const oldest = ledger.length ? Math.min(...ledger.map((l) => l.t)) : null;
  const whole = (since: number) => !cut || (oldest !== null && oldest <= since);
  const week = weekBounds(now, offset);
  const day = dayBounds(now, offset);
  return {
    week: whole(week.since) ? tallyBetween(fills, funding, week.since, week.until) : null,
    day: whole(day.since) ? tallyBetween(fills, funding, day.since, day.until) : null,
  };
}

/** A paper trade of the bot's market, as the book gives it (`PaperTrade`). */
export type DemoTrade = Readonly<{ id: string; t: number; cause: string; side: 'buy' | 'sell' | null; price: string | null; size: string | null; fee: string; realised: string; position_after: string; order?: string | null }>;


export type HoldRead = Readonly<{
  state: HoldState;
  books: HoldBooks;
  /** Its own order on its way, after what was read: the entry seen clears an entry, a close seen clears a close. */
  pending: Readonly<{ kind: 'enter' | 'exit'; why?: 'WRONG' | 'DONE'; at: number }> | null;
  seen: readonly string[];
  changed: boolean;
}>;

/** How many trade keys the bot keeps: the newest; older trades are before its start anyway once the book moves on. */
export const SEEN_KEPT = 200;

const flat = (t: DemoTrade) => Math.abs(Number(t.position_after)) <= 1e-12;
const closeBy = (t: DemoTrade, pending: HoldRead['pending'], guardAt: number | null, long: boolean): HoldClose => {
  if (t.cause === 'stop_loss') return 'stop';
  if (t.cause === 'take_profit') return 'take';
  if (t.cause === 'liquidation') return 'liquidation';
  if (pending?.kind === 'exit' && pending.why) return { own: pending.why };
  /* The Guard closes at the market once the price reaches it: a close at or past its place is the Guard's. */
  const price = Number(t.price);
  if (guardAt !== null && price > 0 && (long ? price <= guardAt * (1 + 1e-6) : price >= guardAt * (1 - 1e-6))) return 'guard';
  return 'hand';
};

/**
 * The bot's market's trades read once: its entry filled, its position closed and how, its fees and funding after the
 * entry. `guardAt` — where the Guard stood for its position before these trades; `generation` — the book's, so a book made
 * again does not read its trades as new.
 */
export function holdAfterTrades(
  hold: Readonly<{ state: HoldState; startedAt: number; side: 'long' | 'short'; books: HoldBooks; pending: HoldRead['pending']; seen: readonly string[] }>,
  trades: readonly DemoTrade[],
  ctx: Readonly<{ generation: number; guardAt: number | null; isMarket?: (order: string | null) => boolean }>,
): HoldRead {
  let state = hold.state;
  let books = hold.books;
  let pending = hold.pending;
  const seen = new Set(hold.seen);
  const added: string[] = [];
  let changed = false;
  for (const t of trades) {
    const key = `${ctx.generation}:${t.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    added.push(key);
    if (t.t < hold.startedAt || state.phase === 'over') continue;
    if (t.cause === 'funding') {
      if (state.phase === 'holding') {
        books = { ...books, funding: books.funding + (Number(t.realised) || 0) };
        changed = true;
      }
      continue;
    }
    if (t.cause === 'rejected') {
      if (pending?.kind === 'enter') {
        pending = null;
        changed = true;
      }
      continue;
    }
    const price = Number(t.price);
    const size = Number(t.size);
    if (state.phase === 'waiting') {
      /* Its entry: an order at the market it sent, on its side, that leaves a position. */
      const want = hold.side === 'long' ? 'buy' : 'sell';
      /* An order at the market fills on paper as itself, or as the limit that bounds it: the book says which order it was. */
      const atMarket = t.cause === 'market' || (t.cause !== 'close' && ctx.isMarket !== undefined && ctx.isMarket(t.order ?? null));
      if (pending?.kind === 'enter' && atMarket && t.side === want && !flat(t)) {
        state = holdEntered(state, { price, size: Math.abs(Number(t.position_after)), at: t.t });
        books = { realised: books.realised + (Number(t.realised) || 0), fees: books.fees + (Number(t.fee) || 0), funding: books.funding };
        pending = null;
        changed = true;
      }
      continue;
    }
    /* Holding: every fill of its market is its own to count; a flat position is its end. */
    books = { ...books, realised: books.realised + (Number(t.realised) || 0), fees: books.fees + (Number(t.fee) || 0) };
    changed = true;
    if (flat(t)) {
      state = holdClosed(state, closeBy(t, pending, ctx.guardAt, hold.side === 'long'), t.t);
      pending = null;
    }
  }
  const kept = [...hold.seen, ...added].slice(-SEEN_KEPT);
  return { state, books, pending, seen: kept, changed: changed || added.length > 0 };
}
