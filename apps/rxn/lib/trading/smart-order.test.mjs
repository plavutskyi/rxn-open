// The smart order in the ticket. The engine counts the three ways (`engine/smart-order.ts`, its own tests); here
// its figures are held equal to the ticket's full price (`full-price.ts`) for the same orders — Passive as a
// post-only limit at the best price, Urgent as the market order, Balanced's take as a market order inside its worst
// price — and each way is held to the order the ticket sends for it, with RXN's rate on it.
import assert from 'node:assert/strict';
import test from 'node:test';

import { smartPrices, wayPrice } from '../../engine/smart-order.ts';
import { FORM_DEFAULT, requestOf } from './form.ts';
import { fullPrice, orderFullPrice } from './full-price.ts';
import { BOOK_STALE_MS, passiveVerdict, pressPassive, smartRxnRates, smartTicket, smartWays, wayCarries, wayForm, waysShown } from './fill-way.ts';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

const BOOKS = {
  tight: {
    bids: [{ price: 64_210, size: 0.4 }, { price: 64_205, size: 1.2 }, { price: 64_180, size: 3 }, { price: 63_900, size: 12 }],
    asks: [{ price: 64_212, size: 0.3 }, { price: 64_220, size: 0.9 }, { price: 64_260, size: 2.5 }, { price: 64_600, size: 9 }],
  },
  wide: {
    bids: [{ price: 2.401, size: 500 }, { price: 2.39, size: 4_000 }, { price: 2.36, size: 20_000 }],
    asks: [{ price: 2.409, size: 300 }, { price: 2.42, size: 5_000 }, { price: 2.44, size: 15_000 }],
  },
};
const RATES = { takerRate: 0.00045, makerRate: 0.00015, rxnPostOnly: 0, rxnAlgoRest: 0.0001, rxnTake: 0.0002 };
const fullRates = (rxnRate) => ({ takerRate: RATES.takerRate, makerRate: RATES.makerRate, rxnRate, rxnMarketRate: RATES.rxnTake });
const mid = (book) => (book.bids[0].price + book.asks[0].price) / 2;

const same = (cost, full) => {
  assert.equal(full.ok, true);
  close(cost.price, full.average);
  close(cost.slippageUsd, full.slippageUsd);
  close(cost.hyperliquidUsd, full.exchangeUsd);
  close(cost.rxnUsd, full.rxnUsd);
  close(cost.allInUsd, full.allInUsd);
  close(cost.allInBps, full.allInBps);
  assert.equal(cost.maker, full.maker);
};

for (const [name, book] of Object.entries(BOOKS)) {
  for (const side of ['long', 'short']) {
    const sizes = name === 'tight' ? [0.01, 0.3, 1, 5, 20] : [10, 400, 5_000, 25_000];
    for (const coins of sizes) {
      const at = `${name} ${side} ${coins}`;
      const own = side === 'long' ? book.bids[0].price : book.asks[0].price;
      const cap = side === 'long' ? own * 1.01 : own * 0.99;
      const input = { side, coins, book, orderMid: mid(book), szDecimals: name === 'tight' ? 5 : 0, cap, rates: RATES };

      test(`Urgent is the ticket's market order, figure for figure — ${at}`, () => {
        const urgent = wayPrice('urgent', input);
        const full = orderFullPrice({ side, type: 'market', coins, orderMid: mid(book), szDecimals: input.szDecimals }, book, fullRates(RATES.rxnTake));
        if (!full.ok) return assert.deepEqual(urgent, { way: 'urgent', ok: false, why: full.why });
        same(urgent.low, full);
      });

      test(`Passive is a post-only limit at the best price of its side — ${at}`, () => {
        const passive = wayPrice('passive', input);
        const full = orderFullPrice({ side, type: 'limit', tif: 'Alo', price: own, coins, orderMid: mid(book), szDecimals: input.szDecimals }, book, fullRates(RATES.rxnPostOnly));
        same(passive.low, full);
      });

      test(`Balanced: resting, a post-only at the best price at the algorithm's rate; taken, a market order inside its worst price — ${at}`, () => {
        const balanced = wayPrice('balanced', input);
        const urgent = wayPrice('urgent', input);
        const bound = side === 'long' ? Math.min(cap, urgent.ok ? urgent.bound : Infinity) : Math.max(cap, urgent.ok ? urgent.bound : 0);
        const taken = fullPrice({ side, book, coins, how: { kind: 'take', bound }, takerRate: RATES.takerRate, makerRate: RATES.makerRate, rxnRate: RATES.rxnTake });
        const other = side === 'long' ? book.asks[0].price : book.bids[0].price;
        if (side === 'long' ? other > cap : other < cap) return assert.deepEqual(balanced, { way: 'balanced', ok: false, why: 'PAST_CAP' });
        if (!taken.ok) return assert.deepEqual(balanced, { way: 'balanced', ok: false, why: 'THIN' });
        const rests = fullPrice({ side, book, coins, how: { kind: 'rest', rungs: [{ price: own, coins }] }, takerRate: RATES.takerRate, makerRate: RATES.makerRate, rxnRate: RATES.rxnAlgoRest });
        same(balanced.low, rests);
        same(balanced.high, taken);
      });
    }
  }
}

test('the ways stand on the Market tab alone', () => {
  assert.equal(waysShown({ kind: 'market' }), true);
  for (const kind of ['limit', 'stop', 'chase', 'scale', 'twap', 'trailing']) assert.equal(waysShown({ kind }), false);
});

test('each way is sent as the order RXN already sends: post-only at the best price, a chase that takes after 30 s, the market order', () => {
  const form = { ...FORM_DEFAULT, kind: 'market', amount: '50', chaseCap: '70000', chaseTake: null };
  assert.equal(wayForm(form, 'urgent', 64_210, 5), form);
  const passive = wayForm(form, 'passive', 64_210, 5);
  assert.deepEqual({ kind: passive.kind, tif: passive.tif, price: passive.price }, { kind: 'limit', tif: 'Alo', price: '64210' });
  /* The best price read, as Hyperliquid takes a price. */
  assert.equal(wayForm(form, 'passive', 2.40149, 0).price, '2.4015');
  /* No book yet: no price — the order waits for one, never a price made up. */
  assert.equal(wayForm(form, 'passive', null, 5).price, '');
  const balanced = wayForm(form, 'balanced', 64_210, 5);
  /* The chase tab's own worst price and choice are not carried over: 1 % from the start, the rest at the market after 30 s. */
  assert.deepEqual({ kind: balanced.kind, chaseCap: balanced.chaseCap, chaseTake: balanced.chaseTake }, { kind: 'chase', chaseCap: '', chaseTake: 30 });
  /* Off the Market tab nothing changes. */
  const limit = { ...form, kind: 'limit', price: '60000' };
  assert.equal(wayForm(limit, 'passive', 64_210, 5), limit);
});

test('the requests: Passive a post-only limit with its TP and SL, Balanced a chase by the algorithm, Urgent the market order', () => {
  const form = { ...FORM_DEFAULT, kind: 'market', amount: '50', tpsl: true, tp: '70000', sl: '60000' };
  const passive = requestOf(wayForm(form, 'passive', 64_210, 5), 'BTC', 'long', 3, 'isolated');
  assert.equal(passive.type, 'limit');
  assert.equal(passive.tif, 'Alo');
  assert.equal(passive.price, 64_210);
  assert.equal(passive.tp, 70_000);
  assert.equal(passive.sl, 60_000);
  assert.equal(passive.algo, undefined);
  const plain = { ...form, tpsl: false };
  const balanced = requestOf(wayForm(plain, 'balanced', 64_210, 5), 'BTC', 'long', 3, 'isolated', 64_210);
  assert.equal(balanced.type, 'limit');
  assert.equal(balanced.tif, 'Alo');
  assert.equal(balanced.algo, true);
  const urgent = requestOf(wayForm(form, 'urgent', 64_210, 5), 'BTC', 'long', 3, 'isolated');
  assert.equal(urgent.type, 'market');
});

test('Balanced carries no TP or SL and no size by risk; the other ways carry both; what only reduces has neither', () => {
  const plain = { tpsl: false, unit: 'margin', reduceOnly: false };
  for (const way of ['passive', 'balanced', 'urgent']) assert.equal(wayCarries(plain, way), true);
  assert.equal(wayCarries({ ...plain, tpsl: true }, 'balanced'), false);
  assert.equal(wayCarries({ ...plain, unit: 'risk' }, 'balanced'), false);
  assert.equal(wayCarries({ ...plain, tpsl: true }, 'passive'), true);
  assert.equal(wayCarries({ ...plain, unit: 'risk' }, 'urgent'), true);
  assert.equal(wayCarries({ tpsl: true, unit: 'coins', reduceOnly: true }, 'balanced'), true);
});

test("RXN's rate on each way, never lowered: post-only by hand 0, an algorithm's post-only 1 bp, an order that takes 2 bps — 0.5 bps on a growth-mode market", () => {
  assert.deepEqual(smartRxnRates(false, true), { rxnPostOnly: 0, rxnAlgoRest: 0.0001, rxnTake: 0.0002 });
  assert.deepEqual(smartRxnRates(true, true), { rxnPostOnly: 0, rxnAlgoRest: 0.00005, rxnTake: 0.00005 });
  /* RXN's builder not paid now: no RXN fee on any way, as the ticket counts it. */
  assert.deepEqual(smartRxnRates(false, false), { rxnPostOnly: 0, rxnAlgoRest: 0, rxnTake: 0 });
});

test('the three at once, with RXN rates from the ticket: each way names its RXN fee in dollars', () => {
  const book = BOOKS.tight;
  const prices = smartPrices({ side: 'long', coins: 0.2, book, orderMid: mid(book), szDecimals: 5, cap: 64_852, rates: { takerRate: 0.00045, makerRate: 0.00015, ...smartRxnRates(false, true) } });
  const [passive, balanced, urgent] = prices;
  assert.equal(passive.low.rxnUsd, 0);
  close(balanced.low.rxnUsd, 0.2 * 64_210 * 0.0001);
  close(urgent.low.rxnUsd, 0.2 * 64_212 * 0.0002);
  assert.ok(passive.low.allInBps < urgent.low.allInBps);
});

/* ------------------------------------------------------------------ the flag, the press -- */

const TICKET_FORM = { ...FORM_DEFAULT, kind: 'market', amount: '50' };
const ticketInput = (over = {}) => ({ on: true, form: TICKET_FORM, fill: 'passive', side: 'long', bestBid: 64_210, bestAsk: 64_212, mid: 64_211, szDecimals: 5, ...over });

test('off — the build without RXN_SMART — the ticket is as it was: the form as typed, no ways, nothing counted', () => {
  for (const fill of ['passive', 'balanced', 'urgent']) {
    const off = smartTicket(ticketInput({ on: false, fill }));
    assert.deepEqual(off, { smart: false, fits: true, sent: TICKET_FORM, restAt: null });
    assert.equal(off.sent, TICKET_FORM, 'the very form, not a copy');
  }
  assert.deepEqual(smartWays({ smart: false, fits: true, fill: 'balanced', side: 'long', coins: 1, book: BOOKS.tight, orderMid: 64_211, marketMid: 64_211, szDecimals: 5, takerRate: 0.00045, makerRate: 0.00015, growth: false, counted: true }), { ways: null, wayLine: null, lean: false });
});

test('on: Passive rests at the best bid, Balanced is a chase, Urgent the form as typed; Balanced with TP/SL keeps the market order counted', () => {
  assert.deepEqual([smartTicket(ticketInput()).sent.kind, smartTicket(ticketInput()).sent.price, smartTicket(ticketInput()).restAt], ['limit', '64210', 64_210]);
  assert.equal(smartTicket(ticketInput({ fill: 'balanced' })).sent.kind, 'chase');
  assert.equal(smartTicket(ticketInput({ fill: 'urgent' })).sent, TICKET_FORM);
  const exits = smartTicket(ticketInput({ fill: 'balanced', form: { ...TICKET_FORM, tpsl: true } }));
  assert.deepEqual([exits.fits, exits.sent.kind], [false, 'market']);
  /* Off the Market tab nothing changes, the flag on or not. */
  const limit = { ...TICKET_FORM, kind: 'limit', price: '60000' };
  assert.equal(smartTicket(ticketInput({ form: limit })).sent, limit);
});

test('smartWays: the three for this size, and Balanced\'s own for the line before the button only when it is the way picked', () => {
  const base = { smart: true, fits: true, side: 'long', coins: 0.2, book: BOOKS.tight, orderMid: 64_211, marketMid: 64_211, szDecimals: 5, takerRate: 0.00045, makerRate: 0.00015, growth: false, counted: true };
  const balanced = smartWays({ ...base, fill: 'balanced' });
  assert.deepEqual(balanced.ways.map((p) => p.way), ['passive', 'balanced', 'urgent']);
  assert.equal(balanced.wayLine, balanced.ways[1]);
  assert.equal(smartWays({ ...base, fill: 'passive' }).wayLine, null);
  assert.equal(smartWays({ ...base, fill: 'balanced', fits: false }).wayLine, null);
  assert.deepEqual(smartWays({ ...base, fill: 'passive', coins: 0 }), { ways: null, wayLine: null, lean: false });
});

test('smartWays lean: the lines before the button leave the full price and RXN\'s fee to the way picked only while it has its figure', () => {
  const base = { smart: true, fits: true, side: 'long', coins: 0.2, book: BOOKS.tight, orderMid: 64_211, marketMid: 64_211, szDecimals: 5, takerRate: 0.00045, makerRate: 0.00015, growth: false, counted: true };
  for (const fill of ['passive', 'balanced', 'urgent']) assert.equal(smartWays({ ...base, fill }).lean, true, fill);
  /* Balanced with TP/SL carries nothing: the old lines stay, the fee named there. */
  assert.equal(smartWays({ ...base, fill: 'balanced', fits: false }).lean, false);
  /* A size the book does not hold: no figure on the button, so the lines before the button say the fee. */
  const thin = smartWays({ ...base, fill: 'urgent', coins: 500 });
  assert.equal(thin.ways.find((p) => p.way === 'urgent').ok, false);
  assert.equal(thin.lean, false);
  assert.equal(smartWays({ ...base, fill: 'urgent', book: null }).lean, false, 'no book read: no figure, the lines stay');
  assert.equal(smartWays({ ...base, smart: false, fill: 'urgent' }).lean, false, 'off: as it was');
});

const NOW = 1_000_000;
const verdict = (over = {}) => passiveVerdict({ side: 'long', top: { bid: 64_210, ask: 64_212, at: NOW - 200 }, shown: 64_210, mid: 64_211, szDecimals: 5, now: NOW, ...over });

test('Passive at the press: a fresh top within a few steps of the row goes; a top too old or a price moved does not, and says why', () => {
  assert.deepEqual(verdict(), { ok: true, top: { bid: 64_210, ask: 64_212 }, price: 64_210 });
  assert.equal(verdict({ top: { bid: 64_214, ask: 64_216, at: NOW } , mid: 64_215 }).ok, true, 'four steps away: the cost read still stands');
  assert.equal(verdict({ top: { bid: 64_220, ask: 64_222, at: NOW }, mid: 64_221 }).ok, true, 'ten steps, 1.6 bps: the cost read still stands');
  assert.deepEqual(verdict({ top: { bid: 64_250, ask: 64_252, at: NOW }, mid: 64_251 }), { ok: false, why: 'MOVED' });
  assert.deepEqual(verdict({ top: { bid: 64_160, ask: 64_162, at: NOW }, mid: 64_161 }), { ok: false, why: 'MOVED' }, 'either way');
  assert.deepEqual(verdict({ top: { bid: 64_210, ask: 64_212, at: NOW - BOOK_STALE_MS - 1 } }), { ok: false, why: 'STALE' });
  assert.deepEqual(verdict({ top: null }), { ok: false, why: 'NO_PRICE' });
  assert.deepEqual(verdict({ top: { bid: null, ask: 64_212, at: NOW } }), { ok: false, why: 'NO_PRICE' });
  assert.deepEqual(verdict({ shown: null }), { ok: false, why: 'MOVED' }, 'nothing was shown: nothing goes on a cost not read');
});

test('pressPassive: one order a press — a second press while the first is on its way places nothing, and a refusal is never sent again by itself', async () => {
  const input = { side: 'long', top: { bid: 64_210, ask: 64_212, at: NOW }, shown: 64_210, mid: 64_211, szDecimals: 5, now: NOW };
  const placed = [];
  let release;
  const slow = { place: (rest) => (placed.push(rest), new Promise((resolve) => (release = resolve))), refused: () => assert.fail('nothing refused') };
  const first = pressPassive(input, slow);
  const second = await pressPassive(input, slow);
  assert.equal(second, 'busy');
  assert.equal(placed.length, 1, 'the second press placed nothing');
  release({ ok: false, state: 'refused', problems: ['POST_ONLY_CROSSES'] });
  assert.equal(await first, 'sent');
  assert.equal(placed.length, 1, 'a refused order is not sent again by itself');
  assert.deepEqual(placed[0], { bid: 64_210, ask: 64_212 }, 'the top it was pressed on goes with it: the tools price it from there');
  /* Once it is back, a new press is a new order — as with every order of the ticket. */
  assert.equal(await pressPassive(input, { place: async () => ({ ok: true }), refused: () => assert.fail() }), 'sent');
  /* A top too old: nothing placed, the why said once. */
  const said = [];
  assert.equal(await pressPassive({ ...input, top: { ...input.top, at: NOW - BOOK_STALE_MS - 1 } }, { place: () => assert.fail('placed'), refused: (why) => said.push(why) }), 'STALE');
  assert.deepEqual(said, ['STALE']);
});
