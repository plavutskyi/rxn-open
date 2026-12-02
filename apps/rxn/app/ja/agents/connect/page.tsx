// Written by scripts/locales.mjs from app/(site)/agents/connect/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { ConnectPage, connectMetadata } from '@/components/agents/ConnectPage';

export const metadata: Metadata = connectMetadata('ja');

// Drawn per request under the request's nonce (middleware.ts), as rxn.gg/bridge: the switch is read now, the wallet by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/agents/connect: the person's own agent, connected by its key's address; «soon» while agents are not let in. */
export default function Page() {
  return <ConnectPage locale="ja" />;
}
