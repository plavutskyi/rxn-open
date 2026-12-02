import { test } from "node:test";
import assert from "node:assert/strict";

import { signL1Action } from "../../engine/signing.ts";
import { rulesInfo, STAR } from "../../engine/fixtures/venue-rules-kit.mjs";
import { DOM_LIMIT_MS, domOrder } from "../../engine/dom.ts";
import { createTradeTools } from "./tools/tools.ts";
import { domAnswerOf, domRequest } from "../../components/trading/dom-answer.ts";
import { domAnswered, domFlight, domSampled, domSampleFits } from "../../components/scalp/dom-said.ts";
import { DICTIONARIES, en } from "../../i18n/messages/index.ts";
import { translator } from "../../i18n/t.ts";

/**
 * A press of the desk's ladder the whole way the page takes it, but React: the engine's plan (`domOrder`) → the request
 * the live hand builds for it (`domRequest`, `ScalpDom.tsx`) → the trade tools and their engine (`createTradeTools`) on a
 * made-up Hyperliquid that answers as the scenario says — a part filled, a silence, a 429 → what the hand makes of the
 * outcome (`domAnswerOf`) → what the ladder says once the latency meter's time and the answer came, in either order
 * (`dom-said.ts`), in the dictionary's English. With one-click the order goes within the press; after a Review the same
 * hand sends it as Confirm is pressed: the outcome takes the same way back.
 */

const USER = "0x00000000000000000000000000000000000000aa";
const KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const COIN = "ignp:BTC";
const MID = 100_000;
const BOOK = { bid: MID - 1, ask: MID + 1, ageMs: 120, limitMs: DOM_LIMIT_MS, live: true };

const t = translator("en", DICTIONARIES.en, "dom", en);
const words = { t, number: (n) => new Intl.NumberFormat("en-US").format(n), size: (n) => new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 }).format(n), coin: "BTC" };

/**
 * A made-up Hyperliquid: the kit's reads, a book, the account's clock moving with the page's, every action signed with
 * a real key. `answer` — what it says to an order: `fill` (a share of it taken at once), `silent` (no answer: a timeout,
 * or a 429 the page does not wait out). `status` — what it says when asked about the order after a silence.
 */
function venue({ answer, share = 1, status = "unknownOid", statusFails = false }) {
  let clock = 1_800_000_000_000;
  const sent = [];
  const rules = rulesInfo({ star: STAR.approved, other: (body) => other(body) });
  const other = (body) => {
    switch (body.type) {
      case "l2Book": {
        const level = (px) => ({ px: String(px), sz: "5", n: 3 });
        return { coin: body.coin, time: clock, levels: [Array.from({ length: 20 }, (_, i) => level(MID - (i + 1))), Array.from({ length: 20 }, (_, i) => level(MID + (i + 1)))] };
      }
      case "frontendOpenOrders":
      case "twapHistory":
        return [];
      case "userAbstraction":
        return "default";
      case "orderStatus":
        if (statusFails) throw new Error("orderStatus failed");
        /* Found by its id: taken whole at the market (`filled`), as Hyperliquid's `orderStatus` names it. */
        if (status === "filled") return { status: "order", order: { order: { coin: COIN, side: "B", limitPx: String(MID + 1), sz: "0.0", oid: 7, timestamp: clock, origSz: "0.01", cloid: body.oid }, status: "filled", statusTimestamp: clock } };
        return { status };
      default:
        return null;
    }
  };
  let nonce = clock;
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      nonce += 1;
      const signature = await signL1Action(KEY, action, nonce, "Testnet", expiresAfter);
      sent.push({ action, expiresAfter });
      return { nonce, signature };
    },
    async post(body) {
      const a = body.action;
      if (a.type !== "order") return { status: "ok", response: { type: "default" } };
      /* A 429 or a timeout: the page's venue client throws, and the engine asks about the order by its id. */
      if (answer === "silent") throw new Error("429 Too Many Requests");
      const statuses = a.orders.map((o) => {
        const taken = (Number(o.s) * share).toFixed(4);
        return share < 1 ? { filled: { oid: 7, totalSz: taken, avgPx: String(MID + 1), cloid: o.c } } : { filled: { oid: 7, totalSz: o.s, avgPx: String(MID + 1), cloid: o.c } };
      });
      return { status: "ok", response: { type: "order", data: { statuses } } };
    },
    /* The account's state carries Hyperliquid's clock, as the venue's does. */
    info: async (body) => {
      const read = await rules.info(body);
      return body.type === "clearinghouseState" && read ? { ...read, time: clock } : read;
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent };
}

const toolsOn = (v) => createTradeTools({ io: v.io, dexes: () => ["ignp"], builder: () => ({ address: "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2", approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }) });

/** A market buy of 0.01 BTC (about $1,000) from the ladder: the engine's plan, the hand's request, the hand's answer. */
async function marketBuy(v, rereads = []) {
  const plan = domOrder({ side: "buy", how: "market", price: MID + 3, book: BOOK, volume: { unit: "coin", amount: 0.01 }, szDecimals: 4 });
  assert.equal(plan.kind, "market");
  const request = domRequest(COIN, plan, { leverage: 3, margin: "isolated" });
  const outcome = await toolsOn(v).placeOrder(request);
  const answer = domAnswerOf(outcome, Number(plan.size), { note: () => null, problem: (code) => code, reread: () => rereads.push("read") });
  const done = t("preview.market", { side: "buy", size: plan.size, coin: "BTC", usd: "$1,000" });
  return { plan, outcome, answer, done };
}

test("one-click, a market buy taken 30 %: the meter's time comes first, then the answer — the line says «Filled in part» with how much, never green", async () => {
  const v = venue({ answer: "fill", share: 0.3 });
  const { plan, answer, done } = await marketBuy(v);
  assert.equal(plan.size, "0.01");
  assert.equal(answer.verdict, "partial");
  assert.equal(answer.filled, 0.003);
  /* The press, then the meter's sample (140 ms), then the hand's answer — as the page hears them. */
  const flight = domFlight(1_000, true);
  assert.equal(domSampleFits(flight, 1_000), true);
  const first = domSampled(flight, 140, done, words);
  assert.equal(first.text, "Buy 0.01 BTC at the market · ≈ $1,000 · 140 ms");
  const end = domAnswered(flight, answer, done, words);
  assert.equal(end.text, "Filled in part: 0.003 BTC · Buy 0.01 BTC at the market · ≈ $1,000 · 140 ms");
  assert.equal(end.tone, "info");
  assert.equal(end.mark, "part", "the row's mark: a part, not a green time");
  assert.equal(end.ms, 140, "the time the meter took stays with it");
  const order = v.sent.find((s) => s.action.type === "order").action;
  assert.equal(order.orders[0].t.limit.tif, "Ioc", "at the market");
  assert.equal(order.orders[0].r, false, "never reduce-only");
  assert.ok(order.builder, "RXN's builder rides the order at the market");
});

test("after a Review, the same part: the answer comes before the meter's sample — said as a part, and the late sample changes nothing", async () => {
  const v = venue({ answer: "fill", share: 0.3 });
  const { answer, done } = await marketBuy(v);
  const flight = domFlight(5_000, true);
  const end = domAnswered(flight, answer, done, words);
  assert.equal(end.text, "Filled in part: 0.003 BTC · Buy 0.01 BTC at the market · ≈ $1,000");
  assert.equal(end.mark, "part");
  assert.equal(domSampleFits(flight, 5_200), false, "a sample after the answer is not this press's to say");
});

test("filled whole: green, with its time", async () => {
  const v = venue({ answer: "fill", share: 1 });
  const { answer, done } = await marketBuy(v);
  const flight = domFlight(1_000, true);
  domSampled(flight, 95, done, words);
  const end = domAnswered(flight, answer, done, words);
  assert.equal(end.text, "Buy 0.01 BTC at the market · ≈ $1,000 · 95 ms");
  assert.deepEqual([end.tone, end.mark], ["good", "ok"]);
});

test("silence: Hyperliquid does not answer and its order cannot be read — «may have gone», the account read again; never «Not sent»", async () => {
  const v = venue({ answer: "silent", statusFails: true });
  const rereads = [];
  const { outcome, answer, done } = await marketBuy(v, rereads);
  assert.notEqual(outcome.state, "confirmed", "the engine leaves it not known");
  assert.notEqual(outcome.state, "expired", "an unreadable order is never taken for one never placed");
  assert.equal(answer.verdict, "unknown");
  assert.deepEqual(rereads, ["read"], "the account is read again at once");
  const end = domAnswered(domFlight(1_000, true), answer, done, words);
  assert.equal(end.text, "No answer yet: the order may have gone. Your orders and position are read again.");
  assert.deepEqual([end.tone, end.mark], ["info", "maybe"]);
  assert.doesNotMatch(end.text, /Not sent/);
});

test("a 429 to the order: asked by its id past its expiry, Hyperliquid never had it — «Not placed», safe to send again", async () => {
  const v = venue({ answer: "silent", status: "unknownOid" });
  const rereads = [];
  const { outcome, answer, done } = await marketBuy(v, rereads);
  assert.ok(v.sent.find((s) => s.action.type === "order").expiresAfter > 0, "the order went with an expiry: it can be known as never placed");
  assert.equal(outcome.state, "expired");
  assert.equal(answer.verdict, "notPlaced");
  assert.deepEqual(rereads, [], "known: nothing to read again for it");
  const end = domAnswered(domFlight(1_000, true), answer, done, words);
  assert.equal(end.text, "Not placed: Hyperliquid did not take it in time and nothing rests. You can send it again.");
  assert.deepEqual([end.tone, end.mark], ["bad", "bad"]);
});

test("a silence, then the order found by its id, taken whole: said as done — Hyperliquid had it", async () => {
  const v = venue({ answer: "silent", status: "filled" });
  const rereads = [];
  const { outcome, answer, done } = await marketBuy(v, rereads);
  assert.equal(outcome.state, "confirmed");
  assert.equal(answer.verdict, "done");
  assert.equal(answer.filled, 0.01);
  const end = domAnswered(domFlight(1_000, true), answer, done, words);
  assert.equal(end.text, "Buy 0.01 BTC at the market · ≈ $1,000");
  assert.deepEqual([end.tone, end.mark], ["good", "ok"]);
});
