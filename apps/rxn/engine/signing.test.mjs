import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { packb } from "./msgpack.ts";
import {
  AGENT_ACTIONS,
  actionHash,
  agentActionProblem,
  recoverL1Signer,
  recoverUserSigner,
  signAgentAction,
  signL1Action,
  signUserActionWithKey,
  walletSignature,
  walletTypedDataJson,
} from "./signing.ts";

/* The Python SDK's own test key and vectors (`hyperliquid-python-sdk` master, `tests/signing_test.py`, read 2026-10-09). */
const SDK_KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const big = (hex) => BigInt(hex);
const hex = (bytes) => Buffer.from(bytes).toString("hex");

test("msgpack writes the bytes Python's msgpack 1.2 writes", () => {
  /* Each expected value was written by `msgpack.packb` (Python, msgpack 1.2.1) for the same object. */
  assert.equal(
    hex(packb({ type: "order", orders: [{ a: 4, b: true, p: "1670.1", s: "0.0147", r: false, t: { limit: { tif: "Ioc" } } }], grouping: "na" })),
    "83a474797065a56f72646572a66f72646572739186a16104a162c3a170a6313637302e31a173a6302e30313437a172c2a17481a56c696d697481a3746966a3496f63a867726f7570696e67a26e61",
  );
  assert.equal(hex(packb({ type: "dummy", num: 100000000000 })), "82a474797065a564756d6d79a36e756dcf000000174876e800");
  assert.equal(
    hex(packb({ type: "updateLeverage", asset: 0, isCross: false, leverage: 20 })),
    "84a474797065ae7570646174654c65766572616765a5617373657400a7697343726f7373c2a86c6576657261676514",
  );
  assert.equal(
    hex(packb({ type: "order", orders: [{ a: 110000, b: false, p: "0.00012", s: "123456", r: true, t: { limit: { tif: "Ioc" } } }], grouping: "na", builder: { b: `0x${"ab".repeat(20)}`, f: 50 } })),
    "84a474797065a56f72646572a66f72646572739186a161ce0001adb0a162c2a170a7302e3030303132a173a6313233343536a172c3a17481a56c696d697481a3746966a3496f63a867726f7570696e67a26e61a76275696c64657282a162d92a307861626162616261626162616261626162616261626162616261626162616261626162616261626162a16632",
  );
  assert.equal(
    hex(packb({ k: "x".repeat(40), n: -1, m: -200, z: null, l: Array.from({ length: 17 }, (_, i) => i), big: 2 ** 40, u: 70000, w: 300 })),
    "88a16bd92878787878787878787878787878787878787878787878787878787878787878787878787878787878a16effa16dd1ff38a17ac0a16cdc0011000102030405060708090a0b0c0d0e0f10a3626967cf0000010000000000a175ce00011170a177cd012c",
  );
});

test("msgpack refuses what an action never carries", () => {
  assert.throws(() => packb({ p: 1.5 }), /whole numbers/);
  assert.throws(() => packb({ p: undefined }), /undefined/);
});

test("the phantom agent's hash matches production (SDK vector)", () => {
  const action = { type: "order", orders: [{ a: 4, b: true, p: "1670.1", s: "0.0147", r: false, t: { limit: { tif: "Ioc" } } }], grouping: "na" };
  assert.equal(actionHash(action, 1677777606040), "0x0fcbeda5ae3c4950a548021552a4fea2226858c4453571bf3f24ba017eac2908");
});

test("L1 signatures match the SDK on mainnet and testnet", async () => {
  const dummy = { type: "dummy", num: 100000000000 };
  const main = await signL1Action(SDK_KEY, dummy, 0, "Mainnet");
  assert.equal(big(main.r), big("0x53749d5b30552aeb2fca34b530185976545bb22d0b3ce6f62e31be961a59298"));
  assert.equal(big(main.s), big("0x755c40ba9bf05223521753995abb2f73ab3229be8ec921f350cb447e384d8ed8"));
  assert.equal(main.v, 27);
  const testnet = await signL1Action(SDK_KEY, dummy, 0, "Testnet");
  assert.equal(big(testnet.r), big("0x542af61ef1f429707e3c76c5293c80d01f74ef853e34b76efffcb57e574f9510"));
  assert.equal(testnet.v, 28);

  const order = { type: "order", orders: [{ a: 1, b: true, p: "100", s: "100", r: false, t: { limit: { tif: "Gtc" } } }], grouping: "na" };
  const signed = await signL1Action(SDK_KEY, order, 0, "Mainnet");
  assert.equal(big(signed.r), big("0xd65369825a9df5d80099e513cce430311d7d26ddf477f5b3a33d2806b100d78e"));
  assert.equal(big(signed.s), big("0x2b54116ff64054968aa237c20ca9ff68000f977c93289157748a3162b6ea940e"));
  assert.equal(signed.v, 28);
  assert.equal(await recoverL1Signer(order, 0, signed), privateKeyToAccount(SDK_KEY).address.toLowerCase());
});

test("a user-signed action matches the SDK (withdraw vector on testnet)", async () => {
  const action = { type: "withdraw3", signatureChainId: "0x66eee", hyperliquidChain: "Testnet", destination: "0x5e9ee1089755c3435139848e47e6635505d5a13a", amount: "1", time: 1687816341423 };
  const signature = await signUserActionWithKey(SDK_KEY, "withdraw", action);
  assert.equal(big(signature.r), big("0x8363524c799e90ce9bc41022f7c39b4e9bdba786e5f9c72b20e43e1462c37cf9"));
  assert.equal(big(signature.s), big("0x58b1411a775938b83e29182e8ef74975f9054c8e97ebf5ec2dc8d51bfc893881"));
  assert.equal(signature.v, 28);
});

test("the trading key signs trading and nothing else", async () => {
  const key = generatePrivateKey();
  assert.deepEqual([...AGENT_ACTIONS], ["order", "cancel", "cancelByCloid", "modify", "batchModify", "updateLeverage", "updateIsolatedMargin", "trailingStop", "twapOrder", "twapCancel"]);
  for (const type of [
    "withdraw3",
    "sendToEvmWithData",
    "usdSend",
    "spotSend",
    "usdClassTransfer",
    "approveAgent",
    "approveBuilderFee",
    "sendAsset",
    "vaultTransfer",
    "subAccountTransfer",
    "subAccountSpotTransfer",
    "createSubAccount",
    "setReferrer",
    "tokenDelegate",
    "agentSetAbstraction",
    "agentEnableDexAbstraction",
    "userSetAbstraction",
    "userDexAbstraction",
    "reserveRequestWeight",
    "scheduleCancel",
    "noop",
    "topUpIsolatedOnlyMargin",
    "convertToMultiSigUser",
    "multiSig",
    "evmUserModify",
    "spotDeploy",
    "perpDeploy",
    "CSignerAction",
    "CValidatorAction",
  ]) {
    await assert.rejects(signAgentAction(key, { type, amount: "1" }, 1), /never signs/);
  }
  /* The account's collateral mode and bought request weight, in the exact shapes the SDK and the docs give them. */
  await assert.rejects(signAgentAction(key, { type: "agentSetAbstraction", abstraction: "u" }, 1), /never signs/);
  await assert.rejects(signAgentAction(key, { type: "reserveRequestWeight", weight: 1000, destination: null }, 1), /never signs/);
  await assert.rejects(signAgentAction(key, { type: "scheduleCancel", time: 1760100005000 }, 1), /never signs/);
  const signed = await signAgentAction(key, { type: "updateLeverage", asset: 0, isCross: false, leverage: 2 }, 1);
  assert.equal(await recoverL1Signer({ type: "updateLeverage", asset: 0, isCross: false, leverage: 2 }, 1, signed), privateKeyToAccount(key).address.toLowerCase());
});

test("a withdrawal signed by the trading key recovers the key, never the account", async () => {
  /* Hyperliquid credits a user-signed action to whoever signed it; the agent's own address holds nothing. */
  const account = generatePrivateKey();
  const agent = generatePrivateKey();
  const action = {
    type: "sendToEvmWithData",
    signatureChainId: "0x13b2",
    hyperliquidChain: "Mainnet",
    token: "USDC",
    amount: "5",
    sourceDex: "",
    destinationRecipient: "0x1111111111111111111111111111111111111111",
    addressEncoding: "hex",
    destinationChainId: 26,
    gasLimit: 200000,
    data: "0x",
    nonce: 1760000000000,
  };
  const byAgent = await signUserActionWithKey(agent, "sendToEvmWithData", action);
  const byAccount = await signUserActionWithKey(account, "sendToEvmWithData", action);
  assert.equal(await recoverUserSigner("sendToEvmWithData", action, byAgent), privateKeyToAccount(agent).address.toLowerCase());
  assert.notEqual(await recoverUserSigner("sendToEvmWithData", action, byAgent), privateKeyToAccount(account).address.toLowerCase());
  assert.equal(await recoverUserSigner("sendToEvmWithData", action, byAccount), privateKeyToAccount(account).address.toLowerCase());
});

test("the wallet's typed data names only the type's fields, on the wallet's chain", () => {
  const action = { type: "approveBuilderFee", signatureChainId: "0x13b2", hyperliquidChain: "Mainnet", maxFeeRate: "0.05%", builder: "0x2222222222222222222222222222222222222222", nonce: 1760000000000 };
  const json = JSON.parse(walletTypedDataJson("approveBuilderFee", action));
  assert.equal(json.domain.chainId, 5042);
  assert.equal(json.domain.name, "HyperliquidSignTransaction");
  assert.deepEqual(Object.keys(json.message), ["hyperliquidChain", "maxFeeRate", "builder", "nonce"]);
  assert.equal(json.message.nonce, "1760000000000");
  assert.equal(json.primaryType, "HyperliquidTransaction:ApproveBuilderFee");
  assert.ok(json.types.EIP712Domain);
});

test("a wallet's v of 0 or 1 is 27 or 28", () => {
  const r = "11".repeat(32);
  const s = "22".repeat(32);
  assert.equal(walletSignature(`0x${r}${s}00`).v, 27);
  assert.equal(walletSignature(`0x${r}${s}1c`).v, 28);
  assert.throws(() => walletSignature("0x1234"), /no signature/);
});

/* Written by `hyperliquid-python-sdk` 0.24.0 itself (msgpack 1.2.3): each action's bytes, its hash and the SDK's
   `sign_l1_action` on mainnet with the SDK's test key — shapes from the SDK's own builders where it has them
   (batchModify, cancelByCloid, updateIsolatedMargin, order wires with triggers), from the exchange endpoint where it
   has none (modify, trailingStop, twapOrder, twapCancel). Read 2026-10-10. */
const SDK = JSON.parse(readFileSync(new URL("./sdk-vectors.json", import.meta.url), "utf8"));

test("every trading action the key signs matches the SDK byte for byte: bytes, hash and signature", async () => {
  assert.equal(SDK.key, SDK_KEY);
  const signer = privateKeyToAccount(SDK_KEY).address.toLowerCase();
  const covered = new Set();
  for (const [name, vector] of Object.entries(SDK.vectors)) {
    const { action } = vector;
    covered.add(action.type);
    assert.equal(hex(packb(action)), vector.packed, `${name}: msgpack`);
    assert.equal(actionHash(action, SDK.nonce), vector.hash, `${name}: hash`);
    assert.equal(agentActionProblem(action), null, `${name}: on the list`);
    const signed = await signAgentAction(SDK_KEY, action, SDK.nonce);
    assert.equal(big(signed.r), big(vector.mainnet.r), `${name}: r`);
    assert.equal(big(signed.s), big(vector.mainnet.s), `${name}: s`);
    assert.equal(signed.v, vector.mainnet.v, `${name}: v`);
    assert.equal(await recoverL1Signer(action, SDK.nonce, signed), signer);
    if (vector.mainnetExpires) {
      assert.equal(actionHash(action, SDK.nonce, null, SDK.expiresAfter), vector.hashExpires, `${name}: hash with expiresAfter`);
      const expiring = await signAgentAction(SDK_KEY, action, SDK.nonce, "Mainnet", SDK.expiresAfter);
      assert.equal(big(expiring.r), big(vector.mainnetExpires.r), `${name}: r with expiresAfter`);
      assert.equal(big(expiring.s), big(vector.mainnetExpires.s), `${name}: s with expiresAfter`);
      assert.equal(expiring.v, vector.mainnetExpires.v);
      assert.equal(await recoverL1Signer(action, SDK.nonce, expiring, "Mainnet", SDK.expiresAfter), signer);
    }
  }
  /* Every action on the list has the SDK's vector. */
  assert.deepEqual([...covered].sort(), [...AGENT_ACTIONS].sort());
});

test("a trading action carries only its own fields, in its own order — anything more is never signed", async () => {
  const key = generatePrivateKey();
  const ok = { type: "updateLeverage", asset: 0, isCross: false, leverage: 2 };
  assert.equal(agentActionProblem(ok), null);
  for (const action of [
    { asset: 0, type: "updateLeverage", isCross: false, leverage: 2 },
    { type: "updateLeverage", isCross: false, asset: 0, leverage: 2 },
    { type: "updateLeverage", asset: 0, isCross: false },
    { ...ok, destination: "0x1111111111111111111111111111111111111111" },
    { type: "order", orders: [], grouping: "na", vaultAddress: "0x1111111111111111111111111111111111111111" },
    { type: "cancel", cancels: [{ a: 0, o: 1 }], f: false },
    { type: "modify", oid: 1, order: {}, a: false },
    { type: "twapOrder", twap: {}, amount: "1" },
    { type: "updateIsolatedMargin", asset: 0, isBuy: true, ntli: 1, user: "0x1111111111111111111111111111111111111111" },
  ]) {
    assert.notEqual(agentActionProblem(action), null, JSON.stringify(action));
    await assert.rejects(signAgentAction(key, action, 1));
  }
  assert.equal(agentActionProblem({ type: "cancel", cancels: [{ a: 0, o: 1 }], f: true }), null);
  assert.equal(agentActionProblem({ type: "batchModify", modifies: [], a: true }), null);
  assert.equal(agentActionProblem({ type: "order", orders: [], grouping: "na", builder: { b: `0x${"ab".repeat(20)}`, f: 1 } }), null);
});

test("an order's sub-builders are signed only as the engine wrote them, under the build's ceiling", async () => {
  const { withSubBuilders } = await import("./sub-builders.ts");
  const key = generatePrivateKey();
  /* Every address here is made up. */
  const builder = { b: `0x${"ab".repeat(20)}`, f: 10 };
  const bare = { type: "order", orders: [], grouping: "na", builder };
  const list = [{ b: `0x${"a1".repeat(20)}`, s: 2_000 }];
  const ceiling = 5_000;
  const written = withSubBuilders(bare, list, ceiling);
  assert.equal(agentActionProblem(written, { subBuilderCeiling: ceiling }), null, "the engine's own list under the ceiling it was written under");
  await signAgentAction(key, written, 1, "Mainnet", null, { subBuilderCeiling: ceiling });

  /* A build that sets no ceiling signs no `s` — the default of every signer that does not say otherwise. */
  for (const options of [undefined, {}, { subBuilderCeiling: null }]) {
    assert.match(agentActionProblem(written, options), /no order name sub-builders/);
    await assert.rejects(signAgentAction(key, written, 1, "Mainnet", null, options));
  }
  /* The same list, well formed, written by any other code: never signed. */
  const forged = { ...bare, builder: { ...builder, s: list } };
  assert.match(agentActionProblem(forged, { subBuilderCeiling: ceiling }), /only as the engine writes them/);
  await assert.rejects(signAgentAction(key, forged, 1, "Mainnet", null, { subBuilderCeiling: ceiling }));
  /* A copy of the engine's own order is another object: a script cannot carry a list over from one. */
  assert.notEqual(agentActionProblem({ ...written, builder: { ...written.builder } }, { subBuilderCeiling: ceiling }), null);
  assert.notEqual(agentActionProblem(structuredClone(written), { subBuilderCeiling: ceiling }), null);
  /* What the engine wrote cannot be changed afterwards. */
  assert.throws(() => written.builder.s.push({ b: `0x${"b2".repeat(20)}`, s: 90_000 }));
  assert.throws(() => { written.builder.s[0].s = 90_000; });
  /* A ceiling lowered since: the list is held to the build's, not to the one it was written under. */
  assert.match(agentActionProblem(written, { subBuilderCeiling: 1_000 }), /ceiling/);

  /* The builder itself is its address and fee, in that order, and nothing else. */
  for (const bad of [{ f: 10, b: builder.b }, { ...builder, x: 1 }, { b: "0x1", f: 10 }, { b: builder.b, f: -1 }, { b: builder.b, f: 1.5 }, { b: builder.b }, [builder.b, 10], null, "rxn"]) {
    assert.notEqual(agentActionProblem({ ...bare, builder: bad }), null, JSON.stringify(bad));
  }
  assert.equal(agentActionProblem({ ...bare, builder: { b: builder.b, f: 0 } }), null, "a fee of 0 still carries RXN's mark");
});
