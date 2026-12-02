/**
 * A testnet build's trading, end to end without the network: a made-up wallet (a key in this test) signs the
 * approvals, a vault in memory keeps the RXN key, and `fetch` answers as Hyperliquid's testnet does — so every byte the
 * page would send is read here: the action, its network, its name, who signed it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { recoverL1Signer, recoverUserSigner } = await import("../../engine/signing.ts");
const { openAgent } = await import("../../engine/key-vault.ts");
const { HL } = await import("../network.ts");
const { approveBuilder, approveKey, KEY_SETTLE_MS, OFF_KEY_MS, turnOff } = await import("./approvals.ts");
const { createTradeTools } = await import("./tools/tools.ts");
const { venueIo } = await import("./io.ts");

const NOW = Date.now();
const DAY = 86_400_000;
const BUILDER = "0x4480DCF81D177A4295B4FF32393EBEDA35BB02E2";

/** IndexedDB in memory, structured-cloned in and out as the browser does. */
function vault() {
  const data = new Map();
  return {
    data,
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

/** A wallet on a chain: answers `eth_accounts`, `eth_chainId` and signs typed data with its key — or declines. */
function wallet({ chainId = 421_614, decline = false, signAs = null } = {}) {
  const key = generatePrivateKey();
  const account = privateKeyToAccount(key);
  const signer = signAs ? privateKeyToAccount(signAs) : account;
  return {
    address: account.address,
    provider: {
      async request({ method, params }) {
        if (method === "eth_accounts") return [account.address];
        if (method === "eth_chainId") return `0x${chainId.toString(16)}`;
        if (method === "eth_signTypedData_v4") {
          if (decline) throw Object.assign(new Error("User rejected"), { code: 4001 });
          const data = JSON.parse(params[1]);
          delete data.types.EIP712Domain;
          return signer.signTypedData(data);
        }
        throw new Error(method);
      },
    },
  };
}

/** Hyperliquid's testnet as `fetch` sees it: every request kept, each answered by `answer`. */
function venue(answer = () => ({ status: "ok", response: { type: "default" } })) {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url: String(url), body });
    return new Response(JSON.stringify(answer(body, sent.length)), { status: 200 });
  };
  return sent;
}

test("the RXN key: sealed here, approved by the wallet on Hyperliquid's testnet as «RXN» for the days chosen", async () => {
  const sent = venue();
  const me = wallet();
  const where = home();
  const outcome = await approveKey({ provider: me.provider, owner: me.address, days: 3, home: where, now: NOW });
  assert.equal(outcome.ok, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://api.hyperliquid-testnet.xyz/exchange");
  const { action, nonce, signature } = sent[0].body;
  assert.equal(action.type, "approveAgent");
  assert.equal(action.hyperliquidChain, "Testnet");
  assert.equal(action.signatureChainId, "0x66eee", "signed on the chain the wallet is on");
  assert.equal(action.agentName, `RXN valid_until ${NOW + 3 * DAY}`);
  assert.equal(action.agentAddress, outcome.value.address);
  assert.equal(nonce, action.nonce);
  assert.equal(await recoverUserSigner("approveAgent", action, signature), me.address.toLowerCase(), "the account's own wallet signed it");
  const sealed = await openAgent(where.vault, me.address);
  assert.equal(sealed.address, outcome.value.address, "and the key it approved is the one this browser keeps");
  assert.equal(HL.chain, "Testnet");
});

test("a declined or refused approval leaves no key behind; a wallet that signs as a contract is never sent", async () => {
  const declined = wallet({ decline: true });
  let where = home();
  let sent = venue();
  assert.deepEqual(await approveKey({ provider: declined.provider, owner: declined.address, days: 1, home: where }), { ok: false, reason: "DECLINED" });
  assert.equal(sent.length, 0);
  assert.equal(await openAgent(where.vault, declined.address), null);

  const me = wallet();
  where = home();
  sent = venue(() => ({ status: "err", response: "Must deposit before performing actions. User: 0x…" }));
  const refused = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where });
  assert.deepEqual(refused, { ok: false, reason: "REFUSED", detail: "Must deposit before performing actions. User: 0x…" });
  assert.equal(await openAgent(where.vault, me.address), null);

  const contract = wallet({ signAs: generatePrivateKey() });
  where = home();
  sent = venue();
  assert.deepEqual(await approveKey({ provider: contract.provider, owner: contract.address, days: 1, home: where }), { ok: false, reason: "CONTRACT_SIGNER" });
  assert.equal(sent.length, 0);
});

test("«Renew»: a working key is replaced only once Hyperliquid took the new one — declined or refused, it stays sealed and trades on", async () => {
  const me = wallet();
  const where = home();
  const now = async () => undefined;
  venue();
  const first = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where, now: NOW, wait: now });
  assert.equal(first.ok, true);
  const sealed = async () => (await openAgent(where.vault, me.address))?.address ?? null;

  /* The wallet declines: nothing is sent, and the working key is the one this browser keeps. */
  const declining = { async request(ask) {
    if (ask.method === "eth_signTypedData_v4") throw Object.assign(new Error("User rejected"), { code: 4001 });
    return me.provider.request(ask);
  } };
  let sent = venue();
  assert.deepEqual(await approveKey({ provider: declining, owner: me.address, days: 7, keep: first.value, home: where, wait: now }), { ok: false, reason: "DECLINED" });
  assert.equal(sent.length, 0);
  assert.equal(await sealed(), first.value.address);

  /* Hyperliquid refuses: the working key is sealed back as it was. */
  sent = venue(() => ({ status: "err", response: "User has pending agent removal" }));
  assert.equal((await approveKey({ provider: me.provider, owner: me.address, days: 7, keep: first.value, home: where, wait: now })).reason, "REFUSED");
  assert.equal(sent.length, 1);
  assert.equal(await sealed(), first.value.address);

  /* Another wallet's key is never put back for this one: the vault is left empty instead. */
  const stranger = { ...first.value, owner: "0x9999999999999999999999999999999999999999" };
  sent = venue(() => ({ status: "err", response: "refused" }));
  await approveKey({ provider: me.provider, owner: me.address, days: 7, keep: stranger, home: where, wait: now });
  assert.equal(await sealed(), null);

  /* Taken: the new key for seven days, the one this browser keeps from now on. */
  sent = venue();
  const at = NOW + DAY / 2;
  const renewed = await approveKey({ provider: me.provider, owner: me.address, days: 7, keep: first.value, home: where, now: at, wait: now });
  assert.equal(renewed.ok, true);
  assert.equal(sent[0].body.action.agentName, `RXN valid_until ${at + 7 * DAY}`);
  assert.notEqual(renewed.value.address, first.value.address);
  assert.equal(await sealed(), renewed.value.address);
});

test("RXN's builder: a ceiling of 0.05 % for the builder address, on testnet — the engine's own", async () => {
  const sent = venue();
  const me = wallet({ chainId: 1 });
  assert.equal((await approveBuilder({ provider: me.provider, owner: me.address, builder: BUILDER })).ok, true);
  const { action, signature } = sent[0].body;
  assert.deepEqual(
    { type: action.type, hyperliquidChain: action.hyperliquidChain, signatureChainId: action.signatureChainId, maxFeeRate: action.maxFeeRate, builder: action.builder },
    { type: "approveBuilderFee", hyperliquidChain: "Testnet", signatureChainId: "0x1", maxFeeRate: "0.05%", builder: BUILDER.toLowerCase() },
  );
  assert.equal(await recoverUserSigner("approveBuilderFee", action, signature), me.address.toLowerCase());
});

test("«Turn off»: the wallet approves, as «RXN», a key nobody keeps for two minutes, and this browser forgets its own", async () => {
  let sent = venue();
  const me = wallet();
  const where = home();
  const on = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where, now: NOW });
  sent = venue();
  assert.equal((await turnOff({ provider: me.provider, owner: me.address, home: where, now: NOW })).ok, true);
  const { action } = sent[0].body;
  assert.equal(action.type, "approveAgent");
  assert.equal(action.agentName, `RXN valid_until ${NOW + OFF_KEY_MS}`);
  assert.notEqual(action.agentAddress, on.value.address);
  assert.equal(await openAgent(where.vault, me.address), null);
});

test("«Turn off» declined or refused: the key stays, here and on Hyperliquid — the page never says off while it trades", async () => {
  venue();
  const me = wallet();
  const where = home();
  const on = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where, wait: async () => undefined });
  const declining = { request: async (args) => (args.method === "eth_signTypedData_v4" ? Promise.reject(Object.assign(new Error("no"), { code: 4001 })) : me.provider.request(args)) };
  assert.deepEqual(await turnOff({ provider: declining, owner: me.address, home: where, wait: async () => undefined }), { ok: false, reason: "DECLINED" });
  assert.equal((await openAgent(where.vault, me.address))?.address, on.value.address);
  venue(() => ({ status: "err", response: "User has pending agent removal" }));
  assert.equal((await turnOff({ provider: me.provider, owner: me.address, home: where, wait: async () => undefined })).ok, false);
  assert.equal((await openAgent(where.vault, me.address))?.address, on.value.address);
});

test("Hyperliquid takes one key change at a time: the next waits out fifteen seconds from this browser's last, before the wallet is asked", async () => {
  const me = wallet();
  const where = home();
  venue();
  const waits = [];
  let heard = 0;
  const wait = async (ms) => void waits.push(ms);
  await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where, wait, onWait: () => (heard += 1) });
  assert.deepEqual(waits, [], "a first change waits for nothing");
  const sent = venue();
  assert.equal((await turnOff({ provider: me.provider, owner: me.address, home: where, wait, onWait: () => (heard += 1) })).ok, true);
  assert.equal(waits.length, 1);
  assert.ok(waits[0] > KEY_SETTLE_MS - 2_000 && waits[0] <= KEY_SETTLE_MS, `waited ${waits[0]} ms`);
  assert.equal(heard, 1, "the page hears that it waits, to say so");
  assert.equal(sent.length, 1);
  // Another account of the same browser has its own clock.
  const other = wallet();
  venue();
  await approveKey({ provider: other.provider, owner: other.address, days: 1, home: where, wait });
  assert.equal(waits.length, 1);
});

test("a key change made elsewhere a moment ago: Hyperliquid's refusal is said plainly, and the key is not kept", async () => {
  const me = wallet();
  const where = home();
  venue(() => ({ status: "err", response: "User has pending agent removal" }));
  const outcome = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where });
  assert.deepEqual(outcome, { ok: false, reason: "REFUSED", detail: "User has pending agent removal" });
  assert.equal(await openAgent(where.vault, me.address), null);
  const { refusalWords } = await import("./words.ts");
  assert.equal(refusalWords(outcome.reason, outcome.detail), "Hyperliquid is still settling the last key change. Try again in a moment.");
});

test("an order through the trade tools: the market's isolated leverage, then one market order with RXN's builder at 2 bps — signed by the RXN key for testnet, with Hyperliquid's expiry", async () => {
  const me = wallet();
  const where = home();
  venue();
  const { value: agent } = await approveKey({ provider: me.provider, owner: me.address, days: 1, home: where });
  const sent = venue((body) =>
    body.action.type === "order" ? { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.0002", avgPx: "100000", oid: 7 } }] } } } : { status: "ok", response: { type: "default" } },
  );
  const market = { asset: 3, coin: "BTC", szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: 100_000, mid: 100_000, oracle: 100_000, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125 };
  const account = { accountValue: 5, withdrawable: 5, positions: [], crossValue: 5, crossMaintenance: 0 };
  const book = { bids: [{ price: 99_999, size: 1 }], asks: [{ price: 100_001, size: 1 }] };
  const tools = createTradeTools({
    io: venueIo(agent, where),
    builder: () => ({ address: BUILDER.toLowerCase(), approvedTenths: 50 }),
    reads: { markets: async () => [market], account: async () => account, book: async () => book },
  });
  tools.engine.observeVenueTime(Date.now());
  const done = await tools.placeOrder({ coin: "BTC", side: "long", type: "market", size: { margin: 4 }, leverage: 5, margin: "isolated" });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(done.quote.ticket.size, "0.00019");
  assert.ok(Math.abs(done.quote.ticket.ryntraFee - 0.00019 * 100_000 * 0.0002) < 1e-12, "RXN's fee is 2 bps of the notional");
  assert.deepEqual(sent.map((item) => item.body.action.type), ["updateLeverage", "order"]);
  assert.deepEqual(sent[0].body.action, { type: "updateLeverage", asset: 3, isCross: false, leverage: 5 });
  const order = sent[1].body.action;
  assert.equal(order.grouping, "na");
  assert.deepEqual(order.builder, { b: BUILDER.toLowerCase(), f: 20 });
  assert.deepEqual(order.orders.map(({ c, ...rest }) => rest), [{ a: 3, b: true, p: "102000", s: "0.00019", r: false, t: { limit: { tif: "Ioc" } } }]);
  assert.match(order.orders[0].c, /^0x[0-9a-f]{30}00$/, "the order carries its operation id");
  for (const { url, body } of sent) {
    assert.equal(url, "https://api.hyperliquid-testnet.xyz/exchange");
    assert.equal(body.vaultAddress, null);
    assert.ok(body.expiresAfter > Date.now(), "Hyperliquid refuses it late rather than doing it late");
    assert.equal(await recoverL1Signer(body.action, body.nonce, body.signature, "Testnet", body.expiresAfter), agent.address, "the RXN key signed it, for testnet");
  }
  assert.ok(sent[1].body.nonce > sent[0].body.nonce);

  const closing = venue(() => ({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.0002", avgPx: "100100", oid: 8 } }] } } }));
  const held = { ...account, positions: [{ coin: "BTC", size: 0.0002, entry: 100_000, value: 20, pnl: 0, liquidation: null, margin: 4, leverage: { type: "isolated", value: 5 }, roe: 0, fundingPaid: 0 }] };
  const plain = createTradeTools({ io: venueIo(agent, where), reads: { markets: async () => [market], account: async () => held } });
  const closed = await plain.closePosition({ coin: "BTC" });
  assert.equal(closed.ok, true);
  const { c, ...wire } = closing[0].body.action.orders[0];
  assert.deepEqual({ ...closing[0].body.action, orders: [wire] }, { type: "order", orders: [{ a: 3, b: false, p: "92000", s: "0.0002", r: true, t: { limit: { tif: "Ioc" } } }], grouping: "na" }, "reduce-only; without a builder when none may ride");
});
