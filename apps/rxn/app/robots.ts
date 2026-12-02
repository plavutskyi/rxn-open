import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/**
 * Every crawler may read the site but its server's answers. `/window` and `/offline` stay open to it on purpose: they
 * say «noindex» themselves, and a page closed here is one whose «noindex» is never read. The second sitemap is the
 * Google News one: the last two days of rxn.gg/news.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: '/api/' }],
    sitemap: [`${SITE}/sitemap.xml`, `${SITE}/news/sitemap.xml`],
  };
}
