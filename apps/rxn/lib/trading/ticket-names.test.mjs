// The live Hyperliquid ticket of the Predictions tab says the sides as the tab hands them (`say`, the tab's translator):
// «Yes» — «Так» in Ukrainian, a team's name as the venue gives it; without a translator, as given. The order keeps the
// venue's own label. Drawn to markup with the page's own modules; made-up events.
import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), location: { href: 'https://rxn.gg/uk/predictions', origin: 'https://rxn.gg', pathname: '/uk/predictions', search: '', hostname: 'rxn.gg' } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};
/* The trading code opens a channel between tabs on import: none here, so the test ends when its work does. */
globalThis.BroadcastChannel = undefined;

await import('../../tests/page-modules.mjs');
const React = (await import('react')).default;
const external = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, snapshot) => external(subscribe, snapshot, snapshot);
const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { I18nProvider } = await import('../../i18n/client.tsx');
const { messagesOf } = await import('../../i18n/messages/index.ts');
const { useSideName } = await import('../../components/predictions/sideName.ts');
const PredictionTicket = (await import('../../components/trading/PredictionTicket.tsx')).default;

const uk = (node) => renderToStaticMarkup(createElement(I18nProvider, { locale: 'uk', messages: messagesOf('uk') }, node));
const side = (label, coin) => ({ label, coin, asset: 0 });
const MARKET = (yes, no) => ({ outcome: 0, label: 'Lakers vs Jazz', yes: side(yes, '#1'), no: side(no, '#2'), quote: 'USDH', feeScale: null, mid: null, mark: null, prevDay: null, volume: null, fallback: false });
const EVENT = { id: 'o1', kind: 'binary', title: 'Will it rain in Kyiv?', subtitle: null, cls: 'other', closesAt: null, startsAt: null, resolution: null, markets: [], volume: null, quote: 'USDH', subject: { kind: 'none' } };

test('the live Hyperliquid ticket says the sides as the tab hands them; a team’s name stays the venue’s', () => {
  function Live({ market }) {
    const say = useSideName(EVENT.title);
    return createElement(PredictionTicket, { event: EVENT, market, side: 0, onSide() {}, say });
  }
  const html = uk(createElement(Live, { market: MARKET('Yes', 'No') }));
  assert.match(html, /<span>Так<\/span>/);
  assert.match(html, /<span>Ні<\/span>/);
  assert.doesNotMatch(html, /<span>Yes<\/span>/);
  const teams = uk(createElement(Live, { market: MARKET('LAL', 'UTA') }));
  assert.match(teams, /<span>LAL<\/span>/, 'a name is no common word');
  /* Without a translator the ticket shows what it was given, as before. */
  assert.match(uk(createElement(PredictionTicket, { event: EVENT, market: MARKET('Yes', 'No'), side: 0, onSide() {} })), /<span>Yes<\/span>/);
});
