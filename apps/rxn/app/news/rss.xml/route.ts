import { depsOf, serveRss } from '@/lib/news/serve';

// RSS of the live articles (lib/news/seo.ts). Drawn on request, kept by the CDN.
export const dynamic = 'force-dynamic';

export function GET() {
  return serveRss(depsOf());
}
