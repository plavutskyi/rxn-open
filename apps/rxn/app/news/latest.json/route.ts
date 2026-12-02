import { isLiveLocale } from '@/i18n/config';
import { depsOf, serveLatest } from '@/lib/news/serve';

// The newest articles of rxn.gg/news for the landing's «From the blog»: the landing is built once, the blog is
// not — so it asks here, and the CDN keeps the answer as it keeps the list.
export const dynamic = 'force-dynamic';

/** rxn.gg/news/latest.json: the three newest live articles, a few words each; `?lang=uk` — in that language where translated. */
export function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get('lang');
  return serveLatest(depsOf(), 3, isLiveLocale(lang) ? lang : 'en');
}
