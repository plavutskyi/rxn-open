import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgeted, JOIN_WEIGHT_PER_MINUTE, SPENT, WEIGHT_PER_MINUTE } from './read.ts';
import { memoryCompetitionStore } from './store.ts';
import { v1PrefixOf } from '../v1/server.ts';
import { memoryWindow } from '../v1/window.ts';
import { ADDRESS_WEIGHT, addressPoolsOf, addressRoom, othersUsed, poolsBefore, ROOM_KEEP_MS, roomFor } from './address.ts';
import { LEAGUE_WEIGHT, leagueWeightPrefixOf } from '../league/weight.ts';
import { leaguePoolOf } from '../league/budget.ts';
import { budgetedInfo, scoreBudget } from '../score/budget.ts';

const NOW = Date.parse('2026-12-10T12:00:30Z');

test('the pools the background reading yields to are where their own windows lie', () => {
  for (const env of [{ VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' }, {}]) {
    const pools = addressPoolsOf(env);
    assert.equal(pools.find((p) => p.name === 'rest').prefix, v1PrefixOf(env), 'the REST’s own prefix');
    assert.deepEqual(pools.map((p) => [p.name, p.key, p.perMinute, p.yields]), [['rest', 'hl-weight', 600, false], ['score', 'hl-weight', 300, false], ['chance', 'hl-weight', 60, false], ['league-sync', 'hl-weight', 60, true], ['league-run', 'hl-weight', 190, true], ['cup-pool', 'hl-weight', 300, true]]);
    assert.equal(pools.find((p) => p.name === 'league-sync').prefix, leagueWeightPrefixOf(env, 'sync'), 'the leagues’ own windows');
    assert.equal(pools.find((p) => p.name === 'league-run').prefix, leagueWeightPrefixOf(env, 'run'));
  }
  assert.equal(addressPoolsOf({ VERCEL_ENV: 'production' })[1].prefix, 'score:');
  assert.equal(addressPoolsOf({ VERCEL_ENV: 'production' })[2].prefix, 'score:chance:');
});

test('the tables and the cup read only what the address has left — all pools together never past 1,200', async () => {
  // The room: never past its own ceiling, never past what is left after the others and the join checks' own.
  assert.equal(roomFor(WEIGHT_PER_MINUTE, 0, JOIN_WEIGHT_PER_MINUTE), 600);
  assert.equal(roomFor(WEIGHT_PER_MINUTE, 700, JOIN_WEIGHT_PER_MINUTE), 300);
  assert.equal(roomFor(WEIGHT_PER_MINUTE, 960, JOIN_WEIGHT_PER_MINUTE), 40);
  assert.equal(roomFor(WEIGHT_PER_MINUTE, 1_100, JOIN_WEIGHT_PER_MINUTE), 0);
  // A window that cannot be read counts at its ceiling: no guessed room.
  const pools = addressPoolsOf({});
  assert.equal(await othersUsed(async (p) => (p.name === 'score' ? Promise.reject(new Error('down')) : 10), pools), 10 + 300 + 10 + 10 + 10 + 10);
  // The REST took 500 and the score 250 this minute: the reading's ceiling is 1,200 − 750 − 200 = 250.
  const windows = new Map();
  const windowOf = (_call, prefix) => windows.get(prefix) ?? windows.set(prefix, memoryWindow()).get(prefix);
  const room = addressRoom(async () => null, {}, WEIGHT_PER_MINUTE, JOIN_WEIGHT_PER_MINUTE, windowOf);
  const [rest, score] = addressPoolsOf({});
  await windowOf(null, rest.prefix).take(rest.key, 500, rest.perMinute, 60_000, NOW - 10_000);
  await windowOf(null, score.prefix).take(score.key, 250, score.perMinute, 60_000, NOW - 5_000);
  assert.equal(await room(NOW), 250);
  // Paid from the competitions' pool within that room: each page reserves 121 and keeps the 20 an empty answer weighs —
  // seven fit under 250 (6 × 20 + 121), the eighth waits for the next minute.
  const store = memoryCompetitionStore(() => NOW);
  let asked = 0;
  const pay = budgeted(async () => ((asked += 1), []), store, () => NOW, WEIGHT_PER_MINUTE, 'read', room);
  const answers = [];
  for (let i = 0; i < 12; i += 1) answers.push(await pay({ type: 'userFillsByTime' }, 121, true));
  assert.equal(asked, 7);
  assert.ok(answers.slice(asked).every((a) => a === SPENT));
  // What the reading spent, with the REST and the score as they were and the join checks at their ceiling: inside 1,200.
  assert.ok(500 + 250 + JOIN_WEIGHT_PER_MINUTE + asked * 20 <= ADDRESS_WEIGHT);
  // Without the room the same pool would have read on to its own 600: the room is what held it.
  const free = budgeted(async () => [], memoryCompetitionStore(() => NOW), () => NOW, WEIGHT_PER_MINUTE, 'read');
  let read = 0;
  for (let i = 0; i < 12; i += 1) if ((await free({ type: 'userFillsByTime' }, 121, true)) !== SPENT) read += 1;
  assert.equal(read, 12);
  // Looked at again only after a few seconds; once the others' minute has passed, the room comes back.
  await windowOf(null, rest.prefix).take(rest.key, 100, rest.perMinute, 60_000, NOW + 1_000);
  assert.equal(await room(NOW + 1_000), 250, 'kept for a few seconds');
  assert.equal(await room(NOW + 61_000), 600, 'only the REST’s 100 left in the window: 1,200 − 100 − 200 is past its own 600');
  assert.ok(ROOM_KEEP_MS <= 10_000);
  // Without the project's Redis there is no other pool: its own ceiling.
  assert.equal(await addressRoom(null, {}, WEIGHT_PER_MINUTE, JOIN_WEIGHT_PER_MINUTE)(NOW), 600);
});

test('the leagues’ lanes in the address’s account — each yields to the pools before it, the cup to them all: together never past 1,200', async () => {
  const pools = addressPoolsOf({});
  // Held at their ceilings — the REST, the score, the chance — with the join checks’ own: inside the address.
  const held = pools.filter((p) => !p.yields).reduce((s, p) => s + p.perMinute, 0);
  assert.equal(held, 960);
  assert.ok(held + JOIN_WEIGHT_PER_MINUTE <= ADDRESS_WEIGHT);
  // Every yielding pool comes after every pool held at its ceiling; each lane yields to the pools before it only.
  assert.ok(pools.findIndex((p) => p.yields) > pools.findLastIndex((p) => !p.yields));
  assert.deepEqual(poolsBefore(pools, leaguePoolOf('sync')).map((p) => p.name), ['rest', 'score', 'chance']);
  assert.deepEqual(poolsBefore(pools, leaguePoolOf('run')).map((p) => p.name), ['rest', 'score', 'chance', 'league-sync']);
  assert.equal(poolsBefore(pools).length, pools.length, 'the tables and the cup yield to every pool');
  assert.throws(() => poolsBefore(pools, 'league-nope'), /no pool/);

  const windows = new Map();
  const windowOf = (_call, prefix) => windows.get(prefix) ?? windows.set(prefix, memoryWindow()).get(prefix);
  const take = (name, n, at = NOW - 10_000) => windowOf(null, pools.find((p) => p.name === name).prefix).take('hl-weight', n, 10_000, 60_000, at);
  const roomOf = (pool, own) => addressRoom(async () => null, {}, own, JOIN_WEIGHT_PER_MINUTE, windowOf, pool)(NOW);
  const sync = () => roomOf(leaguePoolOf('sync'), LEAGUE_WEIGHT.sync.perMinute);
  const run = () => roomOf(leaguePoolOf('run'), LEAGUE_WEIGHT.run.perMinute);
  const cup = () => roomOf(undefined, WEIGHT_PER_MINUTE);
  // A quiet minute: every lane its own ceiling, and the cup its own 600 — 850 with the joins’ 200 aside.
  assert.deepEqual([await sync(), await run(), await cup()], [60, 190, 600]);
  // The leagues busy: the cup reads what they left — 1,200 − 250 − 200 joins = 750, past its own 600.
  await take('league-sync', 60);
  await take('league-run', 190);
  assert.equal(await cup(), 600);
  // The REST at 500 too: the cup steps back to 250; the lanes, before it, keep theirs.
  await take('rest', 500);
  assert.deepEqual([await sync(), await run(), await cup()], [60, 190, 250]);
  // The worst minute: the REST, the score and the chance each at its ceiling. The Practice prices keep 40, the leagues’ run
  // and the cup nothing — the address at 600 + 300 + 60 + 40 + 0 + 0, with the joins’ 200: 1,200, never past it.
  windows.clear();
  await take('rest', 600);
  await take('score', 300);
  await take('chance', 60);
  assert.equal(await sync(), 40);
  await take('league-sync', 40);
  assert.equal(await run(), 0);
  assert.equal(await cup(), 0);
  assert.equal(600 + 300 + 60 + 40 + (await run()) + (await cup()) + JOIN_WEIGHT_PER_MINUTE, ADDRESS_WEIGHT);
});

test('a lane’s budget takes only the room the address has left for it — its own window never past that', async () => {
  // A room of 40 this minute: the Practice prices’ lane of 60 takes twenty reads of `allMids` (2 each), the next waits.
  const budget = scoreBudget(memoryWindow(), memoryWindow(), () => NOW, LEAGUE_WEIGHT.sync, async () => 40);
  let asked = 0;
  const info = budgetedInfo(async () => ((asked += 1), {}), budget);
  const said = [];
  for (let i = 0; i < 25; i += 1) said.push(await info({ type: 'allMids' }).then(() => 'read', () => 'spent'));
  assert.equal(asked, 20);
  assert.ok(said.slice(20).every((x) => x === 'spent'));
  // No room said: held at its own ceiling, as the score is — thirty reads.
  const own = scoreBudget(memoryWindow(), memoryWindow(), () => NOW, LEAGUE_WEIGHT.sync);
  let read = 0;
  for (let i = 0; i < 40; i += 1) await budgetedInfo(async () => ((read += 1), {}), own)({ type: 'allMids' }).catch(() => {});
  assert.equal(read, 30);
});
