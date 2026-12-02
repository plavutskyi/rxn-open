/*
 * RXN's service worker: the installed app opens fast and says plainly when there is no line.
 *
 * What it keeps, and only this:
 * - the build's own files under `/_next/static/` — scripts, styles, fonts, each named by its contents, so a kept copy is
 *   never stale: taken from here first, from the network once;
 * - the app's icons and its manifest — from here at once, refreshed from the network behind;
 * - the «No connection» page (`/offline`) with its own files, kept when the worker installs.
 *
 * What it never keeps and never answers: the page itself (always the network's — it carries its own policy and
 * the build's trading switch), prices, the book, trades, anything of `/api/` (`/api/trading` among them), every other
 * site (Hyperliquid's API; its socket never passes a worker at all), anything but GET. Those go to the network exactly
 * as without a worker. With no network a page falls back to «No connection» — never to a kept terminal.
 *
 * Push: a message from RXN's server shows as a notification; a tap opens the market it is about.
 *
 * Plain script, no bundler: `tests/sw.test.mjs` runs this very file against a made-up browser.
 */

const VERSION = 'rxn-sw-1';
const STATIC_CACHE = `${VERSION}-static`;
const SHELL_CACHE = `${VERSION}-shell`;
const OFFLINE_PATH = '/offline';
/** The build's files kept at most: each deploy names new ones, so the oldest go first. */
const STATIC_LIMIT = 240;
/** The app's icons and manifest, by path (Next adds a `?hash` to the first three). */
const SHELL_ASSETS = new Set(['/icon.svg', '/apple-icon.png', '/favicon.ico', '/manifest.webmanifest']);
const ICON = '/icons/icon-192.png';
const BADGE = '/icons/badge-96.png';
/** The terminal's own path — `START_URL` in lib/pwa/app.ts: a tap on a notification opens its market there. */
const TERMINAL_PATH = '/trade';

/**
 * How a request is answered: 'static' — kept build file first; 'shell' — kept icon at once, refreshed behind; 'page' —
 * the network, «No connection» without it; null — not this worker's: the network as if there were none.
 */
function routeOf(request) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return null;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return null;
  if (request.mode === 'navigate') return 'page';
  // A page's data for the router (React Server Components) is the page, and as fresh.
  if (request.headers.get('RSC') !== null || url.searchParams.has('_rsc')) return null;
  if (url.pathname.startsWith('/_next/static/')) {
    // A font the page preloads is used only if no worker answers it (Chrome takes a preload a worker answered as not
    // used and fetches it again): with a line the browser's own cache serves fonts, offline the kept ones do.
    if (request.destination === 'font' && self.navigator.onLine !== false) return null;
    return 'static';
  }
  if (url.pathname.startsWith('/icons/') || SHELL_ASSETS.has(url.pathname)) return 'shell';
  return null;
}

/** A response worth keeping: the site's own, whole and fine. */
function keepable(response) {
  return Boolean(response) && response.ok && response.status === 200 && response.type === 'basic';
}

/** The oldest entries go once the build's files pass the limit. */
async function trim(cache, limit) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(key);
}

async function fromStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  // «No connection»'s own files stand with it in the shell, out of the trimming's reach.
  const kept = (await cache.match(request)) || (await caches.open(SHELL_CACHE).then((shell) => shell.match(request)));
  if (kept) return kept;
  const response = await fetch(request);
  if (keepable(response)) {
    await cache.put(request, response.clone());
    await trim(cache, STATIC_LIMIT);
  }
  return response;
}

async function fromShell(event) {
  const cache = await caches.open(SHELL_CACHE);
  // Kept by path: Next names an icon's version in its query, and the newest one simply takes the place of the last.
  const key = new URL(event.request.url);
  key.search = '';
  const kept = await cache.match(key.href);
  const fresh = fetch(event.request).then(async (response) => {
    if (keepable(response)) await cache.put(key.href, response.clone());
    return response;
  });
  if (kept) {
    event.waitUntil(fresh.catch(() => undefined));
    return kept;
  }
  return fresh;
}

/**
 * The page from the network — the one started with the navigation when the browser can — or «No connection». A page
 * that came is a moment with a line: «No connection» is drawn again from the build now live, if its picture is old.
 */
async function fromNetwork(event) {
  try {
    const preloaded = await event.preloadResponse;
    const response = preloaded || (await fetch(event.request));
    // Once the page has had the line to itself.
    event.waitUntil(wait(OFFLINE_AFTER_MS).then(refreshOffline).catch(() => undefined));
    return response;
  } catch {
    const offline = await caches.match(OFFLINE_PATH, { cacheName: SHELL_CACHE });
    return offline || new Response('No connection', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

self.addEventListener('fetch', (event) => {
  const route = routeOf(event.request);
  if (route === 'static') event.respondWith(fromStatic(event.request));
  else if (route === 'shell') event.respondWith(fromShell(event));
  else if (route === 'page') event.respondWith(fromNetwork(event));
});

/** Every file of the build a page names — its styles, fonts and scripts, as a link, a tag or the router's own list. */
function filesIn(text) {
  const found = new Set();
  for (const match of text.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\s\\)?#]+/g)) {
    const path = match[0].startsWith('/_next/') ? match[0] : `/_next/${match[0]}`;
    found.add(path);
  }
  return [...found];
}

/**
 * «No connection» and the files it is drawn with — its styles, the fonts they name, its scripts — kept together in the
 * shell, as one picture of one build: the build's files trimmed later never take them along. The new picture's files
 * come first and its page last, so a picture half taken never replaces a whole one; then the older picture's files go.
 */
async function keepOffline() {
  const response = await fetch(OFFLINE_PATH, { cache: 'no-store' });
  if (!keepable(response)) throw new Error(`${OFFLINE_PATH}: ${response.status}`);
  const html = await response.clone().text();
  const cache = await caches.open(SHELL_CACHE);
  const files = new Set();
  const keep = async (path) => {
    if (files.has(path)) return;
    files.add(path);
    try {
      // A build's file is named by its contents: one kept already is the same file.
      const kept = await cache.match(path);
      const file = kept || (await fetch(path));
      if (!keepable(file) && !kept) return files.delete(path);
      if (path.endsWith('.css')) await Promise.all(filesIn(await file.clone().text()).map(keep));
      if (!kept) await cache.put(path, file);
    } catch {
      // A file that does not come now comes with the first page that names it.
      files.delete(path);
    }
  };
  await Promise.all(filesIn(html).map(keep));
  const headers = new Headers(response.headers);
  headers.set('X-RXN-Kept', String(Date.now()));
  await cache.put(OFFLINE_PATH, new Response(await response.arrayBuffer(), { status: response.status, statusText: response.statusText, headers }));
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/_next/static/') && !files.has(path)) await cache.delete(request);
  }
}

/** «No connection» is drawn again once its picture is older than this — a deploy reaches it within hours. */
const OFFLINE_FRESH_MS = 6 * 3_600_000;
/** And only this long after the page came, so the page's own files go first. */
const OFFLINE_AFTER_MS = 15_000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let refreshing = null;

async function refreshOffline() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const kept = await caches.match(OFFLINE_PATH, { cacheName: SHELL_CACHE });
    const at = Number(kept && kept.headers.get('X-RXN-Kept'));
    if (kept && Number.isFinite(at) && at > 0 && Date.now() - at < OFFLINE_FRESH_MS) return;
    await keepOffline();
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * What never even wakes the worker (the browser's static routes, Chrome 123 and later): Hyperliquid — the order on its
 * way, the account, the prices — and this site's `/api/`. The fetch handler leaves them alone anyway; with a route the
 * browser does not wait on the worker for them. Browsers without routes ask the handler, which lets them through.
 */
function routesPast(event) {
  if (typeof event.addRoutes !== 'function' || typeof URLPattern !== 'function') return Promise.resolve();
  const rules = [
    { condition: { urlPattern: new URLPattern({ protocol: 'https', hostname: 'api.hyperliquid.xyz' }) }, source: 'network' },
    { condition: { urlPattern: new URLPattern({ protocol: 'https', hostname: 'api.hyperliquid-testnet.xyz' }) }, source: 'network' },
    { condition: { urlPattern: new URLPattern({ pathname: '/api/*' }) }, source: 'network' },
  ];
  // One by one: a browser that refuses one rule still takes the others.
  return Promise.allSettled(rules.map((rule) => event.addRoutes(rule)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([routesPast(event), keepOffline()]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('rxn-sw-') && name !== STATIC_CACHE && name !== SHELL_CACHE) await caches.delete(name);
      // The page's request starts with the navigation, not after the worker wakes.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

// ---------- Notifications ----------

/** Only a path of this site: a notification never opens another. */
function ownPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return TERMINAL_PATH;
  const url = new URL(value, self.location.origin);
  return url.origin === self.location.origin ? `${url.pathname}${url.search}` : TERMINAL_PATH;
}

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

/** A push message as a notification: `{ title, body, tag, url, urgent, silent }` from RXN's server (`pushPayload`, lib/pwa/notes.ts). */
function notificationOf(data) {
  const title = text(data && data.title, 80) || 'RXN';
  const urgent = Boolean(data && data.urgent === true);
  // The Monitor's quiet hours: shown without a sound, never for the Guard or a liquidation.
  const options = { body: text(data && data.body, 240), icon: ICON, badge: BADGE, data: { url: ownPath(data && data.url) }, requireInteraction: urgent, silent: !urgent && Boolean(data && data.silent === true) };
  const tag = text(data && data.tag, 64);
  if (tag) Object.assign(options, { tag, renotify: true });
  return { title, options };
}

self.addEventListener('push', (event) => {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch {
    data = null;
  }
  const { title, options } = notificationOf(data);
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = ownPath(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      // The terminal, never a block out on another monitor (`/window`): it switches market in place.
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => {
        const url = new URL(client.url);
        return url.origin === self.location.origin && url.pathname === TERMINAL_PATH;
      });
      if (!open) return self.clients.openWindow(path);
      await open.focus();
      open.postMessage({ type: 'rxn:open', path });
    })(),
  );
});

// The browser renewed the subscription: the server hears the new one in place of the old.
self.addEventListener('pushsubscriptionchange', (event) => {
  const old = event.oldSubscription;
  const key = old && old.options && old.options.applicationServerKey;
  if (!event.newSubscription && !key) return;
  event.waitUntil(
    (async () => {
      const subscription = event.newSubscription || (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      // The store carries the old row's account and alerts over to the new one (lib/push/server.ts).
      await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: subscription.toJSON(), previous: old ? old.endpoint : null }),
      });
    })(),
  );
});
