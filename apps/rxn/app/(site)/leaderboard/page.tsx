import type { Metadata } from 'next';
import { Leaderboard } from '@/components/leaderboard/Leaderboard';
import { localizedMetadata } from '@/i18n/meta';

export const metadata: Metadata = localizedMetadata('leaderboard', 'en');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): the tables are a file the browser reads beside it.
export const dynamic = 'error';

/** rxn.gg/leaderboard: the week's points, PnL and quality tables. */
export default function Page() {
  return <Leaderboard locale="en" />;
}
