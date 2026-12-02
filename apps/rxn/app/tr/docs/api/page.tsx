// Written by scripts/locales.mjs from app/(site)/docs/api/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { ApiDocs } from '@/components/docs/api/ApiDocs';
import { apiDocsMetadata } from '@/lib/docs/api/meta';

export const metadata: Metadata = apiDocsMetadata('tr');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/docs/api: the API reference — every read route of rxn.gg/v1, run from the browser. */
export default function Page() {
  return <ApiDocs locale="tr" />;
}
