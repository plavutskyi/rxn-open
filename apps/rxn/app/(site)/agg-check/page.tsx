import type { Metadata } from 'next';
import { AggCheck } from '@/components/agg-check/AggCheck';

export const metadata: Metadata = {
  title: 'Quick check | RXN',
  robots: { index: false, follow: false },
};

// Drawn per request with a policy of its own (middleware.ts, lib/csp.ts `aggCheck`): the one page with AGG's check.
export const dynamic = 'force-dynamic';

/**
 * AGG's check before a sign-in: when many people sign in at once, AGG asks for Cloudflare's Turnstile before it
 * gives a nonce. The predictions ticket opens this page as a window of its own; the check's token goes back to the page
 * that opened it, on this site only, and the window closes.
 */
export default function AggCheckPage() {
  return <AggCheck />;
}
