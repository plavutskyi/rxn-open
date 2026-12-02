import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { userSignedTypedData, walletSignature } from "./signing.ts";
import { SEND_ASSET_FIELDS, SEND_ASSET_TYPE } from "./dex-money.ts";
import { ACTIVATION_USDC, activationShort, advisedDeposit, FEE_IN_ROOM, feeSale, recoverUnitSendSigner, SPOT_ORDER_MIN_USD, stepOf, unitArrives, unitDust, unitOutProblem, unitSendAction, unitSendNonce, unitSendTypedData, unitSendTypedDataJson, unitsFrom, unitsOf, unitsText } from "./unit-money.ts";

/** USOL on Hyperliquid: 8 places on the wire (spotMeta, 16.11.2026), its id the token's. */
const USOL = "USOL:0x49b67c39f5566535de22b29b0e51e685";
const DEC = 8;
/** Unit's figures for Solana on 16.11.2026: the minimum both ways, its fee in, its fee back. */
const MIN = 0.12;
const FEE_IN = 0.017519493;
const FEE_OUT = 0.000008;

test("amounts are whole units of the token's places — typed, written by Hyperliquid, put on the wire", () => {
  assert.equal(unitsOf("0.12", DEC), 12_000_000n);
  assert.equal(unitsOf("0,5", DEC), 50_000_000n);
  assert.equal(unitsOf(".1", DEC), 10_000_000n);
  assert.equal(unitsOf("1.", DEC), 100_000_000n);
  assert.equal(unitsOf("0.11237339", DEC), 11_237_339n);
  for (const bad of ["", ".", "abc", "-1", "1e3", "0.123456789", "1.2.3"]) assert.equal(unitsOf(bad, DEC), null, bad);
  assert.equal(unitsText(11_237_339n, DEC), "0.11237339");
  assert.equal(unitsText(12_000_000n, DEC), "0.12");
  assert.equal(unitsText(100_000_000n, DEC), "1");
  assert.equal(unitsText(0n, DEC), "0");
  assert.equal(unitsFrom("0.11237339", DEC), 11_237_339n, "Hyperliquid's balance, exactly");
  assert.equal(unitsFrom("0.123456789", DEC), 12_345_678n, "cut down to the wire's places, never up");
  assert.equal(unitsFrom(0.12, DEC), 12_000_000n, "Unit's minimum as a number");
  assert.equal(unitsFrom(FEE_OUT, DEC), 800n);
  for (const bad of [null, undefined, "x", -1, Number.NaN, "1e3"]) assert.equal(unitsFrom(bad, DEC), null, String(bad));
  // Numbers as Hyperliquid's balances arrive (`Number()`): cut down, never rounded up; exponents read as decimals.
  assert.equal(unitsFrom(0.6, 0), 0n, "0.6 of a whole-unit token is 0, not 1");
  assert.equal(unitsFrom(0.999999999, DEC), 99_999_999n);
  assert.equal(unitsFrom(8e-7, DEC), 80n);
  assert.equal(unitsFrom(0.11237339, DEC), 11_237_339n);
  // Trailing zeros past the token's places are only zeros.
  assert.equal(unitsOf("0.1200000000", DEC), 12_000_000n);
  assert.equal(unitsOf("0.120000001", DEC), null, "a ninth place that is not zero");
});

test("the least worth sending: what arrives can go back and be sold — the 0.13 SOL that got stuck would be refused", () => {
  const atNow = advisedDeposit({ min: MIN, feeIn: FEE_IN, feeOut: FEE_OUT, price: 72.24, step: 0.01 });
  assert.deepEqual(atNow, { min: 0.17, by: "sell" }, "at $72.24 the $10 sale sets it");
  // What arrives from the advice, even with Unit's fee a quarter higher than read, can do both.
  const arrives = atNow.min - FEE_IN * FEE_IN_ROOM;
  assert.ok(arrives >= MIN + FEE_OUT, "able to go back");
  assert.ok(arrives * 72.24 >= SPOT_ORDER_MIN_USD, "able to be sold");
  // The deposit seen on 15.11.2026: 0.13 SOL arrived as 0.1124 USOL — under both.
  assert.ok(0.13 < atNow.min);
  const dear = advisedDeposit({ min: MIN, feeIn: FEE_IN, feeOut: FEE_OUT, price: 200, step: 0.01 });
  assert.deepEqual(dear, { min: 0.15, by: "back" }, "at $200 the way back sets it");
  assert.deepEqual(advisedDeposit({ min: MIN, feeIn: null, feeOut: FEE_OUT, price: 72.24, step: 0.01 }), { min: MIN, by: "unit" }, "the fee in not known: Unit's minimum, and the page says so");
  assert.deepEqual(advisedDeposit({ min: MIN, feeIn: FEE_IN, feeOut: null, price: null, step: 0.01 }), { min: 0.15, by: "back" }, "no price: the way back alone");
  assert.equal(advisedDeposit({ min: MIN, feeIn: 0, feeOut: 0, price: null, step: 0.01 }).min, MIN, "never under Unit's own minimum");
  assert.equal(advisedDeposit({ min: 0.0003, feeIn: 0.00002, feeOut: 0.00001, price: 65_000, step: 0.0001 }).min, 0.0004, "Bitcoin: the way back and the fee, rounded up to its step");
  assert.equal(advisedDeposit({ min: MIN, feeIn: FEE_IN, feeOut: FEE_OUT, price: 0, step: 0.01 }).by, "back", "a price of nothing counts no sale");
});

test("the way back: from Unit's minimum to all that is free on spot; what arrives is the amount less Unit's fee", () => {
  const free = 11_237_339n;
  const min = unitsFrom(MIN, DEC);
  assert.equal(unitOutProblem(11_237_339n, { free, min }), "minimum", "the 0.1124 USOL that arrived: under Unit's minimum");
  const more = 20_000_000n;
  assert.equal(unitOutProblem(12_000_000n, { free: more, min }), null);
  assert.equal(unitOutProblem(20_000_000n, { free: more, min }), null, "all of it");
  assert.equal(unitOutProblem(20_000_001n, { free: more, min }), "balance");
  assert.equal(unitArrives(12_000_000n, 800n), 11_999_200n);
  assert.equal(unitArrives(500n, 800n), 0n, "never below nothing");
});

test("the transfer to Unit by the account's mode: spotSend from a standard account, sendAsset from spot for a unified one — the wallet's own signature", async () => {
  const destination = "0x0a9B627437D42Aac341d421EF6577094634e9FFe"; // Unit's live withdrawal address for a neutral Solana address (`lib/deposit/fixtures/unit-gen-withdraw.json`)
  const input = { destination, token: USOL, units: 12_000_000n, decimals: DEC, signatureChainId: 42161, nonce: 1_794_780_000_000, chain: "Mainnet" };
  const spot = unitSendAction({ ...input, merged: false });
  assert.deepEqual(spot, { type: "spotSend", signatureChainId: "0xa4b1", hyperliquidChain: "Mainnet", destination: destination.toLowerCase(), token: USOL, amount: "0.12", time: 1_794_780_000_000 });
  const merged = unitSendAction({ ...input, merged: true });
  assert.deepEqual(merged, { type: "sendAsset", signatureChainId: "0xa4b1", hyperliquidChain: "Mainnet", destination: destination.toLowerCase(), token: USOL, amount: "0.12", sourceDex: "spot", destinationDex: "spot", fromSubAccount: "", nonce: 1_794_780_000_000 });
  assert.equal(unitSendNonce(spot), 1_794_780_000_000);
  assert.equal(unitSendNonce(merged), 1_794_780_000_000);
  // Hyperliquid's own field order (its SDKs): SpotSend's five; SendAsset's eight, as the moves between balances sign them.
  const spotData = unitSendTypedData(spot);
  assert.equal(spotData.primaryType, "HyperliquidTransaction:SpotSend");
  assert.deepEqual(spotData.types["HyperliquidTransaction:SpotSend"].map((f) => f.name), ["hyperliquidChain", "destination", "token", "amount", "time"]);
  const assetData = unitSendTypedData(merged);
  assert.equal(assetData.primaryType, SEND_ASSET_TYPE);
  assert.deepEqual(assetData.types[SEND_ASSET_TYPE], SEND_ASSET_FIELDS.map((f) => ({ ...f })));
  // The signing domain is every user-signed action's: the same as a withdrawal's on the same chain.
  const withdrawal = { type: "withdraw3", signatureChainId: "0xa4b1", hyperliquidChain: "Mainnet", destination, amount: "1", time: 1 };
  assert.deepEqual(spotData.domain, userSignedTypedData("withdraw", withdrawal).domain);
  assert.deepEqual(assetData.domain, spotData.domain);
  // The wallet's JSON: the domain type spelled out, 64-bit numbers as decimal strings.
  for (const action of [spot, merged]) {
    const json = JSON.parse(unitSendTypedDataJson(action));
    assert.deepEqual(json.types.EIP712Domain.map((f) => f.name), ["name", "version", "chainId", "verifyingContract"]);
    assert.equal(json.message[action.type === "spotSend" ? "time" : "nonce"], "1794780000000");
  }
  const key = generatePrivateKey();
  const me = privateKeyToAccount(key).address.toLowerCase();
  for (const action of [spot, merged]) {
    const signature = walletSignature(await privateKeyToAccount(key).signTypedData(unitSendTypedData(action)));
    assert.equal(await recoverUnitSendSigner(action, signature), me, action.type);
    assert.notEqual(await recoverUnitSendSigner({ ...action, amount: "0.13" }, signature), me, `${action.type}: another amount, another signer`);
  }
  for (const bad of [
    { destination: "0xabc" },
    { token: "USOL" },
    { token: "USOL:0x49b6" },
    { units: 0n },
    { units: 5 },
    { decimals: 19 },
    { signatureChainId: 0 },
    { nonce: 0 },
  ]) assert.throws(() => unitSendAction({ ...input, units: 1n, merged: false, ...bad }), JSON.stringify(bad, (_, v) => (typeof v === "bigint" ? String(v) : v)));
});

test("Hyperliquid's activation fee: 1 USDC of the sender's, the first time an address gets anything — short only when known", () => {
  assert.equal(ACTIVATION_USDC, 1);
  assert.equal(activationShort({ fresh: true, usdc: 0 }), true, "the operator's account: USOL only, a new Unit address");
  assert.equal(activationShort({ fresh: true, usdc: 0.99 }), true);
  assert.equal(activationShort({ fresh: true, usdc: 1 }), false);
  assert.equal(activationShort({ fresh: false, usdc: 0 }), false, "an address already open: no fee");
  assert.equal(activationShort({ fresh: null, usdc: 0 }), false, "not read: Hyperliquid decides, the page does not guess");
  assert.equal(activationShort({ fresh: true, usdc: null }), false);
});

test("each asset's advice is rounded to a tenth of its minimum's first place", () => {
  assert.equal(stepOf(0.12), 0.01, "SOL");
  assert.equal(stepOf(0.0003), 0.00001, "BTC");
  assert.equal(stepOf(0.007), 0.0001, "ETH");
  assert.equal(stepOf(1.5), 0.1, "AVAX");
  assert.equal(stepOf(60), 1, "XPL");
  assert.equal(stepOf(5_500), 100, "PUMP");
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(stepOf(bad), 0, String(bad));
});

test("the fee's sale: the least lots worth $10 at the sale's limit, offered only while what stays can still go back", () => {
  const units = (text) => unitsOf(text, DEC);
  const min = units("0.12");
  // At a limit of $66.64 (a $68 middle less 2 %), $10 is 0.151 USOL: 0.150 × 66.64 = 9.996 — under — so one lot more.
  const sale = feeSale({ free: units("0.30"), min, limit: 66.64, szDecimals: 3, decimals: DEC });
  assert.deepEqual(sale, { ok: true, size: "0.151", units: units("0.151") });
  assert.ok(Number(sale.size) * 66.64 >= SPOT_ORDER_MIN_USD, "worth $10 as Hyperliquid weighs it");
  // Exactly enough to sell and still send back 0.12.
  assert.equal(feeSale({ free: units("0.271"), min, limit: 66.64, szDecimals: 3, decimals: DEC }).ok, true);
  // The operator's account today (0.11237339): nothing to sell for the fee — it needs 0.271.
  assert.deepEqual(feeSale({ free: units("0.11237339"), min, limit: 66.64, szDecimals: 3, decimals: DEC }), { ok: false, need: units("0.271") });
  // A dearer token sells fewer lots; a price that divides evenly is not rounded up.
  assert.deepEqual(feeSale({ free: units("1"), min, limit: 100, szDecimals: 3, decimals: DEC }), { ok: true, size: "0.1", units: units("0.1") });
  for (const limit of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(feeSale({ free: units("1"), min, limit, szDecimals: 3, decimals: DEC }), null, String(limit));
  assert.equal(feeSale({ free: units("1"), min, limit: 66.64, szDecimals: 9, decimals: DEC }), null, "a lot finer than the token's places");
});

test("what the account already holds counts: a deposit that only has to bring it over both thresholds is Unit's own minimum", () => {
  const base = { min: MIN, feeIn: FEE_IN, feeOut: FEE_OUT, price: 70, step: 0.01 };
  assert.deepEqual(advisedDeposit(base), { min: 0.17, by: "sell" }, "an empty account: the advice as before");
  // The operator's account: 0.11237339 USOL there — 0.12 sent arrives as ≈ 0.1025, and together they can be sold (0) or go back.
  assert.deepEqual(advisedDeposit({ ...base, held: 0.11237339 }), { min: MIN, by: "unit" });
  assert.deepEqual(advisedDeposit({ ...base, held: 0.02 }), { min: 0.15, by: "sell" }, "a little held: less to send");
  assert.deepEqual(advisedDeposit({ ...base, held: 5 }), { min: MIN, by: "unit" }, "plenty held: Unit's minimum");
  for (const held of [-1, Number.NaN, null]) assert.deepEqual(advisedDeposit({ ...base, held }), { min: 0.17, by: "sell" }, String(held));
});

test("dust: under a lot of the pair and under Unit's minimum — what «Sell for USDC» left is nothing; stuck money is not dust", () => {
  const min = unitsFrom(MIN, DEC);
  const lot = { decimals: DEC, szDecimals: 3, min };
  // 0.00046651 USOL, left by a sale of all of it in lots of 0.001: neither a sale nor the way back can take it.
  assert.equal(unitDust({ ...lot, free: 46_651n }), true);
  assert.equal(unitDust({ ...lot, free: 99_999n }), true, "a hair under one lot");
  // One whole lot or more under the minimum is money that is stuck: the way back says how to reach the minimum.
  assert.equal(unitDust({ ...lot, free: 100_000n }), false, "one lot");
  assert.equal(unitDust({ ...lot, free: 11_237_339n }), false, "0.1124 USOL: stuck, not dust");
  // From the minimum it can go back, whatever the lot.
  assert.equal(unitDust({ ...lot, free: min }), false);
  assert.equal(unitDust({ decimals: DEC, szDecimals: 0, min: 50_000n, free: 60_000n }), false, "over the minimum: it goes back");
  // Nothing is none, not dust; no pair known — nothing is called dust; a lot finer than the token's places — neither.
  assert.equal(unitDust({ ...lot, free: 0n }), false);
  assert.equal(unitDust({ ...lot, free: 46_651n, szDecimals: null }), false);
  assert.equal(unitDust({ ...lot, free: 46_651n, szDecimals: 9 }), false);
  assert.equal(unitDust({ ...lot, free: 46_651n, szDecimals: -1 }), false);
});
