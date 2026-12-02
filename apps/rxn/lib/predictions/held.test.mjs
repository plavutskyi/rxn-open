import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { bidsOf, eventHref, heldLeg, heldViews, parseHeld, readHeld } from "./held.ts";

// The shares a person holds, named and valued as the tab does: on Hyperliquid's own answers for the first
// mainnet buy through RXN — 14 LAL in «Los Angeles Lakers vs Utah Jazz» (outcome 35893), bought for $11.86.

const FIX = JSON.parse(readFileSync(new URL("./fixtures/held-lakers.json", import.meta.url), "utf8"));
const SPOT = { balances: [{ coin: "USDC", token: 0, total: "6.5", hold: "0.0", entryNtl: "0.0" }, { coin: "+358930", token: 0, total: "14.0", hold: "0.0", entryNtl: "11.86388" }] };
/* The other side of the same event: UTA, held by someone else. */
const SPOT_UTA = { balances: [{ coin: "+358931", token: 0, total: "20.0", hold: "0.0", entryNtl: "3.1" }] };

const info = async (body) => {
  if (body.type === "spotClearinghouseState") return SPOT;
  if (body.type === "outcomeMeta") return FIX.outcomeMeta;
  if (body.type === "outcomeTemplates") return FIX.outcomeTemplates;
  if (body.type === "l2Book") return { coin: body.coin, levels: [[{ px: "0.86", sz: "100" }], [{ px: "0.87", sz: "50" }]] };
  throw new Error(body.type);
};

test("the shares read off spot: `+N` is `#N` on its book, with what they cost", () => {
  assert.deepEqual(parseHeld(SPOT), [{ coin: "#358930", shares: 14, cost: 11.86388, free: 14 }]);
  assert.deepEqual(parseHeld({ balances: [{ coin: "USDC", total: "5" }] }), []);
  assert.equal(parseHeld({}), null);
});

test("named as the event's page names it — never the template's id — worth a sale at the best bid less its fees, its profit from what it cost", async () => {
  const [row] = await readHeld("0x0000000000000000000000000000000000000001", info);
  assert.equal(row.title, "Los Angeles Lakers vs Utah Jazz");
  assert.doesNotMatch(row.title, /template:/);
  assert.doesNotMatch(row.sideLabel, /template:/);
  assert.equal(row.sideLabel, "LAL");
  assert.equal(row.eventId, "o35893");
  assert.deepEqual([row.leg, row.side], [0, 0]);
  assert.equal(row.bid, 0.86);
  /* A sale at the market: Hyperliquid's fee for the event's scale and RXN's 2 bps on a sale, out of 14 × 86¢. */
  const scale = FIX.outcomeMeta.outcomes.find((o) => o.outcome === 35893)?.deployerFeeScale;
  const rate = 0.0007 * (Number(scale ?? 0) + Math.max(Number(scale ?? 0), 1)) + 0.0002;
  assert.ok(Math.abs(row.value - 12.04 * (1 - rate)) < 1e-9);
  assert.ok(row.value < 12.04, "never more than a sale brings");
  assert.ok(Math.abs(row.pnl - (row.value - 11.86388)) < 1e-9);
  assert.equal(eventHref(row), "/trade?tab=predictions&event=o35893&coin=%23358930");
});

test("the other side, and a question's outcome: the link names the held side's own coin, and the event opens on it", async () => {
  const uta = async (body) => (body.type === "spotClearinghouseState" ? SPOT_UTA : info(body));
  const [row] = await readHeld("0x0000000000000000000000000000000000000001", uta);
  assert.deepEqual([row.sideLabel, row.leg, row.side], ["UTA", 0, 1]);
  assert.equal(eventHref(row), "/trade?tab=predictions&event=o35893&coin=%23358931");
  const event = { markets: [{ yes: { coin: "#10" }, no: { coin: "#11" } }, { yes: { coin: "#20" }, no: { coin: "#21" } }] };
  assert.deepEqual(heldLeg(event, "#21"), { leg: 1, side: 1 }, "a question's second outcome, its No");
  assert.deepEqual(heldLeg(event, "#20"), { leg: 1, side: 0 });
  assert.equal(heldLeg(event, "#99"), null);
});

test("names unread are a failed read — asked again — never rows named by their coins", async () => {
  const noMeta = async (body) => (body.type === "outcomeMeta" ? { nope: true } : info(body));
  await assert.rejects(readHeld("0x0000000000000000000000000000000000000001", noMeta));
});

test("a share whose outcome is gone keeps its coin and no link; no bid, no value", () => {
  const [row] = heldViews([{ coin: "#999990", shares: 3, cost: 1.2 }], [], {});
  assert.deepEqual([row.title, row.eventId, row.value, row.pnl], ["#999990", null, null, null]);
  assert.equal(eventHref(row), null);
});

test("what a cash out reads — the free shares, the average, the event's scale and the bids in depth", async () => {
  const deep = async (body) => {
    if (body.type === "spotClearinghouseState") return { balances: [{ coin: "+358930", total: "14.0", hold: "4.0", entryNtl: "11.86388" }] };
    if (body.type === "l2Book") return { coin: body.coin, levels: [[{ px: "0.86", sz: "5" }, { px: "0.855", sz: "50" }, { px: "nope", sz: "1" }], [{ px: "0.87", sz: "50" }]] };
    return info(body);
  };
  const [row] = await readHeld("0x0000000000000000000000000000000000000001", deep);
  assert.equal(row.free, 10, "four rest in an order");
  assert.equal(row.outcome, 35893);
  assert.ok(Math.abs(row.average - 11.86388 / 14) < 1e-12);
  assert.deepEqual(row.bids, [{ price: 0.86, size: 5 }, { price: 0.855, size: 50 }]);
  assert.equal(row.quote, "USDC");
  const scale = FIX.outcomeMeta.outcomes.find((o) => o.outcome === 35893)?.deployerFeeScale;
  assert.equal(row.feeScale, scale === undefined ? null : Number(scale));
  assert.deepEqual(bidsOf({ levels: [[{ px: "1", sz: "3" }, { px: "0.5", sz: "0" }]] }), [], "no price at $1, no empty level");
  assert.deepEqual(bidsOf(null), []);
});
