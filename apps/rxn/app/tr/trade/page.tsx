// Written by scripts/locales.mjs from app/(site)/trade/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { preconnect } from 'react-dom';
import { BarScript } from '@/components/bar/BarScript';
import { EarlyScript } from '@/components/EarlyScript';
import { Terminal } from '@/components/Terminal';
import { localizedMetadata } from '@/i18n/meta';
import { getT } from '@/i18n/server';
import { HL } from '@/lib/network';

// The terminal's own address: a link to a market or a section of it lands here (`lib/route.ts`).
export const metadata: Metadata = localizedMetadata('trade', 'tr');

// Drawn per request: the page with the wallet runs by a nonce of its own (middleware.ts), never by a kept copy.
export const dynamic = 'force-dynamic';

export default function TradePage() {
  // What the terminal first draws comes from the venue's API: the line is opened before the scripts ask for it.
  preconnect(HL.api, { crossOrigin: 'anonymous' });
  return (
    <>
      {/* The terminal is drawn in the browser and names its market on screen: this is what the page is, for search and for a screen reader. */}
      <h1 className="sr-only">{getT('tr', 'meta')('trade.heading')}</h1>
      {/* RXN's one bar, drawn by the terminal in the browser: its script comes with the page. */}
      <BarScript />
      {/* The first screen and the sockets, asked for while the terminal's code is on its way (`lib/market/early.ts`). */}
      <EarlyScript page="trade" />
      <Terminal />
    </>
  );
}
