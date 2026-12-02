// Written by scripts/locales.mjs from app/(site)/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Landing } from '@/components/landing/Landing';
import { Words } from '@/components/Root';
import { localizedMetadata } from '@/i18n/meta';
import { X_URL } from '@/lib/landing';
import { jsonLd, structuredData } from '@/lib/site';

export const metadata: Metadata = localizedMetadata('home', 'es');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/**
 * rxn.gg's front door: what RXN is, the terminal live in the light, and the way in (`/trade`). Its own words beside every
 * page's (`Words`): the front door is no section's, so it says them itself.
 */
export default function Page() {
  return (
    <Words locale="es" at="/">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData(X_URL)) }} />
      <Landing locale="es" />
    </Words>
  );
}
