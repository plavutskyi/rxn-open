/**
 * rxn.gg/daily/league on the server: the live markets that take a chance (the live list every instance shares,
 * `shared.ts`), the free and the money league's tables, RXN's crowd against the market on the markets settled last —
 * written in the page's language — and the raw words the reader's own part says in the browser. From the first day it
 * says plainly that forecasts are taken now and the tables fill in later, as markets settle. The day's prize is said
 * only when one is set (`flag.ts` `prizeOf`); else the page says nothing of a prize.
 *
 * The cron reads the venue's settles every minute (`cron.ts`); a view offers to take the minute's turn as well, when the
 * cron has not (`fills.ts`, one turn a minute in all, within the score's weight). Nothing here while the league is off:
 * the page is the site's 404.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import type { Crowd } from '../../../engine/brier.ts';
import { localePath, LOCALE_INFO, type Locale } from '../../../i18n/config.ts';
import { messagesOf, type Messages } from '../../../i18n/messages/index.ts';
import { getFormat, getT } from '../../../i18n/server.ts';
import { DAILY_PATH } from '../page.ts';
import { boardOf, type CrowdCard, type LeagueBoard } from './board.ts';
import { readSome } from './fills.ts';
import { OFFERED, takingOf, type LiveMarket } from './markets.ts';
import { keepSeen, liveListOf } from './shared.ts';
import { leagueOf } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const LEAGUE_PATH = '/daily/league';
/** How long a view waits for its turn of reading fills. */
const READ_WAIT_MS = 2_500;

export type LeagueWords = Messages['daily']['league'];

export type MarketView = Readonly<{ market: number; title: string; sides: readonly [string, string]; due: string; chance: number; chanceText: string }>;
/** A table's row: `lead` — what it ranks by (the beat of the market, or the mean edge); the free league's raw Brier and the market's beside it. */
export type TableRow = Readonly<{ place: number; wallet: string; lead: string; brier: string | null; market: string | null; n: number; status: string | null }>;
/** A crowd's card: `id` — the venue's number of the market; `count` — how many forecast it. */
export type CrowdView = Readonly<{ id: number; title: string; count: string; crowd: string; market: string | null; outcome: string; score: string; closer: string | null }>;

export type LeagueView = Readonly<{
  locale: Locale;
  intl: string;
  kicker: string;
  title: string;
  lead: string;
  /** Forecasts are taken now; the tables fill in as markets settle. */
  openNow: string;
  /** The day's prize, only when one is set. */
  prize: Readonly<{ text: string; url: string | null; terms: string }> | null;
  dailyHref: string;
  dailyLabel: string;
  closed: boolean;
  markets: readonly MarketView[];
  marketsRead: boolean;
  free: readonly TableRow[];
  freeTitle: string;
  freeLine: string;
  freeCount: string;
  money: readonly TableRow[];
  moneyTitle: string;
  moneyLine: string;
  moneyCount: string;
  cols: Readonly<{ wallet: string; beat: string; edge: string; brier: string; market: string; markets: string; status: string }>;
  noTable: string;
  crowdTitle: string;
  crowdLine: string;
  crowd: readonly CrowdView[];
  crowdSum: string | null;
  noCrowd: string;
  pending: string | null;
  rulesTitle: string;
  rules: readonly string[];
}>;

const pct = (f: ReturnType<typeof getFormat>, x: number) => f.percent(x, { maximumFractionDigits: 0 });
export const scoreText = (f: ReturnType<typeof getFormat>, x: number) => f.number(x, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
/** The beat of the market, signed — the market's Brier minus one's own: «+0.090», «−0.012», «0.000». */
export const beatText = (f: ReturnType<typeof getFormat>, x: number) => f.number(x, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: 'exceptZero' });
/** An edge a share, signed: «+0.062». */
export const edgeText = (f: ReturnType<typeof getFormat>, x: number) => f.number(x, { minimumFractionDigits: 3, maximumFractionDigits: 3, signDisplay: 'exceptZero' });

function crowdView(c: CrowdCard, t: ReturnType<typeof getT<'daily'>>, f: ReturnType<typeof getFormat>): CrowdView {
  const outcome = t('league.outcome', { side: c.o === 1 ? c.sides[0] : c.sides[1] });
  const closer: Record<NonNullable<Crowd['closer']>, string> = { crowd: t('league.closerCrowd'), market: t('league.closerMarket'), even: t('league.closerEven') };
  return {
    id: c.market,
    title: c.title,
    count: t('league.crowdN', { n: c.n }),
    crowd: t('league.crowdP', { chance: pct(f, c.crowdP), side: c.sides[0] }),
    market: c.marketP === null ? null : t('league.marketP', { chance: pct(f, c.marketP) }),
    outcome,
    score: c.marketBrier === null ? t('league.crowdOnly', { crowd: scoreText(f, c.crowdBrier) }) : t('league.crowdScore', { crowd: scoreText(f, c.crowdBrier), market: scoreText(f, c.marketBrier) }),
    closer: c.closer ? closer[c.closer] : null,
  };
}

/** The page's view of the league; null while it is off. `closed` — the reader's place is outside the league. */
export async function leaguePage(locale: Locale, closed: boolean, env: Env = process.env, now: number = Date.now()): Promise<Readonly<{ view: LeagueView; words: LeagueWords }> | null> {
  const l = await leagueOf(env);
  if (!l) return null;
  const t = getT(locale, 'daily');
  const f = getFormat(locale);
  // A turn of reading the venue's settlements, never holding the page long: what it does not finish, a later view does.
  await Promise.race([readSome(l.league, l.read, l.witnesses, now).catch(() => null), new Promise((done) => setTimeout(done, READ_WAIT_MS))]);
  const [seen, board] = await Promise.all([
    liveListOf(l.league, l.read, now).then(
      (r) => r.value,
      () => null as readonly LiveMarket[] | null,
    ),
    boardOf(l.league, now).catch(() => null as LeagueBoard | null),
  ]);
  const markets = seen ? takingOf(seen, now) : null;
  // Every live market's due time, kept once in ten minutes (by the cron, or a view): the money league holds a wallet's buys to it.
  if (seen) await keepSeen(l.league, seen, now).catch(() => false);
  const when = (at: number) => f.date(at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC', timeZoneName: 'short' });
  const status = (s: string | null) => (s === 'sharp' ? t('league.statusSharp') : s === 'sound' ? t('league.statusSound') : s === 'fair' ? t('league.statusFair') : null);
  const view: LeagueView = {
    locale,
    intl: LOCALE_INFO[locale].intl,
    kicker: t('league.kicker'),
    title: t('league.title'),
    lead: t('league.lead'),
    openNow: t('league.openNow'),
    prize: l.prize ? { text: t('league.prize', { prize: l.prize.label }), url: l.prize.url, terms: t('league.prizeTerms') } : null,
    dailyHref: localePath(locale, DAILY_PATH),
    dailyLabel: t('league.back'),
    closed,
    markets: (markets ?? []).slice(0, OFFERED).map((m) => ({ market: m.market, title: m.title, sides: m.sides, due: t('league.due', { time: when(m.due) }), chance: m.chance, chanceText: pct(f, m.chance) })),
    marketsRead: markets !== null,
    free: (board?.free ?? []).map((r, i) => ({ place: i + 1, wallet: r.wallet, lead: beatText(f, r.beat), brier: scoreText(f, r.brier), market: r.marketBrier === null ? null : scoreText(f, r.marketBrier), n: r.n, status: null })),
    freeTitle: t('league.free'),
    freeLine: t('league.freeLine'),
    freeCount: t('league.players', { n: board?.freePlayers ?? 0 }),
    money: (board?.money ?? []).map((r, i) => ({ place: i + 1, wallet: r.wallet, lead: edgeText(f, r.edge), brier: null, market: null, n: r.n, status: status(r.status) })),
    moneyTitle: t('league.moneyTable'),
    moneyLine: t('league.moneyTableLine'),
    moneyCount: t('league.members', { n: board?.moneyMembers ?? 0 }),
    cols: { wallet: t('league.colWallet'), beat: t('league.colBeat'), edge: t('league.colEdge'), brier: t('league.colBrier'), market: t('league.colMarket'), markets: t('league.colMarkets'), status: t('league.colStatus') },
    noTable: t('league.noTable'),
    crowdTitle: t('league.crowd'),
    crowdLine: t('league.crowdLine'),
    crowd: (board?.crowd ?? []).map((c) => crowdView(c, t, f)),
    crowdSum: board?.crowdSum ? t('league.crowdSum', { n: board.crowdSum.markets, crowd: board.crowdSum.crowd, market: board.crowdSum.market }) : null,
    noCrowd: t('league.noCrowd'),
    pending: board && board.pending > 0 ? t('league.pendingAll', { n: board.pending }) : null,
    rulesTitle: t('league.rules'),
    rules: [t('league.rule1'), t('league.rule2'), t('league.rule3'), t('league.rule4'), t('league.rule5'), t('league.rule6'), t('league.rule7'), t('league.rule8')],
  };
  return { view, words: messagesOf(locale).daily.league };
}

/** The page's title and preview; in search only once it is on. */
export async function leagueMetadata(locale: Locale, env: Env = process.env): Promise<Metadata> {
  const t = getT(locale, 'daily');
  const title = `${t('league.title')} · RXN`;
  const on = (await leagueOf(env).catch(() => null)) !== null;
  return {
    title,
    description: t('league.description'),
    robots: on ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: localePath(locale, LEAGUE_PATH) },
    openGraph: { title, description: t('league.description'), url: localePath(locale, LEAGUE_PATH), siteName: 'RXN' },
  };
}
