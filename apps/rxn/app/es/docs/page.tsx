// Written by scripts/locales.mjs from app/(site)/docs/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Docs } from '@/components/docs/Docs';
import { docsMetadata } from '@/lib/docs/meta';

export const metadata: Metadata = docsMetadata('es', 'intro');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/docs: the introduction — what RXN is, who it is for, where the money stays. */
export default function Page() {
  return <Docs locale="es" section="intro" />;
}
