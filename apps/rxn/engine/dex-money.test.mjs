import assert from "node:assert/strict";
import { test } from "node:test";

import { recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { BOT_ACTIONS, NEVER } from "./allow.ts";
import { MAIN_DEX, SEND_ASSET_FIELDS, SEND_ASSET_TYPE, SET_ABSTRACTION_FIELDS, SET_ABSTRACTION_TYPE, SPOT, UNIFIED_ACTIONS_A_DAY, moneyStep, moveCapCents, moveProblem, offersOneBalance, oneBalanceAction, sendAssetAction, tokenWire } from "./dex-money.ts";
import { AGENT_ACTIONS, ZERO_ADDRESS, joinSignature, signAgentAction } from "./signing.ts";

const OWNER = "0x2fB0000000000000000000000000000000000001".toLowerCase();
const BUILDER = "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2";
const USDC = "USDC:0x6d1e7cde53ba9467b783cb7c530ce054";
const place = (name, free, value = free, held = false) => ({ place: name, free, value, held });

/* Signed by hyperliquid-python-sdk 0.24.0 (`sign_send_asset_action`, `sign_user_set_abstraction_action`) with its own test key, on mainnet: the wire is the SDK's. */
const SDK = {
  key: "0x0123456789012345678901234567890123456789012345678901234567890123",
  owner: "0x14791697260e4c9a71f18484c9f997b308e59325",
  nonce: 1_791_000_000_000,
  chainId: 421_614,
  sendAsset: { r: "0xc27e5f2f441afc01506fb1371c64bd07784bfd03c2c057b672acece5f0c754d7", s: "0x45d9d3f8869d17b7553cc89d318f099c4379df9238ca53e51cb445561b30fb6c", v: 28 },
  setAbstraction: { r: "0x324891b3b182b6f759a66b3d89300a95d7ad755c2fd57713099ca7464edb40fd", s: "0x544c4e43df3fc5d0be11ea95a2d7d885d307495bc897abf28c04ecfd82351d3d", v: 28 },
};

const typed = (primaryType, fields, action) => ({
  domain: { name: "HyperliquidSignTransaction", version: "1", chainId: Number.parseInt(action.signatureChainId, 16), verifyingContract: ZERO_ADDRESS },
  types: { [primaryType]: fields.map((f) => ({ ...f })) },
  primaryType,
  message: Object.fromEntries(fields.map((f) => [f.name, f.type === "uint64" ? BigInt(action[f.name]) : action[f.name]])),
});

test("a move is the SDK's sendAsset: the same bytes give the SDK's own signature", async () => {
  const action = sendAssetAction({ owner: SDK.owner, from: MAIN_DEX, to: "xyz", token: USDC, cents: 5_641, signatureChainId: SDK.chainId, nonce: SDK.nonce });
  assert.deepEqual(action, { type: "sendAsset", signatureChainId: "0x66eee", hyperliquidChain: "Mainnet", destination: SDK.owner, sourceDex: "", destinationDex: "xyz", token: USDC, amount: "56.41", fromSubAccount: "", nonce: SDK.nonce });
  const data = typed(SEND_ASSET_TYPE, SEND_ASSET_FIELDS, action);
  const signed = await privateKeyToAccount(SDK.key).signTypedData(data);
  assert.equal(signed, joinSignature(SDK.sendAsset), "the SDK's bytes, signed here, are the SDK's signature");
  assert.equal((await recoverTypedDataAddress({ ...data, signature: signed })).toLowerCase(), SDK.owner);
});

test("one balance is the SDK's userSetAbstraction: the same bytes give the SDK's own signature", async () => {
  const action = oneBalanceAction({ owner: SDK.owner, builders: [BUILDER], signatureChainId: SDK.chainId, nonce: SDK.nonce });
  assert.deepEqual(action, { type: "userSetAbstraction", signatureChainId: "0x66eee", hyperliquidChain: "Mainnet", user: SDK.owner, abstraction: "unifiedAccount", nonce: SDK.nonce });
  const data = typed(SET_ABSTRACTION_TYPE, SET_ABSTRACTION_FIELDS, action);
  assert.equal(await privateKeyToAccount(SDK.key).signTypedData(data), joinSignature(SDK.setAbstraction));
});

test("a move goes to the account itself, between two of its balances, of whole cents", () => {
  const good = { owner: OWNER.toUpperCase().replace("0X", "0x"), from: MAIN_DEX, to: "xyz", token: USDC, cents: 150, signatureChainId: 42_161, nonce: 1 };
  assert.equal(sendAssetAction(good).destination, OWNER, "lower-cased, always the account");
  assert.equal(sendAssetAction(good).amount, "1.5");
  assert.equal(sendAssetAction({ ...good, chain: "Testnet" }).hyperliquidChain, "Testnet");
  assert.equal(sendAssetAction({ ...good, from: SPOT, to: "para" }).sourceDex, "spot");
  assert.equal(sendAssetAction({ ...good, from: "xyz", to: MAIN_DEX }).destinationDex, "", "back to the main account");
  assert.throws(() => sendAssetAction({ ...good, from: "xyz" }), /two of the account's balances/);
  assert.throws(() => sendAssetAction({ ...good, to: "XYZ!" }), /two of the account's balances/);
  assert.throws(() => sendAssetAction({ ...good, owner: "0x12" }), /own address/);
  assert.throws(() => sendAssetAction({ ...good, token: "USDC" }), /names its token/);
  assert.throws(() => sendAssetAction({ ...good, cents: 0 }), /some money/);
  assert.throws(() => sendAssetAction({ ...good, cents: 1.5 }), /some money/);
  assert.throws(() => sendAssetAction({ ...good, signatureChainId: 0 }), /on a network/);
  assert.equal(tokenWire("USDC", "0x6d1e7cde53ba9467b783cb7c530ce054"), USDC);
});

test("one balance is never offered to a builder's address, and refused if asked", () => {
  const ask = { owner: OWNER, mode: "standard", exists: true, builders: [BUILDER, null] };
  assert.equal(offersOneBalance(ask), true);
  assert.equal(offersOneBalance({ ...ask, owner: BUILDER }), false, "RXN's builder stays on standard");
  assert.equal(offersOneBalance({ ...ask, owner: BUILDER.toUpperCase().replace("0X", "0x") }), false, "whatever the address's case");
  assert.equal(offersOneBalance({ ...ask, owner: "0xabababababababababababababababababababab", builders: ["0xABABABABABABABABABABABABABABABABABABABAB"] }), false, "the deployment's builder too");
  assert.equal(offersOneBalance({ ...ask, mode: "unified" }), false, "already one balance");
  assert.equal(offersOneBalance({ ...ask, mode: null }), false, "an unread mode offers nothing");
  assert.equal(offersOneBalance({ ...ask, exists: false }), false, "Hyperliquid takes no action from an account it does not know");
  assert.throws(() => oneBalanceAction({ owner: BUILDER, builders: [BUILDER], signatureChainId: 1, nonce: 1 }), /stays on standard/);
  assert.equal(UNIFIED_ACTIONS_A_DAY, 50_000);
});

test("RXN's keys sign neither: a move and a change of mode are the wallet's alone", async () => {
  const key = "0x0123456789012345678901234567890123456789012345678901234567890123";
  for (const type of ["sendAsset", "agentSendAsset", "userSetAbstraction", "agentSetAbstraction"]) {
    assert.ok(!AGENT_ACTIONS.includes(type), `the trading key has no «${type}»`);
    assert.ok(!BOT_ACTIONS.includes(type), `a bot has no «${type}»`);
    await assert.rejects(signAgentAction(key, { type, amount: "1" }, 1), /never signs/);
  }
  for (const type of ["sendAsset", "agentSendAsset", "agentSetAbstraction"]) assert.ok(NEVER.includes(type), `«${type}» is on a bot's never list`);
  await assert.rejects(signAgentAction(key, sendAssetAction({ owner: OWNER, from: MAIN_DEX, to: "xyz", token: USDC, cents: 100, signatureChainId: 1, nonce: 1 }), 1), /never signs/);
  await assert.rejects(signAgentAction(key, oneBalanceAction({ owner: OWNER, builders: [], signatureChainId: 1, nonce: 1 }), 1), /never signs/);
});

const standard = { mode: "standard", token: 0, short: false, spotRead: true };

test("every market, by its own dex: the money elsewhere is offered, the fullest balance first", () => {
  const places = [place("", 56.41), place("xyz", 0), place("para", 3.2), place(SPOT, 10)];
  for (const to of ["xyz", "io"]) {
    const step = moneyStep({ ...standard, to, places: to === "io" ? [...places, place("io", 0)] : places });
    assert.equal(step.step, "move");
    assert.deepEqual(step.sources.map((p) => p.place), ["", "spot", "para"]);
    assert.equal(step.here.place, to);
  }
  const back = moneyStep({ ...standard, to: "", places: [place("", 0), place("xyz", 50)] });
  assert.equal(back.step, "move", "BTC on $0 with the money on XYZ: the way back is the same step");
  assert.deepEqual(back.sources.map((p) => p.place), ["xyz"]);
});

test("a market whose dex was never read counts as empty: its balance is not guessed", () => {
  const step = moneyStep({ ...standard, to: "xyz", places: [place("", 56.41)] });
  assert.equal(step.step, "move");
  assert.deepEqual(step.here, { place: "xyz", free: 0, value: 0, held: false });
});

test("a balance with money says nothing until an order asks for more than it has", () => {
  const places = [place("", 56.41), place("xyz", 5, 5)];
  assert.equal(moneyStep({ ...standard, to: "xyz", places }).step, "none");
  assert.equal(moneyStep({ ...standard, to: "xyz", places, short: true }).step, "move");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [place("", 56.41), place("xyz", 0, 40, true)] }).step, "none", "all its margin in a position: silent until an order asks");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [place("xyz", 5, 5)], short: true }).step, "none", "short with nowhere to bring it from: the order's own word stands");
});

test("zero everywhere is said only once spot was read too", () => {
  const places = [place("", 0), place("xyz", 0)];
  assert.equal(moneyStep({ ...standard, to: "xyz", places }).step, "empty");
  assert.equal(moneyStep({ ...standard, to: "xyz", places, spotRead: false }).step, "none", "a balance not looked at is not an empty one");
  assert.equal(moneyStep({ ...standard, to: "", places }).step, "empty", "Hyperliquid's own perps too");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [place("", 0.004), place("xyz", 0)] }).step, "empty", "less than a cent cannot be moved");
});

test("money held as margin is money: never said as none, whether or not anything can leave", () => {
  const margin = { place: "", free: 0, value: 100, held: true };
  const step = moneyStep({ ...standard, to: "xyz", places: [margin, place("xyz", 0)] });
  assert.equal(step.step, "held", "$100 in margin on the main account is not «no USDC yet»");
  assert.deepEqual(step.holding, [margin]);
  assert.equal(step.here.place, "xyz");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [margin, place("xyz", 0)], spotRead: false }).step, "held", "nothing here waits on spot");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [{ ...margin, free: 12 }, place("xyz", 0)] }).step, "move", "what can leave is still offered");
  assert.deepEqual(moneyStep({ ...standard, to: "xyz", places: [{ place: "para", free: 0, value: 5, held: true }, margin, place("xyz", 0)] }).holding.map((p) => p.place), ["", "para"], "the fullest first");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [margin, { place: "xyz", free: 0, value: 30, held: true }] }).step, "none", "this market's own margin in use: silent until an order asks");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [margin, { place: "xyz", free: 0, value: 30, held: true }], short: true }).step, "none", "the order's own word stands");
  assert.equal(moneyStep({ ...standard, to: "xyz", places: [{ ...margin, value: 0.004 }, place("xyz", 0)] }).step, "empty", "less than a cent is nothing");
});

test("a unified account has nothing to move", () => {
  const unified = { ...standard, mode: "unified" };
  assert.equal(moneyStep({ ...unified, to: "xyz", places: [place("xyz", 56.41)] }).step, "none");
  assert.equal(moneyStep({ ...unified, to: "xyz", places: [place("xyz", 56.41)], short: true }).step, "none", "the order's own word stands");
  assert.equal(moneyStep({ ...unified, to: "xyz", places: [place("xyz", 0)] }).step, "empty");
});

test("what is not read yet is never spoken of", () => {
  const places = [place("", 56.41), place("xyz", 0)];
  assert.equal(moneyStep({ ...standard, to: "xyz", places, mode: null }).step, "none");
  assert.equal(moneyStep({ ...standard, to: "xyz", places, token: null }).step, "none");
});

test("the most a place sends is rounded down to the cent, and more is refused before the wallet", () => {
  assert.equal(moveCapCents(place("", 56.41)), 5_641);
  assert.equal(moveCapCents(place("", 10.00999999)), 1_000, "never a cent more than it holds");
  assert.equal(moveCapCents(place("", -3)), 0);
  assert.equal(moveProblem(null, place("", 56.41)), "amount");
  assert.equal(moveProblem(5_641, place("", 56.41)), null);
  assert.equal(moveProblem(5_642, place("", 56.41)), "balance");
});
