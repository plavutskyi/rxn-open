import type { Metadata } from 'next';
import { OutPage } from '@/components/window/OutPage';

// A block on another monitor is the desk's, not a page of its own: never in a search.
export const metadata: Metadata = { title: 'RXN', robots: { index: false, follow: false } };

// Drawn per request, with a nonce of its own (middleware.ts).
export const dynamic = 'force-dynamic';

/** One block of the desk on a page of its own, for another monitor where the browser has no Picture-in-Picture. */
export default function WindowPage() {
  return <OutPage />;
}
