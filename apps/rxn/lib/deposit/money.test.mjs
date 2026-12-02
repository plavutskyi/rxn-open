import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeFunctionData, erc20Abi } from "viem";

import { ARBITRUM, BRIDGE_MIN_USDC, bridgeProblem, depositTx, parseLedgerDeposits, usdcUnits } from "./bridge.ts";
import { unitHoldings, unitMid, unitPair } from "./holdings.ts";
import { UNIT_ASSETS } from "./unit.ts";
import { saleAction, saleOutcome, salePlan, spotSellPrice, spotSellSize } from "./sell.ts";
import { discoverSolanaWallets, solanaWalletOf } from "./solana-wallet.ts";
import { agentActionProblem } from "../../engine/signing.ts";

const STAND = "0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7";

test("the bridge: USDC's transfer to Hyperliquid's bridge, from the account's own wallet — never under 5 USDC", () => {
  for (const network of ["mainnet", "testnet"]) {
    const tx = depositTx(network, STAND, 25_500_000n);
    assert.equal(tx.to, ARBITRUM[network].usdc, "to USDC's contract");
    assert.equal(tx.value, "0x0");
    assert.equal(tx.from.toLowerCase(), STAND);
    const call = decodeFunctionData({ abi: erc20Abi, data: tx.data });
    assert.equal(call.functionName, "transfer");
    assert.deepEqual(call.args, [ARBITRUM[network].bridge, 25_500_000n]);
  }
  assert.equal(ARBITRUM.mainnet.bridge, "0x2Df1c51E09aECF9cacB7bc98cB1742757f163dF7");
  assert.equal(ARBITRUM.mainnet.usdc, "0xaf88d065e77c8cC2239327C5EDb3A432268e5831");
  assert.equal(usdcUnits("5"), 5_000_000n);
  assert.equal(usdcUnits("5.123456"), 5_123_456n);
  assert.equal(usdcUnits("5.1234567"), null);
  assert.equal(usdcUnits("0"), null);
  assert.equal(usdcUnits("1e3"), null);
  assert.equal(bridgeProblem(usdcUnits("4.999999"), null), "min");
  assert.equal(bridgeProblem(usdcUnits(String(BRIDGE_MIN_USDC)), null), null);
  assert.equal(bridgeProblem(usdcUnits("10"), 9_000_000n), "balance");
  assert.equal(bridgeProblem(null, null), "amount");
  assert.throws(() => depositTx("mainnet", STAND, 4_999_999n), /under 5 USDC/, "never built under the minimum, whoever asks");
  assert.equal(depositTx("testnet", STAND, 5_000_000n).chainId, "0x66eee", "the transfer names its chain");
});

test("the ledger's bridge deposits, and nothing else", () => {
  const ledger = [
    { time: 1, hash: "0xa", delta: { type: "deposit", usdc: "25.5" } },
    { time: 2, hash: "0xb", delta: { type: "send", amount: "10" } },
    { time: 3, delta: { type: "deposit", usdc: "x" } },
  ];
  assert.deepEqual(parseLedgerDeposits(ledger), [{ time: 1, usdc: 25.5, hash: "0xa" }]);
  assert.deepEqual(parseLedgerDeposits(null), []);
});

test("a sale's price on spot: 5 significant figures, 8 − szDecimals decimals, never above 2% under the middle", () => {
  assert.equal(spotSellPrice(78_089.5, 5), "76527");
  assert.equal(spotSellPrice(95.6345, 3), "93.721");
  assert.equal(spotSellPrice(1_249.55, 4), "1224.5");
  assert.equal(spotSellPrice(0.00000295, 0), "0.00000289", "a millionth of a dollar keeps its own price");
  assert.equal(spotSellPrice(250_000, 5), "245000");
  assert.equal(spotSellPrice(0, 2), null);
  for (const [mid, sz] of [[78_089.5, 5], [95.6345, 3], [0.00000295, 0], [0.12138, 1]]) {
    const price = Number(spotSellPrice(mid, sz));
    assert.ok(price <= mid * 0.98 + 1e-12 && price > mid * 0.97, `${mid}`);
  }
  assert.equal(spotSellSize(0.0012345678, 5), "0.00123");
  assert.equal(spotSellSize(3, 0), "3");
  assert.equal(spotSellSize(0.000001, 5), null);
});

test("a sale's plan: all that is free, at least $10, a price — and its action carries no builder (no RXN fee)", () => {
  const pair = { asset: 10_142, coin: "@142", base: "UBTC", szDecimals: 5 };
  assert.deepEqual(salePlan(pair, 0.0001, 78_000), { ok: false, problem: "minimum" });
  assert.deepEqual(salePlan(pair, 0.00013, 78_000), { ok: false, problem: "minimum" }, "$10.14 at the middle, under $10 at the limit");
  assert.deepEqual(salePlan(pair, 0, 78_000), { ok: false, problem: "none" });
  assert.deepEqual(salePlan(pair, 0.01, null), { ok: false, problem: "price" });
  const plan = salePlan(pair, 0.0012399, 78_089.5);
  assert.equal(plan.ok, true);
  assert.equal(plan.size, "0.00123");
  const action = saleAction(pair, plan);
  assert.deepEqual(action, { type: "order", orders: [{ a: 10_142, b: false, p: "76527", s: "0.00123", r: false, t: { limit: { tif: "Ioc" } } }], grouping: "na" });
  assert.ok(!("builder" in action), "no fee on a deposit");
  assert.equal(agentActionProblem(action), null, "the RXN key signs it as any order");
  assert.deepEqual(saleOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { oid: 1, totalSz: "0.00123", avgPx: "78010" } }] } } }, plan), { kind: "sold", size: 0.00123, averagePrice: 78_010, usdc: 0.00123 * 78_010, all: true });
  assert.equal(saleOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { oid: 1, totalSz: "0.001", avgPx: "78010" } }] } } }, plan).all, false);
  assert.deepEqual(saleOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ error: "Order could not immediately match against any resting orders. asset=11137" }] } } }, plan), { kind: "unmatched" }, "no buyer within the limit — said in plain words");
  assert.equal(saleOutcome({ status: "err", response: "User or API Wallet does not exist." }, plan).kind, "refused");
});

test("what arrived through Unit: known by token id, its USDC pair, the largest first", () => {
  const meta = {
    tokens: [
      { index: 0, name: "USDC", szDecimals: 8, weiDecimals: 8, canonical: true, tokenId: "0x6d1e7cde53ba9467b783cb7c530ce054", evmContract: null, fullName: null },
      { index: 197, name: "UBTC", szDecimals: 5, weiDecimals: 10, canonical: false, tokenId: "0x8f254b963e8468305d409b33aa137c67", evmContract: null, fullName: "Unit Bitcoin" },
      { index: 254, name: "USOL", szDecimals: 3, weiDecimals: 8, canonical: false, tokenId: "0x49b67c39f5566535de22b29b0e51e685", evmContract: null, fullName: "Unit Solana" },
      { index: 900, name: "UBTC", szDecimals: 5, weiDecimals: 10, canonical: false, tokenId: "0xfeedfeedfeedfeedfeedfeedfeedfeed", evmContract: null, fullName: "Not Unit" },
    ],
    markets: [
      { asset: 10_142, index: 142, coin: "@142", base: "UBTC", quote: "USDC", pair: "UBTC/USDC", baseToken: 197, quoteToken: 0, szDecimals: 5, canonical: false, mark: 78_000, mid: 78_000, change24h: 0, volume24h: 1e7, circulatingSupply: null },
      { asset: 10_156, index: 156, coin: "@156", base: "USOL", quote: "USDC", pair: "USOL/USDC", baseToken: 254, quoteToken: 0, szDecimals: 3, canonical: false, mark: 95, mid: 95, change24h: 0, volume24h: 1e6, circulatingSupply: null },
    ],
  };
  const balances = new Map([
    [0, { token: 0, coin: "USDC", total: 50, hold: 0 }],
    [197, { token: 197, coin: "UBTC", total: 0.001, hold: 0.0002 }],
    [254, { token: 254, coin: "USOL", total: 2, hold: 0 }],
    [900, { token: 900, coin: "UBTC", total: 5, hold: 0 }],
  ]);
  const held = unitHoldings("mainnet", { balances, available: new Map() }, meta);
  assert.deepEqual(held.map((h) => [h.coin, h.free, h.pair?.coin]), [["USOL", 2, "@156"], ["UBTC", 0.0008, "@142"]], "a look-alike token by name is not Unit's");

  // The pair a sale of USOL goes on — and its middle — for the way back's fee: by token id, from the same meta.
  const sol = UNIT_ASSETS.find((x) => x.asset === "sol");
  assert.deepEqual(unitPair("mainnet", meta, sol), { pair: { asset: 10_156, coin: "@156", base: "USOL", szDecimals: 3 }, mid: 95 });
  assert.equal(unitMid("mainnet", meta, sol), 95);
  assert.equal(unitPair("mainnet", null, sol), null);
  assert.equal(unitPair("mainnet", { ...meta, markets: [] }, sol), null, "no USDC pair listed: nothing to sell on");
});

test("the dust «Sell for USDC» leaves is not a holding: no row, no «Sell» — stuck money under Unit's minimum still is one", () => {
  const meta = {
    tokens: [
      { index: 0, name: "USDC", szDecimals: 8, weiDecimals: 8, canonical: true, tokenId: "0x6d1e7cde53ba9467b783cb7c530ce054", evmContract: null, fullName: null },
      { index: 254, name: "USOL", szDecimals: 3, weiDecimals: 8, canonical: false, tokenId: "0x49b67c39f5566535de22b29b0e51e685", evmContract: null, fullName: "Unit Solana" },
    ],
    markets: [{ asset: 10_156, index: 156, coin: "@156", base: "USOL", quote: "USDC", pair: "USOL/USDC", baseToken: 254, quoteToken: 0, szDecimals: 3, canonical: false, mark: 71.7, mid: 71.7, change24h: 0, volume24h: 1e6, circulatingSupply: null }],
  };
  const held = (total) => unitHoldings("mainnet", { balances: new Map([[254, { token: 254, coin: "USOL", total, hold: 0 }]]), available: new Map() }, meta);
  assert.deepEqual(held(0.00046651), [], "0.00046651 USOL: under a lot of 0.001 and under Unit's 0.12");
  assert.deepEqual(held(0.11237339).map((h) => h.coin), ["USOL"], "0.1124 USOL is stuck, not dust: its row stays");
  assert.deepEqual(held(0.3).map((h) => h.coin), ["USOL"]);
  // No pair listed: nothing is called dust — the row says there is no market.
  assert.deepEqual(unitHoldings("mainnet", { balances: new Map([[254, { token: 254, coin: "USOL", total: 0.00046651, hold: 0 }]]), available: new Map() }, { ...meta, markets: [] }).map((h) => h.pair), [null]);
});

test("Solana wallets of this browser, by the Wallet Standard — only those that sign and send on mainnet", () => {
  const listeners = new Map();
  const win = {
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
    dispatchEvent: (event) => {
      if (event.type === "wallet-standard:app-ready") ready = event.detail;
      return true;
    },
  };
  let ready = null;
  const seen = [];
  const features = { "standard:connect": { connect: async () => ({ accounts: [] }) }, "solana:signAndSendTransaction": { signAndSendTransaction: async () => [] } };
  const stop = discoverSolanaWallets(win, (list) => seen.push(list.map((w) => w.name)));
  ready.register({ name: "Phantom", icon: "data:image/svg+xml;base64,AA", chains: ["solana:mainnet", "solana:devnet"], features, accounts: [] });
  listeners.get("wallet-standard:register-wallet")({ detail: (api) => api.register({ name: "Solflare", icon: "https://evil", chains: ["solana:mainnet"], features, accounts: [] }) });
  ready.register({ name: "DevOnly", icon: "", chains: ["solana:devnet"], features, accounts: [] });
  ready.register({ name: "NoSend", icon: "", chains: ["solana:mainnet"], features: { "standard:connect": features["standard:connect"] }, accounts: [] });
  assert.deepEqual(seen.at(-1), ["Phantom", "Solflare"]);
  assert.equal(solanaWalletOf({ name: "Solflare", icon: "https://evil", chains: ["solana:mainnet"], features, accounts: [] }).icon, null, "a picture only as the wallet sends it");
  stop();
  assert.equal(listeners.size, 0);
});
