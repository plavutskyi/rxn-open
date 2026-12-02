/**
 * Sub-builders through the agent's key: the MCP server signs and sends an order through the site's own wrapper
 * (`apps/rxn/lib/trading/sub-builders.ts` `splitIo`) under the deployment's ceiling — the list the engine wrote rides,
 * signed, as Hyperliquid reads it; shares past the ceiling stop an order that opens with words and never a way
 * out — a close, TP and SL, a reduce-only limit go whole; without a ceiling every order goes as it always did and the
 * key refuses any `s`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { mandateTypedData, parseMandate } = await import("../src/trading/mandate.ts");
const { createSigner } = await import("../src/trading/signer.ts");
const { RXN_BUILDER } = await import("../src/trading/standing.ts");
const { recoverL1Signer } = await import("../../rxn/engine/signing.ts");
const { deploymentCeilingOf, withSubBuilders } = await import("../../rxn/engine/sub-builders.ts");
const { shareSource, splitIo } = await import("../../rxn/lib/trading/sub-builders.ts");
const { recordedVenue, account, state, position, order, NOW, priceOf } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

const ownerAccount = privateKeyToAccount(OWNER_KEY);
const OWNER = ownerAccount.address.toLowerCase();
const DAY = 86_400_000;
const SITE_OPEN = { open: true, agents: true, network: "mainnet", builder: { address: RXN_BUILDER, tenthsBps: 50, maxFeeRate: "0.05%" }, builderState: "ACTIVE" };
const PARTNER = "0x00000000000000000000000000000000000beef1";

async function setup(subBuilderCeiling, holder = {}) {
  const clock = NOW;
  const signer = await createSigner(AGENT_KEY, "mainnet", () => clock, { subBuilderCeiling });
  const raw = { account: OWNER, agent: signer.address, network: "mainnet", maxLossUsd: 100, maxLeverage: 5, markets: ["BTC"], validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161 };
  const { mandate } = parseMandate({ ...raw, maxLossUsd: String(raw.maxLossUsd), signature: await ownerAccount.signTypedData(mandateTypedData(raw)) });
  const accounts = { [OWNER]: account({ dexes: { "": state(1_000, 1_000) }, agents: [{ name: "RXN MCP", address: signer.address, validUntil: NOW + 7 * DAY }], maxBuilderFee: 50, ...holder }) };
  const venue = recordedVenue({ accounts, site: SITE_OPEN, recover: recoverL1Signer, now: () => clock });
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => clock, budget: 1e9 }), fetch: venue.fetch, now: () => clock, trading: { signer, mandate, subBuilderCeiling } });
  const session = newSession("agent");
  const tool = async (name, args = {}) => {
    const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { tool, venue, signer };
}

async function placeBtc(tool) {
  const preview = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: Math.round(priceOf("BTC") * 0.98) });
  assert.equal(preview.error, false, JSON.stringify(preview.data));
  const receipt = await tool("execute_preview", { previewId: preview.data.previewId });
  assert.equal(receipt.data.ok, true, JSON.stringify(receipt.data));
}

test("the deployment's ceiling is read as the site reads it: the switch on and whole basis points of the fee, or none", () => {
  assert.equal(deploymentCeilingOf("on", "1000"), 10_000);
  assert.equal(deploymentCeilingOf(" ON ", "5"), 50);
  for (const [on, ceiling] of [[undefined, "1000"], ["off", "1000"], ["on", undefined], ["on", "0"], ["on", "10000"], ["on", "2.5"], ["on", "ten"]]) {
    assert.equal(deploymentCeilingOf(on, ceiling), null, `${on} ${ceiling}`);
  }
});

test("under a ceiling, an order the agent opens carries the share the engine wrote — signed with it, sent as signed", async () => {
  const stop = shareSource("partner", () => ({ address: PARTNER.toUpperCase().replace("0X", "0x"), units: 5_000, user: true }));
  try {
    const { tool, venue, signer } = await setup(deploymentCeilingOf("on", "1000"));
    await placeBtc(tool);
    const orders = venue.sent.filter((s) => s.action.type === "order");
    assert.ok(orders.length >= 1);
    const entry = orders[0];
    assert.deepEqual(entry.action.builder, { b: RXN_BUILDER, f: 20, s: [{ b: PARTNER, s: 5_000 }] }, "the partner's share, in lower case, after b and f");
    assert.deepEqual(Object.keys(entry.action.builder), ["b", "f", "s"]);
    // The recorded venue recovers the signer from the very action it was sent and refuses any other: the list rode inside the signature.
    assert.equal(entry.user, OWNER);
    assert.ok(signer.address);
    for (const s of venue.sent.filter((x) => x.action.type !== "order")) assert.equal(s.action.builder, undefined);
  } finally {
    stop();
  }
});

test("a share past the ceiling: the order is not sent, and the agent is told why in words; no ceiling at all: it goes whole, as it always has", async () => {
  const stop = shareSource("partner", () => ({ address: PARTNER, units: 20_000, user: true }));
  try {
    const { tool, venue } = await setup(deploymentCeilingOf("on", "1000"));
    const preview = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: Math.round(priceOf("BTC") * 0.98) });
    const receipt = await tool("execute_preview", { previewId: preview.data.previewId });
    assert.match(JSON.stringify(receipt.data), /Not signed: shares of RXN’s builder fee for the partner total 20%, over this deployment’s 10% ceiling\. Sent without them, the partner would lose the share unseen\./);
    assert.equal(venue.sent.some((s) => s.action.type === "order"), false, "no order went without the share");

    const none = await setup(null);
    await placeBtc(none.tool);
    assert.deepEqual(none.venue.sent.find((s) => s.action.type === "order").action.builder, { b: RXN_BUILDER, f: 20 }, "no ceiling: nobody's share was set to ride");
  } finally {
    stop();
  }
});

test("the key itself: an `s` the engine wrote passes only under the ceiling it was given; one written by hand never", async () => {
  const order = { type: "order", orders: [{ a: 0, b: true, p: "100", s: "1", r: false, t: { limit: { tif: "Ioc" } } }], grouping: "na", builder: { b: RXN_BUILDER, f: 20 } };
  const split = withSubBuilders(order, [{ b: PARTNER, s: 5_000 }], 10_000);
  const under = await createSigner(AGENT_KEY, "mainnet", () => NOW, { subBuilderCeiling: 10_000 });
  const plain = await createSigner(AGENT_KEY, "mainnet", () => NOW);
  assert.ok((await under.sign(split, null)).signature.r);
  await assert.rejects(plain.sign(split, null), /no order name sub-builders/);
  await assert.rejects(under.sign({ ...order, builder: { b: RXN_BUILDER, f: 20, s: [{ b: PARTNER, s: 5_000 }] } }, null), /only as the engine writes them/);
  const low = await createSigner(AGENT_KEY, "mainnet", () => NOW, { subBuilderCeiling: 40 });
  await assert.rejects(low.sign(split, null), /at most 40 units/);
});

test("a duplicate sub-builder: two roles naming one address ride as one entry, their shares summed — never the address twice", async () => {
  const SAME = PARTNER.toUpperCase().replace("0X", "0x");
  const stops = [shareSource("agent", () => ({ address: PARTNER, units: 2_000, user: true })), shareSource("partner", () => ({ address: SAME, units: 3_000, user: true }))];
  try {
    const { tool, venue } = await setup(deploymentCeilingOf("on", "1000"));
    await placeBtc(tool);
    const entry = venue.sent.find((s) => s.action.type === "order");
    assert.deepEqual(entry.action.builder, { b: RXN_BUILDER, f: 20, s: [{ b: PARTNER, s: 5_000 }] }, "one entry, in lower case, the two shares together");
    assert.equal(entry.user, OWNER, "signed with the one entry: the venue recovered the agent from it");
    /* The two together past the ceiling: the order does not go — neither whole nor with one of them. */
    const over = [shareSource("agent", () => ({ address: PARTNER, units: 6_000, user: true })), shareSource("partner", () => ({ address: SAME, units: 6_000, user: true }))];
    try {
      const again = await setup(deploymentCeilingOf("on", "1000"));
      const preview = await again.tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: Math.round(priceOf("BTC") * 0.98) });
      const receipt = await again.tool("execute_preview", { previewId: preview.data.previewId });
      assert.match(JSON.stringify(receipt.data), /for the agent’s creator and the partner total 12%, over this deployment’s 10% ceiling/);
      assert.equal(again.venue.sent.some((s) => s.action.type === "order"), false);
    } finally {
      for (const stop of over) stop();
    }
  } finally {
    for (const stop of stops) stop();
  }
});

test("a duplicate sub-builder written by hand: the engine will not write it, and the key refuses to sign it under any ceiling", async () => {
  const order = { type: "order", orders: [{ a: 0, b: true, p: "100", s: "1", r: false, t: { limit: { tif: "Ioc" } } }], grouping: "na", builder: { b: RXN_BUILDER, f: 20 } };
  const twice = [{ b: PARTNER, s: 1_000 }, { b: PARTNER, s: 1_000 }];
  assert.throws(() => withSubBuilders(order, twice, 10_000), /One address is named once/);
  const under = await createSigner(AGENT_KEY, "mainnet", () => NOW, { subBuilderCeiling: 10_000 });
  await assert.rejects(under.sign({ ...order, builder: { b: RXN_BUILDER, f: 20, s: twice } }, null), /One address is named once|only as the engine writes them/);
});

test("a share past the ceiling never keeps a position open: preview_close, TP and SL and a reduce-only limit all go — whole, without the share", async () => {
  const stop = shareSource("partner", () => ({ address: PARTNER, units: 20_000, user: true }));
  try {
    const held = {
      dexes: { "": state(1_000, 800, [position("BTC", 0.002, 108_000, { leverage: 2, liquidation: 60_000 })]) },
      orders: { "": [order("BTC", 21, { side: "B", limitPx: 90_000, sz: 0.001 })] },
    };
    const { tool, venue } = await setup(deploymentCeilingOf("on", "1000"), held);
    const go = async (name, args) => {
      const preview = await tool(name, args);
      assert.equal(preview.error, false, `${name}: ${JSON.stringify(preview.data)}`);
      const done = await tool("execute_preview", { previewId: preview.data.previewId });
      assert.equal(done.data.ok, true, `${name}: ${JSON.stringify(done.data)}`);
      /* The agent is told, in the answer of the call that sent it, that the way out went whole (the signer's `note`). */
      assert.ok(Array.isArray(done.data.shares), `${name}: the answer says what the signer did: ${JSON.stringify(done.data)}`);
      assert.match(done.data.shares.join(" "), /^Sent whole: a way out never waits on shares\. Shares of RXN’s builder fee for the partner total 20%, over this deployment’s 10% ceiling, and none of them rides on it\.$/);
      return venue.sent.filter((s) => s.action.type === "order").at(-1);
    };
    const exits = await go("preview_protection", { coin: "BTC", sl: Math.round(priceOf("BTC") * 0.9), tp: Math.round(priceOf("BTC") * 1.2) });
    const limit = await go("preview_order", { coin: "BTC", side: "short", type: "limit", price: Math.round(priceOf("BTC") * 1.05), coins: 0.001, reduceOnly: true, leverage: 2 });
    const close = await go("preview_close", { coin: "BTC" });
    for (const [name, sent] of Object.entries({ exits, limit, close })) {
      assert.ok(sent.action.orders.every((o) => o.r === true), `${name}: only reduces`);
      assert.deepEqual(sent.action.builder, { b: RXN_BUILDER, f: 20 }, `${name}: whole — RXN’s fee, no sub-builder`);
      assert.equal(sent.user, OWNER, `${name}: signed by the agent as sent`);
    }
    /* And an entry, under the same shares: held, in words — the agent can tell the two apart. */
    const preview = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 2, sl: Math.round(priceOf("BTC") * 0.98) });
    const receipt = await tool("execute_preview", { previewId: preview.data.previewId });
    assert.match(JSON.stringify(receipt.data), /Not signed: shares of RXN’s builder fee for the partner total 20%/);
    assert.equal(venue.sent.filter((s) => s.action.type === "order" && s.action.orders.some((o) => o.r !== true)).length, 0, "nothing that opens went");
    /* A preview sends nothing, and nothing is said of shares where nothing was signed. */
    assert.equal((await tool("preview_close", { coin: "BTC" })).data.shares, undefined);
  } finally {
    stop();
  }
});

test("an action that closes and opens through the agent's key, past the ceiling: the close alone is signed and sent — Hyperliquid recovers the agent from it — and the entry is held at its leg, in words", async () => {
  const stop = shareSource("partner", () => ({ address: PARTNER, units: 20_000, user: true }));
  try {
    const ceiling = deploymentCeilingOf("on", "1000");
    const { venue, signer } = await setup(ceiling, { dexes: { "": state(1_000, 800, [position("BTC", 0.002, 108_000, { leverage: 2, liquidation: 60_000 })]) } });
    const notes = [];
    const post = async (body) => (await venue.fetch("https://api.hyperliquid.xyz/exchange", { method: "POST", body: JSON.stringify(body) })).json();
    const io = splitIo({ user: OWNER, sign: signer.sign, post, info: async () => null, now: () => NOW, sleep: async () => {} }, { ceiling, note: (note) => notes.push(note) });
    const c = (n) => `0x${String(n).padStart(32, "0")}`;
    const step = { type: "order", orders: [{ a: 0, b: false, p: "110000", s: "0.001", r: true, t: { limit: { tif: "Alo" } }, c: c(1) }, { a: 0, b: true, p: "100000", s: "0.001", r: false, t: { limit: { tif: "Alo" } }, c: c(2) }], grouping: "na", builder: { b: RXN_BUILDER, f: 20 } };
    const signed = await io.sign(step, null);
    const answer = await io.post({ action: step, nonce: signed.nonce, signature: signed.signature, vaultAddress: null });
    const orders = venue.sent.filter((s) => s.action.type === "order");
    assert.equal(orders.length, 1, "one action went");
    assert.equal(orders[0].user, OWNER, "the venue recovered the agent from the very action it was sent: the close alone was signed");
    assert.deepEqual(orders[0].action.orders.map((o) => [o.r, o.c]), [[true, c(1)]], "the close alone, under its own id");
    assert.deepEqual(orders[0].action.builder, { b: RXN_BUILDER, f: 20 }, "whole: no sub-builder");
    const statuses = answer.response.data.statuses;
    assert.equal(statuses.length, 2, "the answer speaks for the whole action, leg by leg");
    assert.ok(statuses[0].resting, "the close rests");
    assert.deepEqual(statuses[1], { error: "Not signed: shares of RXN’s builder fee for the partner total 20%, over this deployment’s 10% ceiling. Sent without them, the partner would lose the share unseen." });
    assert.equal(notes.length, 1);
    assert.match(notes[0].refused.words, /^Sent apart: a way out never waits on shares\. 1 order that closes went whole, without them; 1 order that opens was held: /);
    assert.deepEqual(notes[0].held.cloids, [c(2)]);
  } finally {
    stop();
  }
});
