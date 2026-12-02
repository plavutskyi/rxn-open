/**
 * Spot through the trade tools: buy or sell a perp's spot pair on Hyperliquid, and cancel a resting spot order
 * — the engine's quote (`engine/spot-order.ts`), then one order through the same engine as every other (its preflight,
 * its id, its expiry, «never sent twice»), signed by the same RXN key.
 *
 * - **The balances are read before anything is signed**: the account's spot balance of the base and of the quote, free
 *   of holds (`spotClearinghouseState`, the reader the outcome markets use) — a sale of a token not held is refused here,
 *   never sent.
 * - **RXN's builder rides on a sale only** at its rate (0.02 % on an order that may take, 0 on post-only), and on a buy
 *   at 0 — builder codes do not apply to a spot buy (`spotBuilder`); none at all where Hyperliquid does not pay it or the
 *   person's approved ceiling does not cover it.
 * - **The account's day limit** is asked before a buy, as before every action that adds risk — and a page's own
 *   gate with it (`order-gate.ts`); a sale adds none.
 * - **No book, no order**: a book the page holds no longer (`book: null`) or a read that did not answer refuses the
 *   order as `NO_BOOK`; a book from the page carries how long ago the venue last spoke of it (`priceAgeMs`), and past
 *   the longest the socket ever stays quiet about a book (`BOOK_QUIET_MS`) the engine stops it as STALE. A book read
 *   here, at the press, is the venue's of now.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { quoteSpot, spotBuilder, type SpotBook, type SpotQuote, type SpotRequest, type SpotTicketPair } from '../../../engine/spot-order.ts';
import type { Intent, IntentSpec, RunInput } from '../../../engine/intent.ts';
import type { DayAction } from '../../../engine/day-limit.ts';
import type { GateCarry } from '../../order-gate.ts';
import type { DayGated } from './day.ts';
import type { OutcomeHoldings } from './outcome.ts';
import type { DepthBook } from './quote.ts';
import type { ToolOutcome } from './types.ts';
import { BOOK_QUIET_MS } from '../../spot/fresh.ts';

/** What the page knows of the pair at the press: the pair itself, its middle, its book and how long ago the venue spoke of it. */
/** `moved` — a resting order moved by a cancel and a new one: placed again, not weighed by the page's gate as new. */
export type SpotLive = Readonly<{ pair: SpotTicketPair; mid: number | null; book?: SpotBook | null; priceAgeMs?: number | null; moved?: boolean }>;

export type SpotOutcome = ToolOutcome & Readonly<{ quote: SpotQuote | null }>;

type Standing = Readonly<{ address: string; approvedTenths: number }> | null;

export type SpotDeps = Readonly<{
  /** Spot trades only where the build names it (`RXN_SPOT_TRADE`); off when not said. */
  on: boolean;
  holdings: () => Promise<OutcomeHoldings>;
  book: (coin: string) => Promise<DepthBook | null>;
  rates: () => Promise<Readonly<{ builderRides: boolean; standing: Standing }>>;
  /** The account's own spot rates; Hyperliquid's base tier while not known. */
  spotRates?: () => Readonly<{ taker: number | null; maker: number | null }> | null;
  /**
   * The day limit's check — and the page's own gate, for an order that adds risk (`order`; `moved` — an order already let
   * through, placed again): what stops it, and the gate's hold to let go when it stops before it is signed.
   */
  dayGate: (action: DayAction & GateCarry) => Promise<DayGated>;
  run: (spec: IntentSpec, input?: RunInput) => Promise<Intent>;
  outcomeOf: (intent: Intent) => ToolOutcome;
}>;

const refused = (problems: readonly string[], quote: SpotQuote | null = null): SpotOutcome => ({ ok: false, state: 'refused', id: null, problems, legs: [], detail: null, quote });

export function spotTools(deps: SpotDeps) {
  return {
    /**
     * Buy or sell a spot pair: the quote on the balances just read and the book given (or read now), then one order.
     * `live.pair` is the pair the page shows beside the perp — its id, its coin, its tokens, its lot.
     */
    async placeSpot(request: SpotRequest, live: SpotLive): Promise<SpotOutcome> {
      if (!deps.on) return refused(['NOT_ENABLED']);
      const { pair } = live;
      const [holdings, rate] = await Promise.all([deps.holdings(), deps.rates()]);
      const book = live.book !== undefined ? live.book : await deps.book(pair.coin).catch(() => null);
      /* No book — the page's went down, or the read did not answer: nothing to walk a market order through or to place
         a limit beside, so nothing is sent. Never the middle moved by a guess. */
      if (!book || (book.bids.length === 0 && book.asks.length === 0)) return refused(['NO_BOOK']);
      const balances = { base: holdings.tokens.get(pair.base) ?? 0, quote: holdings.tokens.get(pair.quote) ?? 0 };
      const quote = quoteSpot({ request, pair, mid: live.mid, book, balances, rates: deps.spotRates?.() ?? null, builderRides: rate.builderRides });
      if (quote.problem || !quote.orders || !quote.price) return refused([quote.problem ?? 'NO_PRICE'], quote);
      const buying = request.side === 'buy';
      const gate = await deps.dayGate({ opens: buying, valueUsd: quote.notional, leverage: null, order: { kind: 'spot', coin: pair.coin, side: request.side, size: quote.sizeNumber, price: quote.average ?? Number(quote.price) }, moved: live.moved === true });
      if (gate.problems.length > 0) return refused(gate.problems, quote);
      const builder = rate.builderRides && rate.standing ? spotBuilder(request.side, quote.ryntraTenths, rate.standing.address) : null;
      const spec: IntentSpec = { kind: 'place', orders: quote.orders, grouping: 'na', builder };
      const price = Number(quote.price);
      const input: RunInput = {
        midOf: (coin) => (coin === pair.coin ? (live.mid ?? price) : null),
        required: buying ? quote.held : null,
        available: buying ? balances.quote : null,
        builderApproved: rate.standing?.approvedTenths ?? null,
        priceAgeMs: live.priceAgeMs ?? null,
        maxPriceAgeMs: BOOK_QUIET_MS,
      };
      const outcome = deps.outcomeOf(await deps.run(spec, input));
      /* Stopped before it was signed: nothing of it is on its way. */
      if (outcome.state === 'refused') gate.release();
      return { ...outcome, quote };
    },

    /** Cancel a resting spot order by Hyperliquid's id — and with `more`, the pair's others in the same action. A way out, never stopped. */
    async cancelSpot(request: Readonly<{ coin: string; asset: number; oid: number; more?: readonly number[] }>): Promise<ToolOutcome> {
      const oids = [request.oid, ...(request.more ?? []).filter((oid) => oid !== request.oid)];
      return deps.outcomeOf(await deps.run({ kind: 'cancel', by: 'oid', cancels: oids.map((oid) => ({ asset: request.asset, coin: request.coin, oid })) }));
    },
  };
}
