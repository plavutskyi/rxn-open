// Written by scripts/locales.mjs from app/(site)/predictions/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { PredictionsSitePage, predictionsMetadata } from '@/components/predictions/SitePage';

// Drawn per request under the request's nonce (middleware.ts): the first screen is read on the server, kept a few seconds.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return predictionsMetadata('fr');
}

/** rxn.gg/predictions: Hyperliquid's outcome markets on a page of their own; a build without them — the site's 404. */
export default function Page() {
  return <PredictionsSitePage locale="fr" />;
}
