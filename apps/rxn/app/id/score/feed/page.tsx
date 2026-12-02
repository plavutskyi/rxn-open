// Written by scripts/locales.mjs from app/(site)/score/feed/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FeedPage } from '@/components/score/FeedPage';
import { localePath } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { HONEST_FEED } from '@/lib/network';
import { feedFor } from '@/lib/score/feed-http';
import { FEED_PATH } from '@/lib/score/paths';

// rxn.gg/score/feed: closed trades of people who signed to show them, each with its stop and its drawdown,
// each leading to its receipt. Read from the feed's own store on each request — never from Hyperliquid, never cached,
// so a person who hides their trades is gone at once. Without RXN_HONEST_FEED (and RXN_TRADER_SCORE) a 404, as on main.
export const dynamic = 'force-dynamic';

const t = getT('id', 'score');

export function generateMetadata(): Metadata {
  if (!HONEST_FEED) return { title: t('missing'), robots: { index: false } };
  return { title: t('feed.metaTitle'), description: t('feed.metaDescription'), alternates: { canonical: localePath('id', FEED_PATH) }, robots: { index: false } };
}

export default async function Page() {
  const view = await feedFor();
  if (!view) notFound();
  return <FeedPage locale="id" view={view} />;
}
