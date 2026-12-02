/**
 * The newcomer's path in Demo: five steps taken by what the page sees, skipped and come back to, folded,
 * closed for good with one tap — and what the browser keeps of it read back defensively.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { botWay, botWords, close, doPlanKey, fold, keepPlan, keptWords, later, marksOf, offerShown, parsePath, PATH_FRESH, PATH_KEY, PATH_LATER_MS, PATH_STEPS, PATH_WHYS, pathShown, pathWords, pick, placeOf, planProblem, sayKey, serializePath, skip, stepNow, withFacts } from './path.ts';

const NONE = { traded: false, stop: false, closed: false, bot: false };
const PLAN = { coin: 'BTC', side: 'long', why: 'trend', wrong: 95_000, take: 110_000, at: 1 };

test('five steps in order, kept under Demo\'s own name', () => {
  assert.deepEqual(PATH_STEPS, ['trade', 'stop', 'exit', 'plan', 'bot']);
  assert.ok(PATH_KEY.startsWith('rxn.practice.'), 'the Cookie Policy\'s «Demo» row names rxn.practice.*');
  assert.equal(stepNow(PATH_FRESH), 'trade');
  assert.deepEqual(placeOf('trade'), { n: 1, total: 5 });
  assert.deepEqual(placeOf('bot'), { n: 5, total: 5 });
  assert.equal(placeOf(null), null);
});

test('what the page sees takes a step by itself — wherever it was taken, in any order', () => {
  const a = withFacts(PATH_FRESH, { ...NONE, traded: true });
  assert.deepEqual(a.done, ['trade']);
  assert.equal(stepNow(a), 'stop');
  assert.equal(withFacts(a, { ...NONE, traded: true }), a, 'nothing new: the same state');
  const b = withFacts(a, { traded: true, stop: false, closed: true, bot: true });
  assert.deepEqual(b.done, ['trade', 'exit', 'bot'], 'kept in the path\'s order');
  assert.equal(stepNow(b), 'stop');
  const c = keepPlan(withFacts(b, { ...NONE, stop: true }), PLAN);
  assert.deepEqual(c.done, PATH_STEPS);
  assert.equal(stepNow(c), null, 'every step done');
});

test('skip leaves a step for later; the row brings any step back; done gives the row to the next', () => {
  const a = skip(PATH_FRESH, 'trade');
  assert.deepEqual(a.skipped, ['trade']);
  assert.equal(stepNow(a), 'stop');
  const b = skip(skip(skip(skip(a, 'stop'), 'exit'), 'plan'), 'bot');
  assert.equal(stepNow(b), 'trade', 'all skipped: the first not done comes round again');
  const c = pick(b, 'exit');
  assert.equal(stepNow(c), 'exit');
  const d = withFacts(c, { ...NONE, closed: true });
  assert.equal(d.at, null, 'the picked step done: the row goes on');
  assert.deepEqual(d.skipped, ['trade', 'stop', 'plan', 'bot'], 'done is no longer skipped');
  assert.deepEqual(marksOf(d, stepNow(d)).map(([, m]) => m), ['now', 'skipped', 'done', 'skipped', 'skipped']);
});

test('folded, closed for good, finished — and only in Demo, only for a device with no wallet', () => {
  const a = fold(PATH_FRESH, true);
  assert.equal(a.folded, true);
  assert.equal(fold(a, true), a);
  assert.equal(pick(a, 'plan').folded, false, 'a step picked opens the path again');
  assert.equal(pathShown(PATH_FRESH, { practice: true, account: false }), true);
  assert.equal(pathShown(PATH_FRESH, { practice: false, account: false }), false, 'Live: the path waits for Demo');
  assert.equal(pathShown(PATH_FRESH, { practice: true, account: true }), false, 'a wallet on this device: not a newcomer here');
  const shut = close(PATH_FRESH);
  assert.equal(pathShown(shut, { practice: true, account: false }), false, 'one tap: never again');
  assert.equal(close(PATH_FRESH, true).finished, true);
  assert.equal(close(shut), shut);
});

test('what the browser kept is read back whole, and anything broken reads as a fresh path', () => {
  const full = keepPlan(skip(withFacts(PATH_FRESH, { ...NONE, traded: true }), 'stop'), PLAN);
  assert.deepEqual(parsePath(serializePath(full)), full);
  for (const raw of [null, '', '{', '[]', '7', 'null']) assert.deepEqual(parsePath(raw), PATH_FRESH, String(raw));
  const odd = parsePath(JSON.stringify({ done: ['trade', 'wallet', 'trade'], skipped: ['trade', 'bot'], at: 'nope', closed: 'yes', plan: { ...PLAN, wrong: -1 } }));
  assert.deepEqual(odd.done, ['trade']);
  assert.deepEqual(odd.skipped, ['bot'], 'a step done is not also skipped');
  assert.equal(odd.at, null);
  assert.equal(odd.closed, false);
  assert.equal(odd.plan, null, 'a plan without a price where it is wrong is no plan');
  assert.equal(parsePath(JSON.stringify({ finished: true })).closed, true, 'finished is closed');
  assert.equal(parsePath(JSON.stringify({ plan: { ...PLAN, coin: '<script>' } })).plan, null);
});

test('the plan\'s lines in order for its side: wrong below a long and above a short, take the other way', () => {
  assert.equal(planProblem('long', 100, 95, 110), null);
  assert.equal(planProblem('long', 100, 95, null), null, 'no take: a plan still');
  assert.equal(planProblem('long', 100, 105, 110), 'wrong');
  assert.equal(planProblem('long', 100, null, 110), 'wrong');
  assert.equal(planProblem('long', 100, 95, 90), 'take');
  assert.equal(planProblem('short', 100, 105, 90), null);
  assert.equal(planProblem('short', 100, 95, 90), 'wrong');
  assert.equal(planProblem('short', 100, 105, 110), 'take');
  assert.equal(planProblem('long', null, 95, 110), 'price');
});

test('a stop beyond the Guard is not taken: the price meets the Guard first, so no loss is figured past it', () => {
  /* A long guarded at 90, a short at 110: a stop between the price and the Guard, or at the Guard itself, stands. */
  assert.equal(planProblem('long', 100, 95, 110, 90), null);
  assert.equal(planProblem('long', 100, 90, 110, 90), null, 'at the Guard\'s own price: taken');
  assert.equal(planProblem('long', 100, 89.5, 110, 90), 'guard');
  assert.equal(planProblem('long', 100, 89.5, 90, 90), 'guard', 'the stop is said first: it is the line that is out');
  assert.equal(planProblem('short', 100, 105, 90, 110), null);
  assert.equal(planProblem('short', 100, 110, 90, 110), null);
  assert.equal(planProblem('short', 100, 111, 90, 110), 'guard');
  /* No Guard on the position — turned off, or none to stand ahead of — and nothing to be beyond. */
  assert.equal(planProblem('long', 100, 50, 110, null), null);
  assert.equal(planProblem('short', 100, 150, 90), null);
  /* A stop on the wrong side of the price is said as that, whatever the Guard. */
  assert.equal(planProblem('long', 100, 105, 110, 90), 'wrong');
});

test('what the funnel hears: the path seen, each step done once, finished or closed before the end', () => {
  assert.deepEqual(pathWords(null, PATH_FRESH, true), ['seen']);
  assert.deepEqual(pathWords(null, PATH_FRESH, false), []);
  const a = withFacts(PATH_FRESH, { ...NONE, traded: true, stop: true });
  assert.deepEqual(pathWords(PATH_FRESH, a, false), ['trade', 'stop']);
  assert.deepEqual(pathWords(a, a, false), []);
  assert.deepEqual(pathWords(a, close(a), false), ['closed']);
  assert.deepEqual(pathWords(a, close(a, true), false), ['finished']);
});

test('the plan\'s lights: the engine\'s rule on Hyperliquid\'s candles, three frames read once, a failed frame not kept', async () => {
  const { createPathTrend, pathCandleBody, PATH_TREND_KEEP_MS } = await import('./trend.ts');
  const { TREND_RULE, trendBars } = await import('../../engine/trend.ts');
  const body = pathCandleBody('BTC', '1h', 10 * 3_600_000 + 5);
  assert.equal(body.type, 'candleSnapshot');
  assert.equal(body.req.interval, '1h');
  assert.equal(body.req.endTime - body.req.startTime >= trendBars(TREND_RULE) * 3_600_000, true, 'enough candles for the rule');
  let asked = 0;
  let fail = true;
  let now = 1_000_000_000;
  const reader = createPathTrend(async (b) => {
    asked += 1;
    if (fail && b.req.interval === '1d') throw new Error('down');
    return [];
  }, () => now);
  const a = await reader.read('BTC');
  assert.deepEqual(Object.keys(a).sort(), ['1d', '1h', '4h']);
  assert.equal(asked, 3);
  fail = false;
  await reader.read('BTC');
  assert.equal(asked, 6, 'a reading with a failed frame is asked again');
  await reader.read('BTC');
  assert.equal(asked, 6, 'a whole reading is kept');
  now += PATH_TREND_KEEP_MS;
  await reader.read('BTC');
  assert.equal(asked, 9, 'and read again once its time is over');
});

test('«Not now» on the way in from Live: away for a day, then back — the path itself is not closed', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(offerShown(PATH_FRESH, t0), true);
  const a = later(PATH_FRESH, t0);
  assert.equal(a.closed, false, 'not now is not never');
  assert.equal(offerShown(a, t0 + 60_000), false);
  assert.equal(offerShown(a, t0 + PATH_LATER_MS - 1), false);
  assert.equal(offerShown(a, t0 + PATH_LATER_MS), true, 'a day later it may stand again');
  assert.equal(pathShown(a, { practice: true, account: false }), true, 'Demo still walks the path');
  assert.equal(offerShown(close(PATH_FRESH), t0), false, 'the cross is for good');
  assert.equal(offerShown({ ...PATH_FRESH, later: t0 + 365 * PATH_LATER_MS }, t0), true, 'a «later» years ahead (a clock moved back) is not believed');
  assert.deepEqual(parsePath(serializePath(a)), a, 'kept and read back');
  assert.equal(parsePath(JSON.stringify({ later: 'soon' })).later, null);
});

test('the fifth step never sends a person to another device: the ticket\'s grid on a desk that opens it, else the Bots section', () => {
  assert.equal(botWay('desk', true), 'grid');
  assert.equal(botWay('desk', false), 'bots', 'a market Demo\'s ticket does not open');
  assert.equal(botWay('phone', true), 'bots');
  assert.equal(botWay('phone', false), 'bots');
});

test('«Keep the plan» says what happened: never «kept» when the browser kept nothing', () => {
  /* The take is the caller's to say: no default that would claim a take a plan does not have. */
  assert.equal(keptWords.length, 3, 'all three arguments are asked for — a default would make it 2');
  assert.equal(keptWords(true, true, true), 'kept');
  assert.equal(keptWords(true, false, true), 'keptNoPosition');
  assert.equal(keptWords(false, true, true), 'notKeptOnPosition');
  assert.equal(keptWords(false, false, true), 'notKept');
  /* No take in the plan: on the position it is the stop alone. */
  assert.equal(keptWords(true, true, false), 'keptStop');
  assert.equal(keptWords(false, true, false), 'notKeptOnPositionStop');
  assert.equal(keptWords(true, false, false), 'keptNoPosition');
  assert.equal(keptWords(false, false, false), 'notKept');
});

test('the bot step says «stop and take» only for a plan with a take, as the sentence it hands over does', () => {
  assert.equal(doPlanKey(true), 'bot.doPlanTake');
  assert.equal(doPlanKey(false), 'bot.doPlan');
  /* What the step draws (`Path.tsx` reads both lines from `botWords` and the plan in the path's state, nothing else):
     the take comes from the plan kept — the plan written to the browser and read back, as a reload finds it. */
  const kept = (take) => parsePath(serializePath(keepPlan(PATH_FRESH, { ...PLAN, take }))).plan;
  assert.deepEqual(botWords(kept(110_000), true), { do: 'bot.doPlanTake', say: 'bot.sayTrendTake' });
  assert.deepEqual(botWords(kept(null), true), { do: 'bot.doPlan', say: 'bot.sayTrend' });
  /* A take the browser could not read back (not a price) is no take: neither line claims one. */
  assert.deepEqual(botWords(parsePath(JSON.stringify({ plan: { ...PLAN, take: 'soon' } })).plan, true), { do: 'bot.doPlan', say: 'bot.sayTrend' });
  /* Another reason than the trend: the same take, no «when the trend agrees». */
  assert.deepEqual(botWords({ ...PLAN, why: 'level', take: null }, true), { do: 'bot.doPlan', say: 'bot.say' });
  /* No sentence in this build: the step's plain line, the plan still said in words for nothing to carry. */
  assert.equal(botWords(kept(110_000), false).do, 'bot.do');
  /* No plan kept: the plain line and no sentence. */
  assert.deepEqual(botWords(null, true), { do: 'bot.do', say: null });
  /* The two lines never disagree on the take, for every reason and either take. */
  for (const why of PATH_WHYS)
    for (const take of [110_000, null]) {
      const w = botWords({ ...PLAN, why, take }, true);
      assert.equal(w.do.endsWith('Take'), take !== null, `${why}: the action line`);
      assert.equal(w.say.endsWith('Take'), take !== null, `${why}: the sentence`);
    }
});

test('a plan kept over a position with no stop: its stop set there is the stop step done, so the path turns once', () => {
  /* Traded, the plan picked from the row before any stop: Keep sets the plan's stop on the position. */
  const before = pick(withFacts(PATH_FRESH, { ...NONE, traded: true }), 'plan');
  const after = withFacts(keepPlan(before, PLAN), { ...NONE, traded: true, stop: true });
  assert.deepEqual(after.done, ['trade', 'stop', 'plan']);
  assert.equal(stepNow(after), 'exit', 'what Keep says stands on the exit');
  /* The page then sees the stop by itself: nothing new, the same state — the step does not move again under the words. */
  assert.equal(withFacts(after, { ...NONE, traded: true, stop: true }), after);
  /* Without it, the words would stand on the stop step and be gone as soon as the page saw the stop. */
  const bare = keepPlan(before, PLAN);
  assert.equal(stepNow(bare), 'stop');
  assert.equal(stepNow(withFacts(bare, { ...NONE, traded: true, stop: true })), 'exit');
});

test('the sentence to a bot says «when the trend agrees» only for a plan made on the trend, and the take only when there is one', () => {
  assert.equal(sayKey('trend', true), 'bot.sayTrendTake');
  assert.equal(sayKey('trend', false), 'bot.sayTrend');
  for (const why of PATH_WHYS.filter((w) => w !== 'trend')) {
    assert.equal(sayKey(why, true), 'bot.sayTake', why);
    assert.equal(sayKey(why, false), 'bot.say', why);
  }
});

test('the ring: two parts side by side are one ring, a ring stays inside the window, its tag on the side nearer the middle', async () => {
  const { inside, joined, tagSide } = await import('./ring.ts');
  /* Close and Close ½ on a desk's position row: 8 px apart, each ringed 4 px out — one ring around both. */
  const close = { top: 750, left: 820, width: 66, height: 38 };
  const half = { top: 750, left: 894, width: 82, height: 38 };
  assert.deepEqual(joined([close, half]), [{ top: 750, left: 820, width: 156, height: 38 }]);
  /* Apart: two rings. */
  const far = { top: 200, left: 100, width: 50, height: 30 };
  assert.equal(joined([close, far]).length, 2);
  assert.deepEqual(joined([close]), [close]);
  /* Long and Short on a phone, edge to edge: the ring 4 px inside the window. */
  assert.deepEqual(inside({ top: 700, left: -4, width: 398, height: 90 }, 390), { top: 700, left: 4, width: 382, height: 90 });
  assert.deepEqual(inside(close, 1440), close);
  assert.equal(tagSide({ top: 0, left: 4, width: 120, height: 30 }, 390), 'start');
  assert.equal(tagSide(close, 1000), 'end');
});
