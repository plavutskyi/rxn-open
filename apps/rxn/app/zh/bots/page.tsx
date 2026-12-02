// Written by scripts/locales.mjs from app/(site)/bots/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BotsPage, botsMetadata } from '@/components/bots/BotsPage';
import { serverModeOf } from '@/lib/bots/server-mode';
import { botsPageOn, mmPageOn } from '@/lib/bots/switch';

export const metadata: Metadata = botsMetadata('zh');

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, and the bots by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/bots: every bot that runs and the bots to start, behind its own switch (`RXN_BOTS_PAGE`). */
export default function Page() {
  if (!botsPageOn(process.env)) notFound();
  return <BotsPage locale="zh" server={serverModeOf(process.env)} mm={mmPageOn(process.env)} />;
}
