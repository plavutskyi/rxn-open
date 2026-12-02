// Written by scripts/locales.mjs from app/(site)/c/[code]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { Community } from '@/components/competitions/Community';
import { CupLanding } from '@/components/cup/CupLanding';
import { communityMetadata, communityView } from '@/lib/competitions/page';
import { cupLanding, cupLandingMetadata } from '@/lib/cup/page';

// rxn.gg/c/<code>: a community's competition, drawn per request under the request's nonce (middleware.ts) — its
// table is read on the server from Hyperliquid's public data, kept in the store a few minutes (lib/competitions/read.ts).
// While the competition is a team of the Community Cup (RXN_CUP), the cup's landing for that team instead — drawn
// from the cup as last read whole (lib/cup/read.ts); a store that does not answer leaves the plain competition's page.
// While RXN_COMPETITIONS is not open, or the code names none, the site's 404.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = (await params).code;
  return (await cupLandingMetadata(code, 'ru').catch(() => null)) ?? communityMetadata(code, 'ru');
}

/** A refresh of the table that outlasts this wait finishes after the answer, for the next reader. */
const waitFor = (work: Promise<unknown>) => {
  after(() => work.catch(() => {}));
  return Promise.race([work, new Promise((done) => setTimeout(done, 3_500))]);
};

export default async function Page({ params }: Props) {
  const code = (await params).code;
  const cup = await cupLanding(code, 'ru', waitFor).catch(() => null);
  if (cup) return <CupLanding view={cup} locale="ru" />;
  const page = await communityView(code, 'ru', waitFor);
  if (!page) notFound();
  return <Community view={page.view} words={page.words} locale="ru" />;
}
