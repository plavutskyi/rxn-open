/**
 * The Community Cup's pages on the server: rxn.gg/cup (the teams' table, the streak, the
 * disqualifications, the payout record and a winner's claim — and, while the teams gather before the first day, the teams
 * to choose from with the join itself, the clock to the start, and no table or prize), rxn.gg/cup/rules, and a team's
 * rxn.gg/c/<code> while it is a
 * team of the cup — the cup read when it is the page's turn (`read.ts`), said in the page's language (`view.ts`), and the
 * few words its scripts say handed over as plain strings: the `cup` dictionary stays on the server
 * (`i18n/messages/index.ts` `browserMessages`). Nothing while the cup is shut: the cup's pages are the site's 404, and a
 * team's page is its plain competition.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { CUP } from '../../engine/cup.ts';
import { localePath, type Locale } from '../../i18n/config.ts';
import { getFormat, getT } from '../../i18n/server.ts';
import { joinBlock } from '../competitions/model.ts';
import { codeOf } from '../partners/code.ts';
import { awardsFor, awardsOf } from './awards.ts';
import { CUP_PATH, CUP_RULES_PATH } from './flag.ts';
import { claimsOpen, cupJoinable, cupPhaseOf } from './plan.ts';
import { cupView, type CupTeamView, type CupWorld } from './read.ts';
import {
  countdownWords,
  dqRowsOf,
  entrantRowsOf,
  headOf,
  notesOf,
  paidRowsOf,
  rulesView,
  shortOf,
  streakRowsOf,
  teamRowsOf,
  type CupHead,
  type DqView,
  type EntrantRowView,
  type PaidView,
  type RulesView,
  type Say,
  type StreakRowView,
  type TeamRowView,
} from './view.ts';
import { cupTeamHere, openCup } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;
type Wait = (work: Promise<unknown>) => Promise<unknown>;

const sayOf = (locale: Locale): Say => ({ t: getT(locale, 'cup'), f: getFormat(locale) });

/** The table heads, in the page's words. */
const labelsOf = (say: Say) => {
  const h = (k: 'rank' | 'team' | 'score' | 'wallets' | 'volume' | 'trader' | 'ret' | 'pnl' | 'capital' | 'points' | 'days' | 'status' | 'reason' | 'date' | 'track' | 'amount' | 'tx') => say.t(`head.${k}`);
  return {
    rank: h('rank'), team: h('team'), score: h('score'), wallets: h('wallets'), volume: h('volume'), trader: h('trader'), ret: h('ret'), pnl: h('pnl'), capital: h('capital'), points: h('points'), days: h('days'), status: h('status'), reason: h('reason'), date: h('date'), track: h('track'), amount: h('amount'), tx: h('tx'),
    teams: say.t('table.teams'), streak: say.t('table.streak'), members: say.t('table.members'), ok: say.t('table.ok'), empty: say.t('table.empty'), emptyLine: say.t('table.emptyLine'), dq: say.t('table.dq'), dqLine: say.t('table.dqLine'), paid: say.t('table.paid'), paidEmpty: say.t('table.paidEmpty'), streakNone: say.t('table.streakNone'), you: say.t('join.you'),
  };
};
export type Labels = ReturnType<typeof labelsOf>;

/** What the join card and the place say in the browser: plain strings, `{name}` filled there. */
export type JoinWords = Readonly<Record<'connectTitle' | 'connectLine' | 'connectWith' | 'connect' | 'openTerminal' | 'noWallet' | 'title' | 'line' | 'final' | 'captainLine' | 'go' | 'check' | 'depositTitle' | 'depositLine' | 'deposit' | 'joined' | 'joinedLine' | 'otherTeam' | 'trade' | 'leave' | 'leaveLine' | 'closed' | 'over' | 'fine' | 'placeTitle' | 'placeLoading', string>> &
  Readonly<{ errors: Readonly<Record<string, string>> }>;

function joinWordsOf(say: Say, team: string, captain: string | null): JoinWords {
  const { t } = say;
  const keys = ['connectLine', 'connect', 'openTerminal', 'noWallet', 'line', 'final', 'go', 'check', 'depositTitle', 'depositLine', 'deposit', 'joinedLine', 'trade', 'leave', 'leaveLine', 'closed', 'over', 'fine'] as const;
  const errors = Object.fromEntries((['closed', 'bad', 'stale', 'signer', 'unknown', 'over', 'full', 'busy', 'empty', 'venue', 'left', 'late', 'declined', 'unsigned', 'noAnswer', 'region', 'cupLate', 'held', 'team', 'notFinal', 'noPrize'] as const).map((k) => [k, t(`errors.${k}`)]));
  return {
    ...(Object.fromEntries(keys.map((k) => [k, t(`join.${k}`)])) as Record<(typeof keys)[number], string>),
    connectTitle: t('join.connectTitle', { team }),
    connectWith: t('join.connectWith', { name: '{name}' }),
    title: t('join.title', { team }),
    captainLine: captain ? t('join.captainLine', { code: captain }) : '',
    joined: t('join.joined', { team }),
    otherTeam: t('join.otherTeam', { team: '{team}' }),
    placeTitle: t('place.title'),
    placeLoading: t('place.loading'),
    errors,
  };
}

/** Why a new wallet may not join a team now: the cup is over, held, past its last day to join, or the team says no. */
function blockOf(world: CupWorld, team: CupTeamView, now: number): 'closed' | 'over' | 'held' | null {
  if (world.phase === 'review' || world.phase === 'final') return 'over';
  // Held: the cup did not start — the head says why; no join until the organizer sets new dates.
  if (world.phase === 'held') return 'held';
  return !cupJoinable(world.plan, now) || joinBlock(team.competition, now) !== null ? 'closed' : null;
}

/** A team's facts: how many joined, its captain. */
const teamFactsOf = (team: CupTeamView, { t }: Say): string[] => [t('inTeam', { n: team.size }), ...(team.captain ? [t('captain', { code: team.captain })] : [])];

/* ———— a team's page ———— */

export type LandingView = Readonly<{
  code: string;
  head: CupHead;
  team: Readonly<{ name: string; facts: readonly string[] }>;
  members: readonly EntrantRowView[];
  /** While the teams gather (before the first day): who joined, shortened — no table of results; null — the cup runs. */
  roster: readonly string[] | null;
  labels: Labels;
  notes: readonly string[];
  join: JoinWords;
  /** Why a new wallet may not join now: the cup's last day to join is past, or the team's competition says no; `held` — the cup did not start. */
  block: 'closed' | 'over' | 'held' | null;
  countdown: ReturnType<typeof countdownWords>;
}>;

/** A team's page while it is a team of the cup; null — it is not (then it is its plain competition). */
export async function cupLanding(raw: string, locale: Locale, wait: Wait, env: Env = process.env, now = Date.now()): Promise<LandingView | null> {
  let code: string | null = null;
  try {
    code = codeOf(decodeURIComponent(raw));
  } catch {
    /* a broken escape is no code */
  }
  if (!code) return null;
  const cup = await cupTeamHere(code, env, now);
  if (!cup) return null;
  const world = await cupView(cup.deps(now), wait);
  const team = world.teams.find((x) => x.code === code);
  if (!team) return null;
  const say = sayOf(locale);
  const { t, f } = say;
  const row = world.table.find((r) => r.code === code);
  const facts = [...teamFactsOf(team, say), ...(row && row.scoreBps !== null ? [`${t('head.score')}: ${teamRowsOf(world, say).find((r) => r.code === code)!.score}${row.rank ? ` · ${t('head.rank')} ${f.number(row.rank)}` : ''}`] : [])];
  const block = blockOf(world, team, now);
  const members = entrantRowsOf(world, say, code);
  return {
    code,
    head: headOf(world, say, now, t('teamKicker')),
    team: { name: team.name, facts },
    members,
    roster: world.phase === 'soon' ? members.map((m) => m.trader) : null,
    labels: labelsOf(say),
    notes: notesOf(world, say, now),
    join: joinWordsOf(say, team.name, team.captain),
    block,
    countdown: countdownWords(t),
  };
}

export async function cupLandingMetadata(raw: string, locale: Locale, env: Env = process.env): Promise<Metadata | null> {
  let code: string | null = null;
  try {
    code = codeOf(decodeURIComponent(raw));
  } catch {
    /* none */
  }
  const cup = code ? await cupTeamHere(code, env).catch(() => null) : null;
  if (!cup || !code) return null;
  const t = getT(locale, 'cup');
  const c = await cup.competitions.get(code).catch(() => null);
  const title = `${c?.name ?? code} · ${t('kicker')}`;
  return { title, description: t('description'), robots: { index: false, follow: true }, alternates: { canonical: localePath(locale, `/c/${code}`) }, openGraph: { title, description: t('description'), url: localePath(locale, `/c/${code}`), siteName: 'RXN' } };
}

/* ———— the cup's table ———— */

export type ClaimView = Readonly<{ title: string; connect: string; go: string; check: string; done: string; window: string; line: string; errors: Readonly<Record<string, string>>; winners: Readonly<Record<string, string>> }>;

/** One team to choose while the teams gather: its name and facts, its join's words, who is in it (shortened), and why not. */
export type GatherTeam = Readonly<{ code: string; name: string; facts: readonly string[]; join: JoinWords; members: readonly string[]; block: 'closed' | 'over' | 'held' | null }>;

/** While the teams gather: the teams to choose from, each with its join — the cup's page takes the join itself. */
export type GatherView = Readonly<{ title: string; line: string; teamLabel: string; teams: readonly GatherTeam[] }>;

export type CupPageView = Readonly<{
  head: CupHead;
  facts: readonly string[];
  /** Before the first day: the teams to choose and join — no table, no prize; null — the cup runs. */
  gather: GatherView | null;
  teams: readonly TeamRowView[];
  streak: readonly StreakRowView[];
  dq: readonly DqView[];
  paid: readonly PaidView[];
  notes: readonly string[];
  labels: Labels;
  claim: ClaimView | null;
  countdown: ReturnType<typeof countdownWords>;
  final: boolean;
}>;

export async function cupPage(locale: Locale, wait: Wait, env: Env = process.env, now = Date.now()): Promise<CupPageView | null> {
  const cup = await openCup(env, now);
  if (!cup) return null;
  const world = await cupView(cup.deps(now), wait);
  const say = sayOf(locale);
  const { t, f } = say;
  const paid = await cup.store.paid(cup.plan.id).catch(() => []);
  let claim: ClaimView | null = null;
  if (world.final && claimsOpen(cup.plan, now) && cup.plan.prizes) {
    const awards = awardsOf(cup.plan, world);
    const winners: Record<string, string> = {};
    // The page knows a winner by the shortened address only; the claim's door checks the whole one again.
    for (const a of new Set(awards.map((x) => x.address))) winners[shortOf(a)] = f.usd(awardsFor(awards, a).micro / 1_000_000, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    const errors = Object.fromEntries((['closed', 'bad', 'busy', 'venue', 'stale', 'signer', 'notFinal', 'over', 'noPrize', 'declined', 'unsigned', 'noAnswer'] as const).map((k) => [k, t(`errors.${k}`)]));
    claim = {
      title: t('claim.title'),
      connect: t('claim.connect'),
      go: t('claim.go'),
      check: t('join.check'),
      done: t('claim.done'),
      window: t('claim.window', { date: f.date(cup.plan.final! + CUP.prize.claimDays * 86_400_000, { month: 'short', day: 'numeric', timeZone: 'UTC' }) }),
      line: t('claim.line', { sum: '{sum}' }),
      errors,
      winners,
    };
  }
  const gather: GatherView | null =
    world.phase === 'soon'
      ? {
          title: t('gather.title'),
          line: t('gather.line', { date: f.date(`${world.plan.from}T00:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' }) }),
          teamLabel: t('gather.team'),
          teams: world.teams.map((team) => ({ code: team.code, name: team.name, facts: teamFactsOf(team, say), join: joinWordsOf(say, team.name, team.captain), members: entrantRowsOf(world, say, team.code).map((m) => m.trader), block: blockOf(world, team, now) })),
        }
      : null;
  return {
    head: headOf(world, say, now),
    facts: [t('teams', { n: world.teams.length }), t('traders', { n: world.entrants.length })],
    gather,
    teams: teamRowsOf(world, say),
    streak: streakRowsOf(world, say),
    dq: dqRowsOf(world, say),
    paid: paidRowsOf(paid, say),
    notes: notesOf(world, say, now),
    labels: labelsOf(say),
    claim,
    countdown: countdownWords(t),
    final: world.final,
  };
}

/* ———— the rules ———— */

export async function cupRules(locale: Locale, env: Env = process.env, now = Date.now()): Promise<Readonly<{ head: CupHead; rules: RulesView }> | null> {
  const cup = await openCup(env, now);
  if (!cup) return null;
  const say = sayOf(locale);
  return { head: headOf({ plan: cup.plan, phase: cupPhaseOf(cup.plan, now) }, say, now), rules: rulesView(cup.plan, say, locale) };
}

/** The cup's pages' title and preview; in search only while the cup is on. */
export function cupMetadata(locale: Locale, path: typeof CUP_PATH | typeof CUP_RULES_PATH): Metadata {
  const t = getT(locale, 'cup');
  const title = path === CUP_RULES_PATH ? t('rules.title') : t('kicker');
  return { title: `${title} | RXN`, description: t('description'), robots: { index: false, follow: true }, alternates: { canonical: localePath(locale, path) }, openGraph: { title, description: t('description'), url: localePath(locale, path), siteName: 'RXN' } };
}
