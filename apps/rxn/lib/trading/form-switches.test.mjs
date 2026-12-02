import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseMarkets } from '../../engine/info.ts';
import { dcaLadder } from '../../engine/ticket-switches.ts';
import { scaleQuote, scaleRungs } from './algo/scale.ts';
import { FORM_DEFAULT, requestOf } from './form.ts';
import { afterFillOf, amountNow, amountText, canAddTarget, dcaOf, dcaRequest, dcaWholeRequest, exitPercentText, exitPriceText, oneClickSends, orderForm, SWITCH_KEYS, SWITCHES_DEFAULT, switchesFromForm, switchProblem, targetLines, ticket2Kind } from './form-switches.ts';
import { ladderOrders } from './algo/position.ts';
import { quoteOrder, sizeForRisk } from './tools/quote.ts';

const BTC = parseMarkets([{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: '100000', midPx: '100000', oraclePx: '100000', funding: '0.0000125', openInterest: '1', prevDayPx: '1', dayNtlVlm: '1' }]])[0];
const BOOK = { bids: [{ price: 99_999, size: 10 }], asks: [{ price: 100_001, size: 10 }] };
const RATES = { taker: 0.00045, maker: 0.00015, builderRides: true };
const at = { leverage: 10, price: 100_000, szDecimals: 5 };

test('every switch starts off, reduce-only too', () => {
  assert.deepEqual([...SWITCH_KEYS], ['tp', 'sl', 'breakeven', 'trailing', 'dca', 'reduceOnly']);
  for (const key of ['tp', 'sl', 'breakeven', 'trailing', 'dca']) assert.equal(SWITCHES_DEFAULT[key], false, key);
  assert.equal(FORM_DEFAULT.reduceOnly, false);
  assert.deepEqual(SWITCHES_DEFAULT.targets, []);
});

test('the amount is the person’s own money: $25 at 10× of BTC at 100,000 is a $250 position, 0.0025 BTC, the quote’s margin $25', () => {
  assert.equal(SWITCHES_DEFAULT.unit, 'money', 'the person’s own money until they pick another');
  const amount = amountNow({ unit: 'money', amount: '25' }, at);
  assert.equal(amount.valueUsd, 250);
  assert.equal(amountNow({ unit: 'usd', amount: '250' }, at).coins, amount.coins, 'the position’s size typed is the same order');
  assert.equal(amount.coins, 0.0025);
  const form = orderForm(FORM_DEFAULT, SWITCHES_DEFAULT, 'market', amount);
  assert.equal(form.unit, 'coins');
  assert.equal(form.amount, '0.0025');
  const request = requestOf(form, 'BTC', 'long', 10, 'isolated');
  assert.deepEqual(request.size, { coins: 0.0025 });
  const quote = quoteOrder({ request, market: BTC, account: null, rates: RATES, book: BOOK });
  assert.equal(quote.ticket.sizeNumber, 0.0025);
  assert.ok(Math.abs(quote.ticket.margin - 25) < 0.01, `margin ${quote.ticket.margin}`);
  assert.equal(amountText(250.0000000001, 'usd'), '250', 'a float’s hair is the cent');
  assert.equal(amountText(249.999, 'usd'), '249.999', 'a figure no cent says keeps its decimals: the unit changed never changes the trade');
  assert.equal(amountText(17.4, 'money'), '17.40', 'dollars to the cent');
  assert.equal(amountText(0, 'money'), '');
  assert.equal(amountText(0.00250000001, 'coin'), '0.00250000001');
});

test('take profit and stop ride with the order only when switched on; several targets wait for the fill', () => {
  const amount = amountNow({ unit: 'usd', amount: '250' }, at);
  const typedForm = { ...FORM_DEFAULT, tp: '104000', sl: '98000' };
  const off = orderForm(typedForm, SWITCHES_DEFAULT, 'market', amount);
  assert.equal(off.tpsl, false);
  assert.equal(requestOf(off, 'BTC', 'long', 10).tp, null, 'a price left in a switched-off field never goes');
  const both = orderForm(typedForm, { ...SWITCHES_DEFAULT, tp: true, sl: true }, 'market', amount);
  const request = requestOf(both, 'BTC', 'long', 10);
  assert.equal(request.tp, 104_000);
  assert.equal(request.sl, 98_000);
  const several = orderForm(typedForm, { ...SWITCHES_DEFAULT, tp: true, sl: true, targets: ['108000'] }, 'market', amount);
  assert.equal(requestOf(several, 'BTC', 'long', 10).tp, null, 'targets stand on the position in parts');
  assert.equal(requestOf(several, 'BTC', 'long', 10).sl, 98_000, 'the stop still rides with the order');
  const after = afterFillOf(typedForm, { ...SWITCHES_DEFAULT, tp: true, targets: ['108000'] }, 'BTC', 'long');
  assert.deepEqual(after.targets, [
    { price: 104_000, share: 0.5 },
    { price: 108_000, share: 0.5 },
  ]);
  const reducing = orderForm({ ...typedForm, reduceOnly: true }, { ...SWITCHES_DEFAULT, tp: true, sl: true }, 'market', amount);
  assert.equal(reducing.tpsl, false, 'reduce-only carries no exits');
  assert.equal(afterFillOf({ ...typedForm, reduceOnly: true }, { ...SWITCHES_DEFAULT, trailing: true }, 'BTC', 'long'), null);
  assert.equal(canAddTarget({ targets: ['1', '2', '3'] }, false), true);
  assert.equal(canAddTarget({ targets: ['1', '2', '3', '4'] }, false), false, 'five targets at most');
  assert.equal(canAddTarget({ targets: [] }, true), false);
});

test('a percent typed is the price that goes, and a price typed shows its percent', () => {
  assert.equal(exitPriceText('long', 'tp', 100_000, '4', 5), '104000');
  assert.equal(exitPriceText('short', 'sl', 100_000, '2', 5), '102000');
  assert.equal(exitPriceText('long', 'tp', null, '4', 5), '');
  assert.equal(exitPercentText('long', 'sl', 100_000, '98000'), '2');
  assert.equal(exitPercentText('long', 'tp', 100_000, '98000'), '', 'a take profit under a long is said by the quote, not given a percent');
});

test('the trailing stop, the breakeven threshold and the targets wait for the fill; nothing waits when none is on', () => {
  assert.equal(afterFillOf(FORM_DEFAULT, SWITCHES_DEFAULT, 'BTC', 'long'), null);
  const after = afterFillOf(FORM_DEFAULT, { ...SWITCHES_DEFAULT, trailing: true, breakeven: true }, 'BTC', 'short');
  assert.deepEqual(after, { coin: 'BTC', side: 'short', targets: null, trailing: 1.5, breakeven: 1 });
});

test('the switches say what stops them: targets out of order, a trailing stop past Hyperliquid’s 50 %, a DCA order under $10', () => {
  const form = { ...FORM_DEFAULT, tp: '104000' };
  assert.equal(switchProblem(form, { ...SWITCHES_DEFAULT, tp: true, targets: ['103000'] }, 'long', 100_000, null, 50), 'TP_ORDER');
  assert.equal(switchProblem(form, { ...SWITCHES_DEFAULT, tp: true, targets: ['108000'] }, 'long', 100_000, null, 50), null);
  assert.equal(switchProblem(form, { ...SWITCHES_DEFAULT, trailing: true, trailingPct: '60' }, 'long', 100_000, null, 50), 'TRAIL');
  assert.equal(switchProblem(form, { ...SWITCHES_DEFAULT, breakeven: true, breakevenPct: '' }, 'long', 100_000, null, 50), 'BREAKEVEN');
  const small = dcaOf({ ...SWITCHES_DEFAULT, dca: true }, { side: 'long', entry: 100_000, coins: 0.00002, szDecimals: 5 });
  assert.equal(switchProblem(form, { ...SWITCHES_DEFAULT, dca: true }, 'long', 100_000, small, 50), 'DCA_MINIMUM');
  assert.equal(switchProblem({ ...form, reduceOnly: true }, { ...SWITCHES_DEFAULT, trailing: true, trailingPct: '60' }, 'long', 100_000, null, 50), null);
});

test('DCA orders go as the Scale lays them: the same prices and sizes the engine showed', () => {
  const switches = { ...SWITCHES_DEFAULT, dca: true, dcaCount: '3', dcaStep: '2', dcaMultiplier: '1.5' };
  const ladder = dcaOf(switches, { side: 'long', entry: 100_000, coins: 0.0025, szDecimals: 5 });
  assert.deepEqual(ladder, dcaLadder({ side: 'long', entry: 100_000, coins: 0.0025, count: 3, stepPct: 2, multiplier: 1.5, szDecimals: 5 }));
  const request = dcaRequest(ladder, switches, FORM_DEFAULT, { coin: 'BTC', side: 'long', leverage: 10, margin: 'isolated' });
  assert.equal(request.growth, 1.5);
  assert.equal(request.exits, null, 'no take profit, no stop switched on: bare rungs');
  assert.equal(request.from, 98_000);
  assert.equal(request.to, 94_000);
  const rungs = scaleRungs({ side: 'long', total: ladder.added, from: request.from, to: request.to, count: request.count, shape: 'even', growth: request.growth, reduceOnly: false }, 5, 99_999, 100_001);
  assert.equal(rungs.problem, null);
  assert.deepEqual(
    rungs.rungs.map((r) => [Number(r.price), Number(r.size)]),
    ladder.rungs.map((r) => [r.price, r.coins]),
  );
  /* And the quote the tools send it by lays the same ladder. */
  const quoted = scaleQuote(request, BTC, null, RATES, BOOK);
  assert.equal(quoted.problem, null);
  assert.deepEqual(
    quoted.ladder.rungs.map((r) => [Number(r.price), Number(r.size)]),
    ladder.rungs.map((r) => [r.price, r.coins]),
  );
  assert.equal(dcaOf(SWITCHES_DEFAULT, { side: 'long', entry: 100_000, coins: 0.0025, szDecimals: 5 }), null, 'off — no ladder');
});

test('a Scale without growth lays its rungs as before: even and rising', () => {
  const plan = { side: 'long', total: 0.01, from: 99_000, to: 95_000, count: 5, reduceOnly: false };
  const even = scaleRungs({ ...plan, shape: 'even' }, 5, 99_999, 100_001);
  assert.deepEqual(even.rungs.map((r) => r.size), ['0.002', '0.002', '0.002', '0.002', '0.002']);
  const rising = scaleRungs({ ...plan, shape: 'rising', growth: 2 }, 5, 99_999, 100_001);
  assert.deepEqual(rising.rungs.map((r) => r.size), ['0.00066', '0.00133', '0.002', '0.00266', '0.00335'], 'rising keeps its own weights');
});

test('a take profit or a stop switched on with no price never goes: the order does not either', () => {
  assert.equal(switchProblem(FORM_DEFAULT, { ...SWITCHES_DEFAULT, sl: true }, 'long', 100_000, null, 50), 'SL_EMPTY');
  assert.equal(switchProblem(FORM_DEFAULT, { ...SWITCHES_DEFAULT, tp: true }, 'long', 100_000, null, 50), 'TP_EMPTY');
  assert.equal(switchProblem({ ...FORM_DEFAULT, tp: '104000' }, { ...SWITCHES_DEFAULT, tp: true, targets: [''] }, 'long', 100_000, null, 50), 'TP_EMPTY', 'a target with no price');
  assert.equal(switchProblem({ ...FORM_DEFAULT, sl: '98000' }, { ...SWITCHES_DEFAULT, sl: true }, 'long', 100_000, null, 50), null);
  assert.equal(switchProblem({ ...FORM_DEFAULT, sl: '98000' }, { ...SWITCHES_DEFAULT, breakeven: true }, 'long', 100_000, null, 50), 'BREAKEVEN_SL', 'the breakeven moves the trade’s own stop: it needs one');
});

test('with DCA orders the stop stands past the furthest, the rungs carry the take profit and the stop, and the switches set after a fill wait for an order without DCA', () => {
  const switches = { ...SWITCHES_DEFAULT, dca: true, tp: true, sl: true };
  const ladder = dcaOf(switches, { side: 'long', entry: 100_000, coins: 0.0025, szDecimals: 5 });
  assert.equal(ladder.to, 94_000);
  /* The defaults: SL −2 % and DCA −2/−4/−6 %: the stop would close the entry and leave the orders below it bare. */
  const near = { ...FORM_DEFAULT, tp: '104000', sl: '98000' };
  assert.equal(switchProblem(near, switches, 'long', 100_000, ladder, 50), 'DCA_STOP');
  const far = { ...near, sl: '93000' };
  assert.equal(switchProblem(far, switches, 'long', 100_000, ladder, 50), null);
  assert.equal(switchProblem(far, { ...switches, trailing: true }, 'long', 100_000, ladder, 50), 'DCA_ALONE');
  assert.equal(switchProblem(far, { ...switches, targets: ['108000'] }, 'long', 100_000, ladder, 50), 'DCA_ALONE');
  const request = dcaRequest(ladder, switches, far, { coin: 'BTC', side: 'long', leverage: 10, margin: 'isolated' });
  assert.deepEqual(request.exits, { tp: 104_000, sl: 93_000 }, 'every rung with the trade’s take profit and stop');
});

test('targets shown are the parts placed: the engine cuts this order’s coins as the ladder of exits cuts them', () => {
  const lines = targetLines({ tp: '104000' }, { tp: true, targets: ['108000', '112000'] }, 'long', 100_000, 0.0025, 5);
  assert.deepEqual(
    lines.map((l) => l.coins),
    [0.00083, 0.00083, 0.00084],
  );
  const laid = ladderOrders({ asset: 0, coin: 'BTC', szDecimals: 5 }, 0.0025, 'tp', lines.map((l) => ({ price: l.price, share: l.share })), [100_000]);
  assert.deepEqual(
    laid.orders.map((o) => Number(o.size)),
    lines.map((l) => l.coins),
  );
  assert.equal(targetLines({ tp: '104000' }, { tp: true, targets: [] }, 'long', 100_000, 0.0025, 5), null, 'one target rides with the order');
  /* With the order's rates each target says what it makes after both fees on its part — as the one take profit does. */
  const before = targetLines({ tp: '104000' }, { tp: true, targets: ['108000'] }, 'long', 100_000, 0.0025, 5);
  const after = targetLines({ tp: '104000' }, { tp: true, targets: ['108000'] }, 'long', 100_000, 0.0025, 5, 'market', { open: 0.00065, exit: 0.00065 });
  after.forEach((line, at) => {
    const fees = line.coins * (100_000 * 0.00065 + line.price * 0.00065);
    assert.ok(Math.abs(line.pnl - (before[at].pnl - fees)) < 1e-9, `target ${at + 1}`);
  });
});

test('a size written in the shared form by a plan, the assistant, a link or the book becomes the new ticket’s amount', () => {
  /* Said in the unit the person picked: their own money by default. */
  const money = { leverage: 10, price: 100_000, szDecimals: 5, unit: 'money' };
  assert.deepEqual(switchesFromForm({ unit: 'coins', amount: '0.0025', sl: '' }, money), { unit: 'money', amount: '25' }, '0.0025 BTC at 10× is $25 of the person’s money');
  assert.deepEqual(switchesFromForm({ unit: 'margin', amount: '25', sl: '' }, money), { unit: 'money', amount: '25' }, 'a margin is the person’s money as it is');
  assert.deepEqual(switchesFromForm({ unit: 'risk', amount: '20', sl: '98000' }, money), { unit: 'money', amount: '100' }, 'a $20 loss at a 2 % stop: 0.01 BTC, $100 of money at 10×');
  assert.equal(switchesFromForm({ unit: 'risk', amount: '20', sl: '' }, money), null, 'a loss at no stop is no size yet');
  assert.deepEqual(switchesFromForm({ unit: 'coins', amount: '', sl: '' }, money), { unit: 'money', amount: '' });
  /* The position’s size, or coins, where the person picked them. */
  assert.deepEqual(switchesFromForm({ unit: 'margin', amount: '25', sl: '' }, { ...money, unit: 'usd' }), { unit: 'usd', amount: '250' });
  assert.deepEqual(switchesFromForm({ unit: 'coins', amount: '0.0025', sl: '' }, { ...money, unit: 'coin' }), { unit: 'coin', amount: '0.0025' });
  assert.deepEqual(switchesFromForm({ unit: 'risk', amount: '20', sl: '98000' }, { ...money, unit: 'coin' }), { unit: 'coin', amount: '0.01' });
  assert.equal(ticket2Kind('trailing'), 'trailing', 'a trailing stop on the position is a kind of its own under More');
  assert.equal(ticket2Kind('stop'), 'stop');
});

test('a stop entry carries one take profit and its stop: several targets are not shown with it, nor sent, nor waited for', () => {
  const amount = amountNow({ unit: 'usd', amount: '250' }, at);
  const form = { ...FORM_DEFAULT, tp: '104000', sl: '98000', tpsl: true, trigger: '101000' };
  const switches = { ...SWITCHES_DEFAULT, tp: true, sl: true, targets: ['108000'], trailing: true, breakeven: true };
  /* Market: the first target waits for the fill with the second, so no take profit rides with the order. */
  assert.equal(orderForm(form, switches, 'market', amount).tp, '');
  /* Stop: the first target is the one take profit that rides with it — what the ticket then shows. */
  const stop = orderForm(form, switches, 'stop', amount);
  assert.equal(stop.tp, '104000');
  assert.equal(stop.sl, '98000');
  assert.equal(targetLines(form, switches, 'long', 100_000, 0.0025, 5, 'stop'), null, 'no «closes 50 %» beside a take profit that closes it all');
  assert.notEqual(targetLines(form, switches, 'long', 100_000, 0.0025, 5, 'market'), null);
  assert.equal(afterFillOf(form, switches, 'BTC', 'long', 'stop'), null, 'nothing waits for a stop entry’s fill');
  /* What is not shown with a stop entry asks nothing of it: no target, trailing or breakeven problem. */
  assert.equal(switchProblem(form, { ...switches, targets: [''] }, 'long', 100_000, null, 50, 'stop'), null);
  assert.equal(switchProblem(form, { ...switches, trailingPct: '90' }, 'long', 100_000, null, 50, 'stop'), null);
  assert.equal(switchProblem(form, { ...switches, trailingPct: '90' }, 'long', 100_000, null, 50, 'market'), 'TRAIL');
  /* The quote of the stop entry has the take profit the ticket shows. */
  const request = requestOf(stop, 'BTC', 'long', 10, 'isolated');
  assert.equal(request.tp, 104_000);
});

test('with DCA orders the loss at the stop, the most it can lose and the liquidation are the whole trade’s — every DCA order filled', () => {
  const switches = { ...SWITCHES_DEFAULT, dca: true, tp: true, sl: true };
  const coins = 0.0025;
  const ladder = dcaOf(switches, { side: 'long', entry: 100_000, coins, szDecimals: 5 });
  const form = { ...orderForm({ ...FORM_DEFAULT, tp: '104000', sl: '93000', tpsl: true }, switches, 'market', amountNow({ unit: 'usd', amount: '250' }, at)) };
  const entry = requestOf(form, 'BTC', 'long', 10, 'isolated');
  const whole = dcaWholeRequest(ladder, entry);
  assert.equal(whole.size.coins, ladder.total);
  assert.equal(whole.price, ladder.average);
  assert.equal(whole.sl, 93_000);
  const account = { withdrawable: 10_000, accountValue: 10_000, crossValue: 10_000, crossMaintenance: 0, positions: [] };
  const one = quoteOrder({ request: entry, market: BTC, account, rates: RATES, book: BOOK });
  const all = quoteOrder({ request: whole, market: BTC, account, rates: RATES, book: BOOK });
  /* ×1.5 a step: 0.0025 + 0.00375 + 0.005625 + 0.0084375 ≈ 0.0198 BTC — about ×8 the entry. */
  assert.ok(ladder.total / coins > 7.9, `${ladder.total / coins}`);
  const bare = (ladder.average - 93_000) * ladder.total;
  assert.ok(all.ticket.lossAtStop >= bare && all.ticket.lossAtStop < bare * 1.06, `${all.ticket.lossAtStop} against ${bare} before fees (both fees inside)`);
  assert.ok(all.ticket.lossAtStop > 3 * one.ticket.lossAtStop, 'the entry alone says a loss three times too small');
  assert.equal(all.atRisk.kind, 'stop');
  assert.equal(all.atRisk.usd, all.ticket.lossAtStop);
  /* Isolated, each DCA order brings its own margin: the whole trade is liquidated at its own average, not the entry's. */
  assert.notEqual(all.ticket.liquidationPrice, one.ticket.liquidationPrice);
  assert.ok(all.ticket.liquidationPrice < ladder.average);
  /* Cross on a small account, at 40×: the entry alone is liquidated far below the stop — the whole trade above it. */
  const small = { withdrawable: 60, accountValue: 60, crossValue: 60, crossMaintenance: 0, positions: [] };
  const cross = { ...entry, leverage: 40, margin: 'cross' };
  const alone = quoteOrder({ request: cross, market: BTC, account: small, rates: RATES, book: BOOK });
  const trade = quoteOrder({ request: dcaWholeRequest(ladder, cross), market: BTC, account: small, rates: RATES, book: BOOK });
  assert.ok(alone.ticket.liquidationPrice === null || alone.ticket.liquidationPrice < 93_000, `the entry alone: ${alone.ticket.liquidationPrice}`);
  assert.notEqual(alone.problem, 'SL_PAST_LIQUIDATION');
  assert.ok(trade.ticket.liquidationPrice > 93_000, `the whole trade: ${trade.ticket.liquidationPrice}`);
  assert.equal(trade.problem, 'SL_PAST_LIQUIDATION', 'the stop past the last DCA order stands past the whole trade’s liquidation: said, not sent');
  assert.equal(dcaWholeRequest(null, entry), null);
  assert.equal(dcaWholeRequest({ ...ladder, problem: 'RANGE' }, entry), null);
});

test('one click elsewhere sends the shared form only while the ticket carries nothing its own button alone sends', () => {
  assert.equal(oneClickSends(SWITCHES_DEFAULT), true);
  assert.equal(oneClickSends({ ...SWITCHES_DEFAULT, tp: true, sl: true }), true, 'one take profit and a stop ride with any order');
  assert.equal(oneClickSends({ ...SWITCHES_DEFAULT, tp: true, targets: ['108000'] }), false);
  assert.equal(oneClickSends({ ...SWITCHES_DEFAULT, trailing: true }), false);
  assert.equal(oneClickSends({ ...SWITCHES_DEFAULT, breakeven: true }), false);
  assert.equal(oneClickSends({ ...SWITCHES_DEFAULT, dca: true }), false);
});

test('a loss at the stop from a plan or a link is sized with both fees inside it, as the ticket’s own arithmetic does', () => {
  const sized = sizeForRisk({ market: BTC, side: 'long', entry: 100_000, stop: 98_000, risk: 20, leverage: 10, margin: 'isolated', rates: RATES });
  assert.ok(sized.coins < 0.01, 'fees take part of the $20: fewer coins than 20 / 2,000');
  assert.ok(sized.lossAtStop <= 20 + 1e-9);
  const at2 = { leverage: 10, price: 100_000, szDecimals: 5, unit: 'coin' };
  assert.deepEqual(switchesFromForm({ unit: 'risk', amount: '20', sl: '98000' }, { ...at2, riskCoins: sized.coins }), { unit: 'coin', amount: String(sized.coins) });
  const own = switchesFromForm({ unit: 'risk', amount: '20', sl: '98000' }, { ...at2, unit: 'money', riskCoins: sized.coins });
  assert.equal(own.unit, 'money');
  assert.equal(amountNow(own, at2).coins, sized.coins, 'said as the person’s money, it is the same coins');
  assert.equal(switchesFromForm({ unit: 'risk', amount: '20', sl: '' }, { ...at2, riskCoins: null }), null, 'no stop, no size yet');
});

test('the unit picked is kept on this device, and a browser that keeps nothing never breaks the ticket', async () => {
  const { rememberedUnit, rememberUnit, UNIT_KEY } = await import('./form-switches-store.ts');
  const kept = new Map();
  const box = () => ({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) });
  assert.equal(rememberedUnit(box), null, 'nothing picked yet: the person’s own money, the default');
  rememberUnit('coin', box);
  assert.equal(kept.get(UNIT_KEY), 'coin');
  assert.equal(rememberedUnit(box), 'coin');
  kept.set(UNIT_KEY, 'percent');
  assert.equal(rememberedUnit(box), null, 'a unit the ticket no longer has is none');
  const refuses = () => ({
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  });
  assert.equal(rememberedUnit(refuses), null);
  assert.doesNotThrow(() => rememberUnit('usd', refuses));
  assert.equal(rememberedUnit(() => undefined), null, 'no storage at all');
  assert.doesNotThrow(() => rememberUnit('usd', () => {
    throw new Error('blocked');
  }));
});
