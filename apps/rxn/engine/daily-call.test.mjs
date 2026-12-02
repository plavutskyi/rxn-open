import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CLOSE_BEFORE_MS,
  DAY_MS,
  FREEZE_EVERY,
  MAX_FREEZES,
  NEW_STREAK,
  addDays,
  advance,
  candlesOf,
  countOf,
  dayOf,
  dayResultOf,
  grantFreeze,
  isDay,
  nextMilestone,
  outcomeResultOf,
  pairStreakOf,
  parseAnswer,
  parseQuestion,
  parseStreak,
  phaseOf,
  pickFits,
  priceQuestion,
  settlePriceOf,
  settlesAt,
  streakNow,
  verdictOf,
  weekOf,
  windowOf,
} from './daily-call.ts';

const D = '2026-11-18';
const at = (day, hh = 0, mm = 0) => Date.parse(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);

/** Answers on a run of days, from a new streak. */
function play(days) {
  let s = NEW_STREAK;
  const steps = [];
  for (const d of days) {
    const step = advance(s, d);
    assert.ok(step, `advance ${d}`);
    steps.push(step);
    s = step.streak;
  }
  return { s, steps };
}

const run = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));

test('days are UTC days; the window is 00:00 to 23:00 and settles at the next midnight', () => {
  assert.equal(dayOf(at(D, 23, 59)), D);
  assert.equal(dayOf(at(D, 0, 0)), D);
  assert.equal(dayOf(at(D, 0, 0) - 1), '2026-11-17');
  assert.ok(isDay(D));
  assert.ok(!isDay('2026-02-30'));
  assert.ok(!isDay('18.11.2026'));
  const w = windowOf(D);
  assert.equal(w.opens, at(D));
  assert.equal(w.closes, at(D, 23));
  assert.equal(w.settles, at(D) + DAY_MS);
  assert.equal(w.settles - w.closes, CLOSE_BEFORE_MS);
  assert.equal(phaseOf(D, at(D, 0, 0)), 'open');
  assert.equal(phaseOf(D, at(D, 22, 59)), 'open');
  assert.equal(phaseOf(D, at(D, 23, 0)), 'shut');
  assert.equal(phaseOf(D, at(D) - 1), 'shut');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('a price question takes higher or lower; each answer is judged against its own reference', () => {
  const q = priceQuestion(D);
  assert.equal(q.coin, 'BTC');
  assert.ok(pickFits(q, 'higher'));
  assert.ok(!pickFits(q, 'yes'));
  assert.equal(settlesAt(q), windowOf(D).settles);
  const settle = { kind: 'price', price: 91_000 };
  const a = (pick, ref) => ({ pick, ref, at: at(D, 10), via: 'wallet' });
  assert.equal(verdictOf(a('higher', 90_000), settle), 'hit');
  assert.equal(verdictOf(a('lower', 90_000), settle), 'miss');
  assert.equal(verdictOf(a('lower', 92_000), settle), 'hit');
  assert.equal(verdictOf(a('higher', 92_000), settle), 'miss');
  assert.equal(verdictOf(a('higher', 91_000), settle), 'flat');
  assert.equal(verdictOf(a('lower', 91_000), settle), 'flat');
});

test('the settle is the close of the one-minute candle that ends at midnight — nothing else', () => {
  const midnight = windowOf(D).settles;
  const candles = candlesOf([
    { t: midnight, T: midnight + 59_999, o: '91010', c: '91020', h: '91030', l: '91000', v: '3', n: 10, s: 'BTC', i: '1m' },
    { t: midnight - 60_000, T: midnight - 1, o: '90990', c: '91005.5', h: '91010', l: '90980', v: '4', n: 12, s: 'BTC', i: '1m' },
    { t: midnight - 120_000, c: 'x' },
  ]);
  assert.equal(candles.length, 2);
  assert.equal(settlePriceOf(candles, midnight), 91_005.5);
  assert.equal(settlePriceOf(candles.slice(1), midnight), null);
  assert.deepEqual(candlesOf(null), []);
});

test('an outcome question: yes or no against the result; void when it never settles', () => {
  const due = at('2026-11-19', 12);
  const q = parseQuestion({ kind: 'outcome', day: D, outcome: 7, coin: '#70', title: 'BTC above 95k on Nov 19?', sides: ['Yes', 'No'], due });
  assert.ok(q);
  assert.equal(settlesAt(q), due);
  assert.ok(pickFits(q, 'no'));
  assert.ok(!pickFits(q, 'higher'));
  assert.equal(outcomeResultOf(0.995, due, due - 1), null);
  assert.equal(outcomeResultOf(0.995, due, due), 'yes');
  assert.equal(outcomeResultOf(0.004, due, due + 1), 'no');
  assert.equal(outcomeResultOf(0.5, due, due + DAY_MS), null);
  assert.equal(outcomeResultOf(0.5, due, due + 2 * DAY_MS), 'void');
  const a = { pick: 'yes', ref: 0.4, at: at(D, 9), via: 'guest' };
  assert.equal(verdictOf(a, { kind: 'outcome', won: 'yes' }), 'hit');
  assert.equal(verdictOf(a, { kind: 'outcome', won: 'no' }), 'miss');
  assert.equal(verdictOf(a, { kind: 'outcome', won: 'void' }), 'flat');
  // A settle of the other kind judges nothing.
  assert.equal(verdictOf(a, { kind: 'price', price: 1 }), 'flat');
  // A price question's settle never fires before its own midnight.
  assert.equal(settlesAt({ ...q, due: at(D, 6) }), windowOf(D).settles);
});

test('questions and answers read back only when whole', () => {
  assert.deepEqual(parseQuestion({ kind: 'price', day: D, coin: 'BTC' }), priceQuestion(D));
  assert.equal(parseQuestion({ kind: 'price', day: 'today', coin: 'BTC' }), null);
  assert.equal(parseQuestion({ kind: 'outcome', day: D, outcome: -1, coin: '#0', title: 'x', sides: ['a', 'b'], due: 1 }), null);
  assert.equal(parseQuestion(null), null);
  assert.deepEqual(parseAnswer({ pick: 'lower', at: 5, ref: 90_000, via: 'telegram' }), { pick: 'lower', at: 5, ref: 90_000, via: 'telegram' });
  assert.equal(parseAnswer({ pick: 'sideways', at: 5, ref: 1, via: 'wallet' }), null);
  assert.equal(parseAnswer({ pick: 'higher', at: 5, ref: 1, via: 'bot' }), null);
  assert.equal(parseAnswer({ pick: 'higher', at: 5, ref: -1, via: 'wallet' }), null);
});

test('the day’s result counts everyone, the signed apart from the guests', () => {
  const q = priceQuestion(D);
  const answers = [
    { pick: 'higher', ref: 90_000, at: 1, via: 'wallet' },
    { pick: 'higher', ref: 92_000, at: 2, via: 'telegram' },
    { pick: 'lower', ref: 92_000, at: 3, via: 'wallet' },
    { pick: 'higher', ref: 91_000, at: 4, via: 'guest' },
    { pick: 'lower', ref: 90_000, at: 5, via: 'guest' },
  ];
  const r = dayResultOf(q, answers, { kind: 'price', price: 91_000 }, 9);
  assert.equal(r.all.total, 5);
  assert.equal(r.all.picks.higher, 3);
  assert.equal(r.all.picks.lower, 2);
  assert.deepEqual([r.all.hits, r.all.misses, r.all.flats], [2, 2, 1]);
  assert.deepEqual([r.signed.total, r.signed.hits, r.signed.misses], [3, 2, 1]);
  assert.deepEqual([r.guests.total, r.guests.hits, r.guests.misses, r.guests.flats], [2, 0, 1, 1]);
  // Before the settle only the picks are counted.
  const open = countOf(answers, null);
  assert.deepEqual([open.total, open.hits, open.misses, open.flats], [5, 0, 0, 0]);
});

test('a streak counts days answered, right or wrong, and the same day twice changes nothing', () => {
  const { s, steps } = play(run(D, 3));
  assert.equal(s.current, 3);
  assert.equal(s.best, 3);
  assert.equal(s.last, addDays(D, 2));
  assert.deepEqual(
    steps.map((x) => x.milestone),
    [null, null, 3],
  );
  const again = advance(s, s.last);
  assert.equal(again.streak, s);
  assert.equal(again.milestone, null);
  // An earlier day is refused.
  assert.equal(advance(s, D), null);
  assert.equal(advance(s, 'nope'), null);
});

test('milestones 3, 7 and 30 are celebrated as they are reached; a freeze is earned every seven days', () => {
  const { s, steps } = play(run(D, 30));
  const reached = steps.map((x, i) => (x.milestone ? [i + 1, x.milestone] : null)).filter(Boolean);
  assert.deepEqual(reached, [
    [3, 3],
    [7, 7],
    [30, 30],
  ]);
  assert.equal(steps.filter((x) => x.earned).length, MAX_FREEZES);
  assert.equal(steps[FREEZE_EVERY - 1].earned, true);
  assert.equal(s.freezes, MAX_FREEZES);
  assert.equal(nextMilestone(0), 3);
  assert.equal(nextMilestone(3), 7);
  assert.equal(nextMilestone(29), 30);
  assert.equal(nextMilestone(30), null);
});

test('a missed day is covered by a freeze; too many missed days break the streak', () => {
  const { s } = play(run(D, 7));
  assert.equal(s.freezes, 1);
  // One day missed: the freeze covers it.
  const covered = advance(s, addDays(s.last, 2));
  assert.equal(covered.spent, 1);
  assert.equal(covered.broke, false);
  assert.equal(covered.streak.current, 8);
  assert.equal(covered.streak.freezes, 0);
  assert.deepEqual(covered.streak.frozen, [addDays(s.last, 1)]);
  // Two days missed with one freeze: all or none — it breaks, and the freeze stays.
  const broke = advance(s, addDays(s.last, 3));
  assert.equal(broke.broke, true);
  assert.equal(broke.spent, 0);
  assert.equal(broke.streak.current, 1);
  assert.equal(broke.streak.best, 7);
  assert.equal(broke.streak.freezes, 1);
});

test('a lesson grants a freeze, up to the most held', () => {
  let s = NEW_STREAK;
  s = grantFreeze(s);
  s = grantFreeze(s);
  s = grantFreeze(s);
  assert.equal(s.freezes, MAX_FREEZES);
});

test('the streak today: alive, at risk while freezes would cover, gone after', () => {
  const { s } = play(run(D, 7));
  const last = s.last;
  assert.deepEqual(streakNow(s, last), { current: 7, today: true, covering: 0, atRisk: false });
  assert.deepEqual(streakNow(s, addDays(last, 1)), { current: 7, today: false, covering: 0, atRisk: true });
  assert.deepEqual(streakNow(s, addDays(last, 2)), { current: 7, today: false, covering: 1, atRisk: true });
  assert.equal(streakNow(s, addDays(last, 3)).current, 0);
  assert.equal(streakNow(NEW_STREAK, D).current, 0);
});

test('streaks read back whole or as new; the history keeps its last days', () => {
  const { s } = play(run(D, 5));
  assert.deepEqual(parseStreak(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(parseStreak({ current: -1 }), NEW_STREAK);
  assert.deepEqual(parseStreak('x'), NEW_STREAK);
  assert.equal(parseStreak({ ...s, freezes: 99 }).freezes, MAX_FREEZES);
  const long = play(run('2025-01-01', 420)).s;
  assert.equal(long.days.length, 400);
  assert.equal(long.days.at(-1), addDays('2025-01-01', 419));
});

test('two together: a day counts when both kept it and one answered; a day either missed ends it', () => {
  const since = D;
  const a = { days: run(D, 5), frozen: [] };
  const b = { days: [D, addDays(D, 1), addDays(D, 3), addDays(D, 4)], frozen: [addDays(D, 2)] };
  assert.equal(pairStreakOf(a, b, since, addDays(D, 4)), 5);
  // Today not yet answered by both: counted to yesterday.
  assert.equal(pairStreakOf(a, { ...b, days: b.days.slice(0, -1) }, since, addDays(D, 4)), 4);
  // B missed a day with no freeze: it ends there.
  assert.equal(pairStreakOf(a, { days: [D, addDays(D, 1), addDays(D, 3), addDays(D, 4)], frozen: [] }, since, addDays(D, 4)), 2);
  // Nothing before they paired.
  assert.equal(pairStreakOf(a, b, addDays(D, 3), addDays(D, 4)), 2);
  // Both only frozen: kept, not counted.
  const both = { days: [D, addDays(D, 2)], frozen: [addDays(D, 1)] };
  assert.equal(pairStreakOf(both, both, since, addDays(D, 2)), 2);
});

test('the week’s dots say each day: answered, frozen, missed, or today still open', () => {
  const s = { days: [addDays(D, 4), addDays(D, 6)], frozen: [addDays(D, 5)] };
  const marks = weekOf(s, addDays(D, 7)).map((x) => x.mark);
  assert.deepEqual(marks, ['missed', 'missed', 'missed', 'answered', 'frozen', 'answered', 'today']);
});

test('nothing here asks for a trade: no field, no word of an order, a fill or a volume', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('./daily-call.ts', import.meta.url), 'utf8');
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\b(order|fill|volume|trade|position|usdc|prize)\b/i);
});
