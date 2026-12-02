// Written by scripts/locales.mjs from app/news/category/[category]/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, serveCategory } from '@/lib/news/serve';

// rxn.gg/news is written whole by the server and cached on the CDN with its own policy (lib/news/serve.ts): no Next page,
// so an article can appear without a deploy. Never built ahead: drawn on request, kept by the CDN.
export const dynamic = 'force-dynamic';

/** rxn.gg/news/category/<section>: a section of the blog — News, Learn, Crypto… */
export async function GET(_request: Request, { params }: { params: Promise<{ category: string }> }) {
  return serveCategory((await params).category, depsOf(), 'es');
}
