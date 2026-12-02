/**
 * The Community Cup as read: its teams — the communities' competitions the plan names (`plan.ts`) — their people
 * and readings from the competitions' store, each reading folding the cup's own figures as it goes
 * (`lib/competitions/read.ts`, `cup`), RXN's builder file of each day read by the cup itself (each entrant's volume from
 * the very moment it joined, and the rules against farming on it), and the organiser's disqualifications. Every figure is
 * the engine's (`engine/cup.ts`); this module reads, pays and keeps.
 *
 * - **A team** is a competition that runs exactly the cup's days; one that does not exist or runs other days is left out,
 *   and the desk says why. A wallet is in one team only (the join holds it, `gate.ts`).
 * - **Whether it starts** is decided once, at the first day (`startOf`): with fewer teams that have a captain or fewer
 *   wallets joined before it than the rules ask (`CUP.start`), the cup is `held` — nothing is read, and every page says
 *   why. Before the first day the pages show how far it stands. The decision is written only from a whole read: when any
 *   team's competition or captain did not answer, nothing is decided and the next run tries again — the cup waits at its
 *   start meanwhile, never held for good on a failed read.
 * - **The reading runs on its own** (`runCup`), every minute from the cup's cron (`/api/cron/cup`, `cron.ts`), one run
 *   at a time: it reads the days of the builder's file not read whole yet, then the wallets most due — the never-read and
 *   the unfinished first, then the ones whose turn came: a wallet that traded in the last day or holds a position every
 *   `CADENCE.activeMs`, a quiet one every `CADENCE.quietMs` — at most `RUN_WALLETS` a run, on the competitions' shared
 *   budget of Hyperliquid's weight (600 a minute: about ten wallets — less in a minute the site's other pools are busy:
 *   the reading yields to them, so the address stays inside its 1,200, `lib/competitions/address.ts`). Three hundred wallets, a third of them trading, are
 *   read in the cadence; more than the budget holds and the cadence stretches — the pages say how old the oldest reading
 *   is, never only the newest.
 * - **The pages draw the cup as last read whole** (`cupView`, kept in the cup's store): no page reads every team. A page
 *   that finds it older than `STALE_MS` (no cron came) takes the run's turn itself, as far as its wait allows.
 * - **A day's standing is kept once** (`DayKept`) — once the day is read whole: its file read with the rules against
 *   farming (and every day's before it), and every wallet that counted that day read whole again at least
 *   `DAY_READ_AFTER_MS` after the day's end — or, `DAY_GIVE_UP_MS` after it, without the ones tried since and still not
 *   read (how many is kept with it); a wallet no reading reached since the end always keeps the day waiting. From then on
 *   that day's standing and its prize never move: the first kept stands, with the day's prizes as the plan named them at
 *   that moment (a later change of the plan reaches only the days kept after it), and each prize is written down once
 *   (`store.ts` `pay`). Kept with it: whom each of its winners was linked with at that moment (`links`) — a link that
 *   comes later never reaches a day already kept; only the organiser's word on a link that was there then does
 *   (`awards.ts` `dayPrizeState`).
 * - **Links between entrants** (`engine/cup.ts` `linkSightsOf`, `countAsOne`) — from the days of the file: a pair is
 *   linked at the end of the first day whose days so far pass the thresholds, and stays linked for the whole cup —
 *   written down once in the cup's store as first seen (`store.ts` `seeLinks`), so a share that falls later, or a day
 *   read again, never undoes it. Never with a disqualified wallet (it drags no one down with it), and as the organiser's
 *   word on each left them (`store.ts` `linkReviews`): only a pair of one team found «one person» counts its two as one —
 *   on the word alone, whatever the numbers say after it. Each link carries what the two traded against each other then
 *   and now, for the desk. A run whose disqualifications, words on links, links seen or wallets that left did not answer
 *   keeps no day, no final table and no view for the pages: it never keeps one on a half-read cup.
 * - **A wallet that left its team after the start** (`store.ts` `left`, written before the leave went through) stays an
 *   entrant for the links (`gone`, the desk's only — no page shows it): the builder's days are read with it from the moment
 *   it joined, its links stay seen and the organiser's word on them stands (`engine/cup.ts` `countAsOne`, `left`) — a link
 *   of it with no word holds its partner's prizes and a place in the team's ceiling, «one person» keeps the partner
 *   team-only and the group counts for nothing. It counts for nothing itself, has no reading and keeps no day or final
 *   table waiting. A record of a leave before the cup's first day (days moved after it) is no leave of this cup.
 * - **A day whose file never came out** (`FILE_GIVE_UP_MS`) is not read — never a day of nothing traded: no hour of it
 *   covered, no volume, not scored, no standing; it is looked for again on each turn of the file.
 * - **The final table** is kept once the organizer confirmed it (`plan.final`) **and** it is complete — every wallet read
 *   whole after the end (or given up on, `GIVE_UP_MS`), every day of the file read with its rules against farming, and
 *   the first links of each team reviewed by the organiser (`engine/cup.ts` `finalReviews`, at most
 *   `CUP.link.reviewsPerTeam` a team, those of a wallet that holds a prize as the table stands first) — never on a first
 *   look: from then on every page, prize and claim reads that one, with the captains it names. A team's other links left without a word wait for it at their payout: the word may still
 *   be said on them after the final table — it moves no table, only whether the two's prizes are paid.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { parseFarmCsv, type FarmCandle } from '../../engine/arena-farm.ts';
import { countsFrom, dayOfMs } from '../../engine/competition.ts';
import {
  countAsOne,
  coveredPerpUsd,
  finalAwards,
  cupFarmDay,
  cupFileDay,
  dayTable,
  fileRead,
  finalReviews,
  linkKeyOf,
  flaggedOf,
  linkSightsOf,
  pairFiguresOf,
  passes,
  personal,
  returnBpsOf,
  rxnOf,
  scores,
  startCheck,
  streakTable,
  teamTable,
  type CupFarmDay,
  type CupLink,
  type CupWallet,
  type DayRow,
  type LinkSight,
  type LinkVerdict,
  type PairFigures,
  type StartCheck,
  type StreakRow,
  type StreakWallet,
  type TeamRow,
} from '../../engine/cup.ts';
import { farmCandidates } from '../agents/arena-read.ts';
import { FAIL_WAIT_MS, FINAL_AFTER_MS, GIVE_UP_MS, refresh, RESERVE, SPENT, type Paid, type ReadAccount } from '../competitions/read.ts';
import { daysOf as competitionDays, periodOf, type Competition } from '../competitions/model.ts';
import type { CompetitionStore, Member, Reading } from '../competitions/store.ts';
import { cupPhaseOf, spanOf, type CupPhase, type CupPlan } from './plan.ts';
import type { CupLeft, CupStore, Disqualification, LinkReview, SeenLink } from './store.ts';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** The rules against farming: one turn every few minutes for the whole cup, and how many days it may finish in one. */
export const FARM_TURN_MS = 5 * 60_000;
export const FARM_DAYS_PER_TURN = 2;
/** A day's file is looked for once its day is this far behind (it comes out the night after). */
export const FILE_AFTER_MS = 2 * HOUR_MS;
/** No file this long after its day: the day is not read (`file: false`), and looked for again on the next turns. */
export const FILE_GIVE_UP_MS = 48 * HOUR_MS;
/** How often a wallet is read: one that traded within `activeWithinMs` or holds a position, and a quiet one. */
export const CADENCE = { activeMs: 20 * 60_000, quietMs: 2 * HOUR_MS, activeWithinMs: 24 * HOUR_MS } as const;
/** The wallets one run reads at most: about a minute of the shared budget. */
export const RUN_WALLETS = 12;
/** One run at a time, a little under the cron's minute. */
export const RUN_TURN_MS = 50_000;
/** The cup as last read whole is drawn as it is while younger than this; older — a page takes the run's turn. */
export const STALE_MS = 3 * 60_000;
/** Of each day read whole, its standing's top places are kept: a day's prize names at most ten. */
export const DAY_PLACES = 10;
/** A day is read whole once every wallet that counted that day was read whole again this long after its end. */
export const DAY_READ_AFTER_MS = 2 * HOUR_MS;
/** This long after a day's end its standing is kept without the wallets still not read (how many is kept with it). */
export const DAY_GIVE_UP_MS = 48 * HOUR_MS;

/* ———— the builder's file of a day, and the rules against farming on it ———— */

/** The builder's file of a day as text; null while it is not out. A failed read throws. */
export type FileOf = (day: string) => Promise<string | null>;

/**
 * Reads one day of RXN's builder file for the cup's entrants (`joined`: entrant → the moment it counts from): the day
 * with the rules against farming read whole, the file's part only when the budget ran out first (`flagsRead` false — it
 * goes on from `counts` at the next turn), or null while the file is not out.
 */
export type ReadFarm = (day: string, joined: ReadonlyMap<string, number>, firstSeen: ReadonlyMap<string, number>, counts: Readonly<Record<string, number>>, now: number) => Promise<Readonly<{ day: CupFarmDay | null; counts: Readonly<Record<string, number>> }>>;

/** The first candle of an answer, as the thin rule reads it; null — none. */
function candleOf(answer: unknown): FarmCandle | null {
  const c = Array.isArray(answer) ? (answer[0] as Record<string, unknown> | undefined) : undefined;
  return c && typeof c.h === 'string' && typeof c.l === 'string' && typeof c.c === 'string' && typeof c.v === 'string' ? { h: c.h, l: c.l, c: c.c, v: c.v } : null;
}

/**
 * RXN's builder file and the rules against farming on Hyperliquid's data: the day's file (no weight), the fill count of
 * each candidate counterparty (`farmCandidates`: one RXN had seen trade, or one traded back and forth with — a market maker
 * met once decides nothing), and the day's candle of each market the entrants traded through RXN, every call paid from the
 * competitions' budget. No file `FILE_GIVE_UP_MS` after the day — the day is not read (`file: false`), never read as a day
 * of nothing traded.
 */
export function hyperliquidFarm(pay: Paid, fileOf: FileOf): ReadFarm {
  return async (day, joined, firstSeen, kept, now) => {
    const from = Date.parse(`${day}T00:00:00Z`);
    const text = await fileOf(day);
    if (text === null) {
      if (now < from + DAY_MS + FILE_GIVE_UP_MS) return { day: null, counts: kept };
      return { day: cupFileDay(day, null, joined), counts: {} };
    }
    const fills = parseFarmCsv(text);
    const file = cupFileDay(day, fills, joined);
    const known = new Map(firstSeen);
    for (const f of fills) known.set(f.user, Math.min(known.get(f.user) ?? Infinity, f.at));
    const ours = fills.filter((f) => joined.has(f.user) || joined.has(f.counterparty));
    const counts: Record<string, number> = { ...kept };
    for (const cp of farmCandidates(ours, known)) {
      if (cp in counts) continue;
      const answer = await pay({ type: 'userFillsByTime', user: cp, startTime: from, endTime: from + DAY_MS - 1, aggregateByTime: false }, RESERVE.fills, true);
      if (answer === SPENT || !Array.isArray(answer)) return { day: file, counts };
      counts[cp] = answer.length;
    }
    const markets: Record<string, FarmCandle | null> = {};
    for (const coin of [...new Set(ours.filter((f) => joined.has(f.user)).map((f) => f.coin))].sort()) {
      const answer = await pay({ type: 'candleSnapshot', req: { coin, interval: '1d', startTime: from, endTime: from + DAY_MS - 1 } }, 20, false);
      if (answer === SPENT) return { day: file, counts };
      markets[coin] = candleOf(answer);
    }
    return { day: cupFarmDay(day, fills, joined, firstSeen, counts, markets), counts };
  };
}

/* ———— the cup ———— */

export type CupTeam = Readonly<{
  code: string;
  name: string;
  /** The partner's code the team's join carries — its captain — and the captain's wallet; null — none. */
  captain: string | null;
  captainAddress: string | null;
  competition: Competition;
  members: readonly Member[];
}>;

/** A team as the pages draw it: everything but its people, and how many they are. */
export type CupTeamView = Omit<CupTeam, 'members'> & Readonly<{ size: number }>;

/**
 * A team the plan names that is not one: no such competition, it runs other days than the cup, or its competition did not
 * answer (`unread` — a failed read, tried again on the next look).
 */
export type LeftOut = Readonly<{ code: string; why: 'missing' | 'dates' | 'unread' }>;

export type CupDeps = Readonly<{
  plan: CupPlan;
  competitions: CompetitionStore;
  store: CupStore;
  account: ReadAccount;
  /** RXN's builder file and the rules against farming; null — the days kept only (the fixtures). */
  farm: ReadFarm | null;
  /** A captain's wallet by the partner's code; null — none. */
  captainOf: (code: string) => Promise<string | null>;
  now: number;
}>;

/**
 * A link between two entrants as the desk shows it: the day it was first seen and what the two had traded against each
 * other by then (`seen`; none — known only by the organiser's word on it), what they traded against each other over every
 * day read (`now`; none — nothing between them in the days read), and whether the final table waits for the organiser's
 * word on it (`final`: `open` — a link of one team within the ceiling, no word yet; `queued` — beyond it, no word: its
 * wallets' prizes wait for the word at their payout; null — said, across teams, or with a disqualified wallet).
 */
export type CupLinkInfo = Readonly<{ seen: SeenLink | null; now: PairFigures | null; final: 'open' | 'queued' | null }>;

/**
 * One wallet of the cup as the pages read it: the engine's wallet, when it joined, when it was read. `alone` — it passes
 * every gate on its own figures, as if in no group (a day kept before a group was found pays on these).
 */
export type CupEntrant = CupWallet & Readonly<{ joinedAt: number; returnBps: number | null; passes: boolean; alone: boolean; streak: number; read: boolean; readAt: number | null }>;

/**
 * A wallet that left its team after the start, as the desk reads it: the engine's wallet (`left`, no figures — its links,
 * its group and the word on them as they stand), when it joined and when it left.
 */
export type CupGone = CupWallet & Readonly<{ joinedAt: number; leftAt: number }>;

export type CupWorld = Readonly<{
  plan: CupPlan;
  phase: CupPhase;
  /** Whether the cup started, as decided at its first day; before it — where it stands now; null — not decided yet. */
  start: StartCheck | null;
  teams: readonly CupTeamView[];
  left: readonly LeftOut[];
  entrants: readonly CupEntrant[];
  /** The wallets that left their team after the start: still entrants for the links, counted nowhere, shown by no page. */
  gone: readonly CupGone[];
  table: readonly TeamRow[];
  streak: readonly StreakRow[];
  /** The days scored so far (their builder's file is read), and the last of them. */
  scored: readonly string[];
  through: string | null;
  /** The newest and the oldest reading of a wallet read, and how many wallets were never read whole yet. */
  readAt: number | null;
  oldestAt: number | null;
  unread: number;
  /** When the cup was read whole. */
  at: number;
  disqualified: Readonly<Record<string, Disqualification>>;
  /** The organiser's word on each link reviewed, by the link's key (`engine/cup.ts` `linkKeyOf`). */
  verdicts: Readonly<Record<string, LinkReview>>;
  /** Every link seen between entrants, by its key — a disqualified wallet's too (it holds nothing) — for the desk. */
  links: Readonly<Record<string, CupLinkInfo>>;
  /** Each team's captain's wallet, as read — or as the final table names them. */
  captains: Readonly<Record<string, string | null>>;
  /** Each day's standing as kept once the day was read whole (`DayKept`): its top places, for a day's prize. */
  days: Readonly<Record<string, DayKept>>;
  /** The days whose file never came out: not read, not scored. */
  noFile: readonly string[];
  /**
   * What the final table still waits for after the end: wallets not read whole, days not read whole, links of one team not
   * reviewed by the organiser within each team's ceiling (`links`), and a team's other links with no word (`queued`: the
   * final table does not wait for them); null — not ended.
   */
  waiting: Readonly<{ wallets: number; days: number; links: number; queued?: number }> | null;
  /** The table is the one kept when the organizer confirmed it, complete. */
  final: boolean;
  /**
   * A run's world whose disqualifications, words on links, links seen or wallets that left did not answer: drawn by no page,
   * kept nowhere (the pages draw the cup as last read whole); none — read whole.
   */
  partial?: true;
}>;

/**
 * A day's standing, kept once when the day is read whole: its top places, each one's team then, how many it ranked, how
 * many wallets that counted that day were still not read when it was kept (`DAY_GIVE_UP_MS`), the day's prizes by place
 * as the plan named them at that moment (`daily`, USDC; none — no prize that day): the day is paid from these, so a later
 * change of the plan's `daily` reaches only the days kept after it — and whom each of its places was linked with at that
 * moment (`links`, by address; none — no one): a link found later never reaches the day. Never computed again.
 */
export type DayKept = Readonly<{ v: 1; day: string; rows: readonly DayRow[]; teams: Readonly<Record<string, string>>; ranked: number; missing: number; daily: readonly number[]; links?: Readonly<Record<string, readonly string[]>>; at: number }>;

/** What the pages keep and draw: the cup as last read whole, without its plan and phase (they are the plan's). */
type Kept = Omit<CupWorld, 'plan' | 'phase' | 'final'> & Readonly<{ held: boolean }>;
export type CupSnapshot = Readonly<{ v: 1; key: string; world: Kept }>;
/** The final table: the cup at the moment it was confirmed complete — every prize and claim is checked against it. */
export type FinalTable = Readonly<{ v: 2; id: string; key: string; world: Kept }>;

/** What a kept cup must be the cup of: its days and its teams. */
const keyOf = (plan: CupPlan): string => `${plan.from}|${plan.to}|${plan.teams.join(',')}`;

/** An entrant as the pages need it: its figures without the days and steps the reading keeps. */
const slim = (e: CupEntrant): CupEntrant => ({ ...e, figures: e.figures ? { closes: e.figures.closes, closeDays: e.figures.closeDays, leverage: e.figures.leverage, days: {} } : null });

const keptOf = (world: CupWorld): Kept => {
  const { plan: _plan, phase, final: _final, ...rest } = world;
  return { ...rest, entrants: world.entrants.map(slim), held: phase === 'held' };
};

const worldFrom = (plan: CupPlan, kept: Kept, now: number, final: boolean): CupWorld => {
  const { held, ...rest } = kept;
  const base = cupPhaseOf(plan, now);
  // Kept while the start was not decided yet (no `start` past the first day): it waits at its start as it did then.
  const waiting = rest.start === null && base !== 'soon';
  return { ...rest, gone: rest.gone ?? [], verdicts: rest.verdicts ?? {}, links: rest.links ?? {}, plan, phase: final ? 'final' : held ? 'held' : waiting ? 'soon' : base, final };
};

/**
 * The teams the plan names, read: those that are teams, and the rest with why. `failed` — a team's competition or its
 * captain did not answer: the read is not whole, and nothing may be decided on it (`startOf`).
 */
export async function teamsOf(deps: Pick<CupDeps, 'plan' | 'competitions' | 'captainOf'>): Promise<Readonly<{ teams: CupTeam[]; left: LeftOut[]; failed: boolean }>> {
  const teams: CupTeam[] = [];
  const left: LeftOut[] = [];
  let failed = false;
  for (const code of deps.plan.teams) {
    let unread = false;
    const c = await deps.competitions.get(code).catch(() => ((unread = true), null));
    if (!c) {
      failed ||= unread;
      left.push({ code, why: unread ? 'unread' : 'missing' });
      continue;
    }
    if (c.from !== deps.plan.from || c.to !== deps.plan.to) {
      left.push({ code, why: 'dates' });
      continue;
    }
    const [members, captainAddress] = await Promise.all([deps.competitions.members(code), c.partner ? deps.captainOf(c.partner).catch(() => ((failed = true), null)) : Promise.resolve(null)]);
    teams.push({ code, name: c.name, captain: c.partner, captainAddress: captainAddress?.toLowerCase() ?? null, competition: c, members });
  }
  return { teams, left, failed };
}

/** One team a wallet: the first it joined holds it (the join's hold says the same; this keeps an older join honest). */
function placedOf(teams: readonly CupTeam[]): { team: CupTeam; m: Member }[] {
  const seen = new Set<string>();
  const all: { team: CupTeam; m: Member }[] = [];
  for (const t of teams) for (const m of t.members) all.push({ team: t, m });
  all.sort((a, b) => a.m.at - b.m.at || (a.m.address < b.m.address ? -1 : 1));
  return all.filter(({ m }) => (seen.has(m.address) ? false : (seen.add(m.address), true)));
}

/**
 * Whether the cup started: decided once, at the first look on or after its first day, from the teams with a captain and
 * the wallets that joined before that day — and kept, so it never flips. Before the first day: where it stands now.
 * Null — the first day came, and the teams were not read whole (`failed`: a competition or a captain did not answer):
 * nothing is decided or kept, and the next look tries again.
 */
export async function startOf(deps: Pick<CupDeps, 'plan' | 'store' | 'now'>, teams: readonly CupTeam[], failed = false): Promise<StartCheck | null> {
  const { start } = spanOf(deps.plan);
  const captains = teams.filter((t) => t.captainAddress !== null).length;
  const wallets = placedOf(teams).filter(({ m }) => m.at < start).length;
  if (deps.now < start) return startCheck(captains, placedOf(teams).length);
  const kept = await deps.store.started(deps.plan.id, deps.plan.from);
  if (kept) return startCheck(kept.captains, kept.wallets);
  if (failed) return null;
  const decided = startCheck(captains, wallets);
  await deps.store.putStarted(deps.plan.id, deps.plan.from, { ok: decided.ok, captains, wallets, at: deps.now });
  const again = await deps.store.started(deps.plan.id, deps.plan.from);
  return again ? startCheck(again.captains, again.wallets) : decided;
}

/** The cup's days so far: from the first to yesterday's (today's file is not out), or every day once it ended. */
const daysSoFar = (plan: CupPlan, now: number): string[] => {
  const { end } = spanOf(plan);
  return competitionDays({ from: plan.from, to: plan.to }).filter((d) => Date.parse(`${d}T00:00:00Z`) < Math.min(end, now));
};

/**
 * The wallets that left a team after the start (`leavers`), by when they joined: each with its team as a member then. Only a
 * team of this cup, only a leave on or after its first day (a record kept from days moved since is no leave of this cup),
 * and never a wallet in a team now (the leave's record is written a moment before the leave itself).
 */
function goneOf(plan: CupPlan, teams: readonly CupTeam[], leavers: Readonly<Record<string, CupLeft>>): { team: CupTeam; m: Member; leftAt: number }[] {
  const { start } = spanOf(plan);
  const inNow = new Set(teams.flatMap((t) => t.members.map((m) => m.address)));
  const byCode = new Map(teams.map((t) => [t.code, t]));
  return Object.entries(leavers)
    .filter(([a, l]) => !inNow.has(a) && byCode.has(l.team) && l.leftAt >= start)
    .map(([address, l]) => ({ team: byCode.get(l.team)!, m: { address, at: l.joinedAt }, leftAt: l.leftAt }))
    .sort((a, b) => a.m.at - b.m.at || (a.m.address < b.m.address ? -1 : 1));
}

/**
 * The moment each entrant counts from: the later of the first day and the moment it joined — a wallet that left after the
 * start too, so what it traded against the others is still read.
 */
const joinedOf = (plan: CupPlan, teams: readonly CupTeam[], leavers: Readonly<Record<string, CupLeft>> = {}): Map<string, number> =>
  new Map([...placedOf(teams), ...goneOf(plan, teams, leavers)].map(({ m }) => [m.address, countsFrom(spanOf(plan).start, m.at)]));

const behind = (r: Reading | undefined) => Boolean(r?.progress && ((!r.progress.fills.caughtUp && !r.progress.fills.cut) || (!r.progress.funding.caughtUp && !r.progress.funding.cut)));

/**
 * The wallets a run reads now, most due first, at most `RUN_WALLETS`: none before the first day or once given up after the
 * end, never a final reading, one that did not answer only after `FAIL_WAIT_MS`. The never-read and the unfinished first;
 * an hour after the end, every reading made before then for its final one; then each whose turn came — `CADENCE.activeMs`
 * for a wallet that traded in the last day or holds a position, `CADENCE.quietMs` for the rest — the longest-waiting first.
 */
export function cupDue(teams: readonly CupTeam[], readings: ReadonlyMap<string, Readonly<Record<string, Reading>>>, now: number, most = RUN_WALLETS): Readonly<{ code: string; address: string }>[] {
  const out: { code: string; address: string; rank: number; last: number }[] = [];
  const placed = new Set(placedOf(teams).map(({ team, m }) => `${team.code}|${m.address}`));
  for (const t of teams) {
    const { start, end } = periodOf(t.competition);
    if (now < start || now >= end + GIVE_UP_MS) continue;
    const settle = end + FINAL_AFTER_MS;
    for (const m of t.members) {
      if (!placed.has(`${t.code}|${m.address}`)) continue;
      const r = readings.get(t.code)?.[m.address];
      if (r?.final) continue;
      if (r?.failedAt && now - r.failedAt < FAIL_WAIT_MS) continue;
      const last = Math.max(r?.readAt ?? 0, r?.failedAt ?? 0);
      let rank = 2;
      if (!r?.account || behind(r)) rank = 0;
      else if (now >= settle && r.readAt < settle) rank = 1;
      else {
        const active = (r.progress?.fills.cursor ?? 0) >= now - CADENCE.activeWithinMs || Object.keys(r.progress?.cup?.pos ?? {}).length > 0;
        if (now - last < (active ? CADENCE.activeMs : CADENCE.quietMs)) continue;
      }
      out.push({ code: t.code, address: m.address, rank, last });
    }
  }
  return out
    .sort((a, b) => a.rank - b.rank || a.last - b.last || (a.address < b.address ? -1 : 1))
    .slice(0, most)
    .map(({ code, address }) => ({ code, address }));
}

/**
 * Reads the days of the builder's file not read whole yet, in order (each day's ring rule needs the days before it), on
 * the cup's own turn: a day whose file part is kept goes on with its rules against farming where the budget stopped.
 */
async function readFarm(deps: CupDeps, days: readonly string[], kept: (CupFarmDay | null)[], joined: ReadonlyMap<string, number>): Promise<void> {
  const read = deps.farm;
  if (!read || !joined.size) return;
  // A day not read whole yet, and a day whose file never came out — looked for again.
  const missing = days.filter((d, i) => (!kept[i]?.flagsRead || kept[i]?.file === false) && deps.now >= Date.parse(`${d}T00:00:00Z`) + DAY_MS + FILE_AFTER_MS);
  if (!missing.length || !(await deps.store.turn(`farm:${deps.plan.id}`, FARM_TURN_MS))) return;
  let done = 0;
  for (const day of missing) {
    const i = days.indexOf(day);
    if (kept.slice(0, i).some((d) => d === null)) return;
    const firstSeen = new Map<string, number>();
    for (const d of kept.slice(0, i)) for (const [w, at] of Object.entries(d!.seen)) firstSeen.set(w, Math.min(firstSeen.get(w) ?? Infinity, at));
    const counts = await deps.store.farmCounts(deps.plan.id, day);
    const got = await read(day, joined, firstSeen, counts, deps.now).catch(() => null);
    if (!got) return;
    // Still no file: nothing new, and no turn spent on it.
    if (got.day?.file === false && kept[i]?.file === false) continue;
    if (got.day) {
      await deps.store.putFarmDay(deps.plan.id, got.day);
      kept[i] = got.day;
    }
    if (!got.day?.flagsRead) {
      // The budget ran out (or the file is not out): the counterparties read so far wait for the next turn.
      await deps.store.putFarmCounts(deps.plan.id, day, got.counts);
      return;
    }
    if (++done >= FARM_DAYS_PER_TURN) return;
  }
}

/** Everything a world is computed from. */
type Input = Readonly<{
  teams: readonly CupTeam[];
  left: readonly LeftOut[];
  readings: ReadonlyMap<string, Readonly<Record<string, Reading>>>;
  farm: readonly (CupFarmDay | null)[];
  days: readonly string[];
  disqualified: Readonly<Record<string, Disqualification>>;
  /** The organiser's word on each link reviewed. */
  verdicts: Readonly<Record<string, LinkReview>>;
  /** Every link written down as first seen. */
  seen: Readonly<Record<string, SeenLink>>;
  /** Every wallet that left its team after the start. */
  leavers: Readonly<Record<string, CupLeft>>;
  /**
   * The disqualifications, the words on links, the links seen and the wallets that left were read: false — one did not
   * answer, and no day, final table or view for the pages is kept on it.
   */
  whole: boolean;
  /** Null — the first day came and the start is not decided yet (a read failed): the cup waits at its start. */
  start: StartCheck | null;
  phase: CupPhase;
  /** Each day's standing as kept (`DayKept`), by day; a day not kept yet — none. */
  kept: Readonly<Record<string, DayKept>>;
}>;

/**
 * Whether a day is read whole now, and who of it: every wallet that counted that day (it counted from before the day's
 * end) read whole with the cup's figures at least `DAY_READ_AFTER_MS` after the end — the day's last samples are out. A
 * wallet not read whole yet keeps the day waiting; only one that was tried after the end and still is not — it did not
 * answer, or its reading is not finished — is left out, and only `DAY_GIVE_UP_MS` after the end. A wallet no reading has
 * reached since the end (the reading started late, or stood still) always keeps the day waiting: a day is never kept
 * before its wallets were tried. A wallet disqualified, or one whose fills can never be read whole, takes no place and
 * keeps no day waiting. Null — not yet.
 */
function dayReadOf(day: string, rows: readonly Readonly<{ address: string; from: number; reading: Reading | undefined; out: boolean }>[], now: number): Readonly<{ read: ReadonlySet<string>; missing: number }> | null {
  const end = Date.parse(`${day}T00:00:00Z`) + DAY_MS;
  if (now < end + DAY_READ_AFTER_MS) return null;
  const read = new Set<string>();
  let missing = 0;
  for (const { address, from, reading: r, out } of rows) {
    if (from >= end || out || r?.progress?.fills.cut) continue;
    const whole = !!r?.progress && r.progress.fills.caughtUp && !r.progress.fills.cut;
    if (whole && r?.account && r.cup && r.readAt >= end + DAY_READ_AFTER_MS) {
      read.add(address);
      continue;
    }
    // Tried since the end and still not read whole: it did not answer, or its reading is still going.
    const tried = (r?.failedAt ?? 0) >= end + DAY_READ_AFTER_MS || behind(r);
    if (!tried) return null;
    missing += 1;
  }
  if (missing && now < end + DAY_GIVE_UP_MS) return null;
  return { read, missing };
}

/**
 * The cup from what is read: every wallet with its figures and gates, linked ones as the organiser's review left them,
 * the teams' table, the streak — and `ready`: each day read whole now whose standing is not kept yet, to be kept once
 * (`runCup`).
 */
function worldOf(deps: CupDeps, x: Input): Readonly<{ world: CupWorld; ready: readonly DayKept[] }> {
  const { plan } = deps;
  const { start, end } = spanOf(plan);
  const counting = x.phase !== 'soon' && x.phase !== 'held';
  const placed = placedOf(x.teams);
  // The wallets that left their team after the start: entrants for the links, counted nowhere (none before it counts).
  const gone = counting ? goneOf(plan, x.teams, x.leavers) : [];
  const leftAt = new Map(gone.map((g) => [g.m.address, g.leftAt]));
  // Every entrant by when it joined — the first of a group to join carries it — the ones that left among them.
  const all = [...placed, ...gone].sort((a, b) => a.m.at - b.m.at || (a.m.address < b.m.address ? -1 : 1));
  // The days that count are read in order: one not read yet stops the run, so the table never skips a day.
  const fileDays: CupFarmDay[] = [];
  for (const d of x.farm) {
    if (!d || !counting) break;
    fileDays.push(d);
  }
  const flagDays = fileDays.filter((d) => d.flagsRead);
  // A day whose file never came out is not read: no hour of it covered, not scored.
  const readDays = fileDays.filter(fileRead);
  const until = Object.fromEntries(fileDays.map((d) => [d.day, d.lastAt]));
  // Every link seen over the days read, and every one written down before: once seen, linked for the whole cup. Seen among
  // every entrant — the ones that left too: leaving lifts no link; a disqualified wallet's links are lifted where they are
  // applied (`countAsOne`), never from the record.
  const everyone = all.map(({ m }) => m.address);
  const sights = counting ? linkSightsOf(fileDays, everyone) : new Map<string, LinkSight>();
  const inCup = new Set(everyone);
  const seenKeys = counting ? [...new Set([...sights.keys(), ...Object.keys(x.seen)])].filter((k) => k.split('|').every((a) => inCup.has(a))).sort() : [];
  const links: CupLink[] = seenKeys.map((k) => k.split('|') as unknown as CupLink);
  const verdicts: Record<string, LinkVerdict> = Object.fromEntries(Object.entries(x.verdicts).map(([k, r]) => [k, r.verdict]));
  const rxnDaysOf = new Map<string, readonly string[]>();
  const raw: CupWallet[] = all.map(({ team, m }) => {
    const out = leftAt.has(m.address);
    const r = counting && !out ? x.readings.get(team.code)?.[m.address] : undefined;
    const fromDay = dayOfMs(countsFrom(start, m.at));
    const whole = !!r?.progress && r.progress.fills.caughtUp && !r.progress.fills.cut;
    const fold = whole ? r!.progress!.cup : undefined;
    const rxn = rxnOf(fileDays, m.address, fromDay);
    rxnDaysOf.set(m.address, rxn.days);
    const flagged = flaggedOf(flagDays, m.address);
    return {
      address: m.address,
      team: team.code,
      pnlUsd: r?.account?.pnlUsd ?? null,
      capitalUsd: r?.account?.capitalUsd ?? null,
      drawdownBps: r?.account?.drawdownBps ?? null,
      rxnUsd: counting ? rxn.usd : null,
      perpUsd: fold ? coveredPerpUsd(fold, fromDay, until) : null,
      figures: whole && r?.cup ? r.cup : null,
      flaggedSelfUsd: flagged.selfUsd,
      flaggedUsd: flagged.usd,
      linked: [],
      ...(out ? { left: true } : {}),
      disqualified: x.disqualified[m.address]?.reason ?? null,
    };
  });
  const merged = countAsOne(raw, links, verdicts);
  const teamOfAddress = new Map(all.map(({ team, m }) => [m.address, team.code]));
  const joinedAt = new Map(all.map(({ m }) => [m.address, m.at]));
  const readingOf = new Map(placed.map(({ team, m }) => [m.address, counting ? x.readings.get(team.code)?.[m.address] : undefined]));
  const alone = new Map(raw.map((w) => [w.address, passes(w)]));
  const entrants: CupEntrant[] = merged
    .filter((w) => !w.left)
    .map((w) => {
      const r = readingOf.get(w.address);
      return { ...w, joinedAt: joinedAt.get(w.address)!, returnBps: returnBpsOf(w), passes: passes(w), alone: alone.get(w.address) ?? false, streak: 0, read: !!r?.account, readAt: r?.account ? r.readAt : null };
    });
  const goneWallets: CupGone[] = merged.filter((w) => w.left).map((w) => ({ ...w, joinedAt: joinedAt.get(w.address)!, leftAt: leftAt.get(w.address)! }));
  // Before the first day, or held, every team is listed with its people and nothing counted yet.
  const table = teamTable(x.teams.map((t) => ({ code: t.code, wallets: entrants.filter((e) => e.team === t.code) })));
  const scored = readDays.map((d) => d.day);
  const streakWallets: StreakWallet[] = entrants.map((e) => ({
    address: e.address,
    days: e.figures?.days ?? {},
    // A wallet of a group counted as one takes no day's place (`scores`): its own days are all a day reads.
    rxnDays: rxnDaysOf.get(e.address) ?? [],
    fromDay: dayOfMs(countsFrom(start, e.joinedAt)),
    drawdownBps: e.drawdownBps,
    scores: scores(e),
    // A place in the streak's table is one's own: every gate, and not a group counted as one.
    passes: personal(e),
  }));
  const streak = counting ? streakTable(streakWallets, scored) : [];
  const points = new Map(streak.map((s) => [s.address, s.points]));
  const captains = Object.fromEntries(x.teams.map((t) => [t.code, t.captainAddress]));
  // Each link for the desk: as first seen, now, and whether the final table waits for the word on it (each team's ceiling —
  // the links of a wallet that holds a prize as the table stands first).
  const holders = new Set(counting ? finalAwards(plan.prizes, { table, streak, entrants, captains }).map((a) => a.address) : []);
  const linkKeys = counting ? [...new Set([...seenKeys, ...Object.keys(verdicts).filter((k) => k.split('|').every((a) => inCup.has(a)))])].sort() : [];
  const figures = counting ? pairFiguresOf(fileDays, everyone) : new Map<string, PairFigures>();
  const seenOf = (k: string): SeenLink | null => x.seen[k] ?? (sights.has(k) ? { ...sights.get(k)!, at: deps.now } : null);
  const reviews = finalReviews(
    linkKeys
      .map((k) => ({ k, pair: k.split('|') }))
      .filter(({ pair: [a, b] }) => teamOfAddress.get(a) === teamOfAddress.get(b) && !x.disqualified[a] && !x.disqualified[b])
      .map(({ k, pair: [a] }) => ({ key: k, team: teamOfAddress.get(a)!, day: seenOf(k)?.day ?? '' })),
    verdicts,
    undefined,
    holders,
  );
  const linkInfo: Record<string, CupLinkInfo> = Object.fromEntries(linkKeys.map((k) => [k, { seen: seenOf(k), now: figures.get(k) ?? null, final: reviews.open.includes(k) ? 'open' : reviews.queued.includes(k) ? 'queued' : null }]));
  // A day's standing is kept once it is read whole — its file and the rules against farming on it and on every day before
  // it, and every wallet of it read again after its end; the kept one is never computed again. A wallet that left keeps
  // no day waiting: it has no reading.
  const ready: DayKept[] = [];
  if (counting) {
    const rows = placed.map(({ team, m }) => ({ address: m.address, from: countsFrom(start, m.at), reading: x.readings.get(team.code)?.[m.address], out: !!x.disqualified[m.address] }));
    const teamOf = new Map(entrants.map((e) => [e.address, e.team]));
    const linkedNow = new Map(entrants.map((e) => [e.address, e.linked]));
    for (const [i, d] of fileDays.entries()) {
      if (!fileDays.slice(0, i + 1).every((f) => f.flagsRead)) break;
      if (!fileRead(d) || x.kept[d.day]) continue;
      const got = dayReadOf(d.day, rows, deps.now);
      if (!got) continue;
      const standing = dayTable(streakWallets.filter((w) => got.read.has(w.address)), d.day);
      const top = standing.filter((r) => r.rank <= DAY_PLACES);
      // The day's prizes as the plan names them now, kept with the day: a later change reaches only the days after it. So
      // are the links of its places now: a link found later never reaches a day kept before it.
      const links = Object.fromEntries(top.filter((r) => linkedNow.get(r.address)?.length).map((r) => [r.address, [...linkedNow.get(r.address)!]]));
      ready.push({ v: 1, day: d.day, rows: top, teams: Object.fromEntries(top.map((r) => [r.address, teamOf.get(r.address) ?? ''])), ranked: standing.length, missing: got.missing, daily: [...(plan.prizes?.daily ?? [])], links, at: deps.now });
    }
  }
  const read = entrants.filter((e) => e.readAt !== null).map((e) => e.readAt!);
  const ended = deps.now >= end;
  const waiting = ended && counting
    ? {
        wallets: placed.filter(({ team, m }) => !x.readings.get(team.code)?.[m.address]?.final && deps.now < end + GIVE_UP_MS).length,
        days: x.days.length - x.farm.filter((d) => d?.flagsRead).length,
        // Each link of one team the organiser has not reviewed yet, within each team's ceiling; the rest — queued.
        links: reviews.open.length,
        queued: reviews.queued.length,
      }
    : null;
  const world: CupWorld = {
    plan,
    phase: x.phase,
    start: x.start,
    teams: x.teams.map(({ members, ...t }) => ({ ...t, size: members.length })),
    left: x.left,
    entrants: entrants.map((e) => ({ ...e, streak: points.get(e.address) ?? 0 })),
    gone: goneWallets,
    table,
    streak,
    scored,
    through: scored.at(-1) ?? null,
    readAt: read.length ? Math.max(...read) : null,
    oldestAt: read.length ? Math.min(...read) : null,
    unread: counting ? entrants.filter((e) => e.readAt === null).length : 0,
    at: deps.now,
    disqualified: x.disqualified,
    verdicts: x.verdicts,
    links: linkInfo,
    captains,
    days: counting ? x.kept : {},
    noFile: counting ? fileDays.filter((d) => !fileRead(d)).map((d) => d.day) : [],
    waiting,
    final: false,
  };
  return { world, ready };
}

/** Reads everything the cup keeps — no call to Hyperliquid — and the decision whether it started. */
async function inputOf(deps: CupDeps): Promise<Input> {
  const { plan } = deps;
  let whole = true;
  const [{ teams, left, failed }, disqualified, verdicts, seen, leavers] = await Promise.all([
    teamsOf(deps),
    deps.store.disqualified(plan.id).catch((): Readonly<Record<string, Disqualification>> => ((whole = false), {})),
    deps.store.linkReviews(plan.id).catch((): Readonly<Record<string, LinkReview>> => ((whole = false), {})),
    deps.store.seenLinks(plan.id).catch((): Readonly<Record<string, SeenLink>> => ((whole = false), {})),
    deps.store.left(plan.id).catch((): Readonly<Record<string, CupLeft>> => ((whole = false), {})),
  ]);
  const start = await startOf(deps, teams, failed);
  const base = cupPhaseOf(plan, deps.now);
  // Not decided yet (a read failed): the cup waits at its start — nothing counted, nothing held — until a whole read.
  const phase: CupPhase = base === 'soon' || start === null ? 'soon' : !start.ok ? 'held' : base;
  const counting = phase !== 'soon' && phase !== 'held';
  const readings = new Map<string, Record<string, Reading>>();
  if (counting) await Promise.all(teams.map(async (t) => readings.set(t.code, { ...(await deps.competitions.readings(t.code)) })));
  const days = counting ? daysSoFar(plan, deps.now) : [];
  const [farm, keptDays] = await Promise.all([deps.store.farmDays(plan.id, days).catch(() => days.map(() => null)), deps.store.keptDays<DayKept>(plan.id, days).catch((): (DayKept | null)[] => days.map(() => null))]);
  const kept: Record<string, DayKept> = {};
  for (const d of keptDays) if (d && d.v === 1 && days.includes(d.day)) kept[d.day] = d;
  return { teams, left, readings, farm: [...farm], days, disqualified, verdicts, seen, leavers, whole, start, phase, kept };
}

/**
 * The final table kept for this cup, as a world; null — none kept (yet). Its tables stand as kept; only the organiser's
 * words said since on the links it left queued (beyond a team's ceiling, no word then) are laid over it — they decide
 * whether the two's prizes are paid, never a table.
 */
async function finalOf(deps: CupDeps): Promise<CupWorld | null> {
  if (cupPhaseOf(deps.plan, deps.now) !== 'final') return null;
  const kept = await deps.store.final<FinalTable>(deps.plan.id).catch(() => null);
  if (!(kept && kept.v === 2 && kept.id === deps.plan.id && kept.key === keyOf(deps.plan))) return null;
  const world = worldFrom(deps.plan, kept.world, deps.now, true);
  const queued = Object.entries(world.links).filter(([, l]) => l.final === 'queued').map(([k]) => k);
  if (!queued.length) return world;
  const live = await deps.store.linkReviews(deps.plan.id).catch((): Readonly<Record<string, LinkReview>> => ({}));
  const said = Object.fromEntries(queued.filter((k) => live[k]).map((k) => [k, live[k]]));
  if (!Object.keys(said).length) return world;
  return {
    ...world,
    verdicts: { ...world.verdicts, ...said },
    entrants: world.entrants.map((e) => ({ ...e, review: (e.review ?? []).filter((p) => !said[linkKeyOf(e.address, p)]) })),
    gone: world.gone.map((e) => ({ ...e, review: (e.review ?? []).filter((p) => !said[linkKeyOf(e.address, p)]) })),
  };
}

/**
 * The cup now, from what is kept, without a call to Hyperliquid: the desk's look, and the pages' when nothing is kept yet.
 * Once the final table is kept — that one.
 */
export async function cupWorld(deps: CupDeps): Promise<CupWorld> {
  return (await finalOf(deps)) ?? worldOf(deps, await inputOf(deps)).world;
}

/**
 * One run of the cup (the cron's, or a page's when none came): on its turn, the builder's days and the most due wallets
 * read, the links seen for the first time written down, the cup kept whole for the pages, and — once the organizer
 * confirmed it and nothing is waiting — the final table kept. A run whose disqualifications, words on links, links seen or
 * wallets that left did not answer keeps no day, no view and no final table, and says so (`partial`). Null — another run holds the turn.
 */
export async function runCup(deps: CupDeps): Promise<CupWorld | null> {
  const final = await finalOf(deps);
  if (final) return final;
  if (!(await deps.store.turn(`run:${deps.plan.id}`, RUN_TURN_MS))) return null;
  const x = await inputOf(deps);
  if (x.phase !== 'soon' && x.phase !== 'held') {
    const farm = [...x.farm];
    await readFarm(deps, x.days, farm, joinedOf(deps.plan, x.teams, x.leavers));
    const readings = new Map(x.readings);
    const due = cupDue(x.teams, readings, deps.now);
    for (const t of x.teams) {
      const mine = due.filter((d) => d.code === t.code).map((d) => d.address);
      if (!mine.length) continue;
      const kept = readings.get(t.code) ?? {};
      const fresh = await refresh({ store: deps.competitions, account: deps.account, volumes: async () => null, now: deps.now, cup: true }, t.competition, mine, kept, t.members).catch(() => ({}));
      readings.set(t.code, { ...kept, ...fresh });
    }
    Object.assign(x, { farm, readings });
  }
  const made = worldOf(deps, x);
  // The links seen for the first time, written down once: the first written stands (another run may have written it).
  const fresh = Object.fromEntries(Object.entries(made.world.links).filter(([k, l]) => l.seen && !x.seen[k]).map(([k, l]) => [k, l.seen!]));
  if (Object.keys(fresh).length) await deps.store.seeLinks(deps.plan.id, fresh).catch(() => undefined);
  // Each day read whole now is kept once; the first kept stands (another run may have kept it a moment before). Never on
  // a run whose disqualifications, words on links or links seen did not answer.
  const keptDays: Record<string, DayKept> = { ...x.kept };
  for (const d of x.whole ? made.ready : []) {
    await deps.store.keepDay(deps.plan.id, d.day, d);
    const [stored] = await deps.store.keptDays<DayKept>(deps.plan.id, [d.day]);
    keptDays[d.day] = stored && stored.v === 1 ? stored : d;
  }
  const world: CupWorld = { ...made.world, days: made.world.phase === 'soon' || made.world.phase === 'held' ? {} : keptDays };
  // A half-read cup is no view for the pages: groups would fall apart and the disqualified come back for a minute.
  if (!x.whole) return { ...world, partial: true };
  const kept = keptOf(world);
  await deps.store.putView(deps.plan.id, { v: 1, key: keyOf(deps.plan), world: kept } satisfies CupSnapshot);
  if (cupPhaseOf(deps.plan, deps.now) === 'final' && world.waiting && world.waiting.wallets === 0 && world.waiting.days === 0 && world.waiting.links === 0) {
    await deps.store.putFinal(deps.plan.id, { v: 2, id: deps.plan.id, key: keyOf(deps.plan), world: kept } satisfies FinalTable);
    return (await finalOf(deps)) ?? world;
  }
  return world;
}

/**
 * The cup as the pages draw it: the final table once kept; else the cup as last read whole while younger than `STALE_MS`;
 * else a run on the page's turn, as far as `wait` lets it — and failing that the cup as last kept, or read from the store.
 * `runs` false — never a run (a look-up, a claim): the cup as last kept, whatever its age.
 */
export async function cupView(deps: CupDeps, wait: (work: Promise<unknown>) => Promise<unknown> = (w) => w, runs = true): Promise<CupWorld> {
  const final = await finalOf(deps);
  if (final) return final;
  const snap = await deps.store.view<CupSnapshot>(deps.plan.id).catch(() => null);
  const fits = snap && snap.v === 1 && snap.key === keyOf(deps.plan) ? snap.world : null;
  if (fits && (!runs || deps.now - fits.at < STALE_MS)) return worldFrom(deps.plan, fits, deps.now, false);
  const ran = runs ? ((await wait(runCup(deps).catch(() => null))) as CupWorld | null | undefined) : null;
  // A run that read the cup only in part: the cup as last read whole, however old, before a half-read one.
  if (ran && !(ran.partial && fits)) return ran;
  return fits ? worldFrom(deps.plan, fits, deps.now, false) : cupWorld(deps);
}
