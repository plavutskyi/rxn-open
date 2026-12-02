// Written by scripts/locales.mjs from app/learn/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, serveLearn } from '@/lib/news/serve';

// rxn.gg/learn is written whole by the server from the blog's lessons and cached on the CDN with its own policy
// (lib/news/serve.ts): no Next page, so a lesson published in the store shows here without a deploy.
export const dynamic = 'force-dynamic';

/** rxn.gg/learn: the lessons by level. */
export function GET() {
  return serveLearn(depsOf(), 'ko');
}
