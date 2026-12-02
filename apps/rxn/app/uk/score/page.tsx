// Written by scripts/locales.mjs from app/(site)/score/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ScoreSearch } from '@/components/score/ScoreSearch';
import { localePath } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { addressOf } from '@/engine/discipline';
import { TRADER_SCORE } from '@/lib/network';
import { ADDRESS_PARAM, SCORE_PATH, scorePath } from '@/lib/score/paths';

// rxn.gg/score: paste any Hyperliquid address, see how its trader handles risk. Without RXN_TRADER_SCORE the
// address is a 404, as on main. The field works without a script: `?address=` sends the browser to the address's page.
export const dynamic = 'force-dynamic';

const t = getT('uk', 'score');

type Props = Readonly<{ searchParams: Promise<Record<string, string | string[] | undefined>> }>;

export function generateMetadata(): Metadata {
  if (!TRADER_SCORE) return { title: t('missing'), robots: { index: false } };
  return { title: t('metaTitle'), description: t('metaDescription'), alternates: { canonical: localePath('uk', SCORE_PATH) }, robots: { index: false } };
}

export default async function Page({ searchParams }: Props) {
  if (!TRADER_SCORE) notFound();
  const raw = (await searchParams)[ADDRESS_PARAM];
  const said = typeof raw === 'string' ? raw : null;
  const address = addressOf(said);
  if (address) redirect(localePath('uk', scorePath(address)));
  return <ScoreSearch locale="uk" bad={said !== null} value={said ?? ''} />;
}
