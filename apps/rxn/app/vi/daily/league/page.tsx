// Written by scripts/locales.mjs from app/(site)/daily/league/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { League } from '@/components/daily/League';
import { placeOpen } from '@/lib/daily/league/http';
import { leagueMetadata, leaguePage } from '@/lib/daily/league/page';

// rxn.gg/daily/league: the forecasters' league — a chance named on a live market, scored by Brier once the
// venue settles it; the free and the money league; RXN's crowd against the market. Drawn per request under the
// request's nonce (lib/daily/league/page.ts). While RXN_FORECAST_LEAGUE is not on, the site's 404.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Promise<Metadata> {
  return leagueMetadata('vi');
}

export default async function Page() {
  const page = await leaguePage('vi', !placeOpen(await headers(), Boolean(process.env.VERCEL)));
  if (!page) notFound();
  return <League view={page.view} words={page.words} locale="vi" />;
}
