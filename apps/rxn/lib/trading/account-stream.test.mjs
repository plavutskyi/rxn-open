import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { accountsIn, followAccount, resetAccountStream, setAccountStream, twapsIn, accountWant } from "../market/account-stream.ts";
import { followTrading, noteVenueRead, resetAccountWatch, STREAM_FRESH_MS, streamedAccountAt, twapDexes, TWAPS_FRESH_MS, twapsOnStream, watchAccountStream, withStreamedTwaps } from "./account-stream.ts";

/**
 * The connected account on the market's socket, as the trading code takes it: when the socket's word may stand
 * for the page's tick — and that nothing a trade stands on ever reads it. The account is Hyperliquid's own message,
 * recorded on 13.11.2026 with its address made up (`lib/market/fixtures/streams-2026-11-13.json`).
 */

const RECORDED = JSON.parse(readFileSync(new URL("../market/fixtures/streams-2026-11-13.json", import.meta.url), "utf8"));
const USER = "0x00000000000000000000000000000000000000a1";
const STATES = RECORDED.allDexsClearinghouseState.data.clearinghouseStates.map(([dex, state]) => ({ dex, state }));
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A page that follows the account, with a count of actions the test moves. */
function following() {
  resetAccountStream();
  resetAccountWatch();
  const page = { actions: 0 };
  watchAccountStream(() => page.actions);
  followAccount(USER);
  setAccountStream(true);
  return page;
}

test("the socket's word answers the tick: the dex's account as /info gives it, and Hyperliquid's clock moved on by the word's age", () => {
  const page = following();
  accountsIn(USER, STATES, 10_000);
  const main = streamedAccountAt(USER, "", page.actions, 12_000);
  const raw = STATES[0].state;
  assert.equal(main.account.accountValue, Number(raw.marginSummary.accountValue));
  assert.equal(main.account.withdrawable, Number(raw.withdrawable));
  assert.equal(main.account.positions.length, raw.assetPositions.length);
  assert.equal(main.account.positions[0].coin, raw.assetPositions[0].position.coin);
  assert.equal(main.time, raw.time + 2_000, "the venue's clock now: its own time, and the two seconds since the word came");
  /* Every dex of the message, each its own — an empty one is an account with nothing, not no account. */
  const xyz = streamedAccountAt(USER, "xyz", page.actions, 12_000);
  assert.deepEqual(xyz.account.positions, []);
  assert.equal(streamedAccountAt(USER.toUpperCase().replace("0X", "0x"), "", page.actions, 12_000).account.accountValue, main.account.accountValue, "an address in any case");
});

test("a word may not stand for a read: too old, another account's, a dex it has not, a shape that is not an account, a socket that dropped", () => {
  const page = following();
  assert.equal(streamedAccountAt(USER, "", page.actions, 1), null, "nothing said yet");
  accountsIn(USER, STATES, 10_000);
  assert.ok(streamedAccountAt(USER, "", page.actions, 10_000 + STREAM_FRESH_MS));
  assert.equal(streamedAccountAt(USER, "", page.actions, 10_000 + STREAM_FRESH_MS + 1), null, "an account that holds nothing is sent once: past the fresh time it is read over /info");
  assert.equal(streamedAccountAt(USER, "", page.actions, 9_999), null, "a word from the future of this clock is not trusted either");
  assert.equal(streamedAccountAt("0x00000000000000000000000000000000000000b2", "", page.actions, 10_500), null);
  assert.equal(streamedAccountAt(USER, "nosuchdex", page.actions, 10_500), null, "a dex the word has not: read");
  accountsIn(USER, [{ dex: "", state: { marginSummary: "x" } }], 11_000);
  assert.equal(streamedAccountAt(USER, "", page.actions, 11_500), null, "not Hyperliquid's shape: an unknown balance is never an empty one");
  accountsIn(USER, STATES, 12_000);
  setAccountStream(false);
  assert.equal(streamedAccountAt(USER, "", page.actions, 12_500), null, "the socket dropped: its word went with it");
  setAccountStream(true);
  assert.equal(streamedAccountAt(USER, "", page.actions, 12_500), null, "and is not back until the socket speaks again");
  /* Another wallet: the first one's word is nobody's. */
  accountsIn(USER, STATES, 13_000);
  followAccount("0x00000000000000000000000000000000000000b2");
  assert.equal(streamedAccountAt(USER, "", page.actions, 13_500), null);
});

test("a word formed before an order filled and delivered after its answer does not bring the old position back — the venue's clock decides, not the count of actions", () => {
  const page = following();
  const raw = STATES[0].state;
  const t0 = raw.time;
  /* The order leaves and is answered: the count moves twice. */
  page.actions += 2;
  /* The read after the answer: Hyperliquid's clock in its answer is a little past the word the socket formed before the fill. */
  noteVenueRead(USER, "", t0 + 400);
  /* That old word comes now — after the answer, after the read — so the count of actions alone would take it. */
  accountsIn(USER, STATES, 20_000);
  assert.equal(streamedAccountAt(USER, "", page.actions, 20_100), null, "older than the venue's last answer for this dex: read over /info");
  /* Only that dex: another dex the read did not cover still takes the word. */
  assert.ok(streamedAccountAt(USER, "xyz", page.actions, 20_100));
  /* The socket's next word, formed after the read, stands again. */
  const newer = STATES.map((entry) => (entry.dex === "" ? { dex: "", state: { ...entry.state, time: t0 + 5_400 } } : entry));
  accountsIn(USER, newer, 25_000);
  assert.equal(streamedAccountAt(USER, "", page.actions, 25_100).time, t0 + 5_400 + 100);
  /* A word of the same moment as the read is no older than it. */
  noteVenueRead(USER, "", t0 + 5_400);
  assert.ok(streamedAccountAt(USER, "", page.actions, 25_100));
  /* A read the venue answered without its clock moves nothing; an older read never takes back a newer one. */
  noteVenueRead(USER, "", null);
  noteVenueRead(USER, "", t0);
  assert.ok(streamedAccountAt(USER, "", page.actions, 25_100));
  noteVenueRead(USER.toUpperCase().replace("0X", "0x"), "", t0 + 6_000);
  assert.equal(streamedAccountAt(USER, "", page.actions, 25_100), null, "an address in any case is the same account");
});

test("a word without the venue's clock stands for no read", () => {
  const page = following();
  const timeless = STATES.map(({ dex, state }) => {
    const { time, ...rest } = state;
    return { dex, state: rest };
  });
  accountsIn(USER, timeless, 10_000);
  assert.equal(streamedAccountAt(USER, "", page.actions, 10_100), null);
});

test("every read of an account's dex over /info that the page and its trades make tells the stream its clock", () => {
  const store = read("lib/trading/store.ts");
  /* The page's own rounds of dexes — the tick's and the one after an action. */
  assert.match(store, /const asked = readAccountAt\(owner, dex, undefined, purpose\);\n[^\n]*\n\s+return ONE_FEED \? asked\.then\(\(at\) => \(noteVenueRead\(owner, dex, at\.time\), at\)\) : asked;/);
  /* The trade tools' own reads. */
  assert.match(store, /const \{ account, time \} = await readDexAccount\(owner, dex, get\(\)\.profile\?\.mode \?\? null, undefined, 'trade'\);\n\s+if \(ONE_FEED\) noteVenueRead\(owner, dex, time\);/);
  assert.equal((store.match(/readAccountAt\(|readDexAccount\(/g) ?? []).length, 2, "no read of a dex's account in the store that does not note it");
});

test("never across an action of this page: a word from before an order, or from while it was out, does not answer a read after its answer", () => {
  const page = following();
  accountsIn(USER, STATES, 10_000);
  assert.ok(streamedAccountAt(USER, "", page.actions, 10_500));
  /* An order leaves: the count moves. */
  page.actions += 1;
  assert.equal(streamedAccountAt(USER, "", page.actions, 10_600), null, "the word from before the order");
  /* A word comes while the order is out: it may not see the order yet. */
  accountsIn(USER, STATES, 10_700);
  assert.ok(streamedAccountAt(USER, "", page.actions, 10_800), "while the order is out, the page shows what the venue last said");
  /* The order is answered: the count moves again. */
  page.actions += 1;
  assert.equal(streamedAccountAt(USER, "", page.actions, 10_900), null, "the word from while it was out does not stand for a read after its answer");
  accountsIn(USER, STATES, 15_000);
  assert.ok(streamedAccountAt(USER, "", page.actions, 15_100), "the socket's next word does");
});

test("only the page's tick reads the socket's word: the trade tools, the read after an action and every other read ask /info", () => {
  const store = read("lib/trading/store.ts");
  assert.match(store, /const said = ONE_FEED && tick \? streamedAccountAt\(owner, dex, actionsSent\(\)\) : null;\n\s+if \(said\) return Promise\.resolve\(said\);\n\s+const asked = readAccountAt\(owner, dex, undefined, purpose\);/);
  assert.equal((store.match(/streamedAccountAt\(/g) ?? []).length, 1, "one place reads the word");
  assert.equal((store.match(/accountAt\(owner, (''|dex), tick, purpose\)/g) ?? []).length, 2, "the two reads of the page's own round of dexes");
  /* The tick is the round that is not eager: an order's own round, and the first one for a wallet, never are. */
  assert.match(store, /const tick = !eager;/);
  assert.match(store, /const \{ accounts, orders, time, spot \} = await readDexes\(owner, what !== 'tick', undefined, what !== 'tick' \|\| guardReads\(owner\) \? 'trade' : 'page'\);/);
  /* What the trade tools weigh an order against is read for them, by the venue's own reader. */
  assert.match(store, /const \{ account, time \} = await readDexAccount\(owner, dex, get\(\)\.profile\?\.mode \?\? null, undefined, 'trade'\);/);
  for (const file of ["lib/trading/account.ts", "lib/trading/tools/tools.ts", "lib/trading/venue.ts", "lib/trading/tools/guard.ts"]) {
    assert.equal(/account-stream/.test(read(file)), false, `${file} knows nothing of the socket's word`);
  }
  /* A build without the flag never asks the socket for an account, and never reads its word. */
  assert.match(store, /if \(ONE_FEED\) \{\n\s+watchAccountStream\(actionsSent\);/);
  assert.match(store, /if \(ONE_FEED && typeof window !== 'undefined'\) followTrading\(useTrading\);/);
});

const twap = (over = {}) => ({ twapId: 77, coin: "BTC", side: "long", size: 2, executed: 0.5, executedUsd: 34_000, minutes: 30, reduceOnly: false, startedAt: 1_000, status: "activated", running: true, live: true, ...over });
/* A running TWAP as the docs' `TwapState` gives it. */
const state = (over = {}) => ({ coin: "BTC", user: USER, side: "B", sz: "2.0", executedSz: "0.8", executedNtl: "54400.0", minutes: 30, reduceOnly: false, randomize: false, timestamp: 1_000, ...over });

test("the socket's word on running TWAPs: what each has executed, its id where the page did not know it — and never a step back", () => {
  const list = [twap(), twap({ twapId: null, coin: "ETH", side: "short", size: 10, executed: 1, executedUsd: 1_900, startedAt: 2_000 }), twap({ twapId: 5, coin: "xyz:NVDA", executed: 3 }), twap({ twapId: 4, status: "finished", running: false, live: false, executed: 2 })];
  const said = withStreamedTwaps(list, "", [[77, state()], [88, state({ coin: "ETH", side: "A", sz: "10", executedSz: "4", executedNtl: "7600", timestamp: 2_000 })]]);
  assert.equal(said.changed, false);
  assert.deepEqual(said.twaps[0], twap({ executed: 0.8, executedUsd: 54_400 }));
  assert.deepEqual(said.twaps[1], twap({ twapId: 88, coin: "ETH", side: "short", size: 10, executed: 4, executedUsd: 7_600, startedAt: 2_000 }), "known by its market, side, size, minutes and start: its id is learned");
  assert.equal(said.twaps[2], list[2], "another dex's TWAP is not this word's");
  assert.equal(said.twaps[3], list[3], "an ended one is the history's");
  /* An older word than the history's own takes nothing back; nothing moved — the same list. */
  const back = withStreamedTwaps(said.twaps, "", [[77, state({ executedSz: "0.1" })], [88, state({ coin: "ETH", side: "A", sz: "10", executedSz: "4", executedNtl: "7600", timestamp: 2_000 })]]);
  assert.equal(back.twaps, said.twaps);
  /* One the page thinks runs is not in the word: it ended on the venue. One in the word the page does not have: it began elsewhere. */
  assert.equal(withStreamedTwaps(list, "", [[88, state({ coin: "ETH", side: "A", sz: "10", executedSz: "1", timestamp: 2_000 })]]).changed, true);
  assert.equal(withStreamedTwaps(list, "", [[77, state()], [88, state({ coin: "ETH", side: "A", sz: "10", executedSz: "1", timestamp: 2_000 })], [99, state({ coin: "SOL" })]]).changed, true);
  assert.equal(withStreamedTwaps(list, "xyz", [[5, state({ coin: "xyz:NVDA", executedSz: "3" })]]).changed, false);
  /* What is not a running TWAP is no word on one. */
  assert.equal(withStreamedTwaps([twap()], "", [[77, { coin: "BTC" }], ["x", state()], null, [77]]).changed, true);
});

test("the dexes whose TWAPs the socket is asked for, and when their history is not read on the clock", () => {
  resetAccountStream();
  assert.deepEqual(twapDexes(null), []);
  const list = [twap(), twap({ coin: "xyz:NVDA" }), twap({ coin: "xyz:TSLA", running: false, status: "waitingForTrigger" }), twap({ coin: "flx:GOLD", live: false, running: false })];
  assert.deepEqual(twapDexes(list), ["", "xyz"], "a TWAP that has not ended: running, or waiting for its trigger");
  followAccount(USER, ["", "xyz"]);
  assert.equal(twapsOnStream(list, 1_000), false, "the socket does not follow the account");
  setAccountStream(true);
  assert.equal(twapsOnStream(list, 1_000), false, "nothing said of them yet");
  twapsIn(USER, "", [], 1_000);
  assert.equal(twapsOnStream(list, 2_000), false, "one dex of the two: the clock still reads the history");
  twapsIn(USER, "xyz", [], 1_500);
  assert.equal(twapsOnStream(list, 2_000), true);
  assert.equal(twapsOnStream(list, 1_000 + TWAPS_FRESH_MS + 1), false, "a word too old is no word");
  assert.equal(twapsOnStream([twap({ running: false })], 2_000), false, "no TWAP runs: nothing for the socket to tell of");
});

test("the socket follows the trading store's account: its owner, and the dexes of its live TWAPs, as they change", () => {
  resetAccountStream();
  let state = { owner: null, twaps: null };
  const listeners = new Set();
  const store = { getState: () => state, subscribe: (listener) => (listeners.add(listener), () => listeners.delete(listener)) };
  const set = (next) => {
    const before = state;
    state = { ...state, ...next };
    for (const listener of listeners) listener(state, before);
  };
  const off = followTrading(store);
  assert.equal(accountWant(), null);
  set({ owner: USER });
  assert.deepEqual(accountWant(), { user: USER, twapDexes: [] });
  set({ twaps: [twap({ coin: "xyz:NVDA" })] });
  assert.deepEqual(accountWant(), { user: USER, twapDexes: ["xyz"] });
  set({ twaps: [twap({ coin: "xyz:NVDA", live: false, running: false })] });
  assert.deepEqual(accountWant(), { user: USER, twapDexes: [] });
  set({ owner: null });
  assert.equal(accountWant(), null);
  off();
  set({ owner: USER });
  assert.equal(accountWant(), null, "let go: the store is followed no more");
});
