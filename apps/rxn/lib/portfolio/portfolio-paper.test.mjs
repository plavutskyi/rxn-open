// The portfolio's AGG money, drawn — not its source read: the predictions cash and AGG's rows marked «Paper» (one word,
// what it means behind «i») when the account read them on AGG's paper trading, and nothing marked when real. Made-up
// figures.
import assert from 'node:assert/strict';
import test from 'node:test';

const win = { name: '', localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: 'https://rxn.gg/portfolio', pathname: '/portfolio', search: '', hostname: 'rxn.gg' } };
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
const { Balances, Bets } = await import('../../components/portfolio/Tables.tsx');
const { parseAgg } = await import('./view.ts');

const draw = (node, locale = 'en') => renderToStaticMarkup(createElement(I18nProvider, { locale, messages: messagesOf(locale) }, node));
const account = (balanceMode) => parseAgg({ wallet: '0x7e57000000000000000000000000000000000a11', appMode: balanceMode, balanceMode, balance: { cashUsd: 10000, availableUsd: 10000, reservedUsd: 0, tokens: [], positionsUsd: 0 }, positions: [{ venueEventId: 'e1', question: 'Fed cuts in December?', outcomes: [{ label: 'Yes', totalSize: 40, totalValue: 22, unrealizedPnl: 2 }] }] });

test('read on AGG’s paper trading: the predictions cash and each AGG row say «Paper», the rest behind «i»', () => {
  const agg = account('paper');
  const cash = draw(createElement(Balances, { dexes: [], spot: [], cash: agg.cash, paper: agg.paper }));
  assert.match(cash, /\$10,000\.00/);
  assert.match(cash, /data-testid="portfolio-paper"[^>]*>Paper<span class="wrap"><button[^>]*aria-label="Paper"/);
  const rows = draw(createElement(Bets, { bets: agg.positions, shares: [], paper: agg.paper }));
  assert.match(rows, /Yes<span[^>]*data-testid="portfolio-paper"[^>]*>Paper</);
  assert.match(draw(createElement(Bets, { bets: agg.positions, shares: [], paper: agg.paper }), 'uk'), />Паперові</, 'in the page’s language');
});

test('read live: no mark — real money looks as it did', () => {
  const agg = account('live');
  assert.doesNotMatch(draw(createElement(Balances, { dexes: [], spot: [], cash: agg.cash, paper: agg.paper })), /portfolio-paper/);
  assert.doesNotMatch(draw(createElement(Bets, { bets: agg.positions, shares: [], paper: agg.paper })), /portfolio-paper/);
});
