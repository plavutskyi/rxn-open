/**
 * The account's day limit through an agent: the same limit as rxn.gg's ticket, from `RXN_MCP_DAY_LIMIT`, counted
 * from the same account's fills — a loss made by hand today counts for the agent. Reached, the agent's preview says so and
 * nothing is signed; a close still goes; get_mandate says what is left and when it lifts. A line the person meant is never
 * read as none: the server does not start on one it cannot read.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";

/* The day is the machine's: these tests read it in UTC, whatever the machine running them says. */
process.env.TZ = "UTC";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { mandateTypedData, parseMandate } = await import("../src/trading/mandate.ts");
const { createSigner } = await import("../src/trading/signer.ts");
const { RXN_BUILDER } = await import("../src/trading/standing.ts");
const { main } = await import("../src/cli.ts");
const { recoverL1Signer } = await import("../../rxn/engine/signing.ts");
const { parseDayLimitText } = await import("../../rxn/engine/day-limit.ts");
const { recordedVenue, account, state, position, META, NOW } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

const ownerAccount = privateKeyToAccount(OWNER_KEY);
const OWNER = ownerAccount.address.toLowerCase();
const DAY = 86_400_000;
const SITE_OPEN = { open: true, agents: true, network: "mainnet", builder: { address: RXN_BUILDER, tenthsBps: 50, maxFeeRate: "0.05%" }, builderState: "ACTIVE" };
const MIDNIGHT = Date.UTC(2026, 10, 3);

/* A loss made by hand this morning, before the mandate was signed: the mandate does not count it, the day does. */
const handLoss = (closedPnl) => ({ coin: "ETH", px: "4000", sz: "0.5", side: "A", time: MIDNIGHT + 3_600_000, dir: "Close Long", closedPnl: String(closedPnl), fee: "0.9", builderFee: "0.4", feeToken: "USDC", oid: 9, tid: 9, hash: `0x${"9".repeat(64)}`, startPosition: "0.5" });

async function setup({ dayLimit, fills = [], positions = [], markets = ["BTC", "ETH"], dexes = {} }) {
  let clock = NOW;
  const signer = await createSigner(AGENT_KEY, "mainnet", () => clock);
  const raw = { account: OWNER, agent: signer.address, network: "mainnet", maxLossUsd: 100, maxLeverage: 5, markets, validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161 };
  const { mandate } = parseMandate({ ...raw, maxLossUsd: String(raw.maxLossUsd), signature: await ownerAccount.signTypedData(mandateTypedData(raw)) });
  const accounts = { [OWNER]: account({ dexes: { "": state(1_000, 1_000, positions), ...dexes }, fills, agents: [{ name: "RXN MCP", address: signer.address, validUntil: NOW + 7 * DAY }], maxBuilderFee: 50 }) };
  const venue = recordedVenue({ accounts, site: SITE_OPEN, recover: recoverL1Signer, now: () => clock });
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => clock, budget: 1e9 }), fetch: venue.fetch, now: () => clock, trading: { signer, mandate, dayLimit } });
  const session = newSession("agent");
  const tool = async (name, args = {}) => {
    const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { tool, venue, holder: accounts[OWNER], tick: (ms) => (clock += ms) };
}

test("the day's loss reached by hand: the agent's preview refuses what opens, nothing is signed, a close still goes", async () => {
  const { tool, venue } = await setup({ dayLimit: parseDayLimitText("loss=50"), fills: [handLoss(-60)], positions: [position("BTC", 0.001, 100_000)] });
  const opening = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 });
  assert.equal(opening.error, true, JSON.stringify(opening.data));
  assert.match(opening.data.refused, /day limit is reached/);
  assert.equal(venue.sent.length, 0);

  const mandate = await tool("get_mandate");
  assert.equal(mandate.data.dayLimit.set, true);
  assert.equal(mandate.data.dayLimit.limit, "loss=50");
  assert.equal(mandate.data.dayLimit.reached, "DAY_LOSS");
  assert.equal(mandate.data.dayLimit.lossLeftUsd, 0);
  assert.equal(mandate.data.dayLimit.resetsAt, new Date(MIDNIGHT + DAY).toISOString(), "tomorrow, at the machine's midnight");
  assert.ok(mandate.data.dayLimit.todayResultUsd <= -60);

  const close = await tool("preview_close", { coin: "BTC" });
  assert.equal(close.error, false, JSON.stringify(close.data));
  const closed = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(closed.error, false, JSON.stringify(closed.data));
  assert.ok(venue.sent.some((s) => s.action.type === "order" && s.action.orders.every((o) => o.r === true)), "the close went, reduce-only");
});

test("a close the agent executes moves the day at once: the next preview reads it again, inside the time a read is kept", async () => {
  /* $49.90 lost by hand this morning (−$49 closed, $0.90 of fees), limit $50: an order may open. The close of the
     position loses $0.58 more — the day at −$50.48. */
  const { tool, venue } = await setup({ dayLimit: parseDayLimitText("loss=50"), fills: [handLoss(-49)], positions: [position("BTC", 0.001, 100_000)] });
  const before = await tool("get_mandate");
  assert.equal(before.data.dayLimit.reached, null, JSON.stringify(before.data.dayLimit));
  const close = await tool("preview_close", { coin: "BTC" });
  const closed = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(closed.error, false, JSON.stringify(closed.data));
  assert.ok(venue.sent.some((s) => s.action.type === "order"), "the close went");
  const opening = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 });
  assert.equal(opening.error, true, JSON.stringify(opening.data));
  assert.match(opening.data.refused, /day limit is reached/);
});

test("a loss the agent closes a second after its market order stops its next order that opens: RXN's own fill is read at once", async () => {
  const opening = { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 };
  for (const after of [1_000, 2_000, 3_000]) {
    /* $30.90 lost by hand this morning (−$30 closed, $0.90 of fees), limit $50: an order may open. */
    const { tool, venue, holder, tick } = await setup({ dayLimit: parseDayLimitText("loss=50"), fills: [handLoss(-30)], positions: [position("BTC", 0.001, 100_000)] });
    const order = await tool("preview_order", opening);
    assert.equal(order.error, false, JSON.stringify(order.data));
    const placed = await tool("execute_preview", { previewId: order.data.previewId });
    assert.equal(placed.error, false, JSON.stringify(placed.data));
    /* Its fill read at the next preview, at once — a read that holds a move seen elsewhere for `DAY_MOVED_MS`. */
    tick(200);
    const read = venue.asked.filter((b) => b.type === "userFillsByTime").length;
    assert.equal((await tool("preview_order", opening)).error, false, "$31 lost of $50");
    assert.ok(venue.asked.filter((b) => b.type === "userFillsByTime").length > read, "the market order's fill read at once");
    /* A second on, the agent closes the position: −$20. */
    tick(1_000);
    const close = await tool("preview_close", { coin: "BTC" });
    const closed = await tool("execute_preview", { previewId: close.data.previewId });
    assert.equal(closed.error, false, JSON.stringify(closed.data));
    holder.fills[holder.fills.length - 1].closedPnl = "-20";
    /* 1–3 s later, an order «to win it back»: refused, nothing signed for it. */
    tick(after);
    const sent = venue.sent.length;
    const back = await tool("preview_order", opening);
    assert.equal(back.error, true, `${after / 1_000} s after the close: ${JSON.stringify(back.data)}`);
    assert.match(back.data.refused, /day limit is reached/);
    assert.equal(venue.sent.length, sent);
  }
});

test("a stop that fills between the agent's preview and its execute stops the order: execute reads the day again before it signs, as on main", async () => {
  const opening = { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 };
  for (const after of [1_000, 2_000, 3_000]) {
    /* $10.90 lost by hand this morning, limit $50; a BTC position held with its stop. */
    const { tool, venue, holder, tick } = await setup({ dayLimit: parseDayLimitText("loss=50"), fills: [handLoss(-10)], positions: [position("BTC", 0.001, 100_000)] });
    /* A market order fills, and the next preview reads its fill: the day was read a moment ago. */
    const first = await tool("preview_order", opening);
    assert.equal((await tool("execute_preview", { previewId: first.data.previewId })).error, false);
    tick(200);
    const order = await tool("preview_order", opening);
    assert.equal(order.error, false, JSON.stringify(order.data));
    /* A second on the position's stop fills on Hyperliquid: −$40, the position gone — nothing of it through the agent. */
    tick(1_000);
    holder.fills = [...holder.fills, { coin: "BTC", px: "98000", sz: "0.001", side: "A", time: NOW + 1_100, dir: "Close Long", closedPnl: "-40", fee: "0.1", builderFee: "0", feeToken: "USDC", oid: 78, tid: 78, hash: `0x${"8".repeat(64)}`, startPosition: "0.001" }];
    holder.dexes[""] = state(950, 950, []);
    /* The preview shown before the stop, executed 1–3 s on: refused, nothing signed for it. */
    tick(after);
    const opens = () => venue.sent.filter((s) => s.action.type === "order" && s.action.orders.some((o) => o.r !== true)).length;
    const sent = opens();
    const executed = await tool("execute_preview", { previewId: order.data.previewId });
    assert.equal(executed.error, true, `${after / 1_000} s after the stop: ${JSON.stringify(executed.data)}`);
    assert.match(JSON.stringify(executed.data), /DAY_LOSS|day limit is reached/i, JSON.stringify(executed.data));
    assert.equal(opens(), sent, "nothing that opens signed — only the Guard kept, as before every order that opens");
  }
});

test("a stop by hand on a dex outside the agent's mandate moves the agent's day: the next preview reads it again and refuses", async () => {
  /* Felix margined in USDH, as a dex in another stablecoin is: a mandate for «*» covers only the dexes margined in USDC. */
  const felix = META.flx;
  META.flx = [{ ...felix[0], collateralToken: 360 }, felix[1]];
  try {
    const cases = [
      { name: "a mandate for BTC and ETH, a position on XYZ opened by hand", markets: ["BTC", "ETH"], dex: "xyz", coin: "xyz:TSLA", px: 400, sz: 1, feeToken: "USDC" },
      { name: "a mandate for «*», a position on Felix in USDH opened by hand", markets: "*", dex: "flx", coin: "flx:BBB", px: 40, sz: 10, feeToken: "USDH" },
    ];
    for (const c of cases) {
      /* $10.90 lost by hand this morning, limit $30: an order may open. */
      const { tool, holder, tick } = await setup({ dayLimit: parseDayLimitText("loss=30"), fills: [handLoss(-10)], markets: c.markets, dexes: { [c.dex]: state(1_000, 900, [position(c.coin, c.sz, c.px)]) } });
      const before = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 });
      assert.equal(before.error, false, `${c.name}: ${JSON.stringify(before.data)}`);
      /* Three seconds later the position's stop fills there: −$50, the position gone — nothing of it went through the agent. */
      tick(3_000);
      holder.fills = [...holder.fills, { coin: c.coin, px: String(c.px), sz: String(c.sz), side: "A", time: NOW + 2_000, dir: "Close Long", closedPnl: "-50", fee: "0.1", builderFee: "0", feeToken: c.feeToken, oid: 77, tid: 77, hash: `0x${"7".repeat(64)}`, startPosition: String(c.sz) }];
      holder.dexes[c.dex] = state(950, 950, []);
      const after = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 });
      assert.equal(after.error, true, `${c.name}: ${JSON.stringify(after.data)}`);
      assert.match(after.data.refused, /day limit is reached/, c.name);
    }
  } finally {
    META.flx = felix;
  }
});

test("under the limit the agent trades as before; the leverage ceiling refuses an order above it", async () => {
  const { tool } = await setup({ dayLimit: parseDayLimitText("loss=100,leverage=2"), fills: [handLoss(-10)] });
  const high = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 });
  assert.equal(high.error, true);
  assert.match(high.data.refused, /allows less leverage/);
  const fine = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 2, sl: 98_000 });
  assert.equal(fine.error, false, JSON.stringify(fine.data));
  const mandate = await tool("get_mandate");
  assert.equal(mandate.data.dayLimit.reached, null);
  assert.ok(mandate.data.dayLimit.lossLeftUsd > 80 && mandate.data.dayLimit.lossLeftUsd < 90);
});

test("no day limit: get_mandate says how to set one, and nothing of the day is read", async () => {
  const { tool, venue } = await setup({ dayLimit: null });
  const mandate = await tool("get_mandate");
  assert.equal(mandate.data.dayLimit.set, false);
  assert.match(mandate.data.dayLimit.rule, /RXN_MCP_DAY_LIMIT/);
  assert.equal((await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: 98_000 })).error, false);
  assert.ok(venue.sent.length === 0);
});

test("RXN_MCP_DAY_LIMIT the server cannot read: it does not start — a limit meant is never taken for none", async () => {
  const said = [];
  const write = process.stderr.write;
  process.stderr.write = (chunk) => (said.push(String(chunk)), true);
  try {
    const code = await main(["--trading"], { HOME: "/nonexistent", RXN_MCP_TRADING: "1", RXN_MCP_DAY_LIMIT: "loss=lots" });
    assert.equal(code, 1);
  } finally {
    process.stderr.write = write;
  }
  assert.match(said.join(""), /RXN_MCP_DAY_LIMIT is not a day limit/);
});
