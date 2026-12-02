import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { arrive, channelOf, ENTRY_REFS, entryOf, isPlace, isRef, parseMemory, postDayOf, REF_DAYS, REF_KEY, REF_STEPS, refOf, STEPS_BEFORE, take, tallyBody, withoutRef, withRef } from "./ref.ts";
import {
  ADD_SCRIPT, CALLER_DAY, callerOfDay, cappedOf, countOf, FIELD_CAPS, hashOf, KEEP_S, LIVE_MS, liveCodesOf, memoryRefStore, POST_DAYS, postFresh, READ_SCRIPT, redisRefStore, refStore, refStoreOf, refTally, refTallyOf, tallyOf, tallyRoute,
} from "./ref-tally.ts";
import { memoryWindow } from "./v1/window.ts";

const NOW = Date.UTC(2026, 10, 2, 9, 0);

/** A programme's store that knows `kiyo` and `night-desk` as live, and counts its reads. */
const partners = (live = ["kiyo", "night-desk"]) => {
  const store = { reads: 0, async byCode(code) {
    store.reads += 1;
    return live.includes(code) ? { code, address: "0x7e57000000000000000000000000000000000001", at: NOW } : null;
  } };
  return store;
};

/** What `/api/ref` counts with in a test: a store in memory, a window in memory, callers told by `x-real-ip`. */
const tallyDeps = (store = memoryRefStore(), programme = partners(), window = memoryWindow()) => ({ store, window, callerOf: callerOfDay(true, "secret"), live: liveCodesOf(programme) });

test("a tag names a place, never a person: a closed list of places; an address, a phone, a hash or a name is no tag", () => {
  for (const ok of ["tg", "tg-trade", "tg-alert", "tg-guard", "tg-listing", "x-listing-20261102", "x-funding-record-20261102", "x-rxn-week-20261109", "pnl", "practice"]) assert.equal(isRef(ok), true, ok);
  const bad = [
    "", "-x", "x-", "X-Listing", "x_listing", "x.listing", "x listing", `x-${"a".repeat(39)}`, "tg-@rxn",
    "0x7e57000000000000000000000000000000000001", "x-0xabcdef", "tg-123456789", "x-chat-7e5700000000000000006e51", "x-<script>", null, 7,
    "380-67-123-45-67", "tg-380-67-123-45-67", "x-2026-11-02-15-30", "card-funding", "kol-somebody", "a", "x1", "x", "x-feature-1104",
    "tg-alice", "tg-12345678", "x-john-smith", "x-john-smith-20261102", "x-listing-2026110", "x-listing-38067123", "x-listing-20261345", "x-listing-20260230",
  ];
  for (const no of bad) assert.equal(isRef(no), false, String(no));
});

test("a listing is a place: DefiLlama's link is a tag, a near miss is not", () => {
  assert.equal(isRef("defillama"), true);
  assert.equal(refOf("?ref=defillama"), "defillama");
  assert.equal(refOf("?ref=DefiLlama"), "defillama", "lower-cased as any tag");
  assert.equal(channelOf("defillama"), "defillama", "the weekly report's channel: the tag's first word");
  for (const no of ["defillama-x", "defi-llama", "llama", "defillama-20261111", "defillama.com", "x-defillama-20261111"]) assert.equal(isRef(no), false, no);
  assert.equal(withRef("https://rxn.gg/", "defillama"), "https://rxn.gg/?ref=defillama");
});

test("the tag of a link: lower-cased, checked; anything else is none", () => {
  assert.equal(refOf("?market=BTC&ref=tg-trade"), "tg-trade");
  assert.equal(refOf("?ref=X-Listing-20261102"), "x-listing-20261102");
  assert.equal(refOf("?ref=0x7e57000000000000000000000000000000000001"), null);
  assert.equal(refOf("?ref=tg-380-67-123-45-67"), null, "a phone with dashes");
  assert.equal(refOf("?market=BTC"), null);
  assert.equal(refOf(new URLSearchParams("ref=%20tg%20")), "tg");
  assert.equal(channelOf("x-listing-20261102"), "x");
  assert.equal(channelOf("tg"), "tg");
});

test("a link with the tag keeps its query as written, HIP-3 colons too; a second tag replaces the first", () => {
  assert.equal(withRef("https://rxn.gg/trade?market=xyz:TSLA&side=long", "tg-trade"), "https://rxn.gg/trade?market=xyz:TSLA&side=long&ref=tg-trade");
  assert.equal(withRef("https://rxn.gg/trade", "tg"), "https://rxn.gg/trade?ref=tg");
  assert.equal(withRef("https://rxn.gg/?ref=old&market=BTC", "x-feature-20261104"), "https://rxn.gg/?market=BTC&ref=x-feature-20261104");
  assert.equal(withRef("https://rxn.gg/trade?market=BTC#book", "tg"), "https://rxn.gg/trade?market=BTC&ref=tg#book");
  assert.equal(withRef("https://rxn.gg/trade?market=BTC", "0x7e570000000000000000"), "https://rxn.gg/trade?market=BTC", "no tag, no change");
  assert.equal(withoutRef("https://rxn.gg/trade?market=BTC&ref=tg-trade"), "https://rxn.gg/trade?market=BTC");
  assert.equal(withoutRef("https://rxn.gg/trade?market=xyz:TSLA"), "https://rxn.gg/trade?market=xyz:TSLA", "an address without a tag is left as it is");
});

test("the browser's memory: a new tag starts afresh, the same tag keeps its steps, an old one is forgotten", () => {
  const first = arrive(null, "tg-trade", NOW);
  assert.deepEqual(first, { ref: "tg-trade", at: NOW, steps: [] });
  const { memory: walked, fresh } = take(take(first, "visit").memory, "wallet");
  assert.equal(fresh, true);
  assert.deepEqual(walked.steps, ["visit", "wallet"]);
  assert.equal(take(walked, "wallet").fresh, false, "a step is counted once");
  assert.equal(arrive(walked, "tg-trade", NOW + 1000), walked, "the same tag again keeps what was done");
  assert.deepEqual(arrive(walked, "x-listing-20261102", NOW + 1000).steps, [], "another tag starts afresh");
  assert.equal(arrive(walked, null, NOW), walked, "a visit without a tag keeps the tag");
  assert.equal(take(null, "visit").fresh, false, "no tag, nothing counted");
  // Steps keep the funnel's order whatever order they come in.
  assert.deepEqual(take(take(first, "position").memory, "visit").memory.steps, ["visit", "position"]);

  const raw = JSON.stringify(walked);
  assert.deepEqual(parseMemory(raw, NOW + 1000), walked);
  assert.equal(parseMemory(raw, NOW + REF_DAYS * 86_400_000 + 1), null, "forgotten after its days");
  assert.equal(parseMemory("{bad", NOW), null);
  assert.equal(parseMemory(JSON.stringify({ ...walked, ref: "0x7e570000000000000000" }), NOW), null);
  assert.deepEqual(parseMemory(JSON.stringify({ ...walked, steps: ["wallet", "bogus", "visit"] }), NOW).steps, ["visit", "wallet"]);
});

test("a browser already trading: counted once as such, then only for what it signs because of the tag", () => {
  const known = arrive(null, "tg-trade", NOW, true);
  assert.equal(known.known, true);
  const came = take(known, "visit");
  assert.deepEqual([came.fresh, came.step, came.memory.steps], [true, "known", ["known"]], "its visit counts as known, never as a person new here");
  for (const step of ["visit", "terminal", "wallet", "ready", "funded", "trade", "position"]) assert.equal(take(came.memory, step, "2026-11-02").fresh, false, step);
  const joined = take(take(came.memory, "contest").memory, "partner");
  assert.deepEqual([joined.fresh, joined.memory.steps], [true, ["partner", "contest", "known"]], "a competition and a partner are what the tag brought");
  assert.equal(parseMemory(JSON.stringify(joined.memory), NOW + 1000).known, true, "kept across pages");
  assert.equal(arrive(null, "tg-trade", NOW).known, undefined, "a new browser walks the whole way");
  assert.equal(take(arrive(null, "tg-trade", NOW), "wallet").fresh, true);
  assert.equal(take(arrive(null, "tg-trade", NOW), "known").fresh, false, "known is the browser's own word, never asked for");
});

test("a trade on a later UTC day than the first is the second day — once, and never on the first day", () => {
  const m = arrive(null, "x-feature-20261116", NOW);
  const first = take(m, "trade", "2026-11-02");
  assert.deepEqual([first.fresh, first.step, first.memory.tradeDay], [true, "trade", "2026-11-02"]);
  assert.equal(take(first.memory, "trade", "2026-11-02").fresh, false, "another trade the same day is no second day");
  const second = take(first.memory, "trade", "2026-11-03");
  assert.deepEqual([second.fresh, second.step, second.memory.steps], [true, "second", ["trade", "second"]]);
  assert.equal(second.memory.tradeDay, "2026-11-02", "the first trade's day stays");
  assert.equal(take(second.memory, "trade", "2026-11-09").fresh, false, "the second day is counted once");
  assert.equal(take(first.memory, "second", "2026-11-03").fresh, false, "nobody asks for the second day: a trade is it");
  assert.equal(take(take(m, "trade").memory, "trade", "2026-11-03").fresh, false, "a first trade with no day kept is never followed by a second");
  assert.equal(parseMemory(JSON.stringify(first.memory), NOW).tradeDay, "2026-11-02");
  assert.equal(parseMemory(JSON.stringify({ ...first.memory, tradeDay: "02.11.2026" }), NOW).tradeDay, undefined, "a day that is not one is dropped");
});

test("the founder's own posts are a place of their own on X", () => {
  assert.equal(isRef("x-founder-20261117"), true);
  assert.equal(channelOf("x-founder-20261117"), "x", "the weekly report's channel: X, as RXN's own posts");
  for (const no of ["founder", "x-founder", "x-founder-1117", "x-someone-20261117"]) assert.equal(isRef(no), false, no);
});

test("a visit with no tag names its place itself — a link can never claim one", () => {
  assert.equal(entryOf("/", null), "direct");
  assert.equal(entryOf("/trade", "rxn.gg"), "direct", "this site itself");
  assert.equal(entryOf("/", "rxn-git-preview.vercel.app", "rxn-git-preview.vercel.app"), "direct", "a preview's own host");
  assert.equal(entryOf("/", "www.google.com"), "search");
  assert.equal(entryOf("/", "duckduckgo.com"), "search");
  assert.equal(entryOf("/", "t.co"), "site-x");
  assert.equal(entryOf("/", "t.me"), "site-telegram");
  assert.equal(entryOf("/news/guard", "chatgpt.com"), "site-ai");
  assert.equal(entryOf("/", "defillama.com"), "site-listings");
  assert.equal(entryOf("/", "somebody.example"), "site-other");
  assert.equal(entryOf("/c/night-cup", "t.co"), "contest", "a competition's page opened first is the place, whoever linked it");
  assert.equal(entryOf("/uk/c/night-cup", null), "contest");
  assert.equal(entryOf("/c/", null), "direct");
  assert.equal(entryOf("/", "https://rxn.gg/news/what-is-guard"), "news", "the first page after an article of the blog");
  assert.equal(entryOf("/trade", "https://rxn.gg/uk/news/what-is-guard?x=1"), "news");
  assert.equal(entryOf("/", "https://rxn.gg/learn"), "news", "the lessons' list");
  assert.equal(entryOf("/", "https://rxn.gg/markets"), "direct", "another page of the site");
  assert.equal(entryOf("/", "https://www.google.com/search?q=rxn"), "search", "another site: its host alone");
  assert.equal(entryOf("/", "https://somebody.example/news/rxn"), "site-other", "another site's path is never read as the blog");
  assert.equal(entryOf("/", "not a url://"), "direct");
  for (const place of ENTRY_REFS) {
    assert.equal(isPlace(place), true, place);
    assert.equal(isRef(place), false, `${place} is no link's tag`);
    assert.equal(refOf(`?ref=${place}`), null, `a link cannot claim ${place}`);
  }
  const m = arrive(null, "search", NOW);
  assert.deepEqual(parseMemory(JSON.stringify(take(m, "visit").memory), NOW + 1000), { ref: "search", at: NOW, steps: ["visit"] }, "kept as any place");
  assert.deepEqual(arrive(m, "tg-trade", NOW + 1000).ref, "tg-trade", "a tag that comes later names the place better");
});

test("a partner's link keeps its code beside the tag — another code is another place", () => {
  const p = arrive(null, "partner-x", NOW, false, "Night-Desk");
  assert.deepEqual(p, { ref: "partner-x", at: NOW, steps: [], via: "night-desk" });
  assert.equal(arrive(null, "tg-trade", NOW, false, "night-desk").via, undefined, "a code goes only with a partner's tag");
  assert.equal(arrive(null, "partner", NOW, false, "0x7e57000000000000000000000000000000000001").via, undefined, "an address is no code");
  const walked = take(p, "visit").memory;
  assert.equal(arrive(walked, "partner-x", NOW + 1000, false, "night-desk"), walked, "the same link again keeps its steps");
  assert.deepEqual(arrive(walked, "partner-x", NOW + 1000, false, "kiyo").steps, [], "another partner's link starts afresh");
  assert.equal(parseMemory(JSON.stringify(walked), NOW + 1000).via, "night-desk");
  assert.equal(parseMemory(JSON.stringify({ ...walked, ref: "tg" }), NOW + 1000).via, undefined, "a code kept with no partner's tag is dropped");
  assert.equal(tallyBody("partner-x", "visit", "night-desk"), '{"ref":"partner-x","step":"visit","via":"night-desk"}');
});

test("what a page sends its site: the place, the step and a partner's code, nothing else — and the server takes nothing else", () => {
  assert.equal(tallyBody("tg-trade", "wallet"), '{"ref":"tg-trade","step":"wallet"}');
  assert.deepEqual(countOf({ ref: "tg-trade", step: "wallet" }, NOW), { day: "2026-11-02", ref: "tg-trade", step: "wallet" });
  assert.equal(countOf({ ref: "tg-trade", step: "wallet", address: "0x7e57000000000000000000000000000000000001" }, NOW), null, "an extra field is refused");
  assert.equal(countOf({ ref: "tg-trade", step: "paid" }, NOW), null);
  assert.equal(countOf({ ref: "TG-TRADE!", step: "visit" }, NOW), null);
  assert.equal(countOf(["tg", "visit"], NOW), null);
  assert.deepEqual(countOf({ ref: "search", step: "funded" }, NOW), { day: "2026-11-02", ref: "search", step: "funded" }, "a place the browser named itself");
  assert.deepEqual(countOf({ ref: "partner-x", step: "trade", via: "night-desk" }, NOW), { day: "2026-11-02", ref: "partner-x", step: "trade", via: "night-desk" });
  assert.equal(countOf({ ref: "tg-trade", step: "visit", via: "night-desk" }, NOW), null, "a code with no partner's tag");
  assert.equal(countOf({ ref: "partner", step: "visit", via: "0x7e57000000000000000000000000000000000001" }, NOW), null, "an address is no code");
  assert.equal(countOf({ ref: "partner", step: "visit", via: "" }, NOW), null);
  assert.equal(refStore(), null, "off without the build's word");
  const tally = tallyOf([countOf({ ref: "tg-trade", step: "visit" }, NOW), countOf({ ref: "tg-trade", step: "visit" }, NOW), countOf({ ref: "tg-trade", step: "wallet" }, NOW), countOf({ ref: "partner", step: "visit", via: "kiyo" }, NOW)]);
  assert.deepEqual(tally, { v: 1, kind: "rxn.ref-tally", rows: [{ day: "2026-11-02", ref: "partner", via: "kiyo", step: "visit", count: 1 }, { day: "2026-11-02", ref: "tg-trade", step: "visit", count: 2 }, { day: "2026-11-02", ref: "tg-trade", step: "wallet", count: 1 }] });
  assert.deepEqual(REF_STEPS, ["visit", "terminal", "wallet", "ready", "funded", "trade", "position", "second", "partner", "contest", "known"]);
});

test("the page counts only with the build's word and no Global Privacy Control or Do Not Track, only to its own site, and keeps no cookie", () => {
  const source = readFileSync(new URL("./ref.ts", import.meta.url), "utf8");
  assert.match(source, /return process\.env\.NEXT_PUBLIC_RXN_REF_TALLY === '1' && !asksNot\(\);/, "the build's word, read as the build inlines it");
  assert.match(source, /n\.globalPrivacyControl === true \|\| n\.doNotTrack === '1'/, "read as the visit count reads it");
  assert.match(source, /function tally\([^)]*\): void \{\n {2}if \(!counting\(\)\) return;/);
  assert.match(source, /sendBeacon\?\.\('\/api\/ref'/);
  assert.match(source, /const OWNERS = \/\^\\\/admin/, "the admin is the operator's page");
  assert.doesNotMatch(source, /document\.cookie|fetch\(|https?:\/\/(?!rxn\.gg)/, "no cookie, no other request, no other site");
  const route = readFileSync(new URL("../app/api/ref/route.ts", import.meta.url), "utf8");
  assert.match(route, /tallyRoute\(refTally\(\), request\)/);
  const tally = readFileSync(new URL("./ref-tally.ts", import.meta.url), "utf8");
  assert.match(tally, /if \(!deps\) return answer\(404\);/, "closed while the count is off");
  assert.doesNotMatch(`${route}\n${tally}`, /request\.(?:ip|geo|cookies)\b|get\('(?:x-forwarded-for|cookie|referer)'\)/i, "cookies and forwarded addresses are never read");
  assert.equal([...tally.matchAll(/get\('x-real-ip'\)/g)].length, 1, "the edge's address is read once — for the caller's key of the day");
  assert.match(tally, /createHash\('sha256'\)\.update\(`\$\{secret\}\|rxn:ref\|\$\{day\}\|\$\{v6Net\(ip\) \?\? ip\}`\)/, "and only hashed with a secret and the day");
  assert.deepEqual([...tally.matchAll(/get\('user-agent'\)/g)].length, 1, "the agent is read once — to leave robots out");
  assert.match(tally, /robot\(request\.headers\.get\('user-agent'\)\)/);
  assert.equal(refTally(), null, "off without the build's word");
});

const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const post = (body, headers = {}) => new Request("https://rxn.gg/api/ref", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "sec-fetch-site": "same-origin", "user-agent": BROWSER, "content-type": "application/json", ...headers } });

test("/api/ref — 404 while off, only from the site's own page, a robot's step only left out", async () => {
  assert.equal((await tallyRoute(null, post({ ref: "tg", step: "visit" }), NOW)).status, 404);
  const store = memoryRefStore();
  const deps = tallyDeps(store);
  assert.equal((await tallyRoute(deps, post({ ref: "tg", step: "visit" }, { "sec-fetch-site": "cross-site" }), NOW)).status, 403);
  assert.equal((await tallyRoute(deps, post("{bad"), NOW)).status, 400);
  assert.equal((await tallyRoute(deps, post({ ref: "tg", step: "visit", wallet: "0x7e57000000000000000000000000000000000001" }), NOW)).status, 400);
  assert.equal((await tallyRoute(deps, post({ ref: "tg", step: "visit", pad: "x".repeat(300) }), NOW)).status, 400, "too large");
  for (let i = 0; i < 2; i++) assert.equal((await tallyRoute(deps, post({ ref: "tg", step: "visit" }), NOW)).status, 204);
  assert.equal((await tallyRoute(deps, post({ ref: "partner-x", step: "wallet", via: "kiyo" }), NOW)).status, 204);
  for (const agent of ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36", "python-requests/2.31", ""]) {
    assert.equal((await tallyRoute(deps, post({ ref: "tg", step: "visit" }, { "user-agent": agent }), NOW)).status, 204, agent || "no agent");
  }
  const read = await store.read(["2026-11-02"]);
  assert.deepEqual(read.rows, [{ day: "2026-11-02", ref: "partner-x", via: "kiyo", step: "wallet", count: 1 }, { day: "2026-11-02", ref: "tg", step: "visit", count: 2 }]);
  assert.deepEqual(read.skipped, [{ day: "2026-11-02", click: 0, step: 3 }], "the robots' steps are only counted as left out");
  const broken = { add: async () => assert.fail("never"), skip: async () => assert.fail("never"), read: async () => ({ rows: [], skipped: [] }) };
  broken.add = async () => {
    throw new Error("down");
  };
  assert.equal((await tallyRoute(tallyDeps(broken), post({ ref: "tg", step: "visit" }), NOW)).status, 204, "a store that does not answer costs the page nothing");
  const deaf = { ...tallyDeps(memoryRefStore()), window: { take: async () => { throw new Error("down"); }, give: async () => {} } };
  assert.equal((await tallyRoute(deaf, post({ ref: "tg", step: "visit" }), NOW)).status, 204, "nor does a window that does not answer");
});

test("the count's store — the build's word and the project's Redis, apart for previews; one command a count", async () => {
  const redis = { KV_REST_API_URL: "https://example-store.upstash.io", KV_REST_API_TOKEN: "t0ken" };
  assert.equal(refStoreOf({}), null);
  assert.equal(refStoreOf(redis), null, "no word, no count — whatever the store");
  assert.equal(refStoreOf({ NEXT_PUBLIC_RXN_REF_TALLY: "1" }), null, "no Redis, no count");
  assert.equal(refStoreOf({ ...redis, NEXT_PUBLIC_RXN_REF_TALLY: "on" }), null, "the word is 1, as the page reads it");
  assert.ok(refStoreOf({ ...redis, NEXT_PUBLIC_RXN_REF_TALLY: "1" }));
  const calls = [];
  const call = async (command) => {
    calls.push(command);
    return command[1] === READ_SCRIPT ? [["tg|" + "|visit", "3", "partner-x|kiyo|wallet", "1", "~click", "4", "bogus", "9", "tg||paid", "2", "tg|kiyo|visit", "1", "#code", "1", "#post", "7"], { "search||visit": 2 }] : 1;
  };
  const store = redisRefStore(call, "rxn:ref:preview:");
  await store.add({ day: "2026-11-02", ref: "partner-x", via: "kiyo", step: "wallet" });
  await store.skip("2026-11-02", "click");
  await store.add({ day: "2026-11-02", ref: "x-listing-20261101", step: "visit" });
  await store.add({ day: "2026-11-02", ref: "tg", step: "visit" });
  const read = await store.read(["2026-11-02", "2026-11-03"]);
  assert.deepEqual(calls[0], ["EVAL", ADD_SCRIPT, 1, "rxn:ref:preview:d:2026-11-02", "partner-x|kiyo|wallet", "code", FIELD_CAPS.code, KEEP_S], "a partner's code: capped as codes");
  assert.deepEqual(calls[1], ["EVAL", ADD_SCRIPT, 1, "rxn:ref:preview:d:2026-11-02", "~click", "-", 0, KEEP_S], "the left-out: never capped");
  assert.deepEqual(calls[2], ["EVAL", ADD_SCRIPT, 1, "rxn:ref:preview:d:2026-11-02", "x-listing-20261101||visit", "post", FIELD_CAPS.post, KEEP_S], "a post's tag: capped as posts");
  assert.deepEqual(calls[3], ["EVAL", ADD_SCRIPT, 1, "rxn:ref:preview:d:2026-11-02", "tg||visit", "-", 0, KEEP_S], "a place of the closed list: never capped");
  assert.deepEqual(calls[4], ["EVAL", READ_SCRIPT, 2, "rxn:ref:preview:d:2026-11-02", "rxn:ref:preview:d:2026-11-03"], "any number of days in one command");
  assert.deepEqual(read.rows, [
    { day: "2026-11-02", ref: "partner-x", via: "kiyo", step: "wallet", count: 1 },
    { day: "2026-11-02", ref: "tg", step: "visit", count: 3 },
    { day: "2026-11-03", ref: "search", step: "visit", count: 2 },
  ], "a field that is no place, code and step is left out, and so are the hash's own numbers of fields");
  assert.deepEqual(read.skipped, [{ day: "2026-11-02", click: 4, step: 0 }, { day: "2026-11-03", click: 0, step: 0 }]);
  assert.match(ADD_SCRIPT, /^-- rxnref:add/);
  assert.match(READ_SCRIPT, /^-- rxnref:read/);
});

test("posts' tags and partners' codes stop at caps of their own — the closed list's places are never crowded out", async () => {
  const store = memoryRefStore();
  const day = "2026-11-02";
  const kinds = ["listing", "feature", "news", "weekly", "rule", "diary", "figure", "steps", "answer", "rubric"];
  const posts = [];
  for (const kind of kinds) for (let d = 1; d <= 31; d++) for (const step of ["visit", "terminal", "wallet"]) posts.push({ day, ref: `x-${kind}-202610${String(d).padStart(2, "0")}`, step });
  assert.ok(posts.length > FIELD_CAPS.post);
  for (const c of posts) await store.add(c);
  for (let i = 0; i < FIELD_CAPS.code + 50; i++) await store.add({ day, ref: "partner", via: `code${i}`, step: "visit" });
  await store.add(posts[0]);
  await store.add({ day, ref: "tg-trade", step: "visit" });
  await store.add({ day, ref: "search", step: "funded" });
  await store.add({ day, ref: "partner-x", step: "visit" });
  await store.skip(day, "step");
  const read = await store.read([day]);
  assert.equal(read.rows.filter((r) => r.ref.startsWith("x-")).length, FIELD_CAPS.post, "a day keeps its cap of posts' fields");
  assert.equal(read.rows.filter((r) => r.via).length, FIELD_CAPS.code, "and its cap of partners' codes");
  assert.equal(read.rows.find((r) => r.ref === posts[0].ref && r.step === posts[0].step).count, 2, "a field already kept still counts past the cap");
  for (const [ref, step] of [["tg-trade", "visit"], ["search", "funded"], ["partner-x", "visit"]]) assert.ok(read.rows.some((r) => r.ref === ref && r.step === step && !r.via), `${ref} is counted past both caps`);
  assert.equal(read.skipped[0].step, 1, "the left-out are never capped");
  assert.deepEqual([cappedOf({ ref: "x-listing-20261101" }), cappedOf({ ref: "partner", via: "kiyo" }), cappedOf({ ref: "tg" }), cappedOf({ ref: "site-x" }), cappedOf({ ref: "partner" })], ["post", "code", null, null, null]);
  // The closed list times the steps is what the uncapped fields can ever be: a few hundred.
  const closed = ["tg", "tg-trade", "tg-alert", "tg-guard", "tg-listing", "tg-channel", "pnl", "practice", "points", "leaderboard", "results", "results-practice", "replay", "defillama", "partner", "partner-x", "partner-tg", "partner-li", "partner-card", "partner-embed", "embed", ...ENTRY_REFS];
  for (const ref of closed) assert.equal(isPlace(ref) && cappedOf({ ref }), null, ref);
  assert.ok(closed.length * REF_STEPS.length < 500, `${closed.length * REF_STEPS.length} fields`);
  assert.deepEqual(hashOf(day, ["tg||visit", "2", "tg||visit", "x"]).rows, [{ day, ref: "tg", step: "visit", count: 2 }], "a count that is no number is no row");
});

test("a post's tag counts only for a day a real link carries — at most POST_DAYS behind, at most a day ahead", () => {
  assert.equal(POST_DAYS, 2 * REF_DAYS, "a place lives REF_DAYS in a browser after it came: a step comes up to twice that after the post");
  assert.equal(postDayOf("x-listing-20261102"), "2026-11-02");
  assert.equal(postDayOf("x-founder-20261117"), "2026-11-17");
  for (const no of ["tg-trade", "search", "partner-x", "x-bogus-20261102"]) assert.equal(postDayOf(no), null, no);
  assert.equal(postFresh("2026-11-02", "2026-11-02"), true);
  assert.equal(postFresh("2026-11-03", "2026-11-02"), true, "RXN's time runs ahead of UTC: a day ahead is today somewhere");
  assert.equal(postFresh("2026-11-04", "2026-11-02"), false);
  assert.equal(postFresh("2026-09-03", "2026-11-02"), true, "60 days behind");
  assert.equal(postFresh("2026-09-02", "2026-11-02"), false, "61 days behind");
  assert.deepEqual(countOf({ ref: "x-listing-20261101", step: "trade" }, NOW), { day: "2026-11-02", ref: "x-listing-20261101", step: "trade" });
  for (const ref of ["x-listing-20301102", "x-listing-20261104", "x-listing-20260801", "x-listing-20990101"]) assert.equal(countOf({ ref, step: "visit" }, NOW), null, ref);
  assert.deepEqual(countOf({ ref: "tg", step: "visit" }, NOW), { day: "2026-11-02", ref: "tg", step: "visit" }, "a place with no day has no window");
});

test("a partner's code counts only while the programme knows it live — read once in a while, the step kept without a dead code", async () => {
  let at = NOW;
  const programme = partners();
  const live = liveCodesOf(programme, () => at);
  assert.equal(await live("kiyo"), true);
  assert.equal(await live("kiyo"), true);
  assert.equal(await live("nobody"), false);
  assert.equal(await live("nobody"), false);
  assert.equal(programme.reads, 2, "a code is read once in LIVE_MS");
  at += LIVE_MS + 1;
  assert.equal(await live("kiyo"), true);
  assert.equal(programme.reads, 3, "and again after it");
  assert.equal(await liveCodesOf(null)("kiyo"), false, "no programme, no live code");
  const failing = { byCode: async () => { throw new Error("down"); } };
  assert.equal(await liveCodesOf(failing)("kiyo"), false, "a programme that does not answer vouches for no code");

  const store = memoryRefStore();
  const deps = tallyDeps(store, programme);
  const ok = (body) => tallyRoute(deps, post(body), NOW);
  assert.equal((await ok({ ref: "partner-x", step: "visit", via: "kiyo" })).status, 204);
  assert.equal((await ok({ ref: "partner-x", step: "visit", via: "made-up" })).status, 204, "the page learns nothing");
  assert.equal((await ok({ ref: "partner", step: "funded", via: "made-up-too" })).status, 204);
  const read = await store.read(["2026-11-02"]);
  assert.deepEqual(read.rows, [
    { day: "2026-11-02", ref: "partner", step: "funded", count: 1 },
    { day: "2026-11-02", ref: "partner-x", step: "visit", count: 1 },
    { day: "2026-11-02", ref: "partner-x", via: "kiyo", step: "visit", count: 1 },
  ], "a code no partner holds is dropped: the step is a partner's link without a code (the overview's «no live code»)");
});

test("one caller writes at most CALLER_DAY a day — the forged 500 «funded» of a live code are 30", async () => {
  const store = memoryRefStore();
  const programme = partners();
  const deps = tallyDeps(store, programme);
  const from = (ip, body, headers = {}) => post(body, { "x-real-ip": ip, ...headers });
  for (let i = 0; i < 500; i++) assert.equal((await tallyRoute(deps, from("203.0.113.7", { ref: "partner", step: "funded", via: "kiyo" }), NOW + i)).status, 204);
  let read = await store.read(["2026-11-02"]);
  assert.deepEqual(read.rows, [{ day: "2026-11-02", ref: "partner", via: "kiyo", step: "funded", count: CALLER_DAY }]);
  assert.equal(programme.reads, 1, "past the caller's day no code is read");
  for (let i = 0; i < 5; i++) await tallyRoute(deps, from("203.0.113.7", { ref: "tg", step: "visit" }, { "user-agent": "python-requests/2.31" }), NOW + 600 + i);
  assert.deepEqual((await store.read(["2026-11-02"])).skipped[0].step, 0, "past it nothing is written, not even as left out");
  assert.equal((await tallyRoute(deps, from("198.51.100.4", { ref: "tg-trade", step: "visit" }), NOW + 700)).status, 204);
  for (let i = 0; i < CALLER_DAY + 5; i++) await tallyRoute(deps, from(`2001:db8:1:aaaa::${(i + 1).toString(16)}`, { ref: "search", step: "visit" }), NOW + 800 + i);
  read = await store.read(["2026-11-02"]);
  assert.equal(read.rows.find((r) => r.ref === "tg-trade").count, 1, "another caller counts on its own");
  assert.equal(read.rows.find((r) => r.ref === "search").count, CALLER_DAY, "an IPv6 /64 is one caller, whatever address of it");
  const tomorrow = Date.UTC(2026, 10, 3, 0, 1);
  assert.equal((await tallyRoute(deps, from("203.0.113.7", { ref: "partner", step: "funded", via: "kiyo" }), tomorrow)).status, 204);
  assert.equal((await store.read(["2026-11-03"])).rows[0].count, 1, "a new day, a new allowance");
});

test("the caller's key is a hash of the day — the address is never kept, and tomorrow's key is another", async () => {
  const keys = [];
  const window = memoryWindow();
  const seen = { take: (key, ...rest) => (keys.push(key), window.take(key, ...rest)), give: window.give };
  const deps = { ...tallyDeps(memoryRefStore(), partners(), seen) };
  await tallyRoute(deps, post({ ref: "tg", step: "visit" }, { "x-real-ip": "203.0.113.7" }), NOW);
  await tallyRoute(deps, post({ ref: "tg", step: "visit" }, { "x-real-ip": "203.0.113.7" }), Date.UTC(2026, 10, 3, 9));
  assert.equal(keys.length, 2);
  for (const key of keys) {
    assert.match(key, /^[0-9a-f]{32}$/);
    assert.doesNotMatch(key, /203|113/);
  }
  assert.notEqual(keys[0], keys[1], "another day, another key");
  const callerOf = callerOfDay(true, "secret");
  const req = (ip) => new Request("https://rxn.gg/api/ref", { method: "POST", headers: { "x-real-ip": ip } });
  assert.notEqual(callerOf(req("203.0.113.7"), "2026-11-02"), callerOfDay(true, "other")(req("203.0.113.7"), "2026-11-02"), "salted with the deployment's secret");
  assert.equal(callerOfDay(false, "secret")(req("203.0.113.7"), "2026-11-02"), callerOfDay(false, "secret")(req("198.51.100.4"), "2026-11-02"), "off Vercel a header proves nothing: every caller is one");
});

test("forged posts' tags of 2030 are refused, and a day's real places are counted whatever a script sends", async () => {
  const store = memoryRefStore();
  const deps = tallyDeps(store);
  // The repro: 999 tags of days no link carries — every one refused, none kept.
  for (let i = 0; i < 999; i++) {
    const day = new Date(Date.UTC(2030, 0, 1) + i * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
    assert.equal((await tallyRoute(deps, post({ ref: `x-listing-${day}`, step: "visit" }, { "x-real-ip": `203.0.${i >> 8}.${i & 255}` }), NOW)).status, 400);
  }
  // Many callers sending every post's tag a real link could carry fill the posts' cap, never the closed list's places.
  const kinds = ["listing", "feature", "news", "weekly", "rule", "diary", "figure", "steps", "answer", "rubric"];
  let n = 0;
  for (const kind of kinds) for (let d = 0; d < 50; d++) {
    const day = new Date(NOW - d * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
    await tallyRoute(deps, post({ ref: `x-${kind}-${day}`, step: "visit" }, { "x-real-ip": `198.51.${n >> 8}.${n++ & 255}` }), NOW);
  }
  assert.equal((await tallyRoute(deps, post({ ref: "tg-trade", step: "visit" }, { "x-real-ip": "192.0.2.1" }), NOW + 3_600_000)).status, 204);
  const read = await store.read(["2026-11-02"]);
  assert.equal(read.rows.filter((r) => r.ref.startsWith("x-listing-203")).length, 0);
  assert.equal(read.rows.filter((r) => r.ref.startsWith("x-")).length, FIELD_CAPS.post);
  assert.deepEqual(read.rows.find((r) => r.ref === "tg-trade"), { day: "2026-11-02", ref: "tg-trade", step: "visit", count: 1 }, "the real tg-trade visit later that day is counted");
});

test("this deployment's count — the build's word and the project's Redis; callers' windows under rxn:ref:w:", async () => {
  const redis = { KV_REST_API_URL: "https://example-store.upstash.io", KV_REST_API_TOKEN: "t0ken" };
  assert.equal(refTallyOf({ ...redis }), null, "no word, no count");
  assert.equal(refTallyOf({ NEXT_PUBLIC_RXN_REF_TALLY: "1" }), null, "no Redis, no count");
  const deps = refTallyOf({ ...redis, NEXT_PUBLIC_RXN_REF_TALLY: "1", VERCEL: "1" }, null);
  assert.ok(deps && deps.store && deps.window && deps.callerOf && deps.live);
  assert.equal(await deps.live("kiyo"), false, "no programme: no code is live");
});

/* ———— the page, in a browser made of plain objects ———— */

let pageN = 0;
const KEPT = ["window", "localStorage", "location", "history", "document"];

/** A fresh copy of `ref.ts` in a browser at `href`: its storage, its beacons, its privacy words and the build's word. */
async function browser({ href = "https://rxn.gg/", referrer = "", tally = "1", gpc, dnt, cookie = "", keys = {} } = {}) {
  const ls = {};
  Object.defineProperties(ls, {
    getItem: { value: (k) => (Object.hasOwn(ls, k) ? ls[k] : null) },
    setItem: { value: (k, v) => { ls[k] = String(v); } },
    removeItem: { value: (k) => { delete ls[k]; } },
  });
  Object.assign(ls, keys);
  const beacons = [];
  const url = new URL(href);
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("window", globalThis);
  set("localStorage", ls);
  set("location", { href, search: url.search, pathname: url.pathname, hostname: url.hostname });
  set("history", { replaceState() {} });
  set("document", { referrer, cookie });
  set("navigator", { sendBeacon: (to, blob) => (beacons.push([to, blob]), true), ...(gpc === undefined ? {} : { globalPrivacyControl: gpc }), ...(dnt === undefined ? {} : { doNotTrack: dnt }) });
  if (tally === null) delete process.env.NEXT_PUBLIC_RXN_REF_TALLY;
  else process.env.NEXT_PUBLIC_RXN_REF_TALLY = tally;
  const ref = await import(`./ref.ts?browser=${++pageN}`);
  const sent = async () => Promise.all(beacons.map(async ([to, blob]) => [to, JSON.parse(await blob.text())]));
  const kept = () => (ls[REF_KEY] ? JSON.parse(ls[REF_KEY]) : null);
  return { ref, ls, sent, kept };
}

const NAVIGATOR = Object.getOwnPropertyDescriptor(globalThis, "navigator");
/** Back to no browser — once the page's own timer (the address bar's clean-up) has run. */
async function leave() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (const name of KEPT) delete globalThis[name];
  if (NAVIGATOR) Object.defineProperty(globalThis, "navigator", NAVIGATOR);
  delete process.env.NEXT_PUBLIC_RXN_REF_TALLY;
}

test("Global Privacy Control or Do Not Track — nothing sent, no place named without a tag, only a link's tag kept as before", async (t) => {
  t.after(leave);
  for (const words of [{ gpc: true }, { dnt: "1" }]) {
    let b = await browser({ href: "https://rxn.gg/", referrer: "https://www.google.com/", ...words });
    b.ref.captureRef();
    assert.equal(b.kept(), null, `${JSON.stringify(words)}: a visit without a tag names no place`);
    assert.deepEqual(await b.sent(), [], "and sends nothing");

    b = await browser({ href: "https://rxn.gg/?ref=partner-x&via=kiyo", ...words });
    b.ref.captureRef();
    for (const step of ["terminal", "wallet", "funded", "trade", "partner"]) b.ref.markRef(step);
    const kept = b.kept();
    assert.equal(kept.ref, "partner-x", "the link's tag is kept, as before the count of places");
    assert.equal(kept.via, undefined, "never the partner's code");
    assert.equal(kept.tradeDay, undefined, "never the first trade's day");
    assert.deepEqual(kept.steps, ["visit", "terminal", "wallet"], "only the steps of before");
    assert.deepEqual(await b.sent(), [], "and nothing is sent");
    await leave();
  }
  const b = await browser({ href: "https://rxn.gg/", referrer: "https://www.google.com/", gpc: false, dnt: "0" });
  b.ref.captureRef();
  assert.equal(b.kept().ref, "search", "a browser that does not ask is counted");
  assert.deepEqual(await b.sent(), [["/api/ref", { ref: "search", step: "visit" }]]);
});

test("the count off — the browser keeps what it kept before: no partner's code, no first trade's day, no newer step", async (t) => {
  t.after(leave);
  let b = await browser({ href: "https://rxn.gg/?ref=partner-x&via=kiyo", tally: null });
  b.ref.captureRef();
  for (const step of ["terminal", "wallet", "ready", "funded", "trade", "position", "partner", "contest"]) b.ref.markRef(step);
  b.ref.markRef("trade");
  assert.deepEqual(Object.keys(b.kept()).sort(), ["at", "ref", "steps"], "a tag, when, and the steps — as before");
  assert.deepEqual(b.kept().steps, STEPS_BEFORE);
  assert.deepEqual(await b.sent(), []);
  await leave();

  b = await browser({ href: "https://rxn.gg/trade?ref=tg-trade", tally: "0", cookie: "rxn_trader=1" });
  b.ref.captureRef();
  b.ref.markRef("terminal");
  b.ref.markRef("contest");
  assert.deepEqual([b.kept().known, b.kept().steps], [true, []], "a browser already trading keeps no newer word for it");
  await leave();

  b = await browser({ href: "https://rxn.gg/", referrer: "https://t.co/", tally: null });
  b.ref.captureRef();
  assert.equal(b.kept(), null, "no place without a tag");
  await leave();

  b = await browser({ href: "https://rxn.gg/?ref=partner-x&via=kiyo" });
  b.ref.captureRef();
  b.ref.markRef("trade");
  assert.deepEqual([b.kept().via, b.kept().steps, typeof b.kept().tradeDay], ["kiyo", ["visit", "trade"], "string"], "on, the browser keeps the code and the trade's day");
  assert.deepEqual(await b.sent(), [["/api/ref", { ref: "partner-x", step: "visit", via: "kiyo" }], ["/api/ref", { ref: "partner-x", step: "trade", via: "kiyo" }]]);
});
