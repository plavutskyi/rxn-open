import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { freshRefusal, liveHoldings, spotRest } from "./live.ts";
import { NO_HOLDING, hasPosition, heldCoins, lendProHand, setProHoldings, useProHand } from "./hand.ts";
import { useDeskMarks } from "../desklink/marks.ts";
import en from "../../i18n/messages/en/index.ts";
import { DICTIONARIES } from "../../i18n/messages/index.ts";

/**
 * The order books' live hand (`components/trading/ProDomHand.tsx`): spot's coins held are a
 * position with or without an order on the pair; a spot order moved by hand places again only what was left of it; a
 * spot order carries the age of the book it was clicked on; spot off in the build has its own reason, and a call the store
 * answered with nothing never says an old line; the hand stays one through «Turn on trading».
 */

const hand = readFileSync(new URL("../../components/trading/ProDomHand.tsx", import.meta.url), "utf8");
const pro = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");

const HYPE = { coin: "@107", baseToken: 150 };
const PURR = { coin: "PURR/USDC", baseToken: 1 };
const none = { orders: [], positions: [], spotPairs: [HYPE, PURR], balances: new Map(), pending: {}, exitRate: () => 0.00045 };

/* ---------------------------------------------------------------- 3. spot's position without an order */

test("5 HYPE held and no order on the pair: a position in HYPE's spot book, Close open, the dot in the quotes", () => {
  const holdings = liveHoldings({ ...none, balances: new Map([[150, { total: 5, hold: 0 }]]) });
  const book = holdings["spot:@107"];
  assert.deepEqual(book.position, { size: 5, entry: null, liquidation: null }, "the coins held, as the book's position");
  assert.deepEqual(book.orders, [], "and no order needed for it");
  assert.equal(hasPosition(book), true, "Close is open: the window's button is `disabled={!hasPosition(holding)}`");
  assert.equal(hasPosition(holdings["spot:PURR/USDC"] ?? NO_HOLDING), false, "no PURR held: no position, Close stays shut");
  /* The quotes' dot: the desk tells the lists the coins that hold a position, from the same holdings. */
  useDeskMarks.getState().setHeld(heldCoins(holdings));
  assert.equal(useDeskMarks.getState().held.has("@107"), true);
  assert.equal(useDeskMarks.getState().held.has("PURR/USDC"), false);
  assert.match(pro, /disabled=\{!hasPosition\(holding\)\} onClick=\{\(\) => closeNow\(false\)\}/);
  assert.match(readFileSync(new URL("../../components/workspace/DeskLinks.tsx", import.meta.url), "utf8"), /useDeskMarks\.getState\(\)\.setHeld\(heldCoins\(holdings\)\);/);
});

test("the rest of what the account holds stays as it was: limits, triggers, perps' positions, orders on their way", () => {
  const holdings = liveHoldings({
    ...none,
    orders: [
      { oid: 1, coin: "BTC", side: "buy", type: "limit", limitPrice: 99_000, triggerPrice: null, size: 0.01, reduceOnly: false, positionTpsl: false },
      { oid: 2, coin: "BTC", side: "sell", type: "stopMarket", limitPrice: 0, triggerPrice: 95_000, size: 0.02, reduceOnly: true, positionTpsl: false },
      { oid: 3, coin: "BTC", side: "buy", type: "stopMarket", limitPrice: 0, triggerPrice: 101_000, size: 0.01, reduceOnly: false, positionTpsl: false },
      { oid: 4, coin: "@107", side: "sell", type: "limit", limitPrice: 40, triggerPrice: null, size: 2, reduceOnly: false, positionTpsl: false },
    ],
    positions: [{ coin: "BTC", size: 0.02, entry: 98_000, liquidation: 80_000, fundingPaid: 1.5 }, { coin: "ETH", size: 0, entry: null, liquidation: null }],
    balances: new Map([[150, { total: 5, hold: 2 }]]),
    pending: { 1: "cancelling" },
  });
  assert.deepEqual(holdings["perp:BTC"].orders, [{ oid: 1, side: "buy", price: 99_000, size: 0.01 }]);
  assert.deepEqual(holdings["perp:BTC"].stops.map((s) => `${s.oid}:${s.kind}`), ["2:sl", "3:stop"]);
  assert.deepEqual(holdings["perp:BTC"].position, { size: 0.02, entry: 98_000, liquidation: 80_000, fundingPaid: 1.5 });
  assert.deepEqual(holdings["perp:BTC"].pending, [1]);
  assert.equal(holdings["perp:ETH"], undefined, "a flat perp holds nothing");
  assert.deepEqual(holdings["spot:@107"].orders, [{ oid: 4, side: "sell", price: 40, size: 2 }]);
  assert.equal(holdings["spot:@107"].position.size, 5, "with an order resting too: all the coins held");
  assert.equal(holdings["perp:BTC"].exitRate, 0.00045);
});

test("the live hand writes every market's holdings from the same rule — no position waits for an order on the pair", () => {
  assert.match(hand, /const byKey = liveHoldings\(\{/);
  assert.doesNotMatch(hand, /byKey\[targetKey\('spot', m\.coin\)\]\)/, "the old «only where an order rests» is gone");
});

/* ---------------------------------------------------------------- 4. a spot move places what was left */

test("a spot move after a part fill: what was left at the cancel goes again, never the size read before", () => {
  assert.deepEqual(spotRest({ size: 3, status: "canceled" }, 5), { place: 3 }, "5 listed, 2 filled between the reads: 3 placed");
  assert.deepEqual(spotRest({ size: 5, status: "canceled" }, 5), { place: 5 }, "nothing filled: the same size");
  assert.deepEqual(spotRest({ size: 7, status: "canceled" }, 5), { place: 5 }, "never more than the book knew");
  assert.deepEqual(spotRest({ size: 0, status: "canceled" }, 5), { refuse: "MOVE_FILLED" }, "nothing left: nothing placed, and said");
  assert.deepEqual(spotRest({ size: 0, status: "filled" }, 5), { refuse: "MOVE_FILLED" });
  assert.deepEqual(spotRest(undefined, 5), { refuse: "MOVE_UNREAD" }, "not read: nothing guessed");
  assert.deepEqual(spotRest(null, 5), { refuse: "MOVE_UNREAD" }, "Hyperliquid never heard of it: nothing guessed");
  assert.deepEqual(spotRest({ size: 5, status: "open" }, 5), { refuse: "MOVE_UNREAD" }, "still open: a new one would be two");
});

test("the live hand's spot move: cancel, read the order fresh, place what was left — and nothing beside an order that was not cancelled", () => {
  const move = hand.slice(hand.indexOf("      move: (target, oids, price) => {"), hand.indexOf("      cancel: (target, oids) => {"));
  const order = ["cancelSpot(", "if (!gone || !gone.ok) return gone ?? refused('UNKNOWN');", "orderByOid(o.oid)", "spotRest(left, o.size)", "spotSend(target, o.side, 'limit', rest.place, Number(price), true)"].map((s) => move.indexOf(s));
  assert.ok(order.every((at) => at > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order, "in this order");
  assert.doesNotMatch(move, /spotSend\(target, o\.side, 'limit', o\.size/, "never the size listed before the cancel");
  assert.match(move, /rest\.refuse === 'MOVE_FILLED' \? refused\('MOVE_FILLED'\) : \{ ok: false, ms: null, said: `lost:why:\$\{rest\.refuse\}` \}/);
});

/* ---------------------------------------------------------------- 5. the book's age on a spot order */

test("a spot order carries the age of the book it was clicked on, never a book of no age", () => {
  assert.match(hand, /const priceAgeMs = feeds\.fresh\(target\.coin\)\.ageMs;/);
  assert.match(hand, /mid, book, priceAgeMs, perp: target\.perp, alone: true/);
  assert.doesNotMatch(hand, /priceAgeMs: 0/, "never a book of no age");
});

/* ---------------------------------------------------------------- 6. spot off, and only a fresh line */

test("a call the store answered with nothing: only the line it wrote for this call — never an old one of another order", () => {
  const old = { text: "Order not placed: price moved", ok: false, coin: "ETH" };
  assert.equal(freshRefusal(old, old, "HYPE"), null, "the line standing before the call: not this call's (a second Close while the first flies)");
  assert.equal(freshRefusal(null, null, "HYPE"), null, "nothing written: nothing said — the call in flight answers");
  assert.equal(freshRefusal(old, { text: "Paused", ok: false }, "HYPE"), "Paused", "a new line on no market: this call's");
  assert.equal(freshRefusal(old, { text: "Wait for the order", ok: false, coin: "HYPE" }, "HYPE"), "Wait for the order");
  assert.equal(freshRefusal(null, { text: "BTC: rejected", ok: false, coin: "BTC" }, "HYPE"), null, "a new line of another market: not this call's");
  assert.equal(freshRefusal(null, { text: "Done", ok: true, coin: "HYPE" }, "HYPE"), null, "not a refusal");
  assert.equal(freshRefusal(null, { text: "  ", ok: false }, "HYPE"), "why:UNKNOWN", "never an empty reason");
  assert.match(hand, /function asked\(coin: string, call: \(\) => Promise<ToolOutcome \| null>\): Promise<ProAnswer \| null> \{\n  const before = useTrading\.getState\(\)\.note;/);
  assert.doesNotMatch(hand, /\.then\(answerOf\)/, "every answer knows the line that stood before it");
  assert.doesNotMatch(hand, /const note = useTrading\.getState\(\)\.note;\n\s+return note && !note\.ok/, "the old «whatever line stands now» is gone");
});

test("spot off in the build: the hand's own reason before the store is asked — placing, closing, moving — in 12 languages", () => {
  assert.match(hand, /function spotSend\([^)]*\): Promise<ProAnswer \| null> \{\n  \/\*[^*]*\*\/\n  if \(!SPOT_TRADE\) return Promise\.resolve\(refused\('SPOT_OFF'\)\);/);
  assert.match(hand, /if \(target\.kind === 'perp'\) return asked\(target\.coin, \(\) => useTrading\.getState\(\)\.close\(target\.coin\)\);\n        if \(!SPOT_TRADE\) return Promise\.resolve\(refused\('SPOT_OFF'\)\);/, "Close on spot");
  assert.match(hand, /if \(!SPOT_TRADE\) return Promise\.resolve\(refused\('SPOT_OFF'\)\);\n        const listed =/, "a spot move: nothing cancelled for a limit that could not go");
  for (const [locale, words] of Object.entries(DICTIONARIES)) {
    for (const key of ["SPOT_OFF", "MOVE_FILLED", "MOVE_UNREAD"]) assert.ok(words.prodom.why[key]?.trim(), `${locale}: prodom.why.${key}`);
    assert.ok(words.prodom.confirm.modeChanged?.trim(), `${locale}: prodom.confirm.modeChanged`);
    if (locale !== "en") assert.notEqual(words.prodom.why.SPOT_OFF, en.prodom.why.SPOT_OFF, `${locale}: said in its own language`);
  }
});

/* ---------------------------------------------------------------- 7. one hand through «Turn on trading» */

test("the live hand stays one while it stands: whether it may trade is read at the press, so its holdings live through «Turn on trading»", () => {
  assert.match(hand, /const blockedRef = useRef<string \| null>\(null\);\n  blockedRef\.current = access !== 'ready' \? t\('review\.turnOn'\) : busy === 'panic' \? t\('review\.panic'\) : null;/);
  assert.match(hand, /blocked: \(\) => blockedRef\.current,/);
  assert.match(hand, /reverse: \(target\) => [^\n]+\n    \}\),\n    \[\],\n  \);\n  useEffect\(\(\) => lendProHand\('live', hand\), \[hand\]\);/, "made once: nothing in its deps");
  /* What a made-again hand did: the old one's cleanup took the holdings with it. */
  const first = { kind: "live" };
  const release = lendProHand("live", first);
  setProHoldings("live", null, { "spot:@107": { ...NO_HOLDING, position: { size: 5, entry: null, liquidation: null } } });
  let blocked = "Turn on trading";
  const blockedNow = () => blocked;
  blocked = null;
  assert.equal(blockedNow(), null, "the press reads it now");
  assert.equal(useProHand.getState().live, first, "the same hand");
  assert.equal(useProHand.getState().liveHoldings["spot:@107"].position.size, 5, "the position still in the book");
  release();
  assert.deepEqual(useProHand.getState().liveHoldings, {}, "a hand replaced takes its holdings with it — why it must not be replaced");
});
