// Written by scripts/locales.mjs from app/(site)/points/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Points } from '@/components/points/Points';
import { localizedMetadata } from '@/i18n/meta';

export const metadata: Metadata = localizedMetadata('points', 'zh');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): the snapshot is a file the browser reads beside it.
export const dynamic = 'error';

/** rxn.gg/points: the season's standings. */
export default function Page() {
  return <Points locale="zh" />;
}
