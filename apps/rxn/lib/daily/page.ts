/**
 * rxn.gg/daily on the server: the day for everyone — the question, how many answered so far, yesterday's crowd
 * against the settle, the board of the longest streaks — written in the page's language, and the raw words the card says
 * in the browser (the `daily` dictionary stays on the server: `i18n/messages/index.ts` `browserMessages`). Nothing here
 * while Daily Call is off: the page is the site's 404.
 *
 * Server only.
 */

import type { Metadata } from 'next';
import { addDays, shareOf, type DayResult, type Question } from '../../engine/daily-call.ts';
import { localePath, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { getFormat, getT } from '../../i18n/server.ts';
import { messagesOf, type Messages } from '../../i18n/messages/index.ts';
import { dayView } from './http.ts';
import { answersShown, boardShown } from './floor.ts';
import { sourceKindOf } from './flag.ts';
import { midNow, sourceOf } from './source.ts';
import { dailyOf } from './wire.ts';
import { leagueServed } from './league/wire.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const DAILY_PATH = '/daily';

/** The raw words of the card, each `{name}` filled in the browser (`i18n/icu.ts`). */
export type CardWords = Messages['daily'];

export type CrowdView = Readonly<{
  title: string;
  /** «BTC at 00:00 UTC: $91,188.00», the outcome's side, or the void. */
  settle: string;
  people: string;
  /** «62% said higher». */
  said: string | null;
  /** «48% were right». */
  right: string | null;
  /** The same among wallets and Telegram only, so a crowd of guests cannot move it. */
  signed: string | null;
}>;

export type PageView = Readonly<{
  locale: Locale;
  intl: string;
  kicker: string;
  title: string;
  question: Question | null;
  /** The question in words. */
  asks: string;
  line: string | null;
  /** «BTC now: $91,234.50», read as the page is drawn; null when the venue did not answer. */
  now: string | null;
  /**
   * The fact of the market said where today's count stands while the count is under its floor (`floor.ts`): «BTC at
   * 00:00 UTC: $91,188.00», yesterday's settle — the price today opened at. Null when yesterday's crowd card already
   * says it, or when today or yesterday asked no price.
   */
  opened: string | null;
  open: boolean;
  closes: number;
  count: number;
  settles: string;
  /** Yesterday's crowd, only from its floor of answers up (`floor.ts`): under it the card is not drawn. */
  crowd: CrowdView | null;
  /** The board of streaks, only from its floor of wallets up (`floor.ts`): under it, empty and not drawn. */
  board: readonly Readonly<{ wallet: string; days: string }>[];
  boardTitle: string;
  boardLine: string;
  rulesTitle: string;
  rules: readonly string[];
  /** «Also in RXN’s Telegram bot» — only where the bot can ask the site: its key is set (`RXN_DAILY_BOT_KEY`). */
  telegram: string | null;
  /** A friend's invitation in the address (`?pair=<code>`). */
  pair: string | null;
  /** The forecasters' league, one line under the day, only where its page answers. */
  league: Readonly<{ href: string; label: string; line: string }> | null;
}>;

function crowdOf(r: DayResult, t: ReturnType<typeof getT<'daily'>>, f: ReturnType<typeof getFormat>, bot: boolean): CrowdView {
  const pct = (part: number, total: number) => {
    const s = shareOf(part, total);
    return s === null ? null : f.percent(s, { maximumFractionDigits: 0 });
  };
  const judged = (c: DayResult['all']) => c.hits + c.misses;
  const settle =
    r.settle.kind === 'price'
      ? t('settledAt', { price: f.usd(r.settle.price, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })
      : r.settle.won === 'void'
        ? t('voided')
        : t('settledOutcome', { side: r.question.kind === 'outcome' ? r.question.sides[r.settle.won === 'yes' ? 0 : 1] : r.settle.won });
  const said = r.question.kind === 'price' ? pct(r.all.picks.higher, r.all.total) : pct(r.all.picks.yes, r.all.total);
  const right = pct(r.all.hits, judged(r.all));
  const signedRight = pct(r.signed.hits, judged(r.signed));
  return {
    title: t('crowd'),
    settle,
    people: t('people', { n: r.all.total }),
    said: said === null ? null : r.question.kind === 'price' ? t('saidHigher', { share: said }) : t('saidYes', { share: said }),
    right: right === null ? null : t('right', { share: right }),
    // Telegram is named only where RXN's bot answers Daily Call (its key set): else the signed are wallets alone.
    signed: signedRight === null ? null : t(bot ? 'signedOnly' : 'signedWallets', { right: t('right', { share: signedRight }) }),
  };
}

export async function dailyPage(locale: Locale, query: Readonly<Record<string, string | string[] | undefined>>, env: Env = process.env, now: number = Date.now()): Promise<Readonly<{ view: PageView; words: CardWords }> | null> {
  const daily = dailyOf(env);
  if (!daily) return null;
  const source = sourceOf(sourceKindOf(env), daily.read);
  const t = getT(locale, 'daily');
  const f = getFormat(locale);
  const [day, price] = await Promise.all([dayView(daily.store, source, now), midNow(daily.read, 'BTC').catch(() => null)]);
  const q = day.question;
  const usd = (n: number) => f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const crowd = day.last && answersShown(day.last.all.total) ? crowdOf(day.last, t, f, Boolean(env.RXN_DAILY_BOT_KEY?.trim())) : null;
  // Today's count under its floor gives way to the price today opened at: yesterday's settle, when both days ask a price
  // and the crowd card does not say it already.
  const last = day.last;
  const opened = !crowd && q?.kind === 'price' && last?.day === addDays(day.today, -1) && last.question.kind === 'price' && last.settle.kind === 'price' ? t('settledAt', { price: usd(last.settle.price) }) : null;
  const pair = typeof query.pair === 'string' && /^[A-Za-z0-9_-]{12}$/.test(query.pair) ? query.pair : null;
  const view: PageView = {
    locale,
    intl: LOCALE_INFO[locale].intl,
    kicker: t('kicker'),
    title: t('title'),
    question: q,
    asks: q?.kind === 'outcome' ? q.title : t('price', { coin: q?.kind === 'price' ? q.coin : 'BTC' }),
    line: q?.kind === 'outcome' ? t('outcomeLine') : null,
    now: q?.kind !== 'outcome' && price !== null ? t('now', { coin: 'BTC', price: usd(price) }) : null,
    opened,
    open: day.phase === 'open',
    closes: day.closes,
    count: day.count,
    settles: q?.kind === 'outcome' ? t('settlesOutcome') : t('settles'),
    crowd,
    board: boardShown(day.board.length) ? day.board.map((r) => ({ wallet: r.wallet, days: t('days', { n: r.current }) })) : [],
    boardTitle: t('board'),
    boardLine: t('boardLine'),
    rulesTitle: t('rules'),
    rules: [t('rule1'), t('rule2'), t('rule3'), t('rule4'), t('rule5')],
    telegram: env.RXN_DAILY_BOT_KEY?.trim() ? t('telegram') : null,
    pair,
    league: !leagueServed(env) ? null : { href: localePath(locale, `${DAILY_PATH}/league`), label: t('league.open'), line: t('league.openLine') },
  };
  return { view, words: messagesOf(locale).daily };
}

/** The page's title and preview; in search only once it is on. */
export function dailyMetadata(locale: Locale, env: Env = process.env): Metadata {
  const t = getT(locale, 'daily');
  const title = `${t('kicker')} · ${t('title')}`;
  return {
    title,
    description: t('description'),
    robots: dailyOf(env) ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: localePath(locale, DAILY_PATH) },
    openGraph: { title, description: t('description'), url: localePath(locale, DAILY_PATH), siteName: 'RXN' },
  };
}
