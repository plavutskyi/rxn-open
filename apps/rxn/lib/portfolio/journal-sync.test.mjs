import { test } from 'node:test';
import assert from 'node:assert/strict';

import { builderFeesOf, closedTradesOf, keptIdOf, keptOf, keptSpanOf, venuePnlOf } from './journal-build.ts';
import { bookPath } from '../../engine/journal-book.ts';
import { EMPTY_NOTE, keyMessageOf, keySignedFresh, lightKept, mergeKept, parseKept, parseNote } from './journal-kept.ts';
import { hashOf, keepRun, keyRoute, networkOf, newDeviceKey, notePutRoute, PACE, PUT_MOST, RUN_WEIGHT, tradesGetRoute, tradesPutRoute } from './journal-serve.ts';
import { journalStoreOf, memoryJournalStore, NOTES_MOST } from './journal-store.ts';
import { keptRowsOf, lightRow, rowOf, plansFor, syncOffer, withWay } from './journal-client.ts';
import { KEPT_MOST } from './journal-kept.ts';

const ME = '0x' + '7a'.repeat(20);
const OTHER = '0x' + '5c'.repeat(20);
const SIG = '0x' + 'ab'.repeat(65);
const T = Date.UTC(2026, 10, 26, 13, 42);
const MIN = 60_000;
const HOUR_MS = 60 * MIN;

/* The venue's own rows for one long of SOL: 8 bought, 4 more, all sold in two halves; RXN's fee on each. */
const FILLS = [
  { coin: 'SOL', px: '182.4', sz: '8', side: 'B', time: T, startPosition: '0', dir: 'Open Long', closedPnl: '0', hash: '0x' + '01'.repeat(32), oid: 1, tid: 11, fee: '0.79', builderFee: '0.29', feeToken: 'USDC' },
  { coin: 'SOL', px: '181.9', sz: '4', side: 'B', time: T + 4 * MIN, startPosition: '8', dir: 'Open Long', closedPnl: '0', hash: '0x' + '02'.repeat(32), oid: 2, tid: 12, fee: '0.4', builderFee: '0.15', feeToken: 'USDC' },
  { coin: 'SOL', px: '185.1', sz: '6', side: 'A', time: T + 26 * MIN, startPosition: '12', dir: 'Close Long', closedPnl: '17.2', hash: '0x' + '03'.repeat(32), oid: 3, tid: 13, fee: '0.6', builderFee: '0.22', feeToken: 'USDC' },
  { coin: 'SOL', px: '186.2', sz: '6', side: 'A', time: T + 39 * MIN, startPosition: '6', dir: 'Close Long', closedPnl: '23.8', hash: '0x' + '04'.repeat(32), oid: 4, tid: 14, fee: '0.61', builderFee: '0.22', feeToken: 'USDC' },
];
const ORDERS = [
  { order: { coin: 'SOL', side: 'A', isTrigger: true, orderType: 'Stop Market', triggerPx: '180.6', oid: 21, timestamp: T + 1_000 }, status: 'canceled', statusTimestamp: T + 26 * MIN },
  { order: { coin: 'SOL', side: 'A', isTrigger: true, orderType: 'Stop Market', triggerPx: '182.2', oid: 22, timestamp: T + 26 * MIN }, status: 'canceled', statusTimestamp: T + 39 * MIN },
  { order: { coin: 'SOL', side: 'A', isTrigger: true, orderType: 'Take Profit Market', triggerPx: '186.8', oid: 23, timestamp: T + MIN }, status: 'canceled', statusTimestamp: T + 39 * MIN },
  { order: { coin: 'BTC', side: 'B', isTrigger: false, orderType: 'Limit', triggerPx: '0', oid: 9, timestamp: T - 30 * 86_400_000 }, status: 'filled', statusTimestamp: T - 30 * 86_400_000 },
];
const CANDLES = Array.from({ length: 70 }, (_, i) => ({ t: T - 12 * MIN + i * MIN, o: '183', h: '183.5', l: '182.5', c: '183', v: String(10 + i) }));
const FUNDING = [{ time: T + 18 * MIN, delta: { type: 'funding', coin: 'SOL', usdc: '-0.06', szi: '12' } }];

function made(now = T + 60 * MIN) {
  const [trade] = closedTradesOf(FILLS, ME);
  const span = keptSpanOf(trade, now);
  return keptOf({ trade, orders: ORDERS, funding: FUNDING, candles: CANDLES, span, builderFees: builderFeesOf(FILLS), now });
}

test('keptOf: a closed trade from the venue’s own answers — fills, RXN’s fee apart, funding, stop and take-profit with their moments', () => {
  const kept = made();
  assert.equal(kept.id, `SOL:long:${T}`);
  assert.equal(kept.id, keptIdOf(kept));
  assert.equal(kept.fills.length, 4);
  assert.equal(kept.feeRxn, 0.88);
  assert.deepEqual(kept.funding, [{ t: T + 18 * MIN, usdc: -0.06 }]);
  assert.equal(kept.levelsKnown, true);
  assert.deepEqual(kept.levels.map((l) => [l.kind, l.px]), [['stop', 180.6], ['take-profit', 186.8], ['stop', 182.2]]);
  assert.equal(kept.end, 'close');
  assert.equal(kept.minutes.interval, '1m');
  assert.equal(kept.minutes.bars.length, 70);
  assert.equal(kept.minutes.bars[0][5], 10, 'each minute keeps its volume');
  assert.deepEqual(parseKept(JSON.parse(JSON.stringify(kept))), kept, 'what is kept reads back as it was');
});

test('keptOf: the result is the money the venue credited — its closedPnl, all of a flip’s to the part that closes', () => {
  /* 3 bought at 100, 4 more at 101: the venue keeps the entry as 100.57, so 7 sold at 102 credit 10.01, not the prices’ 10.00. */
  const rows = [
    { coin: 'ETH', px: '100', sz: '3', side: 'B', time: T, startPosition: '0', dir: 'Open Long', closedPnl: '0', oid: 31, tid: 41, fee: '0.1', feeToken: 'USDC' },
    { coin: 'ETH', px: '101', sz: '4', side: 'B', time: T + MIN, startPosition: '3', dir: 'Open Long', closedPnl: '0', oid: 32, tid: 42, fee: '0.1', feeToken: 'USDC' },
    { coin: 'ETH', px: '102', sz: '10', side: 'A', time: T + 2 * MIN, startPosition: '7', dir: 'Long > Short', closedPnl: '10.01', oid: 33, tid: 43, fee: '0.5', feeToken: 'USDC' },
    { coin: 'ETH', px: '101', sz: '3', side: 'B', time: T + 3 * MIN, startPosition: '-3', dir: 'Close Short', closedPnl: '3', oid: 34, tid: 44, fee: '0.15', feeToken: 'USDC' },
  ];
  const [short, long] = closedTradesOf(rows, ME);
  const venuePnl = venuePnlOf(rows);
  const longKept = keptOf({ trade: long, venuePnl, now: T + 10 * MIN });
  const shortKept = keptOf({ trade: short, venuePnl, now: T + 10 * MIN });
  assert.deepEqual(longKept.fills.map((f) => f.pnl), [0, 0, 10.01]);
  assert.deepEqual(shortKept.fills.map((f) => f.pnl), [0, 3], 'the flip’s closedPnl is the long’s, none of it the short’s');
  assert.equal(bookPath({ fills: longKept.fills, bars: [], grain: MIN }).price, 10.01);
  assert.equal(bookPath({ fills: keptOf({ trade: long, now: T + 10 * MIN }).fills, bars: [], grain: MIN }).price, 10, 'without the venue’s answer — the prices’ own');
  assert.deepEqual(parseKept(JSON.parse(JSON.stringify(longKept))).fills, longKept.fills, 'kept with each fill and read back');
});

test('parseKept: a record that does not read is none — another id, a bad fill, a wrong version', () => {
  const kept = made();
  assert.equal(parseKept({ ...kept, id: `SOL:long:${T + 1}` }), null);
  assert.equal(parseKept({ ...kept, v: 2 }), null);
  assert.equal(parseKept({ ...kept, fills: [{ t: 1, px: -1 }] }), null);
  assert.equal(parseKept({ ...kept, closedAt: kept.openedAt - 1 }), null);
  assert.equal(parseKept(null), null);
  const odd = parseKept({ ...kept, levels: [{ kind: 'stop', px: 1, from: T + 5, to: T }], end: 'boom', plan: { why: 'x' } });
  assert.deepEqual(odd.levels, []);
  assert.equal(odd.end, 'close');
  assert.equal(odd.plan, null);
});

test('mergeKept: what only the older copy kept stays — the seconds heard, the lines drawn, the plan', () => {
  const kept = made();
  const heard = { ...kept, seconds: { bars: [[T, 1, 2, 1, 2]], from: T - 120_000, to: T + 60_000 }, drawn: [{ id: 'a1', kind: 'hline', t0: T, p0: 180, t1: null, p1: null }], plan: { why: 'level', note: null, stop: 180.6, target: 186.8, size: 8, lot: 0.01, riskUsd: 15, rewardUsd: 33.6 } };
  const again = mergeKept(heard, { ...kept, minutes: null, funding: [] });
  assert.equal(again.seconds.bars.length, 1);
  assert.equal(again.drawn.length, 1);
  assert.equal(again.plan.riskUsd, 15);
  assert.equal(again.minutes.bars.length, 70);
  assert.equal(again.funding.length, 1);
  assert.equal(lightKept(again).minutes.bars.length, 0);
});

test('parseNote: tags in one tap and the person’s own, each at most its length; a mark of one to five', () => {
  const note = parseNote({ why: '  Break of 182 on volume  ', enter: ['breakout', 'trend', 'breakout', 'my own setup that is long enough to be cut'], exit: ['fear', '<b>'], rating: 4, memo: 'Hold to the target', own: [{ id: 'x', kind: 'hline', t0: T, p0: 184 }] });
  assert.equal(note.why, 'Break of 182 on volume');
  assert.deepEqual(note.enter, ['breakout', 'trend', 'my own setup that is lon']);
  assert.deepEqual(note.exit, ['fear']);
  assert.equal(note.rating, 4);
  assert.equal(note.own.length, 1);
  assert.equal(parseNote({ rating: 9 }).rating, null);
  assert.equal(parseNote('x'), null);
});

test('keyMessageOf: the words say the site, the account, the key and that nothing else happens', () => {
  const words = keyMessageOf({ host: 'rxn.gg', address: ME.toUpperCase().replace('0X', '0x'), keyId: 'abcd', signedAt: '2026-11-26T13:00:00.000Z' });
  assert.match(words, /^rxn\.gg wants this device/);
  assert.ok(words.includes(ME));
  assert.ok(words.includes('Device key: abcd'));
  assert.match(words, /not a transaction/);
  assert.equal(keySignedFresh('2026-11-26T13:00:00.000Z', Date.UTC(2026, 10, 26, 13, 5)), true);
  assert.equal(keySignedFresh('2026-11-26T13:00:00.000Z', Date.UTC(2026, 10, 26, 13, 30)), false);
  assert.equal(keySignedFresh('yesterday', Date.UTC(2026, 10, 26, 13, 5)), false);
});

const signedAt = '2026-11-26T13:00:00.000Z';
const NOW = Date.UTC(2026, 10, 26, 13, 1);
/* A recovery that knows one signature: the account's, over the very words the server writes. */
const recoverFor = (account, host = 'rxn.gg') => async (message, signature) => (signature === SIG && message.startsWith(`${host} wants this device`) && message.includes(account) ? account : OTHER);
const deps = (store, more = {}) => ({ on: true, store, recover: recoverFor(ME), host: 'rxn.gg', caller: 'here', now: NOW, ...more });
const req = (method, path, body, key) => new Request(`https://rxn.gg${path}`, { method, headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Journal-Key': key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });

test('keyRoute: one signature of the account opens its journal on the device; the key’s hash is kept, never the key', async () => {
  const store = memoryJournalStore();
  const key = newDeviceKey();
  const res = await keyRoute(deps(store), req('POST', '/api/journal/key', { address: ME, key, signedAt, signature: SIG }));
  assert.equal(res.status, 201);
  assert.equal(await store.owner(hashOf(key)), ME);
  assert.equal(await store.owner(key), null);
  // Another account's words, a stale moment, a bad key: refused.
  assert.equal((await keyRoute(deps(store, { recover: recoverFor(OTHER) }), req('POST', '/api/journal/key', { address: ME, key, signedAt, signature: SIG }))).status, 401);
  assert.equal((await keyRoute(deps(store, { now: NOW + 3_600_000 }), req('POST', '/api/journal/key', { address: ME, key, signedAt, signature: SIG }))).status, 400);
  assert.equal((await keyRoute(deps(store), req('POST', '/api/journal/key', { address: ME, key: 'short', signedAt, signature: SIG }))).status, 400);
  assert.equal((await keyRoute(deps(store, { on: false }), req('POST', '/api/journal/key', {}))).status, 404);
  assert.equal((await keyRoute(deps(null), req('POST', '/api/journal/key', {}))).status, 503);
});

test('trades and notes: kept with the key, read back light, one whole by its id; Demo never goes to the server', async () => {
  const store = memoryJournalStore();
  const key = newDeviceKey();
  await store.open(hashOf(key), ME);
  const kept = made();
  assert.equal((await tradesPutRoute(deps(store), req('PUT', '/api/journal/trades', { kept: [kept] }, key))).status, 200);
  assert.equal((await tradesPutRoute(deps(store), req('PUT', '/api/journal/trades', { kept: [{ ...kept, demo: true }] }, key))).status, 400);
  assert.equal((await tradesPutRoute(deps(store), req('PUT', '/api/journal/trades', { kept: Array(PUT_MOST + 1).fill(kept) }, key))).status, 400);
  const all = await (await tradesGetRoute(deps(store), req('GET', '/api/journal/trades', undefined, key))).json();
  assert.equal(all.account, ME);
  assert.equal(all.kept.length, 1);
  assert.equal(all.kept[0].minutes.bars.length, 0, 'the list reads light');
  const one = await (await tradesGetRoute(deps(store), req('GET', `/api/journal/trades?id=${encodeURIComponent(kept.id)}`, undefined, key))).json();
  assert.equal(one.kept.minutes.bars.length, 70);
  // A trade not kept here: 200 and nothing — the card reads it from the venue, and the console stays clean.
  const none = await tradesGetRoute(deps(store), req('GET', `/api/journal/trades?id=${encodeURIComponent(`HYPE:long:${T}`)}`, undefined, key));
  assert.equal(none.status, 200);
  assert.deepEqual(await none.json(), { account: ME, kept: null });
  const note = { ...EMPTY_NOTE, why: 'Break of 182', enter: ['breakout'], rating: 4 };
  assert.equal((await notePutRoute(deps(store), req('PUT', '/api/journal/note', { id: kept.id, note }, key))).status, 200);
  const after = await (await tradesGetRoute(deps(store), req('GET', '/api/journal/trades', undefined, key))).json();
  assert.equal(after.notes[kept.id].why, 'Break of 182');
  assert.equal(after.notes[kept.id].at, NOW);
  await notePutRoute(deps(store), req('PUT', '/api/journal/note', { id: kept.id, note: EMPTY_NOTE }, key));
  assert.deepEqual((await store.all(ME)).notes, {}, 'an empty note is taken away');
  // No key, or one that opens nothing: 401.
  assert.equal((await tradesGetRoute(deps(store), req('GET', '/api/journal/trades'))).status, 401);
  assert.equal((await tradesGetRoute(deps(store), req('GET', '/api/journal/trades', undefined, newDeviceKey()))).status, 401);
});

test('keepRun: a trade closed in the last days without its minutes kept gets them, its funding and its stop', async () => {
  const store = memoryJournalStore();
  await store.open('h', ME);
  const asked = [];
  const info = async (body) => {
    asked.push(body.type);
    if (body.type === 'userFillsByTime') return FILLS;
    if (body.type === 'historicalOrders') return ORDERS;
    if (body.type === 'userFunding') return FUNDING;
    if (body.type === 'candleSnapshot') return CANDLES;
    throw new Error('unasked');
  };
  const report = await keepRun(store, info, T + 2 * 60 * MIN);
  assert.deepEqual({ ...report, weight: undefined }, { accounts: 1, kept: 1, funded: 0, passed: 0, stopped: false, weight: undefined });
  assert.ok(report.weight > 0 && report.weight <= RUN_WEIGHT);
  assert.deepEqual(asked, ['userFillsByTime', 'historicalOrders', 'userFunding', 'candleSnapshot']);
  const { barred } = await store.all(ME);
  const kept = await store.one(ME, [...barred][0]);
  assert.equal(kept.minutes.bars.length, 70);
  assert.equal(kept.levels.length, 3);
  assert.equal(kept.fundingRead, true, 'its funding read whole');
  // Kept whole: the next run reads the fills and nothing more.
  asked.length = 0;
  await keepRun(store, info, T + 3 * 60 * MIN);
  assert.deepEqual(asked, ['userFillsByTime']);
});

test('keepRun: a spent budget stops the run where it is', async () => {
  const store = memoryJournalStore();
  await store.open('h', ME);
  const report = await keepRun(store, async () => {
    throw new Error('spent');
  }, T);
  assert.deepEqual(report, { accounts: 0, kept: 0, funded: 0, passed: 0, stopped: true, weight: 0 });
});

test('keepRun: a run spends at most its own weight; an account that fills a whole page is passed over, and every account comes in turn', async () => {
  const store = memoryJournalStore();
  const many = Array.from({ length: 12 }, (_, i) => '0x' + String(i + 10).repeat(20));
  for (const [i, a] of many.entries()) await store.open(`h${i}`, a);
  const asked = [];
  /* A busy account answers a full page of 2 000 fills: 120 of weight, and passed over — its newest are not among them. */
  const info = async (body) => {
    asked.push(body.user);
    return Array.from({ length: 2_000 }, () => ({}));
  };
  const first = await keepRun(store, info, T);
  assert.ok(first.stopped && first.passed === 1 && first.weight <= RUN_WEIGHT, JSON.stringify(first));
  const seen = new Set(asked);
  for (let run = 0; run < 12; run += 1) {
    await keepRun(store, info, T);
    for (const a of asked) seen.add(a);
  }
  assert.equal(seen.size, many.length, 'no account is passed over for ever');
});

test('keepRun: fourteen closed trades — a run keeps what its weight allows and the next goes on from there; a read that breaks off keeps what was made', async () => {
  const store = memoryJournalStore();
  await store.open('h', ME);
  const rows = [];
  let id = 500;
  for (let i = 0; i < 14; i += 1) {
    const at = T + i * 20 * MIN;
    rows.push({ coin: 'SOL', px: '180', sz: '1', side: 'B', time: at, startPosition: '0', dir: 'Open Long', closedPnl: '0', oid: id, tid: id++, fee: '0.05', feeToken: 'USDC' });
    rows.push({ coin: 'SOL', px: '181', sz: '1', side: 'A', time: at + 5 * MIN, startPosition: '1', dir: 'Close Long', closedPnl: '1', oid: id, tid: id++, fee: '0.05', feeToken: 'USDC' });
  }
  const now = T + 6 * 60 * MIN;
  const reads = [];
  const info = async (body) => {
    reads.push(body.type);
    if (body.type === 'userFillsByTime') return rows;
    if (body.type === 'historicalOrders') return [];
    if (body.type === 'userFunding') return [];
    if (body.type === 'candleSnapshot') return CANDLES;
    throw new Error('unasked');
  };
  const first = await keepRun(store, info, now);
  assert.ok(first.kept > 0 && first.kept < 14 && first.stopped && first.weight <= RUN_WEIGHT, JSON.stringify(first));
  assert.equal((await store.all(ME)).barred.size, first.kept, 'what the run made is kept, though it stopped');
  let runs = 1;
  while ((await store.all(ME)).barred.size < 14 && runs < 6) {
    const r = await keepRun(store, info, now);
    assert.ok(r.weight <= RUN_WEIGHT);
    runs += 1;
  }
  assert.equal((await store.all(ME)).barred.size, 14, 'every trade kept within a few runs');
  /* A candle read that fails part-way: the trades made before it stay kept. */
  const broken = memoryJournalStore();
  await broken.open('h', ME);
  let candles = 0;
  await keepRun(broken, async (body) => (body.type === 'candleSnapshot' ? (++candles > 2 ? Promise.reject(new Error('silent')) : CANDLES) : info(body)), now);
  assert.equal((await broken.all(ME)).barred.size, 2);
});

/* An account with a long history: its orders answer a full page (120 of weight), its fills of the week a few rows. */
const HISTORY = Array.from({ length: 1_996 }, (_, i) => ({ order: { coin: 'ETH', side: 'B', isTrigger: false, orderType: 'Limit', triggerPx: '0', oid: 9_000 + i, timestamp: T - 30 * 86_400_000 }, status: 'filled', statusTimestamp: T - 30 * 86_400_000 }));

test('keepRun: an account with a long history (2 000 orders, 120 of weight) still gets its orders — its trade keeps its stop and target; its funding on its next turn; one the run cannot afford waits, first in the next run', async () => {
  const store = memoryJournalStore();
  const other = '0x' + '5c'.repeat(20);
  await store.open('h1', other);
  await store.open('h2', ME);
  const asked = [];
  const info = async (body) => {
    asked.push(`${body.type}:${body.user ?? ''}`);
    if (body.type === 'userFillsByTime') return FILLS;
    if (body.type === 'historicalOrders') return [...ORDERS, ...HISTORY];
    if (body.type === 'userFunding') return FUNDING;
    if (body.type === 'candleSnapshot') return CANDLES;
    throw new Error('unasked');
  };
  /* The first account takes 20 + 120 + a trade's candles: the second's orders do not fit after its fills — it waits. */
  const first = await keepRun(store, info, T + 2 * 60 * MIN);
  assert.ok(first.weight <= RUN_WEIGHT && first.stopped && first.passed === 0, JSON.stringify(first));
  const keptOther = await store.one(other, `SOL:long:${T}`);
  assert.equal(keptOther.levelsKnown, true, 'its orders read');
  assert.equal(keptOther.levels.length, 3, 'its stops and target kept');
  assert.equal(keptOther.fundingRead, false, 'no page of funding left beside its orders and candles');
  assert.equal((await store.all(ME)).barred.size, 0);
  assert.ok(!asked.includes(`historicalOrders:${ME}`), 'its orders not asked where they could not fit');
  /* The next run starts with it, its whole weight before it. */
  asked.length = 0;
  await keepRun(store, info, T + 2 * 60 * MIN);
  assert.equal(asked[0], `userFillsByTime:${ME}`);
  const mine = await store.one(ME, `SOL:long:${T}`);
  assert.equal(mine.levelsKnown, true);
  assert.equal(mine.levels.length, 3);
  /* The first account's next turn reads the funding of what it kept — its fills, then its funding; no orders, no candles. */
  asked.length = 0;
  const third = await keepRun(store, info, T + 2 * 60 * MIN);
  assert.deepEqual(asked.slice(0, 2), [`userFillsByTime:${other}`, `userFunding:${other}`]);
  assert.ok(!asked.includes(`historicalOrders:${other}`) && !asked.some((a) => a.startsWith('candleSnapshot')), JSON.stringify(asked));
  assert.ok(third.funded >= 1 && third.weight <= RUN_WEIGHT, JSON.stringify(third));
  const funded = await store.one(other, `SOL:long:${T}`);
  assert.equal(funded.fundingRead, true, 'its funding read whole');
  assert.deepEqual(funded.funding, [{ t: T + 18 * MIN, usdc: -0.06 }]);
  assert.equal(funded.levels.length, 3, 'its stops and target stay');
  assert.equal(funded.minutes.bars.length, 70, 'its minutes stay');
  assert.equal(funded.end, keptOther.end);
  assert.equal(funded.sums.funding, -0.06);
});

test('keepRun: new trades and trades kept without funding beside a long history — the funding first, at most once an hour, then the new trades; neither waits for ever', async () => {
  const store = memoryJournalStore();
  await store.open('h', ME);
  /* An older SOL trade kept by a device that left before its funding was read; a new BTC trade closed since. */
  const kept = made();
  await store.keep(ME, [{ ...kept, funding: [], fundingRead: false, sums: null }]);
  const B = T + 70 * MIN;
  const btc = [
    { coin: 'BTC', px: '90000', sz: '0.1', side: 'B', time: B, startPosition: '0', dir: 'Open Long', closedPnl: '0', oid: 71, tid: 81, fee: '1', feeToken: 'USDC' },
    { coin: 'BTC', px: '90500', sz: '0.1', side: 'A', time: B + 10 * MIN, startPosition: '0.1', dir: 'Close Long', closedPnl: '50', oid: 72, tid: 82, fee: '1', feeToken: 'USDC' },
  ];
  const asked = [];
  const info = async (body) => {
    asked.push(body.type);
    if (body.type === 'userFillsByTime') return [...FILLS, ...btc];
    if (body.type === 'historicalOrders') return [...ORDERS, ...HISTORY];
    if (body.type === 'userFunding') return FUNDING;
    if (body.type === 'candleSnapshot') return CANDLES;
    throw new Error('unasked');
  };
  const now = T + 4 * 60 * MIN;
  /* First: the funding alone — the fills and the orders at their heaviest would leave it no page. */
  const first = await keepRun(store, info, now);
  assert.deepEqual(asked, ['userFillsByTime', 'userFunding']);
  assert.equal(first.funded, 1);
  assert.equal((await store.one(ME, kept.id)).fundingRead, true);
  /* Within the hour, the new trade: its orders and candles. */
  asked.length = 0;
  const second = await keepRun(store, info, now + 10 * MIN);
  assert.deepEqual(asked, ['userFillsByTime', 'historicalOrders', 'candleSnapshot']);
  assert.equal(second.kept, 1);
  assert.equal((await store.one(ME, `BTC:long:${B}`)).fundingRead, false, 'kept without its funding: no page left beside its orders');
  /* With no new trade left, the next turn reads it at once. */
  asked.length = 0;
  const third = await keepRun(store, info, now + 20 * MIN);
  assert.deepEqual(asked, ['userFillsByTime', 'userFunding']);
  assert.equal(third.funded, 1);
  assert.equal((await store.one(ME, `BTC:long:${B}`)).fundingRead, true);
  /* Nothing left to do: the fills alone. */
  asked.length = 0;
  await keepRun(store, info, now + 30 * MIN);
  assert.deepEqual(asked, ['userFillsByTime']);
});

test('keepRun: the funding written over a kept trade never takes back what a device wrote meanwhile — its lines, its plan, its bars', async () => {
  const store = memoryJournalStore();
  await store.open('h', ME);
  const kept = made();
  await store.keep(ME, [{ ...kept, funding: [], fundingRead: false, sums: null, drawn: null }]);
  const lines = [{ id: 'a', kind: 'hline', t0: T, p0: 184.2, t1: null, p1: null }];
  const info = async (body) => {
    if (body.type === 'userFillsByTime') return FILLS;
    if (body.type === 'userFunding') {
      /* While the funding is read, the person draws a line on another device. */
      const now = await store.one(ME, kept.id);
      await store.keep(ME, [{ ...now, drawn: lines }]);
      return FUNDING;
    }
    throw new Error('unasked');
  };
  const report = await keepRun(store, info, T + 2 * 60 * MIN);
  assert.equal(report.funded, 1);
  const after = await store.one(ME, kept.id);
  assert.equal(after.fundingRead, true);
  assert.deepEqual(after.drawn?.map((d) => d.id), ['a'], 'the line drawn meanwhile stays');
  assert.equal(after.minutes.bars.length, 70, 'the bars stay');
  assert.equal(after.levels.length, 3, 'the stops stay');
});

test('keepRun: a run takes no more than the room the REST’s window has left; an account even a whole run cannot hold is passed over, never at the head of the queue for ever', async () => {
  const info = async (body) => {
    if (body.type === 'userFillsByTime') return FILLS;
    if (body.type === 'historicalOrders') return ORDERS;
    if (body.type === 'userFunding') return FUNDING;
    if (body.type === 'candleSnapshot') return CANDLES;
    throw new Error('unasked');
  };
  const store = memoryJournalStore();
  await store.open('h', ME);
  /* No room: nothing asked, the account waits — first in the next run. */
  const none = await keepRun(store, info, T + 2 * 60 * MIN, 0);
  assert.deepEqual(none, { accounts: 0, kept: 0, funded: 0, passed: 0, stopped: true, weight: 0 });
  /* Room for the fills only, the account first in the run: passed over to the end of the queue, not tried for ever. */
  const little = await keepRun(store, info, T + 2 * 60 * MIN, 120);
  assert.ok(little.passed === 1 && little.kept === 0 && little.weight <= 120, JSON.stringify(little));
  /* More than its own ceiling said: held at `RUN_WEIGHT`. */
  const more = await keepRun(store, info, T + 2 * 60 * MIN, 10_000);
  assert.ok(more.kept === 1 && more.weight <= RUN_WEIGHT, JSON.stringify(more));
  /* A run beside the heaviest replay — two thirds of the REST’s 600 — still fits in that window. */
  assert.ok(RUN_WEIGHT + (600 * 2) / 3 <= 600);
  /* A busy account at the head of the queue — a full page of fills — never holds back the account after it. */
  const two = memoryJournalStore();
  const busy = '0x' + '5c'.repeat(20);
  await two.open('h1', busy);
  await two.open('h2', ME);
  const page = Array.from({ length: 2_000 }, (_, i) => ({ coin: 'ETH', px: '3000', sz: '1', side: i % 2 ? 'A' : 'B', time: T + i * 1_000, startPosition: i % 2 ? '1' : '0', dir: i % 2 ? 'Close Long' : 'Open Long', closedPnl: '0', oid: 9_000 + i, tid: 9_000 + i, fee: '0.01', feeToken: 'USDC' }));
  const asked = [];
  const both = async (body) => (asked.push(body.user), body.user === busy && body.type === 'userFillsByTime' ? page : info(body));
  const report = await keepRun(two, both, T + 2 * 60 * MIN);
  assert.equal(report.passed, 1);
  /* What it spent leaves the next account's orders no room this run: the next run starts with that one, not the busy one. */
  asked.length = 0;
  await keepRun(two, both, T + 2 * 60 * MIN);
  assert.equal(asked[0], ME);
  assert.equal((await two.all(ME)).barred.size, 1, 'the account after it kept');
});

test('the list a visit leaves for the next: light — figures without fills and payments — and read back only as rows', () => {
  const row = rowOf(made(), 'live');
  const light = lightRow(row);
  assert.deepEqual([light.fills.length, light.funding.length], [0, 0]);
  assert.deepEqual([light.net, light.fees, light.funding$, light.entry, light.exit, light.end, light.levels.length], [row.net, row.fees, row.funding$, row.entry, row.exit, row.end, row.levels.length]);
  const back = keptRowsOf(JSON.parse(JSON.stringify([light, { id: 'x' }, null, { ...light, place: 'demo' }, { ...light, net: 'NaN' }])));
  assert.equal(back.length, 1, 'only what reads as a live row');
  assert.equal(back[0].net, row.net);
});

test('syncOffer: without RXN’s store the notes line asks for no signature, whatever the device remembers; with it, a button only where the notes are not kept yet', () => {
  for (const sync of ['none', 'asking', 'on', 'declined', 'off', 'failed']) assert.equal(syncOffer(false, sync), 'device', sync);
  assert.deepEqual(['none', 'declined', 'failed'].map((s) => syncOffer(true, s)), ['ask', 'ask', 'ask']);
  assert.deepEqual(['asking', 'on', 'off'].map((s) => syncOffer(true, s)), ['state', 'state', 'state']);
});

test('rowOf: a trade of hundreds of fills kept to its ends keeps its money from the sums counted over all of them', () => {
  const rows = [];
  for (let i = 0; i < 300; i += 1) rows.push({ coin: 'SOL', px: '100', sz: '1', side: 'B', time: T + i * 1_000, startPosition: String(i), dir: 'Open Long', closedPnl: '0', oid: 10_000 + i, tid: 20_000 + i, fee: '0.05', feeToken: 'USDC' });
  for (let i = 0; i < 300; i += 1) rows.push({ coin: 'SOL', px: '101', sz: '1', side: 'A', time: T + 400_000 + i * 1_000, startPosition: String(300 - i), dir: 'Close Long', closedPnl: '1', oid: 30_000 + i, tid: 40_000 + i, fee: '0.05', feeToken: 'USDC' });
  const [trade] = closedTradesOf(rows, ME);
  const kept = keptOf({ trade, now: T + HOUR_MS });
  const back = parseKept(JSON.parse(JSON.stringify(kept)));
  assert.equal(back.fills.length, KEPT_MOST.fills, 'the list cut to its ends');
  const row = rowOf(back, 'live');
  assert.equal(row.price, 300);
  assert.equal(row.fees, 30);
  assert.equal(row.net, 270, 'the money of all 600 fills, not of the 400 kept');
  assert.equal(row.fillCount, 600);
});

test('a cut trade’s funding: 3 200 payments kept to 3 000 still count whole where read, none where not — and no way is drawn from the cut list', () => {
  const rows = [];
  const hours = 3_200;
  for (let i = 0; i < 300; i += 1) rows.push({ coin: 'SOL', px: '100', sz: '1', side: 'B', time: T + i * 1_000, startPosition: String(i), dir: 'Open Long', closedPnl: '0', oid: 10_000 + i, tid: 20_000 + i, fee: '0.05', feeToken: 'USDC' });
  for (let i = 0; i < 300; i += 1) rows.push({ coin: 'SOL', px: '101', sz: '1', side: 'A', time: T + hours * HOUR_MS + i * 1_000, startPosition: String(300 - i), dir: 'Close Long', closedPnl: '1', oid: 30_000 + i, tid: 40_000 + i, fee: '0.05', feeToken: 'USDC' });
  const [trade] = closedTradesOf(rows, ME);
  const funding = Array.from({ length: hours }, (_, h) => ({ time: T + (h + 1) * HOUR_MS - 18 * MIN, delta: { type: 'funding', coin: 'SOL', usdc: '-0.01', szi: '300' } }));
  const now = T + (hours + 2) * HOUR_MS;
  const read = parseKept(JSON.parse(JSON.stringify(keptOf({ trade, funding, fundingRead: true, now }))));
  assert.equal(read.funding.length, KEPT_MOST.funding, 'the payments cut to their ends');
  const funded = rowOf(read, 'live');
  assert.equal(funded.funded, true);
  assert.equal(funded.cut, true);
  assert.equal(funded.funding$, -32, 'every one of the 3 200 payments, not the 3 000 kept');
  assert.equal(funded.net, 300 - 30 - 32);
  /* Not read whole: after fees only, never the kept part as if it were all. */
  const unread = rowOf(parseKept(JSON.parse(JSON.stringify(keptOf({ trade, funding, fundingRead: false, now })))), 'live');
  assert.deepEqual([unread.funded, unread.funding$, unread.net, unread.unfunded], [false, 0, 270, 'unread']);
  /* The copy read whole wins over the one that was not, on either side. */
  const unreadCopy = parseKept(JSON.parse(JSON.stringify(keptOf({ trade, funding, fundingRead: false, now }))));
  assert.equal(rowOf(mergeKept(read, unreadCopy), 'live').funding$, -32);
  assert.equal(rowOf(mergeKept(unreadCopy, read), 'live').funding$, -32);
  /* Bars over the trade: a cut list counts no way from them. */
  const bars = Array.from({ length: 60 }, (_, i) => [T + i * HOUR_MS * 50, 100, 102, 99, 101]);
  assert.equal(withWay({ ...read, minutes: { interval: '1h', grain: HOUR_MS, bars } }).way, read.way);
});

test('plansFor: one plan of the ticket goes to one trade — a second entry a minute later without a plan wears none', () => {
  const entry = { id: 'e1', at: T + 1_000, coin: 'SOL', side: 'long', plan: { why: 'level', note: null, stop: 180.6, target: 186.8, size: 8, lot: 0.01, riskUsd: 15, rewardUsd: 33.6 }, trend: {}, fundingHourly: null, news: [] };
  const plans = plansFor([entry], [{ coin: 'SOL', side: 'long', openedAt: T }, { coin: 'SOL', side: 'long', openedAt: T + MIN }]);
  assert.equal(plans.get(`SOL:long:${T}`).plan.riskUsd, 15);
  assert.equal(plans.get(`SOL:long:${T + MIN}`), undefined);
});

test('notes: at most NOTES_MOST an account — a new one past it is refused, one already there still changes', async () => {
  const store = memoryJournalStore();
  const key = newDeviceKey();
  await store.open(hashOf(key), ME);
  const note = { ...EMPTY_NOTE, why: 'x' };
  for (let i = 0; i < NOTES_MOST; i += 1) assert.equal(await store.note(ME, `SOL:long:${T + i}`, { ...note, at: NOW }), true);
  assert.equal((await notePutRoute(deps(store), req('PUT', '/api/journal/note', { id: `SOL:long:${T + NOTES_MOST}`, note }, key))).status, 409);
  assert.equal((await notePutRoute(deps(store), req('PUT', '/api/journal/note', { id: `SOL:long:${T}`, note: { ...note, why: 'y' } }, key))).status, 200);
});

test('keyRoute: someone else’s tries never close an account’s door — tries count where they come from, keys only after the signature', async () => {
  const store = memoryJournalStore();
  const ask = (caller, recover) => keyRoute(deps(store, { caller, recover }), req('POST', '/api/journal/key', { address: ME, key: newDeviceKey(), signedAt, signature: SIG }));
  for (let i = 0; i < PACE.tries + 5; i += 1) await ask('stranger', recoverFor(OTHER));
  assert.equal((await ask('stranger', recoverFor(OTHER))).status, 429, 'the stranger is held');
  assert.equal((await ask('owner', recoverFor(ME))).status, 201, 'the operator, from where they are, still opens their journal');
});

test('journalStoreOf: only where a deployment names it — «on» the project’s Redis, «memory» off production; none without either', () => {
  assert.equal(journalStoreOf({}), null);
  assert.equal(journalStoreOf({ RXN_JOURNAL_STORE: 'memory', VERCEL_ENV: 'production' }), null);
  assert.ok(journalStoreOf({ RXN_JOURNAL_STORE: 'memory' }));
  assert.equal(journalStoreOf({ RXN_JOURNAL_STORE: 'off', KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }), null);
  /* The project's Redis only where a deployment names the store: unset — none, though the Redis is there. */
  assert.equal(journalStoreOf({ KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }), null);
  assert.ok(journalStoreOf({ RXN_JOURNAL_STORE: 'on', KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }));
  assert.equal(journalStoreOf({ RXN_JOURNAL_STORE: 'on' }), null, 'named, but no Redis: none');
});

test('networkOf: one client, one bucket — IPv4 whole, IPv6 by its /64, an IPv4 written as IPv6 as the IPv4 it is', () => {
  assert.equal(networkOf('203.0.113.7'), '203.0.113.7');
  assert.equal(networkOf(' 203.0.113.7 , 10.0.0.1'), '203.0.113.7', 'of a list, the first');
  assert.equal(networkOf('203.0.113.7:51234'), '203.0.113.7', 'a port left off');
  /* IPv4-mapped, dotted or in hex, and written out whole: the IPv4 — never all of them in one ::ffff bucket. */
  for (const v of ['::ffff:203.0.113.7', '::FFFF:cb00:7107', '0:0:0:0:0:ffff:203.0.113.7', '[::ffff:203.0.113.7]']) assert.equal(networkOf(v), '203.0.113.7', v);
  assert.notEqual(networkOf('::ffff:203.0.113.7'), networkOf('::ffff:198.51.100.9'));
  /* IPv6: its /64, however compressed; the host part, a zone and brackets do not split it. */
  const net = '2001:db8:85a3:8d3';
  for (const v of ['2001:db8:85a3:8d3:1319:8a2e:370:7348', '2001:0db8:85a3:08d3::1', '2001:db8:85a3:8d3::', '[2001:db8:85a3:8d3::42]', '2001:db8:85a3:8d3::42%eth0']) assert.equal(networkOf(v), net, v);
  assert.equal(networkOf('2001:db8::1'), '2001:db8:0:0');
  assert.equal(networkOf('::1'), '0:0:0:0');
  assert.notEqual(networkOf('2001:db8:85a3:8d4::1'), net, 'the next /64 is another');
  /* NAT64's prefix with an IPv4 inside stays IPv6: its /64. */
  assert.equal(networkOf('64:ff9b::203.0.113.7'), '64:ff9b:0:0');
});
