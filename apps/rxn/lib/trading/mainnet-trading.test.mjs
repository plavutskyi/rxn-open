/**
 * A mainnet build whose deployment says `RXN_PAUSED=false`: the same trading as testnet's, end to end without
 * the network — every byte goes to Hyperliquid's mainnet and names it, and RXN's builder rides at its own rates. A
 * made-up wallet (a key in this test) signs; `fetch` answers as Hyperliquid does and keeps what was sent. The flags are
 * set here, before the modules are read, as `next.config.ts` writes them for such a build.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "mainnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { recoverL1Signer, recoverUserSigner } = await import("../../engine/signing.ts");
const { buildEnv, HL, switchOf } = await import("../network.ts");
const { approveBuilder, approveKey } = await import("./approvals.ts");
const { createTradeTools } = await import("./tools/tools.ts");
const { venueIo } = await import("./io.ts");
const { readSpot } = await import("./account.ts");
const { postExchange } = await import("./venue.ts");

const NOW = Date.now();
const BUILDER = "0x4480DCF81D177A4295B4FF32393EBEDA35BB02E2";

function vault() {
  const data = new Map();
  return {
    get: async (id) => (data.has(id) ? structuredClone(data.get(id)) : undefined),
    put: async (id, value) => void data.set(id, structuredClone(value)),
    putIfAbsent: async (id, value) => {
      if (!data.has(id)) data.set(id, structuredClone(value));
      return structuredClone(data.get(id));
    },
    delete: async (id) => void data.delete(id),
  };
}

function memory() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}

const home = () => ({ vault: vault(), local: memory(), window: { name: "", top: 1, self: 1 } });

/** A wallet on Arbitrum: answers `eth_accounts`, `eth_chainId` and signs typed data with its key. */
function wallet() {
  const account = privateKeyToAccount(generatePrivateKey());
  return {
    address: account.address,
    provider: {
      async request({ method, params }) {
        if (method === "eth_accounts") return [account.address];
        if (method === "eth_chainId") return "0xa4b1";
        if (method === "eth_signTypedData_v4") {
          const data = JSON.parse(params[1]);
          delete data.types.EIP712Domain;
          return account.signTypedData(data);
        }
        throw new Error(method);
      },
    },
  };
}

function venue(answer = () => ({ status: "ok", response: { type: "default" } })) {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url: String(url), body });
    return new Response(JSON.stringify(answer(body, sent.length)), { status: 200 });
  };
  return sent;
}

test("a mainnet build with RXN_PAUSED=false trades on Hyperliquid's mainnet", () => {
  assert.equal(switchOf("mainnet", "false"), "open");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_TRADING, process.env.NEXT_PUBLIC_RXN_TRADING, "the flag set above is the one such a build writes");
  assert.equal(HL.trading, true);
  assert.equal(HL.network, "mainnet");
  assert.equal(HL.chain, "Mainnet");
  assert.equal(HL.exchange, "https://api.hyperliquid.xyz/exchange");
});

test("the RXN key and the builder's ceiling: signed by the wallet for «Mainnet», sent to mainnet only", async () => {
  const me = wallet();
  const where = home();
  let sent = venue();
  const key = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where, now: NOW });
  assert.equal(key.ok, true);
  assert.equal(sent[0].url, "https://api.hyperliquid.xyz/exchange");
  assert.equal(sent[0].body.action.hyperliquidChain, "Mainnet");
  assert.match(sent[0].body.action.agentName, /^RXN valid_until \d+$/);
  assert.equal(await recoverUserSigner("approveAgent", sent[0].body.action, sent[0].body.signature), me.address.toLowerCase());

  sent = venue();
  assert.equal((await approveBuilder({ provider: me.provider, owner: me.address, builder: BUILDER })).ok, true);
  const { action, signature } = sent[0].body;
  assert.equal(sent[0].url, "https://api.hyperliquid.xyz/exchange");
  assert.deepEqual(
    { type: action.type, hyperliquidChain: action.hyperliquidChain, maxFeeRate: action.maxFeeRate, builder: action.builder },
    { type: "approveBuilderFee", hyperliquidChain: "Mainnet", maxFeeRate: "0.05%", builder: BUILDER.toLowerCase() },
  );
  assert.equal(await recoverUserSigner("approveBuilderFee", action, signature), me.address.toLowerCase());
});

test("an order on mainnet: RXN's builder at 2 bps on BTC, 0.5 bps on a growth-mode HIP-3 market — signed by the RXN key for «Mainnet»", async () => {
  const me = wallet();
  const where = home();
  venue();
  const { value: agent } = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where });
  const filled = (body) =>
    body.action.type === "order" ? { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.0002", avgPx: "100000", oid: 7 } }] } } } : { status: "ok", response: { type: "default" } };
  const btc = { asset: 3, coin: "BTC", szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: 100_000, mid: 100_000, oracle: 100_000, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125 };
  const tsla = { asset: 110_000, coin: "xyz:TSLA", szDecimals: 3, maxLeverage: 10, tiers: null, isolatedOnly: true, mark: 400, mid: 400, oracle: 400, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125, growth: true, feeScale: 1 };
  const account = { accountValue: 50, withdrawable: 50, positions: [], crossValue: 50, crossMaintenance: 0 };
  const book = (price) => ({ bids: [{ price: price - 0.01, size: 100 }], asks: [{ price: price + 0.01, size: 100 }] });
  const tools = createTradeTools({
    io: venueIo(agent, where),
    builder: () => ({ address: BUILDER.toLowerCase(), approvedTenths: 50 }),
    reads: { markets: async () => [btc, tsla], account: async () => account, book: async (coin) => book(coin === "BTC" ? 100_000 : 400) },
  });
  tools.engine.observeVenueTime(Date.now());

  let sent = venue(filled);
  const onBtc = await tools.placeOrder({ coin: "BTC", side: "long", type: "market", size: { margin: 4 }, leverage: 5, margin: "isolated" });
  assert.equal(onBtc.ok, true, JSON.stringify(onBtc));
  assert.deepEqual(sent.at(-1).body.action.builder, { b: BUILDER.toLowerCase(), f: 20 });

  sent = venue(filled);
  const onTsla = await tools.placeOrder({ coin: "xyz:TSLA", side: "long", type: "market", size: { margin: 4 }, leverage: 3, margin: "isolated" });
  assert.equal(onTsla.ok, true, JSON.stringify(onTsla));
  const order = sent.at(-1).body.action;
  assert.equal(order.orders[0].a, 110_000);
  assert.deepEqual(order.builder, { b: BUILDER.toLowerCase(), f: 5 }, "0.5 bps in growth mode");

  for (const { url, body } of sent) {
    assert.equal(url, "https://api.hyperliquid.xyz/exchange");
    assert.equal(await recoverL1Signer(body.action, body.nonce, body.signature, "Mainnet", body.expiresAfter), agent.address, "the RXN key signed it, for mainnet");
  }
});

test("a unified account's spot read that started before an order is never shared after it: the order's margin is always seen", async () => {
  const user = "0x7e57000000000000000000000000000000000001";
  let spotReads = 0;
  let answer;
  const pending = new Promise((resolve) => (answer = resolve));
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.type === "spotClearinghouseState") {
      const n = (spotReads += 1);
      if (n === 1) await pending;
      return new Response(JSON.stringify({ balances: [{ coin: "USDC", token: 0, total: "11.7", hold: n === 1 ? "0.0" : "6.0" }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ status: "ok", response: { type: "default" } }), { status: 200 });
  };
  const before = readSpot(user);
  assert.equal(readSpot(user), before, "asked at once: one read");
  await postExchange({ action: { type: "order" } });
  const after = readSpot(user);
  assert.notEqual(after, before, "an action went out: a new read");
  answer();
  assert.equal((await before).balances.get(0).hold, 0);
  assert.equal((await after).balances.get(0).hold, 6, "the order's margin held");
  assert.equal(spotReads, 2);
});
