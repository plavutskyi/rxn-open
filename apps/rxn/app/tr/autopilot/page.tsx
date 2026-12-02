// Written by scripts/locales.mjs from app/(site)/autopilot/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PilotPage, pilotMetadata } from '@/components/bots/PilotPage';
import { PILOT, SENTENCE, SHADOW } from '@/lib/network';

export const metadata: Metadata = pilotMetadata('tr');

// Drawn per request under the request's nonce (middleware.ts), as rxn.gg/portfolio: the wallet is read by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/autopilot: the person's bots on their computer, behind its own switch (`RXN_PILOT`) — or shadow's (`RXN_SHADOW`), or «one sentence → a bot»'s (`RXN_SENTENCE`). */
export default function Page() {
  if (!PILOT && !SHADOW && !SENTENCE) notFound();
  return <PilotPage locale="tr" />;
}
