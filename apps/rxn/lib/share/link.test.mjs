import { BAR_SCRIPT } from "../bar/script.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { bannedIn, closedView, openView, postText } from "./card.ts";
import { altOf, descriptionOf, factsOf, imageOf, isCardImage, isId, LINK_SIZE, linkOf, newId, newKey, parseFacts, titleOf, tradeHrefOf } from "./link.ts";
import { LINK_DAYS, memoryLinkStore, parseRecord } from "./links.ts";
import { mineOf } from "./mine.ts";
import { callerOf, dropRoute, imageRoute, makeRoute, pageRoute, shareCsp, SHARE_CSS, SHARE_SCRIPT, sweepRoute } from "./serve.ts";
import { tradesOf } from "./trades.ts";

const DAY = Date.parse("2026-11-03T14:21:09Z");
const btc = tradesOf([
  { id: "1", coin: "BTC", time: DAY - 5_000_000, side: "buy", price: 77_051, size: 0.01, fee: 0.3, start: 0 },
  { id: "2", coin: "BTC", time: DAY, side: "sell", price: 78_052, size: 0.01, fee: 0.3, start: 0.01 },
])[0];
const view = closedView(btc, { leverage: 40 });
const nvda = openView({ coin: "xyz:NVDA", size: 2, entry: 200, leverage: 10, mark: 210, at: DAY }, null);

/** A PNG's first bytes: the signature and an IHDR of `w` × `h` — what the store reads of it. */
function png(w, h, rest = 64) {
  const b = new Uint8Array(33 + rest);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

/** A JPEG's first bytes: SOI, an APP0 of a few bytes, then a baseline SOF0 of `w` × `h`. */
function jpeg(w, h) {
  const b = new Uint8Array(40);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x06, 0, 0, 0, 0, 0xff, 0xc0, 0x00, 0x11, 0x08]);
  new DataView(b.buffer).setUint16(15, h);
  new DataView(b.buffer).setUint16(17, w);
  return b;
}

test("a link's facts are what the card shows: the percent as it rounds it, the day, dollars only with «Show $»", () => {
  const f = factsOf(view);
  assert.equal(f.coin, "BTC");
  assert.equal(f.state, "closed");
  assert.equal(f.day, "2026-11-03");
  assert.equal(f.pnl, null, "no dollars unless shown");
  assert.equal(f.pct, Number(view.pct.toFixed(Math.abs(view.pct) < 10 ? 2 : Math.abs(view.pct) < 100 ? 1 : 0)));
  assert.doesNotMatch(JSON.stringify(f), /77,?051|78,?052|14:21|0x[0-9a-f]{8}/i, "no price, no time, no address");
  assert.equal(factsOf(view, { usd: true }).pnl, Math.round(view.pnl * 10_000) / 10_000);
  assert.equal(factsOf(view, { via: "nightdesk" }).via, "nightdesk");
  assert.equal(factsOf(view, { via: "0xdeadbeef00" }).via, null, "a word that is no partner's code is dropped");
});

test("the server takes facts field by field: anything more, or anything off, is no card", () => {
  const f = factsOf(view, { usd: true });
  assert.deepEqual(parseFacts(JSON.parse(JSON.stringify(f)), DAY), f);
  assert.equal(parseFacts({ ...f, address: "0xabc" }, DAY), null, "no field beyond the card's");
  assert.equal(parseFacts({ ...f, coin: "<script>" }, DAY), null);
  assert.equal(parseFacts({ ...f, side: "up" }, DAY), null);
  assert.equal(parseFacts({ ...f, pct: Number.NaN }, DAY), null);
  assert.equal(parseFacts({ ...f, day: "2026-02-30" }, DAY), null);
  assert.equal(parseFacts({ ...f, day: "2026-11-09" }, DAY), null, "no day ahead");
  assert.equal(parseFacts({ ...f, via: "RXN" }, DAY), null);
  assert.equal(parseFacts({ ...f, pct: 13.1234567 }, DAY).pct, 13.1, "kept no finer than the card writes");
  assert.equal(parseFacts(factsOf(nvda), DAY).coin, "xyz:NVDA");
});

test("the page's words: the result in a few words for X's title, what it is of, no leverage, no promise", () => {
  const f = factsOf(view);
  assert.match(titleOf(f), /^BTC long \+\d+(\.\d+)?% · RXN$/);
  assert.ok(titleOf(f).length <= 70);
  assert.match(descriptionOf(f), /^Return, after fees\. Hyperliquid, before funding, 3 Nov 2026\. Every market\. One terminal\.$/);
  assert.match(descriptionOf(factsOf(nvda)), /^Return, at the mark, before fees\. Hyperliquid \(xyz, HIP-3\), before funding/);
  assert.match(descriptionOf(factsOf(view, { usd: true })), / [+-]\$[\d,.]+\. Hyperliquid/);
  for (const text of [titleOf(f), descriptionOf(f), altOf(f), titleOf(factsOf(nvda))]) {
    assert.equal(bannedIn(text, true), null, text);
    assert.doesNotMatch(text, /40×|40x/i);
  }
  const practice = factsOf(closedView(btc, { leverage: 2, practice: true }));
  assert.match(titleOf(practice), /^Demo · BTC long/);
  assert.match(descriptionOf(practice), /no real money/);
  assert.equal(titleOf(factsOf(nvda)).startsWith("NVDA long "), true, "a HIP-3 market by its own name");
});

test("the post: the market's $ticker, the card's link and nothing else to click — no hashtag, no link to the home page", () => {
  const text = postText(nvda);
  assert.match(text, /^My \$NVDA long is /);
  assert.doesNotMatch(text, /#|https?:/);
});

test("the page's «Trade» opens the card's market with the card's mark, and a partner's code when a partner shared it", () => {
  assert.equal(tradeHrefOf(factsOf(nvda)), "/trade?market=xyz:NVDA&ref=pnl");
  assert.equal(tradeHrefOf(factsOf(closedView(btc, { practice: true }))), "/trade?market=BTC&ref=practice");
  assert.equal(tradeHrefOf(factsOf(view, { via: "nightdesk" })), "/trade?market=BTC&ref=pnl&via=nightdesk");
});

test("an id no one guesses: 96 random bits as 16 letters; a key of 256", () => {
  const ids = new Set(Array.from({ length: 2000 }, () => newId()));
  assert.equal(ids.size, 2000);
  for (const id of ids) assert.ok(isId(id), id);
  assert.match(newKey(), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(linkOf("AbCdEfGh_-012345"), "https://rxn.gg/s/AbCdEfGh_-012345");
});

test("the store takes a card's picture only: a PNG or a JPEG of the wide card's very size", () => {
  assert.deepEqual(imageOf(png(2400, 1260)), { type: "image/png", width: 2400, height: 1260 });
  assert.deepEqual(imageOf(jpeg(2400, 1260)), { type: "image/jpeg", width: 2400, height: 1260 });
  assert.equal(isCardImage(png(LINK_SIZE.width, LINK_SIZE.height)), "image/png");
  assert.equal(isCardImage(jpeg(LINK_SIZE.width, LINK_SIZE.height)), "image/jpeg");
  assert.equal(isCardImage(png(2160, 2700)), null, "a tall card is no link's picture");
  assert.equal(isCardImage(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), null);
  assert.equal(isCardImage(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])), null, "no GIF");
});

test("this browser's links: only well-formed ones are read back", () => {
  const good = { id: "AbCdEfGh_-012345", key: "k".repeat(43), link: "https://rxn.gg/s/AbCdEfGh_-012345", at: 1 };
  assert.deepEqual(mineOf(JSON.stringify([good, { id: "x" }, null, { ...good, link: "https://evil.example/x" }])), [good]);
  assert.deepEqual(mineOf("{"), []);
});

/* ------------------------------------------------------------- routes -- */

const SITE = "https://rxn.gg";
const deps = (store, over = {}) => ({ store, site: SITE, now: DAY, onVercel: false, partner: async (code) => code === "nightdesk", ...over });
const post = (form, headers = {}) => new Request(`${SITE}/api/share`, { method: "POST", body: form, headers: { "sec-fetch-site": "same-origin", ...headers } });
const formOf = (facts, picture = png(2400, 1260)) => {
  const form = new FormData();
  form.set("card", new Blob([picture], { type: "image/png" }), "card.png");
  form.set("facts", JSON.stringify(facts));
  return form;
};
async function make(store, facts = factsOf(view)) {
  const res = await makeRoute(deps(store), post(formOf(facts)));
  return { res, body: await res.json() };
}

test("«Post on X» makes a link: its id, its address on rxn.gg and a key for this browser alone; the store keeps the key's hash", async () => {
  const store = memoryLinkStore();
  const { res, body } = await make(store);
  assert.equal(res.status, 201);
  assert.ok(isId(body.id));
  assert.equal(body.link, `${SITE}/s/${body.id}`);
  const record = await store.get(body.id);
  assert.equal(record.keyHash, createHash("sha256").update(body.key).digest("hex"));
  assert.doesNotMatch(JSON.stringify(record), new RegExp(body.key), "the key itself is never kept");
  assert.deepEqual(parseRecord(JSON.stringify(record)), record);
  assert.equal(res.headers.get("cache-control"), "no-store, private");
});

test("a link is made from a page of this site only, of a card's picture and facts only, a few a caller", async () => {
  const store = memoryLinkStore();
  assert.equal((await makeRoute(deps(store), post(formOf(factsOf(view)), { "sec-fetch-site": "cross-site" }))).status, 403);
  assert.equal((await makeRoute(deps(store), post(formOf(factsOf(view), png(1200, 1200))))).status, 400, "not the card's size");
  assert.equal((await makeRoute(deps(store), post(formOf({ ...factsOf(view), extra: 1 })))).status, 400);
  assert.equal((await makeRoute(deps(null), post(formOf(factsOf(view))))).status, 503, "no store: the post goes as before");
  const busy = memoryLinkStore();
  let last = 0;
  for (let i = 0; i < 13; i += 1) last = (await makeRoute(deps(busy), post(formOf(factsOf(view))))).status;
  assert.equal(last, 429);
});

test("a partner's code goes on the link only when the programme knows it", async () => {
  const store = memoryLinkStore();
  const known = await make(store, factsOf(view, { via: "nightdesk" }));
  assert.equal((await store.get(known.body.id)).facts.via, "nightdesk");
  const unknown = await make(store, factsOf(view, { via: "someone" }));
  assert.equal((await store.get(unknown.body.id)).facts.via, null);
});

test("the page names the card's own picture for X and every other preview, and is never indexed", async () => {
  const store = memoryLinkStore();
  const { body } = await make(store, factsOf(nvda));
  const res = await pageRoute(deps(store), body.id);
  assert.equal(res.status, 200);
  const html = await res.text();
  const image = `${SITE}/s/${body.id}/card.png`;
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.ok(html.includes(`<meta name="twitter:image" content="${image}">`));
  assert.ok(html.includes(`<meta property="og:image" content="${image}">`));
  assert.match(html, /<meta property="og:image:width" content="2400"><meta property="og:image:height" content="1260">/);
  assert.match(html, /<meta name="twitter:site" content="@rxn_gg">/);
  assert.match(html, /<title>NVDA long \+50\.0% · RXN<\/title>/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.ok(html.includes('href="/trade?market=xyz:NVDA&amp;ref=pnl"'));
  assert.match(html, />Trade NVDA on RXN</);
  assert.doesNotMatch(html, /\$\d/, "no dollars unless shown");
  // Its one style and one script are the ones its policy names.
  const sha = (t) => createHash("sha256").update(t, "utf8").digest("base64");
  assert.ok(html.includes(`<style>${SHARE_CSS}</style>`) && html.includes(`<script>${SHARE_SCRIPT}</script>`));
  assert.equal(html.match(/<script>/g).length, 2, "the page's own and RXN's one bar's");
  assert.ok(html.includes(`<script>${BAR_SCRIPT}</script>`));
  assert.ok(res.headers.get("content-security-policy").includes(`'sha256-${sha(SHARE_SCRIPT)}' 'sha256-${sha(BAR_SCRIPT)}'`));
  assert.ok(shareCsp().includes(`'sha256-${sha(SHARE_CSS)}'`));
  // The picture itself.
  const pic = await imageRoute(deps(store), body.id, "card.png");
  assert.equal(pic.status, 200);
  assert.equal(pic.headers.get("content-type"), "image/png");
  assert.equal((await imageRoute(deps(store), body.id, "card.jpg")).status, 404, "only its own type");
  assert.equal((await pageRoute(deps(store), "AbCdEfGh_-012345")).status, 404);
  assert.equal((await pageRoute(deps(store), "../x")).status, 404);
});

test("dollars on the page only when the card shows them", async () => {
  const store = memoryLinkStore();
  const { body } = await make(store, factsOf(nvda, { usd: true }));
  const html = await (await pageRoute(deps(store), body.id)).text();
  assert.match(html, /\+\$20\.00/);
});

test("the browser that made a link takes it back with its key; no one else can", async () => {
  const store = memoryLinkStore();
  const { body } = await make(store);
  const drop = (key, headers = {}) => dropRoute(deps(store), new Request(`${SITE}/api/share/${body.id}`, { method: "DELETE", headers: { "sec-fetch-site": "same-origin", "x-share-key": key, ...headers } }), body.id);
  assert.equal((await drop(newKey())).status, 403);
  assert.equal((await drop(body.key, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.ok(await store.get(body.id));
  assert.equal((await drop(body.key)).status, 200);
  assert.equal(await store.get(body.id), null);
  assert.equal(await store.image(body.id, "image/png"), null);
  assert.equal((await pageRoute(deps(store), body.id)).status, 404);
  assert.equal((await imageRoute(deps(store), body.id, "card.png")).status, 404);
  assert.equal((await drop(body.key)).status, 200, "gone is gone");
});

test("a partner's card: the page keeps the code as their own link does and counts the visit by that route; the maker's browser never", async () => {
  const store = memoryLinkStore();
  const { body } = await make(store, factsOf(view, { via: "nightdesk" }));
  const html = await (await pageRoute(deps(store), body.id)).text();
  assert.ok(html.includes('data-via="nightdesk"'));
  assert.ok(html.includes("&amp;via=nightdesk"), "«Trade» carries the code too");
  assert.match(SHARE_SCRIPT, /if\(!k&&!self&&via&&/, "the maker's browser (the key), or the partner's own (their link kept): no visit of their own");
  assert.match(SHARE_SCRIPT, /localStorage\.setItem\('rxn\.partner\.v1'/);
  assert.match(SHARE_SCRIPT, /now-p\.at<=2592000000/, "the first code holds thirty days, as keep.ts");
  assert.match(SHARE_SCRIPT, /fetch\('\/r\/'\+via\+'\?c=card',\{redirect:'manual'/);
  const plain = await make(store);
  assert.doesNotMatch(await (await pageRoute(deps(store), plain.body.id)).text(), /data-via="/);
});

test("a link not there is never cached; the page says RXN did not check the card", async () => {
  const store = memoryLinkStore();
  assert.equal((await pageRoute(deps(store), "AbCdEfGh_-012345")).headers.get("cache-control"), "no-store");
  const { body } = await make(store);
  assert.match(await (await pageRoute(deps(store), body.id)).text(), /does not check it/);
});

test("callers: hashed with the deployment's salt; an IPv6 address by its /64", () => {
  assert.equal(callerOf("2001:db8:1:2:aaaa::1", "s"), callerOf("2001:db8:1:2:ffff:1:2:3", "s"));
  assert.notEqual(callerOf("2001:db8:1:3::1", "s"), callerOf("2001:db8:1:2::1", "s"));
  assert.notEqual(callerOf("203.0.113.7", "a"), callerOf("203.0.113.7", "b"));
  assert.notEqual(callerOf("203.0.113.7", "s"), createHash("sha256").update("203.0.113.7").digest("hex").slice(0, 32));
});

test("a day's cap per caller: ten minutes apart, the sixty-first link of a day waits", async () => {
  const store = memoryLinkStore();
  let last = 0;
  for (let i = 0; i < 61; i += 1) last = (await makeRoute(deps(store, { now: DAY + i * 11 * 60_000 }), post(formOf(factsOf(view))))).status;
  assert.equal(last, 429);
});

test("a store that does not keep the link: a plain 503, and the post goes as before", async () => {
  const store = { ...memoryLinkStore(), put: async () => Promise.reject(new Error("down")) };
  const res = await makeRoute(deps(store), post(formOf(factsOf(view))));
  assert.equal(res.status, 503);
});

test("the record lives a year in Redis; the day's sweep takes only pictures whose record is gone, and runs only for the cron", async () => {
  assert.equal(LINK_DAYS, 365);
  const src = (await import("node:fs")).readFileSync(new URL("./links.ts", import.meta.url), "utf8");
  assert.match(src, /'SET', key\(`link:\$\{id\}`\), JSON\.stringify\(record\), 'EX', LINK_DAYS \* 86_400/);
  const mem = memoryLinkStore();
  const { body } = await make(mem);
  const stray = "ZZZZZZZZZZZZZZZZ";
  // A picture left alone: its record gone (expired, or a put that failed half-way).
  await mem.put(stray, await mem.get(body.id), png(2400, 1260));
  await mem.drop(stray, "image/jpeg");
  const req = new Request(`${SITE}/api/cron/share`);
  assert.equal((await sweepRoute(deps(mem), req, false)).status, 401);
  assert.equal((await sweepRoute(deps(mem), req, null)).status, 503, "no secret, no sweep");
  assert.deepEqual(await (await sweepRoute(deps(mem), req, true)).json(), { swept: 1 });
  assert.equal(await mem.image(stray, "image/png"), null);
  assert.ok(await mem.image(body.id, "image/png"), "a picture with its record stays");
});

test("the sweep's door: Vercel Cron's bearer secret, compared whole", async () => {
  const { cronAllowed } = await import("./serve.ts");
  const req = (auth) => new Request(`${SITE}/api/cron/share`, { headers: auth ? { authorization: auth } : {} });
  assert.equal(cronAllowed(req("Bearer s3cret"), { CRON_SECRET: "s3cret" }), true);
  assert.equal(cronAllowed(req("Bearer s3cre"), { CRON_SECRET: "s3cret" }), false);
  assert.equal(cronAllowed(req(null), { CRON_SECRET: "s3cret" }), false);
  assert.equal(cronAllowed(req("Bearer x"), {}), null);
});

test("R2: a code taken back since the card binds no one; an IPv6 /64 once :: is written out; deletes have no shared ceiling", async () => {
  const store = memoryLinkStore();
  const { body } = await make(store, factsOf(view, { via: "nightdesk" }));
  const later = await (await pageRoute(deps(store, { partner: async () => false }), body.id)).text();
  assert.doesNotMatch(later, /data-via="|via=nightdesk/);
  assert.equal(callerOf("2001:db8::1:2:3:4", "s"), callerOf("2001:db8:0:0:9:9:9:9", "s"));
  assert.equal(callerOf("2001:db8:0:0::1", "s"), callerOf("2001:0db8::ffff", "s"));
  assert.notEqual(callerOf("2001:db8:0:1::1", "s"), callerOf("2001:db8::1", "s"));
  const { LIMITS } = await import("./serve.ts");
  assert.equal(LIMITS.drop.all, Infinity);
});
