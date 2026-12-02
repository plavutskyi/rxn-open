// Written by scripts/locales.mjs from app/news/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, serveList } from '@/lib/news/serve';

// rxn.gg/news is written whole by the server and cached on the CDN with its own policy (lib/news/serve.ts): no Next page,
// so an article can appear without a deploy. Never built ahead: drawn on request, kept by the CDN.
export const dynamic = 'force-dynamic';

/** rxn.gg/news: the list. */
export function GET() {
  return serveList(depsOf(), 'uk');
}
