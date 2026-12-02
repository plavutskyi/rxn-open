// The live grid's stop, on its store as the page runs it (`grid-store.ts`) — every way a grid ends comes to
// «stopped», with nothing of it left resting on Hyperliquid.
//
// A stop the grid's own step comes to (the price past an end of the range, the loss set, the margin floor, an order
// taken off or the position changed outside it, the request budget, a refusal) once waited for that same step and never
// finished: the grid said «stopping» for as long as the page stayed open, its orders rested, «Stop grid» never came
// back and the market took no new grid. A stop from outside the step — the hand, «Panic», another tab — still waits
// for the step in flight, so the orders that step was sending are known before any is taken off.
//
// The store's world is stood in for: a window with this browser's storage and the tabs' channel, the trading store's
// key, account, open orders and tools (a made-up Hyperliquid: orders rest, fill, cancel, answer by their id), the
// market's mark, the page's one socket giving the book's top — and the clock, which the test moves.
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: Date.UTC(2026, 10, 9, 12) });

/* The page: a window, its storage, the channel its tabs speak on. Nothing here reaches a network. */
const storage = new Map();
const localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) };
const win = { name: '', localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: 'https://localhost/trade' } };
win.top = win;
win.self = win;
globalThis.window = win;
const channels = [];
globalThis.BroadcastChannel = class {
  constructor(name) {
    this.name = name;
    this.onmessage = null;
    channels.push(this);
  }
  postMessage() {}
  close() {}
};
const reached = [];
globalThis.fetch = async (input) => {
  reached.push(String(input?.url ?? input));
  throw new TypeError('no network in this test');
};
globalThis.WebSocket = class {
  constructor(url) {
    reached.push(String(url));
    this.readyState = 3;
  }
  send() {}
  close() {}
};

const { legCloid } = await import('../../../engine/intent.ts');
const { chartFeed } = await import('../../chart/feed.ts');
const { useMarket } = await import('../../market/store.ts');
const { useTrading } = await import('../store.ts');
const { say } = await import('../words.ts');
const { GRID_TAG, gridInventory, gridPlan } = await import('./grid.ts');
const { RESERVE } = await import('./budget.ts');
const { useGrids, cancelsHeldForTests, opensForTests } = await import('./grid-store.ts');
const { createDay, DAY_MOVED_MS } = await import('../tools/day.ts');
const { problemWords } = await import('../words.ts');

const OWNER = '0x3333333333333333333333333333333333333333';
const TICK_MS = 2_000;

/* The page's one socket: up, and every market's book at 1 999.9 / 2 000.1 — the lines up to 2 000 rest as buys. */
const feed = chartFeed();
const books = new Map();
feed.holdBook = (coin, _grouping, listen) => {
  books.set(coin, listen);
  listen({ top: { bid: { price: 1_999.9 }, ask: { price: 2_000.1 } }, book: { bids: [], asks: [] } });
  return () => {};
};
feed.socketUp = () => true;
/** A market's book moved: its best bid and ask as the socket would bring them. */
const topOf = (coin, bid, ask) => books.get(coin)({ top: { bid: { price: bid }, ask: { price: ask } }, book: { bids: [], asks: [] } });

/* ------------------------------------------------------------------------------------------------ the clock */

/** What the page's promises settle on between two moments of the clock. */
const settle = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve));
};
const advance = async (ms) => {
  for (let at = 0; at < ms; at += 100) {
    mock.timers.tick(100);
    await settle();
  }
};
/** The clock moved until `seen` holds, for `ms` at most; whether it held. */
const until = async (seen, ms) => {
  await settle();
  for (let at = 0; at < ms && !seen(); at += 100) await advance(100);
  return seen();
};
/** A promise the test may look at without waiting on it: a stop that never comes back must fail, not hang. */
const watched = (promise) => {
  const seen = { done: false, value: undefined };
  void promise.then(
    (value) => Object.assign(seen, { done: true, value }),
    (error) => Object.assign(seen, { done: true, value: error }),
  );
  return seen;
};

/* ------------------------------------------------------------------------------------- a made-up Hyperliquid */

const confirmed = { ok: true, state: 'confirmed', id: null, problems: [], legs: [{ kind: 'success' }], detail: null };
let venue;

/** The page's read of the account's open orders and of the account, as its clock would bring them. */
function show(fresh = false) {
  /* A hidden tab: the page's clock reads nothing; only a read asked for (`reread`) brings what Hyperliquid holds. */
  if (venue.hidden && !fresh) return;
  const open = [...venue.orders.values()].filter((o) => o.status === 'open');
  useTrading.setState({
    orders: open.map((o) => ({ oid: o.oid, cloid: o.cloid, coin: o.coin, side: o.side, type: 'limit', limitPrice: o.limitPrice, triggerPrice: null, triggerCondition: null, size: o.size, originalSize: o.originalSize, reduceOnly: o.reduceOnly, tif: 'Alo', positionTpsl: false, time: o.statusAt })),
    accounts: venue.unread ? null : { '': { accountValue: 1_000, withdrawable: venue.free, positions: [...venue.positions].filter(([, size]) => size !== 0).map(([coin, size]) => ({ coin, size })), crossValue: null, crossMaintenance: null } },
  });
}

const tools = {
  rateLimit: async () => venue.limit,
  setLeverage: async () => confirmed,
  /* The account's day limit: none, but in the scenes that give the venue a day of its own (`dayOf`). */
  dayCheck: async (action, dex, paced) => (venue.day ? venue.day.check(action, dex, paced) : { ok: true }),
  dayFilled: (dexes) => void venue.day?.filled(dexes),
  fillsSince: async () => {
    venue.fillReads = (venue.fillReads ?? 0) + 1;
    if (venue.fillsFail) throw new Error('the fills read failed');
    /* Fills Hyperliquid has not shown yet: a fill a read does not see for a while. */
    return venue.fills.filter((f) => !f.unseen);
  },
  fundingSince: async () => [],
  /* `statusFails`: Hyperliquid's word on an order does not come back (not read). `slowStatus`: each word takes a moment —
     words asked side by side are seen so (`askedMost`). */
  orderByCloid: async (cloid) => {
    venue.asking = (venue.asking ?? 0) + 1;
    venue.askedMost = Math.max(venue.askedMost ?? 0, venue.asking);
    if (venue.slowStatus) await new Promise((resolve) => setImmediate(resolve));
    venue.asking -= 1;
    if (venue.statusFails) return undefined;
    const o = venue.orders.get(cloid);
    return o ? { ...o } : null;
  },
  cancelByCloid: async ({ cloid }) => {
    venue.cancels.push(cloid);
    venue.log.push('cancel');
    if (venue.cancelGate) await venue.cancelGate;
    const o = venue.orders.get(cloid);
    if (!o || o.status !== 'open') return { ok: false, state: 'rejected', id: null, problems: [], legs: [{ kind: 'error', message: 'Order was never placed, already canceled, or filled.' }], detail: null };
    o.status = 'canceled';
    if (!venue.quiet) show();
    return confirmed;
  },
  /* Orders by their ids in one action, as the tools' own `cancelByCloids`: each answered in its leg. */
  cancelByCloids: async ({ cloids }) => {
    venue.batchCancels.push([...cloids]);
    venue.log.push('cancels');
    if (venue.cancelGate) await venue.cancelGate;
    const legs = cloids.map((cloid) => {
      venue.cancels.push(cloid);
      const o = venue.orders.get(cloid);
      if (!o || o.status !== 'open') return { kind: 'error', detail: 'Order was never placed, already canceled, or filled.' };
      o.status = 'canceled';
      return { kind: 'success' };
    });
    if (!venue.quiet) show();
    return { ok: legs.every((l) => l.kind === 'success'), state: 'confirmed', id: null, problems: [], legs, detail: null };
  },
  /*
   * The position closed at the market, reduce-only, as the tools' own `closePosition`: a fill of an order that is not one
   * of the grid's resting ones. `coins` — at most so many, on the lot; `side` — a position the other way is refused before
   * anything is signed (SIDE); `id` names it before it goes. Answered as Hyperliquid answers an order that fills at once:
   * its id, the coins and the average price.
   */
  closePosition: async ({ coin, coins, side }, id) => {
    venue.closes.push(coin);
    venue.log.push('close');
    const size = venue.positions.get(coin) ?? 0;
    if (!size) return { ok: false, state: 'refused', id: null, problems: ['NO_POSITION'], legs: [], detail: null };
    if (side !== undefined && (size > 0 ? 'long' : 'short') !== side) return { ok: false, state: 'refused', id: null, problems: ['SIDE'], legs: [], detail: null };
    const op = id ? id() : null;
    const cloid = op ? legCloid(op, 0) : null;
    const take = coins === undefined ? Math.abs(size) : Math.min(Math.abs(size), Math.floor(coins * 1e4 + 1e-9) / 1e4);
    venue.closed.push(take);
    venue.positions.set(coin, Number((size - Math.sign(size) * take).toFixed(8)));
    const price = useMarket.getState().mids[coin];
    const oid = 99_000_000 + (venue.tid += 1);
    /* `closeUnseen`: Hyperliquid's fills do not show this close yet. */
    venue.fills.push({ coin, time: Date.now(), price, size: take, side: size > 0 ? 'sell' : 'buy', direction: size > 0 ? 'Close Long' : 'Close Short', fee: 0.02, builderFee: 0.004, closedPnl: 0, startPosition: size, hash: '0x0', orderId: oid, tradeId: venue.tid, unseen: venue.closeUnseen === true });
    if (cloid) venue.orders.set(cloid, { oid, cloid, coin, side: size > 0 ? 'sell' : 'buy', limitPrice: price, size: 0, originalSize: take, reduceOnly: true, status: 'filled', statusAt: Date.now() });
    if (!venue.quiet) show();
    return { ok: true, state: 'confirmed', id: op, problems: [], legs: [{ kind: 'filled', oid, cloid, size: take, averagePrice: price }], detail: null };
  },
  placeGridOrders: async (request, operation, signing) => {
    venue.asked += 1;
    venue.batches.push({ first: request.first === true, opening: request.orders.filter((o) => !o.reduceOnly).length });
    /* The day asked as the tools' own `placeGridOrders` asks it (`tools.ts`): an algorithm's step, but a first batch. */
    const opening = request.orders.filter((o) => !o.reduceOnly);
    const limited = venue.day ? await venue.day.problems({ opens: opening.length > 0, valueUsd: opening.reduce((sum, o) => sum + o.price * o.size, 0) }, '', request.first !== true) : [];
    if (limited.length > 0) return { ok: false, state: 'refused', id: null, problems: limited, legs: [], detail: null };
    /* The next batch's answer in the test's hands: held back, refused, or Hyperliquid's own «too many requests». */
    const answer = venue.answer ? await venue.answer(request, operation, signing) : null;
    if (answer === 'throw') throw new Error('the request never came back');
    if (answer) return answer;
    /* Signed as asked: the tools say it before the action goes (`signing`), with nothing the rules changed. */
    signing?.([]);
    const legs = request.orders.map((o, leg) => {
      const cloid = legCloid(operation, leg);
      const oid = (venue.oid += 1);
      venue.orders.set(cloid, { oid, cloid, coin: request.coin, side: o.side, limitPrice: o.price, size: o.size, originalSize: o.size, reduceOnly: o.reduceOnly, status: 'open', statusAt: Date.now() });
      return { kind: 'resting', oid };
    });
    show();
    return { ok: true, state: 'confirmed', id: legCloid(operation, 0), problems: [], legs, detail: null };
  },
};

const openOf = (coin) => [...venue.orders.values()].filter((o) => o.coin === coin && o.status === 'open');
const gridOf = (coin) => useGrids.getState().grids.find((g) => g.coin === coin) ?? null;
/** What the page said of a grid's end: every line of it but «its orders are going». */
const stoppedSaid = () => venue.said.filter((s) => s.text !== say('gridSaid.started', { coin: s.coin }));

/**
 * One of the grid's resting orders fills whole, as a maker: the position is the account's, the fill is in its fills.
 * `quiet` — the page's read of open orders is not brought with it: it still shows the order resting.
 */
function fill(coin, pick, quiet = false) {
  const o = openOf(coin).find(pick);
  assert.ok(o, 'the order to fill rests');
  o.status = 'filled';
  o.size = 0;
  venue.positions.set(coin, Number(((venue.positions.get(coin) ?? 0) + (o.side === 'buy' ? o.originalSize : -o.originalSize)).toFixed(8)));
  venue.fills.push({ coin, time: Date.now(), price: o.limitPrice, size: o.originalSize, side: o.side, direction: 'Open Long', fee: 0.003, builderFee: 0.002, closedPnl: 0, startPosition: 0, hash: '0x0', orderId: o.oid, tradeId: (venue.tid += 1) });
  if (!quiet) show();
  return o;
}

/** A long grid of five lines, 1 900 … 2 100, on a market at 2 000: three buys rest at once, the fourth waits past the price. */
const PLAN = gridPlan({ side: 'long', lower: 1_900, upper: 2_100, lines: 5, spacing: 'arithmetic', perOrderUsd: 20, cap: null, szDecimals: 4 }, 2_000).plan;

let markets = 0;
/**
 * A market of its own for every scene, a minute after the one before: what one leaves behind never stands in another's
 * way — a grid of it, nor the orders it opened in the last minute (the store sends fifteen that open in a minute at most).
 */
async function scene() {
  await advance(61_000);
  const coin = `GRID${(markets += 1)}`;
  venue = { orders: new Map(), positions: new Map(), fills: [], cancels: [], batchCancels: [], closes: [], closed: [], log: [], said: [], asked: 0, batches: [], day: null, dayFills: [], dayReads: 0, oid: 64_000_000, tid: 0, free: 1_000, limit: { cap: 100_000, used: 0, surplus: 0, volume: 0 }, answer: null, cancelGate: null };
  useGrids.setState({ grids: [] });
  useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: 2_000 } });
  useTrading.setState({ owner: OWNER, busy: null, guards: { [coin]: true }, tools: () => tools, isOpen: async () => true, marginSure: async () => true, tell: (text, ok = false) => void venue.said.push({ coin, text, ok }), reread: async () => (venue.rereadFails ? false : (show(true), true)) });
  show();
  return coin;
}

/** «Start grid» pressed and answered: null — it began; else why not. */
async function begin(coin, also = {}) {
  const pressed = watched(useGrids.getState().start({ coin, plan: PLAN, leverage: 2, maxLoss: 50, floor: 10, ...also }));
  assert.ok(await until(() => pressed.done, 3_000), '«Start grid» is answered');
  return pressed.value;
}

/** A grid begun and standing: its three buys rest, each written down with Hyperliquid's id. */
async function standing(also = {}) {
  const coin = await scene();
  assert.equal(await begin(coin, also), null, 'the grid begins');
  assert.ok(await until(() => openOf(coin).length === 3 && Object.values(gridOf(coin).orders).every((r) => r.oid !== null), 1_000), 'its three buys rest');
  return coin;
}

/** The grid over and nothing of it left: «stopped», the reason kept, every order that rested taken off by its id, said once. */
function assertOver(coin, end, rested) {
  const g = gridOf(coin);
  assert.equal(g.state, 'stopped', `${end}: the grid is over, not left «stopping»`);
  assert.equal(g.end, end);
  assert.deepEqual(g.orders, {}, 'no order of it written down as resting');
  assert.equal(openOf(coin).length, 0, 'none of its orders rests on Hyperliquid');
  for (const o of rested) assert.ok(venue.cancels.includes(o.cloid), `the order at ${o.limitPrice} was cancelled by its id`);
  assert.deepEqual(stoppedSaid().map((s) => s.text), [say('gridSaid.stopped', { coin, why: end })], 'said once, with its reason');
}

/**
 * After a stop the page is the person's again: «Stop grid» comes back, and the market takes a new grid — or refuses it for
 * what `refusal` names, never for a grid that did not end.
 */
async function assertFree(coin, refusal = null) {
  const stop = watched(useGrids.getState().stop(coin));
  assert.ok(await until(() => stop.done, 3_000), '«Stop grid» comes back');
  const again = await begin(coin);
  assert.notEqual(again, 'RUNNING', 'the market is not held by a grid that never ended');
  /* A market the grid left a position on is not flat — the person's to close; a flat one takes the new grid at once. */
  assert.equal(again, (venue.positions.get(coin) ?? 0) !== 0 ? 'NOT_FLAT' : refusal);
  if (again !== null) return;
  const stopAgain = watched(useGrids.getState().stop(coin));
  assert.ok(await until(() => stopAgain.done && gridOf(coin).state === 'stopped', 5_000), 'and stops by hand');
  assert.equal(openOf(coin).length, 0);
}

/* ------------------------------------------------------------------------------- the step's own stops, each */

/** What makes the grid's own step stop it, and the reason it must end with. `STEP_MS` — within how long of the page's clock. */
const STEP_MS = 60_000;
const OWN_STOPS = [
  { end: 'BELOW', why: 'the price a step under its range', make: (coin) => useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: PLAN.stopBelow - 1 } }) },
  { end: 'ABOVE', why: 'the price a step over its range', make: (coin) => useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: PLAN.stopAbove + 1 } }) },
  {
    end: 'LOSS',
    why: 'its result down to the loss set',
    also: { maxLoss: 0.5 },
    /* The buy at 2 000 fills; the price falls to 1 900 — inside the range, the open position about a dollar down. */
    make: async (coin) => {
      fill(coin, (o) => o.limitPrice === 2_000);
      assert.ok(await until(() => gridOf(coin).fills === 1, 12_000), 'the fill is counted');
      useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: 1_900 } });
    },
  },
  {
    end: 'MARGIN',
    why: 'free margin under its floor',
    /* A new grid there is refused for the margin its orders would need, still not free. */
    again: 'MARGIN',
    make: () => {
      venue.free = 5;
      show();
    },
  },
  {
    end: 'MARGIN',
    why: 'an order of it cancelled by Hyperliquid for margin',
    make: (coin) => {
      openOf(coin)[0].status = 'marginCanceled';
      show();
    },
  },
  {
    end: 'ELSEWHERE',
    why: 'an order of it cancelled outside it',
    make: (coin) => {
      openOf(coin)[0].status = 'canceled';
      show();
    },
  },
  { end: 'OUTSIDE', why: 'a fill on its market that is not its own', make: (coin) => venue.fills.push(foreign(coin, 'Open Long')) },
  { end: 'CLOSED', why: 'a close on its market that is not its own', make: (coin) => venue.fills.push(foreign(coin, 'Close Long')) },
  { end: 'GUARD', why: "the Guard's stop on its market, by the Guard's id", make: (coin) => venue.fills.push({ ...foreign(coin, 'Close Long'), cloid: '0x72786e6775617264aabbccddeeff0000' }) },
  { end: 'LIQUIDATED', why: 'a liquidation on its market', make: (coin) => venue.fills.push(foreign(coin, 'Liquidated Isolated Long')) },
  { end: 'LIQUIDATED', why: 'a liquidation as Hyperliquid writes it: a close with the account as `liquidatedUser`', make: (coin) => venue.fills.push({ ...foreign(coin, 'Close Long'), liquidatedUser: OWNER.toLowerCase() }) },
  {
    end: 'BUDGET',
    why: 'the request budget at the reserve kept for the Guard and Panic',
    /* The budget read again at the reserve; then a buy fills, and the order that closes it has no request to go with. */
    make: async (coin) => {
      venue.limit = { cap: 100_000, used: 100_000 - RESERVE, surplus: 0, volume: 0 };
      await advance(32_000);
      assert.equal(gridOf(coin).state, 'running', 'with nothing to send it stands');
      fill(coin, (o) => o.limitPrice === 2_000);
    },
  },
  {
    end: 'BUDGET',
    why: "Hyperliquid's own «too many requests» on a batch",
    make: (coin) => {
      venue.answer = async () => ({ ok: false, state: 'rejected', id: null, problems: [], legs: [], detail: 'Too many cumulative requests sent (10001 > 10000) for cumulative volume traded $0.00.' });
      fill(coin, (o) => o.limitPrice === 2_000);
    },
  },
  {
    end: 'REFUSED',
    why: 'a batch refused before it was signed',
    words: true,
    make: (coin) => {
      venue.answer = async () => ({ ok: false, state: 'refused', id: null, problems: ['NO_MARKET'], legs: [], detail: null });
      fill(coin, (o) => o.limitPrice === 2_000);
    },
  },
  {
    end: 'REFUSED',
    why: 'a batch that never came back',
    make: (coin) => {
      venue.answer = async () => 'throw';
      fill(coin, (o) => o.limitPrice === 2_000);
    },
  },
  { end: 'GUARD_OFF', why: 'the Guard turned off on its market', make: (coin) => useTrading.setState({ guards: { ...useTrading.getState().guards, [coin]: false } }) },
];

function foreign(coin, direction) {
  return { coin, time: Date.now(), price: 1_990, size: 0.001, side: 'sell', direction, fee: 0.001, builderFee: 0, closedPnl: 0, startPosition: 0, hash: '0x0', orderId: 7, tradeId: (venue.tid += 1) };
}

for (const stop of OWN_STOPS) {
  test(`the grid's own step stops it — ${stop.why} (${stop.end}): it ends, its orders are cancelled, «Stop grid» comes back, the market takes a new grid`, async () => {
    const coin = await standing(stop.also);
    await stop.make(coin);
    /* What rests when the stop comes: the grid's buys, and the order closing a buy that filled, if it went. */
    let rested = openOf(coin);
    const over = await until(() => {
      const g = gridOf(coin);
      if (g.state === 'running') rested = openOf(coin);
      return g.state === 'stopped';
    }, STEP_MS);
    assert.ok(over || gridOf(coin).state === 'stopping', `the step stops the grid: ${gridOf(coin).state}`);
    assertOver(coin, stop.end, rested);
    if (stop.words) assert.ok(gridOf(coin).words, 'and says why it was refused');
    await assertFree(coin, stop.again ?? null);
  });
}

/*
 * A liquidation takes the position, and Hyperliquid takes off the grid's order that closed it (reduce-only, left
 * with nothing to reduce) before the page reads the fills that say why. The grid says the liquidation — not «cancelled
 * outside the grid» — and, before it is over, makes its market's Guard true from a fresh read: nothing held, no Guard left.
 */
for (const how of [
  { name: 'its closing order taken off as reduce-only', status: 'reduceOnlyCanceled', fill: (coin) => ({ direction: 'Close Long', liquidatedUser: OWNER.toLowerCase(), coin }) },
  { name: 'its orders taken off as liquidated', status: 'liquidatedCanceled', fill: null },
]) {
  test(`after a liquidation — ${how.name} — the grid ends LIQUIDATED, every order of it off, and the Guard made true before it is over`, async () => {
    const coin = await standing();
    const asked = [];
    tools.keepGuards = async (request) => {
      asked.push({ ...request, state: gridOf(coin).state });
      return { views: [], steps: [{ step: { kind: 'cancel', coin, oids: [1] }, outcome: confirmed }], unanswered: [] };
    };
    try {
      /* The top buy fills; its closing sell rests; then the position is liquidated. */
      const bought = fill(coin, (o) => o.limitPrice === 2_000);
      assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), STEP_MS), 'the closing sell rests');
      venue.positions.set(coin, 0);
      for (const o of openOf(coin)) if (o.side === 'sell' || how.status === 'liquidatedCanceled') o.status = how.status;
      if (how.fill) venue.fills.push({ ...foreign(coin, 'Close Long'), price: 1_950, size: bought.originalSize, ...how.fill(coin) });
      show();
      assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), `over: ${gridOf(coin).state}`);
      assert.equal(gridOf(coin).end, 'LIQUIDATED');
      assert.equal(openOf(coin).length, 0, 'no order of it rests');
      assert.deepEqual(asked.map((a) => [a.coins, a.only, a.state]), [[[coin], [coin], 'stopping']], "the market's Guard made true once, before the grid is over");
    } finally {
      delete tools.keepGuards;
    }
  });
}

test("free margin under the grid's floor is refused at the start (FLOOR) — not a start and a stop at once; nothing is sent", async () => {
  const coin = await scene();
  /* Enough for the margin of its largest position, but under the floor it would stop at. */
  venue.free = 50;
  show();
  assert.equal(await begin(coin, { floor: 60 }), 'FLOOR');
  assert.equal(venue.asked, 0);
  assert.equal(gridOf(coin), null);
});

test("the person's own day limit holding a lower leverage is theirs (DAY_LEVERAGE), not «Hyperliquid refused»", async () => {
  const coin = await scene();
  const before = tools.setLeverage;
  tools.setLeverage = async () => ({ ok: false, state: 'refused', id: null, problems: ['DAY_LEVERAGE'], legs: [], detail: null });
  try {
    assert.equal(await begin(coin), 'DAY_LEVERAGE');
    tools.setLeverage = async () => ({ ok: false, state: 'rejected', id: null, problems: [], legs: [], detail: 'Invalid leverage value' });
    assert.equal(await begin(coin), 'REFUSED', "Hyperliquid's own refusal stays REFUSED");
    assert.equal(venue.asked, 0);
  } finally {
    tools.setLeverage = before;
  }
});

test("«Stop grid» with the position held leaves the Guard alone: the keeper's, not the grid's", async () => {
  const coin = await standing();
  let asked = 0;
  tools.keepGuards = async () => ((asked += 1), { views: [], steps: [], unanswered: [] });
  try {
    fill(coin, (o) => o.limitPrice === 2_000);
    assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), STEP_MS), 'the closing sell rests');
    const stop = watched(useGrids.getState().stop(coin));
    assert.ok(await until(() => stop.done && gridOf(coin).state === 'stopped', 5_000), 'over');
    assert.equal(gridOf(coin).end, 'HAND');
    assert.equal(asked, 0);
  } finally {
    delete tools.keepGuards;
  }
});

/*
 * «Stop grid», and the person closes the position by hand while it stops. The end stays theirs (HAND), and the
 * account read again before the grid is over holds nothing on its market: the market's Guard is made true then — no Guard
 * order left on a flat market — not left to whenever the page's keeper looks.
 */
test("«Stop grid» with the position closed by hand: flat on the read before it is over — the Guard made true once, the end still HAND", async () => {
  const coin = await standing();
  const asked = [];
  tools.keepGuards = async (request) => {
    asked.push({ ...request, state: gridOf(coin).state });
    return { views: [], steps: [{ step: { kind: 'cancel', coin, oids: [7] }, outcome: confirmed }], unanswered: [] };
  };
  try {
    fill(coin, (o) => o.limitPrice === 2_000);
    assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), STEP_MS), 'the closing sell rests');
    const stop = watched(useGrids.getState().stop(coin));
    /* Closed by hand at the market while the grid takes its orders off. */
    venue.positions.set(coin, 0);
    assert.ok(await until(() => stop.done && gridOf(coin).state === 'stopped', 5_000), 'over');
    assert.equal(gridOf(coin).end, 'HAND');
    assert.equal(openOf(coin).length, 0, 'no order of it rests');
    assert.deepEqual(asked.map((a) => [a.coins, a.only, a.state]), [[[coin], [coin], 'stopping']], "the market's Guard made true once, before the grid is over");
  } finally {
    delete tools.keepGuards;
  }
});

test("«Stop grid» when the account cannot be read again: no Guard touched on a guess", async () => {
  const coin = await standing();
  let asked = 0;
  tools.keepGuards = async () => ((asked += 1), { views: [], steps: [], unanswered: [] });
  try {
    fill(coin, (o) => o.limitPrice === 2_000);
    assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), STEP_MS), 'the closing sell rests');
    venue.rereadFails = true;
    venue.positions.set(coin, 0);
    const stop = watched(useGrids.getState().stop(coin));
    assert.ok(await until(() => stop.done && gridOf(coin).state === 'stopped', 5_000), 'over');
    assert.equal(gridOf(coin).end, 'HAND');
    assert.equal(asked, 0);
  } finally {
    venue.rereadFails = false;
    delete tools.keepGuards;
  }
});

test("a grid begun under «Panic» is stopped by its first step (PANIC), before that step waits for anything", async () => {
  const coin = await scene();
  useTrading.setState({ busy: 'panic' });
  assert.equal(await begin(coin), null);
  assert.ok(await until(() => gridOf(coin).state === 'stopped', 5_000), 'over');
  assert.equal(gridOf(coin).end, 'PANIC');
  assert.equal(venue.asked, 0, 'nothing was sent');
  assert.equal(stoppedSaid().length, 1);
  useTrading.setState({ busy: null });
  await assertFree(coin);
});

/* --------------------------------------------------------------------------------- a stop from outside the step */

/** The ways a stop comes from outside the grid's step. */
const OUTSIDE = [
  { name: '«Stop grid»', end: 'HAND', press: (coin) => void useGrids.getState().stop(coin) },
  { name: '«Panic»', end: 'PANIC', press: () => useTrading.setState({ busy: 'panic' }) },
  { name: "another tab's «Stop grid»", end: 'HAND', press: (coin) => channels.find((c) => c.name === 'rxn.grids').onmessage({ data: { owner: OWNER, kind: 'stop', coin } }) },
];

for (const outside of OUTSIDE) {
  test(`${outside.name} while a step's orders are on their way waits for that step: they are known, then every one is cancelled`, async () => {
    const coin = await scene();
    /* The first batch held back at Hyperliquid: the step that sent it is in flight. */
    let release;
    venue.answer = () => new Promise((resolve) => (release = () => resolve(null)));
    assert.equal(await begin(coin), null);
    assert.ok(await until(() => venue.asked === 1, 1_000), 'the batch is on its way');
    assert.equal(Object.keys(gridOf(coin).orders).length, 3, 'its three ids written down before it went');

    outside.press(coin);
    await advance(3 * TICK_MS);
    assert.equal(gridOf(coin).state, 'stopping');
    assert.deepEqual(venue.cancels, [], 'nothing is taken off while the step is in flight');

    venue.answer = null;
    release();
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 5_000), 'the step answered: the stop goes on and ends');
    const placed = [...venue.orders.values()];
    assert.equal(placed.length, 3, 'the batch rested');
    assertOver(coin, outside.end, placed);
    assert.equal(venue.asked, 1, 'and nothing more was sent');
    useTrading.setState({ busy: null });
    await assertFree(coin);
  });
}

test("«Stop grid» while a step is in flight, and that step's batch is then refused: one stop, ended, nothing left waiting on the other", async () => {
  const coin = await scene();
  let release;
  venue.answer = () => new Promise((resolve) => (release = () => resolve({ ok: false, state: 'refused', id: null, problems: ['NO_MARKET'], legs: [], detail: null })));
  assert.equal(await begin(coin), null);
  assert.ok(await until(() => venue.asked === 1, 1_000));
  const stop = watched(useGrids.getState().stop(coin));
  await advance(TICK_MS);
  assert.equal(stop.done, false, 'the hand waits for the step');
  venue.answer = null;
  release();
  assert.ok(await until(() => stop.done, 5_000), '«Stop grid» comes back');
  assert.equal(gridOf(coin).state, 'stopped');
  assert.deepEqual(stoppedSaid().map((s) => s.text), [say('gridSaid.stopped', { coin, why: gridOf(coin).end })], 'said once, and the reason said is the reason kept');
  assert.equal(openOf(coin).length, 0);
  await assertFree(coin);
});

test("«Stop grid» and «Panic» while the step's own stop is cancelling: they wait for it, cancel nothing twice, and its reason stands", async () => {
  const coin = await standing();
  const rested = openOf(coin);
  /* The stop's one action of cancels held at Hyperliquid. */
  let release;
  venue.cancelGate = new Promise((resolve) => (release = resolve));
  useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: PLAN.stopBelow - 1 } });
  assert.ok(await until(() => venue.batchCancels.length === 1, 3 * TICK_MS), "the step's own stop is under way");
  assert.equal(gridOf(coin).state, 'stopping');

  const stop = watched(useGrids.getState().stop(coin));
  useTrading.setState({ busy: 'panic' });
  await advance(TICK_MS);
  assert.equal(stop.done, false, 'the hand waits for the stop under way');
  assert.equal(venue.batchCancels.length, 1, 'and sends no cancel of its own meanwhile');
  assert.equal(venue.log.filter((x) => x === 'cancel').length, 0, 'nor one by one');

  venue.cancelGate = null;
  release();
  assert.ok(await until(() => stop.done, 5_000), '«Stop grid» comes back');
  await advance(TICK_MS);
  assertOver(coin, 'BELOW', rested);
  assert.equal(venue.cancels.length, rested.length, 'every order cancelled once');
  useTrading.setState({ busy: null });
  await assertFree(coin);
});

/* ------------------------------------------------------------- the account's day limit before a batch */

/**
 * The account's day limit as the trade tools keep it (`createDay`, `tools/day.ts`) — $100 of loss a day — over the fills
 * the scene gives the account; every read of them counted (`dayReads`): each weighs on Hyperliquid's limit of requests.
 */
function dayOf() {
  const v = venue;
  return createDay({
    info: async (body) => {
      if (body.type === 'userFunding') return [];
      if (body.type !== 'userFillsByTime') return null;
      v.dayReads += 1;
      return v.dayFills.filter((f) => f.time >= body.startTime);
    },
    user: () => OWNER,
    now: () => Date.now(),
    limit: () => ({ lossUsd: 100, volumeUsd: null, leverage: null }),
    offset: () => 0,
  });
}
/** A close on another market as Hyperliquid writes it, a moment ago: `closedPnl` its result. */
const closeOf = (closedPnl) => ({ coin: 'BTC', px: '100000', sz: '0.001', side: 'A', time: Date.now() - 100, dir: 'Close Long', fee: '0.05', builderFee: '0.02', feeToken: 'USDC', closedPnl: String(closedPnl), startPosition: '0.001', hash: `0x${(venue.tid += 1)}`, oid: 9_000 + venue.tid, tid: venue.tid });

/* How the day hears of a loss it did not read yet: a fill of RXN's own (`dayFilled`), a move seen elsewhere (`dayForget`). */
for (const tell of ['filled', 'forget']) {
  test(`«Start grid» is the person's act: a loss past the day limit told (${tell}) a second after the day was read — the grid's first batch opens nothing, says why (DAY_LOSS), and costs one read of the day`, async () => {
    const coin = await scene();
    venue.day = dayOf();
    assert.equal((await venue.day.check({ opens: true })).ok, true, 'the day read: nothing lost');
    await advance(1_000);
    venue.dayFills.push(closeOf(-200));
    venue.day[tell]();
    const reads = venue.dayReads;

    assert.equal(await begin(coin), null, 'the grid begins: the limit stops what opens, never the grid');
    /* Three ticks on, the day told of another fill at each — a chase filling in parts beside it: still inside `DAY_MOVED_MS` of the read. */
    for (let tick = 0; tick < 3; tick += 1) {
      await advance(TICK_MS);
      venue.day.filled();
    }
    assert.equal(venue.asked, 0, 'no batch of it reached the tools: nothing that opens is sent');
    assert.equal(openOf(coin).length, 0, 'and nothing of it rests');
    assert.equal(gridOf(coin).state, 'running', 'the grid stands');
    assert.equal(gridOf(coin).words, problemWords('DAY_LOSS'), 'and says why');
    assert.equal(venue.dayReads, reads + 1, 'one read of the day for the grid: its first ask — the asks after it go at the step’s pace');

    /* Held from its start, it asks on as an algorithm's step, and stays held. */
    await advance(DAY_MOVED_MS);
    assert.equal(venue.asked, 0);
    assert.equal(gridOf(coin).words, problemWords('DAY_LOSS'));
    assert.ok(venue.dayReads <= reads + 2, `read again once in ${DAY_MOVED_MS / 1_000} s at most: ${venue.dayReads - reads}`);
    await assertFree(coin, null);
  });
}

test("a first batch under the limit goes, said to the tools as the first — one read of the day for the step's ask and the tools' own; a batch of a grid already running is an algorithm's step as before: a loss told inside its pace does not stop it yet, past it does", async () => {
  const coin = await scene();
  venue.day = dayOf();
  assert.equal(await begin(coin), null);
  assert.ok(await until(() => openOf(coin).length === 3, 1_000), 'its three buys rest');
  assert.deepEqual(venue.batches, [{ first: true, opening: 3 }], 'the first batch, said as the first');
  assert.equal(venue.dayReads, 1, 'one read of the day for the first batch');
  const readAt = Date.now();

  /* A second on: a loss past the limit told, and the book rises — the buy at 2 050 may rest now. Post-only, Hyperliquid
     refuses it each time (the book moved through the line), so the slot tries again at every tick. */
  await advance(1_000);
  venue.dayFills.push(closeOf(-200));
  venue.day.filled();
  venue.answer = async () => ({ ok: false, state: 'rejected', id: null, problems: [], legs: [{ kind: 'error', message: 'Post only order would have immediately matched' }], detail: null });
  topOf(coin, 2_060, 2_060.2);
  assert.ok(await until(() => venue.batches.length >= 2, 2 * TICK_MS), 'the batch of a grid already running goes: the day read a moment ago stands for it');
  assert.equal(gridOf(coin).words, null, 'nothing held');

  /* Once the read is `DAY_MOVED_MS` old the step reads what moved: the grid opens nothing more, and says why. */
  await advance(DAY_MOVED_MS - (Date.now() - readAt) + TICK_MS);
  const sent = venue.batches.length;
  assert.deepEqual(venue.batches.slice(1).map((b) => b.first), venue.batches.slice(1).map(() => false), 'every batch after the first is an algorithm’s step');
  assert.equal(venue.dayReads, 2, 'the loss read once, at the step’s pace');
  assert.equal(gridOf(coin).words, problemWords('DAY_LOSS'));
  await advance(3 * TICK_MS);
  assert.equal(venue.batches.length, sent, 'and nothing that opens is sent after it');
  assert.equal(openOf(coin).length, 3, 'its orders that rest are not cancelled for it');
  venue.answer = null;
  const stop = watched(useGrids.getState().stop(coin));
  assert.ok(await until(() => stop.done && gridOf(coin).state === 'stopped', 5_000), 'and it stops by hand');
});

/* ------------------------------------------------------------------------- the range the grid leads */

/** What the panel's «Start grid» hands the store for a grid that leads its range: its spacing, dollars an order, the fees. */
const FOLLOWS = { spacing: 'arithmetic', perOrderUsd: 20, makerRate: 0.00025, takerRate: 0.00065 };
const PAUSE_MS = 15 * 60_000;
/** The market moved: its mark and its book's top, as the page's reads would bring them. */
const priceAt = (coin, price) => {
  useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: price } });
  topOf(coin, price - 0.1, price + 0.1);
};
/** A scene with `RXN_GRID_FOLLOW` on, as the build writes it: off again after it, whatever happens. */
async function withFollow(scene) {
  process.env.NEXT_PUBLIC_RXN_GRID_FOLLOW = 'on';
  try {
    await scene();
  } finally {
    delete process.env.NEXT_PUBLIC_RXN_GRID_FOLLOW;
  }
}

test('without RXN_GRID_FOLLOW a live grid stops a step past its range as before — the panel’s spacing and dollars change nothing', async () => {
  const coin = await standing(FOLLOWS);
  assert.equal(gridOf(coin).follow, null, 'no follow without the switch');
  const rested = openOf(coin);
  priceAt(coin, PLAN.stopBelow - 1);
  assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), 'it stops');
  assertOver(coin, 'BELOW', rested);
  assert.deepEqual(venue.closes, [], 'and closes nothing: the position stays, as before');
});

test('with the switch on, a grid started with its moving range off stops a step past its range — what the person saw', () =>
  withFollow(async () => {
    const coin = await standing({ ...FOLLOWS, follow: false });
    assert.equal(gridOf(coin).follow, null, 'it does not lead its range');
    const rested = openOf(coin);
    priceAt(coin, PLAN.stopBelow - 1);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), 'it stops');
    assertOver(coin, 'BELOW', rested);
    assert.deepEqual(venue.closes, [], 'and closes nothing: the position stays, as before');
  }));

test('live: past the far end for the pause, every order is cancelled by its id and the range is laid around the price — the same orders, nothing closed', () =>
  withFollow(async () => {
    const coin = await standing(FOLLOWS);
    const g0 = gridOf(coin);
    assert.ok(g0.follow, 'the grid leads its range');
    assert.equal(g0.follow.terms.slots, 4, 'four orders at most, as its plan');
    const rested = openOf(coin);
    priceAt(coin, 2_200);
    assert.ok(await until(() => gridOf(coin).follow.wait?.why === 'PAUSE', 10_000), 'past the far end: it waits for the pause');
    assert.ok(openOf(coin).length >= 3 && openOf(coin).every((o) => o.side === 'buy' && PLAN.lines.includes(o.limitPrice)), 'its buys still rest meanwhile, on the old lines');
    assert.ok(await until(() => gridOf(coin).follow.state.count === 1, PAUSE_MS + 60_000), 'the range moved');
    const g = gridOf(coin);
    const move = g.follow.state.moves[0];
    assert.deepEqual([move.way, move.stopped, move.orders, move.of], ['up', false, 4, 4]);
    assert.ok(g.plan.lines[0] < 2_200 && g.plan.lines.at(-1) > 2_200, `around the price: ${g.plan.lines}`);
    for (const o of rested) assert.ok(venue.cancels.includes(o.cloid), `the old order at ${o.limitPrice} cancelled by its id`);
    assert.ok(await until(() => openOf(coin).length > 0 && openOf(coin).every((o) => g.plan.lines.includes(o.limitPrice)), 10_000), 'the new range’s orders rest, each on its lines');
    assert.deepEqual(venue.closes, [], 'nothing held: nothing closed');
    assert.equal(g.state, 'running');
    assert.deepEqual(stoppedSaid(), [], 'not stopped, never said so');
    await assertFree(coin);
  }));

test('live: at the stop the orders go and the position is closed at once — the grid’s own close, not «closed outside»; after the pause a new range from what is left', () =>
  withFollow(async () => {
    const coin = await standing(FOLLOWS);
    fill(coin, (o) => o.limitPrice === 2_000);
    assert.ok(await until(() => gridOf(coin).fills === 1 && openOf(coin).some((o) => o.reduceOnly), 30_000), 'the buy is counted, its close rests');
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closes.length === 1, 10_000), 'the stop closes the position at once, no pause');
    assert.ok(await until(() => openOf(coin).length === 0, 10_000), 'every order of it cancelled');
    assert.equal(venue.positions.get(coin), 0);
    assert.ok(await until(() => gridOf(coin).outside < 0, 30_000), 'the close counted at its price, as the grid’s');
    assert.ok(await until(() => gridOf(coin).follow.wait?.why === 'PAUSE', 10_000), 'the new range waits for the pause');
    assert.equal(gridOf(coin).state, 'running', 'its own close ends nothing');
    assert.equal(venue.closes.length, 1, 'the close asked once');
    /* The pause after the stop: its close's fills read once, then at the grid's own pace — not at every step. */
    const reads = venue.fillReads;
    await advance(20_000);
    assert.ok(venue.fillReads - reads <= 2, `fills read ${venue.fillReads - reads} times in 20 s of the pause`);
    assert.ok(await until(() => gridOf(coin).follow.state.count === 1, PAUSE_MS + 60_000), 'a new range after the pause');
    const g = gridOf(coin);
    const move = g.follow.state.moves[0];
    assert.deepEqual([move.way, move.stopped], ['down', true]);
    const lost = -(g.realised + g.outside - g.fees);
    assert.ok(Math.abs(move.lossLeft - (50 - lost)) < 0.01, `the loss left counts the close: ${move.lossLeft} of $50 after ${lost}`);
    assert.ok(g.fees > 0.02, 'the close’s fee among the grid’s');
    assert.ok(g.plan.lines[0] < 1_840 && g.plan.lines.at(-1) > 1_840);
    assert.ok(await until(() => openOf(coin).length > 0, 10_000), 'the new range’s orders rest');
    assert.deepEqual(stoppedSaid(), []);
    /* The fees of that close read again with the next fills: kept, never counted twice nor lost. */
    const fees = gridOf(coin).fees;
    await advance(32_000);
    assert.ok(Math.abs(gridOf(coin).fees - fees) < 1e-9, `fees ${gridOf(coin).fees} after ${fees}`);
    await assertFree(coin);
  }));

test('live: a stop that uses up the loss limit ends the grid at LOSS — its orders cancelled, the position closed, said once', () =>
  withFollow(async () => {
    const coin = await standing({ ...FOLLOWS, maxLoss: 0.5 });
    fill(coin, (o) => o.limitPrice === 2_000);
    assert.ok(await until(() => gridOf(coin).fills === 1, 30_000));
    const rested = openOf(coin);
    priceAt(coin, 1_840);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), `it ends: ${gridOf(coin).state}`);
    assertOver(coin, 'LOSS', rested);
    assert.deepEqual(venue.closes, [coin], 'its position closed by the stop');
    assert.equal(venue.positions.get(coin), 0);
    assert.equal(gridOf(coin).follow.state.count, 0, 'no new range');
  }));

/* ------------------------------------------------------- the hard cases --------------------- */

/** The person's own order on the grid's market, by hand: their position, and its fill — seen by a read, or not yet. */
function byHand(coin, coins, unseen = false) {
  venue.positions.set(coin, Number(((venue.positions.get(coin) ?? 0) + coins).toFixed(8)));
  venue.fills.push({ ...foreign(coin, 'Open Long'), price: useMarket.getState().mids[coin], size: coins, side: 'buy', unseen });
  show();
}
/** A grid that leads its range, one buy of it filled and counted: it holds 0.0105 of its own. */
async function holding(also = {}) {
  const coin = await standing({ ...FOLLOWS, ...also });
  fill(coin, (o) => o.limitPrice === 2_000);
  assert.ok(await until(() => gridOf(coin).fills === 1 && openOf(coin).some((o) => o.reduceOnly), 30_000), 'the buy is counted, its close rests');
  return coin;
}

test('a grid started with RXN_GRID_FOLLOW on and stepped in a build with it off stops a step past its range, as main — no move, no close', async () => {
  let coin = null;
  await withFollow(async () => {
    coin = await holding();
    assert.ok(gridOf(coin).follow, 'started leading its range');
  });
  /* The build now says off (the switch turned off and deployed): the follow it keeps is not taken. */
  const rested = openOf(coin);
  priceAt(coin, PLAN.stopBelow - 1);
  assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), `it stops: ${gridOf(coin).state}`);
  assertOver(coin, 'BELOW', rested);
  assert.deepEqual(venue.closes, [], 'nothing closed at the market: the position stays, with its Guard');
  assert.equal(venue.positions.get(coin), PLAN.size);
  assert.equal(gridOf(coin).follow.state.count, 0, 'no move');
  await assertFree(coin);
});

test('the same at the far end: a grid kept leading its range, the switch off — it stops ABOVE and moves nothing', async () => {
  let coin = null;
  await withFollow(async () => {
    coin = await standing(FOLLOWS);
  });
  const rested = openOf(coin);
  priceAt(coin, PLAN.stopAbove + 1);
  assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS));
  assertOver(coin, 'ABOVE', rested);
  assert.equal(gridOf(coin).follow.state.count, 0);
});

test('a buy that filled a moment before «Stop grid», not yet in the page’s read of open orders: it is over with that fill in its slots', async () => {
  const coin = await standing();
  /* The page reads on its own clock, and not now: its read of open orders still shows the buy resting, whole. */
  venue.quiet = true;
  venue.hidden = true;
  const bought = fill(coin, (o) => o.limitPrice === 2_000, true);
  const stop = watched(useGrids.getState().stop(coin));
  const over = await until(() => stop.done && gridOf(coin).state === 'stopped', 30_000);
  venue.quiet = false;
  venue.hidden = false;
  assert.ok(over, `it stops: ${gridOf(coin).state}`);
  assert.equal(gridInventory(gridOf(coin).plan, gridOf(coin).slots), bought.originalSize, 'what it holds of its own when it is over is whole');
});

test('the person buys by hand beside a grid that holds: it ends OUTSIDE and its own slots keep what they hold — the person’s coins are never its own', () =>
  withFollow(async () => {
    const coin = await holding();
    const own = gridInventory(gridOf(coin).plan, gridOf(coin).slots);
    assert.ok(own > 0, 'it holds a buy of its own');
    byHand(coin, 0.05);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.equal(gridInventory(gridOf(coin).plan, gridOf(coin).slots), own, 'the person’s buy took nothing from its slots');
    assert.equal(venue.positions.get(coin), Number((own + 0.05).toFixed(8)), 'and closed none of it');
  }));

test('flat after its stop, a position the person opens by hand in the pause is theirs — the grid ends OUTSIDE and closes none of it', () =>
  withFollow(async () => {
    const coin = await holding();
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closes.length === 1 && gridOf(coin).follow.wait?.why === 'PAUSE', 30_000), 'the stop closed its own, and waits');
    assert.equal(venue.positions.get(coin), 0);
    await advance(60_000);
    byHand(coin, 0.05);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.deepEqual(venue.closes, [coin], 'its own close only, never the person’s');
    assert.equal(venue.positions.get(coin), 0.05, 'the person’s position stands');
  }));

test('the same when Hyperliquid has not shown the person’s fill yet — the account’s read alone ends it, nothing closed', () =>
  withFollow(async () => {
    const coin = await holding();
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closes.length === 1 && gridOf(coin).follow.wait?.why === 'PAUSE', 30_000));
    await advance(5_000);
    byHand(coin, 0.05, true);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 10_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.deepEqual(venue.closes, [coin]);
    assert.equal(venue.positions.get(coin), 0.05);
  }));

test('at the stop it closes no more than its own slots hold — the person’s 0.05 on top stays, and once its fill is read the grid ends OUTSIDE', () =>
  withFollow(async () => {
    const coin = await holding();
    /* The person adds 0.05 by hand; Hyperliquid's fills do not show it yet — the account does. */
    const late = byHand(coin, 0.05, true);
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closes.length >= 1, 10_000), 'the stop closes at once');
    assert.ok(venue.closed.every((c) => c <= PLAN.size + 1e-9), `never more than its own ${PLAN.size}: ${venue.closed}`);
    assert.ok(Math.abs(venue.positions.get(coin) - 0.05) < 1e-9, `the person’s 0.05 stays: ${venue.positions.get(coin)}`);
    for (const f of venue.fills) delete f.unseen;
    void late;
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.ok(Math.abs(venue.positions.get(coin) - 0.05) < 1e-9, 'still theirs');
    assert.equal(gridOf(coin).follow.state.count, 0, 'no new range on someone else’s position');
  }));

test('flat after its stop but its fills not read (the read failed) — no move until they are: then the move counts the close, and nothing ends at GUARD', () =>
  withFollow(async () => {
    const coin = await holding();
    venue.fillsFail = true;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closes.length === 1 && openOf(coin).length === 0, 30_000), 'the stop closed its own');
    await advance(PAUSE_MS + 60_000);
    assert.equal(gridOf(coin).follow.state.count, 0, 'no move on fills not read: its close not counted yet');
    assert.equal(gridOf(coin).state, 'running');
    assert.equal(openOf(coin).length, 0, 'nothing rests meanwhile');
    venue.fillsFail = false;
    assert.ok(await until(() => gridOf(coin).follow.state.count === 1, 60_000), 'once read, the new range');
    const g = gridOf(coin);
    assert.ok(g.outside < 0, 'the close counted');
    const lost = -(g.realised + g.outside - g.fees);
    assert.ok(Math.abs(g.follow.state.moves[0].lossLeft - (50 - lost)) < 0.01, `the loss left counts it: ${g.follow.state.moves[0].lossLeft} after ${lost}`);
    await advance(40_000);
    assert.equal(gridOf(coin).state, 'running', `its own close never read later as someone else’s: ${gridOf(coin).end}`);
    assert.deepEqual(stoppedSaid(), []);
  }));

test('in a hidden tab the page’s read of the account is old — the move reads it afresh first: a position there now is not the grid’s, it ends OUTSIDE', () =>
  withFollow(async () => {
    const coin = await holding();
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closes.length === 1 && gridOf(coin).follow.wait?.why === 'PAUSE', 30_000));
    await advance(20_000);
    /* The tab hides: its clock reads nothing. The person opens 0.05 elsewhere; no fill of it is shown yet either. */
    venue.hidden = true;
    venue.positions.set(coin, 0.05);
    venue.fills.push({ ...foreign(coin, 'Open Long'), size: 0.05, side: 'buy', unseen: true });
    assert.ok(await until(() => gridOf(coin).state === 'stopped' || gridOf(coin).follow.state.count > 0, PAUSE_MS + 60_000));
    assert.equal(gridOf(coin).follow.state.count, 0, 'no new range laid over a position read stale');
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.deepEqual(venue.closes, [coin]);
    assert.equal(venue.positions.get(coin), 0.05);
    venue.hidden = false;
  }));

test('the account not read yet — a grid that leads its range places nothing and stops nothing on a guess', () =>
  withFollow(async () => {
    const coin = await standing(FOLLOWS);
    venue.unread = true;
    show();
    const before = openOf(coin).length;
    priceAt(coin, 2_060);
    await advance(10_000);
    assert.equal(openOf(coin).length, before, 'no order placed while the account is not read');
    assert.equal(gridOf(coin).state, 'running');
    venue.unread = false;
    show();
    assert.ok(await until(() => openOf(coin).some((o) => o.limitPrice === 2_050), 10_000), 'read again, it trades on');
    await assertFree(coin);
  }));

test('a grid that leads its range closes what it holds at its loss limit inside the range — then ends LOSS, nothing left open', () =>
  withFollow(async () => {
    const coin = await holding({ maxLoss: 0.5 });
    const rested = openOf(coin);
    /* Inside the range, the open position about a dollar down. */
    priceAt(coin, 1_905);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), `it ends: ${gridOf(coin).state}`);
    assertOver(coin, 'LOSS', rested);
    assert.deepEqual(venue.closes, [coin], 'what it held closed');
    assert.equal(venue.positions.get(coin), 0);
  }));

test('a grid kept with a broken follow, the page opened again — read as no follow: it stops at its ends, its loss and margin still read', () =>
  withFollow(async () => {
    const coin = await scene();
    const owner = '0x6666666666666666666666666666666666666666';
    const good = { terms: { side: 'long', spacing: 'arithmetic', width: 0.05, slots: 4, perOrderUsd: 20, maxLoss: 50, rates: { maker: 0.00025, taker: 0.00065 }, pauseMs: PAUSE_MS, perDay: 6 }, state: { outside: null, closing: null, stopped: null, flat: null, lost: null, moves: 'broken', count: 0 }, wait: null };
    const keptGrid = { id: 'kept0002', key: 'b2c3d4', owner, coin, plan: PLAN, slots: PLAN.lines.slice(1).map(() => ({ phase: 'open', done: 0 })), leverage: 2, maxLoss: 50, floor: 10, startedAt: Date.now() - 60_000, state: 'running', end: null, endedAt: null, orders: {}, oids: [], realised: 0, pairs: 0, fills: 0, fees: 0, funding: 0, outside: 0, foreign: [], words: null, final: null, follow: good };
    storage.set('rxn.grids.v1', JSON.stringify({ [owner]: { [coin]: keptGrid } }));
    /* The mark under its stop line: the book of the market is held once the grid is back. */
    useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: PLAN.stopBelow - 1 } });
    useTrading.setState({ owner, guards: { [coin]: true } });
    show();
    useTrading.setState({ agent: { address: '0x7777777777777777777777777777777777777777' }, profile: { mode: null } });
    assert.ok(await until(() => gridOf(coin)?.state === 'stopped', 30_000), `it stops: ${gridOf(coin)?.state}`);
    assert.equal(gridOf(coin).end, 'BELOW');
    assert.equal(gridOf(coin).follow, null, 'the broken follow taken for none');
    assert.deepEqual(venue.closes, []);
    useTrading.setState({ agent: null, profile: null });
  }));

/* ---------------------------------------- its own close, counted from Hyperliquid's answer ------- */

/** The person's own order on the grid's market, a sell by hand: their short, or less of the long — its fill not shown yet. */
function sellByHand(coin, coins) {
  venue.positions.set(coin, Number(((venue.positions.get(coin) ?? 0) - coins).toFixed(8)));
  venue.fills.push({ ...foreign(coin, 'Open Short'), price: useMarket.getState().mids[coin], size: coins, side: 'sell', unseen: true });
  show();
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('its fills read fails after its stop and the person opens 0.05: the grid’s close goes once — counted from its answer — the 0.05 stays whole, and it ends OUTSIDE', () =>
  withFollow(async () => {
    const coin = await holding();
    venue.fillsFail = true;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1 && openOf(coin).length === 0, 10_000), 'the stop closed its own');
    byHand(coin, 0.05);
    await advance(30_000);
    assert.deepEqual(venue.closed, [PLAN.size], `its own close, once: ${venue.closed}`);
    assert.ok(near(venue.positions.get(coin), 0.05), `the person’s 0.05 whole: ${venue.positions.get(coin)}`);
    assert.equal(gridOf(coin).state, 'stopped');
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.ok(gridOf(coin).outside < 0, 'its close counted from the answer, though no fill was read');
  }));

test('its fills not read for 6 s after its stop: no close goes again — the person’s 0.05 is never taken, and the grid ends OUTSIDE once its fills are read', () =>
  withFollow(async () => {
    const coin = await holding();
    venue.fillsFail = true;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1, 10_000));
    /* The account is read again only when it asks: the person’s position shows on its next read. */
    venue.hidden = true;
    byHand(coin, 0.05);
    await advance(6_000);
    venue.hidden = false;
    venue.fillsFail = false;
    show();
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.deepEqual(venue.closed, [PLAN.size], `its own close, once: ${venue.closed}`);
    assert.ok(near(venue.positions.get(coin), 0.05), `the person’s 0.05 whole: ${venue.positions.get(coin)}`);
  }));

test('its close’s fill not shown by Hyperliquid yet, nor the person’s: the close is counted from its answer — never sent again — and the grid ends OUTSIDE on the account’s read', () =>
  withFollow(async () => {
    const coin = await holding();
    venue.closeUnseen = true;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1, 10_000));
    byHand(coin, 0.05, true);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    await advance(20_000);
    assert.deepEqual(venue.closed, [PLAN.size], `its own close, once: ${venue.closed}`);
    assert.ok(near(venue.positions.get(coin), 0.05));
  }));

test('the person turns the market short: after the grid’s close nothing of their short is bought back; before it, the close is refused for its side (SIDE) — OUTSIDE either way', () =>
  withFollow(async () => {
    /* After: the grid closed its own, its fills not read, the person sells 0.05. */
    const coin = await holding();
    venue.fillsFail = true;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1, 10_000));
    sellByHand(coin, 0.05);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    await advance(20_000);
    assert.deepEqual(venue.closed, [PLAN.size]);
    assert.ok(near(venue.positions.get(coin), -0.05), `the person’s short whole: ${venue.positions.get(coin)}`);
    /* Before: the person sold past the grid’s own — the market reads short at the stop. */
    const other = await holding();
    sellByHand(other, PLAN.size + 0.05);
    priceAt(other, 1_840);
    assert.ok(await until(() => gridOf(other).state === 'stopped', 30_000), `it ends: ${gridOf(other).state}`);
    assert.equal(gridOf(other).end, 'OUTSIDE');
    assert.deepEqual(venue.closed, [], 'nothing of the short bought back');
    assert.ok(near(venue.positions.get(other), -0.05));
  }));

test('the first close of a stop sees the grid’s last fills: a buy filled a moment before — on the page’s old read still resting — is closed with the rest, at once', () =>
  withFollow(async () => {
    const coin = await holding();
    /* The page reads on its own clock: no action brings a read with it. */
    venue.quiet = true;
    fill(coin, (o) => o.limitPrice === 1_950, true);
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length >= 1, 10_000));
    assert.ok(near(venue.closed[0], 2 * PLAN.size), `both its buys closed by the first close: ${venue.closed}`);
    assert.equal(venue.positions.get(coin), 0);
    venue.quiet = false;
  }));

test('the first close of a stop reads the fills too: the person sold the grid’s coins by hand and bought their own a moment before — it ends there and closes nothing of theirs', () =>
  withFollow(async () => {
    const coin = await holding();
    const reads = venue.fillReads;
    assert.ok(await until(() => venue.fillReads > reads, 20_000), 'a read of the fills just went by');
    /* Between two reads of the fills: the grid’s coins sold by hand, and 0.05 of the person’s own bought. */
    venue.positions.set(coin, 0.05);
    venue.fills.push({ ...foreign(coin, 'Close Long'), price: 2_000, size: PLAN.size, side: 'sell' });
    venue.fills.push({ ...foreign(coin, 'Open Long'), price: 2_000, size: 0.05, side: 'buy' });
    priceAt(coin, 1_840);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 40_000), 'it ends before any close goes');
    assert.deepEqual(venue.closed, [], 'nothing closed');
    assert.equal(venue.positions.get(coin), 0.05, 'the person’s position stands whole');
    assert.notEqual(gridOf(coin).end, null);
  }));

test('at its stop the reduce-only close goes first, and every order of it comes off in one action — not a request an order', () =>
  withFollow(async () => {
    const coin = await holding();
    const rested = openOf(coin);
    assert.ok(rested.length >= 3, 'its buys and its close rest');
    venue.log.length = 0;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1 && openOf(coin).length === 0, 10_000));
    assert.equal(venue.log[0], 'close', `the close first: ${venue.log}`);
    assert.equal(venue.log.filter((x) => x === 'cancel').length, 0, `no order cancelled on its own: ${venue.log}`);
    assert.deepEqual([...venue.batchCancels[0]].sort(), rested.map((o) => o.cloid).sort(), 'all of them in one action');
  }));

test('the page opened again in the middle of a stop: the cancels it sent before are its own — never ELSEWHERE — and it closes what it holds; nothing is left open', () =>
  withFollow(async () => {
    const coin = await scene();
    const owner = '0x8888888888888888888888888888888888888888';
    const key = 'c3d4e5';
    /* It took two buys off itself before the page closed; one buy of it filled: it holds one order’s coins. */
    const ids = [0, 1].map((leg) => legCloid(`0x${GRID_TAG}${key}000000000200`, leg));
    ids.forEach((cloid, n) => venue.orders.set(cloid, { oid: 64_200_000 + n, cloid, coin, side: 'buy', limitPrice: PLAN.lines[n], size: PLAN.size, originalSize: PLAN.size, reduceOnly: false, status: 'canceled', statusAt: Date.now() }));
    venue.positions.set(coin, PLAN.size);
    const at = Date.now() - 3_000;
    const follow = { terms: { side: 'long', spacing: 'arithmetic', width: 0.05, slots: 4, perOrderUsd: 20, maxLoss: 50, rates: { maker: 0.00025, taker: 0.00065 }, pauseMs: PAUSE_MS, perDay: 6 }, state: { outside: null, closing: at, stopped: at, flat: null, lost: null, moves: [], count: 0 }, wait: null };
    const slots = PLAN.lines.slice(1).map((_, n) => (n === 2 ? { phase: 'close', done: 0 } : { phase: 'open', done: 0 }));
    const orders = Object.fromEntries(ids.map((cloid, n) => [cloid, { slot: n, side: 'buy', price: PLAN.lines[n], size: PLAN.size, filled: 0, oid: 64_200_000 + n, at: at - 60_000 }]));
    const keptGrid = { id: 'kept0003', key, owner, coin, plan: PLAN, slots, leverage: 2, maxLoss: 50, floor: 10, startedAt: at - 120_000, state: 'running', end: null, endedAt: null, orders, oids: [64_200_000, 64_200_001, 64_200_002], realised: 0, pairs: 0, fills: 1, fees: 0, funding: 0, outside: 0, foreign: [], words: null, final: null, follow };
    storage.set('rxn.grids.v1', JSON.stringify({ [owner]: { [coin]: keptGrid } }));
    useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: 1_840 } });
    useTrading.setState({ owner, guards: { [coin]: true } });
    show();
    useTrading.setState({ agent: { address: '0x9999999999999999999999999999999999999999' }, profile: { mode: null } });
    assert.ok(await until(() => venue.closed.length === 1 || gridOf(coin)?.state === 'stopped', 30_000), `it closes: ${gridOf(coin)?.state} ${gridOf(coin)?.end}`);
    assert.notEqual(gridOf(coin).end, 'ELSEWHERE', 'its own cancels, not someone else’s');
    assert.deepEqual(venue.closed, [PLAN.size], 'what it holds closed');
    assert.equal(venue.positions.get(coin), 0, 'nothing left open');
    assert.equal(gridOf(coin).state, 'running', 'its own stop ends nothing');
    useTrading.setState({ agent: null, profile: null });
  }));

test('the switch turned off in the pause after a stop: the grid ends there — it never trades its old range again when the price comes back', async () => {
  let coin = null;
  await withFollow(async () => {
    coin = await holding();
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1 && gridOf(coin).follow.wait?.why === 'PAUSE', 30_000));
  });
  const batches = venue.batches.length;
  priceAt(coin, 2_000);
  assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), `it ends: ${gridOf(coin).state}`);
  assert.equal(gridOf(coin).end, 'BELOW', 'where it stopped');
  assert.equal(venue.batches.length, batches, 'nothing placed on its old lines');
  assert.equal(openOf(coin).length, 0);
});

test('a fresh read of the account that does not come back is no read: the move waits for one — never laid on the page’s old read', () =>
  withFollow(async () => {
    const coin = await standing(FOLLOWS);
    priceAt(coin, 2_200);
    assert.ok(await until(() => gridOf(coin).follow.wait?.why === 'PAUSE', 10_000));
    venue.rereadFails = true;
    await advance(PAUSE_MS + 30_000);
    assert.equal(gridOf(coin).follow.state.count, 0, 'no move without the account read now');
    venue.rereadFails = false;
    assert.ok(await until(() => gridOf(coin).follow.state.count === 1, 30_000), 'read again, the range moves');
    await assertFree(coin);
  }));

test('its own slots hold nothing at its stop: it closes nothing, whatever the account holds — the position there is someone else’s, and it ends OUTSIDE', () =>
  withFollow(async () => {
    const coin = await standing(FOLLOWS);
    byHand(coin, 0.05, true);
    priceAt(coin, 1_840);
    assert.ok(await until(() => gridOf(coin).state === 'stopped', 30_000), `it ends: ${gridOf(coin).state}`);
    assert.equal(gridOf(coin).end, 'OUTSIDE');
    assert.deepEqual(venue.closed, [], 'nothing closed');
    assert.ok(near(venue.positions.get(coin), 0.05));
  }));

/* ------------------------------------------------------------ its cancels: one action, once each, none kept after */

test('a stop takes every order of the grid off by their ids in one action — not a request an order', async () => {
  const coin = await standing();
  const rested = openOf(coin);
  venue.log.length = 0;
  useMarket.setState({ mids: { ...useMarket.getState().mids, [coin]: PLAN.stopBelow - 1 } });
  assert.ok(await until(() => gridOf(coin).state === 'stopped', STEP_MS), `it stops: ${gridOf(coin).state}`);
  assertOver(coin, 'BELOW', rested);
  assert.equal(venue.log.filter((x) => x === 'cancel').length, 0, `no order cancelled on its own: ${venue.log}`);
  assert.deepEqual(venue.batchCancels.map((b) => [...b].sort()), [rested.map((o) => o.cloid).sort()], 'one action, every order of it in it');
  await assertFree(coin);
});

test('the account not read afresh before the first close of a stop: every order of the grid is asked for by its id at once — the close waits for one round of words, not one an order', () =>
  withFollow(async () => {
    const coin = await holding();
    const resting = openOf(coin).length;
    assert.ok(resting >= 3, 'its buys and its close rest');
    venue.rereadFails = true;
    venue.slowStatus = true;
    venue.askedMost = 0;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1, 10_000), 'the stop closes');
    assert.equal(venue.askedMost, resting, `every order asked side by side: ${venue.askedMost} at once of ${resting}`);
    assert.ok(near(venue.closed[0], PLAN.size), `its own coins: ${venue.closed}`);
    assert.ok(await until(() => openOf(coin).length === 0, 10_000), 'every order of it off');
  }));

test('the word on its orders does not come back after the stop’s cancel: the cancel is not sent again at every step — the orders are asked for, and once known the grid goes on', () =>
  withFollow(async () => {
    const coin = await holding();
    const key = gridOf(coin).key;
    venue.statusFails = true;
    priceAt(coin, 1_840);
    assert.ok(await until(() => venue.closed.length === 1 && venue.batchCancels.length === 1 && openOf(coin).length === 0, 10_000), 'the close, then every order of it off in one action');
    await advance(20_000);
    assert.equal(venue.batchCancels.length, 1, `one cancel for its orders in 20 s of words not read: ${venue.batchCancels.length}`);
    assert.equal(venue.log.filter((x) => x === 'cancel').length, 0, 'nor any one by one');
    assert.ok(Object.keys(gridOf(coin).orders).length > 0, 'its orders still to be known');
    assert.equal(gridOf(coin).follow.state.count, 0, 'no new range on orders not known');
    venue.statusFails = false;
    assert.ok(await until(() => gridOf(coin).follow.state.count === 1, PAUSE_MS + 60_000), 'once read, after the pause, the new range');
    assert.equal(venue.batchCancels.length, 1, 'and still the one cancel');
    assert.deepEqual(venue.closed, [PLAN.size], 'one close of its own');
    assert.equal(cancelsHeldForTests(key), 0, 'its old orders read final: no cancel of them kept');
    await assertFree(coin);
  }));

test('a grid stopped while the word on its orders does not come back: its orders are off, and none of its cancels is kept after it ended', async () => {
  const coin = await standing();
  const key = gridOf(coin).key;
  venue.statusFails = true;
  const stop = watched(useGrids.getState().stop(coin));
  assert.ok(await until(() => stop.done && gridOf(coin).state === 'stopped', 5_000), `it stops: ${gridOf(coin).state}`);
  assert.equal(openOf(coin).length, 0, 'its orders off Hyperliquid');
  assert.equal(venue.batchCancels.length, 1, 'in one action');
  assert.equal(cancelsHeldForTests(key), 0, 'no cancel of it kept as under way');
});

/* ------------------------------------------------------------------------------------ the page opened again */

test('a grid this device kept «stopping» is finished when the page opens again: every order of it cancelled by its id', async () => {
  const coin = await scene();
  const other = '0x4444444444444444444444444444444444444444';
  /* Two of its orders rest on Hyperliquid; the device wrote down one of them, and that the grid was stopping. */
  const key = 'a1b2c3';
  const ids = [0, 1].map((leg) => legCloid(`0x${GRID_TAG}${key}000000000100`, leg));
  ids.forEach((cloid, n) => venue.orders.set(cloid, { oid: 64_100_000 + n, cloid, coin, side: 'buy', limitPrice: PLAN.lines[n], size: PLAN.size, originalSize: PLAN.size, reduceOnly: false, status: 'open', statusAt: Date.now() }));
  const keptGrid = { id: 'kept0001', key, owner: other, coin, plan: PLAN, slots: PLAN.lines.slice(1).map(() => ({ phase: 'open', done: 0 })), leverage: 2, maxLoss: 50, floor: 10, startedAt: Date.now() - 60_000, state: 'stopping', end: 'BELOW', endedAt: null, orders: { [ids[0]]: { slot: 0, side: 'buy', price: PLAN.lines[0], size: PLAN.size, filled: 0, oid: 64_100_000, at: Date.now() - 30_000 } }, oids: [64_100_000], realised: 0, pairs: 0, fills: 0, fees: 0, funding: 0, outside: 0, foreign: [], words: null, final: null };
  storage.set('rxn.grids.v1', JSON.stringify({ [other]: { [coin]: keptGrid } }));
  /* The page opens for that account: its key, its profile, its orders read. */
  useTrading.setState({ owner: other, guards: { [coin]: true } });
  show();
  useTrading.setState({ agent: { address: '0x5555555555555555555555555555555555555555' }, profile: { mode: null } });
  assert.ok(await until(() => gridOf(coin)?.state === 'stopped', 5_000), `finished: ${gridOf(coin)?.state}`);
  assert.equal(gridOf(coin).end, 'BELOW', 'with the reason it was stopping for');
  assert.deepEqual([...venue.cancels].sort(), [...ids].sort(), 'both orders cancelled by their ids, the one never written down too');
  assert.equal(openOf(coin).length, 0);
  assert.equal(JSON.parse(storage.get('rxn.grids.v1') ?? '{}')[other], undefined, 'and taken off what the device keeps');
  useTrading.setState({ agent: null, profile: null });
});

test('nothing in these scenes reached a network', () => {
  assert.deepEqual(reached, []);
});

/* ----------------------------------------------- Hyperliquid's own rules refuse what it opens (`RXN_VENUE_RULES`) */

const RULE_NOTE = (coin) => ({ coin, dex: 'ignp', send: 'refuse', reach: 'adds', refusal: { code: 'NOT_PERMITTED', words: 'ignp takes orders only from accounts its deployer approved, and this account’s approval was removed.' }, permit: 'removed' });
/** The rules as the tools say them: a batch that holds an order that opens — refused before it is signed; one that only closes — goes. */
const rulesRefuse = (coin) => async (request) => (request.orders.some((o) => !o.reduceOnly) ? { ok: false, state: 'refused', id: null, problems: ['VENUE_RULE'], legs: [], detail: 'NOT_PERMITTED', rules: [RULE_NOTE(coin)] } : null);

test("Hyperliquid's own rules refuse the grid's first batch: it stands as at the day limit — never ended — says why, and does not ask again at every step", async () => {
  const coin = await scene();
  venue.answer = rulesRefuse(coin);
  assert.equal(await begin(coin), null);
  await advance(10 * TICK_MS);
  const g = gridOf(coin);
  assert.equal(g.state, 'running', 'the grid stands: never ended by the rules');
  assert.match(g.words ?? '', /approval was removed/, `and says why: ${JSON.stringify(g.words)}`);
  assert.equal(venue.batches.filter((b) => b.opening > 0).length, 1, `asked once in its minute: ${JSON.stringify(venue.batches)}`);
});

test("Hyperliquid's own rules refuse what the grid opens while it holds a position: it stands, its orders that close still go", async () => {
  const coin = await scene();
  assert.equal(await begin(coin), null);
  assert.ok(await until(() => openOf(coin).length === 3, 1_000), 'its three buys rest');
  const buys = () => openOf(coin).filter((o) => o.side === 'buy').sort((a, b) => b.limitPrice - a.limitPrice);
  /* A buy fills: its sell (it closes what the buy opened) rests above. */
  fill(coin, (o) => o.oid === buys()[0].oid);
  assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), 10_000), 'the sell rests');
  /* From now on the rules refuse what opens. The sell fills: the line wants its buy back — refused. */
  venue.answer = rulesRefuse(coin);
  fill(coin, (o) => o.side === 'sell');
  const asked = venue.batches.length;
  assert.ok(await until(() => venue.batches.slice(asked).some((b) => b.opening > 0), 10_000), 'the buy back was asked');
  await advance(2 * TICK_MS);
  assert.equal(gridOf(coin).state, 'running', 'the grid stands');
  assert.match(gridOf(coin).words ?? '', /approval was removed/);
  /* Another buy that rested fills: its sell — an order that closes — still goes. */
  const before = venue.batches.length;
  fill(coin, (o) => o.oid === buys()[0].oid);
  assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), 10_000), `its sell rests: ${JSON.stringify(venue.batches.slice(before))}`);
  assert.equal(gridOf(coin).state, 'running');
});

/* ---------------------------------- the engine leaves out only what opens: the closes go in the same action */

const { venueSpec, sentLegs } = await import('../../../engine/venue-order.ts');

/**
 * The rules as the engine itself says them (`venueSpec`): the market on a dex whose approval of this account was removed,
 * the position as the venue holds it. A batch is judged order by order — an order that opens is left out and the rest of
 * the batch rests under the leg it went as; a batch of orders that open only is refused whole.
 */
const rulesByEngine = (coin) => async (request, operation, signing) => {
  const orders = request.orders.map((o) => ({ asset: 110_000, coin: `ignp:${coin}`, szDecimals: 4, isBuy: o.side === 'buy', price: String(o.price), size: String(o.size), reduceOnly: o.reduceOnly, kind: { limit: { tif: 'Alo' } } }));
  const facts = { rule: 'normal', hyperp: false, states: new Map([['ignp', null]]), permissioned: new Set(['ignp']), held: venue.positions.get(coin) ?? 0, margin: null };
  const ruled = venueSpec({ kind: 'place', orders, grouping: 'na', builder: null }, () => facts);
  if (!ruled.ok) return { ok: false, state: 'refused', id: null, problems: ['VENUE_RULE'], legs: [], detail: ruled.note.refusal?.code ?? 'VENUE_RULE', rules: [ruled.note] };
  /* Signed: the tools say what the rules did before the action goes. */
  signing?.(ruled.notes);
  const legs = sentLegs(request.orders.length, ruled.notes).map((asked, leg) => {
    const o = request.orders[asked];
    const cloid = legCloid(operation, leg);
    const oid = (venue.oid += 1);
    venue.orders.set(cloid, { oid, cloid, coin, side: o.side, limitPrice: o.price, size: o.size, originalSize: o.size, reduceOnly: o.reduceOnly, status: 'open', statusAt: Date.now() });
    return { kind: 'resting', oid };
  });
  venue.mixed = (venue.mixed ?? 0) + (legs.length > 0 && legs.length < request.orders.length ? 1 : 0);
  show();
  return { ok: true, state: 'confirmed', id: legCloid(operation, 0), problems: [], legs, detail: null, ...(ruled.notes.length > 0 ? { rules: ruled.notes } : {}) };
};

/**
 * A grid holding a position, then one step with both kinds to send: a sell of it filled (its line wants the buy back — an
 * order that opens) and a buy filled (its line wants a sell — an order that closes). Until both are due its batches are
 * held off by the Guard's own pace (`GUARD_RATE`: nothing placed, the grid goes on); then the rules turn against what
 * opens — `answer`, as the tools give them — and the batch of both goes.
 */
async function mixedStep(answer) {
  const coin = await standing();
  const buys = () => openOf(coin).filter((o) => o.side === 'buy').sort((a, b) => b.limitPrice - a.limitPrice);
  fill(coin, (o) => o.oid === buys()[0].oid);
  assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), 10_000), 'the sell rests');
  const held = [];
  venue.answer = async (request) => (held.push(request.orders), { ok: false, state: 'refused', id: null, problems: ['GUARD_RATE'], legs: [], detail: null });
  fill(coin, (o) => o.side === 'sell');
  fill(coin, (o) => o.oid === buys()[0].oid);
  assert.ok(await until(() => held.some((orders) => orders.some((o) => o.reduceOnly) && orders.some((o) => !o.reduceOnly)), 30_000), `both are due in one batch: ${JSON.stringify(held)}`);
  venue.answer = answer(coin);
  const asked = venue.batches.length;
  /* What the grid counts of that step: Hyperliquid's requests and its orders that open this minute. */
  const before = { spent: useGrids.getState().budget.spent, opens: opensForTests() };
  assert.ok(await until(() => openOf(coin).some((o) => o.side === 'sell'), 10_000), `its new sell rests: ${JSON.stringify(venue.batches.slice(asked))}`);
  const restedAt = venue.batches.length - asked;
  await advance(100);
  const counted = { spent: useGrids.getState().budget.spent - before.spent, opens: opensForTests() - before.opens };
  /* A minute the grid would ask again in: nothing that opens is asked for. */
  await advance(50_000);
  const g = gridOf(coin);
  const resting = openOf(coin).map((o) => ({ side: o.side, price: o.limitPrice, size: o.size, reduceOnly: o.reduceOnly })).sort((a, b) => a.price - b.price || a.side.localeCompare(b.side));
  /* Every record the grid keeps names the order resting under that id: its side and its price. */
  const records = Object.entries(g.orders).map(([cloid, rec]) => [venue.orders.get(cloid)?.side === rec.side && venue.orders.get(cloid)?.limitPrice === rec.price && venue.orders.get(cloid)?.status === 'open', cloid]);
  return { coin, g, resting, records, restedAt, counted, batches: venue.batches.slice(asked), position: venue.positions.get(coin) };
}

test("Hyperliquid's own rules refuse the grid's buy back while its sell to close is due: the sell goes in the same action, the buy alone is left out — said in one sentence, not asked again", async () => {
  const run = await mixedStep(rulesByEngine);
  assert.equal(run.restedAt, 1, `one action: the close did not wait for a step of its own — ${JSON.stringify(run.batches)}`);
  assert.ok(venue.mixed >= 1, 'the engine left out the order that opens and sent the rest');
  assert.equal(run.g.state, 'running', 'the grid stands');
  assert.match(run.g.words ?? '', /was not sent, because ignp removed this account’s approval; the rest of the action went\./, `which order did not go and why: ${JSON.stringify(run.g.words)}`);
  assert.ok(run.resting.some((o) => o.side === 'sell' && o.reduceOnly), 'the close rests');
  assert.ok(run.records.length > 0 && run.records.every(([ok]) => ok), `every record names the order resting under its id: ${JSON.stringify(run.records)}`);
  assert.equal(run.batches.filter((b) => b.opening > 0).length, 1, `what opens asked once in its minute: ${JSON.stringify(run.batches)}`);
});

test("the grid's two paths to the same end: the engine leaving the buy out of the action, and the action refused whole with its close sent the next step — the same orders rest, the same position", async () => {
  const engine = await mixedStep(rulesByEngine);
  const whole = await mixedStep(rulesRefuse);
  assert.deepEqual(engine.resting, whole.resting, 'the same orders rest: side, price, size, reduce-only');
  assert.equal(engine.position, whole.position);
  assert.deepEqual(engine.g.slots, whole.g.slots, 'the grid counts the same lines');
  assert.deepEqual([engine.g.state, whole.g.state], ['running', 'running']);
  assert.ok(whole.restedAt > engine.restedAt, `refused whole, the close waited for a step of its own (${whole.restedAt} actions against ${engine.restedAt})`);
});

/* ------------------------------ RXN's fee shares past the ceiling (`RXN_SUB_BUILDERS`): what opens is held */

const { shareSumHold } = await import('../../../engine/sub-builders.ts');
const { SHARES_HELD } = await import('../sub-builders.ts');
const { heldWords, noteShares } = await import('../shares-words.ts');
const HELD = shareSumHold(5_001, 5_000, ['author']);
/** What the page's signer throws for a batch that only opens, held for its shares before the key (`splitIo`). */
const sharesThrown = () => Object.assign(new Error(HELD.words), { code: SHARES_HELD, refusal: HELD });

test("RXN's fee shares past the ceiling hold the grid's first batch: it stands — never ended, nothing of it cancelled — says why in the page's words, and does not ask again at every step", async () => {
  const coin = await scene();
  venue.answer = async (request) => {
    if (request.orders.some((o) => !o.reduceOnly)) throw sharesThrown();
    return null;
  };
  assert.equal(await begin(coin), null);
  await advance(10 * TICK_MS);
  const g = gridOf(coin);
  assert.equal(g.state, 'running', 'the grid stands: a wrong setting of shares never ends it');
  assert.equal(g.words, heldWords(HELD), `and says why, in the page's words: ${JSON.stringify(g.words)}`);
  assert.match(g.words, /^Not sent: shares of RXN’s fee for the author come to 5\.001%, over the 5% ceiling/);
  assert.deepEqual(g.orders, {}, 'nothing of the held batch is kept as sent: it never went');
  assert.equal(opensForTests(), 0, 'nor counted as orders that opened: the next minute has its whole room');
  assert.equal(venue.batches.filter((b) => b.opening > 0).length, 1, `asked once in its minute: ${JSON.stringify(venue.batches)}`);
  assert.equal(venue.cancels.length + venue.batchCancels.length, 0, 'nothing cancelled');
});

/**
 * The page's signer past the ceiling, as the tools give its answer back (`splitIo`): of a batch that closes and opens,
 * the closes rest and every entry is refused at its own leg in the engine's words — and the journal names the held ids.
 */
const sharesSplit = () => async (request, operation, signing) => {
  signing?.([]);
  const held = [];
  const legs = request.orders.map((o, leg) => {
    const cloid = legCloid(operation, leg);
    if (!o.reduceOnly) {
      held.push(cloid);
      return { kind: 'error', detail: HELD.words };
    }
    const oid = (venue.oid += 1);
    venue.orders.set(cloid, { oid, cloid, coin: request.coin, side: o.side, limitPrice: o.price, size: o.size, originalSize: o.size, reduceOnly: o.reduceOnly, status: 'open', statusAt: Date.now() });
    return { kind: 'resting', oid };
  });
  noteShares({ split: false, refused: { code: 'EXIT', words: 'Sent apart.' }, answer: null, held: { refusal: HELD, legs: [], cloids: held, total: request.orders.length } });
  show();
  return { ok: true, state: 'confirmed', id: legCloid(operation, 0), problems: [], legs, detail: HELD.words };
};

test("RXN's fee shares past the ceiling on a step that closes and opens: the sell to close rests in that step, the buy back is held — said in the page's words, every record true, not asked again", async () => {
  const run = await mixedStep(sharesSplit);
  assert.equal(run.restedAt, 1, `one step: the close did not wait — ${JSON.stringify(run.batches)}`);
  assert.equal(run.g.state, 'running', 'the grid stands');
  assert.ok(run.resting.some((o) => o.side === 'sell' && o.reduceOnly), 'the close rests');
  assert.ok(run.records.length > 0 && run.records.every(([ok]) => ok), `every record names the order resting under its id: ${JSON.stringify(run.records)}`);
  assert.match(run.g.words ?? '', /^The orders that close went, without the shares; the orders that open were held\. Not sent: shares of RXN’s fee for the author/, JSON.stringify(run.g.words));
  assert.equal(run.batches.filter((b) => b.opening > 0).length, 1, `what opens asked once in its minute: ${JSON.stringify(run.batches)}`);
  assert.deepEqual(run.counted, { spent: 1, opens: 0 }, 'the held buy never reached Hyperliquid: one request — the sell — and no order that opened');
});

/* ------------------- the window between the action signed and its answer: records under the ids that went */

const { gridBatch } = await import('./grid-store.ts');

/**
 * Rules that leave out the first order that opens and let the rest go — entries judged apart, as an engine may (a second
 * entry another rule lets through). Every order after the one left out goes one leg up: the second buy goes as leg 1, the
 * id its record was first written under for the first buy. `window` — what the grid holds once the action is signed and
 * before its answer, and what this device keeps for a page opened again then.
 */
const firstEntryOut = (coin, window) => async (request, operation, signing) => {
  const out = request.orders.findIndex((o) => !o.reduceOnly);
  const notes = [{ ...RULE_NOTE(coin), leg: out }];
  const went = request.orders.map((_, i) => i).filter((i) => i !== out);
  signing?.(notes);
  const kept = JSON.parse(storage.get('rxn.grids.v1') ?? '{}')[OWNER]?.[coin]?.orders ?? null;
  Object.assign(window, { asked: request.orders, went, operation, records: structuredClone(gridOf(coin).orders), kept });
  const legs = went.map((asked, leg) => {
    const o = request.orders[asked];
    const cloid = legCloid(operation, leg);
    const oid = (venue.oid += 1);
    venue.orders.set(cloid, { oid, cloid, coin, side: o.side, limitPrice: o.price, size: o.size, originalSize: o.size, reduceOnly: o.reduceOnly, status: 'open', statusAt: Date.now() });
    return { kind: 'resting', oid };
  });
  show();
  return { ok: true, state: 'confirmed', id: legCloid(operation, 0), problems: [], legs, detail: null, rules: notes };
};

test("entries judged apart — the first buy left out, the second goes as leg 0: every record is under the id its order went with once the action is signed, before the answer; the budget counts what went", async () => {
  const coin = await standing();
  const buys = () => openOf(coin).filter((o) => o.side === 'buy').sort((a, b) => b.limitPrice - a.limitPrice);
  const sells = () => openOf(coin).filter((o) => o.side === 'sell');
  /* Two buys fill: their sells rest above. */
  fill(coin, (o) => o.oid === buys()[0].oid);
  assert.ok(await until(() => sells().length === 1, 10_000), 'the first sell rests');
  fill(coin, (o) => o.oid === buys()[0].oid);
  assert.ok(await until(() => sells().length === 2, 10_000), 'the second sell rests');
  /* Held off by the Guard's own pace until one step has both buys back to send. */
  const held = [];
  venue.answer = async (request) => (held.push(request.orders), { ok: false, state: 'refused', id: null, problems: ['GUARD_RATE'], legs: [], detail: null });
  for (const s of sells()) fill(coin, (o) => o.oid === s.oid);
  const due = (orders) => orders.length === 2 && orders.every((o) => !o.reduceOnly);
  assert.ok(await until(() => held.some(due), 30_000), `two buys due in one step: ${JSON.stringify(held)}`);
  const window = {};
  const spent = useGrids.getState().budget.spent;
  venue.answer = firstEntryOut(coin, window);
  assert.ok(await until(() => window.records !== undefined, 10_000), 'the action went');
  assert.ok(due(window.asked), `asked: the two buys — ${JSON.stringify(window.asked)}`);
  assert.deepEqual(window.went, [1], 'the first buy left out: the second goes as leg 0 — the id first written down for the first');
  /* Signed, not answered: each id names the order that went under it — the page's and this device's own record alike. */
  const named = (records) => Object.fromEntries(Object.entries(records).filter(([cloid]) => cloid.startsWith(window.operation.slice(0, 32))).map(([cloid, r]) => [cloid, [r.side, r.price, r.slot]]));
  const expected = Object.fromEntries(window.went.map((asked, leg) => [legCloid(window.operation, leg), [window.asked[asked].side, window.asked[asked].price, window.asked[asked].slot]]));
  assert.deepEqual(named(window.records), expected, 'the page: every record under the id its order went with — none for the buy left out');
  assert.deepEqual(named(window.kept), expected, 'and what a page opened again now would find');
  /* The answer: the same records, their venue ids; the budget counts two requests, not three. */
  await advance(TICK_MS);
  const g = gridOf(coin);
  for (const [cloid, [side, price]] of Object.entries(expected)) assert.deepEqual([g.orders[cloid]?.side, g.orders[cloid]?.price, g.orders[cloid]?.oid], [side, price, venue.orders.get(cloid).oid], cloid);
  assert.equal(useGrids.getState().budget.spent - spent, 1, 'the order left out never reached Hyperliquid: not counted');
  /* The second buy fills: counted to its own slot — the slot turns to its close. */
  const second = window.asked[window.went[0]];
  const before = g.slots[second.slot].phase;
  fill(coin, (o) => o.cloid === legCloid(window.operation, 0));
  assert.ok(await until(() => gridOf(coin).slots[second.slot].phase !== before, 10_000), `slot ${second.slot} counted its fill: ${JSON.stringify(gridOf(coin).slots)}`);
  assert.equal(gridOf(coin).state, 'running');
});

test('the action of one step, every switch alike: what closes first and never cut for what opens — each order as it was, the same set as before whenever it fits in one action', () => {
  const order = (slot, reduceOnly) => ({ slot, side: reduceOnly ? 'sell' : 'buy', price: 1_900 + slot * 10, size: 0.01, reduceOnly });
  /* A long grid's step as `gridSync` gives it, by slot: twelve buys below, two sells to close above them. */
  const due = [...Array.from({ length: 12 }, (_, i) => order(i, false)), order(12, true), order(13, true)];
  const batch = gridBatch(due);
  assert.equal(batch.length, 10);
  assert.deepEqual(batch.slice(0, 2).map((o) => o.slot), [12, 13], 'both closes go, first');
  assert.ok(batch.every((o) => due.includes(o)), 'each order the very one asked');
  /* By slot alone and cut, as before: both closes would wait for a step of their own behind ten buys. */
  assert.equal(due.slice(0, 10).filter((o) => o.reduceOnly).length, 0);
  /* Ten or fewer: the same orders as by slot — only their places differ. */
  const fits = [order(3, false), order(5, true), order(1, false)];
  assert.deepEqual(new Set(gridBatch(fits)), new Set(fits));
  assert.deepEqual(gridBatch(fits).map((o) => o.slot), [5, 3, 1]);
});
