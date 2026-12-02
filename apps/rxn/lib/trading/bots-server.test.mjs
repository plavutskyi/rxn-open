// The wallet's part of 24/7, with a made-up wallet and a made-up server and Hyperliquid: a start's three steps
// (each skipped when not needed), the approval's name and days, a refusal at each step, and «Turn off 24/7» in its order
// — stop, revoke, then the key off on Hyperliquid. Every request's signature is read back as the server reads it.
import assert from "node:assert/strict";
import test from "node:test";

import { recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { serverAgentNameUntil, serverRequestTerms, serverRequestTypedData } from "../../engine/server-bots.ts";
import { actOnServer, startOnServer, turnOffOnServer } from "./bots-server.ts";

const WALLET = privateKeyToAccount(`0x${"42".repeat(32)}`);
const OWNER = WALLET.address.toLowerCase();
const AGENT = "0x1111111111111111111111111111111111111111";
const NOW = 1_763_500_000_000;
const DAY = 86_400_000;
const GRID = { coin: "BTC", side: "long", lower: 89_000, upper: 91_000, lines: 5, spacing: "arithmetic", perOrderUsd: 12, leverage: 2, maxLossUsd: 5 };

/** The wallet: its account, its chain, and typed data signed as `eth_signTypedData_v4` takes it. `decline` — refuses that kind. */
function walletOf(decline = null) {
  const signs = [];
  const provider = {
    request: async ({ method, params }) => {
      if (method === "eth_accounts") return [WALLET.address];
      if (method === "eth_chainId") return "0x66eee";
      if (method === "eth_signTypedData_v4") {
        const { types: { EIP712Domain: _d, ...types }, ...rest } = JSON.parse(params[1]);
        signs.push(rest.primaryType);
        if (decline && rest.primaryType.includes(decline)) throw Object.assign(new Error("declined"), { code: 4001 });
        const message = Object.fromEntries(Object.entries(rest.message).map(([k, v]) => [k, ["nonce", "issuedAt", "expiresAt"].includes(k) && rest.primaryType !== "Request" ? BigInt(v) : k === "issuedAt" || k === "expiresAt" ? BigInt(v) : v]));
        return WALLET.signTypedData({ ...rest, types, message });
      }
      throw new Error(method);
    },
  };
  return { wallet: { provider, owner: WALLET.address }, signs };
}

/** RXN's server and Hyperliquid, made up: the requests the server took (each signature recovered), the approvals sent. */
function worldOf({ key = null, refuse = {}, hl = { status: "ok", response: { type: "default" } } } = {}) {
  const ops = [];
  const sent = [];
  const listed = [];
  let clock = NOW;
  const io = {
    host: "rxn.gg",
    now: () => clock,
    wait: async (ms) => {
      clock += ms;
    },
    local: null,
    agents: async () => listed,
    exchange: async (body) => {
      sent.push(body.action);
      if (hl.status === "ok") listed.push({ name: "RXN 24/7", address: body.action.agentAddress, validUntil: serverAgentNameUntil(body.action.agentName) });
      return hl;
    },
    fetch: async (url, init) => {
      if (!init || init.method !== "POST") return new Response(JSON.stringify({ open: true, beta: true, network: "mainnet", key, bots: [] }), { status: 200 });
      const body = JSON.parse(init.body);
      const r = body.request;
      const signer = await recoverTypedDataAddress({ ...serverRequestTypedData(r), signature: body.signature });
      assert.equal(signer.toLowerCase(), OWNER, "signed by the account's own wallet");
      assert.equal(r.terms, serverRequestTerms(r.op, { grid: body.grid ?? null, close: body.close === true, replace: body.replace === true }), "the words the server writes again");
      assert.equal(r.host, "rxn.gg");
      ops.push(r.op === "stop" ? `stop:${r.bot}:${body.close === true}` : r.op);
      if (refuse[r.op]) return new Response(JSON.stringify({ error: "no", code: refuse[r.op] }), { status: 409 });
      if (r.op === "key") return new Response(JSON.stringify({ agent: AGENT, name: "RXN 24/7", validUntil: null, made: true }), { status: 200 });
      if (r.op === "revoke") return new Response(JSON.stringify({ revoked: true, bots: [] }), { status: 200 });
      return new Response(JSON.stringify({ bot: null }), { status: 200 });
    },
  };
  return { io, ops, sent, listed };
}

const stepsOf = () => {
  const said = [];
  return { said, onStep: (step, state) => said.push(`${step}:${state}`) };
};

test("a start with no key: the server makes it, the wallet approves «RXN 24/7» for the days chosen, then signs the grid", async () => {
  const { wallet, signs } = walletOf();
  const w = worldOf();
  const s = stepsOf();
  const out = await startOnServer(wallet, { grid: GRID, days: 30, read: null, onStep: s.onStep }, w.io);
  assert.equal(out.ok, true);
  assert.deepEqual(s.said, ["key:doing", "key:done", "approve:doing", "approve:done", "start:doing", "start:done"]);
  assert.deepEqual(w.ops, ["key", "start"]);
  assert.equal(w.sent.length, 1);
  assert.equal(w.sent[0].type, "approveAgent");
  assert.equal(w.sent[0].agentAddress, AGENT);
  assert.equal(serverAgentNameUntil(w.sent[0].agentName), NOW + 30 * DAY, "named «RXN 24/7 valid_until …» for 30 days");
  assert.deepEqual(signs, ["Request", "HyperliquidTransaction:ApproveAgent", "Request"]);
});

test("a key approved for days: the start alone — one signature", async () => {
  const { wallet, signs } = walletOf();
  const w = worldOf({ key: { agent: AGENT, validUntil: NOW + 7 * DAY } });
  const s = stepsOf();
  const out = await startOnServer(wallet, { grid: GRID, days: 7, read: null, onStep: s.onStep }, w.io);
  assert.equal(out.ok, true);
  assert.deepEqual(s.said, ["start:doing", "start:done"]);
  assert.deepEqual(w.ops, ["start"]);
  assert.equal(w.sent.length, 0);
  assert.deepEqual(signs, ["Request"]);
});

test("a key made but not approved: no new key — its approval and the start", async () => {
  const { wallet } = walletOf();
  const w = worldOf({ key: { agent: AGENT, validUntil: null } });
  const s = stepsOf();
  assert.equal((await startOnServer(wallet, { grid: GRID, days: 7, read: null, onStep: s.onStep }, w.io)).ok, true);
  assert.deepEqual(w.ops, ["start"]);
  assert.deepEqual(s.said, ["approve:doing", "approve:done", "start:doing", "start:done"]);
});

test("refused at a step: the run ends there, said by its code — nothing after it is asked or sent", async () => {
  const declined = walletOf("ApproveAgent");
  const w1 = worldOf();
  const s1 = stepsOf();
  const out1 = await startOnServer(declined.wallet, { grid: GRID, days: 7, read: null, onStep: s1.onStep }, w1.io);
  assert.deepEqual(out1, { ok: false, said: { code: "DECLINED", words: null } });
  assert.deepEqual(w1.ops, ["key"], "no start after a declined approval");
  assert.equal(w1.sent.length, 0);
  assert.equal(s1.said.at(-1), "approve:failed");

  const full = worldOf({ hl: { status: "err", response: "Too many extra agents for cumulative volume traded. Current limit is 3" } });
  const out2 = await startOnServer(walletOf().wallet, { grid: GRID, days: 7, read: null, onStep: () => {} }, full.io);
  assert.equal(out2.ok, false);
  assert.equal(out2.said.code, "FULL", "every named key taken: said so");
  assert.deepEqual(full.ops, ["key"]);

  const beta = worldOf({ key: { agent: AGENT, validUntil: NOW + 7 * DAY }, refuse: { start: "BETA" } });
  const out3 = await startOnServer(walletOf().wallet, { grid: GRID, days: 7, read: null, onStep: () => {} }, beta.io);
  assert.deepEqual(out3, { ok: false, said: { code: "BETA", words: "no" } });

  // The approval sent, but Hyperliquid never lists it: no start is asked on a guess.
  const silent = worldOf();
  silent.io.agents = async () => [];
  const out4 = await startOnServer(walletOf().wallet, { grid: GRID, days: 7, read: null, onStep: () => {} }, silent.io);
  assert.equal(out4.said.code, "PENDING");
  assert.deepEqual(silent.ops, ["key"]);
});

test("a bot's acts and a change: one signed request each, its words the engine's", async () => {
  const w = worldOf({ key: { agent: AGENT, validUntil: NOW + 7 * DAY } });
  assert.equal((await actOnServer(walletOf().wallet, "a1b2c3", "pause", false, w.io)).ok, true);
  assert.equal((await actOnServer(walletOf().wallet, "a1b2c3", "stop", true, w.io)).ok, true);
  assert.equal((await actOnServer(walletOf().wallet, "a1b2c3", "resume", true, w.io)).ok, true, "a close rides only with a stop");
  const s = stepsOf();
  assert.equal((await startOnServer(walletOf().wallet, { grid: GRID, days: 7, bot: "a1b2c3", read: null, onStep: s.onStep }, w.io)).ok, true);
  assert.deepEqual(w.ops, ["pause", "stop:a1b2c3:true", "resume", "change"]);
  assert.deepEqual(s.said, ["start:doing", "start:done"]);
});

test("«Turn off 24/7»: each live bot stopped first, then the key deleted on the server, then turned off on Hyperliquid", async () => {
  const w = worldOf({ key: { agent: AGENT, validUntil: NOW + 7 * DAY } });
  const s = stepsOf();
  const out = await turnOffOnServer(walletOf().wallet, { bots: ["a1b2c3", "d4e5f6"], close: true, key: true, onStep: s.onStep }, w.io);
  assert.equal(out.ok, true);
  assert.deepEqual(w.ops, ["stop:a1b2c3:true", "stop:d4e5f6:true", "revoke"]);
  assert.equal(w.sent.length, 1, "then the key off on Hyperliquid");
  assert.notEqual(w.sent[0].agentAddress, AGENT, "an address nobody keeps");
  assert.ok(serverAgentNameUntil(w.sent[0].agentName) - NOW <= 120_000, "under the same name, two minutes long");
  assert.deepEqual(s.said, ["stop:doing", "stop:done", "revoke:doing", "revoke:done", "hl:doing", "hl:done"]);

  // A bot that will not stop: the key stays — the server could not take its lines off after.
  const stuck = worldOf({ refuse: { stop: "LEASE" } });
  const s2 = stepsOf();
  const out2 = await turnOffOnServer(walletOf().wallet, { bots: ["a1b2c3"], close: false, key: true, onStep: s2.onStep }, stuck.io);
  assert.equal(out2.ok, false);
  assert.deepEqual(stuck.ops, ["stop:a1b2c3:false"]);
  assert.equal(stuck.sent.length, 0);
  assert.deepEqual(s2.said, ["stop:doing", "stop:failed"]);

  // A bot over meanwhile (`STATE`) is no reason to stop the way out.
  const over = worldOf({ refuse: { stop: "STATE" } });
  assert.equal((await turnOffOnServer(walletOf().wallet, { bots: ["a1b2c3"], close: false, key: true, onStep: () => {} }, over.io)).ok, true);
  assert.deepEqual(over.ops, ["stop:a1b2c3:false", "revoke"]);
});
