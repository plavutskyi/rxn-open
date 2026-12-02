import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { CUP, cupFileDay, cupFoldFrom, linkKeyOf, missOf, teamPrizeSplit } from '../../engine/cup.ts';
import { DEFAULT_COMPETITION_RULES, tallyFrom } from '../../engine/competition.ts';
import { formatOf } from '../../i18n/format.ts';
import en from '../../i18n/messages/en/index.ts';
import { translator } from '../../i18n/t.ts';
import { fixtureAccount } from '../competitions/fixtures.ts';
import { competitionRoute } from '../competitions/http.ts';
import { budgeted, FINAL_AFTER_MS, hyperliquidAccount, refresh, SPENT, tableOf } from '../competitions/read.ts';
import { memoryCompetitionStore } from '../competitions/store.ts';
import { checksum, recoverSigner } from '../partners/recover.ts';
import { awardsFor, awardsOf, dailyAwardsOf, dayPrizeState, finalPrizeState, pendingOf, reviewOf } from './awards.ts';
import { cupCronRoute } from './cron.ts';
import { fixtureCupFigures, FIXTURE_TEAMS } from './fixtures.ts';
import { cupModeOf } from './flag.ts';
import { cupGate, cupHold, cupLeave } from './gate.ts';
import { cupRoute, cupStatus } from './http.ts';
import { cupHolds, cupOnNow } from './on.ts';
import { cupLanding, cupPage } from './page.ts';
import { claimsOpen, cupJoinable, cupPhaseOf, datesProblemOf, joinUntilOf, parsePlan, withDates } from './plan.ts';
import { cupPlace, historyPlace } from './place.ts';
import { CADENCE, cupDue, cupView, cupWorld, hyperliquidFarm, runCup, RUN_TURN_MS, RUN_WALLETS, STALE_MS, teamsOf } from './read.ts';
import { claimMessageOf } from './sign.ts';
import { memoryCupStore } from './store.ts';
import { cupHeld, cupShown, openCup } from './wire.ts';
import { countdownWords, entrantRowsOf, headOf, notesOf, placeView, rulesView } from './view.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-14T10:00:00Z');
const W = (n) => `0x${n.toString(16).padStart(40, '0')}`;
const MM = W(0x9999);
const say = { t: translator('en', en, 'cup', en), f: formatOf('en') };
const PLAN = { id: 'cup-1', from: '2026-12-07', to: '2026-12-27', teams: ['alpha-team', 'beta-team', 'gamma-team', 'ghost-team', 'odd-team'] };
const START = Date.parse(`${PLAN.from}T00:00:00Z`);
const END = Date.parse('2026-12-28T00:00:00Z');
const planOfJson = (over = {}) => parsePlan(JSON.stringify({ ...PLAN, ...over })).plan;

test('the plan is read whole or refused whole, and names no money unless the organizer set it', () => {
  const p = planOfJson();
  assert.equal(p.name, 'Community Cup');
  assert.equal(p.prizes, null);
  assert.equal(p.organizer, null);
  assert.deepEqual(parsePlan(undefined), { plan: null, problem: null });
  const bad = [
    [{ id: 'X' }, /«id»/],
    [{ to: '2026-12-01' }, /«from» and «to»/],
    [{ to: '2027-01-10' }, /at most 28 days/],
    [{ teams: [] }, /«teams»/],
    [{ teams: ['alpha-team', 'alpha-team'] }, /twice/],
    [{ prizes: {} }, /names no amount/],
    [{ prizes: { teams: [450.123] } }, /two places/],
    [{ prizes: { daily: [0] } }, /«daily»/],
    [{ prizes: { bonus: 5 } }, /unknown prize/],
    [{ final: '2026-12-20T00:00:00Z' }, /at least 72 hours after the last day/],
    // The last day ends on the 28th at 00:00: the hours to dispute run until the 31st at 00:00.
    [{ final: '2026-12-30T23:00:00Z' }, /at least 72 hours after the last day/],
    [{ extra: 1 }, /unknown field/],
    [{ changes: [{ day: '2026-12-01', note: '<b>x</b>' }] }, /each change/],
  ];
  for (const [over, why] of bad) assert.match(parsePlan(JSON.stringify({ ...PLAN, ...over })).problem ?? '', why, JSON.stringify(over));
  assert.match(parsePlan('{').problem, /not JSON/);
  const full = planOfJson({ prizes: { teams: [450, 270, 180], streak: [200, 120, 80, 50], captains: 350, daily: [30, 20, 10] }, organizer: 'RXN Labs', final: '2026-12-31T12:00:00Z', changes: [{ day: '2026-12-01', note: { en: 'Leverage ceiling set to 20×.', uk: 'Стелю плеча — 20×.' } }] });
  assert.deepEqual(full.prizes, { teams: [450, 270, 180], streak: [200, 120, 80, 50], captains: 350, daily: [30, 20, 10] });
  assert.equal(full.final, Date.parse('2026-12-31T12:00:00Z'));
  // A prize for each day only: the rest of the prizes are none.
  assert.deepEqual(planOfJson({ prizes: { daily: [25] } }).prizes, { teams: [], streak: [], captains: null, daily: [25] });
});

test("the cup's time: phases, the last day to join, the days to claim", () => {
  const p = planOfJson({ final: '2026-12-31T12:00:00Z' });
  assert.equal(cupPhaseOf(p, Date.parse('2026-12-06T23:00:00Z')), 'soon');
  assert.equal(cupPhaseOf(p, NOW), 'live');
  assert.equal(cupPhaseOf(p, Date.parse('2026-12-29T00:00:00Z')), 'review');
  assert.equal(cupPhaseOf(p, Date.parse('2026-12-31T12:00:00Z')), 'final');
  // The earliest «final» there is: the very end of the hours to dispute.
  assert.equal(parsePlan(JSON.stringify({ ...PLAN, final: '2026-12-31T00:00:00Z' })).problem, null);
  // A plan that says otherwise is held to it: never final before the hours to dispute are over.
  const early = { ...p, final: Date.parse('2026-12-29T00:00:00Z') };
  assert.equal(cupPhaseOf(early, Date.parse('2026-12-30T00:00:00Z')), 'review');
  assert.ok(!claimsOpen(early, Date.parse('2026-12-30T00:00:00Z')));
  assert.equal(cupPhaseOf(early, Date.parse('2026-12-31T00:00:00Z')), 'final');
  assert.equal(joinUntilOf(p), Date.parse('2026-12-21T00:00:00Z'));
  assert.ok(cupJoinable(p, Date.parse('2026-12-20T23:59:00Z')));
  assert.ok(!cupJoinable(p, Date.parse('2026-12-21T00:00:00Z')));
  // A short cup still leaves its last day whole for a late joiner.
  assert.equal(joinUntilOf(planOfJson({ to: '2026-12-10' })), Date.parse('2026-12-10T00:00:00Z'));
  assert.ok(!claimsOpen(p, Date.parse('2026-12-30T00:00:00Z')));
  assert.ok(claimsOpen(p, Date.parse('2027-01-01T00:00:00Z')));
  assert.ok(!claimsOpen(p, Date.parse('2026-12-31T12:00:00Z') + CUP.prize.claimDays * DAY));
});

test('the switch: on, made-up only off a deployment, off otherwise — and on only with the competitions open on a Redis', () => {
  assert.equal(cupModeOf({ RXN_CUP: 'on' }), 'on');
  assert.equal(cupModeOf({ RXN_CUP: 'fixtures' }), 'fixtures');
  assert.equal(cupModeOf({ RXN_CUP: 'fixtures', VERCEL_ENV: 'preview' }), 'off');
  assert.equal(cupModeOf({ RXN_CUP: 'yes' }), 'off');
  assert.equal(cupModeOf({}), 'off');
  const redis = { RXN_COMPETITIONS: 'open', KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 'token' };
  assert.equal(cupOnNow({ RXN_CUP: 'on', ...redis }), false, 'no plan, no cup');
  assert.equal(cupOnNow({ RXN_CUP: 'on', RXN_CUP_PLAN: JSON.stringify(PLAN), ...redis }, NOW), true);
  assert.equal(cupOnNow({ RXN_CUP: 'on', RXN_CUP_PLAN: JSON.stringify(PLAN) }, NOW), false, 'the competitions are closed');
  assert.equal(cupOnNow({ RXN_CUP: 'on', RXN_CUP_PLAN: JSON.stringify(PLAN), RXN_COMPETITIONS: 'open' }, NOW), false, 'no Redis');
  assert.equal(cupOnNow({ RXN_CUP: 'on', RXN_CUP_PLAN: JSON.stringify({ ...PLAN, final: '2026-12-31T12:00:00Z' }), ...redis }, Date.parse('2027-02-01T00:00:00Z')), false);
});

/* ———— a made-up cup in memory ———— */

const team = (code, name, partner = null, over = {}) => ({ code, name, partner, from: PLAN.from, to: PLAN.to, rules: DEFAULT_COMPETITION_RULES, at: NOW - 30 * DAY, closedAt: null, ...over });

/** A fill of RXN's builder file: $1,000 against a market maker. */
const ff = (user, at, counterparty = MM) => ({ at, user, coin: 'BTC', side: 'B', px: 100, sz: 10, notionalMicro: 1_000_000_000, feeMicro: 200_000, counterparty });

/**
 * Five teams the plan names: three with people, one that is no competition, one that runs other days. Alpha — six wallets
 * joined before the start; Beta — five joined two days in, at 05:00; Gamma — one. Each wallet trades through RXN at 01:00
 * and 11:00 every day, $1,000 each; on the fourth day one Beta wallet trades four times against another — or, with
 * `cross`, an Alpha wallet against a Beta one; with `hit`, the two named; with `swarm`, each pair named — `hits` times.
 */
async function world(over = {}) {
  let clock = over.now ?? NOW;
  const competitions = memoryCompetitionStore(() => clock);
  const store = memoryCupStore(() => clock);
  await competitions.create(team('alpha-team', 'Alpha', 'alpha'));
  await competitions.create(team('beta-team', 'Beta'));
  await competitions.create(team('gamma-team', 'Gamma'));
  await competitions.create(team('odd-team', 'Odd', null, { to: '2026-12-20' }));
  for (let i = 0; i < 6; i += 1) await competitions.join('alpha-team', W(0x100 + i), START - HOUR);
  for (let i = 0; i < 5; i += 1) await competitions.join('beta-team', W(0x200 + i), START + 2 * DAY + 5 * HOUR);
  await competitions.join('gamma-team', W(0x300), START - HOUR);
  const plan = over.plan ?? planOfJson(over.planOver ?? {});
  let captain = W(0xc0de);
  const account = async (address, from, until, _end, _kept, cup) => {
    // A wallet Hyperliquid does not answer for (`over.fail`, changed as a test goes).
    if (over.fail?.has(address)) throw new Error('down');
    const read = { ...tallyFrom(from), caughtUp: true, settled: true };
    const a = { ...fixtureAccount(address), address, capitalUsd: 5_000, pnlUsd: over.pnl?.[address] ?? (parseInt(address.slice(-2), 16) % 7) * 50 - 100, drawdownBps: 900 };
    // The account trades through RXN only: its perp volume elsewhere is none.
    return { progress: { from, fills: read, funding: read, ...(cup ? { cup: cupFoldFrom() } : {}) }, account: a, spent: false, ...(cup ? { cup: { ...fixtureCupFigures(address, from, until), closes: 6, closeDays: 3, leverage: 3 } } : {}) };
  };
  /** The builder's days out by `upTo`, read as the cup reads them; `open` — days whose rules against farming are not read yet. */
  const seedDays = async (upTo, open = []) => {
    const joined = new Map();
    for (const code of ['alpha-team', 'beta-team', 'gamma-team']) for (const m of await competitions.members(code)) joined.set(m.address, Math.max(START, m.at));
    for (let t = START; t < END && t + DAY + 2 * HOUR <= upTo; t += DAY) {
      const fills = [...joined.keys()].flatMap((w) => [ff(w, t + HOUR), ff(w, t + 11 * HOUR)]);
      const pairs = over.swarm ?? [over.hit ?? [over.cross ? W(0x102) : W(0x201), W(0x200)]];
      if (t === START + 3 * DAY) for (const [hitter, star] of pairs) for (let k = 0; k < (over.hits ?? 4); k += 1) fills.push(ff(hitter, t + 12 * HOUR + k, star));
      const day = cupFileDay(new Date(t).toISOString().slice(0, 10), fills, joined);
      await store.putFarmDay('cup-1', { ...day, flagsRead: !open.includes(day.day) });
    }
  };
  if (!over.noDays) await seedDays(clock);
  // As decided at the first day: enough captains and wallets (the made-up teams are fewer — a test of its own says so).
  if (!over.undecided) await store.putStarted('cup-1', plan.from, { ok: true, captains: 3, wallets: 20, at: START });
  const depsAt = (t) => {
    clock = t;
    return { plan, competitions, store, account, farm: null, captainOf: async (code) => (code === 'alpha' ? captain : null), now: t };
  };
  return { deps: depsAt(clock), depsAt, competitions, store, plan, seedDays, setCaptain: (a) => (captain = a) };
}

test('the cup reads its teams, counts linked entrants as the organiser found them, each wallet from the very moment it joined, and ranks the teams', async () => {
  const { deps, depsAt, store } = await world();
  await store.disqualify('cup-1', W(0x101), { reason: 'Mirror orders', at: NOW - DAY });
  // The cron's run reads every never-read wallet (12 of them, one run) and keeps the cup whole for the pages.
  const ran = await runCup(deps);
  assert.ok(ran);
  // Beta's 0x200 and 0x201, linked, not reviewed yet: each counts on its own, listed for review — the link takes nothing.
  const pending = Object.fromEntries((await cupView(deps)).entrants.map((e) => [e.address, e]));
  assert.deepEqual([pending[W(0x200)].review, pending[W(0x201)].review], [[W(0x201)], [W(0x200)]]);
  assert.ok(!pending[W(0x200)].teamOnly && !pending[W(0x201)].teamOnly && !pending[W(0x201)].with);
  assert.equal(pending[W(0x200)].capitalUsd, 5_000);
  // The organiser looks at their fills: one person.
  await store.reviewLink('cup-1', linkKeyOf(W(0x201), W(0x200)), { verdict: 'one', at: NOW });
  await runCup(depsAt(NOW + RUN_TURN_MS));
  const w = await cupView(depsAt(NOW + RUN_TURN_MS));
  assert.equal(w.at, NOW + RUN_TURN_MS);
  assert.deepEqual(w.left, [{ code: 'ghost-team', why: 'missing' }, { code: 'odd-team', why: 'dates' }]);
  assert.deepEqual(w.teams.map((t) => [t.code, t.size]), [['alpha-team', 6], ['beta-team', 5], ['gamma-team', 1]]);
  assert.equal(w.captains['alpha-team'], W(0xc0de));
  assert.equal(w.entrants.length, 12);
  const by = Object.fromEntries(w.entrants.map((e) => [e.address, e]));
  assert.equal(by[W(0x101)].disqualified, 'Mirror orders');
  // Beta's 0x200 and 0x201, one team, one person: 0x200 (first by the join's order) carries 0x201 for the team — counted as
  // one, not both thrown out — and neither takes a place of its own.
  assert.deepEqual(by[W(0x200)].linked, [W(0x201)]);
  assert.deepEqual(by[W(0x200)].group, [W(0x201)]);
  assert.deepEqual(w.verdicts[linkKeyOf(W(0x200), W(0x201))], { verdict: 'one', at: NOW });
  assert.equal(by[W(0x200)].with, null);
  assert.equal(by[W(0x201)].with, W(0x200));
  assert.ok(by[W(0x200)].passes && !by[W(0x201)].passes);
  assert.ok(by[W(0x200)].teamOnly && by[W(0x201)].teamOnly);
  assert.equal(by[W(0x200)].capitalUsd, 10_000);
  assert.equal(w.streak.some((r) => r.address === W(0x200) || r.address === W(0x201)), false, 'no streak points of their own');
  const linkedRow = entrantRowsOf(w, say, 'beta-team').find((r) => r.trader === `${W(0x200).slice(0, 6)}…${W(0x200).slice(-4)}`);
  assert.equal(linkedRow.rank, '—');
  assert.equal(linkedRow.why, 'Linked with another entrant of its team: counts for the team only, no place or prize of its own');
  // Alpha: six joined, one disqualified — five count, ranked. Beta: four count (one carries another) — too few.
  const alpha = w.table.find((r) => r.code === 'alpha-team');
  assert.equal(alpha.counted, 5);
  assert.equal(alpha.why, null);
  assert.equal(w.table.find((r) => r.code === 'beta-team').why, 'few');
  // Beta joined at 05:00 on the third day: that day's 11:00 fill counts, its 01:00 one does not. Seven days are out (the
  // 13th's file the night after it).
  assert.equal(by[W(0x202)].rxnUsd, 1_000 + 4 * 2_000);
  assert.equal(by[W(0x103)].rxnUsd, 7 * 2_000);
  assert.deepEqual(w.scored, ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  assert.equal(w.unread, 0);
  assert.equal(w.final, false);
  assert.equal(w.waiting, null);
  // Under the table: how old the oldest reading is, never only the newest.
  const later = { ...w, at: NOW + 5 * 60_000 };
  assert.ok(notesOf(later, say, NOW + 7 * 60_000).includes('Every trader read within the last 7 minutes'));
  // Disqualified, 0x201 links no one: 0x200 stands alone again, nothing to review — a disqualification is its own.
  await store.disqualify('cup-1', W(0x201), { reason: 'Second wallet of one person', at: NOW });
  const alone = Object.fromEntries((await cupWorld(depsAt(NOW + 2 * RUN_TURN_MS))).entrants.map((e) => [e.address, e]));
  assert.deepEqual([alone[W(0x200)].linked, alone[W(0x200)].teamOnly, alone[W(0x200)].with, alone[W(0x200)].capitalUsd], [[], false, null, 5_000]);
  assert.equal(alone[W(0x201)].disqualified, 'Second wallet of one person');

  // Alpha's 0x102 trading against Beta's 0x200 instead: no one is knocked out — each counts for its own team with its own
  // figures, and the link is marked for the organiser's review on the desk.
  const crossed = await world({ cross: true, pnl: { [W(0x102)]: 900, [W(0x200)]: -950 } });
  await runCup(crossed.deps);
  const x = await cupView(crossed.deps);
  const xb = Object.fromEntries(x.entrants.map((e) => [e.address, e]));
  for (const a of [W(0x102), W(0x200)]) {
    assert.equal(xb[a].crossTeam, true);
    assert.equal(xb[a].teamOnly, false);
    assert.equal(xb[a].with, null);
    assert.equal(xb[a].passes, true);
  }
  assert.equal(xb[W(0x102)].pnlUsd, 900);
  assert.equal(xb[W(0x200)].pnlUsd, -950);
  const xa = x.table.find((r) => r.code === 'alpha-team');
  // Alpha: six joined, six count; Beta: five joined, five count.
  assert.equal(xa.counted, 6);
  assert.equal(x.table.find((r) => r.code === 'beta-team').counted, 5);
  const alphaPnl = x.entrants.filter((e) => e.team === 'alpha-team' && e.passes).reduce((s, e) => s + e.pnlUsd * Math.min(1, CUP.team.capUsd / e.capitalUsd), 0);
  assert.equal(xa.pnlUsd, Math.round(alphaPnl * 100) / 100);
  const row = entrantRowsOf(x, say, 'alpha-team').find((r) => r.trader === `${W(0x102).slice(0, 6)}…${W(0x102).slice(-4)}`);
  assert.equal(row.why, null);
  assert.deepEqual(reviewOf(x, W(0x102)), [W(0x200)]);
  assert.deepEqual(reviewOf(x, W(0x103)), []);
});

test('a run reads the most due wallets on the budget: the never-read first, the traders every 20 minutes, the quiet every two hours', async () => {
  const { deps, competitions } = await world();
  for (let i = 0; i < 20; i += 1) await competitions.join('gamma-team', W(0x400 + i), START - HOUR);
  const first = await runCup(deps);
  assert.equal(first.unread, 32 - RUN_WALLETS);
  // Another run within the turn: none.
  assert.equal(await runCup({ ...deps, now: NOW + 1_000 }), null);
  const { teams: list } = await teamsOf(deps);
  const readings = new Map();
  for (const t of list) readings.set(t.code, await competitions.readings(t.code));
  // Just read: nothing due but the never-read; a quiet wallet's turn comes after two hours, a trader's after twenty minutes.
  assert.equal(cupDue(list, readings, NOW + 60_000).length, RUN_WALLETS);
  const read = list.flatMap((t) => Object.entries(readings.get(t.code) ?? {}).map(([a, r]) => ({ t: t.code, a, r })));
  // The wallets read, their last fill at `at`.
  const lastFill = (at) => new Map(list.map((t) => [t.code, Object.fromEntries(Object.entries(readings.get(t.code) ?? {}).map(([a, r]) => [a, { ...r, progress: { ...r.progress, fills: { ...r.progress.fills, cursor: at } } }]))]));
  const membersRead = list.map((t) => ({ ...t, members: t.members.filter((m) => readings.get(t.code)?.[m.address]?.account) }));
  assert.equal(read.length, RUN_WALLETS);
  assert.equal(cupDue(membersRead, lastFill(NOW - 3 * DAY), NOW + CADENCE.activeMs + 1).length, 0, 'quiet: not due yet');
  assert.equal(cupDue(membersRead, lastFill(NOW - 3 * DAY), NOW + CADENCE.quietMs + 1).length, RUN_WALLETS);
  assert.equal(cupDue(membersRead, lastFill(NOW - HOUR), NOW + CADENCE.activeMs + 1).length, RUN_WALLETS, 'traded in the last day: due');
  // Three hundred wallets on the shared 600 weight a minute, a reading at its least ≈ 62 (fills, funding, portfolio): nine
  // a minute. In two hours that reads a hundred traders every twenty minutes and two hundred quiet ones once.
  const perMinute = Math.floor(600 / 62);
  assert.ok(RUN_WALLETS >= perMinute);
  assert.ok(perMinute * (CADENCE.quietMs / 60_000) >= 100 * (CADENCE.quietMs / CADENCE.activeMs) + 200);
});

test("a day's standing is kept once the day is read whole, and never moves after", async () => {
  const fail = new Set([W(0x400), W(0x401)]);
  const { deps, depsAt, competitions, store } = await world({ planOver: { prizes: { daily: [30, 20, 10] } }, fail });
  // Twenty more wallets: one run reads twelve, so the days wait for the rest.
  for (let i = 0; i < 20; i += 1) await competitions.join('gamma-team', W(0x400 + i), START - HOUR);
  const first = await runCup(deps);
  // Wallets no reading has reached since the days ended keep every day waiting — even the 7th, six days ago: a day is
  // never kept before its wallets were tried.
  assert.deepEqual(first.days, {});
  assert.deepEqual(dailyAwardsOf(first), []);
  await runCup(depsAt(NOW + 60_000));
  const third = await runCup(depsAt(NOW + 120_000));
  // Every wallet tried: two did not answer. The 7th … 11th are past the time to wait — kept without them, and say how many;
  // the 12th and the 13th wait for them still.
  assert.equal(third.days['2026-12-07'].missing, 2);
  assert.equal(third.days['2026-12-11'].missing, 2);
  assert.equal(third.days['2026-12-12'], undefined);
  assert.equal(third.days['2026-12-13'], undefined);
  // They answer again: the 13th is kept whole.
  fail.clear();
  const whole = await runCup(depsAt(NOW + 10 * 60_000));
  const kept = whole.days['2026-12-13'];
  assert.equal(kept.missing, 0);
  // Ranked: the wallets that traded through RXN in the days before (the twenty new ones did not), the linked pair of Beta
  // with them — a link not reviewed takes nothing — and kept with the day, the pair's links as they stood then.
  assert.equal(kept.ranked, 12);
  for (const [x, y] of [[W(0x200), W(0x201)], [W(0x201), W(0x200)]]) if (kept.rows.some((r) => r.address === x)) assert.deepEqual(kept.links[x], [y]);
  assert.ok(Object.keys(kept.links).every((x) => x === W(0x200) || x === W(0x201)));
  // Its top places: ten, and those that share the tenth.
  assert.ok(kept.rows.length >= 3 && kept.rows.every((r) => r.rank <= 10));
  assert.equal(kept.at, NOW + 10 * 60_000);
  const winner = kept.rows[0].address;
  assert.equal(kept.teams[winner], whole.entrants.find((e) => e.address === winner).team);
  // The 7th stays as it was kept, without the two: never computed again.
  assert.deepEqual(whole.days['2026-12-07'], third.days['2026-12-07']);
  // Kept: a disqualification, a new reading, a later run — the day's standing and its prize stay as they were.
  await store.disqualify('cup-1', winner, { reason: 'Mirror orders', at: NOW + DAY });
  const later = await runCup(depsAt(NOW + DAY));
  assert.deepEqual(later.days['2026-12-13'], kept);
  assert.equal(dailyAwardsOf(later).find((a) => a.day === '2026-12-13' && a.place === 0).address, winner);
  assert.deepEqual(kept.daily, [30, 20, 10], 'the amounts kept with the day');
  assert.equal(await store.keepDay('cup-1', '2026-12-13', { ...kept, rows: [] }), false, 'the first kept stands');
  // The desk's look (no run) reads the same kept day.
  assert.deepEqual((await cupWorld(depsAt(NOW + DAY))).days['2026-12-13'], kept);
});

test("N1: a throwaway wallet linked with a star of its team takes none of the star's prizes — they wait for the word; «not one person» gives every day back; disqualified, it drags no one", async () => {
  // Alpha's 0x104 stands for a rival's throwaway wallet in Alpha: it hits the star 0x103's orders on the 10th — linked by the numbers.
  const STAR = W(0x103);
  const THROW = W(0x104);
  const w = await world({ planOver: { prizes: { daily: [30, 20, 10] } }, hit: [THROW, STAR], noDays: true });
  // The 7th … 9th out and kept first, before the hit; then the rest of the files, the 10th's with the hit, and their days kept.
  await w.seedDays(START + 3 * DAY + 2 * HOUR);
  const early = await runCup(w.deps);
  assert.deepEqual(Object.keys(early.days).sort(), ['2026-12-07', '2026-12-08', '2026-12-09']);
  await w.seedDays(NOW);
  const at = NOW + 10 * 60_000;
  const first = await runCup(w.depsAt(at));
  const days = Object.keys(first.days).sort();
  assert.ok(days.length >= 5, days.join());
  const star = first.entrants.find((e) => e.address === STAR);
  // Counted on its own, its places kept: never «for the team only» on the link alone.
  assert.equal(star.teamOnly, false);
  assert.deepEqual(star.review, [THROW]);
  assert.ok(first.streak.some((r) => r.address === STAR), 'its streak points');
  const won = days.filter((d) => first.days[d].rows.some((r) => r.address === STAR));
  assert.ok(won.length > 0, 'its places of the day');
  // The days kept before the 10th's file was read never saw the link; those after did — their prizes stand, waiting for the word.
  const before = won.filter((d) => d < '2026-12-10');
  const after = won.filter((d) => d >= '2026-12-10');
  assert.ok(before.length > 0 && after.length > 0, `${before} | ${after}`);
  for (const d of before) assert.equal(dayPrizeState(first, STAR, d), 'ready', d);
  for (const d of after) assert.equal(dayPrizeState(first, STAR, d), 'review', d);
  assert.ok(dailyAwardsOf(first).some((a) => a.address === STAR && after.includes(a.day)), 'the prize stands — never taken away');
  // «Not one person»: every day of the star's pays.
  await w.store.reviewLink('cup-1', linkKeyOf(STAR, THROW), { verdict: 'apart', at });
  const apart = await cupWorld(w.depsAt(at + 60_000));
  for (const d of won) assert.equal(dayPrizeState(apart, STAR, d), 'ready', d);
  assert.deepEqual(apart.entrants.find((e) => e.address === STAR).review, []);
  // «One person» instead: the days kept with the link take nothing of their own; the days kept before it still pay.
  await w.store.reviewLink('cup-1', linkKeyOf(STAR, THROW), { verdict: 'one', at });
  const one = await cupWorld(w.depsAt(at + 60_000));
  for (const d of after) assert.equal(dayPrizeState(one, STAR, d), 'linked', d);
  for (const d of before) assert.equal(dayPrizeState(one, STAR, d), 'ready', d);
  // The throwaway disqualified: it links no one — the star counts alone, every day of its pays, whatever was said of the link.
  await w.store.disqualify('cup-1', THROW, { reason: 'Throwaway wallet hitting a teammate’s orders', at });
  const dq = await cupWorld(w.depsAt(at + 60_000));
  const free = dq.entrants.find((e) => e.address === STAR);
  assert.deepEqual([free.linked, free.review, free.teamOnly, free.with, free.disqualified], [[], [], false, null, null]);
  for (const d of won) assert.equal(dayPrizeState(dq, STAR, d), 'ready', d);
  assert.equal(dq.table.find((r) => r.code === 'alpha-team').counted, 5, 'the star counts for its team; the throwaway does not');
});

test("a day whose file never came out is not read: not scored, no standing, no hour of it held against anyone", async () => {
  const { deps, store } = await world();
  // The 10th's file never came out: the reading gave the day up.
  await store.putFarmDay('cup-1', cupFileDay('2026-12-10', null, new Map()));
  const w = await runCup(deps);
  assert.deepEqual(w.noFile, ['2026-12-10']);
  assert.ok(!w.scored.includes('2026-12-10'));
  assert.equal(w.scored.length, 6);
  assert.equal(w.days['2026-12-10'], undefined);
  // The days after it still count: the table never stops at it.
  assert.ok(w.days['2026-12-13']);
  // Its volume is not there — never read as a day of nothing traded.
  assert.equal(w.entrants.find((e) => e.address === W(0x103)).rxnUsd, 6 * 2_000);
  assert.ok(notesOf(w, say, NOW).some((n) => n.includes('Dec 10')));
});

test("a plain reading of a cup's wallet never drops the cup's figures, nor ends it without them; a team's plain page writes nothing", async () => {
  // Hyperliquid's own reader: begun with the cup, a turn asked without it still folds the new fills into the cup's.
  const t0 = START + HOUR;
  const row = (time, oid) => ({ coin: 'BTC', px: '100', sz: '1', side: 'B', time, dir: 'Open Long', fee: '0.01', builderFee: '0', feeToken: 'USDC', closedPnl: '0', startPosition: '0', hash: '0x', oid, tid: oid });
  let fills = [row(t0, 1)];
  const info = async (body) => {
    if (body.type === 'userFillsByTime') return fills.filter((f) => f.time >= body.startTime && f.time <= body.endTime);
    if (body.type === 'userFunding') return [];
    return [['week', { accountValueHistory: [[START, '1000'], [NOW, '1000']], pnlHistory: [[START, '0'], [NOW, '0']], vlm: '1' }]];
  };
  const read = hyperliquidAccount(budgeted(info, memoryCompetitionStore(() => NOW), () => NOW, 100_000));
  const one = await read(W(0x77), START, NOW, END, null, { kept: null });
  assert.ok(one.cup && one.progress.cup);
  fills = [...fills, row(t0 + HOUR, 2)];
  const plain = await read(W(0x77), START, NOW + 60_000, END, one.progress);
  assert.ok(plain.progress.cup, 'the fold is not dropped');
  assert.equal(Object.values(plain.progress.cup.perp).reduce((a, b) => a + b, 0), 200, 'the plain turn folded its fill too');

  // A plain refresh (not asked for the cup) of a wallet whose reading holds the cup's: read with the cup, kept, and never
  // final without the cup's figures.
  const store = memoryCompetitionStore(() => NOW);
  const c = team('alpha-team', 'Alpha');
  await store.create(c);
  await store.join(c.code, W(0x77), START - HOUR);
  const figures = { closes: 6, closeDays: 3, leverage: 2, days: {} };
  const kept = { readAt: NOW - HOUR, account: { ...fixtureAccount(W(0x77)), address: W(0x77) }, progress: { ...one.progress, cup: one.progress.cup }, cup: figures };
  const asked = [];
  const account = async (address, from, until, end, progress, cup) => {
    asked.push(cup);
    return { progress: { ...progress, fills: { ...progress.fills, caughtUp: true }, funding: { ...progress.funding, caughtUp: true } }, account: kept.account, spent: false };
  };
  const after = END + FINAL_AFTER_MS + HOUR;
  const out = await refresh({ store, account, volumes: async () => null, now: after }, c, [W(0x77)], { [W(0x77)]: kept }, await store.members(c.code));
  assert.deepEqual(asked, [{ kept: figures }], 'asked with the cup and its figures as kept');
  assert.deepEqual(out[W(0x77)].cup, figures, 'the figures are not erased');
  assert.ok(out[W(0x77)].progress.cup, 'nor the fold');
  assert.equal(out[W(0x77)].final, undefined, 'not final without the cup’s figures of the reading');

  // A team's plain page: its table as kept — no wallet read, nothing written.
  let wrote = 0;
  const watched = { ...store, putReadings: async (...a) => ((wrote += 1), store.putReadings(...a)), turn: async () => true };
  const table = await tableOf({ store: watched, account: async () => assert.fail('no reading'), volumes: async () => null, now: NOW, writes: false }, c);
  assert.equal(wrote, 0);
  assert.equal(table.members, 1);
  // Which competitions the cup reads: on, named by the plan, and running exactly its days.
  const env = { RXN_CUP: 'on', RXN_CUP_PLAN: JSON.stringify(PLAN) };
  assert.equal(cupHolds(c, env), true);
  // Other days than the plan's: still the cup's to read — the desk may have moved its days, which only the cup's store knows.
  assert.equal(cupHolds({ ...c, to: '2026-12-20' }, env), true);
  assert.equal(cupHolds({ ...c, code: 'other-team' }, env), false);
  assert.equal(cupHolds(c, { ...env, RXN_CUP: 'off' }), false);
});

test('the pages draw the cup as last kept; a page takes the run itself only when it is stale', async () => {
  const { deps, depsAt, store } = await world();
  await runCup(deps);
  await store.disqualify('cup-1', W(0x103), { reason: 'Mirror orders', at: NOW });
  // Within the stale time: the kept cup, as it was.
  const kept = await cupView(depsAt(NOW + 60_000));
  assert.equal(kept.disqualified[W(0x103)], undefined);
  // Stale: the page runs it (the turn is free again).
  const fresh = await cupView(depsAt(NOW + STALE_MS + 60_000));
  assert.equal(fresh.disqualified[W(0x103)].reason, 'Mirror orders');
  // A look-up never runs: the kept cup, whatever its age.
  const look = await cupView(depsAt(NOW + 9 * HOUR), (x) => x, false);
  assert.equal(look.at, NOW + STALE_MS + 60_000);
});

test('a run whose disqualifications, words on links or links seen did not answer keeps no view for the pages — they draw the cup as last read whole', async () => {
  const { deps, depsAt, store } = await world();
  await store.disqualify('cup-1', W(0x103), { reason: 'Mirror orders', at: NOW });
  await store.reviewLink('cup-1', linkKeyOf(W(0x200), W(0x201)), { verdict: 'one', at: NOW });
  const whole = await runCup(deps);
  assert.equal(whole.partial, undefined);
  const kept = await store.view('cup-1');
  for (const broken of ['disqualified', 'linkReviews', 'seenLinks']) {
    const down = Object.assign(Object.create(store), { [broken]: async () => Promise.reject(new Error('upstash down')) });
    const t = NOW + STALE_MS + 60_000 + ['disqualified', 'linkReviews', 'seenLinks'].indexOf(broken) * 3 * RUN_TURN_MS;
    const ran = await runCup({ ...depsAt(t), store: down });
    // The run itself says it read the cup in part — and writes no view: the one kept stands.
    assert.equal(ran.partial, true, broken);
    assert.deepEqual(await store.view('cup-1'), kept, broken);
    // The page that takes the run's turn draws the cup as last read whole: the group and the disqualification stand.
    const page = await cupView({ ...depsAt(t + RUN_TURN_MS), store: down });
    assert.equal(page.at, NOW, broken);
    assert.equal(page.disqualified[W(0x103)].reason, 'Mirror orders', broken);
    assert.equal(page.entrants.find((e) => e.address === W(0x201)).with, W(0x200), broken);
  }
});

test('the cup starts only with enough captains and wallets; before the first day it says how far it stands, after it why it did not', async () => {
  const soon = await world({ now: START - DAY, undecided: true, noDays: true });
  const before = await cupWorld(soon.deps);
  assert.equal(before.phase, 'soon');
  assert.deepEqual(before.start, { ok: false, captains: 1, wallets: 12, needCaptains: 3, needWallets: 20 });
  assert.match(headOf(before, say, START - DAY).start, /teams with a captain: 1 of 3, and traders who joined: 12 of 20/);
  const { deps, store } = await world({ undecided: true });
  const held = await cupWorld(deps);
  assert.equal(held.phase, 'held');
  // Decided at the first look on or after the first day, from the wallets that joined before it — and kept.
  assert.deepEqual(held.start, { ok: false, captains: 1, wallets: 7, needCaptains: 3, needWallets: 20 });
  assert.equal((await store.started('cup-1', PLAN.from)).ok, false);
  // Its teams are listed with their people, nothing counted.
  assert.ok(held.table.length === 3 && held.table.every((t) => t.rank === null && t.counted === 0));
  assert.deepEqual(held.scored, []);
  assert.ok(held.entrants.every((e) => e.pnlUsd === null));
  assert.match(headOf(held, say, NOW).start, /did not start/);
  assert.deepEqual(notesOf(held, say), []);
  // A held cup reads nothing.
  const ran = await runCup({ ...deps, now: NOW + 60_000 });
  assert.equal(ran.phase, 'held');
  assert.equal(ran.unread, 0);
});

test('a store that fails at 00:00 UTC on the first day decides nothing — the cup waits at its start, and the next run decides', async () => {
  const w = await world({ now: START, undecided: true, noDays: true });
  let down = true;
  // Upstash does not answer for one team's competition at the very first minute of the cup.
  const competitions = { ...w.competitions, get: async (code) => (down && code === 'alpha-team' ? Promise.reject(new Error('upstash down')) : w.competitions.get(code)) };
  const first = await runCup({ ...w.depsAt(START), competitions });
  assert.equal(first.start, null, 'not decided');
  assert.equal(first.phase, 'soon', 'waits at its start: neither held nor counting');
  assert.deepEqual(first.left.find((l) => l.code === 'alpha-team'), { code: 'alpha-team', why: 'unread' });
  assert.equal(await w.store.started('cup-1', PLAN.from), null, 'nothing kept for good');
  assert.equal(first.unread, 0);
  // The pages draw the cup as kept: waiting at its start too.
  const look = await cupView({ ...w.depsAt(START + 30_000), competitions }, (x) => x, false);
  assert.equal(look.phase, 'soon');
  assert.equal(look.start, null);
  // The partners' store fails next (a captain not read): still nothing decided.
  down = false;
  const second = await runCup({ ...w.depsAt(START + 60_000), competitions, captainOf: async () => Promise.reject(new Error('partners down')) });
  assert.equal(second.start, null);
  assert.equal(await w.store.started('cup-1', PLAN.from), null);
  // A whole read: decided once, from the wallets that joined before the first day, and kept.
  const third = await runCup({ ...w.depsAt(START + 120_000), competitions });
  assert.deepEqual(third.start, { ok: false, captains: 1, wallets: 7, needCaptains: 3, needWallets: 20 });
  assert.deepEqual(await w.store.started('cup-1', PLAN.from), { ok: false, captains: 1, wallets: 7, at: START + 120_000 });
  assert.equal(third.phase, 'held');
  // A team that is simply missing is no failed read: it decides as before.
  assert.deepEqual(third.left, [{ code: 'ghost-team', why: 'missing' }, { code: 'odd-team', why: 'dates' }]);
});

test("days moved on the desk stand over the plan's — a final too early for them let go — and a held cup's door opens again on its new days", async () => {
  const p = planOfJson({ final: '2026-12-31T12:00:00Z' });
  const moved = { from: '2027-01-04', to: '2027-01-24', at: NOW };
  const m = withDates(p, moved);
  assert.deepEqual([m.id, m.teams, m.from, m.to, m.final], [p.id, p.teams, '2027-01-04', '2027-01-24', null]);
  assert.equal(withDates(p, null), p);
  assert.equal(withDates(p, { from: 'soon', to: 'later', at: NOW }), p, 'a broken record moves nothing');
  assert.equal(withDates(planOfJson({ final: '2027-02-01T00:00:00Z' }), moved).final, Date.parse('2027-02-01T00:00:00Z'), 'a final late enough stays');
  assert.equal(datesProblemOf('2026-12-15', '2026-12-30', NOW), null);
  assert.match(datesProblemOf('2026-12-14', '2026-12-30', NOW), /ще попереду/);
  assert.match(datesProblemOf('2026-12-15', '2026-12-15', NOW), /щонайменше два/);
  assert.match(datesProblemOf('2026-12-15', '2027-01-30', NOW), /не більше 28/);
  assert.match(datesProblemOf('15.12.2026', '2026-12-30', NOW), /дні UTC/);
  // Held at its first day on the old days: the door is shut; on the new days it opens — no one needs to join again.
  const competitions = memoryCompetitionStore(() => NOW);
  const store = memoryCupStore(() => NOW);
  await competitions.create(team('alpha-team', 'Alpha', null, { from: m.from, to: m.to }));
  await store.putStarted('cup-1', p.from, { ok: false, captains: 1, wallets: 4, at: START });
  const c = await competitions.get('alpha-team');
  const req = new Request('https://rxn.gg/api/competitions');
  assert.equal((await cupGate(async () => ({ plan: p, competitions, store }), () => NOW)(c, W(0x999), req)).code, 'held');
  assert.equal(await cupGate(async () => ({ plan: m, competitions, store }), () => NOW)(c, W(0x999), req), null);
});

test('a join to a team of the cup never passes without its door — a cup whose store does not answer refuses that join only, never one to another competition', async () => {
  const competitions = memoryCompetitionStore(() => NOW);
  const c = team('alpha-team', 'Alpha');
  const other = team('night-league', 'Night League');
  await competitions.create(c);
  await competitions.create(other);
  const down = Promise.reject(new Error('upstash down'));
  down.catch(() => undefined);
  const planned = () => PLAN.teams;
  const req = () => new Request('https://rxn.gg/api/competitions');
  // A team of the cup: refused, «try again» — never let through without the cup's door.
  const refused = await cupGate(() => down, () => NOW, planned)(c, W(0x999), req());
  assert.deepEqual([refused.status, refused.code], [503, 'busy']);
  assert.match(refused.error, /did not answer/);
  const held = await cupHold(() => down, planned)(c, W(0x999));
  assert.deepEqual([held.refusal.status, held.refusal.code, held.undo], [503, 'busy', null]);
  // Any other competition: the cup has nothing to say of it — its join goes on.
  assert.equal(await cupGate(() => down, () => NOW, planned)(other, W(0x999), req()), null);
  assert.deepEqual(await cupHold(() => down, planned)(other, W(0x999)), { refusal: null, undo: null });
  // Through the competitions' own route: the cup down, a join to another competition is signed; to a team of the cup — 503.
  const deps = { store: competitions, partners: null, live: async () => 'live', idle: async () => 'active', recover: async () => W(0x999), checksum, now: NOW, onVercel: false, gate: cupGate(() => down, () => NOW, planned), hold: cupHold(() => down, planned) };
  const ask = (code) => {
    const body = JSON.stringify({ kind: 'join', code, address: W(0x999), step: 'prepare' });
    return new Request('https://rxn.gg/api/competitions', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(body.length), origin: 'https://rxn.gg' }, body });
  };
  assert.equal((await competitionRoute(deps, ask('night-league'))).status, 200);
  assert.equal((await competitionRoute(deps, ask('alpha-team'))).status, 503);
  // The plan names the teams without the store: the switch off, none.
  const { plannedTeamsOf } = await import('./wire.ts');
  assert.deepEqual(plannedTeamsOf({ RXN_CUP: 'on', RXN_CUP_PLAN: JSON.stringify(PLAN) }, NOW), PLAN.teams);
  assert.deepEqual(plannedTeamsOf({ RXN_CUP_PLAN: JSON.stringify(PLAN) }, NOW), []);
});

test('a wallet joins one team only, for good: not after leaving another, not from a closed place, not after the last day to join, not into a held cup', async () => {
  const { competitions, plan, store } = await world();
  const door = async () => ({ plan, competitions, store });
  const gate = cupGate(door, () => NOW);
  const c = await competitions.get('beta-team');
  const req = (headers = {}) => new Request('https://rxn.gg/api/competitions', { headers });
  assert.equal(await gate(c, W(0x999), req()), null);
  assert.equal((await gate(c, W(0x100), req())).code, 'team');
  // Left Alpha after the start: no other team takes it.
  await competitions.leave('alpha-team', W(0x103), true);
  assert.equal((await gate(c, W(0x103), req())).code, 'left');
  // Left Gamma before the start (not barred there): its hold stays — still no other team.
  await store.holdTeam('cup-1', W(0x998), 'gamma-team');
  assert.equal((await gate(c, W(0x998), req())).code, 'left');
  assert.equal((await gate(c, W(0x999), req({ 'x-vercel-ip-country': 'US' }))).status, 451);
  assert.equal((await gate(c, W(0x999), req({ 'x-vercel-ip-country': 'UA', 'x-vercel-ip-country-region': '43' }))).code, 'region');
  assert.equal(await gate(c, W(0x999), req({ 'x-vercel-ip-country': 'UA', 'x-vercel-ip-country-region': '30' })), null);
  const late = cupGate(door, () => Date.parse('2026-12-22T00:00:00Z'));
  assert.equal((await late(c, W(0x999), req())).code, 'cupLate');
  // A cup held at its first day takes no one: it waits for new dates, and says why.
  const heldStore = memoryCupStore(() => NOW);
  await heldStore.putStarted('cup-1', plan.from, { ok: false, captains: 1, wallets: 4, at: START });
  const held = await cupGate(async () => ({ plan, competitions, store: heldStore }), () => NOW)(c, W(0x999), req());
  assert.deepEqual([held.status, held.code], [409, 'held']);
  assert.match(held.error, /did not start/);
  // A competition that is no team of the cup passes untouched.
  assert.equal(await gate({ ...c, code: 'other' }, W(0x100), req({ 'x-vercel-ip-country': 'US' })), null);
  // The competitions' door says the cup's refusal as it comes, before any words are written.
  const route = await competitionRoute(
    { store: competitions, partners: null, live: async () => 'live', idle: async () => 'active', recover: async () => null, checksum, now: NOW, onVercel: false, gate },
    new Request('https://rxn.gg/api/competitions', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': '200', origin: 'https://rxn.gg' }, body: JSON.stringify({ step: 'prepare', kind: 'join', code: 'beta-team', address: W(0x100) }) }),
  );
  assert.equal(route.status, 409);
  assert.equal((await route.json()).code, 'team');
});

let nonces = 0;
/** A signed join, the signature taken for the wallet's own (the door's recovery stands in). */
const joinOf = (code, address) => {
  const body = JSON.stringify({ kind: 'join', code, address, nonce: (++nonces).toString(16).padStart(16, '0'), issuedAt: new Date(NOW).toISOString(), signature: `0x${'ab'.repeat(65)}` });
  return new Request('https://rxn.gg/api/competitions', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(body.length), origin: 'https://rxn.gg' }, body });
};

test('two joins of one wallet to two teams at the same moment: one goes through, the other finds its team', async () => {
  const { competitions, plan, store } = await world();
  const door = async () => ({ plan, competitions, store });
  const deps = (live = async () => 'live') => ({ store: competitions, partners: null, live, idle: async () => 'active', recover: async (_m, _s) => W(0x777), checksum, now: NOW, onVercel: false, gate: cupGate(door, () => NOW), hold: cupHold(door) });
  const [a, b] = await Promise.all([competitionRoute(deps(), joinOf('alpha-team', W(0x777))), competitionRoute(deps(), joinOf('gamma-team', W(0x777)))]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  const lost = a.status === 409 ? a : b;
  assert.equal((await lost.json()).code, 'team');
  const inAlpha = await competitions.isMember('alpha-team', W(0x777));
  const inGamma = await competitions.isMember('gamma-team', W(0x777));
  assert.equal(Number(inAlpha) + Number(inGamma), 1);
  assert.equal(await store.teamOf('cup-1', W(0x777)), inAlpha ? 'alpha-team' : 'gamma-team');
  // A join that does not go through lets go of the hold it took: an empty account may try another team once it has money.
  const empty = await competitionRoute({ ...deps(async () => 'empty'), recover: async () => W(0x778) }, joinOf('alpha-team', W(0x778)));
  assert.equal((await empty.json()).code, 'empty');
  assert.equal(await store.teamOf('cup-1', W(0x778)), null);
  const ok = await competitionRoute({ ...deps(), recover: async () => W(0x778) }, joinOf('gamma-team', W(0x778)));
  assert.equal(ok.status, 200);
  assert.equal(await store.teamOf('cup-1', W(0x778)), 'gamma-team');
});

/** Reads the made-up cup after its end until every wallet's final reading is in: a run a minute. */
async function readAfterEnd(w) {
  let t = END + 2 * HOUR;
  for (let i = 0; i < 4; i += 1) {
    await runCup(w.depsAt(t));
    t += 61_000;
  }
}

test('the final table is kept only once the organizer confirmed it and nothing is waiting; then it stands, with its captains', async () => {
  const prizes = { teams: [450, 270, 180], streak: [200, 120], captains: 350 };
  // Beta's pair: four fills against each other on the 10th — linked that day, a share far under a fifth over the whole cup.
  const w = await world({ planOver: { prizes, final: '2026-12-31T12:00:00Z' } });
  for (let i = 0; i < 5; i += 1) await w.competitions.join('gamma-team', W(0x310 + i), Date.parse('2026-12-06T00:00:00Z'));
  // Every day of the file out, the last one's rules against farming not read yet.
  await w.seedDays(Date.parse('2026-12-31T12:00:00Z'), ['2026-12-27']);
  await readAfterEnd(w);
  const at = Date.parse('2026-12-31T12:00:00Z');
  const waiting = await runCup(w.depsAt(at));
  assert.equal(waiting.phase, 'final');
  assert.equal(waiting.final, false);
  assert.deepEqual(waiting.waiting, { wallets: 0, days: 1, links: 1, queued: 0 });
  // The share fell long ago — the link stays seen, and the final table waits for the word on it.
  const pair = waiting.links[linkKeyOf(W(0x200), W(0x201))];
  assert.ok(pair.now.share < CUP.link.minShare, String(pair.now.share));
  assert.deepEqual([pair.seen.day, pair.final], ['2026-12-10', 'open']);
  assert.equal(await w.store.final('cup-1'), null);
  assert.ok(notesOf(waiting, say).some((n) => /Being confirmed/.test(n)));
  assert.deepEqual(awardsOf(w.plan, waiting), [], 'no prize before the final table');
  // The last day read whole: the final table still waits for the organiser's word on Beta's link of one team.
  await w.seedDays(at);
  const word = await runCup(w.depsAt(at + 61_000));
  assert.equal(word.final, false);
  assert.deepEqual(word.waiting, { wallets: 0, days: 0, links: 1, queued: 0 });
  assert.equal(await w.store.final('cup-1'), null);
  // «Not one person»: the next run keeps the final table, each of the two counted on its own.
  await w.store.reviewLink('cup-1', linkKeyOf(W(0x200), W(0x201)), { verdict: 'apart', at: at + 61_000 });
  const kept = await runCup(w.depsAt(at + 122_000));
  assert.equal(kept.final, true);
  assert.ok(kept.entrants.filter((e) => e.address === W(0x200) || e.address === W(0x201)).every((e) => !e.teamOnly && !e.review.length));
  // A later disqualification, a new captain in the partners' store: the kept table and its captains stand.
  await w.store.disqualify('cup-1', W(0x103), { reason: 'late', at: at + DAY });
  w.setCaptain(W(0xbeef));
  const again = await cupView(w.depsAt(Date.parse('2027-01-01T00:00:00Z')));
  assert.equal(again.final, true);
  assert.deepEqual(again.table, kept.table);
  assert.equal(again.captains['alpha-team'], W(0xc0de));
  const awards = awardsOf(w.plan, again);
  const team1 = again.table.find((t) => t.rank === 1);
  const teamPay = awards.filter((a) => a.track === 'team' && a.team === team1.code);
  assert.ok(teamPay.reduce((s, a) => s + a.micro, 0) > 0);
  assert.ok(teamPay.every((a) => again.entrants.find((e) => e.address === a.address).pnlUsd > 0));
  assert.equal(awards.filter((a) => a.track === 'streak').reduce((s, a) => s + a.micro, 0) <= 320_000_000, true);
  // A captain's share counts the gated wallets of their team, never their own wallet — the captain the final table names.
  const cap = awards.filter((a) => a.track === 'captain');
  assert.ok(cap.length > 0 && cap.every((a) => a.address === W(0xc0de)));
  assert.equal(awardsOf({ prizes: null }, again).length, 0);
  assert.equal(awardsFor(awards, W(0xdead)).micro, 0);
});

test('M1: the share fell under a fifth — the group found one person’s holds: no place, points or prize of their own, its days stay «one person», the desk keeps the row', async () => {
  const A0 = W(0x200);
  const A1 = W(0x201);
  const KEY = linkKeyOf(A0, A1);
  // Beta's 0x201 and 0x200, one person: $4,000 against each other on the 10th — 57 % of the larger one's volume by then.
  const w = await world({ planOver: { prizes: { daily: [30, 20, 10] } }, noDays: true });
  const t1 = Date.parse('2026-12-11T03:00:00Z');
  await w.seedDays(t1);
  const first = await runCup(w.depsAt(t1));
  assert.deepEqual(first.entrants.find((e) => e.address === A0).review, [A1]);
  assert.deepEqual([first.links[KEY].seen.day, first.links[KEY].final], ['2026-12-10', 'open'], 'the final table will wait for the word');
  assert.ok(first.links[KEY].now.share > 0.5);
  // Written down once, as first seen.
  assert.deepEqual(Object.keys(await w.store.seenLinks('cup-1')), [KEY]);
  const keptThen = Object.keys(first.days).sort();
  assert.ok(keptThen.includes('2026-12-10'), keptThen.join());
  // The organiser looks at the fills: one person.
  await w.store.reviewLink('cup-1', KEY, { verdict: 'one', at: t1 });
  const one = await runCup(w.depsAt(t1 + RUN_TURN_MS));
  const byOne = Object.fromEntries(one.entrants.map((e) => [e.address, e]));
  assert.ok(byOne[A0].teamOnly && byOne[A1].with === A0);
  // Eight more days: each trades $2,000 a day elsewhere, the pair never against each other again — the share falls to 17 %.
  const t2 = Date.parse('2026-12-19T10:00:00Z');
  await w.seedDays(t2);
  const later = await runCup(w.depsAt(t2));
  assert.ok(later.links[KEY].now.share < CUP.link.minShare, String(later.links[KEY].now.share));
  const by = Object.fromEntries(later.entrants.map((e) => [e.address, e]));
  // The group holds: 0x200 carries 0x201 for the team, neither takes a place, streak points or a share of a prize.
  assert.deepEqual([by[A0].group, by[A0].with, by[A0].teamOnly, by[A1].with, by[A1].teamOnly], [[A1], null, true, A0, true]);
  assert.deepEqual([by[A0].linked, by[A1].linked], [[A1], [A0]]);
  assert.equal(by[A0].capitalUsd, 10_000);
  assert.ok(!by[A1].passes);
  assert.equal(later.streak.some((r) => r.address === A0 || r.address === A1), false);
  assert.equal(teamPrizeSplit(100, later.entrants.filter((e) => e.team === 'beta-team')).some((s) => s.address === A0 || s.address === A1), false);
  // The days kept with the link stay «one person» — never «ready to pay» again — and no day kept after it ranks them.
  for (const d of Object.keys(later.days).filter((d) => d >= '2026-12-10')) {
    for (const r of later.days[d].rows.filter((r) => r.address === A0 || r.address === A1)) assert.equal(dayPrizeState(later, r.address, d), 'linked', d);
    if (!keptThen.includes(d)) assert.ok(!later.days[d].rows.some((r) => r.address === A0 || r.address === A1), d);
  }
  // The cup keeps the link for the desk, with the word, the numbers then and now.
  assert.deepEqual([later.verdicts[KEY].verdict, later.links[KEY].seen.day, later.links[KEY].final], ['one', '2026-12-10', null]);
  // The record of the link gone too (a store wiped by hand): the days read say the same — linked on the 10th.
  const again = await cupWorld({ ...w.depsAt(t2), store: Object.assign(Object.create(w.store), { seenLinks: async () => ({}) }) });
  assert.ok(again.entrants.find((e) => e.address === A1).with === A0);
  // Only a disqualification lifts it: 0x201 out, 0x200 stands alone.
  await w.store.disqualify('cup-1', A1, { reason: 'Second wallet of one person', at: t2 });
  const dq = await cupWorld(w.depsAt(t2 + RUN_TURN_MS));
  assert.deepEqual([dq.entrants.find((e) => e.address === A0).teamOnly, dq.entrants.find((e) => e.address === A0).linked], [false, []]);
});

/** A signed leave at `at`, the signature taken for the wallet's own (the door's recovery stands in). */
const leaveOf = (code, address, at) => {
  const body = JSON.stringify({ kind: 'leave', code, address, nonce: (++nonces).toString(16).padStart(16, '0'), issuedAt: new Date(at).toISOString(), signature: `0x${'ab'.repeat(65)}` });
  return new Request('https://rxn.gg/api/competitions', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(body.length), origin: 'https://rxn.gg' }, body });
};
/** The competitions' door as the route wires it for a cup: the cup's gate, hold and record of a leave. */
const doorDeps = (w, wallet, at, store = w.store) => {
  const door = async () => ({ plan: w.plan, competitions: w.competitions, store });
  return { store: w.competitions, partners: null, live: async () => 'live', idle: async () => 'active', recover: async () => wallet, checksum, now: at, onVercel: false, gate: cupGate(door, () => at), hold: cupHold(door), leave: cupLeave(door) };
};

test('leaving the team after the start keeps the one-person record — the partner stays team-only, its days stay «one person», the desk keeps the row', async () => {
  const A0 = W(0x200);
  const A1 = W(0x201);
  const KEY = linkKeyOf(A0, A1);
  // M1's pair: Beta's 0x200 and 0x201 traded $4,000 against each other on the 10th; 0x200 won $900 of it.
  const w = await world({ planOver: { prizes: { teams: [450, 270, 180], daily: [30, 20, 10] } }, noDays: true, pnl: { [A0]: 900, [A1]: -950 } });
  const t1 = Date.parse('2026-12-11T03:00:00Z');
  await w.seedDays(t1);
  await runCup(w.depsAt(t1));
  await w.store.reviewLink('cup-1', KEY, { verdict: 'one', at: t1 });
  const one = await runCup(w.depsAt(t1 + RUN_TURN_MS));
  assert.ok(one.entrants.find((e) => e.address === A0).teamOnly);
  const keptThen = Object.keys(one.days).filter((d) => one.days[d].rows.some((r) => r.address === A0 || r.address === A1));
  assert.ok(keptThen.length > 0, 'the pair holds places of days kept with the link');
  // 0x201 leaves the team with one signature, after the start: the cup writes down who left which team, then the leave.
  const at = t1 + HOUR;
  const left = await competitionRoute(doorDeps(w, A1, at), leaveOf('beta-team', A1, at));
  assert.equal(left.status, 200);
  assert.equal(await w.competitions.isMember('beta-team', A1), false);
  assert.equal(await w.competitions.hasLeft('beta-team', A1), true);
  assert.deepEqual((await w.store.left('cup-1'))[A1], { team: 'beta-team', joinedAt: START + 2 * DAY + 5 * HOUR, leftAt: at });
  // Eight more days, the pair never against each other again.
  const t2 = Date.parse('2026-12-19T10:00:00Z');
  await w.seedDays(t2);
  const later = await runCup(w.depsAt(t2));
  const a0 = later.entrants.find((e) => e.address === A0);
  // Leaving undid nothing: 0x200 is still one person with 0x201 — team-only, no place, streak points or prize of its own —
  // and the group, half of it unreadable now, counts for nothing: the $900 won from its twin is not the team's.
  assert.deepEqual([a0.linked, a0.group, a0.teamOnly, a0.leftGroup, a0.passes], [[A1], [A1], true, true, false]);
  assert.equal(missOf(a0), 'left');
  // Its own place says why, in its words.
  assert.ok(placeView(cupPlace(later, A0), later, say).lines.includes('Found one person with a wallet that left the team: counts for nothing'));
  assert.equal(later.entrants.some((e) => e.address === A1), false, 'no row of the wallet that left on any page');
  assert.equal(later.streak.some((r) => r.address === A0), false);
  assert.equal(teamPrizeSplit(100, later.entrants.filter((e) => e.team === 'beta-team')).some((x) => x.address === A0), false);
  assert.equal(later.table.find((r) => r.code === 'beta-team').counted, 3, 'Beta: 0x202–0x204 count; neither of the pair');
  assert.equal(awardsOf(later.plan, { ...later, final: true }).some((x) => x.address === A0), false);
  // The days kept with the link stay «one person» — never «ready to pay».
  for (const d of keptThen) for (const r of later.days[d].rows.filter((r) => r.address === A0)) assert.equal(dayPrizeState(later, A0, d), 'linked', d);
  // The desk keeps the pair, the word, the numbers then and now, and who left.
  assert.deepEqual([later.verdicts[KEY].verdict, later.links[KEY].seen.day], ['one', '2026-12-10']);
  const gone = later.gone.find((g) => g.address === A1);
  assert.deepEqual([gone.team, gone.leftAt, gone.left, gone.with, gone.group], ['beta-team', at, true, A0, [A0]]);
  // The cup is still read whole: no view kept on half of it.
  assert.equal(later.partial, undefined);
  // It cannot come back, to this team or another.
  const back = await competitionRoute(doorDeps(w, A1, t2), joinOf('gamma-team', A1));
  assert.equal((await back.json()).code, 'left');
  // Only a disqualification lifts it: 0x201 disqualified, 0x200 counts on its own again.
  await w.store.disqualify('cup-1', A1, { reason: 'Second wallet of one person', at: t2 });
  const dq = await cupWorld(w.depsAt(t2 + RUN_TURN_MS));
  assert.deepEqual([dq.entrants.find((e) => e.address === A0).teamOnly, dq.entrants.find((e) => e.address === A0).linked], [false, []]);
});

test('a link with no word, or across teams, holds after the leave — the partner waits for the word, its link holds a place in the ceiling', async () => {
  const A0 = W(0x200);
  const A1 = W(0x201);
  const w = await world({ planOver: { prizes: { daily: [30, 20, 10] } }, noDays: true });
  const t1 = Date.parse('2026-12-11T03:00:00Z');
  await w.seedDays(t1);
  await runCup(w.depsAt(t1));
  const left = await competitionRoute(doorDeps(w, A1, t1 + HOUR), leaveOf('beta-team', A1, t1 + HOUR));
  assert.equal(left.status, 200);
  const t2 = Date.parse('2026-12-14T10:00:00Z');
  await w.seedDays(t2);
  const later = await runCup(w.depsAt(t2));
  const a0 = later.entrants.find((e) => e.address === A0);
  assert.deepEqual([a0.linked, a0.review, a0.teamOnly], [[A1], [A1], false], 'no word: counts on its own, listed for review');
  assert.equal(pendingOf(later, A0).length, 1, "its prizes wait for the organiser's word");
  assert.equal(finalPrizeState(later, A0, 'team'), 'review');
  for (const d of Object.keys(later.days).filter((d) => d >= '2026-12-10')) for (const r of later.days[d].rows.filter((r) => r.address === A0)) assert.equal(dayPrizeState(later, A0, d), 'review', d);
  assert.equal(later.links[linkKeyOf(A0, A1)].final, 'open', 'the link holds its place in the team’s ceiling');
  // Across teams: Alpha's 0x102 traded against Beta's 0x200, then 0x200 left — 0x102's payout still waits for a look.
  const x = await world({ cross: true, noDays: true });
  await x.seedDays(t1);
  await runCup(x.depsAt(t1));
  assert.equal((await competitionRoute(doorDeps(x, A0, t1 + HOUR), leaveOf('beta-team', A0, t1 + HOUR))).status, 200);
  const xl = await runCup(x.depsAt(t2));
  assert.equal(xl.entrants.find((e) => e.address === W(0x102)).crossTeam, true);
  assert.deepEqual(reviewOf(xl, W(0x102)), [A0]);
});

test('no leave after the start without its record — a cup that does not answer keeps the wallet in; before the start nothing is written', async () => {
  const A1 = W(0x201);
  const w = await world();
  const down = Object.assign(Object.create(w.store), { putLeft: async () => { throw new Error('down'); } });
  const refused = await competitionRoute(doorDeps(w, A1, NOW, down), leaveOf('beta-team', A1, NOW));
  assert.deepEqual([refused.status, (await refused.json()).code], [503, 'busy']);
  assert.equal(await w.competitions.isMember('beta-team', A1), true, 'still in: the leave waits for its record');
  // Before the start: a leave changes nothing the cup counts — no record, and the wallet may join that team again.
  const early = await world({ now: START - DAY });
  const before = await competitionRoute(doorDeps(early, W(0x100), START - DAY), leaveOf('alpha-team', W(0x100), START - DAY));
  assert.equal(before.status, 200);
  assert.deepEqual(await early.store.left('cup-1'), {});
  assert.equal(await early.competitions.hasLeft('alpha-team', W(0x100)), false);
});

test('a swarm of throwaway wallets in a star’s team holds the final table for the first five links only; the sixth waits for the word at its payout — said after the table, it moves no table', async () => {
  const STAR = W(0x100);
  const swarm = [1, 2, 3, 4, 5].map((i) => [W(0x100 + i), STAR]);
  // Five throwaways hit the star on the 10th; Beta's own pair is linked that day too. Alpha: five links, Beta: one —
  // the ceiling is per team, so a sixth in Alpha (0x105 also hits 0x104) is queued. Every Alpha wallet in profit: each
  // link is of a prize holder, so the order is the day's, then the key's.
  const gains = Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [W(0x100 + i), 60 + 10 * i]));
  const w = await world({ planOver: { prizes: { teams: [450, 270, 180] }, final: '2026-12-31T12:00:00Z' }, swarm: [...swarm, [W(0x105), W(0x104)], [W(0x201), W(0x200)]], pnl: gains });
  await w.seedDays(Date.parse('2026-12-31T12:00:00Z'));
  await readAfterEnd(w);
  const at = Date.parse('2026-12-31T12:00:00Z');
  const first = await runCup(w.depsAt(at));
  assert.equal(CUP.link.reviewsPerTeam, 5);
  assert.deepEqual(first.waiting, { wallets: 0, days: 0, links: 6, queued: 1 });
  const alpha = Object.entries(first.links).filter(([k]) => k.split('|').every((a) => a.startsWith('0x0000000000000000000000000000000000000') && parseInt(a, 16) < 0x200));
  assert.equal(alpha.length, 6);
  const queued = alpha.filter(([, l]) => l.final === 'queued').map(([k]) => k);
  assert.equal(queued.length, 1);
  assert.deepEqual(Object.values(first.links).map((l) => l.final).sort(), ['open', 'open', 'open', 'open', 'open', 'open', 'queued']);
  // The organiser says «not one person» on the six the table waits for: the table is kept, the queued link without a word.
  for (const [k, l] of Object.entries(first.links)) if (l.final === 'open') await w.store.reviewLink('cup-1', k, { verdict: 'apart', at });
  const kept = await runCup(w.depsAt(at + 61_000));
  assert.equal(kept.final, true);
  const [qa, qb] = queued[0].split('|');
  // A prize of the final table of a wallet of the queued link waits for the word at its payout.
  const winners = awardsOf(w.plan, kept).filter((a) => a.address === qa || a.address === qb);
  assert.ok(winners.length > 0, 'the queued pair holds a prize of the final table');
  for (const a of winners) assert.ok(pendingOf(kept, a.address).length > 0, a.address);
  assert.equal(kept.links[queued[0]].final, 'queued');
  // The word said on the queued link after the table: it moves no table — only whether the two's own prizes are paid.
  await w.store.reviewLink('cup-1', queued[0], { verdict: 'one', at: at + 2 * DAY });
  const after = await cupWorld(w.depsAt(at + 2 * DAY));
  assert.equal(after.final, true);
  assert.deepEqual(after.table, kept.table);
  assert.deepEqual(after.verdicts[queued[0]].verdict, 'one');
  assert.deepEqual(after.entrants.find((e) => e.address === qa).review, []);
  for (const a of winners) assert.deepEqual([pendingOf(after, a.address).length, finalPrizeState(after, a.address, a.track)], [0, 'linked'], a.address);
  // A word said since on a link the table waited for reaches nothing: the kept word stands.
  const [oa, ob] = Object.keys(first.links).find((k) => first.links[k].final === 'open').split('|');
  await w.store.reviewLink('cup-1', linkKeyOf(oa, ob), { verdict: 'one', at: at + 2 * DAY });
  assert.equal((await cupWorld(w.depsAt(at + 2 * DAY))).verdicts[linkKeyOf(oa, ob)].verdict, 'apart');
  // «Not one person» on the queued one instead: paid as the table says.
  await w.store.reviewLink('cup-1', queued[0], { verdict: 'apart', at: at + 2 * DAY });
  const apart = await cupWorld(w.depsAt(at + 2 * DAY));
  for (const a of winners) assert.deepEqual([pendingOf(apart, a.address).length, finalPrizeState(apart, a.address, a.track)], [0, 'ready'], a.address);
});

test('the ceiling takes the links of prize holders first — a pair of winners is never queued behind a swarm of losers', async () => {
  // The same swarm: Alpha's six links seen on one day. In profit (the team's prize): 0x103, 0x104, 0x105 only.
  const swarm = [1, 2, 3, 4, 5].map((i) => [W(0x100 + i), W(0x100)]);
  const w = await world({ planOver: { prizes: { teams: [450, 270, 180] }, final: '2026-12-31T12:00:00Z' }, swarm: [...swarm, [W(0x105), W(0x104)], [W(0x201), W(0x200)]] });
  await w.seedDays(Date.parse('2026-12-31T12:00:00Z'));
  await readAfterEnd(w);
  const first = await runCup(w.depsAt(Date.parse('2026-12-31T12:00:00Z')));
  const holders = new Set(awardsOf(w.plan, { ...first, final: true }).map((a) => a.address));
  assert.deepEqual([...holders].filter((a) => first.entrants.find((e) => e.address === a)?.team === 'alpha-team').sort(), [W(0x103), W(0x104), W(0x105)]);
  // By the day and the key alone the winners' own pair 0x104–0x105 was sixth — queued, the final table would not wait for
  // it. Now it is open, and the link of two wallets with no prize waits at its payout instead.
  assert.equal(first.links[linkKeyOf(W(0x104), W(0x105))].final, 'open');
  const queued = Object.entries(first.links).filter(([, l]) => l.final === 'queued').map(([k]) => k);
  assert.deepEqual(queued, [linkKeyOf(W(0x100), W(0x102))]);
  assert.ok(queued[0].split('|').every((a) => !holders.has(a)));
  // «One person» said on the winners' pair before the table: they drop out of the team's prize, the honest below move up.
  await w.store.reviewLink('cup-1', linkKeyOf(W(0x104), W(0x105)), { verdict: 'one', at: Date.parse('2026-12-31T12:00:00Z') });
  const after = await runCup(w.depsAt(Date.parse('2026-12-31T12:01:01Z')));
  const paid = awardsOf(w.plan, { ...after, final: true }).filter((a) => a.team === 'alpha-team').map((a) => a.address);
  assert.ok(!paid.includes(W(0x104)) && !paid.includes(W(0x105)) && paid.includes(W(0x103)), paid.join());
});

test("each day's prize goes to that day's best returns once the day is read whole; nothing without a daily prize", async () => {
  const w = await world({ planOver: { prizes: { daily: [30, 20] } } });
  await w.seedDays(NOW, ['2026-12-12']);
  const world1 = await runCup(w.deps);
  const daily = dailyAwardsOf(world1);
  const days = [...new Set(daily.map((a) => a.day))];
  // The days read whole, not the one whose rules against farming are still to read.
  assert.ok(days.length > 0 && !days.includes('2026-12-12'));
  for (const day of days) assert.equal(daily.filter((a) => a.day === day).reduce((s, a) => s + a.micro, 0), 50_000_000, day);
  assert.ok(daily.every((a) => !world1.entrants.find((e) => e.address === a.address).with));
  // Days kept while the plan named no daily prize have none.
  const none = await world();
  assert.deepEqual(dailyAwardsOf(await runCup(none.deps)), []);
  const said = headOf({ plan: w.plan, phase: 'live' }, say, NOW);
  assert.deepEqual(said.prize.lines, ['Each day: $30 · $20']);
});

test("a day's prize is paid in the amounts kept with the day — a change of the plan's daily reaches only the days kept after it", async () => {
  // The 7th … 11th are read whole with daily [30, 20]; the 12th waits for its rules against farming.
  const w = await world({ planOver: { prizes: { daily: [30, 20] } } });
  await w.seedDays(NOW, ['2026-12-12']);
  const first = await runCup(w.deps);
  const kept = Object.keys(first.days).sort();
  assert.ok(kept.length >= 3 && !kept.includes('2026-12-12'));
  const sum = (world, day) => dailyAwardsOf(world).filter((a) => a.day === day).reduce((s, a) => s + a.micro, 0);
  // The organizer raises the daily prize — a new plan (a redeploy) — and the 12th's rules are read after it.
  const raised = planOfJson({ prizes: { daily: [100, 50] } });
  await w.seedDays(NOW);
  const later = await runCup({ ...w.depsAt(NOW + 10 * 60_000), plan: raised });
  // The days kept before keep their amounts; the day kept after takes the new ones.
  for (const day of kept) {
    assert.deepEqual(later.days[day].daily, [30, 20], day);
    assert.equal(sum(later, day), 50_000_000, day);
  }
  assert.deepEqual(later.days['2026-12-12'].daily, [100, 50]);
  assert.equal(sum(later, '2026-12-12'), 150_000_000);
  // Taken away from the plan: nothing kept changes either.
  const gone = await cupWorld({ ...w.depsAt(NOW + 20 * 60_000), plan: planOfJson() });
  assert.equal(sum(gone, kept[0]), 50_000_000);
  assert.equal(sum(gone, '2026-12-12'), 150_000_000);
});

test("a person's place: their own row when in, just joined when not read yet, their open history when not in", async () => {
  const { deps, competitions } = await world();
  await runCup(deps);
  const w = await cupView(deps);
  const mine = cupPlace(w, W(0x100));
  assert.equal(mine.joined, true);
  assert.equal(mine.team, 'alpha-team');
  assert.equal(mine.checks.length, 7);
  assert.equal(cupPlace(w, W(0xabc)), null);
  const series = (step) => {
    const value = [];
    const pnl = [];
    for (let t = START - DAY; t <= NOW; t += step) {
      value.push([t, 2_000]);
      pnl.push([t, ((t - START) / DAY) * 20]);
    }
    return { value, pnl, volume: 1 };
  };
  const look = historyPlace(w, W(0xabc), { week: series(2 * HOUR), month: series(DAY) }, NOW);
  assert.equal(look.joined, false);
  assert.ok(look.returnBps > 0 && look.rank >= 1 && look.of === w.entrants.filter((e) => e.returnBps !== null && !e.teamOnly).length + 1);
  const said = placeView(look, w, say);
  assert.match(said.lines[0], /you would stand/);
  assert.match(said.fine, /from the moment it joins/);
  const empty = placeView(historyPlace(w, W(0xabc), null, NOW), w, say);
  assert.equal(empty.empty, true);
  const own = placeView(mine, w, say);
  assert.equal(own.joined, true);
  assert.equal(own.checks.length, 7);
  // Joined since the cup was last kept: the door says so from the team itself, without a new reading.
  await competitions.join('gamma-team', W(0x555), NOW + 1_000);
  const open = async () => ({ plan: deps.plan, competitions, store: deps.store, fixtures: true, deps: () => ({ ...deps, now: NOW + 2_000 }) });
  const answer = await cupRoute({ open, windows: async () => null, say: (p) => p, recover: recoverSigner, checksum, now: NOW + 2_000, onVercel: false }, post({ step: 'place', address: W(0x555), locale: 'en' }));
  const place = (await answer.json()).place;
  assert.equal(place.joined, true);
  assert.equal(place.team, 'gamma-team');
  assert.equal(place.miss, 'unread');
});

test('no word of money anywhere while no prize is set; the prize as set once it is', async () => {
  const none = headOf({ plan: planOfJson(), phase: 'live' }, say, NOW);
  assert.ok('none' in none.prize);
  assert.doesNotMatch(none.prize.none, /\$/);
  const rules = rulesView(planOfJson(), say, 'en');
  const prizes = rules.sections.find((x) => x.id === 'prizes').ps;
  assert.equal(prizes.length, 1);
  assert.doesNotMatch(prizes[0], /\$|USDC/);
  const set = headOf({ plan: planOfJson({ prizes: { teams: [450, 270, 180], captains: 350 } }), phase: 'live' }, say, NOW);
  assert.deepEqual(set.prize.lines, ['Teams: $450 · $270 · $180', 'Captains: $350']);
  // The rules carry the gates' own numbers, the link's, the start's, and what the builder's file reaches.
  const scoring = rules.sections.find((x) => x.id === 'scoring').ps.join(' ');
  for (const n of ['$250', '$2,000', '20×', '25%', '50%', '10%', '$10,000', '12:10 UTC']) assert.ok(scoring.includes(n), n);
  const fair = rules.sections.find((x) => x.id === 'fair').ps[0];
  assert.match(fair, /at least 20% of each one’s volume through RXN, over at least 3 fills and \$1,000 between them — are linked, and the organizer reviews each link by hand: a link alone takes nothing from anyone/);
  assert.match(fair, /leaving the team does not lift them; only a disqualification does\. If one of two found to be one person leaves the team after the start, the other still takes nothing of their own, and the two count for nothing/);
  assert.match(fair, /the first 5 links of each team, those of prize winners first/);
  assert.match(fair, /if the organizer finds the two are one person, they count for the team only, as one wallet: none of them takes a place, streak points or a share of a prize of their own; if not, each counts on its own/);
  assert.match(fair, /Until the review each counts on its own and their prizes wait/);
  assert.match(fair, /Across teams the link changes nothing by itself/);
  assert.match(fair, /A disqualified wallet takes no one else down with it/);
  // Every language says the same rule with the same numbers in it.
  for (const lang of ['es', 'fr', 'id', 'ja', 'ko', 'pt', 'ru', 'tr', 'uk', 'vi', 'zh']) {
    const messages = (await import(`../../i18n/messages/${lang}/index.ts`)).default;
    const p = rulesView(planOfJson(), { t: translator(lang, messages, 'cup', en), f: formatOf(lang) }, lang).sections.find((x) => x.id === 'fair').ps[0];
    assert.ok(p.includes('20') && p.includes('3') && /1[\s.,\u00a0\u202f]?000/.test(p) && !p.includes('{'), lang);
  }
  assert.match(rules.sections.find((x) => x.id === 'period').ps[1], /at least 3 teams that have a captain and 20 traders/);
  assert.match(rulesView(planOfJson({ prizes: { daily: [30] } }), say, 'en').sections.find((x) => x.id === 'prizes').ps[0], /Each day: \$30/);
  assert.equal(rules.sections.length, 12);
});

test("RXN's builder file of a day: the file's part with no budget left, the rules against farming once read, no file two days on", async () => {
  const A = W(0xa);
  const B = W(0xb);
  const csv = ['time,user,coin,side,px,sz,crossed,special_trade_type,tif,is_trigger,counterparty,closed_pnl,twap_id,builder_fee', `2026-12-07T01:00:00.000Z,${A},BTC,B,100,1,true,NA,Ioc,false,${B},0,NA,0.02`, `2026-12-07T01:00:00.000Z,${B},BTC,A,100,1,false,NA,Alo,false,${A},0,NA,0`].join('\n');
  const calls = [];
  const pay = async (body) => {
    calls.push(body.type);
    return body.type === 'userFillsByTime' ? [{}, {}] : [{ h: '101', l: '99', c: '100', v: '50000' }];
  };
  const joined = new Map([[A, 0], [B, 0]]);
  const got = await hyperliquidFarm(pay, async () => csv)('2026-12-07', joined, new Map([[A, 0], [B, 0]]), {}, NOW);
  assert.equal(got.day.flagsRead, true);
  assert.deepEqual(got.day.counted, { [A]: 100, [B]: 100 });
  assert.deepEqual(got.day.pairs, [[A, B, 100, 1]]);
  assert.ok(calls.includes('candleSnapshot'));
  // No budget: the file's part stands (the volume counts), the rules wait for the next turn.
  const spent = await hyperliquidFarm(async () => SPENT, async () => csv)('2026-12-07', joined, new Map([[A, 0], [B, 0]]), {}, NOW);
  assert.equal(spent.day.flagsRead, false);
  assert.deepEqual(spent.day.counted, { [A]: 100, [B]: 100 });
  // No file two days after its day: a day with nothing through RXN, nothing to flag; before then — not out yet.
  const none = await hyperliquidFarm(pay, async () => null)('2026-12-07', new Map([[A, 0]]), new Map(), {}, NOW);
  assert.equal(none.day.flagsRead, true);
  assert.deepEqual(none.day.counted, {});
  assert.equal((await hyperliquidFarm(pay, async () => null)('2026-12-13', new Map([[A, 0]]), new Map(), {}, NOW)).day, null);
});

test("the cup's cron: closed without its secret, refused with a wrong one, a run with the right one", async () => {
  const { deps, competitions, store, plan } = await world();
  const open = async () => ({ plan, competitions, store, fixtures: true, deps: () => deps });
  const get = (auth) => new Request('https://rxn.gg/api/cron/cup', { headers: auth ? { authorization: auth } : {} });
  assert.equal((await cupCronRoute(get(), { open, now: NOW }, {})).status, 503);
  assert.equal((await cupCronRoute(get('Bearer nope'), { open, now: NOW }, { CRON_SECRET: 'secret' })).status, 401);
  assert.deepEqual(await (await cupCronRoute(get('Bearer secret'), { open: async () => null, now: NOW }, { CRON_SECRET: 'secret' })).json(), { ran: false, why: 'the cup is shut here' });
  // A cup whose store did not answer is a failure, said as one — never «shut».
  const failed = await cupCronRoute(get('Bearer secret'), { open: async () => Promise.reject(new Error('upstash down')), now: NOW, log: () => {} }, { CRON_SECRET: 'secret' });
  assert.equal(failed.status, 500);
  assert.match((await failed.json()).why, /could not be read/);
  const lines = [];
  const ok = await cupCronRoute(get('Bearer secret'), { open, now: NOW, log: (l) => lines.push(l) }, { CRON_SECRET: 'secret' });
  const said = await ok.json();
  assert.equal(said.ran, true);
  assert.equal(said.wallets, 12);
  assert.equal(said.unread, 0);
  assert.equal(lines.length, 1);
  assert.equal((await (await cupCronRoute(get('Bearer secret'), { open, now: NOW + 1_000 }, { CRON_SECRET: 'secret' })).json()).why, 'another run holds the turn');
});

/* ———— the door ———— */

const post = (body) => new Request('https://rxn.gg/api/cup', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(JSON.stringify(body).length), origin: 'https://rxn.gg' }, body: JSON.stringify(body) });

test('the door: a place for anyone, a claim only for a winner of the final table, signed by the wallet, once', async () => {
  const key = generatePrivateKey();
  const winner = privateKeyToAccount(key);
  const prizes = { teams: [450] };
  const w = await world({ planOver: { prizes, final: '2026-12-31T12:00:00Z' }, pnl: { [winner.address.toLowerCase()]: 400 } });
  // The winner joins Beta before the start: Beta's five of its own count, and the winner is one of its wallets in profit.
  await w.competitions.join('beta-team', winner.address.toLowerCase(), Date.parse('2026-12-06T00:00:00Z'));
  await w.seedDays(Date.parse('2026-12-31T12:00:00Z'));
  await readAfterEnd(w);
  // Beta's pair, linked on the 10th: the final table waits for the organiser's word on it.
  await w.store.reviewLink('cup-1', linkKeyOf(W(0x200), W(0x201)), { verdict: 'apart', at: END });
  const now = Date.parse('2027-01-01T00:00:00Z');
  const final = await runCup(w.depsAt(now));
  assert.equal(final.final, true);
  const deps = w.depsAt(now);
  const open = async () => ({ plan: deps.plan, competitions: w.competitions, store: w.store, fixtures: true, deps: () => deps });
  const route = (body, at = now) => cupRoute({ open, windows: async () => null, say: (p) => p, recover: recoverSigner, checksum, now: at, onVercel: false }, post(body));
  const view = await cupView(deps);
  const holds = awardsFor(awardsOf(deps.plan, view), winner.address).micro;
  assert.ok(holds > 0);

  const place = await route({ step: 'place', address: W(0x100), locale: 'en' });
  assert.equal(place.status, 200);
  assert.equal((await place.json()).place.joined, true);
  assert.equal((await route({ kind: 'claim', step: 'prepare', address: W(0x999) })).status, 409);
  assert.equal((await route({ kind: 'claim', step: 'prepare', address: winner.address }, Date.parse('2026-12-30T00:00:00Z'))).status, 409);
  {
    const prepared = await (await route({ kind: 'claim', step: 'prepare', address: winner.address })).json();
    assert.equal(prepared.message, claimMessageOf({ cup: 'cup-1', address: checksum(winner.address), host: 'rxn.gg', nonce: prepared.nonce, issuedAt: prepared.issuedAt }));
    const signature = await winner.signMessage({ message: prepared.message });
    const sent = await route({ kind: 'claim', address: winner.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature });
    assert.equal(sent.status, 200);
    assert.equal((await w.store.claims('cup-1')).length, 1);
    // The same signed words again: taken once.
    assert.equal((await route({ kind: 'claim', address: winner.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature })).status, 400);
  }
  assert.equal((await cupRoute({ open: async () => null, windows: async () => null, say: (p) => p, recover: recoverSigner, checksum, now, onVercel: false }, post({ step: 'place', address: W(1) }))).status, 404);
  const status = await cupStatus({ open, now: Date.parse('2026-12-02T00:00:00Z') });
  assert.deepEqual(await status.json(), { on: true, live: true, href: '/cup', end: Date.parse('2026-12-28T00:00:00Z') });
  // While the teams gather, two weeks before the first day: the button stands, so people find the cup to join.
  assert.equal((await (await cupStatus({ open, now: Date.parse('2026-11-23T09:00:00Z') })).json()).live, true);
});

test('a cup held at its first day shows no button in the bar and no card on the Rewards page, until its days are moved', async () => {
  const store = memoryCupStore(() => NOW);
  const plan = planOfJson();
  const open = async () => ({ plan, store, competitions: memoryCompetitionStore(() => NOW), fixtures: false, deps: () => ({}) });
  assert.equal(await cupHeld({ plan, store }), false);
  assert.equal((await (await cupStatus({ open, now: NOW })).json()).live, true);
  await store.putStarted('cup-1', plan.from, { ok: false, captains: 1, wallets: 4, at: START });
  assert.equal(await cupHeld({ plan, store }), true);
  const held = await (await cupStatus({ open, now: NOW })).json();
  assert.deepEqual([held.on, held.live], [true, false]);
  // Moved to new days: the button is back for the gathering.
  const moved = withDates(plan, { from: '2027-01-04', to: '2027-01-24', at: NOW });
  assert.equal((await (await cupStatus({ open: async () => ({ ...(await open()), plan: moved }), now: NOW })).json()).live, true);
  // The Rewards page: a cup on, held at its first day — no card; a store that does not answer says nothing either way.
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const now = Date.now();
  // Teams of its own: the made-up competitions are one store for the whole process, and other tests read the fixtures' teams.
  const gather = { id: 'cup-shown', from: day(now - 2 * DAY), to: day(now + 18 * DAY), teams: ['shown-alpha', 'shown-beta'] };
  const env = { RXN_CUP: 'fixtures', RXN_COMPETITIONS: 'fixtures', RXN_CUP_PLAN: JSON.stringify(gather) };
  assert.equal(await cupShown(env, now), true);
  const cup = await openCup(env, now);
  await cup.store.putStarted('cup-shown', gather.from, { ok: false, captains: 1, wallets: 4, at: now });
  assert.equal(await cupShown(env, now), false);
  assert.equal(await cupShown({ RXN_CUP: 'off' }, now), false);
  assert.equal(await cupHeld({ plan, store: { started: async () => Promise.reject(new Error('down')) } }), false);
});

test('at zero before the start the clock says the cup is starting, and the page draws itself again', () => {
  const words = countdownWords(say.t);
  assert.equal(words.starting, 'Starting — this page updates by itself');
  // Past the first day with the start not decided yet: the cup waits at its start, and its clock stands at zero.
  const head = headOf({ plan: planOfJson(), phase: 'soon', start: null }, say, NOW);
  assert.deepEqual(head.countdown, { to: START, mode: 'start' });
  assert.ok(head.countdown.to <= NOW);
});

test('gathering the teams: from a first day ahead, the cup takes joins and counts down, with no table and no prize', async () => {
  const now = Date.now();
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const from = day(now + 14 * DAY);
  const plan = { id: 'cup-gather', from, to: day(now + 34 * DAY), teams: FIXTURE_TEAMS.map((t) => t.code) };
  const env = { RXN_CUP: 'fixtures', RXN_COMPETITIONS: 'fixtures', RXN_CUP_PLAN: JSON.stringify(plan) };
  const view = await cupPage('en', (w) => w, env, now);
  assert.ok(view.gather, 'the teams to choose');
  assert.equal(view.head.phase, 'soon');
  assert.equal(view.head.prize, null, 'no word of a prize');
  assert.deepEqual(view.head.countdown, { to: Date.parse(`${from}T00:00:00Z`), mode: 'start' });
  assert.equal(view.gather.title, 'Choose your team');
  assert.match(view.gather.line, /the cup starts on/);
  assert.deepEqual(view.gather.teams.map((t) => t.code), plan.teams);
  const first = view.gather.teams[0];
  assert.equal(first.block, null, 'joins are open');
  assert.equal(first.join.title, `Join ${FIXTURE_TEAMS[0].name}`);
  // The join card says the choice is final from the start, and that before it the organizer can undo a join made by mistake.
  assert.equal(first.join.final, 'Choose your team with care: one wallet, one team. Before the start the organizer can undo a join made by mistake, on request; from the start your choice is final.');
  assert.match(first.join.errors.team, /Before the start, the organizer can free a wallet joined by mistake/);
  assert.equal(first.members.length, FIXTURE_TEAMS[0].size);
  assert.ok(first.facts.includes(`${FIXTURE_TEAMS[0].size} traders in the team`));
  assert.ok(view.notes.includes('The table fills once the cup starts.'));
  // A team's page while gathering: the join, who joined — no table of results, no prize.
  const landing = await cupLanding(FIXTURE_TEAMS[1].code, 'en', (w) => w, env, now);
  assert.equal(landing.block, null);
  assert.equal(landing.head.prize, null);
  assert.equal(landing.roster.length, FIXTURE_TEAMS[1].size);
  assert.ok(landing.roster.every((a) => /^0x[0-9a-f]{4}…[0-9a-f]{4}$/.test(a)));
  // The door lets a new wallet in, and the rules page still says plainly that no prize is set.
  const cup = await openCup(env, now);
  const c = await cup.competitions.get(FIXTURE_TEAMS[1].code);
  assert.equal(await cupGate(async () => cup, () => now)(c, W(0xfeed), new Request('https://rxn.gg/api/competitions')), null);
  assert.equal(cupOnNow(env, now), true);
  // Once the cup runs, the table is back and the gathering is gone.
  const live = await cupPage('en', (w) => w, { ...env, RXN_CUP_PLAN: JSON.stringify({ ...plan, id: 'cup-gather-live', from: day(now - 2 * DAY), to: day(now + 18 * DAY) }) }, now);
  assert.equal(live.gather, null);
  assert.notEqual(live.head.prize, null);
});
