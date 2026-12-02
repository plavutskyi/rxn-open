// The Predictions tab says the sides in the page's language — the AGG ticket and the event page (its outcomes, its books,
// its ticket's head) — while an order keeps the venue's own label. Drawn to markup with the page's own modules; made-up
// events. The live Hyperliquid ticket, trading code, is drawn by `lib/trading/ticket-names.test.mjs`.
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

await import('../../tests/page-modules.mjs');
const React = (await import('react')).default;
const external = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, snapshot) => external(subscribe, snapshot, snapshot);
const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { I18nProvider } = await import('../../i18n/client.tsx');
const { messagesOf } = await import('../../i18n/messages/index.ts');
const { AggTicket } = await import('../../components/predictions/AggTicket.tsx');

const uk = (node) => renderToStaticMarkup(createElement(I18nProvider, { locale: 'uk', messages: messagesOf('uk') }, node));
const side = (label, coin) => ({ label, coin, asset: 0 });
const MARKET = (yes, no) => ({ outcome: 0, label: 'Lakers vs Jazz', yes: side(yes, '#1'), no: side(no, '#2'), quote: 'USDH', feeScale: null, mid: null, mark: null, prevDay: null, volume: null, fallback: false });
const EVENT = { id: 'o1', kind: 'binary', title: 'Will it rain in Kyiv?', subtitle: null, cls: 'other', closesAt: null, startsAt: null, resolution: null, markets: [], volume: null, quote: 'USDH', subject: { kind: 'none' } };

test('the AGG ticket: «Yes» and «No» in the page’s language on its buttons', () => {
  const html = uk(createElement(AggTicket, { event: { ...EVENT, id: 'agg:e1', agg: { venues: ['polymarket'] } }, market: MARKET('Yes', 'No'), side: 0, onSide() {} }));
  assert.match(html, /<small>Так<\/small>/);
  assert.match(html, /<small>Ні<\/small>/);
  assert.doesNotMatch(html, /<small>Yes<\/small>/);
});

test('the event page: a three-way market’s «Draw», a «Yes» over its book and in its ticket head, in the page’s language', async () => {
  const { EventPage, TicketHead } = await import('../../components/predictions/EventPage.tsx');
  const leg = (label, n) => ({ ...MARKET('Yes', 'No'), outcome: n, label, yes: side('Yes', `#${n}0`), no: side('No', `#${n}1`) });
  const match = { ...EVENT, id: 'q1', kind: 'multi', title: 'Arsenal vs Chelsea', markets: [leg('Arsenal', 1), leg('Draw', 2), leg('Chelsea', 3)] };
  const page = uk(createElement(EventPage, { event: match, now: Date.parse('2026-11-20T12:00:00Z'), ticket: null, onOpen() {} }));
  assert.match(page, />Нічия</, '«Draw» is a word, said in Ukrainian');
  assert.doesNotMatch(page, />Draw</);
  assert.match(page, />Arsenal</, 'a team’s name stays as the venue gives it');
  const head = uk(createElement(TicketHead, { event: EVENT, market: MARKET('Yes', 'No'), side: 0 }));
  assert.doesNotMatch(head, /Yes/, 'the ticket head says «Так»');
});
