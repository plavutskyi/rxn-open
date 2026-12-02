// An AGG buy from the ticket, through its states — not one picture of the ticket: the order store
// (`lib/predictions/agg-order.ts`) is driven through Confirm, the route's answers and AGG's mode lost and read again, and
// the ticket (`components/predictions/AggTicket.tsx`) and its trading part (`components/trading/AggTrade.tsx`) are drawn
// after every step from the stores as they stand. The built page in a browser, against the routes and a stand that
// answers as AGG does, is driven through the same steps by a scenario kept beside the release records. Made-up wallets
// and figures.
import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: 'https://rxn.gg/trade', pathname: '/trade', search: '', hostname: 'rxn.gg' } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};

await import('./page-modules.mjs');
const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { I18nProvider } = await import('../i18n/client.tsx');
const { messagesOf } = await import('../i18n/messages/index.ts');
const { AggTicket } = await import('../components/predictions/AggTicket.tsx');
const AggTrade = (await import('../components/trading/AggTrade.tsx')).default;
const { useAggStatus } = await import('../lib/predictions/agg-feed.ts');
const { useWallet } = await import('../lib/wallet/store.ts');
const { AGAIN_AFTER_MS, onAggAccountAgain } = await import('../lib/predictions/agg-again.ts');
const { CHECK_AGAIN_MS, FOLLOW_TRIES, aggOrderHeld, checkAggOrder, clearAggOrder, endOf, sendAggOrder, useAggOrder } = await import('../lib/predictions/agg-order.ts');

/* Drawn to markup, a store is read through its server snapshot: here, the state as set. */
const React = (await import('react')).default;
const external = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, snapshot) => external(subscribe, snapshot, snapshot);

const WALLET = '0x7e57000000000000000000000000000000000a11';
const OUTCOME = 'o-yes';
const EVENT = { id: 'agg:ev1', kind: 'binary', title: 'December rate decision', subtitle: null, cls: 'economy', closesAt: null, startsAt: null, resolution: null, markets: [], volume: null, quote: 'USDC', subject: { kind: 'none' }, agg: { venues: ['polymarket'] } };
const MARKET = { outcome: 0, label: 'December rate decision', yes: { label: 'Yes', coin: `agg:${OUTCOME}`, asset: 0 }, no: { label: 'No', coin: 'agg:o-no', asset: 0 }, quote: 'USDC', feeScale: null, mid: null, mark: null, prevDay: null, volume: null, fallback: false };
const QUOTE = { quoteId: 'q_live_1', side: 'buy', shares: 9.6, price: 0.52, totalUsd: 5, payoutUsd: 9.6, feesUsd: 0.03, venues: ['polymarket'], details: [], preview: false, expiresAt: new Date(Date.now() + 60_000).toISOString(), rxn: null, error: null, short: false };
const CLASSES = { act: 'act', note: 'note', done: 'done', more: 'more' };

const status = (appMode) => useAggStatus.setState({ status: { reads: true, account: true, trading: true, venues: ['polymarket'], maxOrderUsd: 25, wallet: WALLET, money: true, buyVenues: ['polymarket'], feeBips: 50, appMode } });
const words = (node, locale = 'en') => renderToStaticMarkup(createElement(I18nProvider, { locale, messages: messagesOf(locale) }, node));
/* The event page's ticket, as AGG's mode reads now; and its trading part, as the door draws it. */
const ticket = (locale) => words(createElement(AggTicket, { event: EVENT, market: MARKET, side: 0, onSide() {} }), locale);
const trade = (locale) => {
  const appMode = useAggStatus.getState().status?.appMode;
  const money = appMode === 'live' || appMode === 'paper' ? { appMode, tag: null, changed: 'changed', cardShowsBalance: true } : undefined;
  return words(createElement(AggTrade, { outcomeId: OUTCOME, spendUsd: 5, quote: QUOTE, label: 'Buy Yes → Win $9.60', classes: CLASSES, money }), locale);
};
const buyButton = (html) => /<button[^>]*class="act"[^>]*>Buy Yes → Win \$9\.60<\/button>/.test(html);

useWallet.setState({ wallet: { provider: { request: async () => null }, info: { name: 'Made-up wallet', uuid: 'u', icon: '', rdns: 'made.up' } }, address: WALLET, chainId: 42161 });

/**
 * RXN's routes as the order store reads them, step by step: the order's answer, and each status read held until the test
 * lets it answer. `later` keeps the store's own timers for the test to run.
 */
function routes() {
  const log = [];
  const timers = [];
  let order = { status: 200, body: { accepted: { quoteId: 'q_live_1', orderIds: ['o1'], status: 'accepted', alreadyAccepted: false }, appMode: 'live' } };
  let execution = { quoteId: 'q_live_1', state: 'placing', terminal: false, error: null, orders: [] };
  const waits = [];
  const io = {
    post: async (path, body) => (log.push({ method: 'POST', path, body }), order),
    get: async (path) => (log.push({ method: 'GET', path }), { status: 200, body: { execution, appMode: 'live' } }),
    wait: () => new Promise((done) => waits.push(done)),
    later: (run, ms) => void timers.push({ run, ms }),
    visible: () => true,
    now: () => Date.parse('2026-11-20T12:00:00Z'),
  };
  /* One status read: the store's wait ends, it reads, and the answer is taken. */
  const step = async () => {
    while (waits.length === 0) await new Promise((r) => setImmediate(r));
    waits.shift()();
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
  };
  return {
    io,
    log,
    timers,
    step,
    answerOrder: (next) => void (order = next),
    fill: (next) => void (execution = { ...execution, ...next }),
  };
}

const reset = () => useAggOrder.setState({ order: null, own: 0 });

test('Confirm, then AGG’s mode not read, then read again: the order’s way stays on screen, its result is said, and no second buy meanwhile', async () => {
  reset();
  const r = routes();
  let reread = 0;
  const off = onAggAccountAgain(() => (reread += 1));
  status('live');
  assert.ok(buyButton(trade()), 'before: the buy');

  /* Confirm: the order is taken by the route, and followed — the account read again at once: AGG holds its money now. */
  const sent = await sendAggOrder({ quoteId: 'q_live_1', wallet: WALLET, outcomeId: OUTCOME, venues: ['polymarket'], appMode: 'live' }, r.io);
  assert.equal(sent.state, 'filling');
  assert.equal(reread, 1, 'the account read again once AGG took it');
  assert.deepEqual(r.log[0], { method: 'POST', path: 'orders', body: { quoteId: 'q_live_1', wallet: WALLET.toLowerCase(), appMode: 'live' } });
  await r.step();
  assert.match(r.log.at(-1).path, /^orders\/q_live_1\?wallet=0x7e57[0-9a-f]+&appMode=live$/, 'asked in the money it was ordered in');

  /* AGG's mode is read again and not read: the ticket keeps the trading part, never «Buying waits» over the order. */
  status('unknown');
  const unread = ticket();
  assert.doesNotMatch(unread, /agg-buy-waits/, 'the order out is not drawn away');
  assert.match(unread, /Trading opens soon/, 'the trading part’s place (its door is shut in this test), not the closed buy');
  const filling = trade();
  assert.match(filling, /data-testid="agg-order-filling"[^>]*>Order sent · filling…<\/button>/);
  assert.equal(buyButton(filling), false, 'no buy while it fills');
  assert.equal(aggOrderHeld(useAggOrder.getState().order, WALLET), true);

  /* A second Confirm meanwhile sends nothing. */
  assert.equal(await sendAggOrder({ quoteId: 'q_live_2', wallet: WALLET, outcomeId: OUTCOME, venues: ['polymarket'], appMode: 'live' }, r.io), null);
  assert.equal(r.log.filter((x) => x.method === 'POST').length, 1, 'one order sent, ever');

  /* AGG's mode reads again, and the fill ends: filled — said, the account read again at once and after a pause. */
  status('live');
  r.fill({ state: 'filled', terminal: true, orders: [{ venue: 'polymarket', status: 'filled', event: 'fill', filledUsd: 4.97, actualShares: 9.6 }] });
  const before = reread;
  await r.step();
  assert.equal(useAggOrder.getState().order.state, 'filled');
  assert.equal(reread, before + 1, 'the account read again at once');
  const done = trade();
  assert.match(done, /data-testid="agg-order-line"[^>]*>Filled on Polymarket\.<\/p>/);
  assert.ok(buyButton(done), 'the buy comes back once the end is known');
  /* Had AGG's mode been lost again by then, the result is still said — beside «Buying waits». */
  status('unknown');
  const after = ticket();
  assert.match(after, /data-testid="agg-buy-waits"/);
  assert.match(after, /data-testid="agg-order-line"[^>]*>Filled on Polymarket\.<\/p>/);
  off();
});

test('a minute and no end: «not known — check Mine» in place of the buy, «Check again», and asked again by itself until AGG says', async () => {
  reset();
  const r = routes();
  status('live');
  await sendAggOrder({ quoteId: 'q_live_1', wallet: WALLET, outcomeId: OUTCOME, venues: ['polymarket'], appMode: 'live' }, r.io);
  for (let n = 0; n < FOLLOW_TRIES; n += 1) await r.step();
  assert.equal(useAggOrder.getState().order.state, 'unknown');
  const open = trade();
  assert.match(open, /data-testid="agg-order-unknown"[^>]*>Couldn’t read how your order stands\. Check Mine before you buy again\.<\/p>/);
  assert.match(open, /<button[^>]*class="more"[^>]*>Check again<\/button>/);
  assert.equal(buyButton(open), false, 'no buy while its state is not known');
  assert.match(trade('uk'), />Не вдалося прочитати, що з ордером\. Перегляньте «Мої», перш ніж купувати знову\.</, 'in the page’s language');
  /* A new review does not let go of it. */
  clearAggOrder();
  assert.equal(useAggOrder.getState().order.state, 'unknown');

  /* «Check again»: still nothing — still not known. */
  await checkAggOrder(r.io);
  assert.equal(useAggOrder.getState().order.state, 'unknown');
  /* Asked again by itself, the pause growing; AGG says at last: not filled — the buy comes back, with the venue's word. */
  assert.equal(r.timers[0].ms, CHECK_AGAIN_MS[0]);
  r.fill({ state: 'failed', terminal: true, error: 'no liquidity', orders: [] });
  await r.timers.shift().run();
  assert.equal(useAggOrder.getState().order.state, 'notFilled');
  const ended = trade();
  assert.match(ended, />Not filled: no liquidity</);
  assert.ok(buyButton(ended));
});

test('the order’s own answer: refused before anything went is «not bought» in the page’s words; no answer is followed, never called refused', async () => {
  reset();
  const r = routes();
  status('live');
  r.answerOrder({ status: 503, body: { error: { code: 'PROVIDER_UNAVAILABLE', message: 'Could not read whether AGG runs on real money or on paper. Nothing was sent; try again in a moment.', nothingSent: true, why: 'mode-unknown' } } });
  const refused = await sendAggOrder({ quoteId: 'q_live_1', wallet: WALLET, outcomeId: OUTCOME, venues: ['polymarket'], appMode: 'live' }, r.io);
  assert.equal(refused.state, 'refused');
  assert.equal(r.log.filter((x) => x.method === 'GET').length, 0, 'nothing to ask after');
  assert.match(trade('uk'), /data-testid="agg-order-line"[^>]*>Не вдалося прочитати, AGG на справжніх чи паперових грошах\. Нічого не надіслано; спробуйте ще раз за мить\.<\/p>/);
  assert.ok(buyButton(trade()), 'the buy is back: nothing was spent');

  /* AGG refused the fill itself — the balance short: not bought, said by its reason in the page's language, the buy back. */
  reset();
  const short = routes();
  short.answerOrder({ status: 422, body: { error: { code: 'ORDER_REFUSED', message: 'Your Predictions balance is short for this order. Nothing was sent.', nothingSent: true, reason: 'balance' } } });
  const notSent = await sendAggOrder({ quoteId: 'q_live_1', wallet: WALLET, outcomeId: OUTCOME, venues: ['polymarket'], appMode: 'live' }, short.io);
  assert.deepEqual([notSent.state, notSent.reason], ['refused', 'balance']);
  assert.equal(short.log.filter((x) => x.method === 'GET').length, 0, 'nothing to ask after');
  assert.equal(aggOrderHeld(useAggOrder.getState().order, WALLET), false, 'nothing held: the buy may go again');
  assert.match(trade(), /data-testid="agg-order-line"[^>]*>Not bought: your Predictions balance is short\. Nothing was spent\.<\/p>/);
  assert.match(trade('uk'), /data-testid="agg-order-line"[^>]*>Не куплено: бракує балансу прогнозів\. Нічого не витрачено\.<\/p>/);
  assert.ok(buyButton(trade()), 'the buy is back');

  /* A 503 the route does not mark (AGG answered the fill with an error) and no answer at all: the order may be in. */
  for (const answer of [{ status: 503, body: { error: { code: 'PROVIDER_UNAVAILABLE', message: 'The market feed is unavailable right now.' } } }, null]) {
    reset();
    const again = routes();
    again.answerOrder(answer);
    const out = await sendAggOrder({ quoteId: 'q_live_1', wallet: WALLET, outcomeId: OUTCOME, venues: ['polymarket'], appMode: 'live' }, again.io);
    assert.equal(out.state, 'filling', JSON.stringify(answer));
    assert.equal(buyButton(trade()), false);
    await again.step();
    assert.equal(again.log.at(-1).method, 'GET', 'asked after by its quote id');
  }
});

test('how a fill ended, by AGG’s own word: a fill in part is never «filled», a word not known is not known', () => {
  const ended = (state, orders = [], terminal = true) => endOf({ execution: { state, terminal, error: null, orders } });
  assert.equal(ended('placing', [], false), null);
  assert.equal(ended('filled', [{ status: 'filled', actualShares: 2 }]), 'filled');
  assert.equal(ended('filled', [{ status: 'partially_filled', actualShares: 1 }]), 'partly');
  assert.equal(ended('failed', [{ status: 'filled', actualShares: 1 }]), 'partly', 'a venue filled before it failed');
  assert.equal(ended('expired'), 'notFilled');
  assert.equal(ended('settling'), 'unknown');
});

test('a trade ended: every reader of the account reads it at once and again a moment later', () => {
  const later = [];
  let a = 0;
  let b = 0;
  const offA = onAggAccountAgain(() => (a += 1));
  const offB = onAggAccountAgain(() => (b += 1));
  /* Imported here only for the pause: the store calls it the same way. */
  return import('../lib/predictions/agg-again.ts').then(({ aggAccountAgain }) => {
    aggAccountAgain((run, ms) => later.push({ run, ms }));
    assert.deepEqual([a, b], [1, 1]);
    assert.deepEqual(later.map((x) => x.ms), AGAIN_AFTER_MS.filter((ms) => ms > 0));
    offB();
    later[0].run();
    assert.deepEqual([a, b], [2, 1], 'a reader gone is not asked');
    offA();
  });
});
