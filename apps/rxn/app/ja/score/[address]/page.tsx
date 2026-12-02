// Written by scripts/locales.mjs from app/(site)/score/[address]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ScorePage } from '@/components/score/ScorePage';
import { localePath } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { monthOf } from '@/engine/discipline';
import { askedMonth, scoreFor, scoreNow } from '@/lib/score/serve';
import { MONTH_PARAM, scoreCardPath, scorePath, shortAddress } from '@/lib/score/paths';
import { requestFacts } from '@/lib/score/request';

// rxn.gg/score/<address>: the share of closed trades whose stop stood from the opening, the deepest drawdown,
// the liquidations, the trades and their period — of any Hyperliquid address, all fills read or one month. Read on each
// request from public answers, kept a few minutes. Without RXN_TRADER_SCORE the address is a 404, as on main.
export const dynamic = 'force-dynamic';

type Props = Readonly<{ params: Promise<{ address: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }>;

const t = getT('ja', 'score');

async function askOf(props: Props) {
  const { address } = await props.params;
  const month = (await props.searchParams)[MONTH_PARAM];
  return { address, month: typeof month === 'string' ? month : null };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const ask = await askOf(props);
  const answer = await scoreFor(ask.address, ask.month);
  if (!answer) return { title: t('missing'), robots: { index: false } };
  const address = ask.address.toLowerCase();
  const month = askedMonth(ask.month, scoreNow());
  const who = shortAddress(address);
  const title = t('addressTitle', { who });
  const description = t('addressDescription', { who, n: answer.ok ? answer.value.trades : 0 });
  const image = { url: scoreCardPath(address, month), width: 1200, height: 630, alt: title };
  return { title, description, alternates: { canonical: localePath('ja', scorePath(address, month)) }, robots: { index: false }, openGraph: { type: 'website', title, description, images: [image] }, twitter: { card: 'summary_large_image', title, description, images: [image] } };
}

export default async function Page(props: Props) {
  const ask = await askOf(props);
  const answer = await scoreFor(ask.address, ask.month);
  if (!answer) notFound();
  const { site, codeOnX } = await requestFacts();
  const now = scoreNow();
  return <ScorePage locale="ja" address={ask.address.toLowerCase()} answer={answer} month={askedMonth(ask.month, now)} thisMonth={monthOf(now)} site={site} codeOnX={codeOnX} />;
}
