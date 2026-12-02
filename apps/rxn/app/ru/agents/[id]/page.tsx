// Written by scripts/locales.mjs from app/(site)/agents/[id]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AgentPage } from '@/components/agents/AgentPage';
import { localePath } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { wordsOfListing } from '@/lib/agents/format';
import { demoLeague, goneOf, replayOf } from '@/lib/agents/demo';
import { agents2On } from '@/lib/agents/switch';
import { agentView } from '@/lib/agents/view';
import { PAGES, pageMetadata } from '@/lib/site';

// rxn.gg/agents/<id>: one agent's page, written from its listing, its record and its passport on each request.
export const dynamic = 'force-dynamic';

type Props = Readonly<{ params: Promise<{ id: string }> }>;

const t = getT('ru', 'agents');
const plan = getT('ru', 'arena');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = await agentView((await params).id);
  if (!view) return { title: t('meta.missing'), robots: { index: false } };
  const { listing } = view;
  // One RXN took down keeps its page and its record, never its words — not even in the title.
  if (view.standing === 'removed') return { title: t('card.removedName'), robots: { index: false } };
  return pageMetadata({ path: localePath('ru', `/agents/${listing.id}`), title: t('meta.agentTitle', { name: listing.name }), description: t('meta.agentDescription', { pitch: wordsOfListing(listing, t, plan).pitch }), updated: PAGES.agents.updated });
}

export default async function Page({ params }: Props) {
  const [view, demo] = await Promise.all([agentView((await params).id), demoLeague()]);
  if (!view) notFound();
  // Its replay in the Demo league, only in a build with the arena and only for RXN's own.
  const replay = view.listing.creator === null ? replayOf(demo, view.listing.id) : null;
  const gone = view.listing.creator === null && goneOf(demo, view.listing.id);
  // With the new agents page (its switch read now — `RXN_AGENTS2`): the agent's own page to match it.
  if (agents2On()) {
    const { AgentProfile } = await import('@/components/agents/AgentProfile');
    return <AgentProfile locale="ru" card={view} open={view.open} passport={view.passport} results={view.results} versions={view.versions} replay={replay} gone={gone} weeks={view.weeks} />;
  }
  return <AgentPage locale="ru" card={view} open={view.open} passport={view.passport} results={view.results} versions={view.versions} replay={replay} gone={gone} />;
}
