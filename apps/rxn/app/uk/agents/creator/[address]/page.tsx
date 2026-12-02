// Written by scripts/locales.mjs from app/(site)/agents/creator/[address]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CreatorPage } from '@/components/agents/CreatorPage';
import { localePath } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { creatorAddressOf, creatorPath } from '@/lib/agents/creator';
import { creatorOf } from '@/lib/agents/format';
import { creatorView } from '@/lib/agents/view';
import { CREATORS } from '@/lib/network';
import { PAGES, pageMetadata } from '@/lib/site';

// rxn.gg/agents/creator/<address>: a creator's agents, the versions of their code, their runs and what they
// earned, written on each request. Without RXN_CREATORS the address is a 404, as on main.
export const dynamic = 'force-dynamic';

type Props = Readonly<{ params: Promise<{ address: string }> }>;

const t = getT('uk', 'creators');

async function viewOf(params: Props['params']) {
  const address = creatorAddressOf((await params).address);
  return CREATORS && address ? creatorView(address) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = await viewOf(params);
  if (!view) return { title: t('missing'), robots: { index: false } };
  const who = creatorOf(view.address);
  return pageMetadata({ path: localePath('uk', creatorPath(view.address)), title: t('metaTitle', { who }), description: t('metaDescription', { n: view.agents.length, who }), updated: PAGES.agents.updated });
}

export default async function Page({ params }: Props) {
  const view = await viewOf(params);
  if (!view) notFound();
  return <CreatorPage locale="uk" view={view} />;
}
