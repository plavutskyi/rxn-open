// Written by scripts/locales.mjs from app/(site)/score/[address]/t/[trade]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReceiptPage } from '@/components/score/ReceiptPage';
import { localePath } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { receiptFor } from '@/lib/score/serve';
import { receiptCardPath, receiptPath, shortAddress } from '@/lib/score/paths';
import { requestFacts } from '@/lib/score/request';

// rxn.gg/score/<address>/t/<trade>: the receipt of one closed trade, from its fills — the result after fees and
// funding, the stop, the deepest point against the entry, each fill with its proof. Without RXN_TRADER_SCORE it is a 404.
export const dynamic = 'force-dynamic';

type Props = Readonly<{ params: Promise<{ address: string; trade: string }> }>;

const t = getT('uk', 'score');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address, trade } = await params;
  const answer = await receiptFor(address, trade);
  const r = answer?.ok ? answer.value : null;
  if (!answer || !r) return { title: t('missing'), robots: { index: false } };
  const who = shortAddress(r.address);
  const title = t('receiptTitle', { coin: r.coin, side: t(r.side === 'long' ? 'trades.long' : 'trades.short'), who });
  const description = t('receiptDescription');
  const image = { url: receiptCardPath(r.address, r.key), width: 1200, height: 630, alt: title };
  return { title, description, alternates: { canonical: localePath('uk', receiptPath(r.address, r.key)) }, robots: { index: false }, openGraph: { type: 'website', title, description, images: [image] }, twitter: { card: 'summary_large_image', title, description, images: [image] } };
}

export default async function Page({ params }: Props) {
  const { address, trade } = await params;
  const answer = await receiptFor(address, trade);
  if (!answer) notFound();
  const { site, codeOnX } = await requestFacts();
  return <ReceiptPage locale="uk" address={address.toLowerCase()} tradeKey={trade} answer={answer} site={site} codeOnX={codeOnX} />;
}
