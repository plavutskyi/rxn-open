// Written by scripts/locales.mjs from app/(site)/elysium/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ElysiumPage, elysiumMetadata } from '@/components/elysium/ElysiumPage';
import { elysiumHubOn, tabOf } from '@/lib/elysium/switch';

export const metadata: Metadata = elysiumMetadata('id');

// Drawn per request: the section's switch is the deployment's, read on each request, and the wallet is read by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/elysium: Elysium's own section, behind its own switch (`RXN_ELYSIUM_HUB`), off by default. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!elysiumHubOn(process.env)) notFound();
  const query = await searchParams;
  const token = typeof query.token === 'string' ? query.token : null;
  /* A link to one token (the radar's event, `?token=`) opens its checked swap. */
  return <ElysiumPage locale="id" tab={query.tab === undefined && token ? 'swap' : tabOf(query.tab)} token={token} />;
}
