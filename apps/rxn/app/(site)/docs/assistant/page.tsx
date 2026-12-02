import type { Metadata } from 'next';
import { Docs } from '@/components/docs/Docs';
import { docsMetadata } from '@/lib/docs/meta';

export const metadata: Metadata = docsMetadata('en', 'assistant');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/docs/assistant: one chapter of the docs (`lib/docs/sections.ts`). */
export default function Page() {
  return <Docs locale="en" section="assistant" />;
}
