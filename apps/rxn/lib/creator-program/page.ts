/**
 * rxn.gg/creators on the server: the creator programme in the page's language — who can be a creator, what
 * they get, the three steps, the rules, where it does not run — and one button to the partner cabinet, where the
 * application is signed. The partner programme's own terms come from `lib/partners/rules.ts`, never typed twice.
 * Nothing while the programme is off: the page is the site's 404.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { localePath, type Locale } from '../../i18n/config.ts';
import { getFormat, getT } from '../../i18n/server.ts';
import { closedPlaces, punctuationOf } from '../giveaway/page.ts';
import { PARTNER, termMonthsOf } from '../partners/rules.ts';
import { bountyOf, creatorStoreOf } from './wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const CREATORS_PATH = '/creators';
/** Where the application is: the partner cabinet, at its creator row. */
export const CABINET_PATH = '/referrals';

export type CreatorPageView = Readonly<{
  kicker: string;
  title: string;
  lead: string;
  apply: string;
  applyHref: string;
  applyLine: string;
  who: Readonly<{ title: string; lines: readonly string[] }>;
  get: Readonly<{ title: string; lines: readonly string[] }>;
  steps: Readonly<{ title: string; list: readonly Readonly<{ title: string; line: string }>[] }>;
  rules: Readonly<{ title: string; lines: readonly string[] }>;
  closed: Readonly<{ title: string; line: string; places: readonly string[]; law: string; link: string; href: string; /** Between the words and the link, and after it: none and «。» in Chinese and Japanese. */ gap: string; end: string }>;
  fine: string;
}>;

export function creatorPage(locale: Locale, env: Env = process.env): CreatorPageView | null {
  if (!creatorStoreOf(env)) return null;
  const t = getT(locale, 'creatorProgram');
  const f = getFormat(locale);
  const bounty = bountyOf(env);
  return {
    kicker: t('kicker'),
    title: t('title'),
    lead: t('lead'),
    apply: t('apply'),
    applyHref: `${localePath(locale, CABINET_PATH)}#creator`,
    applyLine: t('applyLine'),
    who: { title: t('who.title'), lines: [t('who.own'), t('who.age'), t('who.honest')] },
    get: {
      title: t('get.title'),
      lines: [
        bounty === null ? t('get.perTraderSoon') : t('get.perTrader', { amount: f.usd(bounty / 1_000_000, { maximumFractionDigits: 2 }) }),
        t('get.share', { share: f.percent(PARTNER.shareBps / 10_000), months: termMonthsOf(env) }),
        t('get.never'),
      ],
    },
    steps: {
      title: t('steps.title'),
      list: [
        { title: t('steps.link'), line: t('steps.linkLine') },
        { title: t('steps.apply'), line: t('steps.applyLine') },
        { title: t('steps.agree'), line: t('steps.agreeLine') },
      ],
    },
    rules: { title: t('rules.title'), lines: [t('rules.label'), t('rules.euAu'), t('rules.own'), t('rules.honest'), t('rules.fake'), t('rules.self')] },
    closed: { title: t('closed.title'), line: t('closed.line'), places: closedPlaces(locale, t('closed.ukraine')), law: t('closed.law'), link: t('closed.link'), href: localePath(locale, '/restricted'), ...punctuationOf(locale) },
    fine: t('fine'),
  };
}

export function creatorMetadata(locale: Locale, env: Env = process.env): Metadata {
  const t = getT(locale, 'creatorProgram');
  const title = `${t('kicker')} · RXN`;
  return {
    title,
    description: t('description'),
    robots: creatorStoreOf(env) ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: localePath(locale, CREATORS_PATH) },
    openGraph: { title, description: t('description'), url: localePath(locale, CREATORS_PATH), siteName: 'RXN' },
  };
}
