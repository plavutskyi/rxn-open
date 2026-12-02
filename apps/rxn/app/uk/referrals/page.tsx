// Written by scripts/locales.mjs from app/(site)/referrals/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Referrals } from '@/components/partners/Partners';
import { partnerStoreOf } from '@/lib/partners/store';
import { localizedMetadata } from '@/i18n/meta';

// rxn.gg/referrals: drawn per request under the request's nonce (middleware.ts) — whether the programme
// is open is this deployment's store, read on the server; a partner's own figures come to the page from /api/partners.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = localizedMetadata('referrals', 'uk');

export default function Page() {
  return <Referrals open={partnerStoreOf() !== null} locale="uk" />;
}
