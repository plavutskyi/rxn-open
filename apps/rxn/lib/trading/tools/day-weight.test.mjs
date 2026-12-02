/**
 * What the day limit's look and read weigh: with a loss limit set, a chase's
 * step every second and a grid at its limit every two seconds ask the day before they send — on a page that trades 8 and
 * 16 HIP-3 dexes. Weighed as Hyperliquid weighs them (`lib/reads/hl.ts` `weightOf`, and one more for each 20 rows of a
 * list), together with the page's own tick — its rules read from `store.ts`: every five seconds Hyperliquid's own dex and
 * its open orders, a dex holding nothing once in half a minute (`IDLE_DEX_EVERY_MS`). The project's rule: at most 600 a
 * minute, half of Hyperliquid's 1 200. Before this change the look alone read every dex at every check: 1 080 and 2 040 a
 * minute for the chase on 8 and 16 dexes, 540 and 1 020 for the grid. Without a page (an agent through MCP) the look reads
 * itself; a look that fails never makes the day read on every step.
 *
 * And a chase filling in parts every second, on BTC and on a HIP-3 market, up to 2 500 fills that day, with Hyperliquid's actions (a chase's move, a
 * cancel and an order, 40 a minute) and the page's list of markets (`metaAndAssetCtxs` on 11 dexes, once in five minutes):
 * the page as it opens, its tick, its fills — the day limit's own read taken as the page's, and the page's as the day's —
 * minute by minute, with the day limit and without it. The day reads what moved at a chase's step once in ten seconds
 * (`DAY_MOVED_MS`; at five the minute of the markets came to 1 184); as the page opens, only the part of the day before the
 * page's newest 2 000 (`endTime`) and what came after them; whole from midnight once in five minutes, never in the minute of
 * the markets. Every minute after the page's first within a twentieth under Hyperliquid's 1 200; the page's first is the
 * page's own — its markets and its 2 000 fills — over 1 200 at 2 500 fills on HIP-3 without the limit too.
 *
 * Not here: the grid's own reads (its fills, its funding) — its before the day limit and with it alike.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createTradeTools } from './tools.ts';
import { DAY_LOOK_WEIGHT } from './day.ts';
import { MOVE_EVERY_MS } from '../algo/chase.ts';
import { fillsOfRead, readNewFills } from '../account.ts';
import { dexOfCoin } from '../../../engine/dexes.ts';

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
/* 15 Jan 2027, 08:00 UTC; the device's day is UTC's: it began at 00:00. */
const START = 1_800_000_000_000;
const MIDNIGHT = START - 8 * 3_600_000;
const MINUTE = 60_000;
const RULE = 600;

const constant = (file, name) => Number(new RegExp(`const ${name} = ([\\d_]+);`).exec(readFileSync(new URL(file, import.meta.url), 'utf8'))[1].replaceAll('_', ''));
const PAGE_TICK_MS = constant('../store.ts', 'TICK_MS');
const IDLE_DEX_EVERY_MS = constant('../store.ts', 'IDLE_DEX_EVERY_MS');
const FILLS_RETRY_MS = constant('../store.ts', 'FILLS_RETRY_MS');
const STATUS_EVERY_MS = constant('../algo/store.ts', 'STATUS_EVERY_MS');
const BUDGET_EVERY_MS = constant('../algo/store.ts', 'BUDGET_EVERY_MS');
const GRID_TICK_MS = constant('../algo/grid-store.ts', 'TICK_MS');
const VIEW_EVERY_MS = constant('../../../components/trading/ticket/day.tsx', 'READ_EVERY_MS');

/* Hyperliquid's weights as the server's reader keeps them (`lib/reads/hl.ts` `weightOf`) — read as text: a trading module
   never imports the server's reads (`tests/door.test.mjs`). An account, a book, an order's status weigh 2; a list 20, and
   one more for each 20 of its rows. */
const HL = readFileSync(new URL('../../reads/hl.ts', import.meta.url), 'utf8');
const LIGHT = /if \(((?:type === '\w+'(?: \|\| )?)+)\) return 2;/.exec(HL)[1].match(/'\w+'/g).map((t) => t.slice(1, -1));
const LIST_ROWS = Object.keys(JSON.parse(/const LIST_ROWS[^=]*= (\{[^}]*\})/.exec(HL)[1].replace(/(\w+):/g, '"$1":')));
const weighed = (body, answer) => (LIGHT.includes(body.type) ? 2 : 20) + (LIST_ROWS.includes(body.type) && Array.isArray(answer) ? Math.floor(answer.length / 20) : 0);

const MARKETS = [{ asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, mark: 100_000, mid: 100_000, oracle: 100_000, funding: 0, openInterest: 0, prevDay: 100_000, dayVolume: 0 }];
const btc = (szi) => ({ position: { coin: 'BTC', szi: String(szi), entryPx: '100000', positionValue: String(Math.abs(szi) * 100_000), unrealizedPnl: '0', liquidationPx: null, marginUsed: '20', leverage: { type: 'isolated', value: 5 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } });
const fill = (oid, time, closedPnl) => ({ coin: 'BTC', px: '100000', sz: '0.001', side: 'A', time, dir: 'Close Long', fee: '0.05', builderFee: '0.02', feeToken: 'USDC', closedPnl: String(closedPnl), startPosition: '0.001', hash: `0x${oid}`, oid, tid: oid * 10 });

/** A Hyperliquid listing `count` HIP-3 dexes, the account holding BTC on its own dex and nothing on them; every read weighed, by who asked. */
function venue(count, { lost = -10, looksFail = false } = {}) {
  const names = Array.from({ length: count }, (_, i) => `dex${i + 1}`);
  const weight = { page: 0, look: 0, day: 0, other: 0 };
  const reads = { userFillsByTime: 0 };
  let clock = START;
  let oid = 1_000;
  const answer = (body) => {
    switch (body.type) {
      case 'perpDexs':
        return [null, ...names.map((name) => ({ name, fullName: name, deployer: '0x8888888888888888888888888888888888888888', oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [], assetToFundingMultiplier: [] }))];
      case 'clearinghouseState':
        if (looksFail) return null;
        return { marginSummary: { accountValue: '1000' }, crossMarginSummary: { accountValue: '1000' }, crossMaintenanceMarginUsed: '0', withdrawable: '1000', assetPositions: body.dex ? [] : [btc(0.002)], time: clock };
      case 'frontendOpenOrders':
        return [];
      case 'userFillsByTime':
        reads.userFillsByTime += 1;
        return [fill(1, MIDNIGHT + 60_000, lost)].filter((f) => f.time >= body.startTime);
      case 'userFunding':
        return [];
      case 'orderStatus':
        return { status: 'unknownOid' };
      case 'userAbstraction':
        return 'default';
      default:
        return null;
    }
  };
  const as = (who) => async (body) => {
    const a = answer(body);
    const kind = who === 'tools' ? (body.type === 'clearinghouseState' || body.type === 'perpDexs' ? 'look' : body.type === 'userFillsByTime' || body.type === 'userFunding' ? 'day' : 'other') : who;
    weight[kind] += weighed(body, a);
    return a;
  };
  const io = {
    user: USER,
    async sign(_action, expiresAfter) {
      return { nonce: clock, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      return { status: 'ok', response: { type: 'order', data: { statuses: body.action.orders.map((o) => ({ resting: { oid: ++oid, cloid: o.c } })) } } };
    },
    info: as('tools'),
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  /* The page: its accounts by dex as its tick last read them, and when — what `store.ts` hands the tools (`daySeen`). */
  const page = { at: 0, accounts: {}, idleAt: new Map() };
  const pageInfo = as('page');
  const pageTick = async () => {
    const main = await pageInfo({ type: 'clearinghouseState', user: USER });
    await pageInfo({ type: 'frontendOpenOrders', user: USER });
    page.accounts[''] = { positions: main.assetPositions.map((p) => ({ coin: p.position.coin, size: Number(p.position.szi) })) };
    for (const dex of names) {
      if (clock - (page.idleAt.get(dex) ?? -Infinity) < IDLE_DEX_EVERY_MS) continue;
      await pageInfo({ type: 'clearinghouseState', user: USER, dex });
      page.idleAt.set(dex, clock);
      page.accounts[dex] = { positions: [] };
    }
    page.at = clock;
  };
  const seen = () => ({ at: page.at, held: Object.entries(page.accounts).map(([dex, a]) => ({ dex, key: a.positions.filter((p) => p.size !== 0).map((p) => `${p.coin}:${p.size}`).join('|') })) });
  return { io, names, weight, reads, pageTick, seen, tick: (ms) => (clock += ms), now: () => clock };
}

const toolsOn = (v, { paged = true } = {}) =>
  createTradeTools({
    io: v.io,
    builder: () => ({ address: BUILDER, approvedTenths: 50 }),
    rates: () => ({ taker: 0.00045, maker: 0.00015 }),
    dayLimit: () => ({ lossUsd: 30, volumeUsd: null, leverage: null }),
    dayOffset: () => 0,
    dexes: () => v.names,
    /* The page's list of markets is its own (read once in five minutes): the tools read none of it here. */
    reads: { markets: async () => MARKETS },
    ...(paged ? { daySeen: v.seen } : {}),
  });

/** One minute: the page's tick every five seconds, and `step` every `every` ms. */
async function minute(v, every, step) {
  const events = [];
  for (let t = 0; t < MINUTE; t += PAGE_TICK_MS) events.push({ t, run: v.pageTick, order: 0 });
  for (let t = 0; t < MINUTE; t += every) events.push({ t, run: step, order: 1 });
  events.sort((a, b) => a.t - b.t || a.order - b.order);
  for (const e of events) {
    v.tick(START + e.t - v.now());
    await e.run();
  }
}

for (const count of [8, 16]) {
  test(`a chase’s step every second on a page trading ${count} HIP-3 dexes: the day’s look reads nothing the page does not, and the minute stays within ${RULE}`, async () => {
    const v = venue(count);
    const t = toolsOn(v);
    let asked = 0;
    await minute(v, MOVE_EVERY_MS, async () => {
      const outcome = await t.algoOrder({ coin: 'BTC', side: 'long', size: '0.001', price: '99000', tif: 'Alo', reduceOnly: false });
      /* Past the day's check every step: the engine's own pace of orders (`GUARD_RATE`) may hold one back after it. */
      if (!outcome.problems.some((p) => p.startsWith('DAY_'))) asked += 1;
    });
    assert.equal(asked, MINUTE / MOVE_EVERY_MS, 'every step passed the day: $10.05 lost of $30');
    /* The tools read the venue's list of dexes once (20) and no account: every dex is one the page reads. */
    assert.ok(v.weight.look <= 20, `the look: ${v.weight.look}`);
    const total = v.weight.page + v.weight.look + v.weight.day;
    assert.ok(total <= RULE, `page ${v.weight.page} + look ${v.weight.look} + day ${v.weight.day} = ${total} a minute`);
  });

  test(`a grid at its limit asking every ${GRID_TICK_MS / 1_000} s on a page trading ${count} HIP-3 dexes: refused every time, and the minute stays within ${RULE}`, async () => {
    const v = venue(count, { lost: -50 });
    const t = toolsOn(v);
    const said = new Set();
    /* The grid asks as `grid-store.ts` does: its first batch as the person's «Start grid», every one after it an algorithm's step (`paced`). */
    let asks = 0;
    await minute(v, GRID_TICK_MS, async () => said.add((await t.dayCheck({ opens: true, valueUsd: 20 }, undefined, (asks += 1) > 1)).problem));
    assert.deepEqual([...said], ['DAY_LOSS']);
    assert.ok(v.weight.look <= 20, `the look: ${v.weight.look}`);
    const total = v.weight.page + v.weight.look + v.weight.day;
    assert.ok(total <= RULE, `page ${v.weight.page} + look ${v.weight.look} + day ${v.weight.day} = ${total} a minute`);
  });

  test(`without a page (an agent through MCP), a check every second over ${count} HIP-3 dexes: the look spends at most ${DAY_LOOK_WEIGHT} a minute on the dexes holding positions, and every dex once in half a minute`, async () => {
    const v = venue(count);
    const t = toolsOn(v, { paged: false });
    for (let s = 0; s < MINUTE / 1_000; s++) {
      await t.dayCheck({ opens: true, valueUsd: 100 });
      v.tick(1_000);
    }
    /* The venue's list (20 once); every dex at 0 and at 30 s — Hyperliquid's own and `count` more, 2 each; Hyperliquid's own, which holds BTC, once a second between. */
    const every = 2 * (count + 1);
    assert.ok(v.weight.look <= 20 + 2 * every + DAY_LOOK_WEIGHT, `the look: ${v.weight.look}`);
    assert.ok(v.weight.look + v.weight.day <= RULE, `look ${v.weight.look} + day ${v.weight.day}`);
  });
}

/* Hyperliquid's 1 200 a minute on an address, and the room kept under it (a twentieth). */
const HYPERLIQUID = 1_200;
const HEADROOM = 1_140;
/* Eleven minutes: the page's list of markets at the first, the sixth and the eleventh; the day read whole from midnight at the first and once in five minutes, never in a minute of the markets. */
const MINUTES = 11;
const QUIET_MS = 60_000;
/* `5 * 60_000` as `store.ts` writes it. */
const MARKETS_EVERY_MS = /const MARKETS_EVERY_MS = ([^;]+);/.exec(readFileSync(new URL('../store.ts', import.meta.url), 'utf8'))[1].split('*').reduce((p, n) => p * Number(n.trim().replaceAll('_', '')), 1);
const ALGO_OPENS_PER_MINUTE = constant('../algo/store.ts', 'ALGO_OPENS_PER_MINUTE');
const TSLA = { asset: 110_000, coin: 'xyz:TSLA', szDecimals: 3, maxLeverage: 10, mark: 400, mid: 400, oracle: 400, funding: 0, openInterest: 0, prevDay: 400, dayVolume: 0 };
const tsla = (szi) => ({ position: { ...btc(szi).position, coin: 'xyz:TSLA', entryPx: '400', positionValue: String(Math.abs(szi) * 400) } });

/**
 * A chase filling in parts every second on `coin` — Hyperliquid's BTC or XYZ's TSLA — on a page trading 10 HIP-3 dexes,
 * `history` fills earlier that day; with the day limit or without it (`limit`). The page as `store.ts` keeps it: as it
 * opens, the list of markets — `metaAndAssetCtxs` on every dex, again once in five minutes — and its newest 2 000 fills
 * whole (`userFills`); every five seconds its own dex and its orders, a HIP-3 dex holding a position and its orders too,
 * an idle one once in half a minute; what is held changed — the day is told (`dayForget`) and the page's fills are due:
 * the day limit's own read taken as the page's when newer (`dayFillsRead`), the page waiting for it while an algorithm
 * paces the day (`dayPacing`), and its own read on from its newest once in `FILLS_RETRY_MS` otherwise. The chase as
 * `algo/store.ts` keeps it: its order's status every `STATUS_EVERY_MS` — a part filled since, a fill of its own told
 * (`dayFilled`) — the address's budget every `BUDGET_EVERY_MS`, and a move — a cancel and a post-only order through
 * `algoOrder`, Hyperliquid's actions weighing 1 each — every three seconds: `ALGO_OPENS_PER_MINUTE` a minute.
 */
function partsVenue(history, coin, limit) {
  const names = ['xyz', ...Array.from({ length: 9 }, (_, i) => `dex${i + 2}`)];
  const chased = dexOfCoin(coin);
  const weight = { page: 0, markets: 0, pageFills: 0, look: 0, day: 0, chase: 0, exchange: 0 };
  const reads = { userFillsByTime: [], userFills: 0, markets: [] };
  let clock = START;
  let oid = 1_000;
  let held = 2;
  /* The day so far — `history` closed fills since midnight — and the chase's parts as they fill. */
  const fills = Array.from({ length: history }, (_, i) => fill(10 + i, MIDNIGHT + 60_000 + i * 1_000, i === 0 ? -10 : 0));
  const positions = (dex) => (dex !== chased ? [] : coin === 'BTC' ? [btc(held / 1_000)] : [tsla(held)]);
  const answer = (body) => {
    switch (body.type) {
      case 'perpDexs':
        return [null, ...names.map((name) => ({ name, fullName: name, deployer: '0x8888888888888888888888888888888888888888', oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [], assetToFundingMultiplier: [] }))];
      case 'metaAndAssetCtxs':
        return [];
      case 'clearinghouseState':
        return { marginSummary: { accountValue: '1000' }, crossMarginSummary: { accountValue: '1000' }, crossMaintenanceMarginUsed: '0', withdrawable: '1000', assetPositions: positions(body.dex ?? ''), time: clock };
      case 'frontendOpenOrders':
        return [];
      case 'userFillsByTime': {
        const rows = fills.filter((f) => f.time >= body.startTime && (body.endTime === undefined || f.time <= body.endTime)).slice(0, 2_000);
        reads.userFillsByTime.push({ from: body.startTime, until: body.endTime ?? null, at: clock, weight: weighed(body, rows) });
        return rows;
      }
      case 'userFills':
        reads.userFills += 1;
        return fills.slice(-2_000).reverse();
      case 'userFunding':
        return [];
      case 'orderStatus':
        return { status: 'order', order: { status: 'open', order: { oid: body.oid, coin, side: 'B', limitPx: '99000', sz: '1', origSz: '100', timestamp: clock } } };
      case 'userRateLimit':
        return { cumVlm: '1000000', nRequestsUsed: 100, nRequestsCap: 1_010_000 };
      default:
        return null;
    }
  };
  const as = (kind) => async (body) => {
    const a = answer(body);
    weight[kind(body)] += weighed(body, a);
    return a;
  };
  const toolsKind = (body) => (body.type === 'clearinghouseState' || body.type === 'perpDexs' ? 'look' : body.type === 'userFillsByTime' || body.type === 'userFunding' ? 'day' : 'chase');
  const io = {
    user: USER,
    async sign(_action, expiresAfter) {
      return { nonce: clock, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      weight.exchange += 1;
      return { status: 'ok', response: { type: 'order', data: { statuses: body.action.orders.map((o) => ({ resting: { oid: ++oid, cloid: o.c } })) } } };
    },
    info: as(toolsKind),
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  /* A part of the chase's order fills on Hyperliquid: the position grows, a fill is written. */
  let parts = 0;
  const part = () => {
    held += 1;
    parts += 1;
    fills.push({ ...fill(++oid, clock, 0), coin, side: 'B', dir: 'Open Long', sz: coin === 'BTC' ? '0.001' : '1' });
  };
  const page = { at: 0, accounts: {}, idleAt: new Map(), heldKey: null, fillsDue: false, fillsDueAt: 0, fillsTriedAt: -Infinity, fills: null, after: null, read: null, marketsAt: -Infinity, marketsStartedAt: -Infinity, viewed: null, viewedAt: -Infinity };
  const pageInfo = as(() => 'page');
  const pageFills = as(() => 'pageFills');
  const marketsInfo = as(() => 'markets');
  const keyOf = (account) => account.assetPositions.map((p) => `${p.position.coin}:${p.position.szi}`).join('|');
  const reader = { ask: pageFills, now: () => clock };
  const readMarkets = async () => {
    page.marketsStartedAt = clock;
    reads.markets.push(clock);
    for (const dex of ['', ...names]) await marketsInfo({ type: 'metaAndAssetCtxs', ...(dex ? { dex } : {}) });
    page.marketsAt = clock;
  };
  let t = null;
  /* The page opens: its list of dexes and markets, and its newest 2 000 fills whole (`start`). */
  const pageStart = async () => {
    await marketsInfo({ type: 'perpDexs' });
    await readMarkets();
    const read = await readNewFills(USER, null, null, reader);
    page.fills = read.fills;
    page.after = read.newest;
    page.read = read.read;
  };
  const pageTick = async () => {
    const main = await pageInfo({ type: 'clearinghouseState', user: USER });
    await pageInfo({ type: 'frontendOpenOrders', user: USER });
    page.accounts[''] = main;
    for (const dex of names) {
      const before = page.accounts[dex];
      const idle = before && before.assetPositions.length === 0;
      if (idle && clock - (page.idleAt.get(dex) ?? -Infinity) < IDLE_DEX_EVERY_MS) continue;
      const account = await pageInfo({ type: 'clearinghouseState', user: USER, dex });
      page.accounts[dex] = account;
      if (account.assetPositions.length === 0) page.idleAt.set(dex, clock);
      /* A dex holding a position: its orders every tick. */ else await pageInfo({ type: 'frontendOpenOrders', user: USER, dex });
    }
    page.at = clock;
    const key = Object.values(page.accounts).map(keyOf).join('/');
    if (page.heldKey !== null && page.heldKey !== key) {
      if (!page.fillsDue) page.fillsDueAt = clock;
      page.fillsDue = true;
      t.dayForget();
    }
    page.heldKey = key;
    if (clock - page.marketsAt > MARKETS_EVERY_MS) await readMarkets();
    /* The day limit's own read, newer than the page's: taken as its own (`takeDayFills`). */
    const day = t.dayFillsRead();
    if (day && day.at > page.read.at) {
      const taken = fillsOfRead(USER, page.fills, page.after, day);
      if (taken) {
        page.fills = taken.fills;
        page.after = taken.newest;
        page.read = day;
        if (page.fillsDue && day.at >= page.fillsDueAt) page.fillsDue = false;
      }
    }
    const dayReads = t.dayPacing() && clock - page.fillsDueAt < FILLS_RETRY_MS;
    if (page.fillsDue && !dayReads && clock - page.fillsTriedAt >= FILLS_RETRY_MS) {
      page.fillsTriedAt = clock;
      const read = await readNewFills(USER, page.fills, page.after, reader);
      page.fillsDue = false;
      if (read.added) t.dayForget(read.read.at);
      page.fills = read.fills;
      page.after = read.newest;
      page.read = read.read;
    }
    /* The ticket's line of the day (`components/trading/ticket/day.tsx`): read again with every new list of fills, and once in half a minute. */
    if (page.fills !== page.viewed || clock - page.viewedAt >= VIEW_EVERY_MS) {
      page.viewed = page.fills;
      page.viewedAt = clock;
      if (limit) await t.dayLimit();
    }
  };
  const seen = () => ({ at: page.at, held: Object.entries(page.accounts).map(([dex, a]) => ({ dex, key: a.assetPositions.map((p) => `${p.position.coin}:${Number(p.position.szi)}`).join('|') })) });
  t = createTradeTools({
    io,
    builder: () => ({ address: BUILDER, approvedTenths: 50 }),
    rates: () => ({ taker: 0.00045, maker: 0.00015 }),
    /* $0.05 of fees a fill: 2 500 fills and the chase's parts stay inside the limit — every step goes. */
    dayLimit: () => (limit ? { lossUsd: 1_000, volumeUsd: null, leverage: null } : null),
    dayOffset: () => 0,
    dexes: () => names,
    reads: { markets: async () => [...MARKETS, TSLA] },
    daySeen: seen,
    dayFills: () => page.read,
    /* As `store.ts` says it (`dayQuiet`): a minute from the last read of the markets and from the next. */
    dayQuiet: (at) => at - page.marketsStartedAt >= QUIET_MS && page.marketsAt + MARKETS_EVERY_MS - at >= QUIET_MS,
  });
  /* The chase: a step every second — its order's status, the budget, a move every three seconds. */
  let budgetAt = -Infinity;
  let movedAt = -Infinity;
  let told = 0;
  const step = async () => {
    if (clock - budgetAt >= BUDGET_EVERY_MS) (budgetAt = clock), await t.rateLimit();
    await t.orderByCloid('0x00000000000000000000000000000001');
    if (parts > told) (told = parts), t.dayFilled();
    if (clock - movedAt < MINUTE / ALGO_OPENS_PER_MINUTE) return;
    movedAt = clock;
    /* The cancel of the order resting: one action. */
    weight.exchange += 1;
    const outcome = await t.algoOrder({ coin, side: 'long', size: coin === 'BTC' ? '0.001' : '1', price: coin === 'BTC' ? '99000' : '399', tif: 'Alo', reduceOnly: false });
    assert.ok(!outcome.problems.some((p) => p.startsWith('DAY_')), `the day lets the step go: ${outcome.problems}`);
  };
  return { weight, reads, part, pageStart, pageTick, step, tick: (ms) => (clock += ms), now: () => clock };
}

/** Each minute of a chase in parts, with the day limit and without it: the page opens as the chase begins. */
async function partsMinutes(history, coin, limit) {
  const v = partsVenue(history, coin, limit);
  const minutes = [];
  for (let m = 0; m < MINUTES; m++) {
    const before = { ...v.weight };
    const from = START + m * MINUTE;
    if (m === 0) await v.pageStart();
    const events = [];
    for (let at = 0; at < MINUTE; at += PAGE_TICK_MS) events.push({ at, order: 0, run: v.pageTick });
    for (let at = 0; at < MINUTE; at += MOVE_EVERY_MS) {
      events.push({ at, order: 1, run: v.step });
      /* Half a second on, a part fills on Hyperliquid. */
      events.push({ at: at + 500, order: 2, run: async () => v.part() });
    }
    events.sort((a, b) => a.at - b.at || a.order - b.order);
    for (const e of events) {
      v.tick(from + e.at - v.now());
      await e.run();
    }
    v.tick(from + MINUTE - v.now());
    const spent = Object.fromEntries(Object.keys(v.weight).map((k) => [k, v.weight[k] - before[k]]));
    minutes.push({ ...spent, total: Object.values(spent).reduce((a, b) => a + b, 0) });
  }
  return { minutes, reads: v.reads };
}

/** The table of the cases: each, minute by minute, with the limit and without it. */
const table = [];

for (const coin of ['BTC', 'xyz:TSLA']) {
  for (const history of [1, 400, 1_500, 2_500]) {
    test(`a chase filling in parts every second on ${coin}, a page trading 10 HIP-3 dexes, ${history} fill${history === 1 ? '' : 's'} earlier that day, Hyperliquid’s actions and the list of markets: every minute after the page’s first within ${HEADROOM} of Hyperliquid’s ${HYPERLIQUID}, and the day limit adds little to the page’s own`, async () => {
      const [{ minutes, reads }, bare] = await Promise.all([partsMinutes(history, coin, true), partsMinutes(history, coin, false)]);
      const line = (w) => `${w.total} (page ${w.page} + markets ${w.markets} + its fills ${w.pageFills} + look ${w.look} + day ${w.day} + chase ${w.chase} + actions ${w.exchange})`;
      console.log(`  ${coin}, history ${history}: ${minutes.map((w, m) => `${line(w)} / without the limit ${bare.minutes[m].total}`).join('; ')}`);
      table.push({ coin, history, minutes: minutes.map((w) => w.total), bare: bare.minutes.map((w) => w.total) });
      /* The chase's moves: at least 30 of Hyperliquid's actions a minute. */
      for (const w of minutes) assert.ok(w.exchange >= 30, `actions: ${w.exchange}`);
      /* Every minute after the page's first: within a twentieth under Hyperliquid's 1 200. */
      for (const [m, w] of minutes.entries()) if (m > 0) assert.ok(w.total <= HEADROOM, `minute ${m + 1}: ${line(w)}`);
      /* What the day limit adds: on a minute on its way, a list or two (a page's own reads of its fills are the day's); on the
         page's first, the part of the day before the page's newest 2 000 and what came after them, and funding — never the
         day whole again; on the minute of the whole read, that read. */
      for (const [m, w] of minutes.entries()) {
        const more = w.total - bare.minutes[m].total;
        /* The whole read, every list of it: those asked at the moment it began from midnight. */
        const began = new Set(reads.userFillsByTime.filter((r) => r.from === MIDNIGHT && r.until === null && r.at >= START + m * MINUTE && r.at < START + (m + 1) * MINUTE).map((r) => r.at));
        const whole = reads.userFillsByTime.filter((r) => began.has(r.at)).reduce((sum, r) => sum + r.weight, 0);
        assert.ok(more <= (m === 0 ? 120 : 60 + whole), `minute ${m + 1}: the limit adds ${more}, ${whole} of it the whole read (${line(w)} against ${bare.minutes[m].total})`);
      }
      /* The page's newest 2 000 read whole once, as it opened; then the day's reads stand for its own: none of its own after the first minute. */
      assert.equal(reads.userFills, 1, 'the page’s fills read whole once');
      for (const w of minutes.slice(1)) assert.equal(w.pageFills, 0, 'the page takes the day’s reads');
      /* The day read from midnight: at the first read only the part before the page's newest 2 000 (`endTime`), when they do not reach it. */
      const first = reads.userFillsByTime.filter((r) => r.at < START + MINUTE && r.from === MIDNIGHT);
      if (history + 1 > 2_000) assert.deepEqual(first.map((r) => r.until !== null), [true], 'only the part before the page’s');
      else assert.equal(first.length, 0, 'the page’s read reaches midnight: the day reads nothing of it again');
      /* The whole read once in five minutes — never within a minute of the page's list of markets. */
      const wholes = reads.userFillsByTime.filter((r) => r.from === MIDNIGHT && r.until === null).map((r) => r.at);
      assert.ok(wholes.length >= 1, 'read whole again');
      for (const at of wholes) for (const m of reads.markets) assert.ok(Math.abs(at - m) >= QUIET_MS, `the whole read at ${(at - START) / 1_000} s, the markets at ${(m - START) / 1_000} s`);
    });
  }
}

test('the weight of a chase in parts, case by case', () => {
  if (table.length === 0) return;
  console.log(`  | Chase | fills | ${Array.from({ length: MINUTES }, (_, m) => `${m + 1}`).join(' | ')} |`);
  for (const r of table) console.log(`  | ${r.coin} | ${r.history} | ${r.minutes.map((w, m) => `${w} / ${r.bare[m]}`).join(' | ')} |`);
});

test('a look that fails does not hurry the day’s reads: each dex waits on its own, later and later, and the day keeps its own clock — never read every step', async () => {
  const v = venue(8, { looksFail: true });
  const t = toolsOn(v, { paged: false });
  for (let s = 0; s < MINUTE / 1_000; s++) {
    await t.dayCheck({ opens: true, valueUsd: 100 });
    v.tick(1_000);
  }
  /* Each dex waits on its own — asked again 1, 3, 7, 15 s after its first failure, then each 15 s, in the background — and
     the day is read on its own clock, at 0, 15, 30 and 45 s: four reads where a read on every failed look made sixty. */
  console.log(`  failing looks: the day read ${v.reads.userFillsByTime} times, the look ${v.weight.look}`);
  assert.ok(v.reads.userFillsByTime <= 5, `the day read ${v.reads.userFillsByTime} times in a minute`);
});

test('the ticket and the autopilot on one page ask one day: one look, one read for both', async () => {
  const v = venue(8);
  const t = toolsOn(v);
  await v.pageTick();
  await t.dayCheck({ opens: true, valueUsd: 100 });
  const read = v.reads.userFillsByTime;
  /* The autopilot asks through the page's own day (`lib/pilot/store.ts`, `dayOf`). */
  assert.equal((await t.day.check({ opens: true, valueUsd: 100 })).ok, true);
  assert.equal(v.reads.userFillsByTime, read, 'no read of its own');
  const pilot = readFileSync(new URL('../../pilot/store.ts', import.meta.url), 'utf8');
  assert.match(pilot, /const shared = page\.owner === owner \? page\.tools\(\)\?\.day : undefined;\s*if \(shared\) return shared;/, 'the autopilot takes the page tools’ day');
});

test('the weights here are the server reader’s own', () => {
  assert.ok(LIGHT.includes('clearinghouseState') && LIGHT.includes('orderStatus'), LIGHT.join());
  assert.ok(!LIGHT.includes('userFillsByTime') && !LIGHT.includes('frontendOpenOrders'));
  assert.ok(LIST_ROWS.includes('userFillsByTime') && LIST_ROWS.includes('userFunding'), LIST_ROWS.join());
  assert.match(HL, /if \(type === 'userRole'\) return 60;\s*return 20;/, 'every other read weighs 20');
});
