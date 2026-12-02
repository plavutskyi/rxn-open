// A page built once and kept on the CDN (lib/route.ts `STATIC_PAGES`) has no request to take a nonce from, so its policy
// lets its inline scripts run by hash: Next's own bootstrap and the page's data, written into the HTML by `next build`.
// Run right after it (`npm run build`), this reads each built page and writes the hashes into the policy of that page in
// the build's routes (`.next/routes-manifest.json`), which both `next start` and Vercel's builder read. The pages are
// never built again after this step, so their hashes hold for the whole deployment: a page with ISR or built on demand fails
// the build. Anything off fails it, and so does a page built as HTML that is not on the list: its scripts would be blocked
// by the middleware's nonce.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { STATIC_PAGES } from '../lib/route.ts';
import { rebuiltPages, strayPages, withHashes } from '../lib/static-csp.mjs';

const built = (path) => new URL(`../.next/${path}`, import.meta.url);
const htmlOf = (page) => built(`server/app/${page === '/' ? 'index' : page.slice(1)}.html`);
const routes = JSON.parse(readFileSync(built('routes-manifest.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(built('prerender-manifest.json'), 'utf8'));
const prerendered = manifest.routes;
const rebuilt = rebuiltPages(manifest, STATIC_PAGES);
if (rebuilt.length) throw new Error(`built again after the build, so their hashes would stop holding: ${rebuilt.join(', ')}. Keep them built once, or draw them per request.`);
const stray = strayPages(Object.keys(prerendered), STATIC_PAGES, (page) => existsSync(htmlOf(page)));
if (stray.length) throw new Error(`built as HTML but not in STATIC_PAGES (lib/route.ts), so their scripts would not run: ${stray.join(', ')}. Add them there, or draw them per request (dynamic = 'force-dynamic').`);
const next = withHashes(routes, STATIC_PAGES, (page) => (prerendered[page] ? readFileSync(htmlOf(page), 'utf8') : null));
writeFileSync(built('routes-manifest.json'), JSON.stringify(next));
for (const rule of next.headers) {
  if (STATIC_PAGES.includes(rule.source)) console.log(`static-csp: ${rule.source} — ${rule.headers[0].value.match(/'sha256-/g).length} inline scripts by hash`);
}
