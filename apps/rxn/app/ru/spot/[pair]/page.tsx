// Written by scripts/locales.mjs from app/(site)/spot/[pair]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { spotMetadata, spotRoute } from '@/components/spot/SpotPage';

export const metadata: Metadata = spotMetadata('ru');

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, and the wallet by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/spot/<pair>: the spot's own page on the pair the address names (`/spot/HYPE`). */
export default async function Page({ params }: { params: Promise<{ pair: string }> }) {
  return spotRoute('ru', (await params).pair, undefined);
}
