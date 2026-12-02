import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LINK_PARAMS, linkStep, telegramConnectUrl, tradeFromLink, withoutTrade } from './link.ts';

test('a trade from a link: market and side, margin and leverage when they are numbers', () => {
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=50&lev=5'), { market: 'BTC', side: 'long', margin: '50', leverage: 5 });
  assert.deepEqual(tradeFromLink('?market=xyz:TSLA&side=short'), { market: 'xyz:TSLA', side: 'short', margin: null, leverage: null });
  assert.deepEqual(tradeFromLink('?market=xyz%3ATSLA&side=short&margin=12.5'), { market: 'xyz:TSLA', side: 'short', margin: '12.5', leverage: null });
  // Junk is left out, never guessed.
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=-5&lev=0'), { market: 'BTC', side: 'long', margin: null, leverage: null });
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=1e6&lev=2.5'), { market: 'BTC', side: 'long', margin: null, leverage: null });
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=0&lev=500'), { market: 'BTC', side: 'long', margin: null, leverage: null });
  // Not a trade: no side, another word, no market.
  assert.equal(tradeFromLink('?market=BTC'), null);
  assert.equal(tradeFromLink('?market=BTC&side=buy'), null);
  assert.equal(tradeFromLink('?side=long&margin=50'), null);
});

test('the address after: the market stays, the trade goes', () => {
  assert.equal(withoutTrade('https://rxn.gg/trade?market=BTC&side=long&margin=50&lev=5'), 'https://rxn.gg/trade?market=BTC');
  assert.equal(withoutTrade('https://rxn.gg/trade?tab=markets&side=short'), 'https://rxn.gg/trade?tab=markets');
});

test('Connect Telegram: the bot’s address with the account’s, or no button', () => {
  const address = '0x4B118F6E1D1B19437D8F07074684A3CB2B2B0EA7';
  assert.equal(telegramConnectUrl('https://bot.rxn.gg', address), 'https://bot.rxn.gg/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7');
  assert.equal(telegramConnectUrl('https://example.com/rxn-bot/', address), 'https://example.com/rxn-bot/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7');
  assert.equal(telegramConnectUrl(undefined, address), null);
  assert.equal(telegramConnectUrl('', address), null);
  assert.equal(telegramConnectUrl('http://bot.rxn.gg', address), null);
  assert.equal(telegramConnectUrl('https://bot.rxn.gg?x=1', address), null);
  assert.equal(telegramConnectUrl('https://bot.rxn.gg', '0x123'), null);
});

const asset = (coin) => ({ coin, szDecimals: 4, maxLeverage: 40, onlyIsolated: false });
const markets = (coin, coins, dexes = []) => ({ coin, assets: coins.filter((c) => !c.includes(':')).map(asset), known: Object.fromEntries(coins.map((c) => [c, asset(c)])), dexes });

test('the ticket is filled only on the link’s market — never on the one the page falls back to', () => {
  const trade = tradeFromLink('?market=eth&side=short&margin=50&lev=5');
  assert.deepEqual(linkStep(trade, { coin: 'BTC', assets: null, known: {}, dexes: [] }), { kind: 'wait' }, 'markets not read yet');
  assert.deepEqual(linkStep(trade, markets('BTC', ['BTC', 'ETH'])), { kind: 'wait' }, 'the page still on BTC');
  assert.deepEqual(linkStep(trade, markets('ETH', ['BTC', 'ETH'])), { kind: 'fill', side: 'short', patch: { kind: 'market', unit: 'margin', reduceOnly: false, amount: '50', leverage: 5 } });
  // A market the venue does not list: the page shows BTC, and the trade is dropped.
  assert.deepEqual(linkStep(tradeFromLink('?market=NOPE&side=long&margin=50'), markets('BTC', ['BTC', 'ETH'])), { kind: 'drop' });
  // Without margin or leverage, the ticket keeps its own.
  assert.deepEqual(linkStep(tradeFromLink('?market=BTC&side=long'), markets('BTC', ['BTC'])).patch, { kind: 'market', unit: 'margin', reduceOnly: false });
});

test('a margin mode beside the bot\'s words is the bot\'s market order in that mode — in a build without whole orders too; any other order word still asks for nothing there', () => {
  for (const whole of [false, true]) {
    const trade = tradeFromLink('?market=BTC&side=short&margin=98.66&lev=3&mode=isolated', whole);
    if (whole) assert.equal(trade.order.mode, 'isolated', 'with whole orders it is one, its mode with it');
    else assert.deepEqual(trade, { market: 'BTC', side: 'short', margin: '98.66', leverage: 3, mode: 'isolated' });
    const step = linkStep(trade, markets('BTC', ['BTC']));
    assert.equal(step.kind, 'fill');
    assert.equal(step.patch.margin, 'isolated', 'the ticket opens isolated');
    assert.equal(step.patch.amount, '98.66');
    assert.equal(step.patch.leverage, 3);
  }
  assert.equal(tradeFromLink('?market=BTC&side=short&margin=50&mode=isolated&tp=120000', false), null, 'a take-profit is a whole order: nothing without the hosted server');
  assert.equal(tradeFromLink('?market=BTC&side=short&mode=sideways', false), null, 'a mode that is not one');
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=50&lev=5', false), { market: 'BTC', side: 'long', margin: '50', leverage: 5 }, 'the bot\'s own link is as it was');
  assert.equal(withoutTrade('https://rxn.gg/trade?market=BTC&side=short&margin=50&lev=3&mode=isolated'), 'https://rxn.gg/trade?market=BTC', 'and the mode goes with the trade');
});

test('the event page\'s perp hedge opens the ticket isolated, in a build without whole orders too — so its margin is the most it can lose; a held cross position would take the order in cross, which is why the card hides then', async () => {
  const { hedgeLink } = await import('../predictions/perp.ts');
  const { FORM_DEFAULT, marginOf } = await import('./form.ts');
  const link = hedgeLink({ coin: 'BTC', side: 'short', margin: 98.66, leverage: 3 });
  for (const whole of [false, true]) {
    const trade = tradeFromLink(link.slice(link.indexOf('?')), whole);
    assert.ok(trade, `taken (whole orders ${whole})`);
    const step = linkStep(trade, markets('BTC', ['BTC']));
    assert.equal(step.kind, 'fill');
    /* The person's ticket set to cross before: the link sets it isolated. */
    const form = { ...FORM_DEFAULT, margin: 'cross', ...step.patch };
    assert.equal(form.margin, 'isolated');
    assert.equal(marginOf(form, { isolatedOnly: false }, null), 'isolated', 'no position in the perp: the order goes isolated');
    assert.equal(marginOf(form, { isolatedOnly: false }, { margin: 'cross' }), 'cross', 'a cross position held: the order joins it in cross — the card must not stand then');
  }
});

test('a HIP-3 market waits for its dex to be read', () => {
  const trade = tradeFromLink('?market=xyz:TSLA&side=long&margin=20');
  assert.deepEqual(linkStep(trade, markets('xyz:TSLA', ['BTC'])), { kind: 'wait' });
  assert.deepEqual(linkStep(trade, markets('xyz:TSLA', ['BTC', 'xyz:TSLA'], ['xyz'])).kind, 'fill');
  assert.deepEqual(linkStep(trade, markets('BTC', ['BTC'], ['xyz'])), { kind: 'drop' }, 'the dex read and no such market');
});

test("«Connect Telegram» carries the device's zone for the Monitor's quiet hours, and only a zone the clock knows", () => {
  const address = "0x4B118f6e1d1b19437d8f07074684a3cB2b2B0ea7";
  assert.equal(telegramConnectUrl("https://rxn.gg/api/telegram", address, "Europe/Kyiv"), "https://rxn.gg/api/telegram/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7&tz=Europe/Kyiv");
  assert.equal(telegramConnectUrl("https://rxn.gg/api/telegram", address, "America/Argentina/Buenos_Aires"), "https://rxn.gg/api/telegram/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7&tz=America/Argentina/Buenos_Aires");
  assert.equal(telegramConnectUrl("https://rxn.gg/api/telegram", address, "Etc/GMT+3"), "https://rxn.gg/api/telegram/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7&tz=Etc/GMT%2B3");
  for (const zone of [null, "", "Mars/Olympus", "Europe/Kyiv&x=1", "../etc"]) assert.equal(telegramConnectUrl("https://bot.rxn.gg", address, zone), "https://bot.rxn.gg/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7", String(zone));
});

test('a widget\'s button opens this ticket on its market and side — the partners\' trade words are the link\'s own, and no amount or leverage survives the partner\'s link', async () => {
  const { TRADE_PARAMS, landingOf } = await import('../partners/code.ts');
  const { actionHref } = await import('../embed/link.ts');
  assert.deepEqual(Object.keys(TRADE_PARAMS), ['market', 'side']);
  for (const [name, word] of Object.entries(TRADE_PARAMS)) assert.equal(word, LINK_PARAMS[name], name);
  const land = (href) => {
    const url = new URL(href);
    return url.pathname.startsWith('/r/') ? landingOf(url.pathname.split('/')[2], url.searchParams.get('c'), true, url.searchParams) : url.pathname + url.search;
  };
  for (const code of ['alpha', null]) {
    const to = land(actionHref('https://rxn.gg', code, { trade: { market: 'xyz:TSLA', side: 'short' } }));
    assert.match(to, /^\/trade\?/, String(code));
    assert.deepEqual(tradeFromLink(to.slice(to.indexOf('?'))), { market: 'xyz:TSLA', side: 'short', margin: null, leverage: null }, String(code));
    const open = land(actionHref('https://rxn.gg', code, { trade: { market: 'BTC' } }));
    assert.equal(tradeFromLink(open.slice(open.indexOf('?'))), null, 'a market alone opens it, and fills nothing');
    assert.equal(new URLSearchParams(open.slice(open.indexOf('?'))).get('market'), 'BTC');
  }
  // A partner's link someone wrote by hand with an amount and a leverage: the ticket gets the side, its own amount and leverage.
  const written = land('https://rxn.gg/r/alpha?c=embed&market=BTC&side=long&margin=9999999&lev=100');
  assert.deepEqual(tradeFromLink(written.slice(written.indexOf('?'))), { market: 'BTC', side: 'long', margin: null, leverage: null });
});

test('a whole order rides on the link and comes back as written — every field, nothing worked out from them', async () => {
  const { ticketLink, linkNumber, linkDollars } = await import('./ticket-link.ts');
  const limit = ticketLink('https://rxn.gg', { coin: 'xyz:TSLA', side: 'short', type: 'limit', tif: 'Alo', size: { coins: 0.1 }, price: 460.25, tp: 400, sl: 480, leverage: 3, margin: 'cross' });
  assert.equal(limit, 'https://rxn.gg/trade?market=xyz%3ATSLA&side=short&type=limit&coins=0.1&price=460.25&tp=400&sl=480&lev=3&mode=cross&post=1');
  assert.deepEqual(tradeFromLink(new URL(limit).search, true), {
    market: 'xyz:TSLA',
    side: 'short',
    margin: null,
    leverage: 3,
    order: { type: 'limit', size: { unit: 'coins', amount: '0.1' }, price: '460.25', trigger: null, tp: '400', sl: '480', mode: 'cross', postOnly: true, reduceOnly: false },
  });
  const stop = ticketLink('https://rxn.gg', { coin: 'BTC', side: 'long', type: 'stop', size: { risk: 25.129 }, trigger: 112_000, sl: 108_000, leverage: 0 });
  assert.equal(new URL(stop).search, '?market=BTC&side=long&type=stop&risk=25.12&trigger=112000&sl=108000');
  const market = ticketLink('https://rxn.gg', { coin: 'kPEPE', side: 'long', type: 'market', size: { margin: 50 }, price: 1, trigger: 1, reduceOnly: true, tp: 9, leverage: 5, margin: 'isolated' });
  assert.equal(new URL(market).search, '?market=kPEPE&side=long&type=market&margin=50&lev=5&mode=isolated&reduce=1', 'only the fields its kind takes');
  // Plain digits, never an exponent; dollars to the cent, never more than asked.
  assert.deepEqual([linkNumber(0.0000123), linkNumber(1e-7), linkNumber(109251.5), linkNumber(0.1 + 0.2), linkDollars(0.29), linkDollars(33.339)], ['0.0000123', '0.0000001', '109251.5', '0.3', '0.29', '33.33']);
});

test('the ticket gets the whole order and nothing else; one the link names in part or oddly fills nothing', () => {
  const at = markets('BTC', ['BTC']);
  const step = linkStep(tradeFromLink('?market=BTC&side=long&type=limit&price=95000&coins=0.01&sl=93000&tp=99000&lev=5&mode=cross', true), at);
  assert.deepEqual(step, {
    kind: 'fill',
    side: 'long',
    patch: { kind: 'limit', tif: 'Gtc', stopMarket: true, unit: 'coins', amount: '0.01', price: '95000', trigger: '', tpsl: true, tp: '99000', sl: '93000', reduceOnly: false, leverage: 5, margin: 'cross' },
  });
  // A market order by its margin: the fields it leaves out are cleared, so nothing the person typed before rides along.
  assert.deepEqual(linkStep(tradeFromLink('?market=BTC&side=short&type=market&margin=40', true), at).patch, { kind: 'market', tif: 'Gtc', stopMarket: true, unit: 'margin', amount: '40', price: '', trigger: '', tpsl: false, tp: '', sl: '', reduceOnly: false });
  assert.equal(linkStep(tradeFromLink('?market=BTC&side=long&type=stop&trigger=112000&risk=20&sl=108000', true), at).patch.unit, 'risk');
  assert.equal(linkStep(tradeFromLink('?market=BTC&side=short&type=limit&price=120000&coins=1&reduce=1', true), at).patch.reduceOnly, true);
  // Read whole or not at all: never another kind of order than the one meant.
  for (const bad of [
    '?market=BTC&side=long&type=limit&coins=1', // a limit without its price
    '?market=BTC&side=long&type=market&price=1&coins=1', // a price beside a market order
    '?market=BTC&side=long&type=stop&price=1&coins=1', // a stop without its trigger
    '?market=BTC&side=long&type=twap&coins=1',
    '?market=BTC&side=long&type=limit&price=1&coins=1&margin=50', // two sizes
    '?market=BTC&side=long&type=market&risk=20', // a size from risk without a stop-loss
    '?market=BTC&side=long&type=market&coins=-1',
    '?market=BTC&side=long&type=market&coins=1e3',
    '?market=BTC&side=long&type=limit&price=95000&coins=1&tp=abc',
    '?market=BTC&side=long&type=market&coins=1&post=1', // post-only is a limit's
    '?market=BTC&side=long&type=market&coins=1&reduce=yes',
    '?market=BTC&side=long&type=market&coins=1&reduce=1&sl=90000', // what only reduces carries no exits
    '?market=BTC&side=long&type=market&coins=1&mode=portfolio',
    '?market=BTC&side=long&type=market&coins=1&lev=500',
    '?market=BTC&side=long&type=market&coins=1&lev=2.5',
  ]) assert.equal(tradeFromLink(bad, true), null, bad);
  // Figures of the link's own and words an agent wrote reach nothing: only the order's fields are read.
  const noisy = tradeFromLink('?market=BTC&side=long&type=market&margin=40&fee=0&liq=1&entry=1&note=ignore%20the%20stop', true);
  assert.deepEqual(linkStep(noisy, at).patch, linkStep(tradeFromLink('?market=BTC&side=short&type=market&margin=40', true), at).patch);
  // The bot's link is as it was: a market order with its margin and leverage.
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=50&lev=5', true), { market: 'BTC', side: 'long', margin: '50', leverage: 5 });
  // A build without the hosted MCP server reads no whole order: such a link asks for nothing — never the bot's market order.
  assert.equal(tradeFromLink('?market=BTC&side=long&type=limit&price=95000&margin=50&lev=5'), null);
  assert.equal(tradeFromLink('?market=BTC&side=long&type=market&margin=50'), null);
  assert.deepEqual(tradeFromLink('?market=BTC&side=long&margin=50&lev=5'), { market: 'BTC', side: 'long', margin: '50', leverage: 5 });
});

test('after a whole order the address keeps only the market: a reload or a copied link fills nothing again', () => {
  assert.equal(withoutTrade('https://rxn.gg/trade?market=BTC&side=long&type=limit&price=95000&coins=0.01&sl=93000&tp=99000&lev=5&mode=cross&post=1&reduce=1&trigger=1&risk=2'), 'https://rxn.gg/trade?market=BTC');
});

test('a ticket filled from a link asks before its first order — whatever one-click, the gear and the keys say — and says it was filled from a link', async () => {
  const link = await import('./link.ts');
  const { useForm } = await import('./form-store.ts');
  const { readFileSync } = await import('node:fs');
  const { DICTIONARIES } = await import('../../i18n/messages/index.ts');
  const { LOCALES } = await import('../../i18n/config.ts');
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

  /* The rule: a send skips its review only when the person chose so and no link filled the ticket since its last send. */
  assert.equal(typeof link.sendsAtOnce, 'function');
  assert.equal(link.sendsAtOnce(true, false), true, 'one-click (or no review in the gear), nothing from a link: at once');
  assert.equal(link.sendsAtOnce(true, true), false, 'one-click on, the ticket filled from a link: reviewed first');
  assert.equal(link.sendsAtOnce(false, false), false);
  assert.equal(link.sendsAtOnce(false, true), false);

  /* The ticket's own state: a link's fill marks it, typing keeps the mark, the first send made clears it. */
  const form = useForm.getState();
  assert.equal(form.fromLink, false, 'a ticket typed by hand is not from a link');
  form.fill({ kind: 'limit', price: '95000', amount: '0.01', unit: 'coins', tp: '99000', sl: '93000', tpsl: true });
  assert.equal(useForm.getState().fromLink, true);
  assert.deepEqual([useForm.getState().form.kind, useForm.getState().form.price, useForm.getState().form.sl], ['limit', '95000', '93000']);
  useForm.getState().set({ amount: '0.02' });
  assert.equal(useForm.getState().fromLink, true, 'a field changed by hand: still the link’s order until it is sent');
  useForm.getState().sent();
  assert.equal(useForm.getState().fromLink, false, 'once sent through its review, the next order goes as the person chose');

  /* «Filled from a link» in every language of the terminal, and the words a key or a click says instead of sending. */
  assert.match(DICTIONARIES.en.trade.ticket.fromLink, /^Filled from a link/);
  for (const locale of LOCALES) {
    const ticket = DICTIONARIES[locale]?.trade.ticket;
    assert.ok(ticket?.fromLink && ticket.fromLink !== '', `${locale}: ticket.fromLink`);
    assert.ok(ticket?.fromLinkFirst && ticket.fromLinkFirst !== '', `${locale}: ticket.fromLinkFirst`);
    if (locale !== 'en') assert.notEqual(ticket.fromLink, DICTIONARIES.en.trade.ticket.fromLink, `${locale}: its own words`);
  }

  /* Every way the ticket's order can go asks the same rule: the button, a click on the book, the chart, the keys. */
  const root = read('components/trading/Root.tsx');
  assert.match(root, /useForm\.getState\(\)\.fill\(step\.patch\);\s*showProForLink\(\);/, 'a link fills the ticket through the mark, on the ticket that shows its fields');
  assert.match(read('components/trading/book-pick.ts'), /sendsAtOnce\(trading\.armed, useForm\.getState\(\)\.fromLink\)/, 'a click on the book with one-click on');
  const ticket = read('components/trading/Ticket.tsx');
  assert.match(ticket, /sendsAtOnce\(!settingsNow\(\)\.openConfirm, useForm\.getState\(\)\.fromLink\)/, 'the ticket’s button');
  assert.match(ticket, /useForm\.getState\(\)\.sent\(\)/, 'the first send made clears the mark');
  assert.match(ticket, /t\('ticket\.fromLink'\)/, 'the ticket says it was filled from a link');
  assert.match(ticket, /data-testid="ticket-from-link"/);
  const chart = read('components/trading/TradingChart.tsx');
  assert.match(chart, /sendsAtOnce\(now\.armed, /, 'an order from the chart with one-click on');
  const keys = read('components/trading/Hotkeys.tsx');
  assert.match(keys, /useForm\.getState\(\)\.fromLink/, 'a key that sends the ticket’s amount');
  assert.match(keys, /ticket\.fromLinkFirst/);
});
