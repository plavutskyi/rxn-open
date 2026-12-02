import type { Metadata } from 'next';
import { PredictionsSitePage, predictionsMetadata } from '@/components/predictions/SitePage';

// Drawn per request under the request's nonce (middleware.ts): the first screen is read on the server, kept a few seconds.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return predictionsMetadata('en');
}

/** rxn.gg/predictions: Hyperliquid's outcome markets on a page of their own; a build without them — the site's 404. */
export default function Page() {
  return <PredictionsSitePage locale="en" />;
}
