// «Plan first»'s card, drawn — not its source read. The card itself (`components/plan/PlanTicket.tsx`
// `PlanCard`) is rendered to markup with the page's own modules (`tests/page-modules.mjs`), a connected account in the
// stores, as the ticket hands it its orders: a way out has no card and no chip, an entry is planned, a flip is an entry.
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
process.env.NEXT_PUBLIC_RXN_PLAN = 'on';
process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';

const storage = new Map();
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: 'https://rxn.gg/trade', pathname: '/trade', search: '', hostname: 'rxn.gg' } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};

await import('../../tests/page-modules.mjs');
const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { I18nProvider } = await import('../../i18n/client.tsx');
const { messagesOf } = await import('../../i18n/messages/index.ts');
const { PlanCard } = await import('../../components/plan/PlanTicket.tsx');
const { NO_PLAN_ORDER, quotedPlanOrder, simplePlanOrders } = await import('../../components/trading/ticket/plan-order.ts');
const { useTrading } = await import('../trading/store.ts');
const { useMarket } = await import('../market/store.ts');
const { useRules } = await import('../../components/plan/useRules.ts');
const { usePlanTicket } = await import('../../components/plan/usePlanTicket.ts');
const { OWN_RULES_DEFAULT } = await import('./rules-kept.ts');

/* Drawn to markup, a store is read through its server snapshot — the state it was made with. Here the page is a browser
   with a wallet connected: every store the card reads answers with its state as set, as on the page. */
const React = (await import('react')).default;
const external = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, snapshot) => external(subscribe, snapshot, snapshot);

const OWNER = '0x4444444444444444444444444444444444444444';
const MID = 100_000;
const MARKET = { asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: MID, mid: MID, oracle: MID, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125 };
const ACCOUNT = { accountValue: 1_000, withdrawable: 1_000, positions: [], crossValue: 1_000, crossMaintenance: 0 };
/** A side's quote: coins, what of them opens, whether it works against a position held. */
const side = (sizeNumber, opening, reduces) => ({ quote: { leverage: 1, ticket: { sizeNumber, opening, reduces, entry: MID } } });

useMarket.setState({ coin: 'BTC', known: { BTC: { szDecimals: 5 } }, mids: { BTC: MID }, ctx: { BTC: { markPx: MID, midPx: MID, oraclePx: MID, funding: 0.0000125 } } });
useTrading.setState({ owner: OWNER, config: { open: true, builder: null }, profile: { exists: true, agents: [], takerRate: 0.00045, makerRate: 0.00015 }, markets: [MARKET], account: ACCOUNT, accounts: { '': ACCOUNT }, fills: [], guards: { BTC: false } });
useRules.setState({ owner: OWNER, kept: { version: 1, rules: { ...OWN_RULES_DEFAULT }, next: null, from: null }, day: null });

/** The card as the ticket draws it, its words in English. */
function draw(at, sideSet, orders, open = true) {
  usePlanTicket.setState({ drafts: {}, rows: null, applied: null, trend: {}, open, simpleSide: 'long' });
  const props = { coin: 'BTC', at, side: sideSet, orders, market: MARKET, account: ACCOUNT, book: null, rates: { taker: 0.00045, maker: 0.00015, builderRides: false }, leverage: 2, margin: 'isolated', quote: null };
  return renderToStaticMarkup(createElement(I18nProvider, { locale: 'en', messages: messagesOf('en') }, createElement(PlanCard, props)));
}
/** The chips of the simple ticket's card, in order: the sides it plans. */
const chips = (html) => [...(html.match(/data-testid="plan-ticket-side"[^>]*>(.*?)<\/span>/)?.[1] ?? '').matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);

test('the simple ticket with a long held: Short closes it — no chip for it; Long is planned', () => {
  const orders = simplePlanOrders({ long: side(0.005, 0.005, false), short: side(0.025, 0.015, true), close: { request: { side: 'short' }, usd: 1_000 } });
  const html = draw('simple', null, orders);
  assert.match(html, /data-testid="plan-ticket-card"/, 'the card is drawn');
  assert.deepEqual(chips(html), ['Long']);
  /* Nothing held: both sides are planned. */
  assert.deepEqual(chips(draw('simple', null, simplePlanOrders({ long: side(0.005, 0.005, false), short: side(0.005, 0.005, false), close: null }))), ['Long', 'Short']);
  assert.deepEqual(chips(draw('simple', null, { long: NO_PLAN_ORDER, short: NO_PLAN_ORDER })), ['Long', 'Short'], 'nothing typed yet: the card is there for the first order');
});

test('the simple ticket where both sides only reduce: no card at all, closed or open', () => {
  const out = { opens: false, size: 0.004, valueUsd: 400, leverage: 1, reduces: true };
  assert.equal(draw('simple', null, { long: out, short: out }), '');
  assert.equal(draw('simple', null, { long: out, short: out }, false), '');
});

test('the professional ticket: a way out on its side has no card; an entry and a flip past the position are planned', () => {
  const exact = quotedPlanOrder(side(0.01, 0, true));
  assert.equal(draw('pro', 'short', { short: exact }), '', 'Short for exactly the long held: a close');
  assert.equal(draw('pro', null, {}), '', 'no side picked');
  const flip = draw('pro', 'short', { short: quotedPlanOrder(side(0.025, 0.015, true)) });
  assert.match(flip, /data-testid="plan-ticket-card"/, 'a flip opens the other way: planned');
  const entry = draw('pro', 'long', { long: quotedPlanOrder(side(0.01, 0.01, false)) });
  assert.match(entry, /data-testid="plan-ticket-card"/);
  /* Closed, the card is its line — still there for an entry. */
  assert.match(draw('pro', 'long', { long: quotedPlanOrder(side(0.01, 0.01, false)) }, false), /data-testid="plan-ticket-line"/);
});

test('without a connected wallet the card draws nothing, whatever the orders', () => {
  const owner = useTrading.getState().owner;
  useTrading.setState({ owner: null });
  try {
    assert.equal(draw('simple', null, { long: NO_PLAN_ORDER, short: NO_PLAN_ORDER }), '');
  } finally {
    useTrading.setState({ owner });
  }
});
