// Written by scripts/locales.mjs from app/(site)/bots/[id]/author/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthorPage, authorMetadata } from '@/components/arena/AuthorPage';
import { arenaBotsOn } from '@/lib/follow/arena';
import { isBotId } from '@/lib/follow/bot-path';

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the author's words by the browser.
export const dynamic = 'force-dynamic';

type Props = Readonly<{ params: Promise<{ id: string }> }>;

export async function generateMetadata(): Promise<Metadata> {
  return arenaBotsOn() ? authorMetadata('vi') : {};
}

/**
 * rxn.gg/bots/<id>/author: the author's door to their bot's page, whatever it stands at — the same for every id, listed
 * or not, so it says nothing of any listing; the server hands the words to sign only to the author's own wallet.
 */
export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!arenaBotsOn() || !isBotId(id)) notFound();
  return <AuthorPage locale="vi" id={id} />;
}
