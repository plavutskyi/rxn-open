import type { Metadata } from 'next';
import { LegalDocument, legalMetadata } from '@/components/legal/Legal';

export const metadata: Metadata = legalMetadata('contact', 'en');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/contact: lib/legal/pages.ts. */
export default function Page() {
  return <LegalDocument locale="en" doc="contact" />;
}
