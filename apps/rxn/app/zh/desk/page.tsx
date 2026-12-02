// Written by scripts/locales.mjs from app/(site)/desk/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { preconnect } from 'react-dom';
import { BarScript } from '@/components/bar/BarScript';
import { EarlyScript } from '@/components/EarlyScript';
import { DeskPage } from '@/components/workspace/DeskPage';
import { getT } from '@/i18n/server';
import { HL, PRO_DESK } from '@/lib/network';

// rxn.gg/desk: the professional desk — windows split, docked, linked by colour, moved to other monitors. Drawn
// in the browser: the layout is this device's, never the server's. While RXN_PRO_DESK is not on, the site's 404.
export function generateMetadata(): Metadata {
  const t = getT('zh', 'workspace');
  return { title: t('meta.title'), description: t('meta.description'), robots: { index: false, follow: false } };
}

// Drawn per request: the page with the wallet runs by a nonce of its own (middleware.ts).
export const dynamic = 'force-dynamic';

export default function Page() {
  if (!PRO_DESK) notFound();
  preconnect(HL.api, { crossOrigin: 'anonymous' });
  return (
    <>
      {/* The site's one bar, drawn over the desk: its script comes with the page. */}
      <BarScript />
      {/* The desk's lists, its charts' candles and its one socket, asked for while its code is on its way (`lib/market/early.ts`). */}
      <EarlyScript page="desk" sockets={1} />
      <DeskPage />
    </>
  );
}
