/**
 * rxn.gg/rewards/league on the server: the rules for everyone — the tiers, the gates, the Challenge — and the
 * raw words the page says in the browser (the `league` dictionary stays on the server: `i18n/messages/index.ts`
 * `browserMessages`). A person's own places are the browser's to ask (`client.ts`): nothing of anyone's is drawn here and
 * nothing is read from Hyperliquid. Nothing here while leagues are off: the page is the site's 404. A prize is named only
 * on a day it is set for (`prize.ts`), in the setting's own words.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { CHALLENGE, LEAGUE, TIERS, type Tier } from '../../engine/league.ts';
import { YOUNG_DAYS } from '../../engine/missions.ts';
import { localePath, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { getT } from '../../i18n/server.ts';
import { messagesOf, type Messages } from '../../i18n/messages/index.ts';
import { MISSIONS_PATH } from '../missions/page.ts';
import { missionsStoreOf } from '../missions/wire.ts';
import { LEAGUE_PATH, TERMINAL } from '../places.ts';
import { leaguesModeOf } from './flag.ts';
import { prizeToday, type PrizeLeague } from './prize.ts';
import { redisLeagueStoreOf } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export { LEAGUE_PATH };

/**
 * Whether this deployment serves the page: on with the project's Redis, or the fixtures on a machine of one's own. On
 * without Redis the doors stay shut, and so does the page. The Rewards page and its menu read the same.
 */
export function leagueServed(env: Env = process.env): boolean {
  const mode = leaguesModeOf(env);
  return mode === 'fixtures' || (mode === 'on' && redisLeagueStoreOf(env) !== null);
}

export type LeagueWords = Messages['league'];

export type PageView = Readonly<{
  locale: Locale;
  intl: string;
  tiers: readonly Tier[];
  rules: Readonly<{ groupSize: number; up: number; down: number; minActiveDays: number; maxDrawdown: number; youngDays: number }>;
  challenge: Readonly<{ base: number; target: number; dayLimit: number; minDays: number; topShare: number }>;
  /** Practice in the terminal, and missions while they are on. */
  practice: string;
  missions: string | null;
  /** Today's prize as it was set, for its league; null — none today, and the page says nothing of one. */
  prize: Readonly<{ day: string; league: PrizeLeague; text: string }> | null;
}>;

export function leaguePage(locale: Locale, env: Env = process.env, now: number = Date.now()): Readonly<{ view: PageView; words: LeagueWords }> | null {
  if (!leagueServed(env)) return null;
  const at = (path: string) => localePath(locale, path);
  const view: PageView = {
    locale,
    intl: LOCALE_INFO[locale].intl,
    tiers: TIERS,
    rules: { groupSize: LEAGUE.groupSize, up: LEAGUE.up, down: LEAGUE.down, minActiveDays: LEAGUE.minActiveDays, maxDrawdown: LEAGUE.maxDrawdown, youngDays: YOUNG_DAYS },
    challenge: { base: CHALLENGE.base, target: CHALLENGE.target, dayLimit: CHALLENGE.dayLimit, minDays: CHALLENGE.minDays, topShare: CHALLENGE.topShare },
    practice: at(`${TERMINAL}?practice=1`),
    missions: missionsStoreOf(env) ? at(MISSIONS_PATH) : null,
    prize: prizeToday(env, now, locale),
  };
  return { view, words: messagesOf(locale).league };
}

/** The page's title and preview; in search only once it is on. */
export function leagueMetadata(locale: Locale, env: Env = process.env): Metadata {
  const t = getT(locale, 'league');
  const title = `${t('kicker')} · ${t('title')}`;
  return {
    title,
    description: t('description'),
    robots: leaguesModeOf(env) === 'on' ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: localePath(locale, LEAGUE_PATH) },
    openGraph: { title, description: t('description'), url: localePath(locale, LEAGUE_PATH), siteName: 'RXN' },
  };
}
