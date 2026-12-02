/**
 * The safety catch on the page: what the engine's check (`engine/safety.ts`) is handed from what the page has
 * already read — the account's fills as trades, the position held on the order's market, the order's worst case — so the
 * check runs at the press itself, on this device, with nothing to wait for: no read, no request, no timer. Every figure is
 * the engine's (`safetyCheck`, `safetyTradesOf`, `plan.ts` `lossPerCoin` and `tradeRisk`); here only what the page holds
 * is put into the shapes it takes.
 *
 * - **The trades** are counted once per list of fills, when the list changes and the page is idle (`warmSafetyBook`),
 *   never at the press: a press takes the trades of its list when they are counted, else those of the newest list counted
 *   for the same wallet — a read behind, for the moment until the count lands. Only a press before any count (the very
 *   first, right after the first read) counts them itself, once.
 * - **Whole from when**: a first read of fewer fills than Hyperliquid gives (`FILLS_KEPT`) is the whole history; at least
 *   that many — whole only from the oldest one held, so a day reaching back further is a floor, never a full count.
 * - **Sent, not read yet**: an order let go at the press that opens a trade and fills the moment it lands
 *   (`fillsAtOnce`: at the market, or a limit priced through the book) is noted (`noteSent`) and counts toward the day
 *   until a fill of its market newer than those of its press and of the fills it was pressed on is counted (or
 *   `SENT_KEPT_MS` passes, or it comes back refused — `dropSent`): two quick presses are two trades. A limit that rests —
 *   a price picked on the book, post-only — is never noted: it counts by its own fills, if any, and a cancel leaves
 *   nothing behind.
 * - **The order's worst case**: at its own stop when it has one; else at the Guard's trigger where the Guard stands, on
 *   what the order opens; else what the quote says — the margin it puts up, or the whole account behind a cross position.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { DayOffset } from '../../engine/day-limit.ts';
import type { PerpAccount, PerpFill } from '../../engine/info.ts';
import type { DepthBook } from '../trading/tools/quote.ts';
import { lossPerCoin, tradeRisk, type Rules } from '../../engine/plan.ts';
import { safetyCheck, safetyTradesOf, startsTrade, type SafetyBook, type SafetyHeld, type SafetyOrder, type SafetyRisk, type SafetySent, type SafetyVerdict } from '../../engine/safety.ts';
import { FILLS_KEPT } from '../trading/account.ts';

type Fills = readonly PerpFill[];
type Counted = Readonly<{ owner: string | null; fills: Fills; book: SafetyBook }>;

const books = new WeakMap<Fills, SafetyBook>();
/** The newest list counted, and whose. */
let newest: Counted | null = null;

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();

function countBook(fills: Fills, owner: string | null): SafetyBook {
  let oldest = Infinity;
  for (const f of fills) if (f.time < oldest) oldest = f.time;
  const book: SafetyBook = { trades: safetyTradesOf(fills), wholeSince: fills.length < FILLS_KEPT || !Number.isFinite(oldest) ? null : oldest };
  books.set(fills, book);
  newest = { owner, fills, book };
  return book;
}

/** The trades of a new list of fills counted ahead of any press: the page calls it once the list changes and it is idle. */
export function warmSafetyBook(fills: Fills | null | undefined, owner: string | null): void {
  if (!fills) return;
  const kept = books.get(fills);
  if (kept) newest = { owner, fills, book: kept };
  else countBook(fills, owner);
}

/**
 * The trades a check takes for these fills, and the list they are the trades of: these very fills when counted; else the
 * newest list counted for the same wallet; else — no count yet — counted now, once. Null fills — not read.
 */
export function safetyBookAt(fills: Fills | null | undefined, owner: string | null): Counted | null {
  if (!fills) return null;
  const kept = books.get(fills);
  if (kept) return { owner, fills, book: kept };
  if (newest && same(newest.owner, owner)) return newest;
  return { owner, fills, book: countBook(fills, owner) };
}

/** The account's trades from the fills the page holds, and from when they are whole; null fills — not read. */
export function safetyBookOf(fills: Fills | null | undefined, owner: string | null = null): SafetyBook {
  return safetyBookAt(fills, owner)?.book ?? { trades: null, wholeSince: null };
}

/* ----------------------------------------------------------------- sent -- */

/** How long an order sent stands counted with no fill of its own read: a read that failed, or a limit the book moved away from. */
export const SENT_KEPT_MS = 20_000;

type SentEntry = Readonly<{ id: number; owner: string; coin: string; side: SafetySent['side']; at: number; after: number }>;

let sent: SentEntry[] = [];
let sentIds = 0;

const newestOn = (fills: Fills | null, coin: string): number => {
  let at = -Infinity;
  if (fills) for (const f of fills) if (f.coin === coin && f.time > at) at = f.time;
  return at;
};

/** An order on the wire, as the quote builds it: a limit with its time in force, or a trigger; its side and price. */
type WireOrder = Readonly<{ kind: Readonly<{ limit: Readonly<{ tif: string }> } | { trigger: unknown }>; isBuy?: boolean; price?: string }>;

/** The book an order is priced against at its press, and the market's middle where a side of it is not read. */
export type PressBook = Readonly<{ book?: DepthBook | null; mid?: number | null }>;

/**
 * Whether a limit takes the moment it lands: a buy at the best ask or above, a sale at the best bid or below — as the
 * quote tells a limit that takes. That side of the book not read: against the market's middle; neither read — it may.
 */
export function limitTakes(isBuy: boolean, price: number, at: PressBook | null | undefined): boolean {
  if (!(price > 0)) return true;
  const best = isBuy ? at?.book?.asks[0]?.price : at?.book?.bids[0]?.price;
  const mid = at?.mid;
  const against = typeof best === 'number' && best > 0 ? best : typeof mid === 'number' && mid > 0 ? mid : null;
  if (against === null) return true;
  return isBuy ? price >= against : price <= against;
}

/**
 * Whether an order fills the moment it lands: a taker's order (Ioc, as an order at the market goes) or a limit priced
 * through the book (Gtc, `limitTakes`) — not a limit that rests (a price picked on the book, a post-only Alo) or a
 * trigger, which fill later, if at all, and are counted by their fills. Not known (no orders built yet) — by its type: at
 * the market, or not said, it may.
 */
export function fillsAtOnce(orders: readonly WireOrder[] | null | undefined, type?: string | null, at?: PressBook | null): boolean {
  const order = orders?.[0];
  const kind = order?.kind;
  if (kind) {
    if (!('limit' in kind)) return false;
    if (kind.limit.tif === 'Alo') return false;
    if (kind.limit.tif !== 'Gtc' || typeof order.isBuy !== 'boolean' || order.price === undefined) return true;
    return limitTakes(order.isBuy, Number(order.price), at);
  }
  return type === undefined || type === null || type === 'market';
}

/**
 * An order let go at the press that opens a trade: counted toward the day from now until its own fill is counted — a fill
 * of its market newer than any the page held at the press, counted or not yet (a trade just closed and opened again on the
 * same market is in the fills before it is counted: its fill is not this order's). Its id, for `dropSent`; null — nothing
 * noted (no wallet, or it starts no trade).
 */
export function noteSent(owner: string | null, order: Pick<SafetyOrder, 'coin' | 'side' | 'size' | 'held' | 'opens'>, now: number, fills: Fills | null | undefined): number | null {
  if (!owner || !order.opens || !startsTrade(order)) return null;
  const counted = safetyBookAt(fills, owner);
  const after = Math.max(newestOn(counted?.fills ?? null, order.coin), newestOn(fills ?? null, order.coin));
  sentIds += 1;
  sent = [...sent.filter((x) => now - x.at < SENT_KEPT_MS), { id: sentIds, owner, coin: order.coin, side: order.side, at: now, after }];
  return sentIds;
}

/** The order came back refused: it opened nothing. */
export function dropSent(id: number | null | undefined): void {
  if (id == null) return;
  sent = sent.filter((x) => x.id !== id);
}

/** The orders `owner` sent that are not in these counted fills yet: a fill of the market newer than at the press is its own. */
export function sentFor(owner: string | null, fills: Fills | null, now: number): readonly SafetySent[] {
  sent = sent.filter((x) => now - x.at < SENT_KEPT_MS);
  if (!owner) return [];
  return sent.filter((x) => same(x.owner, owner) && newestOn(fills, x.coin) <= x.after).map((x) => ({ coin: x.coin, side: x.side, at: x.at }));
}

/** Nothing sent is remembered: for a test, or a wallet that changed. */
export function forgetSent(): void {
  sent = [];
}

/* ---------------------------------------------------------------- order -- */

/** The position held on a market, signed, with what it shows now and is worth; none — flat; null — the account not read. */
export function heldOf(account: Pick<PerpAccount, 'positions'> | null | undefined, coin: string): SafetyOrder['held'] {
  if (!account) return null;
  const p = account.positions.find((x) => x.coin === coin && x.size !== 0);
  return p ? { size: p.size, pnlUsd: p.pnl, valueUsd: p.value } : { size: 0, pnlUsd: null };
}

/** What an order opens, in coins: all of it, or what goes past the position it works against (a flip). */
export function openingOf(size: number, side: SafetyOrder['side'], held: SafetyOrder['held']): number {
  if (!held || Math.abs(held.size) === 0 || (held.size > 0) === (side === 'long')) return size;
  return Math.max(0, size - Math.abs(held.size));
}

/** What an order's quote says is at risk (`quoteOrder`'s `atRisk`). */
export type QuoteRisk = Readonly<{ usd: number | null; kind: 'stop' | 'margin' | 'account' }>;

/** Where the Guard would close the order: its entry, the trigger, the coins it opens and a taker's fee of one fill. */
export type GuardAt = Readonly<{ entry: number; trigger: number; size: number; takerRate: number }>;

/** The order's worst case: its own stop, else the Guard's trigger, else the quote's margin or account; null — not priced. */
export function orderRiskOf(atRisk: QuoteRisk | null | undefined, guard: GuardAt | null): SafetyRisk | null {
  if (!atRisk) return null;
  if (atRisk.kind === 'stop') return atRisk;
  if (guard && guard.entry > 0 && guard.trigger > 0 && guard.size > 0 && Number.isFinite(guard.takerRate)) return { usd: lossPerCoin(guard.entry, guard.trigger, guard.takerRate) * guard.size, kind: 'guard' };
  return atRisk;
}

/** The positions the account holds on every dex read, signed, and which dexes are read; null — not read. */
export type HeldEverywhere = SafetyHeld | null;

/**
 * The safety catch on one order by the person's rules: one trade's risk is the rules' own (`tradeRisk`); the trades are
 * those counted (`safetyBookAt`) with the wallet's orders sent and not read yet.
 */
export function safetyNow(input: Readonly<{ rules: Rules; order: SafetyOrder; fills: Fills | null | undefined; now: number; offset: DayOffset; owner?: string | null; takerRate?: number | null; positions?: HeldEverywhere }>): SafetyVerdict {
  const owner = input.owner ?? null;
  const counted = safetyBookAt(input.fills, owner);
  const book: SafetyBook = counted ? { ...counted.book, sent: sentFor(owner, counted.fills, input.now) } : { trades: null, wholeSince: null };
  return safetyCheck({ safety: input.rules.safety, riskLimitUsd: tradeRisk(input.rules), order: input.order, book, now: input.now, offset: input.offset, takerRate: input.takerRate ?? null, positions: input.positions ?? null });
}
