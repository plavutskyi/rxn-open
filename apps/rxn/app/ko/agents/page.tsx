// Written by scripts/locales.mjs from app/(site)/agents/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Agents } from '@/components/agents/Agents';
import { localizedMetadata } from '@/i18n/meta';
import { connectOpen } from '@/lib/agents/connect';
import { demoLeague } from '@/lib/agents/demo';
import { tabOf } from '@/lib/agents/hub';
import { agents2On } from '@/lib/agents/switch';
import { arenaBand, marketView } from '@/lib/agents/view';

// rxn.gg/agents: drawn per request under the request's nonce (middleware.ts) — the shelf and its records are this
// deployment's store and the weekly statements, read on the server.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = localizedMetadata('agents', 'ko');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : undefined);

export default async function Page({ searchParams }: Props) {
  // The agents page apart from bots, behind its own switch read now (`RXN_AGENTS2`): its tab from `?tab=`.
  if (agents2On()) {
    const { AgentsHub } = await import('@/components/agents/Hub');
    const asked = await searchParams;
    return <AgentsHub locale="ko" tab={tabOf(one(asked.tab))} week={one(asked.week)} />;
  }
  const [{ open, cards, withdrawn, up, down }, demo] = await Promise.all([marketView(), demoLeague()]);
  // The arena, in a build that has it: a line to it — its season's day only once RXN's season is open — and
  // the Demo league's replay on RXN's own cards.
  return <Agents locale="ko" open={open} cards={cards} withdrawn={withdrawn} up={up} down={down} connect={connectOpen()} arena={arenaBand(Date.now())} demo={demo} />;
}
