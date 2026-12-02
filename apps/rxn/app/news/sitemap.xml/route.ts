import { depsOf, serveNewsSitemap } from '@/lib/news/serve';

// The Google News sitemap: what was published in the last two days (lib/news/seo.ts). Drawn on request, kept by the CDN.
export const dynamic = 'force-dynamic';

export function GET() {
  return serveNewsSitemap(depsOf());
}
