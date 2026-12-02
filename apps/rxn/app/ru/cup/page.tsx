// Written by scripts/locales.mjs from app/(site)/cup/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { CupPage } from '@/components/cup/CupPage';
import { CupPoolPage } from '@/components/cup-pool/CupPool';
import { CUP_PATH } from '@/lib/cup/flag';
import { cupMetadata, cupPage } from '@/lib/cup/page';
import { cupPoolOn } from '@/lib/cup-pool/flag';
import { cupPoolMetadata, cupPoolPage } from '@/lib/cup-pool/page';

// rxn.gg/cup: the RXN Cup while RXN_CUP_POOL is on — volume through RXN opens a prize pool paid only from the
// fees RXN earned; the board is the one its clock last drew from the joined wallets' fills (lib/cup-pool/cron.ts). Else
// the Community Cup's table of teams, while RXN_CUP is on and the organizer's plan is set; else the site's 404.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return cupPoolOn(process.env) ? cupPoolMetadata('ru') : cupMetadata('ru', CUP_PATH);
}

/** A refresh that outlasts this wait finishes after the answer, for the next reader. */
const waitFor = (work: Promise<unknown>) => {
  after(() => work.catch(() => {}));
  return Promise.race([work, new Promise((done) => setTimeout(done, 3_500))]);
};

export default async function Page() {
  if (cupPoolOn(process.env)) {
    const pool = await cupPoolPage(null);
    if (!pool) notFound();
    return <CupPoolPage {...pool} locale="ru" />;
  }
  const view = await cupPage('ru', waitFor);
  if (!view) notFound();
  return <CupPage view={view} locale="ru" />;
}
