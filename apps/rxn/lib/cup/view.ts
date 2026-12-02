/**
 * The Community Cup's pages in words: the cup as read on the server (`read.ts`), said in the reader's
 * language — every address shortened (an address is the person's own), every figure in the language's own figures, a loss
 * as plainly as a gain, why each wallet or team does not count, and not one word of money while the organizer set no prize.
 * Pure.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { CUP, missOf, type CupMiss, type GateCheck } from '../../engine/cup.ts';
import type { Format } from '../../i18n/format.ts';
import type { T } from '../../i18n/t.ts';
import type { Award } from './awards.ts';
import { CUP_PATH, CUP_RULES_PATH } from './flag.ts';
import { joinUntilOf, noteIn, spanOf, type CupPhase, type CupPlan } from './plan.ts';
import type { Place } from './place.ts';
import type { CupEntrant, CupWorld } from './read.ts';
import type { CupPayout } from './store.ts';

export type Say = Readonly<{ t: T<'cup'>; f: Format }>;

const DASH = '—';
export const shortOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;
const dayIn = (f: Format, ms: number | string) => f.date(typeof ms === 'string' ? `${ms}T00:00:00Z` : ms, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const usdIn = (f: Format, usd: number, sign = false) => `${usd < 0 ? '−' : sign && usd > 0 ? '+' : ''}${f.usd(Math.abs(usd), { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const usdcIn = (f: Format, usdc: number) => f.usd(usdc, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const pctIn = (f: Format, bps: number, sign = false) => `${bps < 0 ? '−' : sign && bps > 0 ? '+' : ''}${f.percent(Math.abs(bps) / 10_000, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shareIn = (f: Format, fraction: number) => f.percent(fraction, { maximumFractionDigits: 0 });
const levIn = (f: Format, x: number) => `${f.number(x, { maximumFractionDigits: 1 })}×`;

/** The rules' numbers in the reader's figures: what the terms, the gates and the rules page say. */
export function numbersOf(f: Format) {
  const g = CUP.gate;
  return {
    capital: usdIn(f, g.minCapitalUsd),
    volume: usdIn(f, g.minRxnVolumeUsd),
    closes: f.number(g.minCloses),
    days: f.number(g.minCloseDays),
    lev: f.number(g.maxLeverage),
    dd: shareIn(f, g.maxDrawdownBps / 10_000),
    share: shareIn(f, g.minRxnShare),
    flagged: shareIn(f, g.maxFlaggedShare),
    cap: usdIn(f, CUP.team.capUsd),
    minWallets: f.number(CUP.team.minWallets),
    linkShare: shareIn(f, CUP.link.minShare),
    linkFills: f.number(CUP.link.minFills),
    linkUsd: usdIn(f, CUP.link.minUsd),
    linkReviews: f.number(CUP.link.reviewsPerTeam),
    startCaptains: f.number(CUP.start.minCaptains),
    startWallets: f.number(CUP.start.minWallets),
  };
}

/* ———— the head every page of the cup shares ———— */

export type Countdown = Readonly<{ to: number; mode: 'start' | 'end' }> | null;

export type CupHead = Readonly<{
  name: string;
  kicker: string;
  phase: CupPhase;
  status: string;
  period: string;
  countdown: Countdown;
  hook: string;
  /** Before the first day: what the cup needs to start and how far it stands; held — why it did not start; else null. */
  start: string | null;
  /**
   * The prize's lines, or the one line that says there is none; null — the teams are gathering (before the first day):
   * no word of a prize until the cup runs.
   */
  prize: Readonly<{ title: string; lines: readonly string[]; paid: string }> | Readonly<{ none: string }> | null;
  terms: readonly string[];
  termsTitle: string;
  links: Readonly<{ rules: Readonly<{ href: string; label: string }>; table: Readonly<{ href: string; label: string }> }>;
  risk: string;
}>;

function prizeOf(plan: CupPlan, { t, f }: Say): CupHead['prize'] {
  const p = plan.prizes;
  if (!p) return { none: t('prize.none') };
  const list = (xs: readonly number[]) => xs.map((x) => usdcIn(f, x)).join(' · ');
  const lines = [
    ...(p.teams.length ? [t('prize.teams', { list: list(p.teams) })] : []),
    ...(p.streak.length ? [t('prize.streak', { list: list(p.streak) })] : []),
    ...(p.captains !== null ? [t('prize.captains', { sum: usdcIn(f, p.captains) })] : []),
    ...(p.daily.length ? [t('prize.daily', { list: list(p.daily) })] : []),
  ];
  return { title: t('prize.title'), lines, paid: t('prize.paid') };
}

export function headOf(world: Pick<CupWorld, 'plan' | 'phase'> & Partial<Pick<CupWorld, 'start'>>, say: Say, now: number, kicker?: string): CupHead {
  const { t, f } = say;
  const { plan, phase } = world;
  const { start, end } = spanOf(plan);
  const n = numbersOf(f);
  const status = phase === 'soon' ? t('status.soon', { date: dayIn(f, plan.from) }) : phase === 'live' ? t('status.live', { date: dayIn(f, plan.to) }) : t(`status.${phase}`);
  const st = world.start ?? null;
  const counts = st ? { captains: f.number(st.captains), needCaptains: f.number(st.needCaptains), wallets: f.number(st.wallets), needWallets: f.number(st.needWallets) } : null;
  return {
    name: plan.name,
    kicker: kicker ?? t('kicker'),
    phase,
    status,
    period: t('period', { from: dayIn(f, plan.from), to: dayIn(f, plan.to) }),
    countdown: phase === 'soon' ? { to: start, mode: 'start' } : phase === 'live' ? { to: end, mode: 'end' } : null,
    hook: t('hook'),
    start: counts && phase === 'soon' ? t('start.soon', counts) : counts && phase === 'held' ? t('start.held', counts) : null,
    // Gathering the teams: no prize is spoken of before the cup runs.
    prize: phase === 'soon' ? null : prizeOf(plan, say),
    terms: [t('terms.join'), t('terms.score', { cap: n.cap }), t('terms.gates', { capital: n.capital, volume: n.volume, closes: n.closes, days: n.days, lev: n.lev, dd: n.dd }), t('terms.streak'), ...(now < joinUntilOf(plan) ? [t('terms.from', { date: dayIn(f, joinUntilOf(plan) - 1) })] : [])],
    termsTitle: t('terms.title'),
    links: { rules: { href: CUP_RULES_PATH, label: t('terms.rules') }, table: { href: CUP_PATH, label: t('terms.table') } },
    risk: t('risk'),
  };
}

/** What the countdown says, each `{d}`, `{h}`, `{m}` filled in the browser — and at zero before the start. */
export const countdownWords = (t: T<'cup'>) => ({ toStart: t('left.toStart', { d: '{d}', h: '{h}' }), toEnd: t('left.toEnd', { d: '{d}', h: '{h}' }), toEndHours: t('left.toEndHours', { h: '{h}', m: '{m}' }), starting: t('left.starting') });

/* ———— why not ———— */

/** Why a wallet does not count, in words; null — it counts. */
export function missIn(miss: CupMiss | null, { t, f }: Say): string | null {
  if (miss === null) return null;
  const g = CUP.gate;
  switch (miss) {
    case 'capital':
      return t('miss.capital', { min: usdIn(f, g.minCapitalUsd) });
    case 'volume':
      return t('miss.volume', { min: usdIn(f, g.minRxnVolumeUsd) });
    case 'closes':
      return t('miss.closes', { n: f.number(g.minCloses), d: f.number(g.minCloseDays) });
    case 'leverage':
      return t('miss.leverage', { max: levIn(f, g.maxLeverage) });
    case 'drawdown':
      return t('miss.drawdown', { max: shareIn(f, g.maxDrawdownBps / 10_000) });
    default:
      return t(`miss.${miss}`);
  }
}

/** One gate of a person's own list, in words. */
export function gateIn(c: GateCheck, e: Pick<CupEntrant, 'figures'>, { t, f }: Say): Readonly<{ label: string; state: GateCheck['state'] }> {
  // A figure not read yet stands as «…»: the gate's line keeps its shape, the mark beside it says it is waiting.
  const unread = '…';
  const have = (s: (h: number) => string) => (c.have === null ? unread : s(c.have));
  const g = CUP.gate;
  const label =
    c.gate === 'capital'
      ? t('gate.capital', { have: have((h) => usdIn(f, h)), need: usdIn(f, c.need) })
      : c.gate === 'volume'
        ? t('gate.volume', { have: have((h) => usdIn(f, h)), need: usdIn(f, c.need) })
        : c.gate === 'closes'
          ? t('gate.closes', { have: have((h) => f.number(h)), need: f.number(c.need), days: e.figures ? f.number(e.figures.closeDays) : unread, daysNeed: f.number(g.minCloseDays) })
          : c.gate === 'leverage'
            ? t('gate.leverage', { have: have((h) => levIn(f, h)), need: levIn(f, c.need) })
            : c.gate === 'drawdown'
              ? t('gate.drawdown', { have: have((h) => shareIn(f, h / 10_000)), need: shareIn(f, c.need / 10_000) })
              : c.gate === 'share'
                ? t('gate.share', { have: have((h) => shareIn(f, h)), need: shareIn(f, c.need) })
                : t('gate.farm', { have: have((h) => f.percent(h, { maximumFractionDigits: 1 })), need: shareIn(f, c.need) });
  return { label, state: c.state };
}

/* ———— the tables ———— */

export type TeamRowView = Readonly<{ code: string; name: string; href: string; rank: string; score: string; up: boolean | null; wallets: string; volume: string; why: string | null; captain: string | null }>;
export type EntrantRowView = Readonly<{ trader: string; team: string; rank: string; ret: string; pnl: string; capital: string; volume: string; points: string; up: boolean | null; why: string | null; reason: string | null }>;
export type StreakRowView = Readonly<{ trader: string; team: string; rank: string; points: string; days: string; why: string | null }>;
export type DqView = Readonly<{ trader: string; team: string; reason: string; date: string }>;
export type PaidView = Readonly<{ trader: string; track: string; amount: string; tx: string; href: string }>;

const nameOf = (world: CupWorld, code: string) => world.teams.find((t) => t.code === code)?.name ?? code;

/** The teams' table as the page lists it. */
export function teamRowsOf(world: CupWorld, say: Say): TeamRowView[] {
  const { t, f } = say;
  return world.table.map((r) => {
    const team = world.teams.find((x) => x.code === r.code);
    return {
      code: r.code,
      name: nameOf(world, r.code),
      href: `/c/${r.code}`,
      rank: r.rank === null ? DASH : f.number(r.rank),
      score: r.scoreBps === null ? DASH : pctIn(f, r.scoreBps, true),
      up: r.scoreBps === null || r.scoreBps === 0 ? null : r.scoreBps > 0,
      wallets: t('table.counted', { n: f.number(r.counted), of: f.number(r.entrants) }),
      volume: usdIn(f, r.volumeUsd),
      why: r.why === 'few' ? t('miss.few', { n: f.number(CUP.team.minWallets), has: f.number(r.counted) }) : null,
      captain: team?.captain ? t('captain', { code: team.captain }) : null,
    };
  });
}

/**
 * Why a wallet takes no place of its own, or null: why it does not count (`missOf`), or — counting for its team — that it
 * is in a group of linked entrants of its team, whose results are the team's only.
 */
export const ownMissOf = (e: CupEntrant): CupMiss | null => missOf(e) ?? (e.teamOnly ? 'linked' : null);

/** Every wallet of one team (or all), the ranked first by return, then the rest with why. */
export function entrantRowsOf(world: CupWorld, say: Say, team: string | null): EntrantRowView[] {
  const { f } = say;
  const list = world.entrants.filter((e) => team === null || e.team === team);
  const own = (e: CupEntrant) => e.passes && !e.teamOnly;
  const counted = list.filter(own).sort((a, b) => (b.returnBps ?? -Infinity) - (a.returnBps ?? -Infinity) || (a.address < b.address ? -1 : 1));
  const rest = list.filter((e) => !own(e)).sort((a, b) => Number(!a.read) - Number(!b.read) || (b.returnBps ?? -Infinity) - (a.returnBps ?? -Infinity) || (a.address < b.address ? -1 : 1));
  return [...counted, ...rest].map((e, i) => {
    const miss = world.phase === 'soon' || world.phase === 'held' ? null : ownMissOf(e);
    return {
      trader: shortOf(e.address),
      team: nameOf(world, e.team),
      rank: own(e) ? f.number(i + 1) : DASH,
      ret: e.returnBps === null ? DASH : pctIn(f, e.returnBps, true),
      pnl: e.pnlUsd === null ? DASH : usdIn(f, e.pnlUsd, true),
      capital: e.capitalUsd === null ? DASH : usdIn(f, e.capitalUsd),
      volume: e.rxnUsd === null ? DASH : usdIn(f, e.rxnUsd),
      points: f.number(e.streak),
      up: e.pnlUsd === null || e.pnlUsd === 0 ? null : e.pnlUsd > 0,
      why: miss === null ? null : missIn(miss, say),
      reason: e.disqualified,
    };
  });
}

/** The streak's table, its top first. */
export function streakRowsOf(world: CupWorld, say: Say, top = 20): StreakRowView[] {
  const { f } = say;
  const team = new Map(world.entrants.map((e) => [e.address, e.team]));
  const entrant = new Map(world.entrants.map((e) => [e.address, e]));
  return world.streak.slice(0, top).map((s) => ({
    trader: shortOf(s.address),
    team: nameOf(world, team.get(s.address) ?? ''),
    rank: s.rank === null ? DASH : f.number(s.rank),
    points: f.number(s.points),
    days: f.number(s.scored),
    why: s.rank === null ? missIn(entrant.has(s.address) ? ownMissOf(entrant.get(s.address)!) : 'unread', say) : null,
  }));
}

export function dqRowsOf(world: CupWorld, say: Say): DqView[] {
  const team = new Map(world.entrants.map((e) => [e.address, e.team]));
  return Object.entries(world.disqualified)
    .sort((a, b) => b[1].at - a[1].at)
    .map(([address, d]) => ({ trader: shortOf(address), team: nameOf(world, team.get(address) ?? ''), reason: d.reason, date: dayIn(say.f, d.at) }));
}

/** The payout record: every payout written down, with its transfer on Hyperliquid's explorer. */
export function paidRowsOf(paid: readonly CupPayout[], say: Say): PaidView[] {
  const { t, f } = say;
  return paid.map((p) => ({
    trader: shortOf(p.address),
    track: p.track === 'captain' ? t('table.track.captain') : p.track === 'daily' ? t('table.track.daily', { date: dayIn(f, p.day ?? p.at), n: f.number(p.place + 1) }) : t(`table.track.${p.track}`, { n: f.number(p.place + 1) }),
    amount: usdcIn(f, p.micro / 1_000_000),
    tx: shortOf(p.tx),
    href: `https://app.hyperliquid.xyz/explorer/tx/${p.tx}`,
  }));
}

/* ———— a person's place ———— */

/** A person's place in words; `joined` and `team` (the team's code) tell the page which card to show. */
export type PlaceView = Readonly<{ joined: boolean; team: string | null; teamName: string | null; title: string; lines: readonly string[]; checks: readonly Readonly<{ label: string; state: GateCheck['state'] }>[]; fine: string | null; empty: boolean }>;

export function placeView(place: Place, world: CupWorld, say: Say): PlaceView {
  const { t, f } = say;
  if (place.joined) {
    const e = world.entrants.find((x) => x.address === place.address);
    const team = nameOf(world, place.team ?? '');
    const lines = [
      place.rank === null ? t('place.noRank', { team }) : t('place.joinedLine', { team, rank: f.number(place.rank), of: f.number(place.of) }),
      `${t('place.return')}: ${place.returnBps === null ? DASH : pctIn(f, place.returnBps, true)} · ${t('place.streak')}: ${f.number(place.streak ?? 0)}${place.streakRank ? ` · ${t('place.streakRank')}: ${f.number(place.streakRank)}` : ''}`,
      ...(place.miss === 'disqualified' && e?.disqualified ? [`${t('miss.disqualified')}: ${e.disqualified}`] : place.miss === 'linked' ? [t('miss.linked')] : place.miss === 'left' ? [t('miss.left')] : []),
    ];
    return { joined: true, team: place.team, teamName: team, title: t('place.title'), lines, checks: (place.checks ?? []).map((c) => gateIn(c, e ?? { figures: null }, say)), fine: null, empty: false };
  }
  const empty = place.capitalUsd === null || !(place.capitalUsd > 0);
  const soon = world.phase === 'soon';
  const ret = place.returnBps === null ? DASH : pctIn(f, place.returnBps, true);
  const line = empty
    ? t('place.historyNone')
    : soon || place.rank === null
      ? t('place.historySoon', { ret, dd: place.drawdownBps === null ? DASH : shareIn(f, place.drawdownBps / 10_000) })
      : t('place.historyLine', { ret, rank: f.number(place.rank), of: f.number(place.of) });
  return { joined: false, team: null, teamName: null, title: t('place.history'), lines: [line], checks: [], fine: t('place.counts'), empty };
}

/* ———— the rules ———— */

export type RulesView = Readonly<{ title: string; lead: string; sections: readonly Readonly<{ id: string; h: string; ps: readonly string[] }>[]; changesTitle: string; changes: readonly Readonly<{ date: string; note: string }>[]; noChanges: string }>;

export function rulesView(plan: CupPlan, say: Say, locale: string): RulesView {
  const { t, f } = say;
  const n = numbersOf(f);
  const p = plan.prizes;
  const list = (xs: readonly number[]) => xs.map((x) => usdcIn(f, x)).join(' · ');
  const prizes = p
    ? [
        ...(p.teams.length ? [t('rules.prizes.teams', { list: list(p.teams), wallets: f.number(CUP.prize.teamWallets) })] : []),
        ...(p.streak.length ? [t('rules.prizes.streak', { list: list(p.streak) })] : []),
        ...(p.captains !== null ? [t('rules.prizes.captains', { sum: usdcIn(f, p.captains), share: shareIn(f, CUP.prize.captainMaxShare) })] : []),
        ...(p.daily.length ? [t('rules.prizes.daily', { list: list(p.daily) })] : []),
        t('rules.prizes.paid', { claimDays: f.number(CUP.prize.claimDays) }),
      ]
    : [t('rules.prizes.none')];
  const sec = (id: string, h: string, ps: readonly string[]) => ({ id, h, ps });
  return {
    title: t('rules.title'),
    lead: t('rules.lead'),
    sections: [
      sec('organizer', t('rules.organizer.h'), [t('rules.organizer.p', { organizer: plan.organizer ?? 'RXN' })]),
      sec('period', t('rules.period.h'), [t('rules.period.p', { from: dayIn(f, plan.from), to: dayIn(f, plan.to), join: dayIn(f, joinUntilOf(plan) - 1) }), t('rules.period.start', { captains: n.startCaptains, wallets: n.startWallets })]),
      sec('who', t('rules.who.h'), [t('rules.who.p')]),
      sec('entry', t('rules.entry.h'), [t('rules.entry.p')]),
      sec('scoring', t('rules.scoring.h'), [
        t('rules.scoring.pnl'),
        t('rules.scoring.gates', { capital: n.capital, volume: n.volume, closes: n.closes, days: n.days, lev: n.lev, dd: n.dd, share: n.share, flagged: n.flagged }),
        t('rules.scoring.team', { cap: n.cap, minWallets: n.minWallets }),
        t('rules.scoring.streak', { capital: n.capital }),
        t('rules.scoring.volume'),
        t('rules.scoring.source'),
      ]),
      sec('prizes', t('rules.prizes.h'), prizes),
      sec('fair', t('rules.fair.h'), [t('rules.fair.p', { share: n.linkShare, fills: n.linkFills, usd: n.linkUsd, reviews: n.linkReviews })]),
      sec('changes', t('rules.changes2.h'), [t('rules.changes2.p')]),
      sec('risk', t('rules.risk.h'), [t('rules.risk.p')]),
      sec('taxes', t('rules.taxes.h'), [t('rules.taxes.p')]),
      sec('data', t('rules.data.h'), [t('rules.data.p')]),
      sec('disputes', t('rules.disputes.h'), [t('rules.disputes.p', { hours: f.number(CUP.prize.disputeHours) })]),
    ],
    changesTitle: t('rules.changes'),
    changes: plan.changes.map((c) => ({ date: dayIn(f, c.day), note: noteIn(c.note, locale) })),
    noChanges: t('rules.noChanges'),
  };
}

/** A wallet's prizes in words: «$90 · $50». */
export const awardSumIn = (awards: readonly Award[], f: Format): string => usdcIn(f, awards.reduce((s, a) => s + a.micro, 0) / 1_000_000);

/**
 * Under a table: provisional, being confirmed or final; how far the volume reaches; and how fresh it is — by its oldest
 * reading, not its newest: every trader was read within that time — and how many were never read yet.
 */
export function notesOf(world: CupWorld, { t, f }: Say, now: number = world.at): string[] {
  if (world.phase === 'soon') return [t('table.emptyLine')];
  if (world.phase === 'held') return [];
  const age = world.oldestAt === null ? null : Math.max(1, Math.ceil((Math.max(now, world.at) - world.oldestAt) / 60_000));
  return [
    world.final ? t('table.finalLine') : world.phase === 'final' ? t('table.pending') : t('table.provisional'),
    world.through ? t('table.through', { date: dayIn(f, world.through) }) : t('table.noVolume'),
    ...(world.noFile?.length ? [t('table.noFile', { dates: world.noFile.map((d) => dayIn(f, d)).join(', ') })] : []),
    ...(age === null || world.final ? [] : [age < 120 ? t('table.updatedAgo', { n: age }) : t('table.updatedHours', { n: Math.round(age / 60) })]),
    ...(world.unread && !world.final ? [t('table.unread', { n: world.unread })] : []),
  ];
}
