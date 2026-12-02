import { NextResponse, type NextRequest } from 'next/server';
import { appLanguageDoorOf } from './lib/app-language';
import { AI_FRAME, isEmbedPath, isWidgetAddress, newNonce, pageCsp } from './lib/csp';
import { EMBED } from './lib/network';
import { doorOf, languageDoorOf, LOCALE_COOKIE, STATIC_PAGES } from './lib/route';

/**
 * First the front door (`lib/route.ts`): an old link that names the terminal's market or section goes from the landing
 * to `/trade`. A page built once and kept on the CDN then goes as it is, with the policy of its build
 * (`lib/csp.ts` `staticCsp`). Every other page gets its policy with a nonce of its own: Next reads the nonce from the
 * request's policy and puts it on each of its scripts, so the page runs its own code and nothing else.
 */
export function middleware(request: NextRequest) {
  /* A partner's widget at its own address, letter for letter: its route writes its whole answer, its own policy
     among it (lib/embed/serve.ts) — and a 404 that no site may frame while the build has no widgets. Nothing is said here,
     no door either, as when the matcher left it out. Any other spelling goes on below and is DENY'd. */
  if (isWidgetAddress(request.nextUrl.pathname)) return NextResponse.next();
  const door = doorOf(request.nextUrl.pathname, request.nextUrl.searchParams);
  /* RXN for Android's first launch: the page in the phone's own language, before it is drawn, and that kept as
     the person's choice. Only for the app's own word in the address — nobody on the site is moved by a browser's language. After the front
     door: an old link that names a market opens the terminal on it, in that language. */
  const app = appLanguageDoorOf(door ?? request.nextUrl.pathname + request.nextUrl.search, request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get('accept-language'));
  if (app) {
    const response = NextResponse.redirect(new URL(app.to, request.url), 307);
    response.headers.set('Cache-Control', 'private, no-store');
    response.cookies.set(LOCALE_COOKIE, app.locale, { path: '/', maxAge: 365 * 24 * 60 * 60, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' });
    return response;
  }
  // Someone who chose a language opens an address without one in theirs; nobody else is ever moved.
  const language = languageDoorOf(door ?? request.nextUrl.pathname + request.nextUrl.search, request.cookies.get(LOCALE_COOKIE)?.value);
  const to = language ?? door;
  if (to) {
    const response = NextResponse.redirect(new URL(to, request.url), 307);
    // The move is this browser's own: never kept by the CDN for anyone else.
    if (language) response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  if (STATIC_PAGES.includes(request.nextUrl.pathname)) return NextResponse.next();
  // RXN Assistant's panel writes its own, stricter policy (lib/ai/panel.ts): no nonce, no script but its own.
  if (AI_FRAME && request.nextUrl.pathname === '/ai/panel') return NextResponse.next();
  // A HIP-3 venue's page writes its own policy (lib/dex/serve.ts): reached here only for the language door above.
  if (/^\/dex\/[a-z0-9]{1,16}$/.test(request.nextUrl.pathname)) return NextResponse.next();
  // rxn.gg/markets writes its own policy (lib/markets/serve.ts): reached here only for the language door above.
  if (/^\/markets(?:\/|$)/.test(request.nextUrl.pathname)) return NextResponse.next();
  // So does rxn.gg/news (lib/news/serve.ts) at the pages a language opens — never deeper: that is the 404's.
  if (/^\/news(?:\/category\/[a-z0-9-]+|\/authors\/[a-z0-9-]+|\/[a-z0-9-]+)?$/.test(request.nextUrl.pathname)) return NextResponse.next();
  // And rxn.gg/learn, written the same way: reached here only for the language door above.
  if (request.nextUrl.pathname === '/learn') return NextResponse.next();
  // So does a trade's replay (lib/replay/page.ts), in English and in each language: its route answers any id.
  if (/^(?:\/(?:uk|es|tr|ru|zh|ko|pt|vi|ja|id|fr))?\/replay\/[^/]+$/.test(request.nextUrl.pathname)) return NextResponse.next();
  /* AGG's check before a sign-in is the one page that loads a script and a frame from another site. The
     partner's cabinet frames their own widgets for its preview, in a build that has them. */
  const widgets = EMBED && /^(?:\/[a-z]{2})?\/referrals$/.test(request.nextUrl.pathname);
  const csp = pageCsp({ nonce: newNonce(), dev: process.env.NODE_ENV === 'development', aggCheck: request.nextUrl.pathname === '/agg-check', widgets });
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  /* Any other address under /embed — `/embed`, `/embed/x`, `/EMBED/button`, `/embed/BUTTON` — is a page no
     site may frame. The headers' rules (`next.config.ts`) match whatever the letters, on Vercel and in `next start`, so
     `/EMBED/button` meets the widgets' rule there, without `X-Frame-Options`: it is said here, beside the policy above. */
  if (EMBED && isEmbedPath(request.nextUrl.pathname)) response.headers.set('X-Frame-Options', 'DENY');
  return response;
}

export const config = {
  matcher: [
    {
      // Files that run no page script go without the page's policy: the build's files, the icons, the pictures — the
      // wallets' marks among them — the manifest, the lists for crawlers, and the service worker, which carries a policy
      // of its own (next.config.ts, lib/csp.ts `WORKER_CSP`). So do the pages built once (lib/route.ts `STATIC_PAGES`, a
      // test keeps the two in step): running
      // this first would cost each visit a trip of over 100 ms in front of the CDN. rxn.gg/news is written whole by the
      // server with a policy of its own (lib/news/serve.ts) and passes by too — its articles' pictures and the newest
      // articles for the landing among them — only at the addresses it answers, so
      // anything deeper under /news still meets the 404 page here with its nonce. rxn.gg/markets is written the same way
      // (lib/markets/serve.ts), at `/markets` and `/markets/<market>` in small letters, and its previews' pictures beside
      // them — the list's, and each market's own (`/markets/<market>/og.png`). So does a HIP-3 venue's page, written the
      // same way (lib/dex/serve.ts), at `/dex/<name>` in small letters. So do the previews of /points,
      // /leaderboard, /referrals and /portfolio, and rxn.gg/apps with its own, and the legal pages (`/legal`, `/terms`…, lib/legal/pages.ts), and the company pages (`/about`, `/status`…, lib/company/pages.ts) with `/.well-known/security.txt`, plain text. A card's link, rxn.gg/s/<id>, and its picture
      // are written whole the same way (lib/share/serve.ts), and so are a trade's replay, rxn.gg/replay/<id> in each language, and its card (lib/replay/page.ts). rxn.gg/points reads its snapshot, a file beside it (`/points/latest.json`), past the middleware too; so does
      // rxn.gg/leaderboard (`/leaderboard/latest.json`). And `/.well-known/assetlinks.json`: JSON, no page. The pages
      // built once in another language (`/uk`, `/uk/docs`…) pass by like their English ones, once it is live —
      // its prefix goes in here then (`i18n/config.ts` `PREFIXED_LOCALES`; a test keeps the two in step). So do the blog's
      // pages in each language (`/uk/news`, `/uk/news/<slug>`, `/uk/news/category/<section>`) and its sections in
      // English (`/news/category/<section>`). And rxn.gg/learn (`/learn`, `/uk/learn`), written whole the same
      // way from the blog's lessons. And each chapter of the docs (`/docs/fees`, `/uk/docs/fees`), with the
      // API reference beside them (`/docs/api`, `/uk/docs/api`).
      //
      // What this list leaves out is left out whatever its letters on Vercel (its routes carry no `caseSensitive`), while
      // the static routes of files tell them apart (a dynamic route on Vercel does not, and a widget's checks its own
      // letters: lib/embed/serve.ts `ownAddress`): `/ROBOTS.TXT` passes by and is the site's 404, with only what the headers'
      // rules give it — `X-Frame-Options: DENY` always, and a file's policy where a file has one (lib/csp.ts `FILE_PATHS`).
      // So nothing under /embed is ever left out: a partner's widget is passed by in the middleware itself, letter
      // for letter (lib/csp.ts `isWidgetAddress`), and every other spelling of it gets the nonce's policy and DENY.
      source: '/((?!$|dex/[a-z0-9]{1,16}$|docs(?:/(?:api|map|start|account|trading|markets|tools|portfolio|predictions|season|automation|agents|arena|assistant|apps|developers|build|fees|security|partners|faq))?$|apps$|(?:about|brand|changelog|roadmap|security|status|support)$|(?:legal|terms|privacy|risk|cookies|restricted|disclaimer|contact)$|learn$|(?:uk|es|tr|ru|zh|ko|pt|vi|ja|id|fr)(?:/(?:dex/[a-z0-9]{1,16}|replay/[A-Za-z0-9_-]{16}|docs(?:/(?:api|map|start|account|trading|markets|tools|portfolio|predictions|season|automation|agents|arena|assistant|apps|developers|build|fees|security|partners|faq))?|apps|learn|points|leaderboard|about|brand|changelog|roadmap|security|status|support|legal|terms|privacy|risk|cookies|restricted|disclaimer|contact|markets|markets/[a-z0-9][a-z0-9._-]*|news|news/[a-z0-9-]+|news/category/[a-z0-9-]+|news/authors/[a-z0-9-]+))?$|apps/(?:opengraph|twitter)-image[.]png$|points$|points/latest[.]json$|leaderboard$|leaderboard/latest[.]json$|_next/static|_next/image|icon[.]svg$|apple-icon[.]png$|favicon[.]ico$|icons/.+[.]png$|landing/.+[.]jpg$|wallets/[a-z]+[.]svg$|opengraph-image[.]png$|twitter-image[.]png$|trade/opengraph-image[.]png$|trade/twitter-image[.]png$|docs/opengraph-image[.]png$|docs/twitter-image[.]png$|(?:points|leaderboard|referrals|portfolio|agents|predictions)/(?:opengraph|twitter)-image[.]png$|manifest[.]webmanifest$|[.]well-known/(?:assetlinks[.]json|security[.]txt)$|robots[.]txt$|sitemap[.]xml$|sw[.]js$|fonts/[a-z0-9.-]+[.]woff2$|news$|news/[a-z0-9-]+$|news/[a-z0-9-]+/image[.]png$|news/latest[.]json$|news/authors/[a-z0-9-]+$|news/category/[a-z0-9-]+$|news/(?:sitemap|rss)[.]xml$|news/cards/[a-z0-9_-]+[.]png$|markets$|markets/[a-z0-9][a-z0-9._-]*$|markets/[a-z0-9][a-z0-9._-]*/og[.]png$|replay/[A-Za-z0-9_-]{16}$|replay/[A-Za-z0-9_-]{16}/card[.]png$|s/[A-Za-z0-9_-]{16}$|s/[A-Za-z0-9_-]{16}/card[.](?:png|jpg)$).*)',
    },
    // The landing only for whom the front door may move: the terminal's words in the link.
    { source: '/', has: [{ type: 'query', key: 'market' }] },
    { source: '/', has: [{ type: 'query', key: 'tab' }] },
    // The pages built once in English, only for whom chose a language (lib/route.ts `languageDoorOf`): the cookie
    // is `LOCALE_COOKIE` (i18n/config.ts; a test keeps the two in step).
    { source: '/', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/dex/:dex', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    // A trade's replay in the chosen language: written whole by the server, as a venue's page.
    { source: '/replay/:id', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/docs', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/docs/:chapter', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/points', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/leaderboard', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/apps', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    // The lessons by level in the chosen language: written whole by the server, as the blog.
    { source: '/learn', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    // The company pages (lib/company/pages.ts).
    { source: '/about', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/brand', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/changelog', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/roadmap', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/security', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/status', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/support', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/legal', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/terms', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/privacy', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/risk', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/cookies', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/restricted', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/disclaimer', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/contact', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/markets', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/markets/:market', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    // The blog in the chosen language: the list, an article, a section, the author.
    { source: '/news', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/news/:slug', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/news/category/:category', has: [{ type: 'cookie', key: 'rxn_locale' }] },
    { source: '/news/authors/:author', has: [{ type: 'cookie', key: 'rxn_locale' }] },
  ],
};
