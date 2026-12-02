import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { VIA_PARAM } from "./partners/code.ts";
import { ANDROID_APP, APP_FIRST_ASSET, APP_PARAM, inAndroidApp, launchedByApp, markApp, rememberApp, walletBrowserUrl, withoutApp } from "./app-shell.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => void map.set(k, String(v)), map };
}

function win(href, referrer = "", store = storage()) {
  const url = new URL(href);
  const calls = [];
  return {
    location: { href: url.toString(), search: url.search },
    document: { referrer },
    history: { state: { kept: true }, replaceState: (state, _title, to) => calls.push({ state, to: String(to) }) },
    sessionStorage: store,
    setTimeout: (run) => queueMicrotask(run),
    calls,
  };
}

test("the app is known by its word in the address or by Chrome naming it the referrer — nothing else", () => {
  assert.equal(APP_PARAM, "app");
  assert.equal(ANDROID_APP, "android");
  assert.equal(launchedByApp("?app=android", ""), true);
  assert.equal(launchedByApp("?market=BTC&app=android", ""), true);
  assert.equal(launchedByApp("", "android-app://gg.rxn.app"), true);
  assert.equal(launchedByApp("", "android-app://gg.rxn.app/"), true);
  assert.equal(launchedByApp("?app=ios", ""), false);
  assert.equal(launchedByApp("", "android-app://gg.rxn.app.fake/"), false, "another package that starts the same");
  assert.equal(launchedByApp("", "android-app://com.android.chrome/"), false);
  assert.equal(launchedByApp("", "https://rxn.gg/"), false);
  // 1.1.0 on: the app's own shell says so in its user agent, on every page it shows.
  const shell = "Mozilla/5.0 (Linux; Android 16; Seeker Build/X; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/157.0.0.0 Mobile Safari/537.36 Solana Mobile Web Shell RXNAndroid/1.1.0";
  assert.equal(launchedByApp("", "", shell), true);
  assert.equal(launchedByApp("?market=ETH", "https://rxn.gg/", shell), true, "a link opened inside the app");
  assert.equal(launchedByApp("", "", shell.replace(" RXNAndroid/1.1.0", "")), false, "another app built on the same shell");
  assert.equal(launchedByApp("", "", "Mozilla/5.0 (Linux; Android 16) Chrome/157.0.0.0 Mobile Safari/537.36"), false, "Chrome");
  assert.equal(launchedByApp("", "", "NotRXNAndroid/x"), false);
});

test("the app's word leaves the address; every other word stays", () => {
  assert.equal(withoutApp("https://rxn.gg/trade?app=android"), "https://rxn.gg/trade");
  assert.equal(withoutApp("https://rxn.gg/trade?market=xyz%3ATSLA&app=android&side=long"), "https://rxn.gg/trade?market=xyz%3ATSLA&side=long");
});

test("first draw in the app: noted for the tab, the address cleaned a moment later, handed to the router as its own (null state)", async () => {
  const w = win("https://rxn.gg/trade?market=BTC&app=android");
  assert.equal(rememberApp(w), true);
  assert.equal(w.sessionStorage.map.get("rxn.app.v1"), "android");
  assert.deepEqual(w.calls, [], "not before the router wraps history — «Back» would be left dead");
  await Promise.resolve();
  assert.deepEqual(w.calls, [{ state: null, to: "https://rxn.gg/trade?market=BTC" }]);
  assert.match(read("lib/app-shell.ts"), /win\.setTimeout\(\(\) => win\.history\.replaceState\(null, '', withoutApp\(win\.location\.href\)\), 0\)/);
  assert.equal(inAndroidApp(w.sessionStorage), true);
});

test("a later page of the same tab is still the app; a browser tab never is", async () => {
  const store = storage({ "rxn.app.v1": "android" });
  const later = win("https://rxn.gg/trade?tab=markets", "", store);
  assert.equal(rememberApp(later), true);
  assert.deepEqual(later.calls, [], "nothing to clean");
  const browser = win("https://rxn.gg/trade?market=BTC");
  assert.equal(rememberApp(browser), false);
  await Promise.resolve();
  assert.deepEqual(later.calls, [], "nothing to clean, a moment later either");
  assert.deepEqual(browser.calls, []);
  assert.equal(browser.sessionStorage.map.size, 0);
});

test("storage that refuses does not break the page", () => {
  const refusing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  const w = win("https://rxn.gg/trade?app=android", "", refusing);
  assert.equal(rememberApp(w), true);
  assert.equal(inAndroidApp(refusing), false);
  assert.equal(inAndroidApp(null), false, "no storage at all (the server)");
});

test("every page notes the app on its first draw: once, from the root layout", () => {
  assert.match(read("components/AppNote.tsx"), /rememberApp\(window\);/);
  assert.match(read("components/Root.tsx"), /<AppNote \/>/);
  assert.doesNotMatch(read("components/Terminal.tsx"), /rememberApp/, "one place, not two");
  assert.doesNotMatch(read("components/landing/Landing.tsx"), /AppNote/, "one place, not two");
  assert.equal(APP_FIRST_ASSET, "sol");
});

test("the app's tab marks the page's root, and the app alone takes the browser's pull-to-reload away", () => {
  const root = { dataset: {} };
  markApp(root, false);
  assert.deepEqual(root.dataset, {}, "a browser's tab is not marked");
  markApp(root, true);
  assert.deepEqual(root.dataset, { [APP_PARAM]: ANDROID_APP });
  assert.ok(read("components/AppNote.tsx").includes("markApp(document.documentElement, app);"));
  // The styles' words without their breaks: one line a rule.
  const css = read("app/globals.css").replace(/\s+/g, " ");
  const app = "html[data-app], html[data-app] body { overscroll-behavior-y: contain; }";
  const installed = "@media (display-mode: standalone), (display-mode: fullscreen) { html, body { overscroll-behavior-y: contain; } }";
  assert.ok(css.includes(app), "RXN for Android");
  assert.ok(css.includes(installed), "installed on the home screen");
  assert.ok(!css.replace(app, "").replace(installed, "").includes("overscroll-behavior"), "a browser's tab keeps the browser's own");
});

test("the wallet's browser opens the same rxn.gg page, still the app's — MetaMask's universal link, nothing else", () => {
  assert.equal(walletBrowserUrl("/trade"), "https://metamask.app.link/dapp/rxn.gg/trade?app=android");
  assert.equal(walletBrowserUrl("/trade?market=ETH"), "https://metamask.app.link/dapp/rxn.gg/trade?market=ETH&app=android");
  assert.equal(walletBrowserUrl("https://evil.example/x"), "https://metamask.app.link/dapp/rxn.gg/x?app=android", "only rxn.gg, whatever is given");
  assert.equal(walletBrowserUrl("/trade?market=ETH", "alice"), "https://metamask.app.link/dapp/rxn.gg/trade?market=ETH&app=android&via=alice", "the partner link goes along");
  assert.equal(walletBrowserUrl("/trade", null), "https://metamask.app.link/dapp/rxn.gg/trade?app=android");
  assert.equal(VIA_PARAM, "via", "the word the partner link's page reads");
  const parts = read("components/trading/parts.tsx");
  assert.match(parts, /const none = wallets\.length === 0 \? noWalletOf\(device, at\) : null;[\s\S]*none === 'inApp' && app \?/, "the app's own line only where no wallet answered");
  assert.match(parts, /setApp\(inAndroidApp\(\) \? walletBrowserUrl\(location\.pathname \+ location\.search, partner && !partner\.dismissed \? partner\.code : null\) : null\)/, "read after the first draw, never on the server; the page the person is on and the partner link, unless declined");
});
