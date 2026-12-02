/**
 * The best venue for a market: the same thing — a stock, gold, a pre-IPO company — often trades on
 * Hyperliquid's own perps and on several HIP-3 dexes, each with its own book, price, fee and funding. For the size in the
 * ticket this says, venue by venue, what entering at the market costs all in — from one price for all, the spread and
 * depth of its book, Hyperliquid's fee there (a HIP-3 dex's own share, growth mode) and RXN's — what funding costs or pays
 * this hour, and how much the book holds; then which venue is the cheapest entry and why. It only compares: moving to
 * another venue is the person's press, a change of market, and the ticket and its Review as always.
 *
 * - **One price for all** (`ref`): the oracle of the venue the ticket is on — its middle where there is none. Each venue
 *   is its market order's full price on its own book, counted by the very function that counts the ticket's row
 *   (`wayPrice("urgent")`, `engine/smart-order.ts`), and how far its middle stands from that price for this side
 *   (`gapBps`): a book a step wide that stands 23 bps dearer is 23 bps dearer to enter. The entry (`entryBps`) is its
 *   fees, its book's slippage and the gap together — what venues are ranked by, uncut: two venues both below the
 *   reference keep their difference. It is said as it is, with its sign («−18.6 bps against the reference»): the very
 *   figure the verdict stands on. Below zero, a venue's price is better than the reference by more than its costs — not a
 *   gain promised, and never «no fee»: the fees (`feesBps`) are said apart, never as nothing while they are paid.
 * - **Another contract**: a middle more than `BEST_VENUE_APART` from the middle of the ticket's venue is not the same
 *   thing at another price (`CL` and `USOIL`, a pre-IPO company's two listings): no verdict on it, said as another
 *   contract. Middle against middle — a ticket's venue standing apart from its own oracle does not make every other one
 *   «another contract».
 * - **Another margin**: a venue whose margin is held in another token (`collateral`, e.g. USDH) would leave the
 *   person's own token idle: no verdict on it, said as its margin. A token not read on either side is not the same one.
 * - **The verdict** is the market order's, whatever way the ticket sends: a post-only order counts only fees, and a venue
 *   in growth mode would always «win» with a spread of 150 bps. The way picked is shown beside it, for reference only.
 * - **Never kinder**: a size the visible book does not hold within the market order's bound, an empty or one-sided book —
 *   «too thin», no figure; a rate not known — no figure; a book no longer live — no figure, said as such. A venue is the
 *   cheaper only by more than `BEST_VENUE_MIN_BPS`, and a saving is said rounded down (`bpsDown`, `usdDown`).
 *
 * One size for all: the same dollars at each venue's own middle — the coins of the ticket on its own venue, and on
 * another the coins those dollars buy there.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { smartMid, urgentBound, wayPrice, type FillWay, type SmartBook, type SmartRates, type WayCost, type WayPrice } from "./smart-order.ts";

/** The least difference that names another venue the cheaper: a tenth of a basis point, the step the figures are said in. */
export const BEST_VENUE_MIN_BPS = 0.1;

/** The most venues compared at once — the ticket's own and the busiest others: each is one more book held. */
export const BEST_VENUE_MAX = 5;

/** A middle further than this from the reference is another contract, not the same thing at another price. */
export const BEST_VENUE_APART = 0.02;

/** One venue of the market, as the ticket knows it now. */
export type VenueInput = Readonly<{
  coin: string;
  /** Its book now, live — null while it is not read, or no longer live (`stale`). */
  book: SmartBook | null;
  /** A book came, but its depth is older than the ticket prices from: no figure, said as not live — never «reading» for ever. */
  stale?: boolean;
  szDecimals: number;
  /** Hyperliquid's rates there (its share and growth mode in) and RXN's, fractions — as the ticket counts them. */
  rates: SmartRates;
  /** Whether the venue's market is in growth mode: a reason RXN names when fees make the difference. */
  growth: boolean;
  /** The middle the market order's bound is taken from (the ticket's own); null — the book's. */
  orderMid: number | null;
  /** The middle a post-only is checked against (`market.mid`); null — the book's. */
  marketMid: number | null;
  /** Balanced's worst price on this venue; null without a book. */
  cap: number | null;
  /** This hour's funding rate, a fraction: positive — longs pay shorts; null — not known. */
  funding: number | null;
  /** Hyperliquid's oracle price there: funding is paid on it, and the ticket's venue's is the reference of all. */
  oracle: number | null;
  /** The spot token its margin is held in (0 — USDC); null — not said. Only venues with the ticket's own are compared. */
  collateral: number | null;
}>;

/** The order compared: its side, its coins on the ticket's venue, and the way the ticket sends it. */
export type VenueOrder = Readonly<{ side: "long" | "short"; coins: number; way: FillWay }>;

/**
 * Where a venue stands in the comparison: compared (`ok`); its book not read yet (`reading`) or no longer live (`stale`);
 * another contract (`apart`); its margin in another token (`margin`). Only `ok` takes part in the verdict.
 */
export type VenueState = "ok" | "reading" | "stale" | "apart" | "margin";

export type VenueRow = Readonly<{
  coin: string;
  state: VenueState;
  /** Entering at the market now on its own book — the ticket's own count (`wayPrice("urgent")`), what the verdict stands on. */
  market: WayPrice;
  /** The way the ticket sends when it is not the market order (Passive, Balanced): for reference, never in the verdict. */
  way: WayPrice | null;
  /** The coins the same dollars buy there. */
  coins: number;
  /** The book's middle; null without a book. */
  mid: number | null;
  /** Its middle against the reference for this side, in basis points of the order: positive — dearer; null without a middle. */
  gapBps: number | null;
  /** The entry from the reference — fees, the book's slippage and the gap, uncut: what venues are ranked by; null without a figure. */
  entryBps: number | null;
  entryUsd: number | null;
  /** The fees of its market order — Hyperliquid's and RXN's — paid whatever the price; null without a figure. */
  feesBps: number | null;
  feesUsd: number | null;
  /** Funding this hour for this side, in basis points of the position and in dollars: positive — it pays; null — not known. */
  fundingBps: number | null;
  fundingUsd: number | null;
  /** Dollars resting on the side the order takes, within the market order's bound — what could fill now; null without a book. */
  depthUsd: number | null;
  /** The token its margin is held in, as given. */
  collateral: number | null;
}>;

/** Why the cheaper venue is cheaper: its price, its book (spread and depth), its fees, or its fees in growth mode. */
export type VenueWhy = "price" | "book" | "fees" | "growth";

export type VenueVerdict = Readonly<{
  /** Every venue in the order given; the first is the one the ticket is on. */
  rows: readonly VenueRow[];
  /** The dollars compared: the ticket's coins at its venue's middle; null without that middle. */
  usd: number | null;
  /** The price every venue is counted from: the ticket's venue's oracle, or its middle. */
  ref: number | null;
  /** The cheapest entry among the venues compared, the ticket's own on a tie; null when none has a figure. */
  best: string | null;
  /** How much less `best` costs than the ticket's venue, and why — only when it is another venue and both have a figure. */
  saving: Readonly<{ bps: number; usd: number; why: VenueWhy }> | null;
  /** Other venues whose book is not read yet: a «cheapest here» waits for them. */
  unread: number;
  /** Other venues that take part (`ok`): none — every other one is another contract or another margin. */
  compared: number;
  /** Other venues of the same contract and margin whose book is no longer live: a «cheapest here» says how many it compared. */
  stale: number;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The dearer outcome of a way: the one a comparison is never kinder than. */
export const dearer = (price: WayPrice): WayCost | null => (price.ok ? price.high : null);

/** Dollars resting on one side of a book, best level first, never past `bound`. */
export function depthWithin(levels: SmartBook["bids"], isBuy: boolean, bound: number): number {
  let usd = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    if (isBuy ? level.price > bound : level.price < bound) break;
    usd += level.price * level.size;
  }
  return usd;
}

/**
 * Funding on a position of `coins` this hour, for this side: Hyperliquid's hourly rate on the position's value at its
 * oracle price — a long pays a positive rate, a short a negative one. Positive here: the side pays; negative: it is paid.
 */
export function fundingFor(side: "long" | "short", coins: number, rate: number | null, price: number | null): Readonly<{ bps: number; usd: number }> | null {
  if (typeof rate !== "number" || !Number.isFinite(rate) || !positive(coins) || !positive(price)) return null;
  const pays = side === "long" ? rate : -rate;
  return { bps: pays * 10_000, usd: coins * price * pays };
}

/** Basis points as said rounded down at `places` decimals — a saving, or what is received, never said larger. */
export function bpsDown(bps: number, places = 1): string {
  const step = 10 ** places;
  return (Math.floor(Math.abs(bps) * step + 1e-9) / step).toFixed(places);
}

/** Basis points as said rounded up at `places` decimals — what is paid, never said smaller. */
export function bpsUp(bps: number, places = 1): string {
  const step = 10 ** places;
  return (Math.ceil(Math.abs(bps) * step - 1e-9) / step).toFixed(places);
}

/**
 * Basis points with their sign, rounded towards the dearer side at a tenth: a cost up, a figure below zero towards zero —
 * «13.1», «−18.6», never kinder than counted. Zero is «0.0».
 */
export function bpsSigned(bps: number): string {
  const up = Math.ceil(bps * 10 - 1e-9) / 10;
  return `${up < 0 ? "−" : ""}${Math.abs(up).toFixed(1)}`;
}

/** Dollars as said rounded down, a tenth of a cent under a dollar: «$0.428», «$12.30» — a saving never said larger. */
export function usdDown(usd: number): string {
  const places = Math.abs(usd) < 1 ? 3 : 2;
  const down = Math.floor(Math.abs(usd) * 10 ** places + 1e-9) / 10 ** places;
  return `$${down.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places })}`;
}

/** The book's state for the comparison: no book and none came — reading; one came and went old — stale. */
const unreadOf = (venue: VenueInput): VenueState | null => (venue.book ? null : venue.stale ? "stale" : "reading");

/** One venue for this many dollars: the coins they buy at its middle, its prices there, its gap to the reference, funding, depth. */
function rowOf(order: VenueOrder, venue: VenueInput, coins: number | null, sized: boolean, ref: number | null, state: VenueState): VenueRow {
  const mid = smartMid(venue.book);
  const size = coins ?? 0;
  const isBuy = order.side === "long";
  const input = { side: order.side, coins: size, book: venue.book, orderMid: venue.orderMid, marketMid: venue.marketMid, szDecimals: venue.szDecimals, cap: venue.cap, rates: venue.rates };
  /* No book: nothing to price. A book with no middle — empty, or one side only — cannot fill this size: «too thin». */
  const price = (way: FillWay): WayPrice => (venue.book === null ? { way, ok: false, why: "NO_BOOK" } : mid === null ? { way, ok: false, why: sized ? "THIN" : "NO_SIZE" } : wayPrice(way, input));
  const market = price("urgent");
  const way = order.way === "urgent" ? null : price(order.way);
  const gapBps = mid !== null && positive(ref) ? ((isBuy ? mid - ref : ref - mid) / mid) * 10_000 : null;
  const cost = dearer(market);
  const entryBps = cost && gapBps !== null ? cost.hyperliquidBps + cost.rxnBps + cost.slippageBps + gapBps : null;
  /* Basis points of the order's dollars at its own middle — the base every figure of the way is counted on. */
  const usdOf = (bps: number | null) => (bps !== null && mid !== null ? (bps * size * mid) / 10_000 : null);
  const bound = mid === null ? null : urgentBound(order.side, positive(venue.orderMid) ? venue.orderMid : mid, venue.szDecimals);
  const depthUsd = venue.book && bound !== null ? depthWithin(isBuy ? venue.book.asks : venue.book.bids, isBuy, bound) : null;
  const funding = fundingFor(order.side, size, venue.funding, positive(venue.oracle) ? venue.oracle : mid);
  return { coin: venue.coin, state, market, way, coins: size, mid, gapBps, entryBps, entryUsd: usdOf(entryBps), feesBps: cost ? cost.hyperliquidBps + cost.rxnBps : null, feesUsd: cost ? cost.hyperliquidUsd + cost.rxnUsd : null, fundingBps: funding?.bps ?? null, fundingUsd: funding?.usd ?? null, depthUsd, collateral: venue.collateral };
}

/** What makes the difference between two entries: the price, the book (spread and depth) or the fees — growth mode's, where it is. */
function whyOf(here: VenueRow, best: VenueRow, hereVenue: VenueInput, bestVenue: VenueInput): VenueWhy {
  const a = dearer(here.market)!;
  const b = dearer(best.market)!;
  const parts: readonly (readonly [VenueWhy, number])[] = [
    ["price", (here.gapBps ?? 0) - (best.gapBps ?? 0)],
    ["book", a.slippageBps - b.slippageBps],
    ["fees", a.hyperliquidBps + a.rxnBps - (b.hyperliquidBps + b.rxnBps)],
  ];
  const [why] = parts.reduce((top, part) => (part[1] > top[1] ? part : top));
  return why === "fees" && bestVenue.growth && !hereVenue.growth ? "growth" : why;
}

/**
 * The venues compared for this order: `venues[0]` is the one the ticket is on, the rest the same market elsewhere. Each
 * is priced for the same dollars, from the ticket's venue's oracle; the cheapest entry by its total — the ticket's own
 * venue unless another, of the same contract and margin, is cheaper by more than `BEST_VENUE_MIN_BPS`.
 */
export function bestVenue(order: VenueOrder, venues: readonly VenueInput[]): VenueVerdict {
  const here = venues[0];
  if (!here) return { rows: [], usd: null, ref: null, best: null, saving: null, unread: 0, compared: 0, stale: 0 };
  const hereMid = smartMid(here.book) ?? (positive(here.orderMid) ? here.orderMid : null);
  const ref = positive(here.oracle) ? here.oracle : hereMid;
  const usd = positive(order.coins) && hereMid !== null ? order.coins * hereMid : null;
  const rows = venues.map((venue, i) => {
    if (i === 0) return rowOf(order, venue, positive(order.coins) ? order.coins : null, positive(order.coins), ref, unreadOf(venue) ?? "ok");
    const mid = smartMid(venue.book);
    const coins = usd !== null && mid !== null ? usd / mid : null;
    /* Another token of margin is said whatever its book; another contract once its middle is read. */
    const sameMargin = venue.collateral !== null && venue.collateral === here.collateral;
    const state: VenueState = !sameMargin ? "margin" : (unreadOf(venue) ?? (mid !== null && hereMid !== null && Math.abs(mid / hereMid - 1) > BEST_VENUE_APART ? "apart" : "ok"));
    return rowOf(order, venue, coins, usd !== null, ref, state);
  });
  const unread = rows.filter((r, i) => i > 0 && r.state === "reading").length;
  const compared = rows.filter((r, i) => i > 0 && r.state === "ok").length;
  const stale = rows.filter((r, i) => i > 0 && r.state === "stale").length;
  let at = -1;
  rows.forEach((row, i) => {
    if (row.state !== "ok" || row.entryBps === null) return;
    if (at < 0 || row.entryBps < rows[at]!.entryBps!) at = i;
  });
  if (at < 0) return { rows, usd, ref, best: null, saving: null, unread, compared, stale };
  const own = rows[0]!;
  const cheapest = rows[at]!;
  /* A tie, or a difference smaller than the figures are said in, stays where it is. */
  if (own.entryBps !== null && own.entryBps - cheapest.entryBps! <= BEST_VENUE_MIN_BPS + 1e-9) return { rows, usd, ref, best: here.coin, saving: null, unread, compared, stale };
  const saving = own.entryBps !== null && own.entryUsd !== null && at > 0 ? { bps: own.entryBps - cheapest.entryBps!, usd: own.entryUsd - cheapest.entryUsd!, why: whyOf(own, cheapest, here, venues[at]!) } : null;
  return { rows, usd, ref, best: cheapest.coin, saving, unread, compared, stale };
}
