import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/**
 * The service worker (`public/sw.js`), run as it is against a made-up browser: what it answers, from where,
 * and what it never touches — prices, the book, trades, `/api/` (`/api/trading` among them), another site, a page.
 */

const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://rxn.gg";

/** A Cache Storage in memory, keyed by URL, in the order entries came. */
function cacheStorage() {
  const stores = new Map();
  const keyOf = (request) => (typeof request === "string" ? new URL(request, ORIGIN).href : request.url);
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      async match(request, options = {}) {
        const key = keyOf(request);
        if (store.has(key)) return store.get(key).clone();
        if (options.ignoreSearch) for (const [k, v] of store) if (k.split("?")[0] === key.split("?")[0]) return v.clone();
        return undefined;
      },
      async put(request, response) {
        const key = keyOf(request);
        store.delete(key);
        store.set(key, response.clone());
      },
      async delete(request) {
        return store.delete(keyOf(request));
      },
      async keys() {
        return [...store.keys()].map((url) => new Request(url));
      },
    };
  };
  return {
    stores,
    open,
    async keys() {
      return [...stores.keys()];
    },
    async delete(name) {
      return stores.delete(name);
    },
    async match(request, options = {}) {
      const names = options.cacheName ? [options.cacheName] : [...stores.keys()];
      for (const name of names) {
        if (!stores.has(name)) continue;
        const hit = await (await open(name)).match(request);
        if (hit) return hit;
      }
      return undefined;
    },
  };
}

const OFFLINE_HTML = `<!doctype html><html><head><link rel="stylesheet" href="/_next/static/css/a1.css"><link rel="preload" href="/_next/static/media/f1-s.p.woff2" as="font"></head><body><h1>No connection</h1><script src="/_next/static/chunks/main-1.js"></script><script>self.__next_f.push([1,"2:I[1,[\\"static/chunks/app/offline/page-2.js\\"]]"])</script></body></html>`;

/** A worker with its own browser: `net` answers its fetches (or throws, offline). */
function worker({ online = true, files = {} } = {}) {
  const listeners = {};
  const caches = cacheStorage();
  const fetched = [];
  const state = { online, notifications: [], opened: [], posted: [], claimed: false, skipped: false, preload: false };
  const pages = {
    "/offline": () => new Response(OFFLINE_HTML, { status: 200, headers: { "Content-Type": "text/html", "Content-Security-Policy": "script-src 'nonce-x'" } }),
    "/_next/static/css/a1.css": () => new Response("@font-face{src:url(/_next/static/media/f2.woff2)}", { status: 200 }),
    ...files,
  };
  const fetchImpl = async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url, ORIGIN);
    fetched.push(url.pathname + url.search);
    if (!state.online) throw new TypeError("Failed to fetch");
    const make = pages[url.pathname];
    const response = make ? make() : new Response(`body of ${url.pathname}`, { status: 200 });
    Object.defineProperty(response, "type", { value: url.origin === ORIGIN ? "basic" : "cors" });
    return response;
  };
  const windows = [];
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    navigator: { get onLine() { return state.online; } },
    addEventListener: (type, fn) => (listeners[type] = fn),
    skipWaiting: async () => (state.skipped = true),
    registration: {
      navigationPreload: { enable: async () => (state.preload = true) },
      showNotification: async (title, options) => state.notifications.push({ title, options }),
      pushManager: { subscribe: async () => ({ toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/new" }) }) },
    },
    clients: {
      claim: async () => (state.claimed = true),
      matchAll: async () => windows,
      openWindow: async (url) => state.opened.push(url),
    },
  };
  // Time the worker waits passes at once here.
  const setTimeout = (fn) => (Promise.resolve().then(fn), 0);
  const context = vm.createContext({ self, caches, fetch: fetchImpl, setTimeout, Response, Request, Headers, URL, Set, Map, Promise, Number, String, Object, JSON, Date, Math, Error, TypeError, Boolean, Array });
  vm.runInContext(SOURCE, context, { filename: "sw.js" });

  /** Dispatches an event; resolves once its work (respondWith, waitUntil) is done. */
  const dispatch = async (type, init = {}) => {
    const waits = [];
    let responded = null;
    const event = {
      ...init,
      respondWith: (p) => (responded = Promise.resolve(p)),
      waitUntil: (p) => waits.push(Promise.resolve(p)),
    };
    listeners[type](event);
    const response = responded ? await responded : null;
    await Promise.all(waits);
    // Work started inside respondWith's promise.
    await Promise.all(waits);
    return { responded: responded !== null, response };
  };
  const request = (path, init = {}) => {
    const { mode, ...rest } = init;
    const req = new Request(new URL(path, ORIGIN), rest);
    // Node's Request has no «navigate» mode: the worker reads it as the browser would set it.
    if (mode) Object.defineProperty(req, "mode", { value: mode });
    if (init.destination) Object.defineProperty(req, "destination", { value: init.destination });
    return req;
  };
  const go = (path, init) => dispatch("fetch", { request: request(path, init), preloadResponse: Promise.resolve(undefined) });
  return { context, caches, fetched, state, dispatch, go, request, windows };
}

test("never answered by the worker: /api (trading among it), another site, anything but GET, the router's page data", async () => {
  const sw = worker();
  await sw.dispatch("install");
  for (const [path, init] of [
    ["/api/trading", {}],
    ["/api/trading?x=1", { mode: "navigate" }],
    ["/api/push", { method: "POST", body: "{}" }],
    ["https://api.hyperliquid.xyz/info", { method: "POST", body: "{}" }],
    ["https://api.hyperliquid.xyz/info", {}],
    ["https://cdn.example.com/x.js", {}],
    ["/?_rsc=abc", {}],
    ["/", { headers: { RSC: "1" } }],
    ["/robots.txt", {}],
    ["/opengraph-image.png", {}],
  ]) {
    const { responded } = await sw.go(path, init);
    assert.equal(responded, false, `${init.method ?? "GET"} ${path}`);
  }
});

test("a page is always the network's, never kept — with no line, «No connection» stands in its place", async () => {
  const sw = worker();
  await sw.dispatch("install");
  const online = await sw.go("/?market=ETH", { mode: "navigate" });
  assert.equal(online.responded, true);
  assert.equal(await online.response.text(), "body of /");
  const kept = [...sw.caches.stores.values()].flatMap((store) => [...store.keys()].map((url) => new URL(url).pathname + new URL(url).search));
  assert.ok(!kept.some((path) => path === "/" || path.startsWith("/?") || path.startsWith("/api")), kept.join(", "));
  sw.state.online = false;
  const offline = await sw.go("/?market=ETH", { mode: "navigate" });
  const html = await offline.response.text();
  assert.match(html, /No connection/);
  // The kept page keeps its own policy, the nonce its scripts carry.
  assert.equal(offline.response.headers.get("Content-Security-Policy"), "script-src 'nonce-x'");
});

test("the page started with the navigation is used when the browser gives it", async () => {
  const sw = worker();
  await sw.dispatch("install");
  sw.fetched.length = 0;
  const preloaded = new Response("preloaded page");
  const { response } = await sw.dispatch("fetch", { request: sw.request("/", { mode: "navigate" }), preloadResponse: Promise.resolve(preloaded) });
  assert.equal(await response.text(), "preloaded page");
  assert.ok(!sw.fetched.includes("/"), "not fetched twice");
});

test("installing keeps «No connection» with its styles, the fonts they name and its scripts — the router's list too", async () => {
  const sw = worker();
  await sw.dispatch("install");
  assert.equal(sw.state.skipped, true);
  const shell = [...sw.caches.stores.get("rxn-sw-1-shell").keys()].map((url) => new URL(url).pathname);
  for (const path of ["/offline", "/_next/static/css/a1.css", "/_next/static/media/f1-s.p.woff2", "/_next/static/media/f2.woff2", "/_next/static/chunks/main-1.js", "/_next/static/chunks/app/offline/page-2.js"]) {
    assert.ok(shell.includes(path), path);
  }
  // Offline, those files come from the shell.
  sw.state.online = false;
  const css = await sw.go("/_next/static/css/a1.css");
  assert.equal(css.responded, true);
  assert.match(await css.response.text(), /font-face/);
  const font = await sw.go("/_next/static/media/f2.woff2", { destination: "font" });
  assert.equal(font.responded, true, "offline, a kept font is answered");
});

test("activation: old caches of RXN's go, others stay; navigation preload on; open pages taken over", async () => {
  const sw = worker();
  await sw.caches.open("rxn-sw-0-static");
  await sw.caches.open("someone-else");
  await sw.dispatch("install");
  await sw.dispatch("activate");
  const names = await sw.caches.keys();
  assert.ok(!names.includes("rxn-sw-0-static"));
  assert.ok(names.includes("someone-else"));
  assert.equal(sw.state.preload, true);
  assert.equal(sw.state.claimed, true);
});

test("the build's files: kept on first use, from the cache after; a font with a line is the browser's own", async () => {
  const sw = worker();
  const first = await sw.go("/_next/static/chunks/x-1.js");
  assert.equal(first.responded, true);
  const count = sw.fetched.filter((p) => p === "/_next/static/chunks/x-1.js").length;
  await sw.go("/_next/static/chunks/x-1.js");
  assert.equal(sw.fetched.filter((p) => p === "/_next/static/chunks/x-1.js").length, count, "second time from the cache");
  const font = await sw.go("/_next/static/media/f9.woff2", { destination: "font" });
  assert.equal(font.responded, false, "online, the page's preloaded font is not answered by the worker");
});

test("the build's files are trimmed oldest first past the limit", async () => {
  const sw = worker();
  for (let i = 0; i < 245; i++) await sw.go(`/_next/static/chunks/c-${i}.js`);
  const kept = [...sw.caches.stores.get("rxn-sw-1-static").keys()].map((url) => new URL(url).pathname);
  assert.equal(kept.length, 240);
  assert.ok(!kept.includes("/_next/static/chunks/c-0.js"));
  assert.ok(kept.includes("/_next/static/chunks/c-244.js"));
});

test("icons and the manifest: kept by path, answered at once, refreshed behind — a new version takes the old one's place", async () => {
  let version = "a";
  const sw = worker({ files: { "/icon.svg": () => new Response(`<svg>${version}</svg>`, { status: 200 }) } });
  await sw.go("/icons/icon-192.png");
  await sw.go("/manifest.webmanifest");
  await sw.go("/icon.svg?aaaa");
  version = "b";
  const stale = await sw.go("/icon.svg?bbbb");
  assert.equal(await stale.response.text(), "<svg>a</svg>", "at once, the kept one");
  const fresh = await sw.go("/icon.svg?bbbb");
  assert.equal(await fresh.response.text(), "<svg>b</svg>", "then the new one");
  const shell = [...sw.caches.stores.get("rxn-sw-1-shell").keys()].filter((url) => url.includes("icon.svg"));
  assert.deepEqual(shell, [`${ORIGIN}/icon.svg`], "one entry, by path");
  sw.state.online = false;
  for (const path of ["/icons/icon-192.png", "/manifest.webmanifest"]) {
    const { responded, response } = await sw.go(path);
    assert.equal(responded, true, path);
    assert.equal(response.status, 200, path);
  }
});

test("«No connection» is drawn again from the build now live once its picture is old, the older picture's files going", async () => {
  let build = 1;
  const files = {
    "/offline": () => new Response(OFFLINE_HTML.replaceAll("main-1.js", `main-${build}.js`), { status: 200, headers: { "Content-Type": "text/html" } }),
  };
  const sw = worker({ files });
  await sw.dispatch("install");
  build = 2;
  await sw.go("/", { mode: "navigate" });
  let shell = [...sw.caches.stores.get("rxn-sw-1-shell").keys()].map((url) => new URL(url).pathname);
  assert.ok(shell.includes("/_next/static/chunks/main-1.js"), "a fresh picture is not drawn again");
  // Six hours on.
  const realNow = Date.now;
  sw.context.Date.now = () => realNow() + 7 * 3_600_000;
  try {
    await sw.go("/", { mode: "navigate" });
  } finally {
    sw.context.Date.now = realNow;
  }
  shell = [...sw.caches.stores.get("rxn-sw-1-shell").keys()].map((url) => new URL(url).pathname);
  assert.ok(shell.includes("/_next/static/chunks/main-2.js"));
  assert.ok(!shell.includes("/_next/static/chunks/main-1.js"));
});

test("push: a server's message as a notification, with the mark, the badge and only a path of this site", async () => {
  const sw = worker();
  const data = (value) => ({ json: () => value });
  await sw.dispatch("push", { data: data({ title: "Guard fired · BTC", body: "Your long closed near 61,240, before liquidation.", tag: "guard:7", url: "/?market=BTC" }) });
  const [n] = sw.state.notifications;
  assert.equal(n.title, "Guard fired · BTC");
  assert.equal(n.options.icon, "/icons/icon-192.png");
  assert.equal(n.options.badge, "/icons/badge-96.png");
  assert.equal(n.options.tag, "guard:7");
  assert.equal(n.options.data.url, "/?market=BTC");
  assert.equal(n.options.requireInteraction, false);
  sw.state.notifications.length = 0;
  await sw.dispatch("push", { data: data({ title: "Liquidation risk · ETH", urgent: true }) });
  assert.equal(sw.state.notifications[0].options.requireInteraction, true, "the Guard and the liquidation stay until seen");
  assert.equal(sw.state.notifications[0].options.silent, false);
  // The Monitor's quiet hours: a quiet message is shown without a sound; the Guard and a liquidation never are.
  sw.state.notifications.length = 0;
  await sw.dispatch("push", { data: data({ title: "BTC above 120,000", silent: true }) });
  assert.equal(sw.state.notifications[0].options.silent, true);
  sw.state.notifications.length = 0;
  await sw.dispatch("push", { data: data({ title: "Guard fired · BTC", urgent: true, silent: true }) });
  assert.equal(sw.state.notifications[0].options.silent, false, "urgent always sounds");
  for (const url of ["https://evil.example/", "//evil.example/x", "/\\evil.example", "javascript:alert(1)", 42]) {
    sw.state.notifications.length = 0;
    await sw.dispatch("push", { data: data({ title: "x", url }) });
    assert.equal(sw.state.notifications[0].options.data.url, "/trade", String(url));
  }
  sw.state.notifications.length = 0;
  await sw.dispatch("push", { data: { json: () => JSON.parse("not json") } });
  assert.equal(sw.state.notifications[0].title, "RXN", "a message not understood still says something");
});

test("a tap on a notification: the open RXN comes forward and opens the market; none open — a new window", async () => {
  const sw = worker();
  const notification = (url) => ({ data: { url }, close() {} });
  await sw.dispatch("notificationclick", { notification: notification("/?market=ETH") });
  assert.deepEqual(sw.state.opened, ["/?market=ETH"]);
  // A block out on another monitor is never turned into the terminal: a new window opens.
  sw.windows.push({ url: `${ORIGIN}/window?id=chart`, focus: async () => assert.fail("a block's window"), postMessage: () => assert.fail("a block's window") });
  await sw.dispatch("notificationclick", { notification: notification("/?market=XRP") });
  assert.deepEqual(sw.state.opened, ["/?market=ETH", "/?market=XRP"]);
  let focused = false;
  // The landing at / is not the terminal: a tap does not turn it into one.
  sw.windows.push({ url: `${ORIGIN}/`, focus: async () => assert.fail("the landing"), postMessage: () => assert.fail("the landing") });
  sw.windows.push({ url: `${ORIGIN}/trade?market=BTC`, focus: async () => (focused = true), postMessage: (m) => sw.state.posted.push(m) });
  await sw.dispatch("notificationclick", { notification: notification("/?market=SOL") });
  assert.equal(focused, true);
  // The message is made in the worker's own realm: compared as data.
  assert.deepEqual(JSON.parse(JSON.stringify(sw.state.posted)), [{ type: "rxn:open", path: "/?market=SOL" }]);
});

test("Hyperliquid and /api never even wake the worker where the browser has static routes; one refused rule spares the rest", async () => {
  const sw = worker();
  const added = [];
  class URLPattern {
    constructor(init) {
      this.init = init;
    }
  }
  sw.context.URLPattern = URLPattern;
  await sw.dispatch("install", {
    addRoutes: async (rule) => {
      added.push(rule);
      if (rule.condition.urlPattern.init.hostname === "api.hyperliquid-testnet.xyz") throw new TypeError("refused");
    },
  });
  assert.deepEqual(
    added.map((rule) => [rule.source, JSON.stringify(rule.condition.urlPattern.init)]),
    [
      ["network", JSON.stringify({ protocol: "https", hostname: "api.hyperliquid.xyz" })],
      ["network", JSON.stringify({ protocol: "https", hostname: "api.hyperliquid-testnet.xyz" })],
      ["network", JSON.stringify({ pathname: "/api/*" })],
    ],
  );
  assert.equal(sw.state.skipped, true, "installed all the same");
});

test("the worker's terminal is the app's start", () => {
  const app = readFileSync(new URL("../lib/pwa/app.ts", import.meta.url), "utf8");
  assert.equal(SOURCE.match(/const TERMINAL_PATH = '([^']+)'/)[1], app.match(/export const START_URL = '([^']+)'/)[1]);
});
