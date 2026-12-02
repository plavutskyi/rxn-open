import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

import { pageCsp, WORKER_CSP, WORKER_HEADERS } from "../lib/csp.ts";
import { BADGE, ICONS } from "../lib/pwa/app.ts";
import pwa from "../i18n/messages/en/pwa.ts";

/** RXN as an app: the manifest, its icons, the head every page carries, the worker's policy and where things stand. */

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const bytes = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const directives = (csp) => Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));

/** A PNG's size, and its top-left pixel's alpha (the first pixel of the first row reads the same under every filter). */
function png(path) {
  const data = bytes(path);
  assert.equal(data.subarray(1, 4).toString("latin1"), "PNG", path);
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  const colorType = data.readUInt8(25);
  const idat = [];
  for (let at = 8; at < data.length; ) {
    const length = data.readUInt32BE(at);
    if (data.toString("latin1", at + 4, at + 8) === "IDAT") idat.push(data.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const corner = colorType === 6 ? raw[4] : 255;
  return { width, height, colorType, corner, size: data.length };
}

test("the manifest's icons: the mark at 192 and 512 on nothing, and maskable to the edges; Android's badge", () => {
  for (const icon of ICONS) {
    const path = `public${icon.src}`;
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
    const { width, height, corner, size } = png(path);
    assert.equal(`${width}x${height}`, icon.sizes, path);
    assert.ok(size < 150_000, `${path} is ${size} bytes`);
    if (icon.purpose === "maskable") assert.equal(corner, 255, `${path}: the ground reaches the corner, so any shape can be cut`);
    else assert.equal(corner, 0, `${path}: the mark alone, nothing around it`);
  }
  const badge = png(`public${BADGE}`);
  assert.equal(badge.width, 96);
  assert.equal(badge.colorType, 6, "the badge is read by its alpha");
  // The icons are drawn by the script from the mark's own paths.
  const script = read("scripts/icons.mjs");
  for (const name of ["icon-192.png", "icon-512.png", "maskable-192.png", "maskable-512.png", "badge-96.png"]) assert.ok(script.includes(name), name);
});

test("the manifest: «RXN», the whole screen, the terminal at its start, the brand's colours, linked from the head", () => {
  const manifest = read("app/manifest.ts");
  for (const piece of ["name: APP_NAME", "short_name: APP_NAME", "start_url: START_URL", "display: 'standalone'", "id: APP_ID", "background_color: BACKGROUND_COLOR", "theme_color: THEME_COLOR"]) assert.ok(manifest.includes(piece), piece);
  // Next streams its metadata into the body unless told to write the head whole: then no browser sees the manifest link.
  assert.match(read("next.config.ts"), /htmlLimitedBots: \/\.\*\/,/);
  const layout = read("components/Root.tsx");
  assert.match(layout, /appleWebApp: \{ capable: true, title: APP_NAME, statusBarStyle: 'black' \}/);
  assert.match(layout, /themeColor: THEME_COLOR/);
  assert.match(layout, /viewportFit: 'cover'/);
  assert.match(layout, /<Pwa \/>/);
});

test("the worker runs under a policy of its own: this site only, nothing loaded; the page's policy is not widened", () => {
  const d = directives(WORKER_CSP);
  assert.deepEqual(d["default-src"], ["'none'"]);
  assert.deepEqual(d["connect-src"], ["'self'"]);
  assert.deepEqual(d["img-src"], ["'self'"]);
  // And no site may frame its address — its 404 in other letters, which on Vercel meets this rule.
  assert.deepEqual(d["frame-ancestors"], ["'none'"]);
  assert.deepEqual(Object.keys(d).sort(), ["connect-src", "default-src", "frame-ancestors", "img-src"]);
  const page = directives(pageCsp({ nonce: "abc", dev: false, network: "mainnet" }));
  assert.deepEqual(page["worker-src"], ["'self'"], "the page registers its own worker only");
  assert.deepEqual(page["manifest-src"], ["'self'"]);
  assert.deepEqual(page["connect-src"], ["'self'", "https://api.hyperliquid.xyz", "wss://api.hyperliquid.xyz"]);
  const headers = Object.fromEntries(WORKER_HEADERS.map(({ key, value }) => [key, value]));
  assert.equal(headers["Cache-Control"], "no-cache", "a new worker is seen on the next check");
  const config = read("next.config.ts");
  assert.match(config, /\{ source: '\/sw\.js', headers: \[\.\.\.WORKER_HEADERS\] \}/);
  // The middleware gives pages their policy; the worker, icons and manifest are left to theirs.
  const matcher = read("middleware.ts").match(/source: '([^']+)'/)[1];
  const re = new RegExp(`^${matcher}$`);
  for (const path of ["/sw.js", "/icons/icon-192.png", "/manifest.webmanifest", "/_next/static/x.js", "/favicon.ico"]) assert.equal(re.test(path), false, path);
  for (const path of ["/offline", "/window", "/api/trading", "/api/push"]) assert.equal(re.test(path), true, path);
  // The pictures and the lists for crawlers go without it; only what they name, not whatever begins like them.
  for (const path of ["/robots.txt", "/sitemap.xml", "/landing/night-desk.jpg", "/opengraph-image.png", "/trade/twitter-image.png"]) assert.equal(re.test(path), false, path);
  for (const path of ["/robots.txt.bak", "/landing/nope", "/x/opengraph-image.png", "/foo-twitter-image.png", "/sw.js.map", "/icons/"]) assert.equal(re.test(path), true, path);
});

test("the worker registers only in a production build, after the page's own load, from this site's root", () => {
  const pwa = read("components/pwa/Pwa.tsx");
  assert.match(pwa, /process\.env\.NODE_ENV !== 'production'/);
  assert.match(pwa, /navigator\.serviceWorker\.register\('\/sw\.js', \{ scope: '\/', updateViaCache: 'none' \}\)/);
  assert.match(pwa, /window\.addEventListener\('load', register, \{ once: true \}\)/);
  const sw = read("public/sw.js");
  assert.doesNotMatch(sw, /importScripts|eval\(|new Function/);
});

test("«No connection» is a page of its own: out of search, the mark, the words, one action", () => {
  const page = read("app/(site)/offline/page.tsx");
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /<Mark size=\{64\} \/>/);
  assert.match(page, /<h1 className=\{s\.title\}>\{t\('offline\.title'\)\}<\/h1>/);
  assert.equal(pwa.offline.title, "No connection");
  assert.match(read("components/pwa/Retry.tsx"), />\s*\{t\('offline\.retry'\)\}\s*</);
  assert.equal(pwa.offline.retry, "Try again");
});

test("the install offer and the alerts stand in the account menu, quiet; the bell beside the market — never a banner", () => {
  // The desk's account (the wallet's popover), the phone's Account on a build that trades and on one that does not.
  assert.match(read("components/trading/WalletButton.tsx"), /<DeviceRows \/>/);
  assert.match(read("components/trading/Positions.tsx"), /<DeviceRows \/>/);
  assert.match(read("components/blocks/Blocks.tsx"), /\{account && <DeviceRows \/>\}/);
  assert.match(read("components/desk/Header.tsx"), /<AlertBell \/>/);
  assert.match(read("components/phone/Phone.tsx"), /<AlertBell \/>/);
  const rows = read("components/pwa/DeviceRows.tsx");
  assert.ok(rows.includes("t('install.go')"));
  assert.equal(pwa.install.go, "Install RXN");
  assert.ok(rows.includes("rich(t('install.share'), { icon: () => SHARE_GLYPH })"));
  assert.equal(pwa.install.share, "Tap <icon></icon> Share, then Add to Home Screen.");
  // The browser's own mini-bar is kept away: the offer is the row.
  assert.match(read("lib/pwa/install.ts"), /event\.preventDefault\(\);\s*useInstall\.setState\(\{ prompt: event as InstallPrompt \}\)/);
  // The account's notifications are watched behind the trading door, read only.
  // Beside the deposit window, both behind the door.
  assert.match(read("components/trading/Root.tsx"), /<DepositWindow \/>\s*<Notify \/>/);
  const notify = read("components/trading/Notify.tsx");
  assert.doesNotMatch(notify, /\.place\(|\.cancel\(|\.panic\(|setGuard|keepGuards|exchange/i);
  // Not on the landing's showcase: it is out of reach and opens no market.
  assert.match(read("components/Terminal.tsx"), /\{ready && !showcase && <TerminalPwa \/>\}/);
  // A tap on a notification switches the market in place; the layout's own part never sends the page elsewhere.
  const terminal = read("components/pwa/TerminalPwa.tsx");
  assert.match(terminal, /useMarket\.getState\(\)\.select\(coin\)/);
  assert.doesNotMatch(terminal + read("components/pwa/Pwa.tsx"), /location\.(assign|href\s*=|replace)/);
  // Price alerts are watched only while they can be said, and go only once said.
  assert.match(terminal, /if \(!on \|\| permissionNow\(\) !== 'granted'\) return;/);
  assert.match(terminal, /\.then\(\(said\) => said && useAlerts\.getState\(\)\.removePrice\(alert\.id\)\)/);
  // The bell and the watch read the same price.
  assert.match(read("components/pwa/AlertBell.tsx"), /useMarket\(\(st\) => alertPrice\(st, coin\)\)/);
  assert.match(terminal, /alertPrice\(market, alert\.coin\)/);
});

test("the phone stays clear of the notch on every side; its sheets too", () => {
  const phone = read("components/phone/phone.module.css");
  assert.match(phone, /padding: env\(safe-area-inset-top\) env\(safe-area-inset-right\) 0 env\(safe-area-inset-left\);/);
  const sheet = read("components/window/window.module.css");
  assert.match(sheet, /left: env\(safe-area-inset-left\);\s*right: env\(safe-area-inset-right\);/);
  assert.match(read("app/(site)/offline/offline.module.css"), /padding: env\(safe-area-inset-top\) env\(safe-area-inset-right\) env\(safe-area-inset-bottom\) env\(safe-area-inset-left\);/);
});

test("/api/push answers nothing until the operator sets push up, and then only RXN's own pages", () => {
  // The route only calls the handler (`lib/push/http.ts`, run as it is in `lib/push/watch.test.mjs`).
  const route = read("app/api/push/route.ts");
  assert.match(route, /return pushRoute\(request\);/);
  const http = read("lib/push/http.ts");
  assert.match(http, /if \(!store \|\| !vapidFrom\(env\)\) return notFound\(\);/);
  assert.match(http, /if \(!ownSite\(request\)\) return json\(403/);
  assert.match(http, /text\.length > MAX_BODY/);
  // The store only when switched on, with the VAPID pair, the cron's secret and the project's Redis.
  assert.match(read("lib/push/server.ts"), /if \(!pushOf\(env\.RXN_PUSH\) \|\| !vapidFrom\(env\) \|\| !env\.CRON_SECRET\?\.trim\(\) \|\| !call\) return null;/);
  // No key is kept in the repository: the script prints a fresh pair and keeps nothing.
  assert.doesNotMatch(read("scripts/vapid-keys.mjs"), /writeFile|RXN_VAPID_PRIVATE_KEY=[A-Za-z0-9_-]{20,}/);
});
