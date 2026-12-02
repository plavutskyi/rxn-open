// With `RXN_PLAN` and `RXN_SAFETY` on: the safety catch on orders sent from outside the ticket — a pick on the
// book, the chart, a key, a flip (the keeper) — and on the desk's books (`deskSafety`), the modules run for real
// (`tests/page-modules.mjs`), only the trade tools and the venue stood in for. Two quick presses are two trades; a press
// refused is not one; a warning is said as a warning, never as a refusal; the desk's flip asks the same check.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
process.env.NEXT_PUBLIC_RXN_PLAN = 'on';
process.env.NEXT_PUBLIC_RXN_SAFETY = 'on';
process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';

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
const { planKeeper } = await import('../../components/plan/keeper.ts');
const { takePick } = await import('../../components/trading/book-pick.ts');
const { deskSafety, flipRequest } = await import('../../components/plan/safety-desk.ts');
const { planLetsOrder, planSentOrder, usePlanGate } = await import('../../components/trading/ticket/plan-gate.ts');
const { useRules } = await import('../../components/plan/useRules.ts');
const { usePlanTicket } = await import('../../components/plan/usePlanTicket.ts');
const { useTrading } = await import('../trading/store.ts');
const { useMarket } = await import('../market/store.ts');
const { useForm } = await import('../trading/form-store.ts');
const { FORM_DEFAULT } = await import('../trading/form.ts');
const { OWN_RULES_DEFAULT } = await import('./rules-kept.ts');
const { AGENT_NAME } = await import('../trading/key.ts');
const { forgetSent, warmSafetyBook } = await import('./safety-read.ts');
const { SAFETY } = await import('../network.ts');
const { translator } = await import('../../i18n/t.ts');
const { formatOf } = await import('../../i18n/format.ts');
const plan = (await import('../../i18n/messages/en/plan.ts')).default;
const safety = (await import('../../i18n/messages/en/safety.ts')).default;

const OWNER = '0x6666666666666666666666666666666666666666';
const KEY = '0x7777777777777777777777777777777777777777';
const MID = 100_000;
const MARKET = { asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: MID, mid: MID, oracle: MID, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125 };
const t = translator('en', { plan }, 'plan');
const ts = translator('en', { safety }, 'safety');
const f = formatOf('en');

const account = (positions = []) => ({ accountValue: 1_000, withdrawable: 1_000, positions, crossValue: 1_000, crossMaintenance: 0 });
const position = (size, pnl = 0) => ({ coin: 'BTC', size, entry: MID, value: Math.abs(size) * MID, pnl, liquidation: null, margin: (Math.abs(size) * MID) / 2, leverage: { type: 'isolated', value: 2 }, roe: 0, fundingPaid: 0 });
/** A trade today: a long opened and closed `hoursAgo` hours back (an hour before now at most, so it is today's). */
const fill = (time, side, size, startPosition, closedPnl) => ({ coin: 'BTC', time, price: MID, size, side, direction: '', fee: 0.05, builderFee: 0.02, closedPnl, startPosition, hash: '0x0', orderId: time, tradeId: time, liquidated: false, guard: false });
const dayTrade = (minutesAgo, pnl = 1) => {
  const at = Date.now() - minutesAgo * 60_000;
  return [fill(at, 'buy', 0.001, 0, 0), fill(at + 1_000, 'sell', 0.001, 0.001, pnl)];
};
const buy = (size = 0.001) => ({ coin: 'BTC', side: 'long', type: 'market', size: { coins: size }, leverage: 2, margin: 'isolated', reduceOnly: false });

function stand({ safetyRules = {}, positions = [], fills = [] } = {}) {
  forgetSent();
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
    fills,
    guards: { BTC: false },
    note: null,
  });
  /* The trades as the idle count would have them: counted before any press. */
  warmSafetyBook(fills, OWNER);
  useRules.setState({ owner: OWNER, kept: { version: 1, rules: { ...OWN_RULES_DEFAULT, safety: { ...OWN_RULES_DEFAULT.safety, ...safetyRules } }, next: null, from: null }, day: null });
  usePlanTicket.setState({ drafts: {}, rows: null, applied: null, trend: {} });
  useForm.getState().set({ ...FORM_DEFAULT, unit: 'coins', amount: '0.001', leverage: 2, margin: 'isolated' });
  usePlanGate.setState({ gate: null, keeper: planKeeper(() => ({ t, ts, f })), exits: null });
}

test('the flag is on in this test', () => {
  assert.equal(SAFETY, true);
});

test('two quick presses from the book are two trades: strict holds the second at three of three, before any fill is read', () => {
  stand({ safetyRules: { tradesPerDay: 3, strict: true }, fills: [...dayTrade(30), ...dayTrade(20)] });
  const first = buy();
  assert.equal(planLetsOrder(first), true, 'two of three: the first goes');
  const second = buy();
  assert.equal(planLetsOrder(second), false, 'the first is the third trade, its fills not read yet');
  assert.match(useTrading.getState().note?.text ?? '', /Strict: Trades today: 3 of 3/);
});

test('a press refused is not a trade: the next goes', () => {
  stand({ safetyRules: { tradesPerDay: 3, strict: true }, fills: [...dayTrade(30), ...dayTrade(20)] });
  const first = buy();
  assert.equal(planLetsOrder(first), true);
  planSentOrder(first, false);
  assert.equal(planLetsOrder(buy()), true, 'the refused one opened nothing');
});

test('off strict, a warning is said after the trade as a warning: the trade’s line is neither red nor wiped as a refusal', () => {
  stand({ positions: [position(0.01, -5)] });
  const add = buy();
  assert.equal(planLetsOrder(add), true, 'off strict: it goes');
  useTrading.setState({ note: { text: 'Bought 0.001 BTC', ok: true, coin: 'BTC' } });
  planSentOrder(add, true);
  const note = useTrading.getState().note;
  assert.equal(note.ok, true, 'the trade went');
  assert.equal(note.warn, true, 'said as a warning');
  assert.match(note.text, /^Bought 0\.001 BTC · Adding to a losing long/);
});

test('the spread of a position just entered is not a loss: strict lets the add go', () => {
  stand({ safetyRules: { strict: true }, positions: [position(0.01, -0.01)] });
  assert.equal(planLetsOrder(buy()), true);
});

test('the desk’s flip asks the same check as the order it is: twice the position, the other way, at the market', () => {
  stand({ safetyRules: { tradesPerDay: 2, strict: true }, positions: [position(0.002, 1)], fills: [...dayTrade(30), ...dayTrade(20)] });
  const request = flipRequest('BTC');
  assert.deepEqual(request, { coin: 'BTC', side: 'short', type: 'market', size: { coins: 0.004 }, leverage: 2, margin: 'isolated', reduceOnly: false });
  const held = deskSafety(request, null, { ts, f });
  assert.equal(held.ok, false, 'two of two today: the flip opens a third');
  assert.match(held.why ?? '', /Trades today: 2 of 2/);
  const close = { ...request, size: { coins: 0.002 } };
  assert.equal(deskSafety(close, null, { ts, f }).ok, true, 'a close of the same position goes');
  assert.equal(flipRequest('ETH'), null, 'nothing held: no flip');
});

test('the desk’s book: an order let go is counted at once; a warning comes back beside the order, not as the store’s red line', () => {
  stand({ safetyRules: { tradesPerDay: 3, strict: true }, fills: [...dayTrade(30), ...dayTrade(20)] });
  const first = deskSafety(buy(), null, { ts, f });
  assert.equal(first.ok, true);
  assert.ok(first.sent !== null, 'counted among the orders sent');
  assert.equal(deskSafety(buy(), null, { ts, f }).ok, false, 'the second quick press waits');
  const post = deskSafety({ ...buy(), type: 'limit', tif: 'Alo', price: MID - 100 }, null, { ts, f });
  assert.equal(post.ok, false, 'still three of three');
  const hand = readFileSync(new URL('../../components/trading/ProDomHand.tsx', import.meta.url), 'utf8');
  assert.match(hand, /return answer\?\.ok && safe\.note \? \{ \.\.\.answer, warn: safe\.note \} : answer;/, 'the warning rides on the answer');
  assert.doesNotMatch(hand, /tell\(safe\.note/, 'never the store’s refusal line');
  assert.match(hand, /reverse: \(target\) => \(target\.kind === 'perp' \? reverseLive\(target\.coin, safetyWords\.current\)/, 'Reverse goes through the check');
  assert.match(hand, /function reverseLive\([\s\S]*const request = flipRequest\(coin\);\n\s+const safe = request \? deskSafety\(request, bookOf\(coin\), words\) : null;/, 'asked first, as the order it is');
});

test('a price picked on the book rests: it takes no place among the day’s trades, and its cancel leaves nothing behind', async () => {
  stand({ safetyRules: { tradesPerDay: 3, strict: true }, fills: [...dayTrade(30), ...dayTrade(20)] });
  const placed = [];
  const place = useTrading.getState().place;
  useTrading.setState({ place: async (request) => (placed.push(request), { ok: true, state: 'confirmed', id: null, problems: [], legs: [{ kind: 'resting', oid: 1 }], detail: null }) });
  try {
    /* One click on the bid with one-click on: a buy limit there, as the ticket's time in force — it rests where it was picked. */
    takePick(MID - 50, 'bid');
    await new Promise((done) => setImmediate(done));
    assert.equal(placed.length, 1, 'the pick went');
    assert.equal(placed[0].type, 'limit');
    assert.equal(placed[0].price, MID - 50);
    /* Cancelled: nothing of it filled, the fills are as they were. */
    assert.equal(planLetsOrder(buy()), true, 'the pick took no place: a buy at the market is the third trade and goes');
    assert.equal(planLetsOrder(buy()), false, 'and the fourth waits');
  } finally {
    useTrading.setState({ place });
  }
});

test('the desk’s book: a buy picked at the bid rests — no place among the day’s trades, its cancel leaves nothing; a limit through the asks takes', () => {
  stand({ safetyRules: { tradesPerDay: 3, strict: true }, fills: [...dayTrade(30), ...dayTrade(20)] });
  const book = { bids: [{ price: MID - 5, size: 1 }], asks: [{ price: MID + 5, size: 1 }] };
  /* A click on the bid level: a buy limit there, good till cancelled — it rests where it was clicked. */
  const rests = deskSafety({ ...buy(), type: 'limit', tif: 'Gtc', price: MID - 5 }, book, { ts, f });
  assert.equal(rests.ok, true);
  assert.equal(rests.sent, null, 'resting: not counted at its press');
  /* Cancelled, nothing of it filled: the next buy at the market is the third trade. */
  const third = deskSafety(buy(), book, { ts, f });
  assert.equal(third.ok, true, 'two of three: the market buy goes');
  assert.equal(deskSafety(buy(), book, { ts, f }).ok, false, 'three of three: the fourth waits');
  stand({ safetyRules: { tradesPerDay: 3, strict: true }, fills: [...dayTrade(30), ...dayTrade(20)] });
  const takes = deskSafety({ ...buy(), type: 'limit', tif: 'Gtc', price: MID + 5 }, book, { ts, f });
  assert.equal(takes.ok, true);
  assert.ok(takes.sent !== null, 'a buy at the ask takes at once: counted');
  assert.equal(deskSafety(buy(), book, { ts, f }).ok, false, 'three of three: the next waits');
});

test('a way out always goes at once: every limit broken, «Strict» on, the trades and the market list not read — a close, a reduce, a stop never wait', () => {
  /* Two trades today, both lost; a long held at a loss: one trade a day, a pause after two losses, strict. */
  stand({ safetyRules: { tradesPerDay: 1, lossStreak: 2, streakPauseHours: 24, strict: true }, positions: [position(0.002, -5)], fills: [...dayTrade(30, -3), ...dayTrade(20, -3)] });
  const opens = buy();
  assert.equal(planLetsOrder(opens), false, 'an order that adds: held');
  /* Nothing the check needs is read: no fills, no list of markets — a way out is told from the position and the order alone. */
  useTrading.setState({ fills: null, markets: null });
  const sell = (o) => ({ coin: 'BTC', side: 'short', type: 'market', size: { coins: 0.001 }, leverage: 2, margin: 'isolated', reduceOnly: false, ...o });
  const ways = {
    'a close, reduce-only': sell({ size: { coins: 0.002 }, reduceOnly: true }),
    'a reduce within the long': sell(),
    'the whole long sold': sell({ size: { coins: 0.002 } }),
    'a limit sale within the long, picked on the book': sell({ type: 'limit', tif: 'Gtc', price: MID + 50 }),
    'a stop within the long': sell({ type: 'stop', trigger: MID - 500, stopMarket: true }),
    'a stop, reduce-only': sell({ type: 'stop', trigger: MID - 500, stopMarket: true, reduceOnly: true, size: { coins: 0.01 } }),
    'a trailing stop': sell({ type: 'trailing', size: { coins: 0.01 } }),
  };
  for (const [name, request] of Object.entries(ways)) {
    assert.equal(planLetsOrder(request), true, `${name}: goes from the book, the chart, a key`);
    assert.deepEqual(deskSafety(request, null, { ts, f }), { ok: true, why: null, note: null, sent: null }, `${name}: goes from the desk, asked nothing, counted nowhere`);
  }
  /* The position's own Close, its TP/SL, the Guard and «Panic» never pass the rules at all: the store sends them as they are. */
  const store = readFileSync(new URL('../trading/store.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(store, /plan-gate|safety-read|planLets|deskSafety/, 'the store asks no rule of any order');
  for (const file of ['../../components/trading/close-flow.ts', '../../components/trading/Positions.tsx']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /deskSafety|safetyNow|planLetsOrder\(/, `${file}: a close asks no rule`);
  }
});
