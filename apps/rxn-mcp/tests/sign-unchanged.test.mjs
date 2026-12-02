/**
 * RXN's MCP server with sub-builders, priority and Hyperliquid's own rules all off: every action the agent's
 * key signs is the same bytes, the same hash and the same signature as the server signed before any of the three
 * existed. The reference (`fixtures/sign-before-flags.json`) was recorded by this very file run against that older tree
 * (the procedure is in its `recorded` field); here today's server runs the same actions and the same flows and must
 * match it byte for byte. Two layers:
 *
 * - **the key**: fixed actions of every kind the agent sends — at the market, a limit, post-only, reduce-only, triggers,
 *   an entry with its stop, a HIP-3 market, a cancel, a change, leverage — signed by `createSigner` on both chains,
 *   with and without an expiry;
 * - **the whole server**: an entry at the market with its stop, then on a held position a cancel, a take-profit and a
 *   stop, a reduce-only limit and a close — every body sent to `/exchange`, in order, with the switches read from the
 *   environment as a deployment with them off writes it (`cli.ts` `subBuilderCeilingOf`: «off», empty, unset).
 *
 * The operation ids an order's cloids are made from are drawn from a fixed sequence here, so a flow is the same bytes
 * on every run. Run with `RXN_SIGN_GOLDEN_RECORD=<file>` to write what this tree signs instead of checking it (used only
 * to record the reference from the older tree). No network; the keys are the published test keys.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { privateKeyToAccount } from "viem/accounts";

/* A fixed sequence for the cloids' randomness — before any module that draws from it is loaded. */
let drawn = 0;
globalThis.crypto.getRandomValues = (bytes) => {
  for (let i = 0; i < bytes.length; i++) bytes[i] = (drawn * 31 + i * 7 + 1) & 0xff;
  drawn += 1;
  return bytes;
};

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { mandateTypedData, parseMandate } = await import("../src/trading/mandate.ts");
const { createSigner } = await import("../src/trading/signer.ts");
const { RXN_BUILDER } = await import("../src/trading/standing.ts");
const { recoverL1Signer, actionHash } = await import("../../rxn/engine/signing.ts");
const { packb } = await import("../../rxn/engine/msgpack.ts");
const { recordedVenue, account, state, position, order, NOW, priceOf } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");
const { subBuilderCeilingOf } = await import("../src/cli.ts");

const RECORD = process.env.RXN_SIGN_GOLDEN_RECORD?.trim() || null;
const GOLDEN = RECORD ? null : JSON.parse(readFileSync(new URL("./fixtures/sign-before-flags.json", import.meta.url), "utf8"));
const ownerAccount = privateKeyToAccount(OWNER_KEY);
const OWNER = ownerAccount.address.toLowerCase();
const DAY = 86_400_000;
const SITE_OPEN = { open: true, agents: true, network: "mainnet", builder: { address: RXN_BUILDER, tenthsBps: 50, maxFeeRate: "0.05%" }, builderState: "ACTIVE" };
const BUILDER = "0x9999999999999999999999999999999999999999";
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const near = (coin, share) => Math.round(priceOf(coin) * share);

const C = (n) => `0x${n.toString(16).padStart(32, "0")}`;
const leg = (over) => ({ a: 0, b: true, p: "109300", s: "0.001", r: false, t: { limit: { tif: "Ioc" } }, ...over });
const stop = (over) => leg({ b: false, p: "100000", r: true, t: { trigger: { isMarket: true, triggerPx: "107000", tpsl: "sl" } }, ...over });
/** Actions of every kind the agent's key signs, written out as the wire carries them: fixed, whatever builds them today. */
const REFERENCE = [
  ["at the market", { type: "order", orders: [leg({ c: C(1) })], grouping: "na", builder: { b: BUILDER, f: 20 } }],
  ["at the market, no builder", { type: "order", orders: [leg({})], grouping: "na" }],
  ["an entry with its stop", { type: "order", orders: [leg({ c: C(2) }), stop({ c: C(3) })], grouping: "normalTpsl", builder: { b: BUILDER, f: 20 } }],
  ["an entry with take-profit and stop", { type: "order", orders: [leg({ c: C(4) }), stop({ c: C(5), p: "120000", t: { trigger: { isMarket: false, triggerPx: "118000", tpsl: "tp" } } }), stop({ c: C(6) })], grouping: "normalTpsl", builder: { b: BUILDER, f: 20 } }],
  ["a limit", { type: "order", orders: [leg({ p: "105000", t: { limit: { tif: "Gtc" } }, c: C(7) })], grouping: "na", builder: { b: BUILDER, f: 20 } }],
  ["post-only", { type: "order", orders: [leg({ p: "105000", t: { limit: { tif: "Alo" } }, c: C(8) })], grouping: "na", builder: { b: BUILDER, f: 0 } }],
  ["reduce-only at the market", { type: "order", orders: [leg({ b: false, p: "108000", r: true, c: C(9) })], grouping: "na", builder: { b: BUILDER, f: 20 } }],
  ["reduce-only limit", { type: "order", orders: [leg({ b: false, p: "109000", r: true, t: { limit: { tif: "Gtc" } }, c: C(10) })], grouping: "na", builder: { b: BUILDER, f: 20 } }],
  ["a stop on the position", { type: "order", orders: [stop({ s: "0", c: C(11) })], grouping: "positionTpsl" }],
  ["a take-profit trigger, limit", { type: "order", orders: [stop({ p: "118500", t: { trigger: { isMarket: false, triggerPx: "118000", tpsl: "tp" } }, c: C(12) })], grouping: "na", builder: { b: BUILDER, f: 20 } }],
  ["a HIP-3 market in growth mode", { type: "order", orders: [leg({ a: 110_007, p: "256.39", s: "0.2", c: C(13) })], grouping: "na", builder: { b: BUILDER, f: 5 } }],
  ["a cancel", { type: "cancel", cancels: [{ a: 0, o: 77_738_308 }] }],
  ["a cancel by cloid", { type: "cancelByCloid", cancels: [{ asset: 0, cloid: C(9) }] }],
  ["a change", { type: "modify", oid: 77_738_308, order: leg({ p: "105500", t: { limit: { tif: "Alo" } } }) }],
  ["leverage", { type: "updateLeverage", asset: 0, isCross: false, leverage: 3 }],
];
const EXPIRES = NOW + 60_000;

/**
 * The switches as a deployment with them off writes them — «off», an empty value, or nothing at all — read by the
 * server's own reader of the environment (`cli.ts`), never assumed. Every way of saying «off» is the same: no ceiling.
 */
const OFF_AS_WRITTEN = { off: { RXN_SUB_BUILDERS: "off", RXN_SUB_BUILDER_CEILING: "500" }, empty: { RXN_SUB_BUILDERS: "", RXN_SUB_BUILDER_CEILING: "500" }, unset: {} };
const offCeiling = () => {
  const read = Object.entries(OFF_AS_WRITTEN).map(([name, env]) => [name, subBuilderCeilingOf(env)]);
  if (!RECORD) for (const [name, ceiling] of read) assert.equal(ceiling, null, `${name}: the switch off reads as no ceiling`);
  return read[0][1];
};

/** The server as a deployment that names none of the switches runs it: no ceiling for sub-builders, no venue rules. */
async function setup(holder = {}) {
  const clock = NOW;
  const subBuilderCeiling = offCeiling();
  const signer = await createSigner(AGENT_KEY, "mainnet", () => clock, { subBuilderCeiling });
  const raw = { account: OWNER, agent: signer.address, network: "mainnet", maxLossUsd: 1_000, maxLeverage: 5, markets: ["BTC", "ETH"], validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161 };
  const { mandate } = parseMandate({ ...raw, maxLossUsd: String(raw.maxLossUsd), signature: await ownerAccount.signTypedData(mandateTypedData(raw)) });
  const accounts = { [OWNER]: account({ dexes: { "": state(1_000, 1_000) }, agents: [{ name: "RXN MCP", address: signer.address, validUntil: NOW + 7 * DAY }], maxBuilderFee: 50, ...holder }) };
  const venue = recordedVenue({ accounts, site: SITE_OPEN, recover: recoverL1Signer, now: () => clock });
  const bodies = [];
  const fetch = async (url, init) => {
    if (String(url).endsWith("/exchange") && init?.body) bodies.push(JSON.parse(String(init.body)));
    return venue.fetch(url, init);
  };
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch, now: () => clock, budget: 1e9 }), fetch, now: () => clock, trading: { signer, mandate, subBuilderCeiling } });
  const session = newSession("agent");
  const tool = async (name, args = {}) => {
    const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  const go = async (name, args) => {
    const preview = await tool(name, args);
    assert.equal(preview.error, false, `${name}: ${JSON.stringify(preview.data)}`);
    const done = await tool("execute_preview", { previewId: preview.data.previewId });
    assert.equal(done.data.ok, true, `${name}: ${JSON.stringify(done.data)}`);
  };
  return { go, bodies };
}

const view = (body) => ({ packed: hex(packb(body.action)), hash: actionHash(body.action, body.nonce, body.vaultAddress ?? null, body.expiresAfter ?? null), nonce: body.nonce, expiresAfter: body.expiresAfter ?? null, signature: body.signature });

const recorded = {};

test("the key: every reference action is signed as it was before sub-builders, priority and Hyperliquid's rules", async () => {
  const now = [];
  for (const network of ["mainnet", "testnet"]) {
    for (const expiresAfter of [null, EXPIRES]) {
      const signer = await createSigner(AGENT_KEY, network, () => NOW, { subBuilderCeiling: offCeiling() });
      for (const [name, action] of REFERENCE) {
        const at = { name, network, expiresAfter, packed: hex(packb(action)) };
        try {
          const signed = await signer.sign(action, expiresAfter);
          now.push({ ...at, nonce: signed.nonce, hash: actionHash(action, signed.nonce, null, expiresAfter), signature: signed.signature });
        } catch (error) {
          now.push({ ...at, refused: String(error.message) });
        }
      }
    }
  }
  if (RECORD) return void (recorded.reference = now);
  assert.equal(now.length, GOLDEN.reference.length);
  for (const [i, line] of now.entries()) {
    const was = GOLDEN.reference[i];
    const at = `${line.network}${line.expiresAfter ? " expiring" : ""}: ${line.name}`;
    assert.equal(line.name, was.name);
    assert.equal(line.packed, was.packed, `${at}: the bytes`);
    assert.equal(line.nonce, was.nonce, `${at}: the nonce`);
    assert.equal(line.hash, was.hash, `${at}: the hash`);
    assert.deepEqual(line.signature, was.signature, `${at}: the signature`);
    assert.equal(line.refused, was.refused, `${at}: refused alike`);
  }
  assert.equal(now.filter((line) => line.signature).length, now.length, "the agent's key signs every one of them");
});

test("the whole server with every switch off: an entry with its stop, then a cancel, TP and SL, a reduce-only limit and a close — the very bodies sent before", async () => {
  drawn = 0;
  const flows = {};
  {
    const { go, bodies } = await setup();
    await go("preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3, sl: near("BTC", 0.98) });
    flows.entry = bodies.map(view);
  }
  {
    const held = {
      dexes: { "": state(1_000, 800, [position("BTC", 0.002, 108_000, { leverage: 2, liquidation: 60_000 })]) },
      orders: { "": [order("BTC", 21, { side: "B", limitPx: 90_000, sz: 0.001 })] },
    };
    const { go, bodies } = await setup(held);
    await go("preview_cancel", { coin: "BTC", oid: 21 });
    await go("preview_protection", { coin: "BTC", sl: near("BTC", 0.9), tp: near("BTC", 1.2) });
    await go("preview_order", { coin: "BTC", side: "short", type: "limit", price: near("BTC", 1.05), coins: 0.001, reduceOnly: true, leverage: 2 });
    await go("preview_close", { coin: "BTC" });
    flows.held = bodies.map(view);
  }
  if (RECORD) {
    recorded.flows = flows;
    writeFileSync(RECORD, `${JSON.stringify({ recorded: "", ...recorded }, null, 2)}\n`);
    return;
  }
  for (const name of ["entry", "held"]) {
    const was = GOLDEN.flows[name];
    assert.ok(was.length > 0, `${name}: the reference sent something`);
    assert.deepEqual(flows[name].map((b) => b.packed.slice(0, 40)).length, was.length, `${name}: as many bodies`);
    for (const [i, body] of flows[name].entries()) {
      assert.equal(body.packed, was[i].packed, `${name} #${i}: the bytes`);
      assert.equal(body.hash, was[i].hash, `${name} #${i}: the hash`);
      assert.equal(body.nonce, was[i].nonce, `${name} #${i}: the nonce`);
      assert.equal(body.expiresAfter, was[i].expiresAfter, `${name} #${i}: the expiry`);
      assert.deepEqual(body.signature, was[i].signature, `${name} #${i}: the signature`);
    }
  }
});
