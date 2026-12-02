import type { Metadata } from 'next';
import { TodayPage, todayMetadata } from '@/components/today/TodayPage';

// Drawn per request under the request's nonce (middleware.ts): the switch is read here, the markets by the browser.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return todayMetadata('en');
}

/** rxn.gg/today: the morning read of the market and the day's list, behind its own switch (`RXN_TODAY`): off — the site's 404. */
export default function Page() {
  return <TodayPage locale="en" />;
}
