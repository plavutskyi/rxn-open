import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NextConfig } from 'next';
import { ALIASES } from './lib/aliases';
import { aliasesWithBotsPage } from './lib/bots/switch';
import { ADMIN_HEADERS, EMBED_HEADERS, FILE_HEADERS, FILE_PATHS, NOT_IN_SEARCH, SECURITY_HEADERS, staticCsp, WIDGET_PATHS, WORKER_HEADERS } from './lib/csp';
import { depositsIn } from './lib/deposits';
import { buildEnv } from './lib/network';
import { STATIC_PAGES } from './lib/route';
import { PREFIXED_LOCALES } from './i18n/config';
import { projectIdOf } from './lib/wc';

const ENV = buildEnv(process.env);
/** WalletConnect in a build that trades with the operator's project id: the pages built once let its relay in too. */
const WALLET_CONNECT = ENV.NEXT_PUBLIC_RXN_TRADING === 'on' && projectIdOf(process.env.NEXT_PUBLIC_WC_PROJECT_ID) !== null;

/**
 * The routes of the operator's own tools beside the site — the desk and its answers, the Telegram approvals, the X
 * autopilot's crons — take what their functions read, and the desk its headers, from a file of theirs (`OWN_ROUTES`)
 * when the tree holds it: `include` and `exclude` by route, as below, and `private`, the routes kept out of search, every
 * cache and every referrer (`ADMIN_HEADERS`). A tree without that file builds the public site alone.
 */
const OWN_ROUTES = join(process.cwd(), 'lib', 'admin', 'routes.json');
type OwnRoutes = Readonly<{ include: Record<string, string[]>; exclude: Record<string, string[]>; private: readonly string[] }>;
const OWN: OwnRoutes = existsSync(OWN_ROUTES) ? (JSON.parse(readFileSync(OWN_ROUTES, 'utf8')) as OwnRoutes) : { include: {}, exclude: {}, private: [] };

/**
 * The chart core (`@ryntra/core`, another product's closed package) is an optional dependency of the site: rxn.gg is
 * built with it. A tree whose `npm ci` did not install it builds without it — each entry point of the core the site
 * imports stands for a module of `lib/chart/no-core/`, which draws no chart and says so where the chart would stand —
 * and does not check types it has not got: they are the core's. With the core installed, none of this applies.
 */
const CHART_CORE = existsSync(join(process.cwd(), 'node_modules', '@ryntra', 'core', 'package.json'));
const NO_CORE: Readonly<Record<string, string>> = {
  '@ryntra/core/chart': './lib/chart/no-core/chart.ts',
  '@ryntra/core/chart.css': './lib/chart/no-core/empty.css',
  '@ryntra/core/chart/scalp': './lib/chart/no-core/scalp.ts',
  '@ryntra/core/chart/scalp.css': './lib/chart/no-core/empty.css',
  '@ryntra/core/chart/replay': './lib/chart/no-core/replay.ts',
};
const WITHOUT_CORE: Partial<NextConfig> = CHART_CORE
  ? {}
  : {
      typescript: { ignoreBuildErrors: true },
      webpack: (config: { resolve: { alias?: Record<string, unknown> } }) => {
        config.resolve.alias = { ...config.resolve.alias, ...Object.fromEntries(Object.entries(NO_CORE).map(([entry, file]) => [`${entry}$`, join(process.cwd(), file)])) };
        return config;
      },
    };

/** rxn.gg/news in each language reads the same articles and their translations as the English pages; so does rxn.gg/learn. */
const NEWS_IN_LANGUAGES = Object.fromEntries(PREFIXED_LOCALES.flatMap((l) => [[`/${l}/news`, ['./content/news/**/*']], [`/${l}/news/**/*`, ['./content/news/**/*']], [`/${l}/learn`, ['./content/news/**/*']]]));
const NO_FIXTURES_IN_LANGUAGES = Object.fromEntries(Object.keys(NEWS_IN_LANGUAGES).map((route) => [route, ['./lib/news/fixtures/**/*']]));
/** Functions beyond the pages of news that read its store (each key a glob that, unanchored, matches only these routes). */
const NEWS_READERS = Object.fromEntries(['/learn', '/api/ai', '/api/elysium', '/api/movers/news', '/mcp', '/api/receipts', '/api/cron/receipts', '/api/cron/v1-webhooks'].map((route) => [route, ['./content/news/**/*']]));
const NO_FIXTURES_IN_READERS = Object.fromEntries(Object.keys(NEWS_READERS).map((route) => [route, ['./lib/news/fixtures/**/*']]));

const config: NextConfig = {
  ...WITHOUT_CORE,
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // The app is its own project inside the repository: its files are traced from here, never from the repository root.
  outputFileTracingRoot: process.cwd(),
  // The network and whether the build trades are fixed when the site is built and always written out — «mainnet» when
  // the build names none, «off» unless `RXN_PAUSED` opens it (`buildEnv`) — so the one door to trading code
  // (`components/trading/door.tsx`) is a constant the bundler drops from a build that does not trade. These win over the
  // same names in the environment.
  env: ENV,
  // The head is written whole before the page, for every browser, not only for crawlers: streamed into the
  // body, the manifest link is not seen — Chrome calls the page not installable — and an iPhone adding RXN to its home
  // screen reads no icon, title or status bar from the head. The metadata is constant, so nothing waits for it.
  htmlLimitedBots: /.*/,
  // AVIF first: the pictures of the landing weigh a third less on a phone; whoever can't read it gets WebP.
  images: { formats: ['image/avif', 'image/webp'] },
  // rxn.gg/news reads its articles from the repository's files at request time while there is no store (lib/news/store.ts): they go with the server's files of every route that reads them. The test fixtures never do. A
  // market's preview draws with static cuts of the site's two faces, and so does an article's picture.
  outputFileTracingIncludes: {
    '/news': ['./content/news/**/*'],
    '/news/**/*': ['./content/news/**/*'],
    '/news/[slug]/image.png': ['./content/news/**/*', './assets/og/*.ttf'],
    '/sitemap.xml': ['./content/news/**/*'],
    // The market wire names a market's articles in the terminal's read and in the public REST. A key is a
    // glob (picomatch, unanchored) matched against the route's name: a route's brackets are classes of characters to it,
    // and a key that names its route letter for letter matches it only because picomatch takes an input equal to the
    // glob as a match. The REST's `[[...path]]` is written escaped, a glob that says what it means.
    '/api/wire': ['./content/news/**/*'],
    '/v1/\\[\\[...path\\]\\]': ['./content/news/**/*'],
    // Every other function that holds the news store's code reads the same folder, and a folder missing from its files is
    // a failed read: RXN Assistant's news, the hosted MCP server and the routes that build the REST's server with its
    // wire (its webhooks' and its receipts' crons, the receipts' pages). Named here rather than left to the tracer's guess
    // (`tests/traced.test.mjs` checks every function that holds the store on the build).
    ...NEWS_READERS,
    '/markets/[market]/og.png': ['./assets/og/*.ttf'],
    // A trade's replay card draws with the same faces.
    '/replay/[id]/card.png': ['./assets/og/*.ttf'],
    // So does the week's card of Versus.
    '/agents/arena/versus/card.png': ['./assets/og/*.ttf'],
    ...NEWS_IN_LANGUAGES,
    ...OWN.include,
  },
  // Chromium and its driver stay packages of their own, loaded at run time: never bundled into the route.
  serverExternalPackages: ['@sparticuz/chromium', 'playwright-core'],
  outputFileTracingExcludes: {
    '/news': ['./lib/news/fixtures/**/*'],
    '/news/**/*': ['./lib/news/fixtures/**/*'],
    '/sitemap.xml': ['./lib/news/fixtures/**/*'],
    '/api/wire': ['./lib/news/fixtures/**/*'],
    '/v1/\\[\\[...path\\]\\]': ['./lib/news/fixtures/**/*'],
    ...NO_FIXTURES_IN_READERS,
    ...NO_FIXTURES_IN_LANGUAGES,
    ...OWN.exclude,
  },
  // RXN's public REST (lib/v1) only where the build serves it (`RXN_API`): elsewhere every address under /v1 is
  // the site's own 404 page, as any address that is no page — the API's route is never reached. The same for its hosted
  // MCP server at /mcp (lib/mcp) and its own switch (`RXN_MCP_HOSTED`).
  async rewrites() {
    const off = [
      ...(ENV.NEXT_PUBLIC_RXN_API === 'on' ? [] : [{ source: '/v1', destination: '/v1-off' }, { source: '/v1/:path*', destination: '/v1-off' }]),
      ...(ENV.NEXT_PUBLIC_RXN_MCP_HOSTED === 'on' ? [] : [{ source: '/mcp', destination: '/mcp-off' }]),
    ];
    return off.length > 0 ? { beforeFiles: off, afterFiles: [], fallback: [] } : [];
  },
  // The partner programme has one name, Referrals: its old address leads there for good, a link's query kept.
  async redirects() {
    // The short addresses of places that stand elsewhere (`lib/aliases.ts`): /predictions, /bots, /blog — never a 404. With
    // the bots page on (`RXN_BOTS_PAGE`) /bots is that page, and its move goes.
    return [{ source: '/partners', destination: '/referrals', permanent: true }, ...aliasesWithBotsPage(ALIASES, process.env)];
  },
  async headers() {
    return [
      // Every page but a partner's widgets: `X-Frame-Options: DENY` with the rest. While the build has widgets
      // (`RXN_EMBED`), their own addresses alone (`WIDGET_PATHS`) carry the same guards without it (`EMBED_HEADERS`) and
      // their own policy (`embedCsp`) — `/embed`, `/embed/x` stay DENY'd. These rules match whatever the letters, on Vercel
      // and in `next start`: `/EMBED/button` meets the widgets' rule, and the middleware, which sees every address under
      // /embed (its matcher leaves none out), DENYs it itself. Without widgets nothing is set apart.
      ...(ENV.NEXT_PUBLIC_RXN_EMBED === 'on'
        ? [
            { source: `/:path((?!${WIDGET_PATHS}$).*)`, headers: [...SECURITY_HEADERS] },
            { source: `/:path(${WIDGET_PATHS})`, headers: [...EMBED_HEADERS] },
          ]
        : [{ source: '/:path*', headers: [...SECURITY_HEADERS] }]),
      // The service worker's own policy (lib/csp.ts); the middleware leaves `/sw.js` to it.
      { source: '/sw.js', headers: [...WORKER_HEADERS] },
      // The middleware leaves these folders to their files; an address in them with no file gets a page that runs nothing.
      { source: '/icons/:path*', headers: [...FILE_HEADERS] },
      { source: '/landing/:path*', headers: [...FILE_HEADERS] },
      // The wallets' own marks in the window that connects one.
      { source: '/wallets/:path*', headers: [...FILE_HEADERS] },
      // The site's own files it leaves alone, which write no policy (lib/csp.ts `FILE_PATHS`): the same, and so does their
      // 404 in other letters, which on Vercel passes the middleware by (`/ROBOTS.TXT`).
      { source: `/:path(${FILE_PATHS})`, headers: [...FILE_HEADERS] },
      // The news pages' two faces (lib/news/style.ts): named by their version, so a browser keeps them for good.
      { source: '/fonts/:path*', headers: [...FILE_HEADERS] },
      { source: '/fonts/:name([a-z-]+-\\d+\\.\\d+\\.\\d+\\.woff2)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // RXN Assistant's panel: framed by rxn.gg itself, in a sandbox — the one address not DENY'd.
      { source: '/ai/panel', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }, ...NOT_IN_SEARCH] },
      { source: '/api/ai/:path*', headers: [...NOT_IN_SEARCH] },
      { source: '/window', headers: [...NOT_IN_SEARCH] },
      { source: '/offline', headers: [...NOT_IN_SEARCH] },
      { source: '/desktop', headers: [...NOT_IN_SEARCH] },
      // The operator's own routes (`OWN_ROUTES`): out of search, never kept by a browser or the CDN.
      ...OWN.private.map((source) => ({ source, headers: [...ADMIN_HEADERS] })),
      // A page built once carries the policy of its build: `npm run build` adds the hashes of the page's inline scripts
      // here, in the build's routes (scripts/static-csp.mjs). The dev server has no built pages: there they carry no policy.
      ...(process.env.NODE_ENV === 'production' ? STATIC_PAGES.map((source) => ({ source, headers: [{ key: 'Content-Security-Policy', value: staticCsp({ network: ENV.NEXT_PUBLIC_RXN_NETWORK, deposits: depositsIn(ENV.NEXT_PUBLIC_RXN_DEPOSITS), walletConnect: WALLET_CONNECT, seeker: ENV.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on', relay: ENV.NEXT_PUBLIC_RXN_SEEKER_RELAY === 'on', privy: ENV.NEXT_PUBLIC_RXN_PRIVY === 'on', aggSelf: ENV.NEXT_PUBLIC_RXN_AGG_SELF_CUSTODY === 'on', polymarketTrade: ENV.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'trade' }) }] })) : []),
    ];
  },
};

export default config;
