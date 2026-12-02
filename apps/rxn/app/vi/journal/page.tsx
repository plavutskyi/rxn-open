// Written by scripts/locales.mjs from app/(site)/journal/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JournalPage } from '@/components/portfolio/JournalPage';
import { getT } from '@/i18n/server';
import { JOURNAL_PAGE } from '@/lib/network';

// rxn.gg/journal: the trader journal — every trade whole, live and Demo. Drawn in the browser: the account is the
// person's, read by the page. While RXN_JOURNAL_PAGE is not on, the site's 404.
export function generateMetadata(): Metadata {
  const t = getT('vi', 'traderJournal');
  return { title: `RXN ${t('title')}`, description: t('lead'), robots: { index: false, follow: false } };
}

// Drawn per request under the request's nonce (middleware.ts), as rxn.gg/portfolio: the account is read by the browser.
export const dynamic = 'force-dynamic';

export default function Page() {
  if (!JOURNAL_PAGE) notFound();
  return <JournalPage locale="vi" />;
}
