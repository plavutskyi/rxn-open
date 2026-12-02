// Written by scripts/locales.mjs from app/(site)/daily/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Daily } from '@/components/daily/Daily';
import { dailyMetadata, dailyPage } from '@/lib/daily/page';

// rxn.gg/daily: Daily Call — one question a day for everyone, the streak, two who keep one together. Drawn per
// request under the request's nonce: the day's question, its count and yesterday's settle come from the store and
// Hyperliquid's public data (lib/daily/page.ts). While RXN_DAILY_CALL is not on, the site's 404.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return dailyMetadata('vi');
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  const page = await dailyPage('vi', await searchParams);
  if (!page) notFound();
  return <Daily view={page.view} words={page.words} locale="vi" />;
}
