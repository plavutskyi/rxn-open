/**
 * A close Hyperliquid would not take at the market, sent again on the book.
 *
 * Hyperliquid refuses an order that would fill too far from its oracle price — «Price too far from oracle». A book that
 * stands away from the oracle (testnet, 14.11.2026: 2.6 % under it) then refuses every close at the market, whatever its
 * bound: the price it would fill at is the best bid or ask, and that is what is too far. A close is a way out, and a way
 * out is never left at a refusal: the same close goes again as a reduce-only limit on its own side of the book — a sale
 * at the best ask (one step under it where the spread leaves room), a purchase at the best bid (one step over it). It
 * fills at once for whatever part Hyperliquid lets meet the book now, and rests for the rest; the testnet close that
 * went was such an order.
 *
 * - **Only ever reduce-only.** The order carries Hyperliquid's own reduce-only flag: it can only make the position
 *   smaller, Hyperliquid cuts it at the position and takes it off when the position is gone. It never opens.
 * - **Only a close at the market** is retried (`bookRetries`): a reduce-only limit, immediate-or-cancel, refused for the
 *   oracle — never a trigger, never an order that could open, never one refused for anything else.
 * - **Its own id** (`BOOK_TAG`, «rxnbook»): a later pass of «Panic» knows the close already waiting on the book and
 *   neither cancels it nor sends another beside it.
 * - **Near the mark** (`BOOK_CLOSE_BAND_BPS`, 1 %, the agent's watch's own band): a book whose best price stands further
 *   from the mark gets no limit — the person is told why, and the position stays as it is. A limit that far off is not
 *   the close asked for but a take-profit, the person's call.
 * - **One on a position** (`bookClosePlan`): a close sent again replaces the one it left on the book before — that one
 *   comes off first, and only Hyperliquid's word that it is off lets the new one go (`bookCleared`). The new one is the
 *   larger of the two — a smaller close after a larger one never cuts the larger close short (`kept`) — and never larger
 *   than the position held now. A close asked for only what the ones left before do not stand for — the rest of a
 *   position whose close of a part already waits there (`adds`) — stands for both: the one left before plus the rest,
 *   never more than the position. Within one page the callers take a lock on the market (`lib/trading/book-lock.ts`), so
 *   two fallbacks of the same page never meet; across tabs or windows each reads the account's orders again right
 *   before its limit goes and sends none beside a close-on-book already resting there (`bookAlready`). Two pages that
 *   read in the same instant may still both send: that window is not closed, only narrowed — Hyperliquid's reduce-only
 *   flag still cuts every fill at the position, so together they never close more than is held.
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

import type { Cloid } from "./actions.ts";
import type { IntentOrder, LegOutcome } from "./intent.ts";
import { BOOK_CLOSE_BAND_BPS, wirePrice, wireSize } from "./market.ts";
import { priceStep } from "./price-step.ts";

/** Whether Hyperliquid's words refuse an order for the distance of its fill from the oracle price. */
export function oracleRefused(detail: string | null | undefined): boolean {
  const words = (detail ?? "").toLowerCase();
  return words.includes("too far from oracle") || words.includes("away from the reference price");
}

/** The best price on each side of a market's book; null — that side was not read or is empty. */
export type BookTop = Readonly<{ bid: number | null; ask: number | null }>;

const positive = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;

/**
 * Where a close rests on its own side of the book: a sale at the best ask — one step under it while that stays above the
 * best bid — and a purchase at the best bid, one step over it while that stays under the best ask. Null without both sides.
 */
export function bookClosePrice(isBuy: boolean, top: BookTop, szDecimals: number): string | null {
  const { bid, ask } = top;
  if (!positive(bid) || !positive(ask) || ask <= bid) return null;
  const own = isBuy ? bid : ask;
  const step = priceStep(own, szDecimals);
  if (step > 0) {
    const inside = Number(wirePrice(isBuy ? own + step : own - step, szDecimals));
    if (isBuy ? inside > bid && inside < ask : inside < ask && inside > bid) return wirePrice(inside, szDecimals);
  }
  return wirePrice(own, szDecimals);
}

export { BOOK_CLOSE_BAND_BPS };

/** Whether a limit at `price` stands within the band of the mark — the same test as the watch's (`reduce-only.ts`). Unread mark — no. */
export function inBookBand(price: number, mark: number | null | undefined): boolean {
  return positive(price) && positive(mark) && Math.abs(price - mark) / mark <= BOOK_CLOSE_BAND_BPS / 10_000 + 1e-12;
}

/**
 * The close refused at the market, again as a reduce-only limit on its own side of the book (good till cancelled) —
 * only within the band of the mark (`inBookBand`). Null — the book or the mark not read, or the book too far from the mark.
 */
export function bookCloseOrder(refused: IntentOrder, top: BookTop, mark: number | null): IntentOrder | null {
  const plan = bookClosePlan({ refused, top, mark });
  return plan.kind === "order" ? plan.order : null;
}

/** An order resting on the market as the account's list shows it — what a close sent again is weighed against. */
export type BookResting = Readonly<{ oid: number; cloid: string | null; side: "buy" | "sell"; size: number; reduceOnly: boolean; trigger: boolean }>;

/**
 * What a close refused at the market does on the book:
 * - `order` — the reduce-only limit to send, after `replaces` come off: the fallbacks this caller left on the book before
 *   (`own`, by default a close-on-book id), resting on the same side. Its size is the larger of the close asked and what
 *   those fallbacks asked together — a close of a quarter after a close of all of it keeps all of it (`kept`: the size
 *   kept from before, larger than the one asked now; null — the one asked) — and never more than the position held now
 *   (`held`, signed: a long is positive), so the fallback alone never asks more than the position. With `adds` the close
 *   asked is the rest the fallbacks left before do not stand for: the new one asks both together — what they asked plus
 *   the rest — never more than the position (`kept` then says the size taken over from them, added to the one asked).
 * - `none` — nothing goes: `unread` (no book, or no mark), `band` (the book's price stands further than
 *   `BOOK_CLOSE_BAND_BPS` from the mark — `price` and `mark` say where), `held` (nothing left on that side to close).
 */
export type BookPlan =
  | Readonly<{ kind: "order"; order: IntentOrder; replaces: readonly BookResting[]; kept: string | null }>
  | Readonly<{ kind: "none"; why: "unread" | "band" | "held"; price: string | null; mark: number | null }>;

export function bookClosePlan(input: Readonly<{ refused: IntentOrder; top: BookTop | null; mark: number | null; held?: number | null; resting?: readonly BookResting[]; own?: (cloid: string | null) => boolean; adds?: boolean }>): BookPlan {
  const { refused, top } = input;
  const mark = positive(input.mark) ? input.mark : null;
  const price = top ? bookClosePrice(refused.isBuy, top, refused.szDecimals) : null;
  if (price === null || mark === null) return { kind: "none", why: "unread", price, mark };
  if (!inBookBand(Number(price), mark)) return { kind: "none", why: "band", price, mark };
  /* A sale closes a long, a purchase a short: what is held on that side now, and the close never larger than it. */
  const held = typeof input.held === "number" && Number.isFinite(input.held) ? (refused.isBuy ? -input.held : input.held) : null;
  const asked = Number(refused.size);
  const own = input.own ?? isBookCloid;
  const side = refused.isBuy ? "buy" : "sell";
  const replaces = (input.resting ?? []).filter((o) => o.side === side && o.reduceOnly && !o.trigger && own(o.cloid));
  /* The close left before asked more: it stays at its size — a smaller close after it never cuts it short in silence.
     Asked for the rest beside it (`adds`): it comes off, so the new one stands for it and the rest together. */
  const before = replaces.reduce((sum, o) => sum + (Number.isFinite(o.size) && o.size > 0 ? o.size : 0), 0);
  const wanted = input.adds ? asked + before : Math.max(asked, before);
  const capped = held === null ? wanted : Math.min(wanted, Math.max(0, held));
  const size = capped === asked ? refused.size : wireSize(capped, refused.szDecimals);
  if (!(asked > 0) || !(Number(size) > 0)) return { kind: "none", why: "held", price, mark };
  const kept = Number(size) > asked + 1e-12 ? size : null;
  return { kind: "order", order: { asset: refused.asset, coin: refused.coin, szDecimals: refused.szDecimals, isBuy: refused.isBuy, price, size, reduceOnly: true, kind: { limit: { tif: "Gtc" } } }, replaces, kept };
}

/**
 * A close-on-book of the caller's own already resting on that side that it did not mean to replace — left by another tab
 * or window between its first read and now: read again right before the new limit goes, so none goes beside it. `gone` —
 * the ids of those it just took off (a list read late may still show them).
 */
export function bookAlready(input: Readonly<{ isBuy: boolean; resting: readonly BookResting[]; gone?: readonly number[]; own?: (cloid: string | null) => boolean }>): BookResting | null {
  const own = input.own ?? isBookCloid;
  const side = input.isBuy ? "buy" : "sell";
  const gone = new Set(input.gone ?? []);
  return input.resting.find((o) => o.side === side && o.reduceOnly && !o.trigger && own(o.cloid) && !gone.has(o.oid)) ?? null;
}

/**
 * Whether the fallbacks left before are off the book, by the answer to their cancel: Hyperliquid took the action, or
 * refused every cancel of it by name — each already cancelled or filled, nothing of them rests. An action refused
 * whole (a rate limit, an empty answer, one never signed) answers with no order of its own and took nothing off: the
 * old one may still rest, so nothing new goes beside it. No answer at all is not cleared either.
 */
export function bookCleared(said: Readonly<{ state: string; legs: readonly Readonly<{ kind: string }>[] }> | null | undefined): boolean {
  if (!said) return false;
  if (said.state === "confirmed") return true;
  return said.state === "rejected" && said.legs.length > 0 && said.legs.every((leg) => leg.kind === "error");
}

/**
 * The mark a position itself carries, where the market's own was not read: Hyperliquid states a position's value at
 * the mark, so value over size is that mark. Null without both.
 */
export function heldMark(position: Readonly<{ size: number; value: number | null }> | null | undefined): number | null {
  if (!position || !positive(position.value) || !Number.isFinite(position.size) || position.size === 0) return null;
  const mark = position.value / Math.abs(position.size);
  return positive(mark) ? mark : null;
}

/** A close at the market: reduce-only, immediate-or-cancel — the one kind of order this retries. */
export function isMarketClose(order: IntentOrder): boolean {
  return order.reduceOnly && "limit" in order.kind && order.kind.limit.tif === "Ioc";
}

/** The closes of an action Hyperliquid refused for the oracle, by its answer on each order (`legs`, in order). */
export function bookRetries(orders: readonly IntentOrder[], legs: readonly LegOutcome[]): readonly IntentOrder[] {
  return orders.filter((order, at) => {
    const leg = legs[at];
    return isMarketClose(order) && leg?.kind === "error" && oracleRefused(leg.detail);
  });
}

/** «rxnbook» in hex: the first eight bytes of the id of a close sent on the book after a refusal at the market. */
export const BOOK_TAG = "72786e626f6f6b00";

/** A new id for a close on the book: the tag, seven random bytes and a closing `00` — the engine's operation id. */
export function bookCloseId(random: (bytes: Uint8Array) => Uint8Array = (bytes) => globalThis.crypto.getRandomValues(bytes)): Cloid {
  const bytes = random(new Uint8Array(7));
  return `0x${BOOK_TAG}${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}00` as Cloid;
}

/** Whether an order is a close RXN left on the book after a refusal at the market, by its id. */
export function isBookCloid(cloid: string | null | undefined): boolean {
  return typeof cloid === "string" && /^0x[0-9a-f]{32}$/i.test(cloid) && cloid.toLowerCase().startsWith(`0x${BOOK_TAG}`);
}

/** What became of a close sent on the book: how much filled at once, and what waits on the book for the rest. */
export type BookClose = Readonly<{
  coin: string;
  /** Coins asked, as the wire wrote them. */
  size: string;
  /** Its limit; null — the book was not read, so nothing went. */
  price: string | null;
  /** Filled at once, coins. */
  filled: number;
  /**
   * «resting» — waits on the book; «filled» — all of it went; «refused» — Hyperliquid refused this too, or the fallback
   * left before could not be taken off; «unread» — no book or no mark; «band» — the book too far from the mark, nothing
   * went; «waiting» — a close-on-book of another tab or window already rests there, so none went beside it
   * (`bookAlready`); «unknown» — no answer.
   */
  state: "resting" | "filled" | "refused" | "unread" | "band" | "waiting" | "unknown";
  /** Hyperliquid's words when it refused. */
  detail: string | null;
  /** The mark it was held to; absent — not said. */
  mark?: number | null;
  /** How many fallbacks left on the book before came off first; absent — none. */
  replaced?: number;
  /** The close asked now, when the one left before was larger and its size was kept (`size`); absent — the size asked. */
  asked?: string;
  /**
   * The account's orders were not read again right before it went: it went all the same — the one left before was off
   * already, and a position never keeps less of a way out than it had. One another tab or window left meanwhile may rest
   * beside it; reduce-only, together they never close more than is held. Absent — read, as ever.
   */
  unchecked?: true;
}>;

/** What a close on the book closed at once and what waits on the book for the rest, in coins. */
export function bookCloseSplit(b: Pick<BookClose, "size" | "filled">): Readonly<{ now: number; left: number }> {
  const now = Number(Math.max(0, b.filled).toFixed(8));
  return { now, left: Number(Math.max(0, Number(b.size) - now).toFixed(8)) };
}

/** Nothing went on the book: why, as a close's word (`unread`, `band`) — `held` is a close with nothing to close. */
export function bookCloseNone(order: Pick<IntentOrder, "coin" | "size">, plan: Extract<BookPlan, { kind: "none" }>): BookClose {
  return { coin: order.coin, size: order.size, price: plan.price, filled: 0, state: plan.why === "band" ? "band" : "unread", detail: null, mark: plan.mark };
}

/** A close on the book as its leg says: filled at once, resting, or refused. */
export function bookCloseOf(order: IntentOrder, leg: LegOutcome | undefined, answered: boolean): BookClose {
  const base = { coin: order.coin, size: order.size, price: order.price, filled: 0, detail: null };
  if (!answered || !leg) return { ...base, state: "unknown" };
  if (leg.kind === "filled") return { ...base, filled: leg.size, state: leg.size >= Number(order.size) - 1e-12 ? "filled" : "resting" };
  if (leg.kind === "resting" || leg.kind === "waiting" || leg.kind === "success") return { ...base, state: "resting" };
  return { ...base, state: "refused", detail: leg.detail };
}

/** What a close on the book did, in one English sentence for an agent (MCP): what Hyperliquid refused, and what is open. */
export function bookCloseLine(b: Pick<BookClose, "coin" | "size" | "price" | "filled" | "state"> & Partial<Pick<BookClose, "mark" | "replaced" | "asked" | "unchecked">>): string {
  const coin = b.coin.includes(":") ? b.coin.slice(b.coin.indexOf(":") + 1) : b.coin;
  const still = `Hyperliquid would not close ${coin} at the market: its book is too far from the oracle price`;
  const { now, left } = bookCloseSplit(b);
  const kept = b.asked !== undefined ? ` The limit left on the book before asked more, so it stays at ${b.size} ${coin}, not the ${b.asked} ${coin} asked now.` : "";
  const unchecked = b.unchecked ? ` The orders were not read again right before it went: a reduce-only close of ${coin} from elsewhere may wait beside it, and together they never close more than is held.` : "";
  const replaced = ((b.replaced ?? 0) > 0 ? " The limit left on the book before came off first." : "") + kept + unchecked;
  if (b.state === "waiting") return `${still}, and a reduce-only close of ${coin} already waits on the book, so no second one went: the position stays open until it fills.`;
  if (b.state === "filled" && b.price !== null) return `${still}, so it closed ${b.filled} ${coin} as a reduce-only limit at ${b.price}.${replaced}`;
  if (b.state === "resting" && b.price !== null && now > 0) return `${still}; as a reduce-only limit at ${b.price} it closed ${now} ${coin} now, and the rest, ${left} ${coin}, waits on the book and stays open until it fills.${replaced}`;
  if (b.state === "resting" && b.price !== null) return `${still}; a reduce-only limit at ${b.price} now waits on the book, and ${left} ${coin} stays open until it fills.${replaced}`;
  if (b.state === "band") return `${still}, and the book's own price${b.price !== null ? ` (${b.price})` : ""} stands more than ${BOOK_CLOSE_BAND_BPS / 100} % from the mark${typeof b.mark === "number" ? ` (${b.mark})` : ""}: no limit was left on the book, and the position is still open.`;
  if (b.state === "unread") return `${still}, and its book or its mark was not read: the position is still open.`;
  return `${still}, and the reduce-only limit on the book did not go either: the position is still open.`;
}
