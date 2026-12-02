import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { forgetKeptAccount, keepAccount, keepMarkets, KEPT_ACCOUNT_FOR_MS, KEPT_ACCOUNT_KEY, KEPT_MARKETS_FOR_MS, KEPT_MARKETS_KEY, keptAccountOf, keptAccountText, keptMarketsOf, keptMarketsText, readKeptAccount, readKeptMarkets } from './kept-account.ts';

const NOW = 1_800_000_000_000;
const OWNER = '0x2fb0000000000000000000000000000000000081';
const account = { accountValue: 1594.75, withdrawable: 37.59, positions: [{ coin: 'BTC', size: 0.02662, entry: 59956, value: 1594.75, pnl: -1.28, liquidation: 59236.5, margin: 37.59, leverage: { type: 'isolated', value: 40 }, roe: -0.032, fundingPaid: 0.01 }], crossValue: 1.63, crossMaintenance: 0 };
const state = {
  owner: OWNER.toUpperCase().replace('0X', '0x'),
  accountsAt: NOW,
  config: { open: true, builder: '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2', builderState: 'ACTIVE', at: NOW - 4_000 },
  profile: { exists: true, mode: 'standard', agents: [{ name: 'RXN', address: '0xabc', validUntil: NOW + 86_400_000 }], builderApproved: 50, takerRate: 0.00045, makerRate: 0.00015, spotTakerRate: 0.0007, spotMakerRate: 0.0004 },
  accounts: { '': account },
  account,
  spot: { balances: new Map([[0, { token: 0, coin: 'USDC', total: 39.16, hold: 0 }], [197, { token: 197, coin: 'UBTC', total: 0.01, hold: 0, entryNtl: 600 }]]), available: new Map([[0, 39.16]]), outcomes: new Map([['+14730', { coin: '+14730', total: 5, hold: 0 }]]) },
  orders: [{ oid: 7, cloid: null, coin: 'BTC', side: 'sell', type: 'stopMarket', limitPrice: 59000, triggerPrice: 59236.5, triggerCondition: 'Price below 59236.5', size: 0.02662 }],
  twaps: [],
};
const store = (text = null) => {
  const kept = new Map(text === null ? [] : [[KEPT_ACCOUNT_KEY, text]]);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value), removeItem: (key) => void kept.delete(key), kept };
};

test('the account a page read opens the tab’s next page: the same balance, positions, orders and spot, by token', () => {
  const s = store();
  keepAccount(state, s);
  const kept = readKeptAccount(OWNER, NOW + 1_200, s);
  assert.ok(kept, 'kept, and read back a second later');
  assert.equal(kept.owner, OWNER);
  assert.equal(kept.at, NOW, 'the moment the account was read, not the moment the page opened');
  assert.deepEqual(kept.account, account);
  assert.deepEqual(kept.accounts, { '': account });
  assert.deepEqual(kept.orders, state.orders);
  assert.deepEqual(kept.profile, state.profile);
  assert.deepEqual(kept.config, state.config);
  assert.ok(kept.spot.balances instanceof Map && kept.spot.available instanceof Map && kept.spot.outcomes instanceof Map, 'the spot balances are maps again');
  assert.deepEqual([...kept.spot.balances.entries()], [...state.spot.balances.entries()], 'by the token’s number, not its text');
  assert.equal(kept.spot.balances.get(197).total, 0.01);
  assert.deepEqual(readKeptAccount(OWNER.toUpperCase().replace('0X', '0x'), NOW, s)?.at, NOW, 'the wallet’s address in any case');
});

test('only for the wallet it was read for, and only while a page would still show it', () => {
  const text = keptAccountText(state);
  assert.equal(keptAccountOf(text, '0x0000000000000000000000000000000000000001', NOW), null, 'another wallet connected in this tab');
  assert.ok(keptAccountOf(text, OWNER, NOW + KEPT_ACCOUNT_FOR_MS), 'to the last millisecond');
  assert.equal(keptAccountOf(text, OWNER, NOW + KEPT_ACCOUNT_FOR_MS + 1), null, 'left by a page long closed');
  assert.equal(keptAccountOf(text, OWNER, NOW - 60_000), null, 'written by a clock ahead of this one');
  assert.equal(KEPT_ACCOUNT_FOR_MS, 120_000, 'a spent minute and its turn: the page before shows the same account all that while');
  assert.match(KEPT_ACCOUNT_KEY, /^rxn\.ticket\./, 'under a prefix the Cookie Policy names');
});

test('a page that has not read all of the account keeps nothing', () => {
  for (const missing of ['owner', 'accountsAt', 'config', 'profile', 'accounts', 'account', 'orders']) assert.equal(keptAccountText({ ...state, [missing]: null }), null, missing);
  assert.ok(keptAccountText({ ...state, spot: null, twaps: null }), 'a standard account’s spot and the TWAPs may be unread');
  const s = store();
  keepAccount({ ...state, profile: null }, s);
  assert.equal(s.kept.size, 0);
});

test('taken whole or not at all: any part that is not what a page writes refuses it', () => {
  const text = keptAccountText(state);
  const changed = (change) => {
    const kept = JSON.parse(text);
    change(kept);
    return keptAccountOf(JSON.stringify(kept), OWNER, NOW);
  };
  assert.ok(changed(() => {}));
  assert.equal(changed((k) => (k.v = 2)), null, 'another version');
  assert.equal(changed((k) => (k.at = 'now')), null);
  assert.equal(changed((k) => (k.config.open = 'yes')), null);
  assert.equal(changed((k) => delete k.config.at), null);
  assert.equal(changed((k) => (k.profile.agents = null)), null);
  assert.equal(changed((k) => (k.profile.exists = 1)), null);
  assert.equal(changed((k) => (k.account.accountValue = '1594')), null, 'a balance that is not a number');
  assert.equal(changed((k) => (k.account.positions = {})), null);
  assert.equal(changed((k) => (k.accounts.xyz = { accountValue: 1 })), null, 'one dex’s account broken');
  assert.equal(changed((k) => (k.accounts = [])), null);
  assert.equal(changed((k) => (k.spot.balances = {})), null, 'spot balances that are not a map');
  assert.equal(changed((k) => (k.orders = null)), null);
  assert.equal(changed((k) => (k.twaps = 'none')), null);
  for (const raw of [null, undefined, '', 'null', '{', '[]', '42']) assert.equal(keptAccountOf(raw, OWNER, NOW), null, String(raw));
  assert.equal(keptAccountOf(text, '', NOW), null);
});

test('a tab that keeps nothing, or throws, changes nothing; a wallet disconnected leaves nothing behind', () => {
  assert.equal(readKeptAccount(OWNER, NOW, null), null);
  keepAccount(state, null);
  const refusing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('blocked'); } };
  assert.equal(readKeptAccount(OWNER, NOW, refusing), null);
  keepAccount(state, refusing);
  forgetKeptAccount(refusing);
  const s = store();
  keepAccount(state, s);
  forgetKeptAccount(s);
  assert.equal(readKeptAccount(OWNER, NOW, s), null);
});

test('the page goes on from the kept account in the place of the whole first read, and never orders by the kept one', () => {
  const src = readFileSync(new URL('./store.ts', import.meta.url), 'utf8');
  assert.match(src, /const kept = readKeptAccount\(next\);\n\s+void loadKey\(next, at\)\.then\(\(\) => kept && showKept\(next, at, kept\)\);/, 'after the vault’s key: never a moment of «Enable trading»');
  assert.match(src, /if \(!kept\) void start\(next, at\);/, 'the whole account is read only where none was kept: its weight is a third of the minute’s');
  assert.match(src, /const showKept = \(owner: string, at: number, kept: KeptAccount\) => \{\n\s+if \(!mine\(owner, at\) \|\| get\(\)\.config \|\| get\(\)\.profile\) return;/, 'only while this page has read nothing itself');
  assert.match(src, /fillsDue = true;\n\s+fillsDueAt = Date\.now\(\);\n\s+fillsTriedAt = Date\.now\(\);\n\s+set\(\{ accountsAt: kept\.at, config: kept\.config, profile: kept\.profile, /, 'the fills are owed, and asked for by a later tick');
  assert.match(src, /twaps: kept\.twaps as State\['twaps'\] \}\);\n\s+void refresh\('tick'\);/, 'the balance and the orders of this moment at once, at a light read’s weight');
  assert.match(src, /if \(!get\(\)\.config \|\| !get\(\)\.profile\) \{\n\s+await start\(owner, at\);/, 'a kept account that could not be shown: the clock’s first tick reads the whole');
  assert.match(src, /if \(now\.accountsAt !== before\.accountsAt\) keepAccount\(now\);/, 'kept as each read of it lands');
  assert.match(src, /if \(!next\) return forgetKeptAccount\(\);/);
  assert.match(src, /account: async \(dex = ''\) => takeLent\(owner, dex\) \?\? \(await tradeAccount\(owner, dex, made\.engine\)\),/, 'an order is weighed on a read of its own, asked as it is sent');
  const kept = readFileSync(new URL('./kept-account.ts', import.meta.url), 'utf8');
  assert.match(kept, /window\.sessionStorage/, 'for the tab: gone with it');
  assert.doesNotMatch(kept, /localStorage/, 'never kept past the tab');
});

test('the list of markets the ticket draws on is kept beside the account: for the same dexes, as long as a page keeps its own', () => {
  const list = [{ asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, mid: 60000 }, { asset: 110_000, coin: 'xyz:TSLA', szDecimals: 3, maxLeverage: 10, mid: 400, growth: true }];
  const markets = { at: NOW, for: 'xyz', list, collateral: [['', 0], ['xyz', 0]] };
  const kept = new Map();
  const s = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value), removeItem: (key) => void kept.delete(key) };
  keepMarkets(markets, s);
  assert.deepEqual(readKeptMarkets('xyz', NOW + 60_000, s), markets);
  assert.match(KEPT_MARKETS_KEY, /^rxn\.ticket\./, 'under a prefix the Cookie Policy names');
  assert.equal(KEPT_MARKETS_FOR_MS, 5 * 60_000);
  const text = keptMarketsText(markets);
  assert.equal(keptMarketsOf(text, '', NOW), null, 'read for other dexes: a dex joined or left since');
  assert.ok(keptMarketsOf(text, 'xyz', NOW + KEPT_MARKETS_FOR_MS));
  assert.equal(keptMarketsOf(text, 'xyz', NOW + KEPT_MARKETS_FOR_MS + 1), null, 'older than a page keeps its own list');
  const changed = (change) => {
    const k = JSON.parse(text);
    change(k);
    return keptMarketsOf(JSON.stringify(k), 'xyz', NOW);
  };
  assert.equal(changed((k) => (k.list[1].asset = 'TSLA')), null, 'one market that is not one refuses the list');
  assert.equal(changed((k) => (k.list = [])), null);
  assert.equal(changed((k) => (k.collateral = [['xyz']])), null);
  assert.equal(changed((k) => (k.v = 0)), null);
  assert.equal(keptMarketsText({ ...markets, list: [] }), null, 'no list is never kept over a list');
  assert.equal(readKeptMarkets('xyz', NOW, null), null);
  const src = readFileSync(new URL('./store.ts', import.meta.url), 'utf8');
  assert.match(src, /const listedBefore = typeof window === 'undefined' \? null : readKeptMarkets\(dexesNow\.join\(','\)\);\n\s+if \(listedBefore\) takeCollateral\(listedBefore\.collateral\);/, 'the page opens on it, with a wallet or without');
  assert.match(src, /markets: listedBefore \? \(listedBefore\.list as readonly TradeMarket\[\]\) : null,/);
  assert.match(src, /if \(now\.markets !== before\.markets && now\.markets && marketsAt > 0\) keepMarkets\(/, 'only a list this page read itself is kept: one it took over keeps the moment it was read');
  const account = readFileSync(new URL('./account.ts', import.meta.url), 'utf8');
  assert.match(account, /if \(dex !== '' && !collateral\.has\(dex\)\) collateral\.set\(dex, token\);/, 'a kept collateral token stands only until this page reads the dex’s own');
});

test('while the account is read the ticket already stands: one quiet line in the button’s place', () => {
  const perps = readFileSync(new URL('../../components/trading/Trade2Panel.tsx', import.meta.url), 'utf8');
  assert.match(perps, /else if \(access === 'loading'\)\n\s+return \(\n\s+<div className=\{s\.panel\}>\n\s+<Ticket2\n\s+coin=\{coin\}\n\s+send=\{/);
  const spot = readFileSync(new URL('../../components/trading/SpotProLive.tsx', import.meta.url), 'utf8');
  assert.match(spot, /if \(access === 'loading'\) return <LiveForm pair=\{pair\} action=\{<p className=\{p\.quiet\} data-testid="ticket-reading">/);
});
