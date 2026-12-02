import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { dayOf } from '@/lib/agents/format';
import { VERSUS_ON } from '@/lib/network';
import { SITE } from '@/lib/site';
import { versusBoard, versusPrize } from '@/lib/versus/http';
import { cardPathOf, versusPageOf, VERSUS_PATH, weekAsked, weekPathOf } from '@/lib/versus/page';
import { Versus } from './Versus';

/**
 * rxn.gg/agents/arena/versus's head: its title, and the week's card as the picture X and Telegram show. Only in
 * a build with Versus (`RXN_VERSUS`), through `VersusPage.tsx`; without it the address is the site's 404. A week before
 * this one is never indexed.
 */
export async function versusViewMetadata(locale: Locale, week?: string): Promise<Metadata> {
  if (!VERSUS_ON) return { robots: { index: false } };
  const t = getT(locale, 'versus');
  const now = Date.now();
  const asked = weekAsked(week, now);
  const url = localePath(locale, weekPathOf(asked, now));
  // The card at rxn.gg's own address: X and Telegram read the picture by its whole link.
  const image = { url: `${SITE}${cardPathOf(asked)}`, width: 1200, height: 630, alt: t('share.alt', { from: dayOf(asked.from, getFormat(locale)) }) };
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: { canonical: localePath(locale, VERSUS_PATH) },
    ...(url === localePath(locale, VERSUS_PATH) ? {} : { robots: { index: false } }),
    openGraph: { type: 'website', url, siteName: 'RXN', title: t('metaTitle'), description: t('metaDescription'), locale: LOCALE_INFO[locale].og, images: [image], ...(others.length ? { alternateLocale: others } : {}) },
    twitter: { card: 'summary_large_image', title: t('metaTitle'), description: t('metaDescription'), images: [image] },
  };
}

/** rxn.gg/agents/arena/versus: the week asked for (`?week=`, this one by default), its board and its prize read on the server. */
export async function VersusView({ locale, week }: { locale: Locale; week?: string }) {
  if (!VERSUS_ON) notFound();
  const now = Date.now();
  const asked = weekAsked(week, now);
  const board = await versusBoard(asked, now);
  const prize = await versusPrize(asked, board, now);
  return <Versus locale={locale} page={versusPageOf(asked, board, now, prize)} now={now} />;
}
