import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { getT } from '@/i18n/server';
import { ARENA_PATH } from '@/lib/agents/arena-path';
import { wordsOfListing } from '@/lib/agents/format';
import { demoLeague } from '@/lib/agents/demo';
import { agentView, arenaView } from '@/lib/agents/view';
import { AGENT_ARENA } from '@/lib/network';
import { PAGES, pageMetadata } from '@/lib/site';
import { AgentPage } from './AgentPage';
import { Arena } from './Arena';

/** The address the arena takes, as an agent's: what rxn.gg/agents/arena is while the build has no arena. */
const ID = ARENA_PATH.split('/').pop()!;

/**
 * rxn.gg/agents/arena's head: the arena's in a build that has it (`RXN_ARENA`); otherwise the page of an agent
 * published at that address before the arena took it, as `/agents/<id>` writes it — or none.
 */
export async function arenaMetadata(locale: Locale): Promise<Metadata> {
  if (!AGENT_ARENA) {
    const t = getT(locale, 'agents');
    const view = await agentView(ID);
    if (!view) return { title: t('meta.missing'), robots: { index: false } };
    if (view.standing === 'removed') return { title: t('card.removedName'), robots: { index: false } };
    return pageMetadata({ path: localePath(locale, `/agents/${view.listing.id}`), title: t('meta.agentTitle', { name: view.listing.name }), description: t('meta.agentDescription', { pitch: wordsOfListing(view.listing, t, getT(locale, 'arena')).pitch }), updated: PAGES.agents.updated });
  }
  const t = getT(locale, 'arena');
  const url = localePath(locale, ARENA_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(ARENA_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t('metaTitle'), description: t('metaDescription'), locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
    twitter: { card: 'summary_large_image', title: t('metaTitle'), description: t('metaDescription') },
  };
}

/**
 * rxn.gg/agents/arena: the arena, read on the server for everyone — the board the last read left, and a read
 * after the page is sent when it is old (`after`). Without `RXN_ARENA` the address is any agent's, as on `main`.
 */
export async function ArenaPage({ locale }: { locale: Locale }) {
  if (!AGENT_ARENA) {
    const view = await agentView(ID);
    if (!view) notFound();
    return <AgentPage locale={locale} card={view} open={view.open} passport={view.passport} results={view.results} versions={view.versions} />;
  }
  const [view, demo] = await Promise.all([arenaView((task) => after(task)), demoLeague()]);
  // The arena's tabs only in a build with Versus, imported only then (the build's own flag, written out): without it,
  // none of their code or styles is in the arena's build.
  let tabs: ReactNode = null;
  if (process.env.NEXT_PUBLIC_RXN_VERSUS === 'on') {
    const { ArenaTabs } = await import('./ArenaTabs');
    tabs = <ArenaTabs locale={locale} here="agents" />;
  }
  return <Arena locale={locale} view={view} demo={demo} tabs={tabs} />;
}
