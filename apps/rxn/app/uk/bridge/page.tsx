// Written by scripts/locales.mjs from app/(site)/bridge/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BridgePage, bridgeMetadata } from '@/components/bridge/BridgePage';
import { BRIDGE } from '@/lib/network';

export const metadata: Metadata = bridgeMetadata('uk');

// Drawn per request under the request's nonce (middleware.ts), as rxn.gg/portfolio: the wallet is read by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/bridge: Relay's swaps and bridges, behind its own switch (`RXN_BRIDGE`). */
export default function Page() {
  if (!BRIDGE) notFound();
  return <BridgePage locale="uk" />;
}
