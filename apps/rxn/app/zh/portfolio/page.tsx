// Written by scripts/locales.mjs from app/(site)/portfolio/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Portfolio } from '@/components/portfolio/Portfolio';
import { localizedMetadata } from '@/i18n/meta';

export const metadata: Metadata = localizedMetadata('portfolio', 'zh');

// Drawn per request under the request's nonce (middleware.ts), as rxn.gg/partners: the account is read by the browser.
export const dynamic = 'force-dynamic';

/** rxn.gg/portfolio: a wallet's whole account, read only. */
export default function Page() {
  return <Portfolio locale="zh" />;
}
