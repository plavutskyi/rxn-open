// Written by scripts/locales.mjs from app/(site)/bots/new/mm/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NewMmPage, newMmMetadata } from '@/components/mm/NewMmPage';
import { serverModeOf } from '@/lib/bots/server-mode';
import { mmPageOn } from '@/lib/bots/switch';

export const metadata: Metadata = newMmMetadata('pt');

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the market maker by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/bots/new/mm: a new market maker on one screen, behind its own switch (`RXN_MM`) and the bots page's. */
export default function Page() {
  if (!mmPageOn(process.env)) notFound();
  return <NewMmPage locale="pt" server={serverModeOf(process.env)} />;
}
