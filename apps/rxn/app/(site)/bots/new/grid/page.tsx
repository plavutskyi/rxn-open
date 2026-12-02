import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NewGridPage, newGridMetadata } from '@/components/grid/NewGridPage';
import { serverModeOf } from '@/lib/bots/server-mode';
import { botsPageOn } from '@/lib/bots/switch';

export const metadata: Metadata = newGridMetadata('en');

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the grid by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/bots/new/grid: a new grid on one screen, behind the bots page's switch (`RXN_BOTS_PAGE`). */
export default function Page() {
  if (!botsPageOn(process.env)) notFound();
  return <NewGridPage locale="en" server={serverModeOf(process.env)} />;
}
