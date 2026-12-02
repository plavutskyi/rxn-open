// Written by scripts/locales.mjs from app/(site)/screener/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { ScreenerPage, screenerMetadata } from '@/components/movers/ScreenerPage';

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the markets by the browser.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return screenerMetadata('ko');
}

/** rxn.gg/screener: what to trade now, behind its own switch (`RXN_SCREENER`): off — the site's 404. */
export default function Page() {
  return <ScreenerPage locale="ko" />;
}
