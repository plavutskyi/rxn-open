// Written by scripts/locales.mjs from app/(site)/predictions/screener/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { PredictScreenerPage, predictScreenerMetadata } from '@/components/predictions/screener/PredictScreenerPage';

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the rows by the browser.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return predictScreenerMetadata('vi');
}

/** rxn.gg/predictions/screener: Hyperliquid's outcome markets on one screen, behind `RXN_PREDICT_SCREENER`: off — the site's 404. */
export default function Page() {
  return <PredictScreenerPage locale="vi" />;
}
