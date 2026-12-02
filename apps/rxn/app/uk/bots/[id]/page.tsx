// Written by scripts/locales.mjs from app/(site)/bots/[id]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BotPage, botMetadata } from '@/components/arena/BotPage';
import { arenaBotsOn, arenaOf } from '@/lib/follow/arena';
import { fixturesOn } from '@/lib/follow/bots';
import { botPageOf } from '@/lib/follow/bot-page';
import { copyShareOf } from '@/lib/follow/config';
import { serverModeOf } from '@/lib/bots/server-mode';

// Drawn per request under the request's nonce (middleware.ts): the switch, the author's word and the bot's record are read here, its copy by the browser.
export const dynamic = 'force-dynamic';

type Props = Readonly<{ params: Promise<{ id: string }> }>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!arenaBotsOn()) return {};
  const reader = arenaOf();
  const listing = reader.bot((await params).id);
  return botMetadata('uk', listing, listing ? await reader.status(listing) : 'pending');
}

/**
 * rxn.gg/bots/<id>: a bot's record from its account's fills, checked against its account, and «Start a copy», behind its
 * own switch (`RXN_ARENA_BOTS`). Public only once its author signed for it; never signed, or taken down — a 404 that
 * hands the browser nothing of it (its author's way back is rxn.gg/bots/<id>/author).
 */
export default async function Page({ params }: Props) {
  if (!arenaBotsOn()) notFound();
  const page = await botPageOf(arenaOf(), (await params).id);
  if (!page) notFound();
  return <BotPage locale="uk" listing={page.listing} record={page.record} sample={fixturesOn(process.env)} shareBps={copyShareOf().bps} others={page.others} server={serverModeOf(process.env)} />;
}
