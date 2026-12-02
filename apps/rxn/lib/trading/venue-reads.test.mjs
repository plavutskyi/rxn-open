/**
 * What a trade reads, through the page's one reader (`lib/market/info.ts`) as `venue.ts` reads it: only ever fresh. A read
 * of the account made while an order was out never answers for a read after the order's answer came — that one goes to
 * Hyperliquid and sees the order; and the account, a book or the markets are never a last answer kept through a 429 —
 * the read waits a short pause out, or fails as it did before the reader; a long pause it does not wait at all — the venue
 * is asked once. A build that trades, as `next.config.ts` writes it. The page's own path, with «Flip» and «Panic» on it —
 * `page-reads.test.mjs`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { actionsSent, info, postExchange } = await import("./venue.ts");
const { createInfoGate, FRESH_MS } = await import("../market/info.ts");

const USER = "0x00000000000000000000000000000000000000aa";
const ACCOUNT = { type: "clearinghouseState", user: USER };
const ORDER = { action: { type: "order", orders: [], grouping: "na" }, nonce: 1, signature: { r: "0x0", s: "0x0", v: 27 } };

/** Hyperliquid: the account as it stands (a long of `size` BTC, or nothing), each read counted. */
function hyperliquid() {
  const venue = { size: 0, reads: 0, hold: null };
  venue.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    venue.reads += 1;
    if (venue.hold) await venue.hold;
    const size = venue.size;
    if (body.type === "clearinghouseState") return new Response(JSON.stringify({ assetPositions: size ? [{ position: { coin: "BTC", szi: String(size) } }] : [], withdrawable: "100" }), { status: 200 });
    return new Response(JSON.stringify({ universe: [{ name: "BTC" }], n: venue.reads }), { status: 200 });
  };
  return venue;
}

/** An order that leaves for `/exchange` and waits there until `answer()`. */
function orderOut() {
  let answer;
  const answered = new Promise((resolve) => (answer = resolve));
  const sent = postExchange(ORDER, undefined, async () => {
    await answered;
    return new Response(JSON.stringify({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "1", avgPx: "100", oid: 7 } }] } } }), { status: 200 });
  });
  return { sent, answer: () => answer() };
}

const positions = (account) => account.assetPositions.length;

test("an order counts twice: as it leaves, and again once its answer is in — or it failed", async () => {
  const before = actionsSent();
  const order = orderOut();
  assert.equal(actionsSent(), before + 1, "out");
  order.answer();
  await order.sent;
  assert.equal(actionsSent(), before + 2, "answered");
  await assert.rejects(postExchange(ORDER, undefined, async () => new Response("bad gateway", { status: 502 })), (e) => e.code === "VENUE_SILENT");
  assert.equal(actionsSent(), before + 4, "silence counts as its answer");
});

test("a read made while the order was out never answers for a read after its answer: that one goes to Hyperliquid and sees the order", async () => {
  const hl = hyperliquid();
  const gate = createInfoGate({ fetch: hl.fetch, actions: actionsSent });
  const read = () => info(ACCOUNT, undefined, (input, init) => gate.fetch(input, init, "fresh"));
  assert.equal(positions(await read()), 0);
  /* The order leaves; the page's tick reads the account while it is out — Hyperliquid has not filled it yet. */
  const order = orderOut();
  assert.equal(positions(await read()), 0);
  assert.equal(hl.reads, 2, "the order went out: read again");
  /* Filled; its answer comes. */
  hl.size = 1;
  order.answer();
  await order.sent;
  const after = await read();
  assert.equal(positions(after), 1, "the read after the answer sees the position — not the read of a moment before");
  assert.equal(hl.reads, 3);
});

test("a read still on its way when the order's answer comes is not joined by a read after it", async () => {
  const hl = hyperliquid();
  const gate = createInfoGate({ fetch: hl.fetch, actions: actionsSent });
  const read = () => info(ACCOUNT, undefined, (input, init) => gate.fetch(input, init, "fresh"));
  const order = orderOut();
  /* The tick's read leaves while the order is out, and Hyperliquid answers it only after the order filled — as it was. */
  let release;
  hl.hold = new Promise((resolve) => (release = resolve));
  const during = read();
  await new Promise((r) => setTimeout(r, 5));
  hl.size = 1;
  order.answer();
  await order.sent;
  hl.hold = null;
  const after = read();
  release();
  await during;
  assert.equal(positions(await after), 1);
  assert.equal(hl.reads, 2, "two reads: the one after the answer went on its own");
});

test("the trade code's reads are never a last answer through a 429: the account, a book and the markets wait — or fail as before", async () => {
  let refuse = Infinity;
  let reads = 0;
  const fetch = async (url, init) => {
    reads += 1;
    if (refuse > 0) return (refuse--, new Response("null", { status: 429 }));
    const body = JSON.parse(init.body);
    return new Response(body.type === "clearinghouseState" ? JSON.stringify({ assetPositions: [] }) : JSON.stringify({ n: reads }), { status: 200 });
  };
  let t = 1_000_000;
  const gate = createInfoGate({ fetch, now: () => t, sleep: async (ms) => void (t += ms), hidden: () => true });
  const read = (body) => info(body, undefined, (input, init) => gate.fetch(input, init, "fresh"));
  refuse = 0;
  await read(ACCOUNT);
  await read({ type: "l2Book", coin: "BTC" });
  const first = await read({ type: "metaAndAssetCtxs" });
  /* A minute on — within what the page would still show for each — the venue refuses everything. */
  t += 60_000;
  refuse = Infinity;
  for (const body of [ACCOUNT, { type: "l2Book", coin: "BTC" }, { type: "metaAndAssetCtxs" }]) {
    await assert.rejects(read(body), (e) => e.status === 429, body.type);
  }
  /*
   * The venue refuses once more and then answers. After so many refusals the pause that 429 starts is 30 s — longer than
   * a trade waits — so it is the caller's too; the next read asks the venue through the pause, and takes what it says now.
   */
  t += 60_000;
  refuse = 1;
  await assert.rejects(read({ type: "metaAndAssetCtxs" }), (e) => e.status === 429);
  assert.ok(gate.pausedFor() > 10_000);
  const markets = await read({ type: "metaAndAssetCtxs" });
  assert.notEqual(markets.n, first.n);
  assert.ok(t - 1_000_000 > FRESH_MS.metaAndAssetCtxs);
  /* A first refusal is a pause of a second: waited out, and the read asks again. */
  let t2 = 1_000_000;
  const slept = [];
  const calm = createInfoGate({ fetch, now: () => t2, sleep: async (ms) => void (slept.push(ms), (t2 += ms)) });
  refuse = 1;
  assert.deepEqual((await info(ACCOUNT, undefined, (input, init) => calm.fetch(input, init, "fresh"))).assetPositions, []);
  assert.deepEqual(slept, [1_000]);
});

test("a pause longer than the read's own wait — another tab's, or one kept across a reload — never fails a trade's read unasked: the venue is asked once", async () => {
  const hl = hyperliquid();
  hl.size = 1;
  /* 30 s of pause, real time; the read is given 300 ms (10 s by default — `venue.info`). */
  const memo = { load: () => ({ log: [], until: Date.now() + 30_000, step: 6 }), save() {} };
  const gate = createInfoGate({ fetch: hl.fetch, memo, actions: actionsSent });
  assert.ok(gate.pausedFor() > 29_000);
  const account = await info(ACCOUNT, AbortSignal.timeout(300), (input, init) => gate.fetch(input, init, "fresh"));
  assert.equal(positions(account), 1);
  assert.equal(hl.reads, 1);
  assert.ok(gate.pausedFor() > 29_000, "the pause still holds the page's lists");
});
