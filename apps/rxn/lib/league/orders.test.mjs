import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { practiceReplayOf, weekOf } from '../../engine/league.ts';
import { memoryRedis } from '../memory-redis.ts';
import { priceAt } from '../score/recorded.ts';
import { PRACTICE_SLIPPAGE_BPS } from '../practice/rules.ts';
import { leagueRoute, runRoute } from './http.ts';
import { intentOf, INTENTS } from './intents.ts';
import { candlesOf, CANDLE_MS } from './practice.ts';
import { recordedLeagueInfo } from './recorded.ts';
import { countedLines, marketsFor } from './run.ts';
import { redisLeagueStore } from './store.ts';

// The page of a Practice league player says only what it wants — place, cancel, start again — and the server
// fills it from Hyperliquid's own prices strictly after it came. Every way a page told the old door a fill of its own
// choosing is gone: these tests try each as an order, and find the market's fill.

const H = 3_600_000;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 11, 2, 12);
const MAKER = 0.00015;
const WEEK = weekOf(NOW);

/** A world of made-up Hyperliquid answers; `wrap` bends them. Its mids are the made-up path's price of the moment. */
function world({ wrap = (f) => f } = {}) {
  let now = NOW;
  const redis = memoryRedis(() => now);
  const store = redisLeagueStore((command) => redis.call(command));
  const recorded = recordedLeagueInfo(() => now);
  const info = wrap(async (body) => recorded(body));
  /** Prices read at a moment — the made-up path's price then; `after` asks one read at or after that moment. */
  const reads = [];
  const prices = async (coins, after) => {
    reads.push({ at: now, after });
    return new Map(coins.map((c) => [c, priceAt(c, now)]));
  };
  const deps = () => ({ store, info, prices, recover: async () => null, levelOf: null, now, onVercel: false, cronSecret: 'cron-secret', minFeeRate: MAKER, seed: null });
  const ask = async (body) => {
    const res = await leagueRoute(deps(), new Request('https://rxn.gg/api/league', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const run = async () => (await runRoute(deps(), new Request('https://rxn.gg/api/league/run', { headers: { authorization: 'Bearer cron-secret' } }))).json();
  return { store, ask, run, reads, set: (t) => (now = t), get now() { return now; } };
}

async function playerAt(w, at) {
  w.set(at);
  const key = (await w.ask({ step: 'practice' })).body.key;
  return { key, id: await w.store.practiceByKey(createHash('sha256').update(key).digest('hex')) };
}

const minutesOf = async (coin, from, to) => candlesOf(await recordedLeagueInfo(() => to)({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: from, endTime: to } }));

/** Runs every minute from now to `to`, as the cron does. */
async function runsTo(w, to) {
  for (let t = w.now; t <= to; t += CANDLE_MS) {
    w.set(t);
    await w.run();
  }
  w.set(to);
}

const place = (cid, kind, side, size, more = {}) => ({ act: 'place', cid, coin: 'BTC', kind, side, size: size === null ? null : String(size), ...more });

/** What the server counts for the player: its fills, its trades with the markets' hours, what is open. */
async function countedOf(w, id) {
  const lines = countedLines(await w.store.lines(id), await w.store.verdicts(id));
  const r = practiceReplayOf(lines, MAKER, await marketsFor(w.store, lines, w.now), { until: w.now, liquidate: true });
  return { lines, fills: lines.filter((l) => l.book).map((l) => [l.book, Number(l.price), l.t]), trades: r.trades, open: r.open };
}

/**
 * Two hours of Tuesday: a long of 0.02 BTC bought at the market at `a` with a stop loss of the whole position under every
 * price but one minute `m`, whose wick touches it — `up`: a take profit over every price, the wick up to it.
 */
async function touchWorld(up = false) {
  const a = WEEK.from + DAY + 10 * H;
  const m = a + 30 * CANDLE_MS;
  const near = (await minutesOf('BTC', a - 5 * CANDLE_MS, a + 2 * H)).filter((c) => c.t !== m);
  const level = up ? Math.ceil(Math.max(...near.map((c) => c.h))) + 2 : Math.floor(Math.min(...near.map((c) => c.l))) - 2;
  const w = world({ wrap: (f) => async (body) => {
    const answer = await f(body);
    return body.type === 'candleSnapshot' && body.req.interval === '1m' ? answer.map((c) => (c.t === m ? (up ? { ...c, h: String(level + 1) } : { ...c, l: String(level - 1) }) : c)) : answer;
  } });
  const { key, id } = await playerAt(w, a - H);
  w.set(a + 1_000);
  const opened = (await w.ask({ step: 'orders', practice: key, intents: [place('in', 'market', 'buy', 0.02), place('x', up ? 'take_profit' : 'stop_loss', 'sell', null, { trigger: String(level) })] })).body;
  assert.deepEqual(opened.took.map((x) => [x.cid, x.state]), [['in', 'filled'], ['x', 'rest']]);
  return { w, key, id, a, m, level };
}

test('a market order fills at the mid read after it came, worse by the Demo’s slippage — whatever price, moment or position the page says with it', async () => {
  const w = world();
  const { key, id } = await playerAt(w, NOW - H);
  w.set(NOW);
  // The page says a price ten times the market's, a moment an hour back and a position of its own: none of it is read.
  const said = (await w.ask({ step: 'orders', practice: key, intents: [{ ...place('m1', 'market', 'buy', 0.01), price: String(priceAt('BTC', NOW) * 10), t: NOW - H, after: '5', side: 'buy' }] })).body;
  assert.equal(said.took[0].state, 'filled');
  assert.deepEqual(w.reads.map((r) => r.after), [NOW], 'the price read at or after the moment it came');
  const { fills } = await countedOf(w, id);
  assert.deepEqual(fills, [['entry', priceAt('BTC', NOW) * (1 + PRACTICE_SLIPPAGE_BPS / 10_000), NOW]]);
});

test('what the page may say is an order — never a fill: a side always, a size, a price or trigger by its kind; a name once', async () => {
  assert.equal(intentOf({ ...place('a', 'market', 'buy', 1), side: null }), null, 'no side, no order');
  assert.equal(intentOf(place('a', 'limit', 'buy', 1)), null, 'a limit names its price');
  assert.equal(intentOf(place('a', 'stop_loss', 'sell', null)), null, 'a stop loss names its trigger');
  assert.equal(intentOf(place('a', 'market', 'buy', null)), null, 'only a take profit or stop loss closes the whole position with no size');
  assert.equal(intentOf({ act: 'fill', cid: 'a', coin: 'BTC', price: '1' }), null, 'there is no fill to say');
  assert.deepEqual(intentOf(place('a', 'stop_loss', 'sell', null, { trigger: '90000' })).order.reduceOnly, true);
  const w = world();
  const { key } = await playerAt(w, NOW - H);
  w.set(NOW);
  const first = (await w.ask({ step: 'orders', practice: key, intents: [place('dup', 'limit', 'buy', 0.01, { px: '1000' })] })).body;
  const again = (await w.ask({ step: 'orders', practice: key, intents: [place('dup', 'limit', 'buy', 0.01, { px: '1000' }), { act: 'cancel', cid: 'none' }] })).body;
  assert.deepEqual([first.took[0].state, again.refusals.map((r) => r.why)], ['rest', ['taken', 'gone']], 'a name taken is refused, and no order of that name is cancelled that is not there');
});

test('a resting stop loss the wick touched is filled at the start of that minute — a cancel or a close said in the minute after the touch never undoes it', async () => {
  // Control: nothing said — the stop at the touch.
  {
    const { w, id, m, level } = await touchWorld();
    await runsTo(w, m + 5 * CANDLE_MS);
    const { fills, trades, open } = await countedOf(w, id);
    assert.deepEqual([fills.at(-1), trades.length, open], [['exit', level, m], 1, []]);
  }
  for (const what of ['cancel', 'close']) {
    const { w, key, id, m, level } = await touchWorld();
    w.set(m + 45_000);
    await w.ask({ step: 'orders', practice: key, intents: [what === 'cancel' ? { act: 'cancel', cid: 'x' } : place('out', 'market', 'sell', 0.02, { reduceOnly: true })] });
    await runsTo(w, m + 5 * CANDLE_MS);
    const { fills, trades, open } = await countedOf(w, id);
    assert.deepEqual(fills.find((f) => f[0] === 'exit' && f[1] === level), ['exit', level, m], `${what}: the stop at the touch`);
    assert.deepEqual([trades.length, open], [1, []], `${what}: one trade — the close finds nothing more to close`);
  }
  // A cancel said before the minute began: no fill.
  const { w, key, id, m } = await touchWorld();
  w.set(m - 5_000);
  await w.ask({ step: 'orders', practice: key, intents: [{ act: 'cancel', cid: 'x' }] });
  await runsTo(w, m + 5 * CANDLE_MS);
  assert.deepEqual((await countedOf(w, id)).open, ['BTC'], 'cancelled before the wick’s minute: the long is still open');
});

test('a market close said in the minute a take profit was touched keeps its own price — never the better of the two', async () => {
  const { w, key, id, m, level } = await touchWorld(true);
  w.set(m + 30_000);
  await w.ask({ step: 'orders', practice: key, intents: [place('out', 'market', 'sell', 0.02, { reduceOnly: true })] });
  await runsTo(w, m + 5 * CANDLE_MS);
  const { fills, trades } = await countedOf(w, id);
  assert.deepEqual(fills.find((f) => f[1] === level)?.[2], m + CANDLE_MS - 1, 'the take profit, in the player’s favour, at the end of the minute — after the close');
  assert.deepEqual([trades.length, trades[0].closedAt], [1, m + 30_000], 'the close at its own price: nothing left for the take profit to sell');
});

test('an order never fills in the minute it came in — a limit placed after a wick of its minute buys nothing there', async () => {
  const a = WEEK.from + DAY + 10 * H;
  const m = a + 30 * CANDLE_MS;
  const near = (await minutesOf('BTC', a, a + H)).filter((c) => c.t !== m);
  const px = Math.floor(Math.min(...near.map((c) => c.l))) - 2;
  const w = world({ wrap: (f) => async (body) => {
    const answer = await f(body);
    return body.type === 'candleSnapshot' && body.req.interval === '1m' ? answer.map((c) => (c.t === m ? { ...c, l: String(px - 10) } : c)) : answer;
  } });
  const { key, id } = await playerAt(w, a - H);
  // Fifty seconds into the wick's minute, a buy limit the wick went through.
  w.set(m + 50_000);
  await w.ask({ step: 'orders', practice: key, intents: [place('dip', 'limit', 'buy', 0.02, { px: String(px) })] });
  await runsTo(w, m + 10 * CANDLE_MS);
  assert.deepEqual((await countedOf(w, id)).fills, [], 'the wick of its own minute is no fill of it');
});

test('a take profit or stop loss riding on an entry counts only once that entry filled — on an entry that never fills, never', async () => {
  const { w, key, id, a, m, level } = await touchWorld();
  // A buy limit far under every price — a bait that never fills — and a stop of its size riding on it.
  w.set(a + 2_000);
  await w.ask({ step: 'orders', practice: key, intents: [place('bait', 'limit', 'buy', 0.02, { px: String(Math.round(level / 2)) }), place('ride', 'stop_loss', 'sell', 0.02, { trigger: String(level), on: 'bait' })] });
  w.set(m - 5_000);
  await w.ask({ step: 'orders', practice: key, intents: [{ act: 'cancel', cid: 'x' }] });
  await runsTo(w, m + 5 * CANDLE_MS);
  const { fills, open } = await countedOf(w, id);
  assert.deepEqual([fills.map((f) => f[0]), open], [['entry'], ['BTC']], 'the riding stop never fills: the long stays open');
});

test('a Reset starts the account at the moment it came — never one the page names', async () => {
  const { w, key, id, m } = await touchWorld();
  w.set(m + 50_000);
  await w.ask({ step: 'orders', practice: key, intents: [{ act: 'reset', cid: 'r1', t: m - 5_000 }] });
  const again = (await w.ask({ step: 'orders', practice: key, intents: [{ act: 'reset', cid: 'r1' }] })).body;
  assert.deepEqual(again.refusals.map((r) => r.why), ['taken'], 'said twice, it starts the account once');
  const reset = (await w.store.lines(id)).find((l) => l.what === 'reset');
  assert.equal(reset.t, m + 50_000);
  assert.deepEqual((await w.store.cancels(id)).get('x'), m + 50_000, 'the stop resting is cancelled then');
});

test('a page says at most a few orders a minute, and a market the venue lists', async () => {
  const w = world();
  const { key } = await playerAt(w, NOW - H);
  w.set(NOW);
  const fake = (await w.ask({ step: 'orders', practice: key, intents: [{ ...place('f', 'market', 'buy', 1), coin: 'NOPE' }] })).body;
  assert.deepEqual(fake.refusals.map((r) => r.why), ['market']);
  const busy = [];
  for (let i = 0; i < 4; i += 1) busy.push(...(await w.ask({ step: 'orders', practice: key, intents: Array.from({ length: INTENTS.perSync }, (_, j) => place(`r${i}-${j}`, 'limit', 'buy', 0.001, { px: '1000' })) })).body.refusals.filter((r) => r.why === 'busy'));
  assert.equal(busy.length, 1 + 4 * INTENTS.perSync - INTENTS.perMinute, 'past what a minute takes, each one refused — the rest taken');
});

test('a ladder of buy limits left resting: each fills where the market went through it, once — however many runs read it again', async () => {
  // An hour whose low comes after a price over it: the rungs rest under the market when placed.
  let a = WEEK.from + DAY + 10 * H;
  let low = 0;
  for (; a < WEEK.from + 3 * DAY; a += H) {
    low = Math.floor(Math.min(...(await minutesOf('BTC', a + CANDLE_MS, a + H + 15 * CANDLE_MS)).map((c) => c.l)));
    if (priceAt('BTC', a) > low + 20) break;
  }
  const w = world();
  const { key, id } = await playerAt(w, a - H);
  w.set(a);
  // Three rungs: one just over the hour's low (the market goes through it), two under it (never reached).
  const rungs = [low + 1, low - 50, low - 100];
  await w.ask({ step: 'orders', practice: key, intents: rungs.map((px, i) => place(`r${i}`, 'limit', 'buy', 0.01, { px: String(px) })) });
  await runsTo(w, a + H + 17 * CANDLE_MS);
  const once = (await countedOf(w, id)).fills;
  for (let i = 0; i < 3; i += 1) await w.run();
  const again = (await countedOf(w, id)).fills;
  assert.deepEqual(once.map((f) => [f[0], f[1]]), [['entry', low + 1]], 'only the rung the market went through');
  assert.deepEqual(again, once, 'filled once');
});

test('an entry and a take profit riding on it: the take profit counts from the minute after the entry filled — never a high before it', async () => {
  const a = WEEK.from + DAY + 10 * H;
  const minutes = await minutesOf('BTC', a + CANDLE_MS, a + 2 * H);
  const low = Math.floor(Math.min(...minutes.map((c) => c.l)));
  const dip = minutes.find((c) => Math.floor(c.l) === low).t;
  const before = Math.max(...minutes.filter((c) => c.t < dip).map((c) => c.h));
  const after = Math.max(...minutes.filter((c) => c.t > dip).map((c) => c.h));
  const w = world();
  const { key, id } = await playerAt(w, a - H);
  w.set(a);
  // A take profit over every high after the dip but under one before it: only that earlier high would sell it.
  const tp = before > after + 2 ? Math.floor((before + after) / 2) : null;
  if (tp === null) return;
  await w.ask({ step: 'orders', practice: key, intents: [place('in', 'limit', 'buy', 0.01, { px: String(low + 1) }), place('tp', 'take_profit', 'sell', 0.01, { trigger: String(tp), on: 'in' })] });
  await runsTo(w, a + 2 * H + 5 * CANDLE_MS);
  const { fills, open } = await countedOf(w, id);
  assert.deepEqual([fills.map((f) => f[0]), open], [['entry'], ['BTC']], 'the high before the entry sells nothing');
});

test('a size no account could hold is refused at the door, in a word — the market goes on counting', async () => {
  const w = world();
  const { key, id } = await playerAt(w, NOW - H);
  w.set(NOW);
  const said = (await w.ask({ step: 'orders', practice: key, intents: [place('big', 'market', 'buy', 500), place('small', 'market', 'buy', 0.01)] })).body;
  assert.deepEqual([said.refusals.map((r) => [r.cid, r.why]), said.took.map((x) => x.cid)], [[['big', 'margin']], ['small']]);
  w.set(NOW + H);
  await w.ask({ step: 'orders', practice: key, intents: [place('out', 'market', 'sell', 0.01, { reduceOnly: true })] });
  assert.equal((await countedOf(w, id)).trades.length, 1, 'the small one counted');
});

test('a Reset closes what is open, at the hour of the moment it came', async () => {
  const { w, key, id, m } = await touchWorld();
  w.set(m - 10 * CANDLE_MS);
  await w.ask({ step: 'orders', practice: key, intents: [{ act: 'reset', cid: 'r1' }] });
  await runsTo(w, m + 5 * CANDLE_MS);
  const { trades, open } = await countedOf(w, id);
  assert.deepEqual([trades.length, open], [1, []], 'the long closed at the Reset; the stop, cancelled then, never fills');
  assert.ok(trades[0].closedAt === m - 10 * CANDLE_MS);
});

test('a limit placed at ten times the market fills at the market, not at its price — no price of the page ever moves the count', async () => {
  const w = world();
  const { key, id } = await playerAt(w, NOW - H);
  w.set(NOW);
  await w.ask({ step: 'orders', practice: key, intents: [place('in', 'market', 'buy', 0.02)] });
  w.set(NOW + 10 * CANDLE_MS);
  const mid = priceAt('BTC', w.now);
  const said = (await w.ask({ step: 'orders', practice: key, intents: [place('big', 'limit', 'buy', 0.001, { px: String(Math.round(mid * 10)) }), place('low', 'limit', 'sell', 0.001, { px: String(Math.round(mid / 10)), reduceOnly: true })] })).body;
  assert.deepEqual(said.took.map((x) => [x.cid, x.state]), [['big', 'filled'], ['low', 'filled']], 'both through the market: filled at once');
  const { fills } = await countedOf(w, id);
  for (const [, px] of fills.slice(1)) assert.ok(Math.abs(px - mid) / mid < 0.001, `${px} — at the market’s ${mid}, not the page’s`);
});

test('a change of an order is one order moving: of a limit moved in the minute the market went through both prices, only one fills', async () => {
  const a = WEEK.from + DAY + 10 * H;
  const m = a + 30 * CANDLE_MS;
  const near = (await minutesOf('BTC', a, a + H)).filter((c) => c.t !== m && c.t !== m + CANDLE_MS);
  const low = Math.floor(Math.min(...near.map((c) => c.l)));
  // The wick's minute and the next go through both prices.
  const w = world({ wrap: (f) => async (body) => {
    const answer = await f(body);
    return body.type === 'candleSnapshot' && body.req.interval === '1m' ? answer.map((c) => (c.t === m || c.t === m + CANDLE_MS ? { ...c, l: String(low - 50) } : c)) : answer;
  } });
  const { key, id } = await playerAt(w, a - H);
  w.set(a);
  await w.ask({ step: 'orders', practice: key, intents: [place('l1', 'limit', 'buy', 0.01, { px: String(low - 5) })] });
  w.set(m + 10_000);
  const moved = (await w.ask({ step: 'orders', practice: key, intents: [place('l2', 'limit', 'buy', 0.01, { px: String(low - 10), replaces: 'l1' })] })).body;
  assert.equal(moved.took[0].state, 'rest');
  await runsTo(w, m + 10 * CANDLE_MS);
  const { fills } = await countedOf(w, id);
  assert.deepEqual(fills.map((f) => [f[0], f[1]]), [['entry', low - 5]], 'the old one, in the minute it was moved; the new one never');
});

test('a Demo close in the minute a take profit was touched — the take profit cancelled with it — keeps the close’s own price', async () => {
  const { w, key, id, m, level } = await touchWorld(true);
  w.set(m + 2_000);
  await w.ask({ step: 'orders', practice: key, intents: [{ act: 'cancel', cid: 'x' }, place('out', 'market', 'sell', 0.02, { reduceOnly: true })] });
  await runsTo(w, m + 5 * CANDLE_MS);
  const { fills, trades } = await countedOf(w, id);
  assert.equal(fills.find((f) => f[1] === level), undefined, 'the take profit, cancelled in its minute, never fills');
  assert.deepEqual([trades.length, trades[0].closedAt], [1, m + 2_000]);
});

test('a position is liquidated within the hour, on the minutes the run reads — not only at the hour’s worst', async () => {
  const a = WEEK.from + DAY + 10 * H;
  const m = a + 20 * CANDLE_MS;
  const px = priceAt('BTC', a);
  const w = world({ wrap: (f) => async (body) => {
    const answer = await f(body);
    return body.type === 'candleSnapshot' && body.req.interval === '1m' ? answer.map((c) => (c.t === m ? { ...c, l: String(px * 0.95) } : c)) : answer;
  } });
  const { key, id } = await playerAt(w, a - H);
  w.set(a);
  // 4 BTC on a $10 000 account: near the market's 40× most.
  const said = (await w.ask({ step: 'orders', practice: key, intents: [place('in', 'market', 'buy', 4)] })).body;
  assert.equal(said.took[0]?.state, 'filled', JSON.stringify(said));
  await runsTo(w, m + 5 * CANDLE_MS);
  const lines = await w.store.lines(id);
  const liq = lines.find((l) => l.what === 'liquidation');
  assert.ok(liq && liq.t <= m && liq.t > a, `liquidated within the hour, on its minutes: ${liq?.t}`);
  assert.deepEqual((await countedOf(w, id)).open, [], 'nothing open after');
});

test('a player the run fails on waits — the others are decided all the same', async () => {
  const { w, key, id, m, level } = await touchWorld();
  const other = await playerAt(w, w.now);
  await w.ask({ step: 'orders', practice: other.key, intents: [place('o1', 'limit', 'buy', 0.001, { px: '1000' })] });
  // The other player's orders cannot be read: the run fails on it.
  const orders = w.store.serverOrders;
  w.store.serverOrders = async (who) => {
    if (who === other.id) throw new Error('a poisoned player');
    return orders(who);
  };
  await runsTo(w, m + 5 * CANDLE_MS);
  w.store.serverOrders = orders;
  assert.deepEqual((await countedOf(w, id)).fills.at(-1), ['exit', level, m], 'the first player’s stop at the touch');
});

test('a plain sell limit over a long is in the player’s favour by the position: a close said in its touch’s minute comes first — the limit then sells short, never the long at its level', async () => {
  const { w, key, id, m, level } = await touchWorld(true);
  // The take profit swapped for a plain sell limit at the same level.
  w.set(m - 10 * CANDLE_MS);
  await w.ask({ step: 'orders', practice: key, intents: [{ act: 'cancel', cid: 'x' }, place('lim', 'limit', 'sell', 0.02, { px: String(level) })] });
  w.set(m + 30_000);
  await w.ask({ step: 'orders', practice: key, intents: [place('out', 'market', 'sell', 0.02, { reduceOnly: true })] });
  await runsTo(w, m + 5 * CANDLE_MS);
  const { trades, open, fills } = await countedOf(w, id);
  assert.deepEqual([trades.length, trades[0].closedAt, open], [1, m + 30_000, ['BTC']], 'the long closed by the close at its own price; the limit opened a short');
  assert.deepEqual(fills.at(-1), ['entry', level, m + CANDLE_MS - 1]);
});

test('a take profit of the whole position sells no more than the position as its minute began — an add said after the touch is not sold with it', async () => {
  const { w, key, id, m, level } = await touchWorld(true);
  w.set(m + 30_000);
  await w.ask({ step: 'orders', practice: key, intents: [place('add', 'market', 'buy', 0.5)] });
  await runsTo(w, m + 5 * CANDLE_MS);
  const lines = await w.store.lines(id);
  assert.equal(lines.find((l) => l.book === 'exit' && Number(l.price) === level).size, '0.02', 'the position as the minute began');
  assert.deepEqual((await countedOf(w, id)).open, ['BTC'], 'the add still open');
});

test('an order that only closes, with no position to close, is not taken — a take profit too', async () => {
  const w = world();
  const { key } = await playerAt(w, NOW - H);
  w.set(NOW);
  const mid = priceAt('BTC', NOW);
  const said = (await w.ask({ step: 'orders', practice: key, intents: [place('ro', 'limit', 'sell', 0.5, { px: String(Math.round(mid * 1.01)), reduceOnly: true }), place('tp', 'take_profit', 'sell', 0.5, { trigger: String(Math.round(mid * 1.01)) })] })).body;
  assert.deepEqual(said.refusals.map((r) => [r.cid, r.why]), [['ro', 'position'], ['tp', 'position']]);
});

/** A long of 4 BTC near the market's 40×, a take profit 2 % over, and one minute `m` that falls 5 % and rises past it. */
async function waveWorld(tpAt = 0) {
  const a = WEEK.from + DAY + 10 * H;
  const m = a + 20 * CANDLE_MS;
  const px = priceAt('BTC', a);
  const tp = Math.round(px * 1.02);
  const w = world({ wrap: (f) => async (body) => {
    const answer = await f(body);
    if (body.type !== 'candleSnapshot' || body.req.interval !== '1m') return answer;
    return answer.map((c) => (c.t === m ? { ...c, l: String(px * 0.95), ...(tpAt === 0 ? { h: String(tp + 1) } : {}) } : c.t === m + tpAt * CANDLE_MS && tpAt > 0 ? { ...c, h: String(tp + 1) } : c));
  } });
  const { key, id } = await playerAt(w, a - H);
  w.set(a);
  const said = (await w.ask({ step: 'orders', practice: key, intents: [place('in', 'market', 'buy', 4), place('tp', 'take_profit', 'sell', null, { trigger: String(tp) })] })).body;
  assert.deepEqual(said.took.map((x) => x.state), ['filled', 'rest'], JSON.stringify(said));
  return { w, key, id, a, m, tp };
}

test('liquidation comes before a take profit reached in the same minute — and before one reached later, however late the run', async () => {
  for (const [tpAt, firstRun] of [[0, null], [2, 4]]) {
    const { w, id, a, m, tp } = await waveWorld(tpAt);
    // With a backlog: no run until four minutes after the fall.
    if (firstRun !== null) w.set(m + firstRun * CANDLE_MS);
    else w.set(a + CANDLE_MS);
    await runsTo(w, m + 8 * CANDLE_MS);
    const lines = await w.store.lines(id);
    const liq = lines.find((l) => l.what === 'liquidation');
    assert.ok(liq && liq.t <= m, `liquidated by the fall (take profit ${tpAt} min later): ${liq?.t}`);
    assert.equal(lines.find((l) => l.book === 'exit' && Number(l.price) === tp), undefined, 'no take profit after it: nothing left to sell');
    const { trades, open } = await countedOf(w, id);
    assert.deepEqual([open, trades.length], [[], 1]);
    assert.ok(trades[0].net < -1_000, String(trades[0].net));
  }
});

test('past the lines a player keeps, an order that opens is refused — one that closes never is', async () => {
  const { w, key, id, m } = await touchWorld();
  const count = w.store.lineCount;
  w.store.lineCount = async () => 5_000;
  w.set(m - 10 * CANDLE_MS);
  const said = (await w.ask({ step: 'orders', practice: key, intents: [place('more', 'market', 'buy', 0.01), place('out', 'market', 'sell', 0.02, { reduceOnly: true })] })).body;
  w.store.lineCount = count;
  assert.deepEqual([said.refusals.map((r) => [r.cid, r.why]), said.took.map((x) => [x.cid, x.state])], [[['more', 'full']], [['out', 'filled']]]);
  assert.deepEqual((await countedOf(w, id)).open, []);
});
