// The best venue in the ticket. The engine compares the venues (`engine/best-venue.ts`, its own tests); here the
// ticket's own venue is held to read exactly as the ticket's row — the market order's full price (`full-price.ts`), and
// with the smart order on each way's row (`fill-way.ts` `smartWays`) beside it — with the very rates the ticket counts:
// one rule for the person's own (`exchangeRates`, shared with the ticket and the simple one), a HIP-3 market's share and
// growth mode, RXN's by growth mode and by whether its builder is counted. Another venue's rates follow the same rule from
// what the market data knows of it, and only a venue with the ticket's margin token takes part.
import assert from 'node:assert/strict';
import test from 'node:test';

import { BEST_VENUE_MAX } from '../../engine/best-venue.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { HYPERLIQUID_BASE_MAKER_RATE, ryntraTenthsFor } from '../../engine/ticket.ts';
import { compareVenues, venueInput, venuesToRead } from './best-venue.ts';
import { smartRxnRates, smartWays } from './fill-way.ts';
import { exchangeRates, orderFullPrice } from './full-price.ts';
import { marketRates } from './simple.ts';
import { hyperliquidRateOn } from './tools/quote.ts';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

const BOOK = {
  bids: [{ price: 201.3, size: 4 }, { price: 201.28, size: 12 }, { price: 201.2, size: 40 }],
  asks: [{ price: 201.34, size: 3 }, { price: 201.37, size: 10 }, { price: 201.45, size: 50 }],
};
/* The ticket's market as `useTradeMarket` gives it: the venue's list with the live day on it. */
const market = (over = {}) => ({ asset: 110_002, coin: 'xyz:NVDA', szDecimals: 3, maxLeverage: 10, tiers: null, isolatedOnly: true, mark: 201.33, mid: 201.32, oracle: 201.32, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000055, growth: true, feeScale: 1, ...over });
/* The same market as the comparison reads it. */
const sideOf = (m, book = BOOK, collateral = 0) => ({ coin: m.coin, szDecimals: m.szDecimals, growth: m.growth === true, feeScale: m.feeScale ?? null, mid: m.mid, mark: m.mark, oracle: m.oracle, funding: m.fundingHourly, collateral, book });

/* The ticket's own rates for the market order, as `Ticket.tsx` counts `fullRates` — the person's rule written out. */
function ticketRates(m, rates, counted) {
  const growth = m.growth === true;
  const rxn = counted ? ryntraTenthsFor('market', 'Ioc', growth) / 100_000 : 0;
  return {
    takerRate: hyperliquidRateOn(rates.taker !== null && rates.taker > 0 ? rates.taker : HYPERLIQUID_BASE_TAKER_RATE, m),
    makerRate: hyperliquidRateOn(rates.maker !== null && Number.isFinite(rates.maker) ? rates.maker : HYPERLIQUID_BASE_MAKER_RATE, m),
    rxnRate: rxn,
    rxnMarketRate: rxn,
  };
}

const MARKETS = {
  'HIP-3 in growth mode': market(),
  'HIP-3, no growth, a share of a half': market({ coin: 'xyz:GOLD', growth: false, feeScale: 0.5 }),
  'HIP-3, its share not said': market({ coin: 'io:NVDA', growth: false, feeScale: null }),
  "Hyperliquid's own perps": market({ coin: 'NVDA', growth: false, feeScale: null }),
};
const PROFILES = { 'before a wallet': { taker: null, maker: null }, 'a referral rate and a rebate': { taker: 0.0004, maker: -0.00001 } };

for (const [name, m] of Object.entries(MARKETS)) {
  for (const [who, rates] of Object.entries(PROFILES)) {
    for (const counted of [true, false]) {
      test(`one rule for the person's rates: the ticket's, the simple ticket's and the comparison's — ${name}, ${who}, RXN ${counted ? 'counted' : 'not paid'}`, () => {
        const ticket = ticketRates(m, rates, counted);
        const shared = exchangeRates(rates, m);
        close(shared.takerRate, ticket.takerRate);
        close(shared.makerRate, ticket.makerRate);
        assert.deepEqual(marketRates(rates, m, counted), ticket);
        const input = venueInput(sideOf(m), 'long', rates, counted);
        close(input.rates.takerRate, ticket.takerRate);
        close(input.rates.rxnTake, ticket.rxnRate);
      });
      for (const side of ['long', 'short']) {
        for (const coins of [0.5, 5, 40]) {
          const at = `${name}, ${who}, RXN ${counted ? 'counted' : 'not paid'}, ${side} ${coins}`;
          test(`the ticket's venue: its market order is the ticket's row, figure for figure, and its own oracle the reference — ${at}`, () => {
            const verdict = compareVenues({ side, coins, way: 'urgent' }, sideOf(m), [], rates, counted);
            const full = orderFullPrice({ side, type: 'market', coins, orderMid: m.mid ?? m.mark, szDecimals: m.szDecimals }, BOOK, ticketRates(m, rates, counted));
            const row = verdict.rows[0];
            if (!full.ok) return assert.deepEqual(row.market, { way: 'urgent', ok: false, why: full.why });
            close(row.market.high.allInUsd, full.allInUsd);
            close(row.market.high.allInBps, full.allInBps);
            close(row.market.high.hyperliquidUsd, full.exchangeUsd);
            close(row.market.high.rxnUsd, full.rxnUsd);
            /* The total adds how far its own middle (201.32) stands from its own oracle: here, none. */
            assert.equal(verdict.ref, m.oracle);
            close(row.entryBps, row.market.high.hyperliquidBps + row.market.high.rxnBps + row.market.high.slippageBps + row.gapBps);
            close(row.feesBps, row.market.high.hyperliquidBps + row.market.high.rxnBps);
          });

          test(`with the smart order on, the way picked reads as its own row — beside the market order's verdict — ${at}`, () => {
            const fullRates = ticketRates(m, rates, counted);
            for (const fill of ['passive', 'balanced']) {
              const { ways } = smartWays({ smart: true, fits: true, fill, side, coins, book: BOOK, orderMid: m.mid ?? m.mark, marketMid: m.mid, szDecimals: m.szDecimals, takerRate: fullRates.takerRate, makerRate: fullRates.makerRate, growth: m.growth === true, counted });
              const verdict = compareVenues({ side, coins, way: fill }, sideOf(m), [], rates, counted);
              assert.deepEqual(verdict.rows[0].way, ways.find((w) => w.way === fill), fill);
              assert.deepEqual(verdict.rows[0].market, ways.find((w) => w.way === 'urgent'), `${fill}: the verdict stays the market order's`);
            }
          });
        }
      }
    }
  }
}

test("another venue's rates: the person's own, its share and growth mode, RXN's by growth mode — the ticket's rule", () => {
  const other = { coin: 'io:NVDA', szDecimals: 2, growth: true, feeScale: 1, mid: null, mark: 201.4, oracle: 201.3, funding: -0.00001, collateral: 0, book: BOOK };
  const input = venueInput(other, 'long', { taker: null, maker: null }, true);
  close(input.rates.takerRate, HYPERLIQUID_BASE_TAKER_RATE * 2 * 0.1);
  close(input.rates.makerRate, HYPERLIQUID_BASE_MAKER_RATE * 2 * 0.1);
  assert.deepEqual({ rxnPostOnly: input.rates.rxnPostOnly, rxnAlgoRest: input.rates.rxnAlgoRest, rxnTake: input.rates.rxnTake }, smartRxnRates(true, true));
  /* No middle in the market data yet: the mark bounds its market order, as the ticket's would. */
  assert.equal(input.orderMid, 201.4);
  assert.equal(input.marketMid, null);
  assert.equal(input.funding, -0.00001);
  assert.equal(input.oracle, 201.3);
  assert.equal(input.collateral, 0);
  assert.equal(input.stale, false);
  close(input.cap, 203.31);
  assert.equal(venueInput({ ...other, book: null, stale: true }, 'long', { taker: null, maker: null }, true).stale, true);
  const unpaid = venueInput(other, 'short', { taker: 0.0004, maker: 0.0001 }, false).rates;
  assert.deepEqual([unpaid.rxnPostOnly, unpaid.rxnAlgoRest, unpaid.rxnTake], [0, 0, 0]);
  close(unpaid.takerRate, 0.0004 * 2 * 0.1);
});

test('the books read: the busiest other venues, at most four besides the ticket’s own', () => {
  const volume = { a: 5, b: 50, c: 0, d: 20, e: 10, f: 30 };
  assert.deepEqual(venuesToRead('c', ['a', 'b', 'c', 'd', 'e', 'f'], (c) => volume[c]), ['b', 'f', 'd', 'e']);
  assert.equal(BEST_VENUE_MAX - 1, 4);
  assert.deepEqual(venuesToRead('a', ['a'], () => 0), []);
  assert.deepEqual(venuesToRead('a', ['a', 'x', 'y'], () => 1), ['x', 'y']);
});

test('a cheaper venue elsewhere, same price, same margin: named, by its fees in growth mode', () => {
  const here = sideOf(market({ coin: 'xyz:SNDK', growth: false, feeScale: 1, szDecimals: 2 }));
  const there = { ...sideOf(market({ coin: 'io:SNDK', szDecimals: 2 })), mid: 201.3 };
  const verdict = compareVenues({ side: 'long', coins: 2, way: 'urgent' }, here, [there], { taker: null, maker: null }, true);
  assert.equal(verdict.best, 'io:SNDK');
  assert.equal(verdict.saving.why, 'growth');
  assert.ok(verdict.saving.bps > 8, String(verdict.saving.bps));
});

test('the same venue with its margin in USDH: said, never cheaper — the USDC would lie idle', () => {
  const here = sideOf(market({ coin: 'xyz:SNDK', growth: false, feeScale: 1, szDecimals: 2 }));
  const felix = { ...sideOf(market({ coin: 'flx:SNDK', szDecimals: 2 }), BOOK, 360), mid: 201.3 };
  const verdict = compareVenues({ side: 'long', coins: 2, way: 'urgent' }, here, [felix], { taker: null, maker: null }, true);
  assert.equal(verdict.rows[1].state, 'margin');
  assert.equal(verdict.best, 'xyz:SNDK');
  assert.equal(verdict.saving, null);
});
