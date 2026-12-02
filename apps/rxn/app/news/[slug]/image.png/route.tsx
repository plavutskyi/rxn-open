import { isLive, SLUG } from '@/lib/news/article';
import { pictureOf } from '@/lib/news/picture';
import { depsOf, LIVE_CACHE, LOST_CACHE, NO_CACHE } from '@/lib/news/serve';

// An article's picture (lib/news/picture.tsx): on its page and in its link preview on X. Kept by the CDN as its
// page is; a draft has none here — the desk's preview draws its own.
export const dynamic = 'force-dynamic';

/** rxn.gg/news/<slug>/image.png — the preview's card; `?cover` — the cover above the article's text; `?wide` — the card at 16 : 9. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const lost = () => new Response(null, { status: 404, headers: { 'Cache-Control': LOST_CACHE } });
  if (!SLUG.test(slug)) return lost();
  const deps = depsOf();
  try {
    const store = deps.store();
    const article = await store.article(slug);
    if (!article || !(isLive(article, deps.now()) || deps.drafts)) return lost();
    const asked = new URL(request.url).searchParams;
    return pictureOf(article, isLive(article, deps.now()) && store.production && !article.fixture ? LIVE_CACHE : NO_CACHE, asked.has('cover'), asked.has('wide'));
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': NO_CACHE, 'Retry-After': '60' } });
  }
}
