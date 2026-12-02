import { BAR_SCRIPT_HASH } from "../lib/bar/script.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { seekerRelayOf } from "../lib/network.ts";
import { MWA_LOCAL, SEEKER_CONNECT_CSP, SEEKER_RELAY, SEEKER_RELAY_CSP, seekerOrigins, BADGE_CSP, CLOSED_CSP, CONNECT_ORIGINS, connectOrigins, EMBED_HEADERS, embedCsp, FILE_HEADERS, FILE_PATHS, isEmbedPath, isWidgetAddress, newNonce, pageCsp, SECURITY_HEADERS, staticCsp, WIDGET_PATHS, WORKER_HEADERS } from "../lib/csp.ts";
import { networkOf } from "../lib/network.ts";
import { PREFIXED_LOCALES } from "../i18n/config.ts";
import { STATIC_PAGES, TRADER_COOKIE } from "../lib/route.ts";
import { DOC_PATHS } from "../lib/docs/sections.ts";
import { hashOf, inlineScripts, rebuiltPages, strayPages, withHashes } from "../lib/static-csp.mjs";
import { sourceFiles } from "./guard.mjs";
// How Next matches a header's source at run time (`next start`; `server/lib/router-utils/filesystem.js`): whatever the letters.
import pathMatch from "next/dist/shared/lib/router/utils/path-match.js";
// How Next writes the middleware's matcher into the build (`middleware-manifest`), the regexp `@vercel/next` makes a route of.
import pageStaticInfo from "next/dist/build/analysis/get-page-static-info.js";

const { getPathMatch } = pathMatch;
const { getMiddlewareMatchers } = pageStaticInfo;
/** A header rule as Next reads it at run time — and as Vercel does: whatever the letters. */
const rule = (source) => getPathMatch(source, { strict: true, removeUnnamedParams: true });

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const directives = (csp) => Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));

test("the page talks to Hyperliquid's API and socket and to itself — nothing else", () => {
  assert.deepEqual(connectOrigins("mainnet"), ["https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz"]);
  assert.deepEqual(CONNECT_ORIGINS, connectOrigins(networkOf(process.env.NEXT_PUBLIC_RXN_NETWORK)), "the build's own network");
  const d = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet" }));
  assert.deepEqual(d["connect-src"], ["'self'", "https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz"]);
  for (const name of ["default-src", "style-src", "img-src", "font-src", "worker-src", "manifest-src", "base-uri", "form-action"]) {
    // AGG's event covers: one host, in img-src only.
    for (const value of d[name]) assert.ok(["'self'", "'unsafe-inline'", "data:", ...(name === "img-src" ? ["https://assets.agg.market"] : [])].includes(value), `${name}: ${value}`);
  }
  assert.deepEqual(d["frame-src"], ["'none'"]);
  assert.deepEqual(d["object-src"], ["'none'"]);
  assert.deepEqual(d["frame-ancestors"], ["'none'"]);
  assert.ok("upgrade-insecure-requests" in d);
});

test("AGG's check adds Cloudflare's host to the script and the frame of one page only — /agg-check — and only its page loads it", () => {
  const plain = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet" }));
  const check = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", aggCheck: true }));
  assert.deepEqual(check["script-src"], [...plain["script-src"], "https://challenges.cloudflare.com"]);
  assert.deepEqual(check["frame-src"], ["https://challenges.cloudflare.com"]);
  for (const name of ["connect-src", "img-src", "default-src", "form-action", "frame-ancestors"]) assert.deepEqual(check[name], plain[name], name);
  assert.ok(!plain["script-src"].includes("https://challenges.cloudflare.com"));
  assert.match(read("middleware.ts"), /aggCheck: request\.nextUrl\.pathname === '\/agg-check'/);
  const reach = [];
  for (const path of sourceFiles(ROOT)) {
    const file = path.slice(ROOT.length).split(/[\\/]/).join("/").replace(/^\//, "");
    if (file.endsWith(".test.mjs") || file === "lib/csp.ts") continue;
    if (readFileSync(path, "utf8").includes("challenges.cloudflare.com")) reach.push(file);
  }
  assert.deepEqual(reach, ["components/agg-check/AggCheck.tsx"]);
});

test("a testnet build talks to Hyperliquid's testnet and to itself — never to mainnet; a mainnet build never to testnet", () => {
  assert.deepEqual(connectOrigins("testnet"), ["https://api.hyperliquid-testnet.xyz", "wss://api.hyperliquid-testnet.xyz"]);
  const testnet = directives(pageCsp({ nonce: "abc", dev: false, network: "testnet" }));
  assert.deepEqual(testnet["connect-src"], ["'self'", "https://api.hyperliquid-testnet.xyz", "wss://api.hyperliquid-testnet.xyz"]);
  const mainnet = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet" }));
  assert.ok(!mainnet["connect-src"].some((origin) => origin.includes("testnet")));
  // The wallet is the browser's own (EIP-1193): trading widens nothing else — no frame, no script, no picture from elsewhere.
  for (const name of ["script-src", "img-src", "frame-src", "font-src", "style-src", "form-action"]) assert.deepEqual(testnet[name], mainnet[name], name);
});

test("WalletConnect widens the reach by its relay, RPC and Verify only — and only in a build that offers it", () => {
  assert.deepEqual(connectOrigins("mainnet", [], true), ["https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz", "wss://relay.walletconnect.org", "https://rpc.walletconnect.org", "https://verify.walletconnect.org"]);
  const on = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", walletConnect: true }));
  const off = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", walletConnect: false }));
  assert.deepEqual(on["connect-src"].filter((o) => !off["connect-src"].includes(o)), ["wss://relay.walletconnect.org", "https://rpc.walletconnect.org", "https://verify.walletconnect.org"]);
  // No script, no picture from WalletConnect: the code is drawn by the page, the wallets' marks are this site's. One
  // frame — its Verify, which vouches for rxn.gg to the wallet — and none at all without WalletConnect.
  for (const name of ["script-src", "img-src", "font-src", "style-src", "form-action", "object-src", "frame-ancestors"]) assert.deepEqual(on[name], off[name], name);
  assert.deepEqual(on["frame-src"], ["https://verify.walletconnect.org"]);
  assert.deepEqual(off["frame-src"], ["'none'"]);
  assert.ok(!staticCsp({ network: "mainnet" }).includes("walletconnect"), "a build without the project id names none");
  assert.match(read("next.config.ts"), /walletConnect: WALLET_CONNECT/);
});

test('RXN Assistant frames only its own panel, and only in a build that offers it', () => {
  const of = (reach) => directives(pageCsp({ nonce: 'n', dev: false, ...reach }));
  assert.deepEqual(of({ ai: false, walletConnect: false })['frame-src'], ["'none'"]);
  assert.deepEqual(of({ ai: true, walletConnect: false })['frame-src'], ["'self'"]);
  assert.deepEqual(of({ ai: true, walletConnect: true })['frame-src'], ["'self'", 'https://verify.walletconnect.org']);
  assert.deepEqual(of({ ai: true, walletConnect: false, aggCheck: true })['frame-src'], ['https://challenges.cloudflare.com']);
});

test("scripts: only the page's own, by the request's nonce, and RXN's one bar's by its hash; nothing evaluated in production", () => {
  const d = directives(pageCsp({ nonce: "abc", dev: false }));
  assert.deepEqual(d["script-src"], ["'self'", "'nonce-abc'", "'strict-dynamic'", `'sha256-${BAR_SCRIPT_HASH}'`]);
  const all = Object.values(d).flat();
  for (const banned of ["*", "http:", "https:", "'unsafe-eval'", "blob:"]) assert.ok(!all.includes(banned), banned);
  assert.ok(!d["script-src"].includes("'unsafe-inline'"));
  // Development only: the dev server's evaluated modules and its socket.
  const dev = directives(pageCsp({ nonce: "abc", dev: true }));
  assert.ok(dev["script-src"].includes("'unsafe-eval'"));
  assert.ok(dev["connect-src"].includes("ws:"));
  assert.ok(!("upgrade-insecure-requests" in dev), "the dev server is plain http on localhost");
});

test("a fresh nonce for every response", () => {
  const seen = new Set(Array.from({ length: 50 }, () => newNonce()));
  assert.equal(seen.size, 50);
  for (const n of seen) assert.match(n, /^[A-Za-z0-9+/]{22}==$/);
});

test("the middleware puts the policy on the page and on the request Next reads its nonce from", () => {
  const mw = read("middleware.ts");
  assert.match(mw, /headers\.set\('Content-Security-Policy', csp\)/);
  assert.match(mw, /response\.headers\.set\('Content-Security-Policy', csp\)/);
  assert.match(mw, /pageCsp\(\{ nonce: newNonce\(\)/);
  // A page that takes a nonce is drawn per request: Next can only put a request's nonce on scripts it writes for that request.
  for (const page of ["app/(site)/trade/page.tsx", "app/(site)/window/page.tsx", "app/(site)/offline/page.tsx", "app/(site)/desktop/page.tsx", "app/(site)/[...missing]/page.tsx"]) assert.match(read(page), /export const dynamic = 'force-dynamic'/, page);
  assert.doesNotMatch(read("app/(site)/not-found.tsx"), /headers\(\)/, "Next draws it with every page, and would pull the static ones along");
  assert.doesNotMatch(read("components/Root.tsx"), /headers\(\)/, "the layout draws no page per request");
});

test("a page built once: no nonce and no inline script but by hash — never 'unsafe-inline', never another site", () => {
  const d = directives(staticCsp({ hashes: ["abc=", "def="] }));
  assert.deepEqual(d["script-src"], ["'self'", "'sha256-abc='", "'sha256-def='"]);
  // Without its hashes, the policy runs nothing inline: a build that missed `scripts/static-csp.mjs` fails shut.
  assert.deepEqual(directives(staticCsp())["script-src"], ["'self'"]);
  // The build's reach, with deposits named: Unit as on the pages with a nonce.
  const reach = { network: "mainnet", deposits: ["unit"] };
  assert.deepEqual(directives(staticCsp(reach))["connect-src"], directives(pageCsp({ nonce: "abc", dev: false, ...reach }))["connect-src"]);
  assert.ok(directives(staticCsp(reach))["connect-src"].includes("https://api.hyperunit.xyz"));
  assert.match(read("next.config.ts"), /staticCsp\(\{ network: ENV\.NEXT_PUBLIC_RXN_NETWORK, deposits: depositsIn\(ENV\.NEXT_PUBLIC_RXN_DEPOSITS\), walletConnect: WALLET_CONNECT, seeker: ENV\.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on', relay: ENV\.NEXT_PUBLIC_RXN_SEEKER_RELAY === 'on', privy: ENV\.NEXT_PUBLIC_RXN_PRIVY === 'on', aggSelf: ENV\.NEXT_PUBLIC_RXN_AGG_SELF_CUSTODY === 'on', polymarketTrade: ENV\.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'trade' \}\)/);
  // Everything but the scripts is the policy of the pages with a nonce.
  const nonce = directives(pageCsp({ nonce: "abc", dev: false }));
  for (const name of Object.keys(nonce)) if (name !== "script-src") assert.deepEqual(d[name], nonce[name], name);
  assert.deepEqual(Object.keys(d), Object.keys(nonce));
  for (const banned of ["*", "http:", "https:", "'unsafe-eval'", "'unsafe-inline'", "blob:", "data:"]) assert.ok(!d["script-src"].includes(banned), banned);
});

test("the middleware leaves a page built once to the policy of its build, the door first, and takes it only in production", () => {
  // English's, then each language's served under its prefix.
  const english = ["/", ...DOC_PATHS, "/docs/api", "/points", "/leaderboard", "/apps", "/about", "/brand", "/changelog", "/roadmap", "/security", "/status", "/support", "/legal", "/terms", "/privacy", "/risk", "/cookies", "/restricted", "/disclaimer", "/contact"];
  assert.deepEqual(STATIC_PAGES, [...english, ...PREFIXED_LOCALES.flatMap((l) => english.map((p) => (p === "/" ? `/${l}` : `/${l}${p}`)))]);
  const mw = read("middleware.ts");
  assert.match(mw, /if \(to\) \{[\s\S]*return response;\s*\}\s*if \(STATIC_PAGES\.includes\(request\.nextUrl\.pathname\)\) return NextResponse\.next\(\);[\s\S]*pageCsp/);
  // A page built once skips the middleware — it costs each visit a trip of over 100 ms — but for the front door.
  const general = new RegExp(`^${mw.match(/source: '([^']+)'/)[1]}$`);
  for (const page of STATIC_PAGES) assert.equal(general.test(page), false, page);
  for (const page of ["/trade", "/window", "/offline", "/no-such-page", "/docs/x", "/docsx", "/points/x", "/pointsx", "/points/latest.jsonx", "/leaderboard/x", "/leaderboardx", "/leaderboard/latest.jsonx", "/apps/x", "/appsx", "/terms/x", "/termsx", "/uk/risk/x", "/riskx", "/about/x", "/statusx", "/uk/security/x", "/.well-known/security.txtx"]) assert.equal(general.test(page), true, page);
  assert.equal(general.test("/points/latest.json"), false, "the snapshot the page reads is a file, not a page");
  assert.equal(general.test("/leaderboard/latest.json"), false, "so are the tables the leaderboard reads");
  assert.equal(general.test("/.well-known/security.txt"), false, "security.txt is plain text, no page");
  assert.ok(!mw.includes(`key: '${TRADER_COOKIE}'`), "the trader's mark never moves the landing");
  for (const word of ["market", "tab"]) assert.ok(mw.includes(`{ source: '/', has: [{ type: 'query', key: '${word}' }] }`), word);
  const config = read("next.config.ts");
  assert.match(config, /process\.env\.NODE_ENV === 'production' \? STATIC_PAGES\.map\(\(source\) => \(\{ source, headers: \[\{ key: 'Content-Security-Policy', value: staticCsp\(/);
  for (const page of ["app/(site)/page.tsx", "app/(site)/docs/page.tsx", "app/(site)/points/page.tsx", "app/(site)/leaderboard/page.tsx", "app/(site)/apps/page.tsx", ...english.slice(5).map((p) => `app/(site)${p}/page.tsx`)]) assert.match(read(page), /export const dynamic = 'error'/, page);
  assert.equal(JSON.parse(read("package.json")).scripts.build, "next build && node scripts/static-csp.mjs");
  assert.equal(JSON.parse(read("vercel.json")).buildCommand, "npm run build", "Vercel can't skip the step");
  assert.doesNotMatch(mw, /missing:/, "no header takes a page past the middleware and its policy");
});

test("the terminal never takes the static policy: the page with the wallet stays on its nonce and 'strict-dynamic'", () => {
  assert.ok(!STATIC_PAGES.includes("/trade"));
  assert.ok(!STATIC_PAGES.includes("/window"));
  assert.match(pageCsp({ nonce: "abc", dev: false }), /script-src 'self' 'nonce-abc' 'strict-dynamic' 'sha256-[A-Za-z0-9+/=]+';/);
  // A page reached by the router keeps the policy of the page before it: every way between pages here is a page load.
  const soft = sourceFiles(ROOT).filter((file) => /from ['"]next\/link['"]|useRouter\(|router\.push/.test(readFileSync(file, "utf8")));
  assert.deepEqual(soft, []);
});

test("the built page's inline scripts are found and hashed as the browser hashes them; a data block and a file are not", () => {
  const html = `<html><head><script src="/a.js" async=""></script><script type="application/ld+json">{"a":1}</script></head><body><script>one()</script><script>self.__next_f.push([1,"é"])</script><script async src='/b.js'></script><script type="module">two()</script></body></html>`;
  assert.deepEqual(inlineScripts(html), ["one()", 'self.__next_f.push([1,"é"])', "two()"]);
  assert.deepEqual(inlineScripts('<script data-src="x" data-type="y">three()</script>'), ["three()"], "only the attributes themselves count");
  assert.equal(hashOf("alert('Hello, world.');"), "qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng=", "the example of the CSP specification");
  assert.equal(hashOf("a\r\nb"), hashOf("a\nb"));
});

test("the build's routes get each page's hashes, and anything off stops the build", () => {
  const rule = (source, value) => ({ source, regex: "x", headers: [{ key: "Content-Security-Policy", value }] });
  const routes = { version: 3, headers: [{ source: "/:path*", regex: "y", headers: [{ key: "X-Frame-Options", value: "DENY" }] }, rule("/", staticCsp())] };
  const out = withHashes(routes, ["/"], () => "<script>a()</script><script>a()</script><script>b()</script>");
  assert.equal(out.headers[0], routes.headers[0], "another rule stays as it is");
  assert.deepEqual(directives(out.headers[1].headers[0].value)["script-src"], ["'self'", `'sha256-${hashOf("a()")}'`, `'sha256-${hashOf("b()")}'`]);
  assert.throws(() => withHashes(routes, ["/"], () => null), /not a page built once/);
  assert.throws(() => withHashes(routes, ["/"], () => "<p>no scripts</p>"), /no inline scripts/);
  assert.throws(() => withHashes(routes, ["/", "/docs"], () => "<script>a()</script>"), /\/docs: no rule/);
  assert.throws(() => withHashes({ headers: [rule("/", "script-src 'self' 'unsafe-inline'; default-src 'self'")] }, ["/"], () => "<script>a()</script>"), /not the built page's/);
});

test("a page built again after the build would outlive its hashes: ISR and on-demand pages stop the build", () => {
  assert.deepEqual(rebuiltPages({ routes: { "/": { initialRevalidateSeconds: false }, "/docs": { initialRevalidateSeconds: false } }, dynamicRoutes: {} }, ["/", "/docs"]), []);
  assert.deepEqual(rebuiltPages({ routes: { "/": { initialRevalidateSeconds: false }, "/news": { initialRevalidateSeconds: 60 } }, dynamicRoutes: {} }, ["/", "/news"]), ["/news"]);
  assert.deepEqual(rebuiltPages({ routes: {}, dynamicRoutes: { "/news/[slug]": {} } }, []), ["/news/[slug]"]);
  assert.match(read("scripts/static-csp.mjs"), /if \(rebuilt\.length\) throw/);
});

test("a page built as HTML must be on the list: a stray one would have its scripts blocked by the middleware's nonce", () => {
  const html = new Set(["/", "/docs", "/news", "/_not-found"]);
  assert.deepEqual(strayPages(["/", "/docs", "/news", "/_not-found", "/robots.txt", "/opengraph-image.png"], ["/", "/docs"], (page) => html.has(page)), ["/news"]);
  assert.deepEqual(strayPages(["/", "/docs", "/_not-found", "/robots.txt"], ["/", "/docs"], (page) => html.has(page)), []);
  const step = read("scripts/static-csp.mjs");
  assert.match(step, /if \(stray\.length\) throw/);
  assert.doesNotMatch(step, /process\.argv/, "the step always runs when it is called");
});

test("every response carries the other guards: no sniffing, no framing, no referrer to other sites, no device access", () => {
  const h = Object.fromEntries(SECURITY_HEADERS.map(({ key, value }) => [key, value]));
  assert.equal(h["X-Content-Type-Options"], "nosniff");
  assert.equal(h["X-Frame-Options"], "DENY");
  assert.equal(h["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.match(h["Permissions-Policy"], /camera=\(\).*microphone=\(self\).*geolocation=\(\)/);
  assert.match(h["Strict-Transport-Security"], /^max-age=\d+/);
  assert.match(read("next.config.ts"), /headers: \[\.\.\.SECURITY_HEADERS\]/);
  assert.ok(ROOT.length > 0);
});

test("the core chart's indicators run in a worker from this site's own file: no worker from a blob, the policy stays as it is", () => {
  const d = directives(pageCsp({ nonce: "abc", dev: false }));
  assert.deepEqual(d["worker-src"], ["'self'"]);
  const chart = read("components/chart/SuperChart.tsx");
  assert.match(chart, /indicatorWorker=\{indicatorWorker\}/);
  assert.match(chart, /new Worker\(new URL\('\.\/indicator-worker\.ts', import\.meta\.url\)/);
  assert.match(read("components/chart/indicator-worker.ts"), /startIndicatorWorker\(self/);
});

test("a way to deposit opens the policy to its own service only, on the build's network, only when the build offers it", () => {
  const connect = (network, deposits) => directives(pageCsp({ nonce: "abc", dev: false, network, deposits }))["connect-src"];
  assert.deepEqual(connect("mainnet", []), ["'self'", "https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz"], "nothing offered, nothing opened");
  assert.deepEqual(connect("mainnet", ["unit"]), ["'self'", "https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz", "https://api.hyperunit.xyz"]);
  assert.deepEqual(connect("mainnet", ["exchange"]), connect("mainnet", ["unit"]), "the exchange's addresses are Unit's");
  assert.deepEqual(connect("testnet", ["unit", "arbitrum", "exchange"]), ["'self'", "https://api.hyperliquid-testnet.xyz", "wss://api.hyperliquid-testnet.xyz", "https://api.hyperunit-testnet.xyz"]);
  // Arbitrum's bridge talks through the wallet's own node; the router through this site's server.
  assert.deepEqual(connect("mainnet", ["arbitrum", "route"]), connect("mainnet", []));
  // A way to deposit widens nothing else: no script, frame or picture from elsewhere.
  const all = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", deposits: ["unit", "arbitrum", "route", "exchange"] }));
  const none = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", deposits: [] }));
  for (const name of ["script-src", "img-src", "frame-src", "font-src", "style-src", "form-action", "default-src"]) assert.deepEqual(all[name], none[name], name);
});

test("rxn.gg/markets passes the middleware by at its own addresses, in small letters: its own policy stands; the rest meets the middleware", () => {
  const mw = read("middleware.ts");
  const general = new RegExp(`^${mw.match(/source: '([^']+)'/)[1]}$`);
  for (const path of ["/markets", "/markets/btc", "/markets/xyz-nvda", "/markets/kpepe", "/markets/opengraph-image.png", "/markets/twitter-image.png"]) assert.equal(general.test(path), false, path);
  // Another way of writing a market goes through and is led to the page's own address (lib/markets/serve.ts); anything deeper is the 404 page.
  for (const path of ["/markets/BTC", "/markets/xyz:NVDA", "/markets/btc/x", "/marketsx", "/markets/-x"]) assert.equal(general.test(path), true, path);
  for (const route of ["app/markets/route.ts", "app/markets/[market]/route.ts"]) {
    assert.match(read(route), /export const dynamic = 'force-dynamic'/, route);
    assert.match(read(route), /from '@\/lib\/markets\/serve'/, route);
  }
  assert.ok(!STATIC_PAGES.some((page) => page.startsWith("/markets")), "no market page is built once: its numbers are the minute's");
});

test("a HIP-3 venue's page, rxn.gg/dex/<name>, passes the middleware by at its own address in small letters, named before the docs", () => {
  const mw = read("middleware.ts");
  const source = mw.match(/source: '([^']+)'/)[1];
  const general = new RegExp(`^${source}$`);
  for (const path of ["/dex/xyz", "/dex/flx", "/dex/km", "/dex/abcdefghijklmnop"]) assert.equal(general.test(path), false, path);
  // Another way of writing a venue goes through and is led to the page's own address (lib/dex/serve.ts); anything else is the 404 page.
  for (const path of ["/dex", "/dex/", "/dex/XYZ", "/dex/xyz/x", "/dex/xyz-nvda", "/dexx", "/dex/abcdefghijklmnopq", "/dex/x.y"]) assert.equal(general.test(path), true, path);
  assert.ok(source.indexOf("dex/[a-z0-9]{1,16}$|") < source.indexOf("docs(?:"), "in the list's order: dex before docs");
  for (const locale of ["uk", "zh"]) {
    assert.equal(general.test(`/${locale}/dex/xyz`), false, locale);
    assert.equal(general.test(`/${locale}/dex/xyz/x`), true, locale);
  }
  assert.ok(mw.includes("if (/^\\/dex\\/[a-z0-9]{1,16}$/.test(request.nextUrl.pathname)) return NextResponse.next();"), "the venue's own policy, never the nonce's, past the language door");
  for (const route of ["app/dex/[dex]/route.ts", "app/uk/dex/[dex]/route.ts"]) {
    assert.match(read(route), /export const dynamic = 'force-dynamic'/, route);
    assert.match(read(route), /from '@\/lib\/dex\/serve'/, route);
  }
  assert.ok(!STATIC_PAGES.some((page) => page.startsWith("/dex")), "no venue's page is built once: its numbers are the minute's");
});

test("a card's link, rxn.gg/s/<id>, and its picture pass the middleware by: their own policy stands", () => {
  const mw = read("middleware.ts");
  const general = new RegExp(`^${mw.match(/source: '([^']+)'/)[1]}$`);
  for (const path of ["/s/AbCdEfGh_-012345", "/s/AbCdEfGh_-012345/card.png", "/s/AbCdEfGh_-012345/card.jpg"]) assert.equal(general.test(path), false, path);
  for (const path of ["/s/short", "/s/AbCdEfGh_-0123456", "/s/AbCdEfGh_-012345/x.png", "/sx", "/s/AbCdEfGh_-012345/card.gif"]) assert.equal(general.test(path), true, path);
  for (const route of ["app/s/[id]/route.ts", "app/s/[id]/[file]/route.ts"]) {
    assert.match(read(route), /export const dynamic = 'force-dynamic'/, route);
    assert.match(read(route), /from '@\/lib\/share\/serve'/, route);
  }
  assert.ok(!STATIC_PAGES.some((page) => page.startsWith("/s/")));
});

test("rxn.gg/news passes the middleware by at the addresses it answers: its own policy stands; anything deeper meets the 404 with its nonce", () => {
  const mw = read("middleware.ts");
  const general = new RegExp(`^${mw.match(/source: '([^']+)'/)[1]}$`);
  for (const path of ["/news", "/news/hip3-weekend-volume-sep-oct-2026", "/news/hip3-weekend-volume-sep-oct-2026/image.png", "/news/latest.json", "/news/methodology", "/news/how-we-work", "/news/authors/rxn-data-desk", "/news/sitemap.xml", "/news/rss.xml", "/news/cards/weekend_move-xyz-nvda-20261031-1850-16x9.png", "/fonts/hubot-sans-5.3.0.woff2"]) {
    assert.equal(general.test(path), false, path);
  }
  for (const path of ["/news/a/b", "/news/a/image.jpg", "/news/latest.jsonx", "/news/authors/x/y", "/news/cards/x.jpg", "/newsx", "/news/Upper", "/fonts/x.ttf", "/fonts/OFL-hubot-sans.txt"]) assert.equal(general.test(path), true, path);
  // Each address the matcher passes by is a route that writes its own policy, never a page of Next's.
  for (const route of ["app/news/route.ts", "app/news/[slug]/route.ts", "app/news/[slug]/image.png/route.tsx", "app/news/latest.json/route.ts", "app/news/authors/[author]/route.ts", "app/news/methodology/route.ts", "app/news/how-we-work/route.ts", "app/news/sitemap.xml/route.ts", "app/news/rss.xml/route.ts", "app/news/cards/[file]/route.ts"]) {
    assert.match(read(route), /export const dynamic = 'force-dynamic'/, route);
    assert.match(read(route), /from '@\/lib\/news\/serve'/, route);
  }
  assert.ok(!STATIC_PAGES.some((page) => page.startsWith("/news")), "no news page is built once: an article comes without a deploy");
  const config = read("next.config.ts");
  assert.match(config, /\{ source: '\/fonts\/:path\*', headers: \[\.\.\.FILE_HEADERS\] \}/);
  assert.match(config, /source: '\/fonts\/:name\(\[a-z-\]\+-.*woff2\)', headers: \[\{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' \}\]/, "kept for good: a face named by its version, never a 404 or the licence");
  assert.match(config, /outputFileTracingIncludes: \{\s*'\/news': \['\.\/content\/news\/\*\*\/\*'\]/, "the articles go with the server's files");
  assert.match(config, /outputFileTracingExcludes: \{\s*'\/news': \['\.\/lib\/news\/fixtures\/\*\*\/\*'\]/, "the fixtures never do");
});

/** A partner's widgets at their own addresses: the eight routes, a market and a class each way of writing. */
const WIDGET_ADDRESSES = ["/embed/button", "/embed/calendar", "/embed/weekend", "/embed/arena", "/embed/badge.svg", "/embed/market/btc", "/embed/market/xyz-nvda", "/embed/screener/stocks", "/embed/badge/btc.svg", "/embed/badge/xyz-nvda.svg"];
/** …and the same in other letters, with a language, deeper or shorter: pages no site may frame. */
const NOT_WIDGETS = ["/EMBED/button", "/embed/BUTTON", "/Embed/x", "/Embed/Calendar", "/EMBED/badge.svg", "/embed/Badge.svg", "/Embed/market/btc", "/embed/market/BTC", "/embed/screener/Stocks", "/EMBED", "/Embed", "/embed", "/embed/x", "/embed/market/btc/x", "/embed/buttonx", "/embed/badge/btc.png", "/uk/embed/button", "/UK/EMBED/BUTTON", "/uk/Embed/button", "/embedded", "/embedx"];

test("only a partner's widgets may be framed by another site — their own policy, at their own addresses; every other page stays DENY'd", () => {
  const mw = read("middleware.ts");
  const general = new RegExp(`^${mw.match(/source: '([^']+)'/)[1]}$`);
  // The middleware sees every address under /embed, the widgets' among them — its matcher leaves none out, in any letters…
  for (const path of [...WIDGET_ADDRESSES, ...NOT_WIDGETS, "/embed/"]) assert.equal(general.test(path), true, path);
  assert.doesNotMatch(mw.match(/source: '([^']+)'/)[1], /embed/, "the matcher names nothing under /embed");
  // …and passes a widget's own address by first thing, letter for letter: its route writes its own policy (lib/embed/serve.ts).
  assert.match(mw, /export function middleware\(request: NextRequest\) \{\s*(?:\/\*[\s\S]*?\*\/\s*)?if \(isWidgetAddress\(request\.nextUrl\.pathname\)\) return NextResponse\.next\(\);/);
  for (const path of WIDGET_ADDRESSES) assert.equal(isWidgetAddress(path), true, path);
  for (const path of NOT_WIDGETS) assert.equal(isWidgetAddress(path), false, path);
  for (const route of ["app/embed/button/route.ts", "app/embed/market/[market]/route.ts", "app/embed/screener/[class]/route.ts", "app/embed/calendar/route.ts", "app/embed/weekend/route.ts", "app/embed/arena/route.ts", "app/embed/badge.svg/route.ts", "app/embed/badge/[file]/route.ts"]) {
    assert.match(read(route), /export const dynamic = 'force-dynamic'/, route);
    assert.match(read(route), /from '@\/lib\/embed\/serve'/, route);
  }
  assert.ok(!STATIC_PAGES.some((page) => page.startsWith("/embed")), "no widget is built once: its numbers are the minute's");
  // The headers: X-Frame-Options left out at the widgets' own addresses only, and only while the build has widgets — else one rule, DENY'd.
  const config = read("next.config.ts");
  assert.match(config, /ENV\.NEXT_PUBLIC_RXN_EMBED === 'on'\s*\?\s*\[\s*\{ source: `\/:path\(\(\?!\$\{WIDGET_PATHS\}\$\)\.\*\)`, headers: \[\.\.\.SECURITY_HEADERS\] \},\s*\{ source: `\/:path\(\$\{WIDGET_PATHS\}\)`, headers: \[\.\.\.EMBED_HEADERS\] \},\s*\]\s*:\s*\[\{ source: '\/:path\*', headers: \[\.\.\.SECURITY_HEADERS\] \}\]/);
  const others = rule(`/:path((?!${WIDGET_PATHS}$).*)`);
  const widgets = rule(`/:path(${WIDGET_PATHS})`);
  for (const path of WIDGET_ADDRESSES) {
    assert.equal(others(path), false, `${path}: no X-Frame-Options`);
    assert.notEqual(widgets(path), false, `${path}: the widgets' guards`);
  }
  for (const path of ["/", "/trade", "/referrals", "/uk/referrals", "/embedded", "/markets/btc", "/r/alpha", "/api/partners", "/embed", "/embed/", "/embed/x", "/embed/market/btc/x", "/embed/buttonx", "/embed/badge/btc.png", "/uk/embed/button"]) {
    assert.notEqual(others(path), false, `${path} keeps X-Frame-Options`);
    assert.equal(widgets(path), false, path);
  }
  // Another letter case: the headers' rule takes it for a widget's, X-Frame-Options left out — so the middleware says DENY
  // itself, to any address under /embed it does not pass by, beside its `frame-ancestors 'none'`.
  assert.equal(others("/EMBED/button"), false, "why the middleware must: the headers' rule does not tell the letters apart");
  assert.match(mw, /if \(EMBED && isEmbedPath\(request\.nextUrl\.pathname\)\) response\.headers\.set\('X-Frame-Options', 'DENY'\);/);
  for (const path of NOT_WIDGETS.filter((p) => /^\/embed(?:\/|$)/i.test(p))) assert.equal(isEmbedPath(path), true, path);
  for (const path of ["/embedded", "/embedx", "/uk/embed/button", "/r/embed"]) assert.equal(isEmbedPath(path), false, path);
  // The cabinet frames the partner's own widgets for its preview: `'self'`, on /referrals only, only in a build with widgets.
  assert.match(mw, /const widgets = EMBED && \/\^\(\?:\\\/\[a-z\]\{2\}\)\?\\\/referrals\$\/\.test\(request\.nextUrl\.pathname\);/);
  assert.match(mw, /pageCsp\(\{ nonce: newNonce\(\), dev: process\.env\.NODE_ENV === 'development', aggCheck: request\.nextUrl\.pathname === '\/agg-check', widgets \}\)/);
});

/**
 * What answers an address, header by header, on Vercel and on `next start`. On Vercel each header rule and each
 * matcher of the middleware is a route of `.vercel/output/config.json` that `@vercel/next` writes with no `caseSensitive`,
 * and Vercel's router matches such a route whatever the letters (its own local router: the route's `src` with the flag
 * `i`); the routes of files tell the letters apart. `next start` matches the header rules whatever the letters too
 * (`getPathMatch`), the matcher letter for letter. Checked on the build's own output
 * too; here, the same rules on the sources. The middleware's matcher is
 * read from `middleware.ts` and compiled by Next's own `getMiddlewareMatchers`, as the build writes it.
 */
function served(path, { embed, platform }) {
  const flags = platform === "vercel" ? "i" : "";
  const headers = new Map();
  const policies = [];
  const set = (list) => {
    for (const { key, value } of list) {
      if (key.toLowerCase() === "content-security-policy") policies.push(value);
      else headers.set(key.toLowerCase(), value);
    }
  };
  // The header rules of next.config.ts, in its order; the last one of a key wins, the policies all stand.
  const rules = [
    ...(embed ? [[`/:path((?!${WIDGET_PATHS}$).*)`, SECURITY_HEADERS], [`/:path(${WIDGET_PATHS})`, EMBED_HEADERS]] : [["/:path*", SECURITY_HEADERS]]),
    ["/sw.js", WORKER_HEADERS],
    ["/icons/:path*", FILE_HEADERS],
    ["/landing/:path*", FILE_HEADERS],
    ["/wallets/:path*", FILE_HEADERS],
    [`/:path(${FILE_PATHS})`, FILE_HEADERS],
    ["/fonts/:path*", FILE_HEADERS],
    ...STATIC_PAGES.map((page) => [page, [{ key: "Content-Security-Policy", value: staticCsp() }]]),
  ];
  for (const [source, list] of rules) if (rule(source)(path) !== false) set(list);
  const matcher = getMiddlewareMatchers([{ source: read("middleware.ts").match(/source: '([^']+)'/)[1] }], {})[0];
  const middleware = new RegExp(matcher.regexp, flags).test(path);
  const widget = isWidgetAddress(path);
  if (middleware && !widget && !STATIC_PAGES.includes(path) && !/^\/markets(?:\/|$)/.test(path) && !/^\/news(?:\/category\/[a-z0-9-]+|\/authors\/[a-z0-9-]+|\/[a-z0-9-]+)?$/.test(path)) {
    policies.push(pageCsp({ nonce: "n", dev: false }));
    if (embed && isEmbedPath(path)) headers.set("x-frame-options", "DENY");
  }
  // A widget's route, reached by its own letters only (lib/embed/serve.ts): the widget, or the 404 of a build without widgets.
  if (widget && embed) policies.push(path.endsWith(".svg") ? BADGE_CSP : embedCsp({ style: "s", origin: "https://rxn.gg" }));
  if (widget && !embed) {
    policies.push(CLOSED_CSP);
    headers.set("x-frame-options", "DENY");
  }
  return { middleware, headers, ancestors: policies.map((p) => directives(p)["frame-ancestors"]?.join(" ") ?? null) };
}

/** Each address the middleware's matcher leaves out, one for each of its parts, and which of them write a policy of their own. */
const LEFT_OUT = [
  ["/", "static"], ["/docs", "static"], ["/docs/fees", "static"], ["/apps", "static"], ["/about", "static"], ["/legal", "static"], ["/uk", "static"], ["/uk/docs/fees", "static"], ["/uk/points", "static"],
  ["/uk/markets", "own"], ["/uk/markets/btc", "own"], ["/uk/news", "own"], ["/uk/news/a-story", "own"], ["/uk/news/category/research", "own"], ["/uk/news/authors/rxn-data-desk", "own"],
  ["/apps/opengraph-image.png", "file"], ["/points", "static"], ["/points/latest.json", "file"], ["/leaderboard", "static"], ["/leaderboard/latest.json", "file"],
  ["/_next/static/chunks/main.js", "next"], ["/_next/image", "next"], ["/icon.svg", "file"], ["/apple-icon.png", "file"], ["/favicon.ico", "file"], ["/icons/icon-192.png", "file"], ["/landing/hero.jpg", "file"], ["/wallets/phantom.svg", "file"],
  ["/opengraph-image.png", "file"], ["/twitter-image.png", "file"], ["/trade/opengraph-image.png", "file"], ["/trade/twitter-image.png", "file"], ["/docs/opengraph-image.png", "file"], ["/docs/twitter-image.png", "file"], ["/referrals/twitter-image.png", "file"],
  ["/manifest.webmanifest", "file"], ["/.well-known/assetlinks.json", "file"], ["/.well-known/security.txt", "file"], ["/robots.txt", "file"], ["/sitemap.xml", "file"], ["/sw.js", "file"], ["/fonts/hubot-sans-5.3.0.woff2", "file"],
  ["/news", "own"], ["/news/a-story", "own"], ["/news/a-story/image.png", "own"], ["/news/latest.json", "own"], ["/news/authors/rxn-data-desk", "own"], ["/news/category/research", "own"], ["/news/rss.xml", "own"], ["/news/cards/weekend-16x9.png", "own"],
  ["/dex/xyz", "own"], ["/uk/dex/xyz", "own"],
  ["/markets", "own"], ["/markets/btc", "own"], ["/markets/btc/og.png", "own"], ["/s/AbCdEfGhIjKlMnOp", "own"], ["/s/AbCdEfGhIjKlMnOp/card.png", "own"],
  // A trade's replay: its page in English and in a language, and its card.
  ["/replay/AbCdEfGhIjKlMnOp", "own"], ["/replay/AbCdEfGhIjKlMnOp/card.png", "own"], ["/uk/replay/AbCdEfGhIjKlMnOp", "own"],
  // The lessons by level: written whole by the server with the blog's own policy, in English and in a language.
  ["/learn", "own"], ["/uk/learn", "own"],
];

test("on Vercel as on `next start`, every address but a widget's own — in any letters, with a language — is DENY'd and says frame-ancestors 'none'", () => {
  const source = read("middleware.ts").match(/source: '([^']+)'/)[1];
  // Each part of the matcher's list has its address here (a new part needs one), and each such address passes the middleware by.
  const body = source.slice("/((?!".length, -").*)".length);
  const parts = [];
  for (let depth = 0, from = 0, i = 0; i <= body.length; i++) {
    if (i === body.length || (body[i] === "|" && depth === 0)) (parts.push(body.slice(from, i)), (from = i + 1));
    else if (body[i] === "(") depth++;
    else if (body[i] === ")") depth--;
  }
  for (const part of parts) assert.ok(LEFT_OUT.some(([path]) => new RegExp(`^(?:${part})`).test(path.slice(1))), `an address for ${part}`);
  for (const [path] of LEFT_OUT) assert.equal(served(path, { embed: true, platform: "next" }).middleware, false, path);
  // The site's own files that write no policy carry a file's (`FILE_PATHS`), left out of the middleware — never two policies on one answer.
  for (const [path, kind] of LEFT_OUT) if (kind === "file") assert.ok(served(path, { embed: true, platform: "next" }).ancestors.includes("'none'"), path);
  assert.match(read("next.config.ts"), /\{ source: `\/:path\(\$\{FILE_PATHS\}\)`, headers: \[\.\.\.FILE_HEADERS\] \}/);
  for (const [, list] of [["file", FILE_HEADERS], ["worker", WORKER_HEADERS]]) assert.deepEqual(directives(list.find(({ key }) => key === "Content-Security-Policy").value)["frame-ancestors"], ["'none'"]);

  const pages = ["/trade", "/portfolio", "/referrals", "/uk/trade", "/uk/referrals", "/window", "/agents", "/r/alpha", "/no-such-page"];
  const spellings = (path) => [path, path.toUpperCase(), path.replace(/(^|\/)([a-z])/g, (_, s, c) => s + c.toUpperCase())];
  for (const platform of ["vercel", "next"]) {
    for (const embed of [true, false]) {
      const at = `${platform}, RXN_EMBED ${embed ? "on" : "off"}`;
      // A widget's own address: framed with its own policy alone, `X-Frame-Options` left out — or, without widgets, a 404 DENY'd.
      for (const path of WIDGET_ADDRESSES) {
        const s = served(path, { embed, platform });
        assert.deepEqual(s.ancestors, embed ? [path.endsWith(".svg") ? null : "*"] : ["'none'"], `${at}: ${path}`);
        assert.equal(s.headers.get("x-frame-options"), embed ? undefined : "DENY", `${at}: ${path}`);
      }
      // Every other spelling of a widget, every page, every page in other letters: DENY, and only 'none' for frame-ancestors.
      const rest = [...NOT_WIDGETS, ...pages.flatMap(spellings), ...WIDGET_ADDRESSES.flatMap(spellings).filter((p) => !isWidgetAddress(p))];
      for (const path of rest) {
        const s = served(path, { embed, platform });
        assert.equal(s.headers.get("x-frame-options"), "DENY", `${at}: ${path}`);
        assert.ok(s.ancestors.includes("'none'"), `${at}: ${path} says frame-ancestors 'none'`);
        assert.ok(s.ancestors.every((a) => a === "'none'" || a === null), `${at}: ${path} — no policy lets a site frame it`);
      }
      // What the middleware leaves out, in other letters: on Vercel it passes the middleware by and is the site's 404. DENY
      // always; frame-ancestors 'none' from the headers' rules wherever its address is a page built once or a file of the
      // site's own. The blog's, the markets', a card's and Next's own (`own`, `next`) write their own policy at their own
      // letters only: in others, on Vercel, the 404 carries DENY alone — no site frames it, but it is said once, not twice.
      for (const [path, kind] of LEFT_OUT) {
        for (const other of spellings(path).slice(1).filter((p) => p !== path)) {
          const s = served(other, { embed, platform });
          assert.equal(s.headers.get("x-frame-options"), "DENY", `${at}: ${other}`);
          assert.ok(s.ancestors.every((a) => a === "'none'" || a === null), `${at}: ${other}`);
          if (platform === "next" || kind === "static" || kind === "file") assert.ok(s.ancestors.includes("'none'"), `${at}: ${other} says frame-ancestors 'none'`);
          else assert.deepEqual(s.ancestors, [], `${at}: ${other}: DENY alone (the blog's, the markets', a card's, Next's)`);
        }
      }
    }
  }
  // Why the middleware must see /embed: before this, the matcher left the widgets' addresses out — and on Vercel their
  // other spellings with them, so `/EMBED/button` met neither the middleware nor `X-Frame-Options`.
  const before = getMiddlewareMatchers([{ source: `/((?!_next/static|${WIDGET_PATHS}$).*)` }], {})[0];
  assert.equal(new RegExp(before.regexp, "i").test("/EMBED/button"), false, "Vercel: the old matcher passed /EMBED/button by");
  assert.equal(new RegExp(before.regexp).test("/EMBED/button"), true, "next start: it did not");
  assert.equal(rule(`/:path((?!${WIDGET_PATHS}$).*)`)("/EMBED/button"), false, "and the headers' rule DENYs it nowhere");
});

test("a policy that lets another site frame a page is written in lib/csp.ts alone, and served by the widgets alone", () => {
  const files = sourceFiles(ROOT).map((path) => path.slice(ROOT.length).split(/[\\/]/).join("/").replace(/^\//, "")).filter((file) => !file.endsWith(".test.mjs"));
  // Every `frame-ancestors` written anywhere says 'none' — but the widgets' one, in lib/csp.ts.
  const open = files.filter((file) => [...read(file).matchAll(/frame-ancestors ([^;'"`\n]+)/g)].some((m) => !m[1].startsWith("'none'") && !/^(?:alone|in |on |says)/.test(m[1])));
  assert.deepEqual(open, ["lib/csp.ts"]);
  assert.equal([...read("lib/csp.ts").matchAll(/'frame-ancestors \*'/g)].length, 1);
  const users = files.filter((file) => /\bembedCsp\(/.test(read(file)) && file !== "lib/csp.ts");
  // The partners' widgets, and a prediction event's, which serves the same policy with its own style.
  assert.deepEqual(users, ["lib/embed/serve.ts", "lib/predict-embed/serve.ts"]);
});

test("the Seeker's sign-in adds the phone's own socket to connect-src — and Solana Mobile's relay only where the build names it — and nothing else", () => {
  assert.equal(SEEKER_RELAY, "wss://relay.solanamobile.com");
  assert.equal(MWA_LOCAL, "ws://localhost:*");
  assert.equal(SEEKER_CONNECT_CSP, false, "this test's build names nothing: no socket, no relay");
  assert.equal(SEEKER_RELAY_CSP, false);
  assert.ok(!CONNECT_ORIGINS.includes(SEEKER_RELAY) && !CONNECT_ORIGINS.includes(MWA_LOCAL), "the build's own origins name neither");
  assert.deepEqual(seekerOrigins(false), ["ws://localhost:*"], "the sign-in alone: the phone's own socket, no relay");
  assert.deepEqual(seekerOrigins(true), ["ws://localhost:*", "wss://relay.solanamobile.com"], "with RXN_SEEKER_RELAY: the relay too");
  assert.deepEqual(connectOrigins("mainnet", [], false, true), ["https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz", "ws://localhost:*"]);
  const on = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", seeker: true }));
  const off = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", seeker: false }));
  const base = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet" }));
  assert.deepEqual(on["connect-src"], [...off["connect-src"], "ws://localhost:*"]);
  assert.deepEqual(base, off, "unnamed, the build's own word: off");
  for (const name of Object.keys(on)) if (name !== "connect-src") assert.deepEqual(on[name], off[name], `${name} is the same with the sign-in`);
  assert.ok(!staticCsp({ network: "mainnet" }).includes("solanamobile") && !staticCsp({ network: "mainnet" }).includes("localhost"), "a page built once names neither");
  assert.ok(staticCsp({ network: "mainnet", seeker: true }).includes(" ws://localhost:*"));
  assert.ok(!staticCsp({ network: "mainnet", seeker: true }).includes("solanamobile"), "no relay without its own switch");
  // A page built once takes the relay's word from the build, as next.config.ts gives it — not from the raw environment.
  assert.ok(!staticCsp({ network: "mainnet", seeker: true, relay: false }).includes("solanamobile"));
  assert.ok(staticCsp({ network: "mainnet", seeker: true, relay: true }).includes(" wss://relay.solanamobile.com"));
  assert.ok(!staticCsp({ network: "mainnet", seeker: false, relay: true }).includes("solanamobile"), "never without the sign-in");
  // The relay's switch lives inside the sign-in's: never on without it.
  assert.equal(seekerRelayOf("on", true), true);
  assert.equal(seekerRelayOf("on", false), false);
  assert.equal(seekerRelayOf(undefined, true), false);
  assert.equal(seekerRelayOf(" ON ", true), true);
});

test("a prediction bought from the person's own wallet: the page may call AGG's API — only in a build with that switch", async () => {
  const { AGG_API, AGG_SELF_CSP } = await import("../lib/csp.ts");
  assert.equal(AGG_API, "https://api.agg.market");
  assert.equal(AGG_SELF_CSP, false, "this test's build names nothing");
  assert.ok(!CONNECT_ORIGINS.includes(AGG_API), "so its own origins do not name AGG");
  assert.deepEqual(connectOrigins("mainnet", [], false, false, false, false, true), ["https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz", "https://api.agg.market"]);
  assert.deepEqual(connectOrigins("mainnet", [], false, false, false, false, false), ["https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz"]);
  const withIt = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", aggSelf: true }));
  const without = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", aggSelf: false }));
  assert.ok(withIt["connect-src"].includes("https://api.agg.market"));
  assert.ok(!without["connect-src"].includes("https://api.agg.market"));
  for (const name of Object.keys(without)) if (name !== "connect-src") assert.deepEqual(withIt[name], without[name], `${name}: the switch adds one place to connect to and nothing else`);
  assert.deepEqual(directives(staticCsp({ network: "mainnet", aggSelf: true }))["connect-src"], withIt["connect-src"], "a page built once names it too");
});

test("direct Polymarket V2 trade mode adds its browser endpoints only to connect-src and only when enabled", async () => {
  const { POLYMARKET_TRADE_CSP, POLYMARKET_TRADE_ORIGINS } = await import("../lib/csp.ts");
  assert.equal(POLYMARKET_TRADE_CSP, false, "default build has Polymarket trade off");
  for (const origin of POLYMARKET_TRADE_ORIGINS) {
    assert.ok(!CONNECT_ORIGINS.includes(origin), `default origins do not include ${origin}`);
  }
  const withIt = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", polymarketTrade: true }));
  const without = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet", polymarketTrade: false }));
  for (const origin of POLYMARKET_TRADE_ORIGINS) {
    assert.ok(withIt["connect-src"].includes(origin), `connect-src includes ${origin} when polymarketTrade=true`);
    assert.ok(!without["connect-src"].includes(origin), `connect-src excludes ${origin} when polymarketTrade=false`);
  }
  for (const name of Object.keys(without)) {
    if (name !== "connect-src") {
      assert.deepEqual(withIt[name], without[name], `${name} stays identical with polymarketTrade`);
    }
  }
  assert.deepEqual(directives(staticCsp({ network: "mainnet", polymarketTrade: true }))["connect-src"], withIt["connect-src"]);
});
