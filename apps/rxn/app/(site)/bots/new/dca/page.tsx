import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NewDcaPage, newDcaMetadata } from '@/components/dca/NewDcaPage';
import { serverModeOf } from '@/lib/bots/server-mode';
import { botsPageOn } from '@/lib/bots/switch';

export const metadata: Metadata = newDcaMetadata('en');

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the DCA by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/bots/new/dca: a new DCA on one screen, behind the bots page's switch (`RXN_BOTS_PAGE`). */
export default function Page() {
  if (!botsPageOn(process.env)) notFound();
  return <NewDcaPage locale="en" server={serverModeOf(process.env)} />;
}
