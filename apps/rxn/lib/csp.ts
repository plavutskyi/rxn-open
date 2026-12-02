/**
 * What the page may load and talk to. RXN reads Hyperliquid's public API and socket and nothing else: no script, font
 * or picture from another site, no frame, no form that posts elsewhere. A page drawn per request runs by the request's
 * nonce (`middleware.ts`); a page built once and kept on the CDN (`STATIC_PAGES`, lib/route.ts) has no request to take a
 * nonce from and runs by the hash of each of its inline scripts (`staticCsp`). Either way nothing injected into a page runs.
 *
 * Styles stay `'unsafe-inline'`: the blocks stand where the hand put them through inline style, and a block on another
 * monitor copies the page's styles as text — a style can neither run code nor send anything anywhere under this policy.
 */

import { BAR_SCRIPT_HASH } from './bar/script.ts';
import { DEPOSITS, depositOrigins, type DepositPath } from './deposits.ts';
import { HL, networkConfig, type Network } from './network.ts';
import { WALLET_CONNECT, WC_ORIGINS, WC_VERIFY } from './wc.ts';

/**
 * Solana Mobile's relay: Seeker Connect carries the page's talk with the Seeker's wallet over it (a socket,
 * end-to-end encrypted between the page and the wallet). The one place the Seeker's sign-in adds to the policy, and only
 * in a build that names `RXN_SEEKER_CONNECT` (`lib/network.ts` `seekerConnectOf`).
 */
export const SEEKER_RELAY = 'wss://relay.solanamobile.com';

/**
 * Mobile Wallet Adapter's socket: on Android the page and the phone's wallet app talk over a socket on the
 * phone itself, on a port the page picks each time — nothing leaves the device. A page's policy can only name it by
 * host, any port.
 */
export const MWA_LOCAL = 'ws://localhost:*';

/** Whether the build signs in with a Seeker or a Solana wallet, as `next.config.ts` wrote it out — written out here, so a build without it names no relay. */
export const SEEKER_CONNECT_CSP: boolean = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on';
/** Whether that build also reaches the Seeker's wallet over Solana Mobile's relay (`RXN_SEEKER_RELAY`, `lib/network.ts` `seekerRelayOf`). */
export const SEEKER_RELAY_CSP: boolean = process.env.NEXT_PUBLIC_RXN_SEEKER_RELAY === 'on';

/** What the Seeker's sign-in adds to the policy: the phone's own socket, and the relay only where the build names it. */
export function seekerOrigins(relay: boolean = SEEKER_RELAY_CSP): readonly string[] {
  return relay ? [MWA_LOCAL, SEEKER_RELAY] : [MWA_LOCAL];
}

/**
 * Sign in with an email: Privy's API, which the page asks for the sign-in and for each signature of the
 * person's wallet, and the hidden frame of the same origin that keeps the person's own signer — the one frame the
 * sign-in adds. Named only in a build with `RXN_PRIVY` (`lib/network.ts` `privyOf`). The card provider's window is a
 * window of its own, never a frame here, so it adds nothing.
 */
export const PRIVY_AUTH = 'https://auth.privy.io';
/** The nodes the email wallet reads a network through (a balance, a receipt): Privy's own, one host per network. */
export const PRIVY_RPC = 'https://*.rpc.privy.systems';
/** Whether the build signs in with an email, as `next.config.ts` wrote it out — written out here, so a build without it names none of Privy's sites. */
export const PRIVY_CSP: boolean = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on';

/**
 * AGG's API: where a build buys predictions from the person's own wallet, the person's browser sends the fill and its
 * signatures there itself, so AGG checks the country of the person and not of this site's server. Named only in such a
 * build (`lib/network.ts` `aggSelfOf`).
 */
export const AGG_API = 'https://api.agg.market';
/** Whether the build buys predictions from the person's own wallet, as `next.config.ts` wrote it out. */
export const AGG_SELF_CSP: boolean = process.env.NEXT_PUBLIC_RXN_AGG_SELF_CUSTODY === 'on';

/**
 * Direct Polymarket V2 browser endpoints: only added to `connect-src` when `RXN_PREDICT_POLYMARKET=trade`
 * so the user's browser submits signed EIP-712 orders & gasless relayer batches directly (non-custodial,
 * zero geo-bypass). In `read` or `off` mode, zero Polymarket origins appear in browser CSP.
 */
export const POLYMARKET_TRADE_ORIGINS: readonly string[] = [
  'https://clob.polymarket.com',
  'wss://ws-subscriptions-clob.polymarket.com',
  'https://relayer-v2.polymarket.com',
  'https://data-api.polymarket.com',
  'https://polygon-bor-rpc.publicnode.com',
  'https://polygon.drpc.org',
];
export const POLYMARKET_TRADE_CSP: boolean = process.env.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'trade';

/**
 * The only places outside this site a page on this network connects to: that network's API and its socket — for
 * each way to deposit the build offers, that way's service on the same network (Unit's API) — when the
 * build offers WalletConnect, its relay and RPC, and when it offers the Seeker's sign-in, the
 * phone's own socket for its wallet apps and — only where the build names it — Solana Mobile's relay.
 */
export function connectOrigins(network: Network, deposits: readonly DepositPath[] = [], walletConnect = false, seeker = false, relay: boolean = SEEKER_RELAY_CSP, privy = false, aggSelf = false, polymarketTrade = false): readonly string[] {
  const { api, socket } = networkConfig(network);
  return [
    api,
    socket,
    ...depositOrigins(network, deposits),
    ...(walletConnect ? WC_ORIGINS : []),
    ...(seeker ? seekerOrigins(relay) : []),
    ...(privy ? [PRIVY_AUTH, PRIVY_RPC] : []),
    ...(aggSelf ? [AGG_API] : []),
    ...(polymarketTrade ? POLYMARKET_TRADE_ORIGINS : []),
  ];
}

/** The build's: mainnet's API and socket, or testnet's for a testnet build — never both — its deposits' services, WalletConnect's and the Seeker's relay. */
export const CONNECT_ORIGINS: readonly string[] = connectOrigins(HL.network, DEPOSITS, WALLET_CONNECT, SEEKER_CONNECT_CSP, SEEKER_RELAY_CSP, PRIVY_CSP, AGG_SELF_CSP, POLYMARKET_TRADE_CSP);

/** The covers of AGG's events: AGG serves the venues' pictures from this one host, and the page shows no other. */
export const AGG_IMAGES = 'https://assets.agg.market';
/**
 * AGG's check before a sign-in, when many sign in at once (Cloudflare Turnstile): its script and its frame come from this
 * host, on one page only — `/agg-check`, a window of its own (`aggCheck`); no other page may load it.
 */
export const AGG_CHECK = 'https://challenges.cloudflare.com';

/** `relay` — Seeker Connect's relay beside the sign-in's own socket: the build's word unless the caller gives its own (`next.config.ts`, which reads the build's words, not the raw environment). */
type Reach = Readonly<{ network?: Network; deposits?: readonly DepositPath[]; walletConnect?: boolean; seeker?: boolean; relay?: boolean; privy?: boolean; aggSelf?: boolean; polymarketTrade?: boolean; aggCheck?: boolean; ai?: boolean; widgets?: boolean }>;

/** RXN Assistant's panel: a frame of this site's own address, sandboxed with no origin (`lib/ai/panel.ts`) — only in a build that offers it. */
export const AI_FRAME: boolean = process.env.NEXT_PUBLIC_RXN_AI === 'on';

function policy(scripts: readonly string[], dev: boolean, { network = HL.network, deposits = network === HL.network ? DEPOSITS : [], walletConnect = network === HL.network && WALLET_CONNECT, seeker = network === HL.network && SEEKER_CONNECT_CSP, relay = SEEKER_RELAY_CSP, privy = network === HL.network && PRIVY_CSP, aggSelf = network === HL.network && AGG_SELF_CSP, polymarketTrade = network === HL.network && POLYMARKET_TRADE_CSP, aggCheck = false, ai = AI_FRAME, widgets = false }: Reach): string {
  return [
    "default-src 'self'",
    `script-src ${[...scripts, ...(aggCheck ? [AGG_CHECK] : [])].join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: ${AGG_IMAGES}`,
    "font-src 'self'",
    `connect-src 'self' ${connectOrigins(network, deposits, walletConnect, seeker, relay, privy, aggSelf, polymarketTrade).join(' ')}${dev ? ' ws:' : ''}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    // WalletConnect's Verify: a hidden frame of its own that vouches to the wallet for this site's address —
    // the only frame, and only when the build offers WalletConnect; it reaches nothing of the page. This site's own
    // frames: the Assistant's panel, and a partner's widgets in their cabinet's preview — of every
    // page here only /embed/* may be framed at all (`embedCsp`), so `'self'` lets in nothing else. And Privy's hidden frame
    //, which keeps the signer of a person who signed in with an email — only in a build that has that sign-in.
    `frame-src ${aggCheck ? AGG_CHECK : [...(ai || widgets ? ["'self'"] : []), ...(walletConnect ? [WC_VERIFY] : []), ...(privy ? [PRIVY_AUTH] : [])].join(' ') || "'none'"}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

/**
 * A page drawn per request: its scripts carry the request's nonce and whatever they load is trusted through them — and
 * the bar's one script, which the page draws on the server without a nonce, by its hash.
 */
export function pageCsp({ nonce, dev, ...reach }: Readonly<{ nonce: string; dev: boolean }> & Reach): string {
  return policy(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", `'sha256-${BAR_SCRIPT_HASH}'`, ...(dev ? ["'unsafe-eval'"] : [])], dev, reach);
}

/**
 * A page built once: its files from this site and its inline scripts by hash. No `'strict-dynamic'` — it would ignore
 * `'self'` and block the page's own `<script src>` — so no script from any other site can run here either, whoever
 * asks for it. `next.config.ts` puts this on the page with no hashes, which runs nothing inline; `scripts/static-csp.mjs`
 * adds the hashes of the built page, so a build that skips that step fails shut, never open.
 */
export function staticCsp({ hashes = [], ...reach }: Readonly<{ hashes?: readonly string[] }> & Reach = {}): string {
  return policy(["'self'", ...hashes.map((hash) => `'sha256-${hash}'`)], false, reach);
}

/**
 * The service worker's own policy: a worker runs under the policy its script came with, not the page's. It
 * fetches only from this site — the page on a navigation, «No connection», the build's own files, `/api/push` when the
 * browser renews a subscription — so it may reach this site and nothing else, and load nothing at all. Pushes arrive
 * and notifications show through the browser itself, outside any policy. `frame-ancestors 'none'` says nothing to the
 * worker; it is for the page at its address in other letters: on Vercel `/SW.JS` meets this rule, passes the
 * middleware by and is the site's 404 — which no site may frame either.
 */
export const WORKER_CSP = ["default-src 'none'", "connect-src 'self'", "img-src 'self'", "frame-ancestors 'none'"].join('; ');

/** What `/sw.js` carries besides the page's guards: its own policy, and a fresh read on every check for a new worker. */
export const WORKER_HEADERS: readonly { key: string; value: string }[] = [
  { key: 'Content-Security-Policy', value: WORKER_CSP },
  { key: 'Cache-Control', value: 'no-cache' },
];

/**
 * What a file carries in place of a page's policy: it runs nothing, and neither does a 404 at its address — whatever its
 * letters, since the headers' rules match any — and no site may frame it.
 */
export const FILE_HEADERS: readonly { key: string; value: string }[] = [{ key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; frame-ancestors 'none'" }];

/**
 * The site's own files the middleware leaves alone (its matcher) that write no policy of their own: the lists
 * for crawlers, the manifest, the icons, the previews' pictures, the season's snapshots, `/.well-known/*`. They carry
 * `FILE_HEADERS`, as the * pictures' folders do. On Vercel the headers' rules and the matcher match whatever the letters and the routes do not, so
 * `/ROBOTS.TXT` passes the middleware by and is the site's 404: this is the policy it meets there. The files written by a
 * route with a policy of its own — the blog's, the markets', a card's, the widgets' — are not here: two policies on one
 * answer would both be kept (`tests/csp.test.mjs`).
 */
export const FILE_PATHS =
  '(?:robots[.]txt|sitemap[.]xml|manifest[.]webmanifest|favicon[.]ico|icon[.]svg|apple-icon[.]png|(?:(?:apps|trade|docs|points|leaderboard|referrals|portfolio|agents)/)?(?:opengraph|twitter)-image[.]png|(?:points|leaderboard)/latest[.]json|[.]well-known/(?:assetlinks[.]json|security[.]txt))';

/** Pages and answers of the site's own machinery: read by no one from a search. */
export const NOT_IN_SEARCH: readonly { key: string; value: string }[] = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];

/** rxn.gg/admin and its answers: out of search, kept by no cache, and no referrer to another site — `same-origin`, not `no-referrer`: with that a browser posts the desk's own forms with `Origin: null`, and they are refused. */
export const ADMIN_HEADERS: readonly { key: string; value: string }[] = [
  ...NOT_IN_SEARCH,
  { key: 'Cache-Control', value: 'no-store, private' },
  { key: 'Referrer-Policy', value: 'same-origin' },
];

/** The headers every response carries besides the policy. */
export const SECURITY_HEADERS: readonly { key: string; value: string }[] = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

/**
 * A partner's widget (rxn.gg/embed/*): the one kind of page any site may frame — its own policy, apart from every
 * other page's, which says `frame-ancestors 'none'` and is sent with `X-Frame-Options: DENY`. Read only, and nothing to
 * run: no script at all, no form, no request of its own; its one style by hash; its pictures from this site's own
 * address (`origin` — named, not `'self'`: the page is sandboxed, so its own origin is opaque). The policy sandboxes the
 * page wherever it is opened — no script, no form, no cookie or storage of rxn.gg, no reach into the page around it —
 * and lets out one thing: a link the person presses opens rxn.gg in a new tab, outside the sandbox, where the terminal and
 * the wallet sign in the top window, never in a frame.
 */
export function embedCsp({ style, origin, dev = false }: Readonly<{ style: string; origin: string; dev?: boolean }>): string {
  return [
    "default-src 'none'",
    "script-src 'none'",
    `style-src 'sha256-${style}'`,
    `img-src ${origin}`,
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    'frame-ancestors *',
    'sandbox allow-popups allow-popups-to-escape-sandbox',
    // Its every request is to its own address: on https, nothing to upgrade but by mistake; on a plain http stand, nothing to upgrade to.
    ...(dev || !origin.startsWith('https:') ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

/**
 * What a widget's address answers while the build has no widgets (`RXN_EMBED` off) or where it names nothing it shows:
 * a page that runs nothing and that no site may frame — as every page but the widgets.
 */
export const CLOSED_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** A widget's picture badge: an image with no script and nothing it loads; drawn with attributes, no style. */
export const BADGE_CSP = "default-src 'none'";

/**
 * The guards a widget's address carries in place of `SECURITY_HEADERS`, only while the build has widgets
 * (`next.config.ts`, at `WIDGET_PATHS` alone): the same, but for `X-Frame-Options` — it has no value that lets other
 * sites frame a page, so it is left out and `frame-ancestors` in `embedCsp` speaks alone — and with
 * `Cross-Origin-Resource-Policy: cross-origin`, so a site that isolates itself (`Cross-Origin-Embedder-Policy:
 * require-corp`) may load the badge as a picture. That word alone does not let such a site frame a widget: a frame there
 * also needs the widget's own `Cross-Origin-Embedder-Policy`, which no widget sends — on an isolated page a widget stays
 * out, and the badge or the plain link is the way. Out of search: a widget is a part of someone else's page.
 */
export const EMBED_HEADERS: readonly { key: string; value: string }[] = [
  ...SECURITY_HEADERS.filter(({ key }) => key !== 'X-Frame-Options'),
  { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
  ...NOT_IN_SEARCH,
];

/**
 * The addresses of a partner's widgets, the only pages another site may frame — the six widgets, a market's
 * card and a class's screener among them, a prediction event's, and the two badges — as `next.config.ts` writes
 * them after `/`, in small letters.
 *
 * The letters: the headers' rules match whatever they are — on Vercel and in `next start` alike — and so does the
 * middleware's matcher on Vercel (its routes carry no `caseSensitive`, `@vercel/next` writes none even with
 * `experimental.caseSensitiveRoutes`), while the static routes of files tell them apart (a dynamic route does not, so a
 * widget's route checks its own letters: lib/embed/serve.ts `ownAddress`). So `/EMBED/button` meets the widgets'
 * rule, without `X-Frame-Options`, and the site's 404. The matcher therefore never leaves an address under /embed out:
 * the middleware sees each, passes a widget's own address by letter for letter (`isWidgetAddress`) and says
 * `X-Frame-Options: DENY` with its policy, `frame-ancestors 'none'` in it, to every other (`isEmbedPath`).
 */
export const WIDGET_PATHS = 'embed/(?:button|calendar|weekend|arena|event|badge[.]svg|market/[a-z0-9][a-z0-9._-]*|screener/[a-z]+|badge/[a-z0-9][a-z0-9._-]*[.]svg)';

const WIDGET_ADDRESS = new RegExp(`^/${WIDGET_PATHS}$`);

/** A partner's widget at its own address, letter for letter: its route writes its whole answer and policy. */
export function isWidgetAddress(path: string): boolean {
  return WIDGET_ADDRESS.test(path);
}

/** Any address under /embed in any letters: what the middleware DENYs itself while the build has widgets, but a widget's own. */
export function isEmbedPath(path: string): boolean {
  return /^\/embed(?:\/|$)/i.test(path);
}

/** A fresh nonce for one response: 16 random bytes, base64. */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}
