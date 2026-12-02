// Written by scripts/locales.mjs from app/(site)/giveaway/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Giveaway } from '@/components/giveaway/Giveaway';
import { giveawayMetadata, giveawayPage } from '@/lib/giveaway/page';

// rxn.gg/giveaway: the monthly giveaway on X — how to enter, the round on now, the draw anyone can check, the
// past winners and their protocol. Drawn per request under the request's nonce from the store (lib/giveaway/page.ts).
// While RXN_GIVEAWAY is not on, the site's 404.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Promise<Metadata> {
  return giveawayMetadata('es');
}

export default async function Page() {
  const view = await giveawayPage('es');
  if (!view) notFound();
  return <Giveaway view={view} />;
}
