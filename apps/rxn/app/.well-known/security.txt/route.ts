import { securityTxt } from '@/lib/company/security-txt';
import { SITE } from '@/lib/site';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * security.txt (RFC 9116): how to report a vulnerability to RXN — `lib/company/security-txt.ts`. Served at the
 * path the RFC names, as plain text, never redirected, kept by the CDN for a day: its `Expires` moves with each answer.
 */
export function GET() {
  return new Response(securityTxt(SITE, new Date()), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
