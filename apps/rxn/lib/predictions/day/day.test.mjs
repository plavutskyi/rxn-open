import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { buildEnv } from "../../network.ts";
import { CANDIDATES, candidatesOf, conditionsOf, DAY_MS, dayOf, LEAST_USD, losersOf, multipleOf, pickDay, settledAt, shortAddress, walletResultOf, winnersOf } from "./day.ts";
import { AT_ONCE, dayCache, dataBase, EACH_MS, FRESH_MS, getWithin, KEEP_MS, POLYMARKET_DATA, pool, READ_MS, readDay, RETRY_MS } from "./read.ts";
import { PREDICT_DAY_FLAG, predictDayOn } from "./switch.ts";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

// Made-up wallets, conditions and tokens: runs of one digit, never a real account's.
const W1 = "0x1111111111111111111111111111111111111111";
const W2 = "0x2222222222222222222222222222222222222222";
const W3 = "0x3333333333333333333333333333333333333333";
const W4 = "0x4444444444444444444444444444444444444444";
const C1 = `0x${"a".repeat(64)}`;
const C2 = `0x${"b".repeat(64)}`;
const C3 = `0x${"c".repeat(64)}`;
const NOW = 1_800_000_000_000;
const AT = NOW - 3_600_000;
const sec = (ms) => Math.floor(ms / 1000);

const win = (over = {}) => ({ win_rank: 1, kind: "market", user_id: W1, pnl: 50_000, initial_value: 40_000, final_value: 90_000, resolved_at: sec(AT), condition_id: C1, position_id: "101", event_id: 1, event_slug: "e", event_title: "Event one", user_name: "someone", ...over });
/** A side held to the end and settled at nothing, as `/v2/positions` answers it. */
const held = (over = {}) => ({ proxy_wallet: W3, token_id: "102", condition_id: C1, avg_price: 0.6, total_size: 50_000, total_cost_usdc: 30_000, current_price: 0, current_value: 0, total_pnl: -30_000, redeemable: true, status: "REDEEMABLE", title: "Market one", outcome: "No", ...over });
/** A winning side already redeemed: closed, its cost reduced to its fees, the result what it paid less what went in. */
const cashed = (over = {}) => ({ proxy_wallet: W3, token_id: "101", condition_id: C1, avg_price: 0.4, total_size: 100_000, total_cost_usdc: 500, current_price: 1, current_value: 0, total_pnl: 60_000, redeemable: false, status: "CLOSED", title: "Market one", outcome: "Yes", ...over });
const answer = (...data) => ({ data, pagination: { has_more: false } });
const cand = (wallet = W3, condition = C1) => ({ wallet, condition, at: AT });

test("the switch is the server's word — on only for 1, true, yes or on; the build writes it out only with the tab", () => {
  assert.equal(PREDICT_DAY_FLAG, "RXN_PREDICT_DAY");
  for (const word of ["1", "true", "YES", " on "]) assert.equal(predictDayOn({ RXN_PREDICT_DAY: word }), true, word);
  for (const word of [undefined, "", "0", "off", "no", "maybe"]) assert.equal(predictDayOn({ RXN_PREDICT_DAY: word }), false, String(word));
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PREDICT_DAY, "off", "a build that names nothing: off");
  assert.equal(buildEnv({ RXN_PREDICT_DAY: "on" }).NEXT_PUBLIC_RXN_PREDICT_DAY, "off", "without the Predictions tab: off");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read" }).NEXT_PUBLIC_RXN_PREDICT_DAY, "off", "the tab alone does not open it");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICT_DAY: "yes" }).NEXT_PUBLIC_RXN_PREDICT_DAY, "on");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", NEXT_PUBLIC_RXN_PREDICT_DAY: "on" }).NEXT_PUBLIC_RXN_PREDICT_DAY, "off", "the environment's own NEXT_PUBLIC_ says nothing");
  const route = read("app/api/predictions/day/route.ts");
  assert.match(route, /if \(!PREDICT_DAY \|\| !predictDayOn\(process\.env\)\) return Response\.json\(\{ on: false \}, \{ headers: \{ 'Cache-Control': 'no-store' \} \}\);/, "no tab or switched off: nothing read, nothing kept anywhere");
  assert.match(route, /export const maxDuration = 30;/, "a cold read has its room");
  assert.match(route, /read\.whole && read\.day\?\.win && read\.day\.loss \? '[^']*s-maxage=300[^']*' : '[^']*s-maxage=60'/, "only a whole day is kept five minutes at the edge");
  assert.ok(READ_MS < 30_000 && EACH_MS <= READ_MS, "a read ends inside the route's time");
  const feed = read("lib/predictions/day/feed.ts");
  assert.match(feed, /if \(!PREDICT_DAY\) return \(\) => \{\};/, "a build without the board never asks the route");
  assert.match(feed, /off: !PREDICT_DAY/);
});

test("a wallet travels only shortened; anything else is no wallet", () => {
  assert.equal(shortAddress(W1), "0x1111…1111");
  assert.equal(shortAddress("0xABCDEF0000000000000000000000000000001234"), "0xabcd…1234");
  for (const bad of ["", "0x123", null, 7, `${W1}0`, "1111111111111111111111111111111111111111"]) assert.equal(shortAddress(bad), null, String(bad));
});

test("the day's single wins — one market each, settled within the last day, biggest first", () => {
  const body = answer(
    win({ pnl: 20_000, condition_id: C2 }),
    win(),
    win({ kind: "combo", pnl: 900_000 }),
    win({ pnl: 80_000, resolved_at: sec(NOW - DAY_MS - 1000) }),
    win({ pnl: LEAST_USD - 1 }),
    win({ user_id: "nobody" }),
    win({ condition_id: "0x12" }),
  );
  const out = winnersOf(body, NOW);
  assert.deepEqual(out.map((w) => w.usd), [50_000, 20_000]);
  assert.equal(out[0].wallet, W1, "the whole wallet, to ask for its market — it stays on the server");
  assert.equal(out[0].at, sec(AT) * 1000);
  assert.deepEqual(winnersOf(null, NOW), []);
  assert.deepEqual(winnersOf({ data: "x" }, NOW), []);
});

test("losses are looked for only in the markets the day's wins settled in, each once, at most six", () => {
  const winners = winnersOf(answer(win(), win({ position_id: "103", pnl: 40_000, user_id: W2 }), win({ condition_id: C2, pnl: 30_000 })), NOW);
  assert.deepEqual(conditionsOf(winners), [C1, C2]);
  const many = winnersOf(answer(...Array.from({ length: 9 }, (_, i) => win({ condition_id: `0x${String(i).repeat(64)}`, pnl: 10_000 + i }))), NOW);
  assert.equal(conditionsOf(many).length, 6);
  assert.equal(settledAt(winners).get(C2), winners[2].at);
});

test("a loss is first found as a side held to the end and settled at nothing — never a side sold early, still live or in another market", () => {
  const settled = new Map([[C1, AT]]);
  const body = answer(
    held(),
    held({ proxy_wallet: W4, total_pnl: -45_000 }),
    held({ redeemable: false, total_pnl: -90_000 }),
    held({ current_price: 0.4, total_pnl: -90_000 }),
    held({ condition_id: C3, total_pnl: -90_000 }),
    held({ total_pnl: -LEAST_USD + 1 }),
    held({ proxy_wallet: "x" }),
  );
  const out = losersOf(body, settled);
  assert.deepEqual(out.map((l) => l.usd), [-45_000, -30_000], "lowest first");
  assert.equal(out[0].wallet, W4);
  assert.equal(out[0].at, AT);
});

test("the wallets read whole — the first few of each ranking, each wallet in each market once", () => {
  const winners = [{ usd: 9, wallet: W1, condition: C1, at: 1 }, { usd: 8, wallet: W2, condition: C1, at: 1 }, { usd: 7, wallet: W1, condition: C2, at: 2 }, { usd: 6, wallet: W4, condition: C3, at: 3 }];
  const losers = [{ usd: -9, wallet: W2, condition: C1, at: 1 }, { usd: -8, wallet: W3, condition: C1, at: 1 }];
  const out = candidatesOf([winners, losers]);
  assert.equal(CANDIDATES, 3);
  assert.deepEqual(out.map((c) => `${c.wallet.slice(2, 3)}${c.condition.slice(2, 3)}`), ["1a", "2a", "1b", "3a"], "W2 in C1 is asked once though both rankings found it");
});

test("a wallet's result is everything it held in the market — a hedge in the green is no loss", () => {
  // The case that used to show «−$30K»: W3 held «No» to the end and lost $30K, but had also bought «Yes» and cashed it.
  const hedge = walletResultOf(answer(held()), answer(cashed()), cand());
  assert.equal(hedge.usd, 30_000, "−30K on one side, +60K on the other: +30K");
  assert.equal(hedge.side, "Yes", "named by the side the result came from");
  assert.equal(hedge.stake, 30_000 + 40_000, "what went in on both sides: a closed side counts what its shares were bought for, not only its fees");
  assert.equal(hedge.paid, 100_000);
  assert.equal(hedge.who, "0x3333…3333");
  assert.equal(hedge.at, AT);
  const lost = walletResultOf(answer(held({ total_pnl: -80_000, total_cost_usdc: 80_000, total_size: 100_000, avg_price: 0.8 })), answer(cashed({ total_pnl: 20_000 })), cand());
  assert.equal(lost.usd, -60_000, "a hedge that still lost: the loss is what is left");
  assert.equal(lost.side, "No");
  assert.equal(lost.paid, 60_000, "and what came back is said: $120K in, $60K back");
  assert.equal(walletResultOf(answer(held()), answer(), cand()).usd, -30_000, "one side only: the side's own result");
  const fees = walletResultOf(answer(held({ avg_price: 0.6, total_size: 50_000, total_cost_usdc: 30_360, total_pnl: -30_360 })), answer(), cand());
  assert.equal(fees.paid, 0, "fees count in what went in, so a side settled at nothing paid nothing");
});

test("a wallet's result is read only when it can be read whole", () => {
  assert.equal(walletResultOf(null, answer(), cand()), null, "the open side unanswered");
  assert.equal(walletResultOf(answer(held()), null, cand()), null, "the closed side unanswered");
  assert.equal(walletResultOf(answer(held({ current_price: 0.5 })), answer(), cand()), null, "a row not settled: not the day's market");
  assert.equal(walletResultOf(answer(), answer(), cand()), null, "nothing held");
  assert.equal(walletResultOf(answer(held({ proxy_wallet: W4 }), held({ condition_id: C2 })), answer(), cand()), null, "another wallet's or another market's rows are not this wallet's");
  assert.equal(walletResultOf(answer(held({ outcome: "" })), answer(), cand()), null, "a result without its side named");
  assert.equal(walletResultOf(answer(held()), answer(), cand("nobody")), null);
});

test("the day — the biggest whole result beside the lowest; neither, no day", () => {
  const play = (usd, side) => ({ venue: "polymarket", usd, stake: 1, paid: 1, side, market: "m", who: "0x1111…1111", at: AT });
  const day = pickDay([play(30_000, "a"), null, play(-60_000, "b"), play(90_000, "c"), play(-10_000, "d"), play(50, "e")], NOW);
  assert.equal(day.win.side, "c");
  assert.equal(day.loss.side, "b");
  assert.equal(day.readAt, NOW);
  assert.equal(pickDay([play(50, "e"), play(-50, "f"), null], NOW), null, "nothing over the threshold: no band");
  assert.equal(pickDay([play(-500, "f")], NOW).win, null, "a loss alone still shows");
});

test("what the stake became — a multiple from a tenth more; a loss has none", () => {
  const base = { venue: "polymarket", usd: 0, side: "Yes", market: "m", who: "0x1111…1111", at: NOW };
  assert.equal(multipleOf({ ...base, stake: 40_000, paid: 90_000 }), 2.3);
  assert.equal(multipleOf({ ...base, stake: 100, paid: 105 }), null);
  assert.equal(multipleOf({ ...base, stake: 0, paid: 100 }), null);
  assert.equal(multipleOf({ ...base, stake: 100, paid: 0 }), null);
});

test("the page draws only a day it can — a win above zero, a loss below, a wallet shortened", () => {
  const play = { venue: "polymarket", usd: 5_000, stake: 1_000, paid: 6_000, side: "Yes", market: "m", who: "0x1111…1111", at: NOW };
  assert.equal(dayOf({ on: false }), null);
  assert.equal(dayOf({ on: true, day: null }), null);
  assert.deepEqual(dayOf({ on: true, day: { win: play, loss: null, readAt: NOW } }), { win: play, loss: null, readAt: NOW });
  assert.equal(dayOf({ on: true, day: { win: { ...play, who: W1 }, loss: null } }), null, "a whole wallet is not drawn");
  assert.equal(dayOf({ on: true, day: { win: { ...play, usd: -5 }, loss: null } }), null, "a win below zero is not one");
  assert.equal(dayOf({ on: true, day: { win: null, loss: play } }), null, "a loss above zero is not one");
  assert.equal(dayOf({ on: true, day: { win: { ...play, venue: "elsewhere" } } }), null);
});

test("the pool runs at most so many at once and runs them all", async () => {
  const run = pool(2);
  let atOnce = 0;
  let most = 0;
  const done = await Promise.all(Array.from({ length: 7 }, (_, i) => run(async () => {
    atOnce += 1;
    most = Math.max(most, atOnce);
    await new Promise((r) => setTimeout(r, 1 + (i % 3)));
    atOnce -= 1;
    if (i === 3) throw new Error("one fails");
    return i;
  }).catch(() => -1)));
  assert.deepEqual(done, [0, 1, 2, -1, 4, 5, 6]);
  assert.equal(most, 2);
});

/** A venue of made-up answers: eight days' wins, one market whose holders hold the hedge, one whose holder lost. */
function venue(over = {}) {
  const asked = [];
  let atOnce = 0;
  const state = { asked, most: 0 };
  const markets = Array.from({ length: 8 }, (_, i) => `0x${String(i).repeat(64)}`);
  const get = async (url) => {
    asked.push(url);
    atOnce += 1;
    state.most = Math.max(state.most, atOnce);
    await new Promise((r) => setTimeout(r, 1));
    atOnce -= 1;
    if (over[url] !== undefined || Object.keys(over).some((k) => url.includes(k))) return over[Object.keys(over).find((k) => url.includes(k))];
    if (url.includes("/v2/biggest-winners")) return answer(...markets.map((c, i) => win({ condition_id: c, user_id: i === 1 ? W2 : W1, pnl: 90_000 - i * 1_000 })));
    if (url.includes(`condition=${markets[1]}&sort_by`)) return answer(held({ condition_id: markets[1], proxy_wallet: W3, total_pnl: -120_000, total_cost_usdc: 120_000, total_size: 200_000 }));
    if (url.includes(`condition=${markets[3]}&sort_by`)) return answer(held({ condition_id: markets[3], proxy_wallet: W4, total_pnl: -70_000, total_cost_usdc: 70_000, total_size: 100_000, outcome: "Chargers" }));
    // W3, the market maker of market 1: also held its winning side, cashed for more than the losing side cost.
    if (url.includes(`condition=${markets[1]}&user=${W3}`) && url.includes("status=CLOSED")) return answer(cashed({ condition_id: markets[1], total_pnl: 150_000 }));
    if (url.includes(`condition=${markets[1]}&user=${W3}`)) return answer(held({ condition_id: markets[1], total_pnl: -120_000, total_cost_usdc: 120_000, total_size: 200_000 }));
    if (url.includes(`condition=${markets[3]}&user=${W4}`) && url.includes("status=CLOSED")) return answer();
    if (url.includes(`condition=${markets[3]}&user=${W4}`)) return answer(held({ condition_id: markets[3], proxy_wallet: W4, total_pnl: -70_000, total_cost_usdc: 70_000, total_size: 100_000, outcome: "Chargers" }));
    // Each winner's own market: its winning side, cashed.
    const m = /condition=(0x[0-9a-f]{64})&user=(0x[0-9a-f]{40})/.exec(url);
    if (m && url.includes("status=CLOSED")) {
      const i = markets.indexOf(m[1]);
      return answer(cashed({ condition_id: m[1], proxy_wallet: m[2], total_pnl: 90_000 - i * 1_000, outcome: `Side ${i}`, title: `Market ${i}` }));
    }
    return answer();
  };
  return { get, state };
}

test("one read — the board, six markets' holders, both sides of a few wallets; four at a time; the market maker is no loss", async () => {
  const { get, state } = venue();
  const { day, whole } = await readDay(get, POLYMARKET_DATA, NOW);
  assert.equal(whole, true);
  assert.match(state.asked[0], /^https:\/\/data-api\.polymarket\.com\/v2\/biggest-winners\?time_period=day&limit=40$/);
  const holders = state.asked.filter((u) => /sort_by=TOTAL_PNL&sort_direction=ASC&limit=5$/.test(u));
  const wallets = state.asked.filter((u) => /&user=0x[0-9a-f]{40}&limit=10(&status=CLOSED)?$/.test(u));
  assert.equal(holders.length, 6);
  assert.equal(wallets.length, 2 * (3 + 2), "three wins' wallets and two losses', open and closed");
  assert.equal(state.asked.length, 1 + 6 + 10);
  assert.ok(state.asked.length <= 1 + 6 + 2 * 2 * CANDIDATES);
  assert.ok(!state.asked.some((u) => u.includes("/v2/tokens")), "the side comes from the wallet's own positions");
  assert.ok(state.most <= AT_ONCE, `at most ${AT_ONCE} at once, saw ${state.most}`);
  assert.equal(day.win.usd, 90_000);
  assert.equal(day.win.side, "Side 0");
  assert.equal(day.win.market, "Market 0");
  assert.equal(day.loss.usd, -70_000, "W3 lost $120K on one side of market 1 but made $150K on the other: the loss is W4's");
  assert.equal(day.loss.side, "Chargers");
  assert.equal(day.loss.who, "0x4444…4444");
});

test("a read missing an answer is not whole; the board unanswered is a failure", async () => {
  await assert.rejects(readDay(async () => null, POLYMARKET_DATA, NOW), "the board unanswered is a failure, not an empty day");
  assert.deepEqual(await readDay(async () => answer(), POLYMARKET_DATA, NOW), { day: null, whole: true }, "no win in the day: nothing asked further");
  const lossCold = venue({ [`user=${W4}&limit=10&status=CLOSED`]: null });
  const a = await readDay(lossCold.get, POLYMARKET_DATA, NOW);
  assert.equal(a.whole, false, "a wallet's closed side unanswered: the read is not whole");
  assert.equal(a.day.loss, null, "and that wallet is not shown half-read");
  assert.equal(a.day.win.usd, 90_000, "the win still shows");
  const holderCold = venue({ [`condition=0x${"3".repeat(64)}&sort_by`]: null });
  const b = await readDay(holderCold.get, POLYMARKET_DATA, NOW);
  assert.equal(b.whole, false, "a market's holders unanswered: not whole");
  const winCold = venue({ [`condition=0x${"0".repeat(64)}&user=${W1}&limit=10&status=CLOSED`]: null });
  const c = await readDay(winCold.get, POLYMARKET_DATA, NOW);
  assert.equal(c.whole, false);
  assert.equal(c.day.win.usd, 89_000, "the first win half-read is left out, the next leads");
  assert.equal(dataBase({}), POLYMARKET_DATA);
  assert.equal(dataBase({ POLYMARKET_DATA_URL: " http://stand.test/ " }), "http://stand.test");
});

test("each question waits at most eight seconds, and none is asked past the read's end", async () => {
  let now = 1_000;
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, signal: init.signal });
    return { ok: url.endsWith("/ok"), json: async () => ({ data: [] }) };
  };
  const get = getWithin(now + 10_000, fetchImpl, () => now);
  assert.deepEqual(await get("https://v.test/ok"), { data: [] });
  assert.ok(calls[0].signal instanceof AbortSignal, "a question carries its timeout");
  assert.equal(await get("https://v.test/no"), null, "refused: null");
  now = 11_000;
  assert.equal(await get("https://v.test/ok"), null, "past the read's end: nothing asked");
  assert.equal(calls.length, 2);
  const thrown = getWithin(Infinity, async () => { throw new Error("offline"); });
  assert.equal(await thrown("https://v.test/ok"), null);
});

test("the instance keeps its day — one read at a time, fresh for five minutes (a read short of an answer, one), a failure waits a minute and serves the last", async () => {
  let now = NOW;
  let reads = 0;
  let fail = false;
  const day = { win: null, loss: { usd: -1 }, readAt: 0 };
  let whole = true;
  const cache = dayCache(async () => {
    reads += 1;
    await new Promise((r) => setTimeout(r, 1));
    if (fail) throw new Error("down");
    return { day, whole };
  }, () => now);
  const [a, b] = await Promise.all([cache.get(), cache.get()]);
  assert.equal(reads, 1, "two at once share one read");
  assert.deepEqual(a, { day, whole: true });
  assert.deepEqual(b, { day, whole: true });
  now += FRESH_MS - 1;
  assert.deepEqual(await cache.get(), { day, whole: true }, "still fresh, still whole");
  assert.equal(reads, 1);
  now += 2;
  fail = true;
  assert.deepEqual(await cache.get(), { day, whole: false }, "a failed read serves the last good day — not as whole");
  assert.equal(reads, 2);
  now += RETRY_MS - 1;
  await cache.get();
  assert.equal(reads, 2, "not asked again within a minute of a failure");
  now = NOW + KEEP_MS + RETRY_MS;
  assert.deepEqual(await cache.get(), { day: null, whole: false }, "too old to serve");
  fail = false;
  now += RETRY_MS;
  assert.equal((await cache.get()).day, day);
  const before = reads;
  whole = false;
  now += FRESH_MS;
  assert.deepEqual(await cache.get(), { day, whole: false });
  assert.equal(reads, before + 1);
  now += RETRY_MS - 1;
  assert.equal((await cache.get()).whole, false, "a read short of an answer is served as such");
  assert.equal(reads, before + 1, "and kept a minute");
  now += 1;
  await cache.get();
  assert.equal(reads, before + 2, "then looked for again");
});

test("the band stands on the storefront, its words in every language, its docs say when it is off", () => {
  const browse = read("components/predictions/Browse.tsx");
  /* The band reads Polymarket — it stands where the second shelf is listed, on Trending, every class, nothing searched. */
  assert.match(browse, /const first = view === 'trending' && sort === 'volume' && pick === 'all' && !query\.trim\(\);/);
  assert.match(browse, /\{SHELF2 && first && <DayBand \/>\}/);
  const band = read("components/predictions/Day.tsx");
  assert.match(band, /if \(!day \|\| \(!day\.win && !day\.loss\)\) return null;/, "nothing to show: no band");
  /* Until the first answer the band keeps its place, so the events under it never jump down when it fills in. */
  assert.match(band, /const waiting = useDay\(\(st\) => !st\.read && !st\.off\);/);
  assert.match(band, /if \(waiting && !day\)\n\s+return \(\n\s+<section className=\{d\.band\} aria-hidden="true"/);
  const feed = read("lib/predictions/day/feed.ts");
  assert.equal(feed.match(/read: true/g).length, 5, "every answer — a day, off, refused, offline — and a slow one ends the wait");
  assert.match(feed, /const WAIT_MS = 6_000;/);
  assert.match(band, /<Info label=\{t\('info'\)\}/, "where it comes from behind the «i»");
  const en = read("i18n/messages/en/predictDay.ts");
  assert.match(en, /^ {2}loss: "Other side",$/m, "the loss is named for what it is: the other side of the day's markets, not the day's biggest");
  assert.doesNotMatch(en, /^ {2}loss: "Biggest/m);
  const keys = [...en.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
  for (const lang of ["uk", "ru", "es", "fr", "pt", "tr", "vi", "id", "ja", "ko", "zh"]) {
    const words = read(`i18n/messages/${lang}/predictDay.ts`);
    assert.deepEqual([...words.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]), keys, lang);
    assert.match(read(`i18n/messages/${lang}/index.ts`), /predictDay,/, lang);
    const docs = read(`lib/docs/content/${lang}.ts`);
    assert.match(docs, /id: 'day' \}/, lang);
    assert.match(docs, /when: '!predictDay' \}/, lang);
  }
  assert.match(read("lib/docs/features.ts"), /switched\('predict-day', 'predictions', 'day', 'predictDay', 'live', 'building', \['RXN-263'\]\)/);
  assert.match(read("lib/docs/facts.ts"), /predictDay: PREDICTIONS !== 'off' && predictDayOn\(env\) && shelf2On\(env\)/);
  for (const text of [en, band, read("lib/predictions/day/day.ts")]) assert.doesNotMatch(text, /guarantee|risk-free|sure win|will win/i, "no promise");
});
