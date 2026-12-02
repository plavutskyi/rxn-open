import { assetLinks } from '@/lib/android';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Digital Asset Links: the statement Chrome reads before it shows RXN for Android without a browser bar — the
 * app's package and the fingerprint of the operator's certificate, from the deployment's variables (`lib/android.ts`).
 * Empty until the operator sets the fingerprint; an empty list grants nothing. Served at the path the specification names,
 * as JSON, never redirected, cacheable for an hour — the file is public by definition.
 */
export function GET() {
  const statements = assetLinks(process.env, process.env.VERCEL_ENV === 'production');
  return new Response(JSON.stringify(statements), {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=300, s-maxage=3600',
      'access-control-allow-origin': '*',
    },
  });
}
