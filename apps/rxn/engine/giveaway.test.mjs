import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import {
  accountsOf,
  addOf,
  ALTERNATES,
  ANSWER_MS,
  BEACON_GAP_MS,
  beaconRoundOf,
  closesAt,
  commitOf,
  dayTakes,
  DRAND,
  drandRoundAt,
  drandTimeOf,
  drawOf,
  entryKey,
  entryOf,
  handleOf,
  handlesOf,
  freezesAt,
  FREEZE_GRACE_MS,
  listOf,
  listOpen,
  listText,
  monthWindow,
  phaseOf,
  seedOpens,
  windowOk,
  winnersOf,
  wonAt,
} from './giveaway.ts';
import { bountyMicroOf, CREATOR, earnedOf, qualifiedOf, qualifies } from './creator-program.ts';

/** The formula as the page prints it, with Node's own SHA-256 — not the engine's — so the two are held equal. */
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
function drawByHand(seed, beacon, lines, count) {
  const listHash = sha(lines.join('\n'));
  let left = lines.map((l) => l.split(' ')[1]);
  const out = [];
  for (let k = 1; k <= count && left.length; k += 1) {
    const i = Number(BigInt(`0x${sha(`${seed}:${beacon}:${listHash}:${k}`)}`) % BigInt(left.length));
    out.push(left[i]);
    const won = left[i];
    left = left.filter((h) => h !== won);
  }
  return out;
}

const SEED = 'a3f1c2d4e5b60718293a4b5c6d7e8f90112233445566778899aabbccddeeff00';
/** A made-up beacon: drand's randomness has the same shape — 64 hex digits. */
const BEACON = sha('a made-up drand signature');
const DAY = 86_400_000;
const at = (iso) => Date.parse(iso);

test('a handle is read as X writes one: 1–15 letters, digits, underscores, lower case', () => {
  assert.equal(handleOf('@RXN_Fan'), 'rxn_fan');
  assert.equal(handleOf('  trader42 '), 'trader42');
  assert.equal(handleOf('@this_is_sixteen'), 'this_is_sixteen', 'fifteen is the most');
  assert.equal(handleOf('@this_is_sixteen1'), null);
  assert.equal(handleOf('@bad-name'), null);
  assert.equal(handleOf(''), null);
  assert.equal(handleOf(7), null);
});

test('a paste counts only lines made of @handles: names, bios and buttons are skipped and named back', () => {
  const pasted = ['Alice Doe', '@alice', 'Follow', '@Bob, @carol', 'love @rxn_gg and perps', '@ALICE', '', '  @dave  '].join('\n');
  const { handles, skipped } = handlesOf(pasted);
  assert.deepEqual(handles, ['alice', 'bob', 'carol', 'dave']);
  assert.deepEqual(skipped, ['Alice Doe', 'Follow', 'love @rxn_gg and perps']);
});

test('dedupe: one entry per account a day — repeats in the paste and on the day are refused, other days are not', () => {
  const entered = new Set([entryKey('2026-12-03', 'alice')]);
  const day3 = addOf(entered, '2026-12-03', ['alice', 'bob', 'Bob', 'bob', 'carol']);
  assert.deepEqual(day3.added, ['bob', 'carol']);
  assert.deepEqual(day3.repeats, ['alice', 'bob', 'bob']);
  const day4 = addOf(entered, '2026-12-04', ['alice', 'bob']);
  assert.deepEqual(day4.added, ['alice', 'bob'], 'the same account enters again on another day');
});

test('accounts RXN runs or took out are not entered at all', () => {
  const r = addOf(new Set(), '2026-12-03', ['rxn_gg', 'alice', 'cheater', 'cheater'], new Set(['rxn_gg', 'cheater']));
  assert.deepEqual(r.added, ['alice']);
  assert.deepEqual(r.shut, ['rxn_gg', 'cheater']);
});

test('the list is every entry once, sorted by code unit, accounts out left out', () => {
  const keys = ['2026-12-04 bob', '2026-12-03 zed', '2026-12-03 alice', '2026-12-03 alice', 'junk', '2026-12-04 out_one'];
  assert.deepEqual(listOf(keys, new Set(['out_one'])), ['2026-12-03 alice', '2026-12-03 zed', '2026-12-04 bob']);
  assert.deepEqual(entryOf('2026-12-03 alice'), { day: '2026-12-03', handle: 'alice' });
  assert.equal(entryOf('2026-12-03 alice extra'), null);
});

test('closed and opened seed: the commit is SHA-256 of the seed; only that seed opens it', () => {
  const commit = commitOf(SEED);
  assert.equal(commit, sha(SEED));
  assert.match(commit, /^[0-9a-f]{64}$/);
  assert.equal(seedOpens(SEED, commit), true);
  assert.equal(seedOpens(SEED.replace(/0$/, '1'), commit), false);
  assert.equal(seedOpens(SEED.toUpperCase(), commit), false, 'a seed is written in lower case');
  assert.throws(() => drawOf('not a seed', BEACON, ['2026-12-03 alice'], 1));
  assert.throws(() => drawOf(SEED, 'not a beacon', ['2026-12-03 alice'], 1));
});

test('the draw is the printed formula: Node’s SHA-256 by hand over «seed:beacon:listHash:k» picks the same accounts', () => {
  const lines = listOf(['2026-12-01 alice', '2026-12-01 bob', '2026-12-02 alice', '2026-12-02 carol', '2026-12-03 dave', '2026-12-03 erin', '2026-12-04 bob']);
  const places = drawOf(SEED, BEACON, lines, 4);
  assert.deepEqual(
    places.map((p) => p.handle),
    drawByHand(SEED, BEACON, lines, 4),
  );
  assert.equal(listText(lines), lines.join('\n'));
  // Each place says where it fell: the index among how many entries were left.
  assert.equal(places[0].of, lines.length);
  for (const p of places) assert.ok(p.index >= 0 && p.index < p.of);
});

test('the draw is the same for the same seed, beacon and list, and a longer draw only adds places after', () => {
  const lines = listOf(Array.from({ length: 40 }, (_, i) => `2026-12-${String((i % 28) + 1).padStart(2, '0')} user${i % 17}`));
  const three = drawOf(SEED, BEACON, lines, 3);
  const six = drawOf(SEED, BEACON, lines, 6);
  assert.deepEqual(six.slice(0, 3), three);
  assert.deepEqual(drawOf(SEED, BEACON, lines, 6), six);
  // Another seed, another draw; another beacon, another draw (with this list the places differ).
  assert.notDeepEqual(drawOf('0'.repeat(63) + '1', BEACON, lines, 6), six);
  assert.notDeepEqual(drawOf(SEED, sha('another beacon'), lines, 6), six);
});

test('the seed alone does not steer the draw: whoever knows it cannot tell the winner of a list until the beacon is out', () => {
  // The same seed and list, a thousand beacons: the first place goes to every account, about as often as its entries say.
  const lines = listOf(['2026-12-01 a', '2026-12-01 b', '2026-12-01 c', '2026-12-01 d']);
  const wins = new Map();
  for (let i = 0; i < 1000; i += 1) {
    const h = drawOf(SEED, sha(`beacon ${i}`), lines, 1)[0].handle;
    wins.set(h, (wins.get(h) ?? 0) + 1);
  }
  assert.equal(wins.size, 4);
  for (const [h, n] of wins) assert.ok(n > 180 && n < 320, `${h} won ${n} of 1000`);
});

test('one account wins one place; the draw stops when the accounts run out', () => {
  const lines = listOf(['2026-12-01 alice', '2026-12-02 alice', '2026-12-03 alice', '2026-12-01 bob']);
  const places = drawOf(SEED, BEACON, lines, 10);
  assert.equal(places.length, 2);
  assert.equal(new Set(places.map((p) => p.handle)).size, 2);
  assert.equal(accountsOf(lines), 2);
  assert.deepEqual(drawOf(SEED, BEACON, [], 3), []);
});

test('more days entered is more entries: over many seeds the account with three days wins about three times as often', () => {
  const lines = listOf(['2026-12-01 often', '2026-12-02 often', '2026-12-03 often', '2026-12-01 once']);
  let often = 0;
  for (let i = 0; i < 400; i += 1) if (drawOf(sha(`seed ${i}`), BEACON, lines, 1)[0].handle === 'often') often += 1;
  assert.ok(often > 250 && often < 350, `often won ${often} of 400`);
});

test('a winner out passes the place to the next drawn; short says how many places the draw cannot fill', () => {
  const lines = listOf(['2026-12-01 a', '2026-12-01 b', '2026-12-01 c', '2026-12-01 d', '2026-12-01 e']);
  const places = drawOf(SEED, BEACON, lines, 1 + ALTERNATES);
  const first = winnersOf(places, 1, new Set());
  assert.deepEqual(first.won, [places[0]]);
  const after = winnersOf(places, 1, new Set([places[0].handle]));
  assert.deepEqual(after.won, [places[1]]);
  assert.equal(winnersOf(places, 1, new Set(places.map((p) => p.handle))).short, 1);
});

test('the window: a calendar month by default, its days in order inside the month, closing after the last day', () => {
  assert.deepEqual(monthWindow('2026-12'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(monthWindow('2028-02'), { from: '2028-02-01', to: '2028-02-29' });
  assert.equal(windowOk('2026-12', { from: '2026-12-05', to: '2026-12-20' }), true);
  assert.equal(windowOk('2026-12', { from: '2026-12-20', to: '2026-12-05' }), false);
  assert.equal(windowOk('2026-12', { from: '2026-11-30', to: '2026-12-05' }), false);
  assert.equal(windowOk('2026-02', { from: '2026-02-01', to: '2026-02-30' }), false);
  assert.equal(closesAt({ from: '2026-12-01', to: '2026-12-31' }), at('2027-01-01T00:00:00Z'));
  assert.throws(() => monthWindow('2026-13'));
});

test('phases and days that take entries: soon, open, closed, frozen, drawn — never a future day, never after the freeze', () => {
  const w = { from: '2026-12-01', to: '2026-12-31' };
  assert.equal(phaseOf(w, false, false, at('2026-11-30T23:59:59Z')), 'soon');
  assert.equal(phaseOf(w, false, false, at('2026-12-01T00:00:00Z')), 'open');
  assert.equal(phaseOf(w, false, false, at('2026-12-31T23:59:59Z')), 'open');
  assert.equal(phaseOf(w, false, false, at('2027-01-01T00:00:00Z')), 'closed');
  assert.equal(phaseOf(w, true, false, at('2027-01-01T12:00:00Z')), 'frozen');
  assert.equal(phaseOf(w, true, true, at('2027-01-02T00:00:00Z')), 'drawn');
  const now = at('2026-12-10T12:00:00Z');
  assert.equal(dayTakes(w, '2026-12-10', false, now), true);
  assert.equal(dayTakes(w, '2026-12-11', false, now), false, 'a day that has not begun');
  assert.equal(dayTakes(w, '2026-11-30', false, now), false, 'outside the window');
  assert.equal(dayTakes(w, '2026-12-31', false, at('2027-01-01T11:59:59Z')), true, 'the last day may still be pasted after the close, until the freeze');
  assert.equal(dayTakes(w, '2026-12-31', false, at('2027-01-01T12:00:00Z')), false, 'not from the freeze’s moment, written or not');
  assert.equal(dayTakes(w, '2026-12-10', true, now), false, 'nothing once frozen');
});

test('the freeze: 12 hours after the last day ends; from then on the list does not change, frozen in writing or not', () => {
  const w = { from: '2026-12-01', to: '2026-12-31' };
  assert.equal(FREEZE_GRACE_MS, 12 * 3_600_000);
  assert.equal(freezesAt(w), at('2027-01-01T12:00:00Z'));
  assert.equal(listOpen(w, false, at('2027-01-01T11:59:59Z')), true);
  assert.equal(listOpen(w, false, at('2027-01-01T12:00:00Z')), false);
  assert.equal(listOpen(w, true, at('2026-12-15T00:00:00Z')), false, 'a list written frozen is frozen');
});

test('the beacon: drand quicknet’s round, counted from its genesis and period; named at opening, out 12 hours after the freeze', () => {
  assert.equal(DRAND.chain, '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971');
  assert.equal(DRAND.period, 3);
  assert.equal(drandTimeOf(1), DRAND.genesis * 1000);
  assert.equal(drandRoundAt(DRAND.genesis * 1000), 1);
  assert.equal(drandRoundAt(0), 1);
  assert.equal(drandRoundAt(DRAND.genesis * 1000 + 1), 2, 'the earliest drand round at or after a moment');
  assert.equal(drandRoundAt((DRAND.genesis + 3) * 1000), 2);
  for (const ms of [at('2027-01-02T00:00:00Z'), at('2027-01-02T00:00:01Z'), at('2027-01-02T00:00:02.500Z')]) {
    const r = drandRoundAt(ms);
    assert.ok(drandTimeOf(r) >= ms && drandTimeOf(r - 1) < ms, `round ${r} for ${new Date(ms).toISOString()}`);
  }
  const w = { from: '2026-12-01', to: '2026-12-31' };
  const r = beaconRoundOf(w);
  assert.equal(BEACON_GAP_MS, 12 * 3_600_000);
  assert.ok(drandTimeOf(r) >= freezesAt(w) + BEACON_GAP_MS);
  assert.equal(new Date(drandTimeOf(r)).toISOString().slice(0, 13), '2027-01-02T00', 'December’s beacon comes out at the start of January 2');
  // Counted by hand from the published genesis: round = ceil((t − genesis) / 3) + 1.
  assert.equal(r, Math.ceil((Date.parse('2027-01-02T00:00:00Z') / 1000 - 1_692_803_367) / 3) + 1);
});

test('no answer counts from when the account came to hold a winner’s place, not from the draw', () => {
  const places = [
    { place: 1, handle: 'first', index: 0, of: 5 },
    { place: 2, handle: 'second', index: 0, of: 4 },
    { place: 3, handle: 'third', index: 0, of: 3 },
    { place: 4, handle: 'fourth', index: 0, of: 2 },
    { place: 5, handle: 'fifth', index: 0, of: 1 },
  ];
  const draw = at('2027-01-02T10:00:00Z');
  const drawnAt = new Map(places.slice(0, 4).map((p) => [p.handle, draw]));
  drawnAt.set('fifth', draw + 20 * DAY);
  assert.deepEqual([...wonAt(places, 1, [], drawnAt)], [['first', draw]]);
  const outs = [
    { handle: 'first', at: draw + 8 * DAY },
    { handle: 'second', at: draw + 16 * DAY },
    { handle: 'third', at: draw + 17 * DAY },
    { handle: 'fourth', at: draw + 18 * DAY },
  ];
  const since = wonAt(places, 1, outs, drawnAt);
  assert.equal(since.get('first'), draw);
  assert.equal(since.get('second'), draw + 8 * DAY, 'the place passed on when the first winner went out');
  assert.equal(since.get('third'), draw + 16 * DAY);
  assert.equal(since.get('fifth'), draw + 20 * DAY, 'a place drawn later: from the moment it was drawn');
  assert.equal(ANSWER_MS, 7 * DAY);
});

test('creator programme: a trader counts once joined since the author was in and traded on two different days', () => {
  const since = at('2026-12-01T10:00:00Z');
  const d = (iso) => at(`${iso}T00:00:00Z`);
  assert.equal(qualifies({ at: d('2026-12-01'), firstAt: d('2026-12-02'), lastAt: d('2026-12-05') }, since), true, 'the join on the day the author was let in counts');
  assert.equal(qualifies({ at: d('2026-12-02'), firstAt: d('2026-12-02'), lastAt: d('2026-12-02') }, since), false, 'one day of trading');
  assert.equal(qualifies({ at: d('2026-11-30'), firstAt: d('2026-12-02'), lastAt: d('2026-12-05') }, since), false, 'joined before the programme');
  assert.equal(qualifies({ at: d('2026-12-02'), firstAt: null, lastAt: null }, since), false, 'no trade');
  assert.equal(qualifies({ at: d('2026-12-02'), firstAt: d('2026-12-02'), lastAt: d('2026-12-09'), out: true }, since), false, 'a join the rules took back');
  assert.equal(qualifiedOf([{ at: d('2026-12-02'), firstAt: d('2026-12-02'), lastAt: d('2026-12-03') }, { at: d('2026-12-02'), firstAt: d('2026-12-04'), lastAt: d('2026-12-04') }], since), 1);
  assert.equal(CREATOR.days, 2);
});

test('creator programme: a bounty is USDC to six places with a ceiling, and the sum is count times bounty', () => {
  assert.equal(bountyMicroOf('10'), 10_000_000);
  assert.equal(bountyMicroOf('2.5'), 2_500_000);
  assert.equal(bountyMicroOf(undefined), null);
  assert.equal(bountyMicroOf('0'), null);
  assert.equal(bountyMicroOf('-5'), null);
  assert.equal(bountyMicroOf('5000'), null, 'above the ceiling');
  assert.equal(earnedOf(3, 10_000_000), 30_000_000);
  assert.equal(earnedOf(0, 10_000_000), 0);
  assert.equal(earnedOf(2.5, 10_000_000), 0);
});
