// Written by scripts/locales.mjs from app/(site)/spot/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { spotMetadata, spotRoute } from '@/components/spot/SpotPage';

export const metadata: Metadata = spotMetadata('pt');

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, and the wallet by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/spot: the spot's own page, behind its server switch (`RXN_SPOT_PAGE`); the pair in `?market=`. */
export default async function Page({ searchParams }: { searchParams: Promise<{ market?: string | string[] }> }) {
  return spotRoute('pt', null, (await searchParams).market);
}
