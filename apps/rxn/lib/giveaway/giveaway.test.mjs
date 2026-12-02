import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beaconRoundOf, commitOf, DRAND, drandTimeOf, drawOf, freezeByOf, hashOf, listText, PASTE_MAX } from '../../engine/giveaway.ts';
import { memoryRedis } from '../memory-redis.ts';
import { giveawayModeOf, prizeLabelOf, prizeOf } from './flag.ts';
import { entriesRoute, listRoute, roundRoute } from './http.ts';
import { addEntries, bringBack, clockFrom, drawMore, drawRound, freezeRound, openRound, removeRound, roundList, setPrize, takeOut, undoBatch } from './ops.ts';
import { entriesFile, entriesText, readRound, readRounds, roundJson } from './read.ts';
import { chainHolds, nextNote, parseNote, parseRound, postTimeOf, proofAgeOf, PROOF_REASONS, proofOf, X_EPOCH_MS } from './round.ts';
import { redisGiveawayStore } from './store.ts';
import { fixtureBeacon, fixturePostId, fixtureStore, resetFixtures } from './fixtures.ts';
import { giveawayOf } from './wire.ts';
import { callOf, freezeDues, freezeWaitOf, LAST_CALL_MS, LATE_SAID_MS } from './remind.ts';

// The monthly giveaway — one entry per account a day, a seed hidden until the draw, a list frozen before a
// beacon no one knows, a draw anyone can redo.

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const at = (iso) => Date.parse(iso);
const NOW = at('2026-11-21T09:00:00Z');
const SEED = 'f'.repeat(16) + '0123456789abcdef'.repeat(3);
const random = () => Buffer.from(SEED, 'hex');
const storeOf = () => redisGiveawayStore(memoryRedis().call, 'giveaway:test:');

async function opened(store, ask = {}) {
  const r = await openRound(store, { month: '2026-12', from: '2026-12-01', to: '2026-12-31', winners: 1, prize: null, ...ask }, NOW, random);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.round;
}

/** December's moments: the close, the freeze (12 hours after), the beacon (12 hours after that). */
const CLOSE = at('2027-01-01T00:00:00Z');
const FREEZE = at('2027-01-01T12:00:00Z');
const BEACON_AT = at('2027-01-02T00:00:00Z');
/** A beacon shaped as drand's for December's named round, signed by no one: the tests let it through by hand. */
const beaconFor = (round) => fixtureBeacon(round);
const anyBeacon = () => true;

/** Opened, entered, frozen and drawn: the steps the console takes. */
async function drawnRound(store, pastes) {
  const round = await opened(store);
  for (const [day, text] of pastes) await addEntries(store, '2026-12', day, text, at(`${day}T20:00:00Z`));
  assert.equal((await freezeRound(store, '2026-12', FREEZE)).ok, true);
  const drawn = await drawRound(store, '2026-12', beaconFor(round), BEACON_AT + 3_600_000, anyBeacon);
  assert.equal(drawn.ok, true, JSON.stringify(drawn));
  return drawn.round;
}

test('the switch: on, fixtures off a deployment, anything else off; the prize is a short label or nothing', () => {
  assert.equal(giveawayModeOf({ RXN_GIVEAWAY: 'on' }), 'on');
  assert.equal(giveawayModeOf({ RXN_GIVEAWAY: ' ON ' }), 'on');
  assert.equal(giveawayModeOf({ RXN_GIVEAWAY: 'fixtures' }), 'fixtures');
  assert.equal(giveawayModeOf({ RXN_GIVEAWAY: 'fixtures', VERCEL_ENV: 'production' }), 'off');
  assert.equal(giveawayModeOf({ RXN_GIVEAWAY: 'fixtures', VERCEL_ENV: 'preview' }), 'off');
  assert.equal(giveawayModeOf({ RXN_GIVEAWAY: 'yes' }), 'off');
  assert.equal(giveawayModeOf({}), 'off');
  assert.equal(prizeOf({ RXN_GIVEAWAY_PRIZE: '  100 USDC ' }), '100 USDC');
  assert.equal(prizeOf({}), null);
  assert.equal(prizeLabelOf('Visit https://evil.example'), null);
  assert.equal(prizeLabelOf('x'.repeat(61)), null);
  assert.equal(prizeLabelOf('RXN hoodie‮'), null);
});

test('the flag off is the site’s 404: no store, every answer 404', async () => {
  assert.equal(await giveawayOf({}), null);
  assert.equal(await giveawayOf({ RXN_GIVEAWAY: 'on' }), null, 'on without Redis stays shut');
  for (const r of [await listRoute(null), await roundRoute(null, '2026-12'), await entriesRoute(null, '2026-12')]) assert.equal(r.status, 404);
});

test('closed seed: opening shows only the hash; the round, its JSON and the list keep no seed until the draw', async () => {
  const store = storeOf();
  const round = await opened(store);
  assert.equal(round.commit, sha(SEED));
  assert.equal(await store.seed('2026-12'), SEED, 'kept apart');
  const read = await readRound(store, '2026-12', null, NOW, true);
  const json = JSON.stringify(roundJson(read));
  assert.ok(!json.includes(SEED), 'no seed in the public JSON before the draw');
  assert.ok(json.includes(round.commit));
  const answer = await roundRoute({ store, prize: null, fixtures: false }, '2026-12', NOW);
  assert.equal(answer.status, 200);
  assert.ok(!(await answer.text()).includes(SEED));
  assert.equal(await entriesText(store, '2026-12'), null, 'no list before the freeze');
  assert.equal((await entriesRoute({ store, prize: null, fixtures: false }, '2026-12')).status, 404);
});

test('the beacon is named at opening: the drand round 12 hours after the freeze, in the round, its JSON and its first note', async () => {
  const store = storeOf();
  const round = await opened(store);
  assert.deepEqual(round.beacon, { chain: DRAND.chain, round: beaconRoundOf(round) });
  assert.equal(drandTimeOf(round.beacon.round), BEACON_AT, 'December’s beacon comes out at 00:00 UTC on January 2');
  const read = await readRound(store, '2026-12', null, NOW, true);
  const json = roundJson(read);
  assert.equal(json.beacon.round, round.beacon.round);
  assert.equal(json.beacon.at, '2027-01-02T00:00:00.000Z');
  assert.equal(json.freezesAt, '2027-01-01T12:00:00.000Z');
  assert.equal(json.beacon.url, `https://api.drand.sh/${DRAND.chain}/public/${round.beacon.round}`);
  assert.equal(read.notes[0].kind, 'open');
  assert.equal(read.notes[0].beacon, round.beacon.round, 'the protocol names it before the first entry');
});

test('opening: one round a month, days inside it, never a first day in the past, winners 1–10, a prize label or none', async () => {
  const store = storeOf();
  const base = { month: '2026-12', from: '2026-12-01', to: '2026-12-31', winners: 1, prize: null };
  assert.deepEqual(await openRound(store, { ...base, from: '2026-11-20', month: '2026-11', to: '2026-11-30' }, NOW, random), { ok: false, why: 'past' });
  assert.deepEqual(await openRound(store, { ...base, to: '2027-01-02' }, NOW, random), { ok: false, why: 'window' });
  assert.deepEqual(await openRound(store, { ...base, winners: 11 }, NOW, random), { ok: false, why: 'winners' });
  assert.deepEqual(await openRound(store, { ...base, prize: 'https://x.com' }, NOW, random), { ok: false, why: 'prize' });
  assert.equal((await openRound(store, { ...base, prize: '100 USDC' }, NOW, random)).ok, true);
  assert.deepEqual(await openRound(store, base, NOW, random), { ok: false, why: 'exists' });
  assert.equal((await store.round('2026-12')).prize, '100 USDC');
  assert.equal((await setPrize(store, '2026-12', '', NOW)).ok, true);
  assert.equal((await store.round('2026-12')).prize, null);
  // Opened today for today: the commit exists before the day's first entry.
  assert.equal((await openRound(store, { month: '2026-11', from: '2026-11-21', to: '2026-11-30', winners: 1, prize: null }, NOW, random)).ok, true);
});

test('dedupe and one entry a day: repeats refused, other days counted, RXN’s own and skipped lines named back', async () => {
  const store = storeOf();
  await opened(store);
  const d1 = at('2026-12-01T18:00:00Z');
  const first = await addEntries(store, '2026-12', '2026-12-01', 'Alice Doe\n@alice\nFollow\n@Bob @carol\n@ALICE\n@rxn_gg\n@RXN_Wire', d1);
  assert.equal(first.ok, true);
  assert.deepEqual(first.added, ['alice', 'bob', 'carol']);
  assert.deepEqual(first.shut, ['rxn_gg', 'rxn_wire']);
  assert.deepEqual(first.skipped, ['Alice Doe', 'Follow']);
  const again = await addEntries(store, '2026-12', '2026-12-01', '@alice\n@dave', d1);
  assert.deepEqual(again.added, ['dave']);
  assert.deepEqual(again.repeats, ['alice']);
  const d2 = at('2026-12-02T18:00:00Z');
  const next = await addEntries(store, '2026-12', '2026-12-02', '@alice\n@bob', d2);
  assert.deepEqual(next.added, ['alice', 'bob'], 'a new day, a new entry');
  assert.equal(await store.count('2026-12'), 6);
  assert.deepEqual(await addEntries(store, '2026-12', '2026-12-03', '@erin', d2), { ok: false, why: 'day' }, 'a day that has not begun');
  assert.deepEqual(await addEntries(store, '2026-12', '2026-11-30', '@erin', d2), { ok: false, why: 'day' }, 'outside the window');
  assert.deepEqual(await addEntries(store, '2026-12', '2026-12-02', 'no handles here', d2), { ok: false, why: 'empty' });
  // Two pastes of the same day at once never enter one account twice: the store keeps the first.
  const [a, b] = await Promise.all([addEntries(store, '2026-12', '2026-12-02', '@zed', d2), addEntries(store, '2026-12', '2026-12-02', '@zed', d2)]);
  assert.equal([a, b].filter((r) => r.ok && r.added.includes('zed')).length, 1);
});

test('a paste sent again after its answer was lost: its entries are its own — counted, in the protocol, taken back with it', async () => {
  const store = storeOf();
  await opened(store);
  const t = at('2026-12-01T18:00:00Z');
  await addEntries(store, '2026-12', '2026-12-01', '@alice', t);
  // Paste 2's script ran, its reply never came: the keys hold paste 2, and no paste 2 was written.
  assert.deepEqual(await store.enter('2026-12', ['2026-12-01 bob', '2026-12-01 carol'], 2), ['2026-12-01 bob', '2026-12-01 carol']);
  assert.equal((await store.batches('2026-12')).length, 1);
  const again = await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob\n@carol', t);
  assert.equal(again.batch, 2);
  assert.deepEqual(again.added, ['bob', 'carol'], 'its own entries, not repeats');
  assert.deepEqual(again.repeats, ['alice'], 'paste 1 still holds alice');
  assert.equal((await store.notes('2026-12')).at(-1).added, 2, 'the protocol counts them');
  assert.equal((await undoBatch(store, '2026-12', 2, t)).removed, 2, 'and the paste takes them back');
  assert.deepEqual([...(await store.entries('2026-12')).keys()], ['2026-12-01 alice']);
});

test('a paste taken back removes only its own entries; an account out leaves the list, and comes back before the draw', async () => {
  const store = storeOf();
  await opened(store);
  const t = at('2026-12-01T18:00:00Z');
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob', t);
  const second = await addEntries(store, '2026-12', '2026-12-01', '@bob\n@carol', t);
  assert.equal((await undoBatch(store, '2026-12', second.batch, t)).removed, 1, 'bob stays: the first paste entered him');
  assert.deepEqual(await undoBatch(store, '2026-12', second.batch, t), { ok: false, why: 'undone' });
  assert.deepEqual(await takeOut(store, '2026-12', '@bob', 'answer', t), { ok: false, why: 'reason' }, 'no answer — only once a place is held');
  assert.equal((await takeOut(store, '2026-12', '@bob', 'accounts', t)).ok, true);
  const round = await store.round('2026-12');
  assert.deepEqual(roundList(round, await store.entries('2026-12')), ['2026-12-01 alice']);
  assert.deepEqual((await addEntries(store, '2026-12', '2026-12-01', '@bob', t)).shut, ['bob'], 'an account out is not entered again');
  assert.equal((await bringBack(store, '2026-12', 'bob', t)).ok, true);
  assert.deepEqual(roundList(await store.round('2026-12'), await store.entries('2026-12')), ['2026-12-01 alice', '2026-12-01 bob']);
});

test('the freeze: from its moment no entry goes in or out, written or not; the list and its hash are public from then, before the beacon', async () => {
  const store = storeOf();
  await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob\n@carol', at('2026-12-01T20:00:00Z'));
  await takeOut(store, '2026-12', '@carol', 'staff', at('2026-12-02T10:00:00Z'));
  // The last day is still pasted after the close, until the freeze.
  const late = await addEntries(store, '2026-12', '2026-12-31', '@dave', at('2027-01-01T09:00:00Z'));
  assert.deepEqual(late.added, ['dave']);
  // A clock that stands still: the real time the step takes does not carry a second early past the freeze's moment.
  const before = at('2027-01-01T11:59:59Z');
  assert.deepEqual(await freezeRound(store, '2026-12', before, () => before), { ok: false, why: 'notYet' });
  // From the freeze's moment the list is shut — before anyone writes the freeze down.
  const t = FREEZE + 60_000;
  assert.deepEqual(await addEntries(store, '2026-12', '2026-12-31', '@erin', t), { ok: false, why: 'frozen' });
  assert.deepEqual(await undoBatch(store, '2026-12', 1, t), { ok: false, why: 'frozen' });
  assert.deepEqual(await takeOut(store, '2026-12', '@bob', 'rules', t), { ok: false, why: 'frozen' });
  assert.deepEqual(await bringBack(store, '2026-12', '@carol', t), { ok: false, why: 'frozen' });
  assert.equal(await entriesText(store, '2026-12'), null, 'not public until the freeze is written');
  const frozen = await freezeRound(store, '2026-12', t);
  assert.equal(frozen.ok, true);
  const f = frozen.round.frozen;
  assert.equal(f.entries, 3);
  assert.equal(f.accounts, 3);
  assert.deepEqual(await freezeRound(store, '2026-12', t), { ok: false, why: 'frozen' });
  const text = await entriesText(store, '2026-12');
  assert.equal(text, '2026-12-01 alice\n2026-12-01 bob\n2026-12-31 dave');
  assert.equal(sha(text), f.listHash, 'the list served is the one whose hash froze');
  const answer = await entriesRoute({ store, prize: null, fixtures: false }, '2026-12');
  assert.equal(answer.status, 200);
  assert.match(answer.headers.get('Content-Disposition'), new RegExp(entriesFile('2026-12')));
  const read = await readRound(store, '2026-12', null, t, true);
  assert.equal(read.phase, 'frozen');
  assert.deepEqual(read.notes.at(-1), { ...read.notes.at(-1), kind: 'freeze', entries: 3, accounts: 3, listHash: f.listHash });
  assert.ok(!JSON.stringify(roundJson(read)).includes(SEED), 'the seed stays shut after the freeze');
});

test('the list served is only ever the one that froze: changed behind the console’s back, it is not served and cannot be drawn', async () => {
  const store = storeOf();
  const round = await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob', at('2026-12-01T20:00:00Z'));
  await freezeRound(store, '2026-12', FREEZE);
  // Someone with the database writes an entry in after the freeze.
  await store.enter('2026-12', ['2026-12-31 sneaky'], 99);
  assert.equal(await entriesText(store, '2026-12'), null, 'the hash no longer matches: nothing served');
  assert.equal((await entriesRoute({ store, prize: null, fixtures: false }, '2026-12')).status, 404);
  assert.deepEqual(await drawRound(store, '2026-12', beaconFor(round), BEACON_AT + 1, anyBeacon), { ok: false, why: 'list' });
});

test('the draw: only once frozen, only once drand’s round is out, only with that round as drand signed it', async () => {
  const store = storeOf();
  const round = await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob\n@carol', at('2026-12-01T20:00:00Z'));
  const beacon = beaconFor(round);
  assert.deepEqual(await drawRound(store, '2026-12', beacon, BEACON_AT + 1, anyBeacon), { ok: false, why: 'notFrozen' });
  await freezeRound(store, '2026-12', FREEZE);
  assert.deepEqual(await drawRound(store, '2026-12', beacon, BEACON_AT - 1, anyBeacon), { ok: false, why: 'beaconSoon' });
  assert.deepEqual(await drawRound(store, '2026-12', null, BEACON_AT + 1, anyBeacon), { ok: false, why: 'beacon' });
  assert.deepEqual(await drawRound(store, '2026-12', { ...beacon, round: beacon.round + 1 }, BEACON_AT + 1, anyBeacon), { ok: false, why: 'beacon' }, 'another round than the one named');
  // With the real check, a value no drand key signed is refused: no one hands the draw a number of their own.
  assert.deepEqual(await drawRound(store, '2026-12', beacon, BEACON_AT + 1), { ok: false, why: 'beacon' });
  assert.equal((await store.round('2026-12')).draw, null);
});

test('opened seed and beacon: the draw picks by the formula over seed, beacon and the frozen list; anyone redoes it with Node’s SHA-256', async () => {
  const store = storeOf();
  const round = await drawnRound(store, [
    ['2026-12-01', '@alice\n@bob\n@carol'],
    ['2026-12-02', '@alice\n@dave'],
    ['2026-12-15', '@erin\n@frank\n@alice'],
  ]);
  const d = round.draw;
  assert.equal(d.seed, SEED);
  assert.equal(commitOf(d.seed), round.commit, 'the seed opens the commit published before the start');
  assert.equal(d.beacon.round, round.beacon.round);
  const text = await entriesText(store, '2026-12');
  const lines = text.split('\n');
  assert.equal(sha(text), d.listHash);
  assert.equal(d.listHash, round.frozen.listHash, 'the draw read the list as it froze');
  assert.equal(d.entries, 8);
  assert.equal(d.accounts, 6);
  assert.deepEqual(d.places, drawOf(SEED, d.beacon.randomness, lines, 4), 'winner and three alternates, by the formula');
  // Anyone can redo it from the page's numbers: the same by hand, with Node's own SHA-256.
  let left = lines.map((l) => l.split(' ')[1]);
  for (const p of d.places) {
    const i = Number(BigInt(`0x${sha(`${SEED}:${d.beacon.randomness}:${d.listHash}:${p.place}`)}`) % BigInt(left.length));
    assert.equal(p.handle, left[i], `place ${p.place}`);
    left = left.filter((h) => h !== p.handle);
  }
  const close = BEACON_AT + 3_600_000;
  assert.deepEqual(await addEntries(store, '2026-12', '2026-12-31', '@late', close), { ok: false, why: 'drawn' });
  assert.deepEqual(await drawRound(store, '2026-12', beaconFor(round), close, anyBeacon), { ok: false, why: 'drawn' });
  const read = await readRound(store, '2026-12', null, close, true);
  const note = read.notes.find((n) => n.kind === 'draw');
  assert.equal(note.beacon, d.beacon.randomness, 'the protocol writes the beacon down');
  assert.equal(note.drand, d.beacon.round);
  assert.equal(note.seed, SEED);
});

test('the page’s check in Python, filled with a drawn round’s numbers, prints the same winners — with a newline left at the end of the file', async (t) => {
  const python = spawnSync('python3', ['--version']);
  if (python.status !== 0) return t.skip('python3 is not on this machine');
  const { checkOf } = await import('./page.ts');
  const store = storeOf();
  const round = await drawnRound(store, [
    ['2026-12-01', '@alice\n@bob\n@carol\n@dave'],
    ['2026-12-02', '@alice\n@erin'],
  ]);
  const d = round.draw;
  const dir = mkdtempSync(join(tmpdir(), 'rxn-giveaway-'));
  const file = entriesFile('2026-12');
  writeFileSync(join(dir, file), `${await entriesText(store, '2026-12')}\n`);
  const script = checkOf({ seed: d.seed, commit: round.commit, beacon: d.beacon.randomness, listHash: d.listHash, places: d.places.length, file });
  const run = spawnSync('python3', ['-I', '-c', script], { cwd: dir, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.stdout.replace(/\r/g, '').trim().split('\n'), d.places.map((p) => `${p.place} @${p.handle}`));
  // The blank one is valid Python too: it only waits for its numbers.
  const blank = spawnSync('python3', ['-I', '-c', `import ast\nast.parse(${JSON.stringify(checkOf())})`], { encoding: 'utf8' });
  assert.equal(blank.status, 0, blank.stderr);
});

test('after the draw: only a winner goes out, only for what anyone can check; no answer only after 7 days; the chain holds', async () => {
  const store = storeOf();
  const round = await drawnRound(store, [['2026-12-01', '@a1\n@a2\n@a3\n@a4\n@a5']]);
  const drawAt = round.draw.at;
  const [first, second] = round.draw.places;
  const DAY = 86_400_000;
  assert.deepEqual(await drawMore(store, '2026-12', drawAt), { ok: false, why: 'full' });
  assert.deepEqual(await takeOut(store, '2026-12', '@nobody', 'answer', drawAt + 8 * DAY), { ok: false, why: 'noPlace' });
  assert.deepEqual(await takeOut(store, '2026-12', second.handle, 'declined', drawAt), { ok: false, why: 'noPlace' }, 'an alternate is not a winner yet');
  for (const reason of ['rules', 'accounts', 'staff']) assert.deepEqual(await takeOut(store, '2026-12', first.handle, reason, drawAt), { ok: false, why: 'reason' }, `${reason}: not after the draw`);
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'answer', drawAt + 7 * DAY - 1), { ok: false, why: 'early' });
  assert.equal((await takeOut(store, '2026-12', first.handle, 'answer', drawAt + 7 * DAY)).place, 1);
  let read = await readRound(store, '2026-12', null, drawAt + 7 * DAY);
  assert.deepEqual(read.won.map((p) => p.handle), [second.handle]);
  // The second came to hold the place at the first's going out: their 7 days count from then.
  assert.deepEqual(await takeOut(store, '2026-12', second.handle, 'answer', drawAt + 10 * DAY), { ok: false, why: 'early' });
  assert.deepEqual(await takeOut(store, '2026-12', second.handle, 'country', drawAt + 10 * DAY), { ok: false, why: 'proof' }, 'a closed country only with their own post');
  assert.equal((await takeOut(store, '2026-12', second.handle, 'country', drawAt + 10 * DAY, `https://x.com/${second.handle}/status/${fixturePostId(drawAt + 9 * DAY)}`)).ok, true, 'a closed country in their own words');
  for (const p of round.draw.places.slice(2)) assert.equal((await takeOut(store, '2026-12', p.handle, 'declined', drawAt + 11 * DAY, `x.com/${p.handle}/status/${fixturePostId(drawAt + 11 * DAY - 60_000)}`)).ok, true);
  const more = await drawMore(store, '2026-12', drawAt + 12 * DAY);
  assert.equal(more.ok, true);
  assert.equal(more.place, 5);
  assert.deepEqual(await takeOut(store, '2026-12', more.handle, 'answer', drawAt + 18 * DAY), { ok: false, why: 'early' }, 'one more place drawn: 7 days from its drawing');
  read = await readRound(store, '2026-12', null, drawAt + 12 * DAY, true);
  assert.deepEqual(read.won.map((p) => p.handle), [more.handle]);
  assert.equal(read.holds, true);
  assert.deepEqual(read.notes.map((n) => n.kind), ['open', 'entries', 'freeze', 'draw', 'out', 'out', 'out', 'out', 'more']);
  // A note changed afterwards breaks the chain.
  const forged = read.notes.map((n, i) => (i === 3 ? { ...n, places: ['someone_else'] } : n));
  assert.equal(chainHolds(forged), false);
  assert.equal(parseNote(JSON.parse(JSON.stringify(read.notes[0]))).hash, read.notes[0].hash);
  assert.deepEqual(await removeRound(store, '2026-12'), { ok: false, why: 'drawn' });
});

test('a round opened before beacons reads with the beacon its days give, its first note’s hash intact; one drawn by the old formula does not read', () => {
  const v1 = { v: 1, month: '2026-12', from: '2026-12-01', to: '2026-12-31', winners: 1, prize: null, commit: sha(SEED), openedAt: NOW, draw: null, out: [] };
  const read = parseRound(v1);
  assert.equal(read.v, 2);
  assert.deepEqual(read.beacon, { chain: DRAND.chain, round: beaconRoundOf(v1) });
  assert.equal(read.frozen, null);
  assert.equal(parseRound({ ...v1, draw: { at: NOW, entries: 1, accounts: 1, listHash: sha('x'), seed: SEED, places: [] } }), null);
  const old = nextNote(null, { kind: 'open', from: '2026-12-01', to: '2026-12-31', winners: 1, commit: sha(SEED) }, NOW);
  const parsed = parseNote(JSON.parse(JSON.stringify(old)));
  assert.equal('beacon' in parsed, false, 'no beacon added to a note written without one');
  assert.equal(chainHolds([parsed]), true);
});

test('a round with no entry may be taken away whole; one with entries may not', async () => {
  const store = storeOf();
  await opened(store);
  assert.equal((await removeRound(store, '2026-12')).ok, true);
  assert.equal(await store.round('2026-12'), null);
  assert.equal(await store.seed('2026-12'), null);
  await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice', at('2026-12-01T20:00:00Z'));
  assert.deepEqual(await removeRound(store, '2026-12'), { ok: false, why: 'hasEntries' });
});

test('one writer at a time: a step while another holds the round’s lock is refused, nothing written', async () => {
  const store = storeOf();
  await opened(store);
  const token = await store.lock('2026-12', 10_000);
  assert.deepEqual(await addEntries(store, '2026-12', '2026-12-01', '@alice', at('2026-12-01T20:00:00Z')), { ok: false, why: 'busy' });
  await store.unlock('2026-12', token);
  assert.equal((await addEntries(store, '2026-12', '2026-12-01', '@alice', at('2026-12-01T20:00:00Z'))).ok, true);
});

test('the protocol: each note hashes its canonical JSON and points at the one before', () => {
  const a = nextNote(null, { kind: 'prize', prize: '50 USDC' }, 1);
  const b = nextNote(a, { kind: 'back', handle: 'bob' }, 2);
  assert.equal(a.prev, '0'.repeat(64));
  assert.equal(b.prev, a.hash);
  assert.equal(chainHolds([a, b]), true);
  assert.equal(chainHolds([b]), false);
  assert.equal(hashOf('x'), sha('x'));
  assert.equal(listText(['a', 'b']), 'a\nb');
});

test('the fixtures: two months drawn — one place passed on — last month frozen, this month open, every chain holding', async () => {
  resetFixtures();
  const store = await fixtureStore(NOW);
  const rounds = await readRounds(store, null, NOW, true);
  assert.deepEqual(rounds.map((r) => r.phase), ['open', 'frozen', 'drawn', 'drawn']);
  assert.ok(rounds.every((r) => r.holds));
  assert.ok(rounds[2].round.out.some((o) => o.reason === 'answer' && o.place === 1 && o.proof === null));
  assert.ok(rounds[3].round.out.some((o) => o.reason === 'declined' && o.place === 1 && o.proof.startsWith(`https://x.com/${o.handle}/status/`)), 'a winner who declined in a post');
  assert.equal(rounds[2].won.length, 1);
  assert.ok(rounds.every((r) => r.round.draw === null || sha(r.round.draw.seed) === r.round.commit));
  assert.ok(rounds.every((r) => r.round.draw === null || r.round.draw.listHash === r.round.frozen.listHash));
  assert.equal(sha(await entriesText(store, rounds[1].round.month)), rounds[1].round.frozen.listHash, 'the frozen month’s list is public');
  const list = await listRoute({ store, prize: null, fixtures: true, key: 'fixtures' }, NOW);
  assert.equal(list.status, 200);
  const body = await list.json();
  assert.equal(body.rounds.length, 4);
  assert.equal(body.rounds[0].draw, null);
  resetFixtures();
});

test('the page keeps what it read for 30 seconds, as the JSON does: a busy minute reads the store twice, not once a view', async () => {
  const { roundsOf, forgetReads, READ_TTL_MS } = await import('./page.ts');
  forgetReads();
  const inner = storeOf();
  await opened(inner);
  let reads = 0;
  const store = new Proxy(inner, { get: (o, k) => (k === 'months' ? () => ((reads += 1), o.months()) : o[k]) });
  const g = { store, prize: null, fixtures: false, key: 'giveaway:test:' };
  await roundsOf(g, NOW);
  await roundsOf(g, NOW + 10_000);
  await roundsOf(g, NOW + READ_TTL_MS - 1);
  assert.equal(reads, 1);
  await roundsOf(g, NOW + READ_TTL_MS);
  assert.equal(reads, 2);
  await roundsOf({ ...g, prize: '100 USDC' }, NOW + READ_TTL_MS);
  assert.equal(reads, 3, 'another prize, another read');
  forgetReads();
});

test('the page: null while off (the site’s 404); on the fixtures, every language says it whole — the formula, the countries, the past winners', async () => {
  const { giveawayPage } = await import('./page.ts');
  const { creatorPage } = await import('../creator-program/page.ts');
  const { LIVE_LOCALES } = await import('../../i18n/config.ts');
  assert.equal(await giveawayPage('en', {}, NOW), null);
  assert.equal(creatorPage('en', {}), null);
  resetFixtures();
  for (const locale of LIVE_LOCALES) {
    const view = await giveawayPage(locale, { RXN_GIVEAWAY: 'fixtures' }, NOW);
    assert.equal(view.current.length, 2, locale);
    const [open, frozen] = view.current;
    assert.equal(view.past.rounds.length, 2, locale);
    assert.ok(open.prize.includes('@RXN_GG'), `${locale}: no prize set — announced by @RXN_GG`);
    assert.ok(open.beacon.includes('drand') && open.beaconHref.includes(DRAND.chain), `${locale}: the beacon named`);
    assert.ok(open.beacon.includes(open.beaconHref.split('/').at(-1)), `${locale}: the round as drand writes it, digits only`);
    assert.equal(open.list, null, `${locale}: no list before the freeze`);
    assert.ok(frozen.phase === 'frozen' && frozen.listHash && frozen.list && !frozen.seed, `${locale}: frozen — the list and its hash, no seed`);
    assert.ok(view.fair.formula.includes('SHA-256("seed:beacon:listHash:k")'));
    assert.equal(view.fair.lines.length, 4);
    assert.ok(view.fair.check.includes('rstrip("\\n")') && view.fair.check.includes('beacon = ""'));
    assert.ok(view.closed.places.length >= 10, locale);
    assert.ok(view.past.rounds[0].passed.length === 1 && view.past.rounds[0].passed[0].proof === null, `${locale}: the place passed on is said; no answer needs no post`);
    const declined = view.past.rounds[1].passed[0];
    assert.ok(declined && /^https:\/\/x\.com\/demo_entrant\d+\/status\/\d+$/.test(declined.proof) && view.labels.proof, `${locale}: the winner’s post stands beside the place passed on`);
    assert.ok(view.past.rounds[1].protocol.some((n) => n.text.includes(declined.proof)), `${locale}: the protocol says the post`);
    assert.ok(view.past.rounds.every((r) => r.seed && r.beaconValue && r.list && r.check && r.holds), locale);
    assert.ok(view.past.rounds[0].protocol.some((n) => n.text.includes(view.past.rounds[0].beaconValue)), `${locale}: the protocol says the beacon`);
    assert.equal(view.rules.lines.length, 8);
    const text = JSON.stringify(view);
    assert.ok(!/\{[a-z]+\}/i.test(text.replace(/\{seed\}:\{beacon\}:\{list_hash\}:\{k\}/g, '')), `${locale}: a placeholder left unsaid`);
    const creators = creatorPage(locale, { RXN_CREATOR_PROGRAM: 'fixtures' });
    assert.ok(creators.get.lines.length === 3 && creators.applyHref.endsWith('/referrals#creator'), locale);
  }
  const en = await giveawayPage('en', { RXN_GIVEAWAY: 'fixtures', RXN_GIVEAWAY_PRIZE: '100 USDC' }, NOW);
  assert.equal(en.current[0].prize, '100 USDC', 'the deployment’s prize for a round with none of its own');
  assert.ok(en.closed.places.includes('United States') && en.closed.places.at(-1) === 'the Russian-occupied regions of Ukraine');
  resetFixtures();
});

test('the freeze is written an hour before the beacon at the latest: later it is refused, and a late one never draws; the prize stands from the freeze', async () => {
  const store = storeOf();
  const round = await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob\n@carol', at('2026-12-01T20:00:00Z'));
  const by = freezeByOf(round.beacon.round);
  assert.equal(by, drandTimeOf(round.beacon.round) - 3_600_000);
  assert.deepEqual(await setPrize(store, '2026-12', '$100 in USDC', FREEZE + 1), { ok: false, why: 'frozen' }, 'the list froze by the clock: the prize stands');
  assert.deepEqual(await freezeRound(store, '2026-12', by), { ok: false, why: 'late' });
  // A millisecond before the limit, on a clock that stands still: the real time the step takes would carry it past.
  assert.equal((await freezeRound(store, '2026-12', by - 1, () => by - 1)).ok, true);
  // A freeze written late by hand in the store (not through the desk) does not draw.
  const frozen = await store.round('2026-12');
  await store.putRound({ ...frozen, frozen: { ...frozen.frozen, at: by } });
  assert.deepEqual(await drawRound(store, '2026-12', beaconFor(round), BEACON_AT + 1, anyBeacon), { ok: false, why: 'lateFreeze' });
});

test('a paste is one script, however long: 2 000 names go in with one call and come back out with one, never a command a name', async () => {
  const redis = memoryRedis();
  const store = redisGiveawayStore(redis.call, 'giveaway:test:');
  await opened(store);
  const names = Array.from({ length: PASTE_MAX }, (_, i) => `@entrant${String(i).padStart(4, '0')}`);
  const t = at('2026-12-01T20:00:00Z');
  let from = redis.commands.length;
  const pasted = await addEntries(store, '2026-12', '2026-12-01', names.join('\n'), t);
  assert.equal(pasted.ok, true);
  assert.equal(pasted.added.length, PASTE_MAX);
  let used = redis.commands.slice(from);
  assert.equal(used.filter((c) => c === 'HSETNX').length, 0, 'no command a name');
  assert.equal(used.filter((c) => c === 'EVAL').length, 1, 'the whole paste in one script');
  assert.ok(used.length <= 12, `a paste of ${PASTE_MAX} names takes ${used.length} commands`);
  assert.equal(await store.count('2026-12'), PASTE_MAX);
  // A second paste the same day: the script still keeps the first holder of each entry.
  const again = await addEntries(store, '2026-12', '2026-12-01', `${names[0]}\n@newcomer`, t);
  assert.deepEqual(again.added, ['newcomer']);
  assert.deepEqual(again.repeats, ['entrant0000']);
  from = redis.commands.length;
  const undone = await undoBatch(store, '2026-12', pasted.batch, t);
  assert.equal(undone.removed, PASTE_MAX);
  used = redis.commands.slice(from);
  assert.equal(used.filter((c) => c === 'HGET' || c === 'HDEL').length, 0, 'taken back in one script too');
  assert.equal(used.filter((c) => c === 'EVAL').length, 1);
  assert.deepEqual([...(await store.entries('2026-12')).keys()], ['2026-12-01 newcomer'], 'only the other paste’s entry stays');
});

test('a step that outlived its lock writes nothing: the script checks the lock is still the step’s own', async () => {
  const store = storeOf();
  await opened(store);
  const t = at('2026-12-01T20:00:00Z');
  assert.equal((await addEntries(store, '2026-12', '2026-12-01', '@alice', t)).ok, true);
  // The lock ran out under the step and another writer holds it now: the step's token is no longer the lock.
  const stale = { ...store, lock: async () => 'a token that ran out' };
  assert.deepEqual(await addEntries(stale, '2026-12', '2026-12-01', '@bob\n@carol', t), { ok: false, why: 'busy' });
  assert.deepEqual(await undoBatch(stale, '2026-12', 1, t), { ok: false, why: 'busy' });
  assert.deepEqual([...(await store.entries('2026-12')).keys()], ['2026-12-01 alice']);
  assert.equal((await store.batches('2026-12')).length, 1, 'no paste written for the refused step');
  assert.deepEqual((await store.notes('2026-12')).map((n) => n.kind), ['open', 'entries'], 'nor a note');
  // The store's own calls without a token (the fixtures, a test writing behind the console's back) are not locked.
  assert.deepEqual(await store.enter('2026-12', ['2026-12-01 dave'], 9), ['2026-12-01 dave']);
  assert.equal(await store.enter('2026-12', ['2026-12-01 erin'], 9, 'not the lock'), null);
  assert.equal(await store.unenter('2026-12', ['2026-12-01 dave'], 9, 'not the lock'), null);
  assert.equal(await store.unenter('2026-12', ['2026-12-01 dave'], 9), 1);
});

test('the clock is read again inside the lock: a step asked just before the freeze that writes after it writes nothing', async () => {
  const store = storeOf();
  await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob', at('2026-12-01T20:00:00Z'));
  await takeOut(store, '2026-12', '@bob', 'staff', at('2026-12-02T10:00:00Z'));
  // Asked a second before the freeze; the lock and the reads took it past the freeze's moment.
  const asked = FREEZE - 1_000;
  const past = () => FREEZE;
  assert.deepEqual(await addEntries(store, '2026-12', '2026-12-31', '@carol', asked, past), { ok: false, why: 'frozen' });
  assert.deepEqual(await undoBatch(store, '2026-12', 1, asked, past), { ok: false, why: 'frozen' });
  assert.deepEqual(await takeOut(store, '2026-12', '@alice', 'rules', asked, '', past), { ok: false, why: 'frozen' });
  assert.deepEqual(await bringBack(store, '2026-12', '@bob', asked, past), { ok: false, why: 'frozen' });
  assert.deepEqual(await setPrize(store, '2026-12', '100 USDC', asked, past), { ok: false, why: 'frozen' });
  const round = await store.round('2026-12');
  assert.deepEqual(roundList(round, await store.entries('2026-12')), ['2026-12-01 alice'], 'the list as it was');
  assert.equal(round.prize, null);
  assert.deepEqual((await store.notes('2026-12')).map((n) => n.kind), ['open', 'entries', 'out'], 'nothing written, nothing noted');
  // A step whose writes land before the freeze goes in.
  assert.deepEqual((await addEntries(store, '2026-12', '2026-12-31', '@carol', FREEZE - 60_000)).added, ['carol']);
  // The step's clock is the moment it was asked, moved on by the time it took: in production, Date.now().
  let real = 5_000;
  const clock = clockFrom(FREEZE - 10, () => real);
  assert.equal(clock(), FREEZE - 10);
  real += 25;
  assert.equal(clock(), FREEZE + 15);
});

test('after the draw «declined» and «a closed country» need the winner’s own post on X, kept in the round, the protocol and the page', async () => {
  const store = storeOf();
  const round = await drawnRound(store, [['2026-12-01', '@a1\n@a2\n@a3\n@a4\n@a5']]);
  const [first, second] = round.draw.places;
  const t = round.draw.at + 86_400_000;
  assert.deepEqual([...PROOF_REASONS].sort(), ['country', 'declined']);
  for (const proof of ['', 'https://x.com/someone_else/status/123', `https://x.com/${first.handle}`, `https://evil.example/${first.handle}/status/1`, `https://x.com/${first.handle}/likes`, 'not a link']) {
    assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'declined', t, proof), { ok: false, why: 'proof' }, proof || 'no proof');
  }
  assert.equal((await store.round('2026-12')).out.length, 0, 'nothing written without the proof');
  const id = fixturePostId(t - 3_600_000);
  const done = await takeOut(store, '2026-12', first.handle, 'declined', t, `https://twitter.com/${first.handle.toUpperCase()}/status/${id}/photo/1?s=20`);
  assert.equal(done.ok, true);
  assert.equal(done.proof, `https://x.com/${first.handle}/status/${id}`, 'kept as x.com, the author, the number');
  const kept = await store.round('2026-12');
  assert.deepEqual(kept.out[0], { handle: first.handle, reason: 'declined', at: t, place: 1, proof: done.proof });
  const read = await readRound(store, '2026-12', null, t, true);
  assert.equal(read.notes.at(-1).proof, done.proof, 'the protocol keeps the link under its hash');
  assert.equal(read.holds, true);
  assert.deepEqual(read.won.map((p) => p.handle), [second.handle]);
  assert.equal(roundJson(read).out[0].proof, done.proof, 'and the JSON shows it');
  // «No answer» needs none: its 7 days are its proof; before the draw no out carries one.
  assert.equal((await takeOut(store, '2026-12', second.handle, 'answer', t + 7 * 86_400_000)).proof, null);
});

test('a proof is a post of the winner’s own account on X; old outs and notes without one still read, with their hashes', () => {
  assert.equal(proofOf('https://x.com/alice/status/123', 'alice'), 'https://x.com/alice/status/123');
  assert.equal(proofOf(' x.com/Alice/status/123?s=46&t=abc ', 'alice'), 'https://x.com/alice/status/123');
  assert.equal(proofOf('https://mobile.twitter.com/alice/statuses/123', 'alice'), 'https://x.com/alice/status/123');
  assert.equal(proofOf('https://x.com/alice/status/123/photo/1', 'alice'), 'https://x.com/alice/status/123');
  for (const bad of ['https://x.com/bob/status/123', 'https://x.com/i/status/123', 'https://x.com/alice', 'https://x.com.evil.example/alice/status/1', 'https://user@x.com/alice/status/1', 'https://x.com:8443/alice/status/1', 'javascript:alert(1)', 'ftp://x.com/alice/status/1', 'https://x.com/alice/status/12a', null, 42]) {
    assert.equal(proofOf(bad, 'alice'), null, String(bad));
  }
  const out = { handle: 'alice', reason: 'declined', at: 1, place: 1 };
  const base = { v: 2, month: '2026-12', from: '2026-12-01', to: '2026-12-31', winners: 1, prize: null, commit: sha(SEED), beacon: { chain: DRAND.chain, round: 1 }, openedAt: 1, frozen: null, draw: null };
  assert.equal(parseRound({ ...base, out: [out] }).out[0].proof, null, 'an out kept before proofs');
  assert.equal(parseRound({ ...base, out: [{ ...out, proof: 'https://x.com/alice/status/9' }] }).out[0].proof, 'https://x.com/alice/status/9');
  assert.equal(parseRound({ ...base, out: [{ ...out, proof: 'https://x.com/mallory/status/9' }] }), null, 'a kept proof of another account does not read');
  const old = nextNote(null, { kind: 'out', handle: 'alice', reason: 'declined', place: 1 }, 1);
  const parsed = parseNote(JSON.parse(JSON.stringify(old)));
  assert.equal('proof' in parsed, false, 'no proof added to a note written without one');
  assert.equal(chainHolds([parsed]), true);
  const withProof = nextNote(null, { kind: 'out', handle: 'alice', reason: 'declined', place: 1, proof: 'https://x.com/alice/status/9' }, 1);
  assert.equal(chainHolds([parseNote(JSON.parse(JSON.stringify(withProof)))]), true);
  assert.equal(parseNote({ ...withProof, proof: 'https://x.com/mallory/status/9' }), null);
});

/** A post's number made at `ms`: X's snowflake, the time above the low 22 bits; `low` — the worker and sequence below. */
const postId = (ms, low = 0n) => String(((BigInt(ms) - X_EPOCH_MS) << 22n) | low);
/** The highest number a millisecond holds. */
const LAST = 0x3fffffn;

test('a post’s time is read from its number alone: (number >> 22) + X’s epoch', () => {
  assert.equal(X_EPOCH_MS, 1288834974657n);
  assert.equal(postTimeOf('1860000000000000001'), at('2024-11-22T16:38:51.785Z'), 'the number the old fixtures carried: November 2024');
  assert.equal(postTimeOf('https://x.com/alice/status/1860000000000000001'), at('2024-11-22T16:38:51.785Z'), 'a kept link reads the same');
  assert.equal(postTimeOf(postId(NOW)), NOW);
  assert.equal(postTimeOf(postId(NOW, LAST)), NOW, 'the low 22 bits are not time');
  assert.equal(postTimeOf(postId(NOW + 1)), NOW + 1);
  assert.equal(postTimeOf('20'), Number(X_EPOCH_MS), 'a number from before X’s snowflakes reads as 2010');
  assert.equal(postTimeOf(fixturePostId(NOW)), NOW, 'the fixtures’ made-up number is dated as asked');
  for (const bad of ['', 'abc', '12a', 'https://x.com/alice', 'https://evil.example/alice/status/1', `${'1'.repeat(26)}`]) assert.equal(postTimeOf(bad), null, bad);
});

test('a proof is made from the round’s opening up to now — a millisecond either side is refused', () => {
  const link = (ms, low) => `https://x.com/alice/status/${postId(ms, low)}`;
  const now = NOW + 40 * 86_400_000;
  assert.equal(proofAgeOf(link(NOW - 1, LAST), NOW, now), 'old', 'the last post of the millisecond before the opening');
  assert.equal(proofAgeOf(link(NOW), NOW, now), null, 'the first post of the opening’s millisecond');
  assert.equal(proofAgeOf(link(now, LAST), NOW, now), null, 'the last post of now’s millisecond');
  assert.equal(proofAgeOf(link(now + 1), NOW, now), 'ahead', 'the first post of the millisecond after now');
  assert.equal(proofAgeOf('https://x.com/alice/status/20', NOW, now), 'old', 'a number from 2010');
  assert.equal(proofAgeOf(`https://x.com/alice/status/${'9'.repeat(25)}`, NOW, now), 'ahead', 'a number no post has reached');
  assert.equal(proofAgeOf('not a link', NOW, now), 'old', 'no number, no time: never a proof');
});

test('after the draw a post from before the round opened, or from after the step, takes no winner out; nothing written', async () => {
  const store = storeOf();
  const round = await drawnRound(store, [['2026-12-01', '@a1\n@a2\n@a3\n@a4\n@a5']]);
  const [first, second] = round.draw.places;
  const t = round.draw.at + 86_400_000;
  const post = (handle, ms, low) => `https://x.com/${handle}/status/${postId(ms, low)}`;
  assert.equal(round.openedAt, NOW, 'the round opened at NOW');
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'declined', t, post(first.handle, NOW - 1, LAST)), { ok: false, why: 'proofOld' }, 'a millisecond before the round opened');
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'declined', t, `x.com/${first.handle}/status/1860000000000000001`), { ok: false, why: 'proofOld' }, 'a post of 2024 under the winner’s name');
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'country', t, `https://x.com/${first.handle}/status/20`), { ok: false, why: 'proofOld' }, 'a number from 2010');
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'declined', t, post(first.handle, t + 1)), { ok: false, why: 'proofAhead' }, 'a millisecond after the step');
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'declined', t, `https://x.com/${first.handle}/status/${'9'.repeat(25)}`), { ok: false, why: 'proofAhead' });
  // The name in the path is still checked first: a post of another account, of any time, is no proof.
  assert.deepEqual(await takeOut(store, '2026-12', first.handle, 'declined', t, post('someone_else', NOW + 1)), { ok: false, why: 'proof' });
  assert.equal((await store.round('2026-12')).out.length, 0, 'nothing written');
  assert.deepEqual((await store.notes('2026-12')).map((n) => n.kind), ['open', 'entries', 'freeze', 'draw'], 'nothing noted');
  const opening = await takeOut(store, '2026-12', first.handle, 'declined', t, post(first.handle, NOW));
  assert.equal(opening.ok, true, 'made the very millisecond the round opened');
  assert.equal(postTimeOf(opening.proof), NOW);
  assert.equal((await takeOut(store, '2026-12', second.handle, 'country', t, post(second.handle, t, LAST))).ok, true, 'made the very millisecond of the step');
  assert.equal((await readRound(store, '2026-12', null, t, true)).holds, true);
});

test('the freeze reads the clock inside its lock: a press just before the limit that got its list after it is late; the freeze is dated by its write', async () => {
  const store = storeOf();
  const round = await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice\n@bob', at('2026-12-01T20:00:00Z'));
  const by = freezeByOf(round.beacon.round);
  // Pressed 10 ms before the limit; the lock came 25 ms later.
  assert.deepEqual(await freezeRound(store, '2026-12', by - 10, () => by + 15), { ok: false, why: 'late' });
  // In time at the lock, past the limit once the list was read: the write's own clock decides.
  const reads = [by - 1, by];
  assert.deepEqual(await freezeRound(store, '2026-12', by - 5, () => reads.shift()), { ok: false, why: 'late' });
  assert.equal(reads.length, 0, 'the clock read at the lock and again before the write');
  assert.equal((await store.round('2026-12')).frozen, null, 'nothing written');
  assert.deepEqual((await store.notes('2026-12')).map((n) => n.kind), ['open', 'entries']);
  // Pressed 10 ms before the freeze's moment, its lock past it: the list no longer changes, so the freeze goes in — dated by the clock.
  const done = await freezeRound(store, '2026-12', FREEZE - 10, () => FREEZE + 5);
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.round.frozen.at, FREEZE + 5);
  assert.equal((await store.notes('2026-12')).at(-1).at, FREEZE + 5, 'the protocol dates it the same');
  // Without a clock given: the press's moment moved on by the time the step took.
  const other = storeOf();
  await opened(other);
  await addEntries(other, '2026-12', '2026-12-01', '@alice', at('2026-12-01T20:00:00Z'));
  const plain = await freezeRound(other, '2026-12', FREEZE);
  assert.ok(plain.ok && plain.round.frozen.at >= FREEZE && plain.round.frozen.at < FREEZE + 5_000, JSON.stringify(plain));
});

test('the rules and the docs say it in every language: the winner’s post is one made after the giveaway opened', async () => {
  const { giveawayPage } = await import('./page.ts');
  const { LIVE_LOCALES } = await import('../../i18n/config.ts');
  const { chapterOf } = await import('../docs/content/index.ts');
  const { standing, wordsOf } = await import('../docs/text.ts');
  const { docFacts } = await import('../docs/facts.ts');
  const on = Object.fromEntries(Object.keys(docFacts('en', {}).flags).map((k) => [k, true]));
  const AFTER = {
    en: 'made after the giveaway opened',
    uk: 'написаний після старту розіграшу',
    ru: 'написанный после старта розыгрыша',
    es: 'hecha después de que abrió el sorteo',
    fr: 'faite après l’ouverture du tirage au sort',
    pt: 'feito depois de o sorteio abrir',
    tr: 'çekiliş açıldıktan sonra yazdığı',
    id: 'yang dibuat setelah undian dibuka',
    vi: 'người thắng viết sau khi giveaway mở',
    ja: '企画の開始後に当選者本人が書いた',
    ko: '추첨이 열린 뒤 당첨자 본인이 쓴',
    zh: '在抽奖开始后发布的',
  };
  assert.deepEqual(Object.keys(AFTER).sort(), [...LIVE_LOCALES].sort(), 'all 12 languages');
  for (const locale of LIVE_LOCALES) {
    const view = await giveawayPage(locale, { RXN_GIVEAWAY: 'fixtures' }, NOW);
    assert.equal(view.rules.lines.filter((l) => l.includes(AFTER[locale])).length, 1, `${locale}: the page’s rule`);
    const docs = standing(chapterOf(locale, 'partners').chapter.blocks, on).flatMap(wordsOf);
    assert.equal(docs.filter((w) => w.includes(AFTER[locale])).length, 1, `${locale}: the docs`);
  }
});

test('a list waits for its freeze from the freeze’s moment until an hour before the beacon, then is missed; the fixtures wait inside that window', async () => {
  const store = storeOf();
  const round = await opened(store);
  await addEntries(store, '2026-12', '2026-12-01', '@alice', at('2026-12-01T20:00:00Z'));
  const by = freezeByOf(round.beacon.round);
  assert.equal(freezeWaitOf(round, FREEZE - 1), null);
  assert.deepEqual(freezeWaitOf(round, FREEZE), { month: '2026-12', opens: FREEZE, by, state: 'due' });
  assert.equal(by - FREEZE, 11 * 3_600_000, 'about 11 hours to press');
  assert.equal(callOf(freezeWaitOf(round, by - LAST_CALL_MS), by - LAST_CALL_MS), 'last');
  assert.deepEqual((await freezeDues(store, by)).map((d) => [d.state, d.entries]), [['late', 1]]);
  assert.deepEqual(await freezeDues(store, by + LATE_SAID_MS), []);
  // The fixtures on the day after a month: last month waits for the press inside its window, frozen once it shut.
  resetFixtures();
  const inside = await fixtureStore(FREEZE + 3_600_000);
  const dues = await freezeDues(inside, FREEZE + 3_600_000);
  assert.deepEqual(dues.map((d) => [d.month, d.state]), [['2026-12', 'due']]);
  assert.ok(dues[0].entries > 0);
  resetFixtures();
  const after = await fixtureStore(by + 60_000);
  assert.deepEqual(await freezeDues(after, by + 60_000), []);
  assert.ok((await after.round('2026-12')).frozen, 'frozen in time, as the console would have');
  resetFixtures();
});
