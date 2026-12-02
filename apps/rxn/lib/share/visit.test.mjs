/**
 * A partner's card brings its reader to the partner whichever way they go on: the page rxn.gg/s/<id> keeps the
 * partner's code the moment it opens — the same first touch rxn.gg/r/<code> makes (`lib/partners/keep.ts`) — so «Trade»,
 * the top menu, the logo or a later visit all reach the terminal with the code kept, and the wallet is asked to join.
 *
 * The page's own script is run here as the browser runs it (`node:vm`), on the page the route answers.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { askJoin, keepFirst, parsePartner, PARTNER_KEY } from '../partners/keep.ts';
import { closedView } from './card.ts';
import { factsOf } from './link.ts';
import { memoryLinkStore } from './links.ts';
import { makeRoute, pageRoute, SHARE_SCRIPT } from './serve.ts';
import { tradesOf } from './trades.ts';

const SITE = 'https://rxn.gg';
const NOW = Date.parse('2026-11-05T12:00:00Z');
const btc = tradesOf([
  { id: '1', coin: 'BTC', time: NOW - 5_000_000, side: 'buy', price: 78_469, size: 0.01, fee: 0.3, start: 0 },
  { id: '2', coin: 'BTC', time: NOW - 1_000, side: 'sell', price: 80_731, size: 0.01, fee: 0.3, start: 0.01 },
])[0];
const deps = (store) => ({ store, site: SITE, now: NOW, onVercel: false, partner: async (code) => code === 'deskwolf' });

function png() {
  const b = new Uint8Array(97);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, 2400);
  new DataView(b.buffer).setUint32(20, 1260);
  return b;
}

/** The partner's card, as «Post on X» makes it, and its page as a reader's browser gets it. */
async function partnerCard() {
  const store = memoryLinkStore();
  const form = new FormData();
  form.set('card', new Blob([png()], { type: 'image/png' }), 'card.png');
  form.set('facts', JSON.stringify(factsOf(closedView(btc, { leverage: 40 }), { via: 'deskwolf' })));
  const made = await (await makeRoute(deps(store), new Request(`${SITE}/api/share`, { method: 'POST', body: form, headers: { 'sec-fetch-site': 'same-origin' } }))).json();
  const html = await (await pageRoute(deps(store), made.id)).text();
  return { id: made.id, key: made.key, html };
}

/** The attributes of the page's one `[data-drop]` button, as the browser would read them. */
function dropOf(html) {
  const tag = html.match(/<button[^>]*data-drop="[^"]*"[^>]*>/)[0];
  const attrs = {};
  for (const [, name, value] of tag.matchAll(/([a-z-]+)="([^"]*)"/g)) attrs[name] = value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return attrs;
}

/** The page's script in a browser of its own: its storage before, what it asked the network. */
function visit(html, kept = {}) {
  const storage = new Map(Object.entries(kept));
  const asked = [];
  const attrs = dropOf(html);
  const button = { hidden: true, disabled: false, textContent: '', getAttribute: (n) => attrs[n] ?? null, addEventListener: () => {} };
  const context = {
    document: { querySelector: (q) => (q === '[data-drop]' ? button : null) },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    fetch: (url, init) => {
      asked.push({ url, init });
      return Promise.resolve({ ok: true });
    },
    confirm: () => false,
    Date: { now: () => NOW },
    JSON,
  };
  vm.runInNewContext(SHARE_SCRIPT, context);
  return { storage, asked, button };
}

test('a reader opens the partner’s card: the code is kept at once, the visit counted — before any press', async () => {
  const { html } = await partnerCard();
  const { storage, asked, button } = visit(html);
  const memory = parsePartner(storage.get(PARTNER_KEY) ?? null, NOW);
  assert.equal(memory?.code, 'deskwolf');
  assert.deepEqual(memory?.joined, []);
  assert.deepEqual(asked.map((a) => a.url), ['/r/deskwolf?c=card'], 'one click counted by the partner route itself');
  assert.equal(asked[0].init.redirect, 'manual');
  assert.equal(button.hidden, true, 'no «Delete» for a reader');
  // Whatever way they go on, the terminal reads the same memory and asks their wallet to join.
  assert.equal(askJoin(memory, '0x1111111111111111111111111111111111111111'), true);
});

test('every way on from the card stays on rxn.gg, where that memory is read', async () => {
  const { html } = await partnerCard();
  const hrefs = [...html.matchAll(/<a[^>]*href="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(hrefs.some((h) => h.startsWith('/trade?market=BTC') && h.includes('via=deskwolf')), '«Trade» carries the code too');
  const away = hrefs.filter((h) => !h.startsWith('/') && !h.startsWith('#') && !/^https:\/\/(x\.com|t\.me|github\.com|discord\.gg)\//.test(h));
  assert.deepEqual(away, [], 'the menu and the logo lead to pages of this site');
});

test('the first partner holds; the maker’s browser and the partner’s own count nothing', async () => {
  const { id, key, html } = await partnerCard();
  // An earlier partner's link, kept a day ago: it holds for its thirty days.
  const earlier = JSON.stringify({ code: 'nightdesk', at: NOW - 86_400_000, joined: [] });
  assert.equal(parsePartner(visit(html, { [PARTNER_KEY]: earlier }).storage.get(PARTNER_KEY), NOW).code, 'nightdesk');
  assert.equal(keepFirst(parsePartner(earlier, NOW), 'deskwolf', NOW).code, 'nightdesk', 'as the partner route keeps it');
  // Older than thirty days: forgotten, this card's partner is the first again.
  const stale = JSON.stringify({ code: 'nightdesk', at: NOW - 31 * 86_400_000, joined: [] });
  assert.equal(parsePartner(visit(html, { [PARTNER_KEY]: stale }).storage.get(PARTNER_KEY), NOW).code, 'deskwolf');
  // The browser that made the card keeps its key: «Delete» for it, no visit of its own.
  const maker = visit(html, { 'rxn.share.mine.v1': JSON.stringify([{ id, key }]) });
  assert.equal(maker.storage.has(PARTNER_KEY), false);
  assert.deepEqual(maker.asked, []);
  assert.equal(maker.button.hidden, false);
  // The partner's own browser (their link kept) is no visit of theirs either.
  const own = visit(html, { 'rxn.partner.link.v1': JSON.stringify({ link: 'https://rxn.gg/r/deskwolf' }) });
  assert.equal(own.storage.has(PARTNER_KEY), false);
  assert.deepEqual(own.asked, []);
});
