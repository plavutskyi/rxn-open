// The AGG money card and the ticket, drawn — not their source read. The balance row
// (`components/predictions/money/AggMoney.tsx` `BalanceRow`) and the ticket (`components/predictions/AggTicket.tsx`) are
// rendered to markup with the page's own modules (`tests/page-modules.mjs`), in each of AGG's modes: on real money «Add»
// and «Withdraw»; on «Paper trading» the figures marked «Paper» (what it means behind «i»), neither offered, the buy named
// a paper one; a mode not read — neither offered, a line that says so, and in the ticket «Unknown» and no buy. The figures
// are marked by the money they were read in (`balanceMode`). Made-up wallets and figures.
import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: 'https://rxn.gg/predictions', pathname: '/predictions', search: '', hostname: 'rxn.gg' } };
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
const { BalanceRow } = await import('../../components/predictions/money/AggMoney.tsx');
const { AggTicket } = await import('../../components/predictions/AggTicket.tsx');
const { isViewOnly } = await import('../../components/predictions/Tile.tsx');
const { readAccount, moneyOffers } = await import('./agg-money.ts');
const { useAggStatus } = await import('./agg-feed.ts');

/* Drawn to markup, a store is read through its server snapshot: here, the state as set. */
const React = (await import('react')).default;
const external = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, snapshot) => external(subscribe, snapshot, snapshot);

const WALLET = '0x7e57000000000000000000000000000000000a11';
const ACCOUNT = {
  wallet: WALLET,
  trading: true,
  balance: { cashUsd: 15.5, availableUsd: 12.5, reservedUsd: 3, tokens: [{ symbol: 'USDC', usd: 12.5, chains: [{ chainId: 8453, usd: 12.5 }] }], positionsUsd: 0 },
  deposit: { state: 'ready', address: '0x7e57000000000000000000000000000000000d0e', chains: [{ chainId: 8453, name: 'Base', token: {} }] },
  withdrawTo: [{ chainId: 8453, name: 'Base' }],
  signer: 'key',
  signedChain: 8453,
};

const words = (node) => renderToStaticMarkup(createElement(I18nProvider, { locale: 'en', messages: messagesOf('en') }, node));
const row = (appMode, balanceMode) => {
  const account = readAccount({ ...ACCOUNT, ...(appMode ? { appMode } : {}), ...(balanceMode ? { balanceMode } : {}) });
  return words(createElement(BalanceRow, { labelId: 'b', account, unread: false, mode: account.mode, offers: moneyOffers(account, true), onOpen() {}, onReread() {} }));
};
/* The buttons a person acts with: the «i» beside a word only opens its note. */
const buttons = (html) => [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].filter((m) => !/class="i"/.test(m[1])).map((m) => m[2]);

test('the card on real money: the balance, «Add» and «Withdraw»; no paper mark', () => {
  const html = row('live');
  assert.match(html, /\$12\.50/);
  assert.deepEqual(buttons(html), ['Add', 'Withdraw']);
  assert.doesNotMatch(html, /Paper/);
  assert.doesNotMatch(html, /agg-mode-unread/);
  assert.match(html, /\$3\.00 in orders</);
});

test('the card on AGG’s «Paper trading»: every balance figure marked, neither «Add» nor «Withdraw»', () => {
  const html = row('paper');
  assert.match(html, /\$12\.50<\/b><span[^>]*data-testid="agg-paper"[^>]*>Paper<span class="wrap"><button[^>]*aria-label="Paper"/, 'one word beside the balance, the rest behind «i»');
  assert.doesNotMatch(html, /not real money/, 'no wall of text beside the figure');
  assert.match(html, /\$3\.00 in orders · Paper</, 'beside what orders hold');
  assert.deepEqual(buttons(html), [], 'no way in or out of made-up money');
});

test('the card with AGG’s mode not read: neither «Add» nor «Withdraw», and the line that says so', () => {
  const html = row(undefined);
  assert.deepEqual(buttons(html), ['Try again'], 'only the way to read it again');
  assert.match(html, /data-testid="agg-mode-unread"[^>]*>Couldn’t read whether this is real money\. Add and Withdraw wait\./);
  assert.doesNotMatch(html, /not real money/, 'never said paper when not known');
  assert.doesNotMatch(html, /agg-paper/);
});

test('the card marks the figures by the money they were read in: AGG on paper but the balance read live is not marked', () => {
  assert.match(row('paper', 'paper'), /data-testid="agg-paper"/);
  const readLive = row('unknown', 'live');
  assert.doesNotMatch(readLive, /agg-paper/, 'real figures carry no tag');
  assert.match(readLive, /agg-mode-unread/, 'the mode not read is still said, and nothing moves');
  assert.deepEqual(buttons(readLive), ['Try again']);
});

/* The ticket, signed out (no card yet): the paper mark under the sum and the old balance line's class, by mode. */
const EVENT = {
  id: 'agg:ev1',
  kind: 'binary',
  title: 'December rate decision',
  subtitle: null,
  cls: 'economy',
  closesAt: null,
  startsAt: null,
  resolution: null,
  markets: [],
  volume: null,
  quote: 'USDC',
  subject: { kind: 'none' },
  agg: { venues: ['polymarket'] },
};
const MARKET = { outcome: 0, label: 'December rate decision', yes: { label: 'Yes', coin: '#agg:o-yes', asset: 0 }, no: { label: 'No', coin: '#agg:o-no', asset: 0 }, quote: 'USDC', feeScale: null, mid: null, mark: null, prevDay: null, volume: null, fallback: false };
const ticket = (status) => {
  useAggStatus.setState({ status: { reads: true, account: true, trading: true, venues: ['polymarket'], maxOrderUsd: 25, wallet: null, money: true, buyVenues: ['polymarket'], feeBips: 50, ...status } });
  return words(createElement(AggTicket, { event: EVENT, market: MARKET, side: 0, onSide() {} }));
};

test('the ticket says paper quietly under the sum while AGG runs on paper — and only then', () => {
  const paper = ticket({ appMode: 'paper' });
  assert.match(paper, /data-testid="agg-ticket-paper"[^>]*><span[^>]*data-mode="paper"[^>]*>Paper<span class="wrap"><button[^>]*aria-label="Paper"/, 'one word under the sum, the rest behind «i»');
  assert.doesNotMatch(paper, /agg-buy-waits/, 'a paper buy stays open: it spends the made-up balance');
  for (const appMode of ['live', 'unknown', undefined]) assert.doesNotMatch(ticket({ appMode }), /agg-ticket-paper/, String(appMode));
  assert.doesNotMatch(ticket({ appMode: 'paper', money: false }), /agg-ticket-paper/, 'without the money switch, as before');
});

test('AGG’s mode not read: the ticket says «Unknown» under the sum and offers no buy — a tap reads the mode again', () => {
  for (const appMode of ['unknown', undefined, 'broken']) {
    const html = ticket({ appMode });
    assert.match(html, /data-testid="agg-ticket-unknown"[^>]*><span[^>]*data-mode="unknown"[^>]*>Unknown<span class="wrap"><button[^>]*aria-label="Unknown"/, String(appMode));
    assert.match(html, /data-testid="agg-buy-waits"[^>]*>Buying waits · Try again<\/button>/, 'the buy is closed');
    assert.doesNotMatch(html, /Trading opens soon|Buy Yes/, 'no buy button of any kind');
  }
  assert.doesNotMatch(ticket({ appMode: 'live' }), /agg-ticket-unknown|agg-buy-waits/, 'real money: no tag, the buy as it was');
  assert.doesNotMatch(ticket({ appMode: 'unknown', money: false }), /agg-buy-waits/, 'without the money switch, as before');
});

test('the ticket in Ukrainian: the mode word and the closed buy in the page’s language', () => {
  useAggStatus.setState({ status: { reads: true, account: true, trading: true, venues: ['polymarket'], maxOrderUsd: 25, wallet: null, money: true, buyVenues: ['polymarket'], feeBips: 50, appMode: 'unknown' } });
  const html = renderToStaticMarkup(createElement(I18nProvider, { locale: 'uk', messages: messagesOf('uk') }, createElement(AggTicket, { event: EVENT, market: MARKET, side: 0, onSide() {} })));
  assert.match(html, />Невідомо</);
  assert.match(html, />Купівля чекає · Спробувати ще</);
});

test('«View only»: the card and the event page’s ticket give one answer, with the money switch or without it', () => {
  const cases = [
    { venues: ['kalshi'], money: false, buyVenues: undefined },
    { venues: ['kalshi'], money: true, buyVenues: ['polymarket'] },
    { venues: ['polymarket'], money: true, buyVenues: ['limitless'] },
    { venues: ['polymarket', 'kalshi'], money: false, buyVenues: undefined },
    { venues: ['polymarket'], money: true, buyVenues: ['polymarket'] },
  ];
  for (const c of cases) {
    const event = { ...EVENT, agg: { venues: c.venues } };
    useAggStatus.setState({ status: { reads: true, account: true, trading: true, venues: ['polymarket'], maxOrderUsd: 25, wallet: null, money: c.money, appMode: 'live', feeBips: 50, ...(c.buyVenues ? { buyVenues: c.buyVenues } : {}) } });
    const html = words(createElement(AggTicket, { event, market: MARKET, side: 0, onSide() {} }));
    const card = isViewOnly(event, c.buyVenues ?? null);
    assert.equal(/data-testid="agg-view-only"/.test(html), card, JSON.stringify(c));
    if (card) assert.doesNotMatch(html, /Buy Yes|Trading opens soon/, 'no buy where the card says View only');
  }
});

test('with the money card the ticket leaves out the old balance line; paying from the wallet itself keeps it', () => {
  assert.match(ticket({ appMode: 'live' }), /class="buy oldLineGone"/);
  assert.doesNotMatch(ticket({ appMode: 'live', selfCustody: true }), /oldLineGone/);
  assert.doesNotMatch(ticket({ appMode: 'live', money: false }), /oldLineGone/);
});
