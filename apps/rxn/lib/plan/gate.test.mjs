// With `RXN_PLAN` on: the person's own rules hold every order that opens — the ticket's button, a pick on the
// book, the chart's «+», a key, a flip — by the same count, and say why in one sentence; a way out (a close, a reduce)
// never waits. A plan put in the professional ticket by «Use» is followed by its size alone, and only while what «Use» put
// stands: the person's own SL, TP or Reduce-only is never set back. The modules run here for real (`tests/page-modules.mjs`):
// the book's pick, the chart's run, the keeper, the gate, the stores; only the trade tools and the venue are stood in for.
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
process.env.NEXT_PUBLIC_RXN_PLAN = 'on';
process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';

/* The page's own clocks and its channel between tabs — the TWAP and chase watches look again every few seconds — never
   hold this test's process open once its tests are done: in a browser the page closes, here nothing would. */
const everyFew = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = everyFew(...args);
  id.unref?.();
  return id;
};
const Channel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = class extends Channel {
  constructor(name) {
    super(name);
    this.unref?.();
  }
};

const storage = new Map();
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: globalThis.setInterval, clearInterval, setTimeout, clearTimeout, location: { href: 'https://rxn.gg/trade', pathname: '/trade', search: '', hostname: 'rxn.gg' } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};
globalThis.WebSocket = class {
  constructor() {
    this.readyState = 3;
  }
  addEventListener() {}
  send() {}
  close() {}
};

await import('../../tests/page-modules.mjs');
const { takePick } = await import('../../components/trading/book-pick.ts');
const { runAction } = await import('../../components/trading/chart-run.ts');
const { planKeeper } = await import('../../components/plan/keeper.ts');
const { planAnswerOrder: planLetsOrderAnswer, planFlip, planLets, planLetsOrder, planSentOrder, usePlanGate } = await import('../../components/trading/ticket/plan-gate.ts');
const { useGrids, setGridRules } = await import('../trading/algo/grid-store.ts');
const { gridPlan } = await import('../trading/algo/grid.ts');
const { useRules } = await import('../../components/plan/useRules.ts');
const { usePlanTicket } = await import('../../components/plan/usePlanTicket.ts');
const { useTrading } = await import('../trading/store.ts');
const { useMarket } = await import('../market/store.ts');
const { useForm } = await import('../trading/form-store.ts');
const { FORM_DEFAULT } = await import('../trading/form.ts');
const { followPro, planNow, proPatch } = await import('./ticket-plan.ts');
const { OWN_RULES_DEFAULT } = await import('./rules-kept.ts');
const { AGENT_NAME } = await import('../trading/key.ts');
const { RULES_DEFAULT, weekBounds } = await import('../../engine/plan.ts');
const { translator } = await import('../../i18n/t.ts');
const { formatOf } = await import('../../i18n/format.ts');
const plan = (await import('../../i18n/messages/en/plan.ts')).default;
const trade = (await import('../../i18n/messages/en/trade.ts')).default;

const OWNER = '0x4444444444444444444444444444444444444444';
const KEY = '0x5555555555555555555555555555555555555555';
const MID = 100_000;
const MARKET = { asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: MID, mid: MID, oracle: MID, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125 };
const t = translator('en', { plan }, 'plan');
const tt = translator('en', { trade }, 'trade');
const f = formatOf('en');

const placed = [];
const told = [];
const account = (positions = []) => ({ accountValue: 1_000, withdrawable: 1_000, positions, crossValue: 1_000, crossMaintenance: 0 });
const long = (size) => ({ coin: 'BTC', size, entry: MID, value: size * MID, pnl: 0, liquidation: MID * 0.6, margin: (size * MID) / 2, leverage: { type: 'isolated', value: 2 }, roe: 0, fundingPaid: 0 });

/** A connected account on BTC, one-click on, its key approved; the trade tools stood in for. */
function stand({ rules = {}, positions = [] } = {}) {
  placed.length = 0;
  told.length = 0;
  useMarket.setState({ coin: 'BTC', known: { BTC: { szDecimals: 5 } }, mids: { BTC: MID }, ctx: { BTC: { markPx: MID, midPx: MID, oraclePx: MID, funding: 0.0000125 } } });
  useTrading.setState({
    owner: OWNER,
    armed: true,
    listed: false,
    config: { open: true, builder: null },
    profile: { exists: true, agents: [{ name: `${AGENT_NAME} test`, address: KEY, validUntil: Date.now() + 86_400_000 }], takerRate: 0.00045, makerRate: 0.00015 },
    agent: { address: KEY, validUntil: Date.now() + 86_400_000 },
    markets: [MARKET],
    accounts: { '': account(positions) },
    account: account(positions),
    fills: [],
    guards: { BTC: false },
    tell: (text) => void told.push(text),
    place: (request) => (placed.push(request), Promise.resolve({ ok: true })),
  });
  useRules.setState({ owner: OWNER, kept: { version: 1, rules: { ...OWN_RULES_DEFAULT, ...rules }, next: null, from: null }, day: null });
  usePlanTicket.setState({ drafts: {}, rows: null, applied: null, trend: {} });
  useForm.getState().set({ ...FORM_DEFAULT, unit: 'coins', amount: '0.001', leverage: 2, margin: 'isolated' });
  usePlanGate.setState({ gate: null, keeper: planKeeper(() => ({ t, f })), exits: null });
}

/** A plan of a short with the trend: stop 2% above, $5 at risk. */
const shortPlan = () => usePlanTicket.getState().edit('BTC', 'short', { why: 'trend', stop: '102000', risk: '5' });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('«Plan only»: a pick on the book that opens waits without a plan, and says why in one sentence', () => {
  stand({ rules: { planOnly: true } });
  takePick(MID + 10, 'ask');
  assert.deepEqual(placed, [], 'nothing went to the trade tools');
  assert.deepEqual(told, [t('gate.PLAN_REQUIRED', { side: 'short' })]);
  assert.equal(told[0], 'Plan only: make a plan for this short first');
});

test('«Plan only»: with the plan of now the same pick goes, and the journal keeps the plan it went with', async () => {
  stand({ rules: { planOnly: true } });
  shortPlan();
  takePick(MID + 10, 'ask');
  assert.equal(placed.length, 1, 'the order went');
  assert.equal(placed[0].side, 'short');
  assert.deepEqual(told, []);
  await settle();
  /* The entry goes to the trader journal by the wallet (kept only in a build that has it); the plan it went with is used. */
  assert.deepEqual(Object.keys(usePlanTicket.getState().drafts), [], 'the plan was used once the order came back sent');
});

test('«Plan only»: a pick bigger than the plan waits — the plan says how much at most', () => {
  stand({ rules: { planOnly: true } });
  shortPlan();
  useForm.getState().set({ amount: '0.05' });
  takePick(MID + 10, 'ask');
  assert.deepEqual(placed, []);
  assert.equal(told.length, 1);
  assert.match(told[0], /^Bigger than your plan: 0\.00\d+ BTC at most$/);
});

test('a way out never waits: a pick that only reduces the long goes, «Plan only» on and no plan', () => {
  stand({ rules: { planOnly: true }, positions: [long(0.01)] });
  takePick(MID + 10, 'ask');
  assert.equal(placed.length, 1, 'a sell of 0.001 against a long of 0.01 only reduces');
  assert.deepEqual(told, []);
});

test('the chart’s «+» asks the same rules: a new order waits with the sentence, a cancel and a close never do', async () => {
  stand({ rules: { planOnly: true } });
  const request = { coin: 'BTC', side: 'long', type: 'limit', tif: 'Gtc', price: MID - 100, size: { coins: 0.001 }, leverage: 2, margin: 'isolated' };
  assert.equal(await runAction({ kind: 'place', request, what: '' }, null), null);
  assert.deepEqual(placed, []);
  assert.deepEqual(told, ['Plan only: make a plan for this long first']);
  let cancelled = 0;
  let closed = 0;
  useTrading.setState({ cancel: async () => void (cancelled += 1), close: async () => void (closed += 1) });
  await runAction({ kind: 'cancel', coin: 'BTC', oid: 1 }, null);
  await runAction({ kind: 'close', coin: 'BTC', share: 1, what: '' }, null);
  assert.equal(cancelled, 1);
  assert.equal(closed, 1);
  assert.equal(told.length, 1, 'nothing more said');
});

test('a pause after the Guard holds the book and the chart alike, until its hour', async () => {
  stand({ rules: { pauseAfterGuardHours: 4 } });
  useTrading.setState({ fills: [{ coin: 'BTC', time: Date.now() - 3_600_000, price: MID, size: 0.01, side: 'sell', fee: 0.4, builderFee: 0, closedPnl: -5, orderId: 7, guard: true }] });
  takePick(MID + 10, 'ask');
  const request = { coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.001 }, leverage: 2, margin: 'isolated' };
  await runAction({ kind: 'place', request, what: '' }, null);
  assert.deepEqual(placed, []);
  assert.equal(told.length, 2);
  for (const said of told) assert.match(said, /^Pause after Guard: this market opens again /);
});

test('nothing set: every order goes as before — the rules say nothing', async () => {
  stand();
  takePick(MID + 10, 'ask');
  await runAction({ kind: 'place', request: { coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.001 }, leverage: 2, margin: 'isolated' }, what: '' }, null);
  assert.equal(placed.length, 2);
  assert.deepEqual(told, []);
});

test('a week that cannot be counted whole says so, and when it ends — never «reading» forever', () => {
  stand({ rules: { weeklyBudgetUsd: 20 } });
  const now = Date.now();
  usePlanTicket.setState({ rows: { owner: OWNER, rows: null, failedAt: null, uncountable: weekBounds(now, (at) => new Date(at).getTimezoneOffset()).since } });
  takePick(MID + 10, 'ask');
  assert.deepEqual(placed, []);
  assert.equal(told.length, 1);
  assert.match(told[0], /^This week can’t be counted whole: new trades wait until .+, or change My rules$/);
  assert.notEqual(told[0], t('gate.WEEK_UNREAD'));
});

test('a flip opens the other side: it waits without a plan for it, and says why', () => {
  stand({ rules: { planOnly: true }, positions: [long(0.01)] });
  assert.equal(planFlip('BTC'), null, 'held');
  assert.deepEqual(told, ['Plan only: make a plan for this short first']);
  stand({ positions: [long(0.01)] });
  assert.equal(typeof planFlip('BTC'), 'function', 'nothing set: it goes');
});

test('the ticket’s button: a refusal at the press says why; before the rules are read, that they are being read', () => {
  stand({ rules: { planOnly: true } });
  const order = { opens: true, size: 0.001, valueUsd: 100, leverage: 2 };
  assert.equal(planLets('BTC', 'long', order), false, 'no card has said for this market yet');
  assert.deepEqual(told, [tt('ticket.rulesReading')]);
  usePlanGate.getState().setGate({ coin: 'BTC', held: { long: true }, press: () => ({ ok: false, why: 'Plan only: make a plan for this long first' }), sent: () => {} });
  assert.equal(planLets('BTC', 'long', order), false);
  assert.equal(told.at(-1), 'Plan only: make a plan for this long first');
  assert.equal(planLets('BTC', 'long', { ...order, opens: false }), true, 'a way out is never asked');
});

test('«Use», then the price moves: only the size follows the plan of now — the person’s own SL, TP and Reduce-only stay theirs', () => {
  stand({ rules: { planOnly: true } });
  usePlanTicket.getState().edit('BTC', 'short', { why: 'trend', stop: '102000', target: '95000', risk: '5' });
  const at = (price) => planNow(usePlanTicket.getState().drafts['BTC|short'], { coin: 'BTC', side: 'short', szDecimals: 5, price, guard: null, takerRate: 0.00045, rules: { ...RULES_DEFAULT, planOnly: true }, week: { set: false }, maxNotionalUsd: 2_000, now: Date.now() }).plan;
  /* «Use»: the plan in the ticket, as the card puts it. */
  const put = proPatch(at(MID), useForm.getState().form, 5);
  useForm.getState().set(put);
  let following = put;
  const tick = (price) => {
    const step = followPro(following, useForm.getState().form, at(price), 5);
    if (step === null) return (following = null);
    if (step.amount !== null) useForm.getState().set({ amount: step.amount });
    following = step.put;
  };
  /* The price moves: the size follows the plan of now, nothing else is set. */
  tick(MID + 400);
  const form = useForm.getState().form;
  assert.equal(form.amount, String(at(MID + 400).size));
  assert.notEqual(form.amount, put.amount, 'the size moved with the plan');
  assert.deepEqual({ sl: form.sl, tp: form.tp, tpsl: form.tpsl, reduceOnly: form.reduceOnly }, { sl: put.sl, tp: put.tp, tpsl: true, reduceOnly: false });
  /* The person turns Reduce-only on: the following ends — the next ticks touch nothing, Reduce-only stays on. */
  useForm.getState().set({ reduceOnly: true });
  tick(MID + 800);
  assert.equal(following, null, 'the following ended');
  const kept = useForm.getState().form;
  assert.equal(kept.reduceOnly, true, 'Reduce-only stays the person’s');
  assert.equal(kept.amount, String(at(MID + 400).size), 'the size stays where it stood');
});

test('«Use», then the person’s own stop: it is never set back to the plan’s, and the size stops following', () => {
  stand({ rules: { planOnly: true } });
  usePlanTicket.getState().edit('BTC', 'short', { why: 'trend', stop: '102000', target: '95000', risk: '5' });
  const at = (price) => planNow(usePlanTicket.getState().drafts['BTC|short'], { coin: 'BTC', side: 'short', szDecimals: 5, price, guard: null, takerRate: 0.00045, rules: { ...RULES_DEFAULT, planOnly: true }, week: { set: false }, maxNotionalUsd: 2_000, now: Date.now() }).plan;
  const put = proPatch(at(MID), useForm.getState().form, 5);
  useForm.getState().set(put);
  useForm.getState().set({ sl: '101500' });
  assert.equal(followPro(put, useForm.getState().form, at(MID + 400), 5), null);
  assert.equal(useForm.getState().form.sl, '101500');
  /* The take, the kind: the same. */
  useForm.getState().set({ ...put });
  useForm.getState().set({ tp: '96000' });
  assert.equal(followPro(put, useForm.getState().form, at(MID + 400), 5), null);
  /* Untouched, a tick with the same plan size sets nothing. */
  useForm.getState().set({ ...put });
  assert.deepEqual(followPro(put, useForm.getState().form, at(MID), 5), { put, amount: null });
});

/* A way out before anything else: whether an order opens is told from the position and the order alone, so a
   close never meets «rules are being read» — while the keeper is not mounted yet, or on a market the page has not listed. */

test('the keeper not mounted yet: a pick that closes the long goes at once; one that opens says the rules are being read', () => {
  stand({ rules: { planOnly: true }, positions: [long(0.01)] });
  usePlanGate.setState({ keeper: null });
  takePick(MID + 10, 'ask');
  assert.equal(placed.length, 1, 'a sell of 0.001 against a long of 0.01 only reduces: it goes');
  assert.deepEqual(told, []);
  /* The same pick past the position would open a short: it waits, and says why. */
  useForm.getState().set({ amount: '0.02' });
  takePick(MID + 10, 'ask');
  assert.equal(placed.length, 1, 'nothing more went');
  assert.deepEqual(told, [tt('ticket.rulesReading')]);
});

test('the keeper not mounted yet: a margin-sized pick that closes goes too — its largest size is within the position', () => {
  stand({ rules: { planOnly: true }, positions: [long(0.01)] });
  usePlanGate.setState({ keeper: null });
  /* $50 at 2× is 0.001 BTC at most at 100,000: within the long of 0.01. */
  useForm.getState().set({ unit: 'margin', amount: '50' });
  takePick(MID + 10, 'ask');
  assert.equal(placed.length, 1);
  assert.deepEqual(told, []);
});

test('the chart’s «+» on a market not listed, the keeper not mounted: a close goes, an order that opens waits', async () => {
  const COIN = 'xyz:TSLA';
  stand({ rules: { planOnly: true } });
  usePlanGate.setState({ keeper: null });
  const tsla = { coin: COIN, size: -3, entry: 400, value: 1_200, pnl: 0, liquidation: 600, margin: 600, leverage: { type: 'isolated', value: 2 }, roe: 0, fundingPaid: 0 };
  useTrading.setState({ accounts: { '': account(), xyz: account([tsla]) } });
  useMarket.setState({ mids: { BTC: MID, [COIN]: 400 } });
  const close = { coin: COIN, side: 'long', type: 'limit', tif: 'Gtc', price: 399, size: { coins: 3 }, leverage: 2, margin: 'isolated' };
  assert.notEqual(await runAction({ kind: 'place', request: close, what: '' }, null), null, 'the buy of the whole short went');
  assert.equal(placed.length, 1);
  assert.deepEqual(told, []);
  /* With the keeper mounted the market is still not listed: the close goes all the same. */
  usePlanGate.setState({ keeper: planKeeper(() => ({ t, f })) });
  assert.notEqual(await runAction({ kind: 'place', request: { ...close }, what: '' }, null), null);
  assert.equal(placed.length, 2);
  /* One that adds to the short waits: its market is not read, so the rules are. */
  assert.equal(await runAction({ kind: 'place', request: { ...close, side: 'short', price: 401 }, what: '' }, null), null);
  assert.equal(placed.length, 2);
  assert.deepEqual(told, [tt('ticket.rulesReading')]);
});

test('a key’s order is asked the same way: a close goes before the rules are read, a new position waits', () => {
  stand({ rules: { planOnly: true }, positions: [long(0.01)] });
  usePlanGate.setState({ keeper: null });
  const key = { coin: 'BTC', side: 'short', type: 'limit', tif: 'Alo', price: MID + 1, size: { margin: 20 }, leverage: 2, margin: 'isolated' };
  assert.equal(planLetsOrder(key), true, '$20 at 2× sells 0.0004 at most: within the long');
  assert.deepEqual(told, []);
  assert.equal(planLetsOrder({ ...key, side: 'long' }), false, 'a buy adds to the long');
  assert.deepEqual(told, [tt('ticket.rulesReading')]);
  /* The account not read yet: no position known, so nothing is a way out but reduce-only. */
  useTrading.setState({ accounts: {} });
  assert.equal(planLetsOrder(key), false);
  assert.equal(planLetsOrder({ ...key, reduceOnly: true }), true);
});

test('two orders on one market and side at once: each comes back with the plan entry it was asked with', async () => {
  stand({ rules: { planOnly: true } });
  shortPlan();
  const entered = [];
  usePlanTicket.setState({ entered: (entry, owner) => void entered.push({ entry, owner }) });
  const keeper = usePlanGate.getState().keeper;
  const first = { coin: 'BTC', side: 'short', type: 'limit', tif: 'Gtc', price: MID + 10, size: { coins: 0.0002 }, leverage: 2, margin: 'isolated' };
  const second = { ...first, price: MID + 20, size: { coins: 0.0003 } };
  assert.equal(keeper.ask(first, null).ok, true);
  assert.equal(keeper.ask(second, null).ok, true);
  /* The second comes back refused, the first sent: the journal keeps the first's entry — the second's refusal takes nothing of it. */
  keeper.sent(second, false);
  keeper.sent(first, true);
  assert.equal(entered.length, 1);
  assert.equal(entered[0].owner, OWNER);
  assert.equal(entered[0].entry.side, 'short');
  /* Sent twice, kept once: a request's entry goes with it. */
  keeper.sent(first, true);
  assert.equal(entered.length, 1);
});

test('a grid’s start hears the same rules as an order that opens: held, it says why in one sentence and nothing starts', async () => {
  stand({ rules: { planOnly: true } });
  const asked = [];
  setGridRules({ ask: (request) => (asked.push(request), planLetsOrderAnswer(request)), sent: planSentOrder });
  useTrading.setState({ tools: () => ({}), orders: [] });
  const plan = gridPlan({ side: 'long', lower: MID * 0.98, upper: MID * 1.02, lines: 5, spacing: 'arithmetic', perOrderUsd: 20, cap: null, szDecimals: 5 }, MID).plan;
  const why = await useGrids.getState().start({ coin: 'BTC', plan, leverage: 2, maxLoss: 10, floor: 10 });
  assert.equal(why, 'PLAN');
  assert.deepEqual(useGrids.getState().ruled, { coin: 'BTC', why: 'Plan only: make a plan for this long first' });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].side, 'long', 'the grid stands for the long it can build');
  assert.ok(asked[0].size.coins > 0);
  /* No rules mounted at all: the grid waits as an order does while they are read. */
  setGridRules(null);
  assert.equal(await useGrids.getState().start({ coin: 'BTC', plan, leverage: 2, maxLoss: 10, floor: 10 }), 'PLAN');
  assert.equal(useGrids.getState().ruled.why, tt('ticket.rulesReading'));
  assert.deepEqual(placed, [], 'nothing went');
});
