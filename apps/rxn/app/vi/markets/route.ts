// Written by scripts/locales.mjs from app/markets/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, serveList } from '@/lib/markets/serve';

// rxn.gg/markets is written whole by the server and cached on the CDN with its own policy (lib/markets/serve.ts): no
// Next page, so the numbers are the venue's of the minute. Never built ahead: drawn on request, kept by the CDN.
export const dynamic = 'force-dynamic';

/** rxn.gg/markets: every market, by class, with HIP-3's weekend index. */
export async function GET() {
  return serveList(depsOf(), 'vi');
}
