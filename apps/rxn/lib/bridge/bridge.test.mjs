import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeFunctionData, encodeFunctionData, parseAbi, recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { evmBalanceBatch, evmBalances, hypercoreBalances, solanaBalances } from "./balances.ts";
import { isBitcoinAddress } from "./btc.ts";
import { chainsOf, FEATURED, isAddressOf, isPublicNode, logoOf, plain, publicChain, SETTLER_NODES, tokensOf } from "./chains.ts";
import { readJupiterRoute } from "./jupiter.ts";
import { askOf, checkQuote, decimalUnits, emptyContext, EVM_DEPOSITORY, EVM_SOLVER, HYPERCORE_DEPOSITORY, NEEDS_CHAIN, parseStatus, quoteRequest, RELAY_PROXIES, SVM_SOLVER, ZEROEX_ALLOWANCE_HOLDER } from "./check.ts";
import { formatUnits, maxText, overPrecise, sendAssetTypedData, statusKey, trimAmount, unitsOf, withdrawUsdc } from "./client.ts";
import { appFeeProblem, appFees, bpsOf, feeBps, feeCap, feeConfig, RELAY_REFERRER, routeKind } from "./fees.ts";
import { historyOf } from "./history.ts";

/** Relay's live chains and quotes on 4.11.2026 (keyless, never signed) for placeholder addresses nobody holds keys to. */
const CHAINS = chainsOf(JSON.parse(readFileSync(new URL("./fixtures/relay-chains.json", import.meta.url), "utf8")));
const { quotes: Q, settlers: SETTLER_LIST } = JSON.parse(readFileSync(new URL("./fixtures/relay-routes.json", import.meta.url), "utf8"));
const clone = (v) => JSON.parse(JSON.stringify(v));
const NO_FEE = feeConfig({});
const FEE_TO = "0x2222222222222222222222222222222222222222";

/** The ask a fixture was quoted for, through RXN's own check of an ask. */
function askFor(name, fees = NO_FEE, overrides = {}) {
  const r = Q[name].request;
  const ask = askOf({ fromChain: r.originChainId, toChain: r.destinationChainId, fromCurrency: r.originCurrency, toCurrency: r.destinationCurrency, amount: r.amount, sender: r.user, recipient: r.recipient, ...overrides }, CHAINS, fees);
  assert.equal(typeof ask, "object", `${name}: ${ask}`);
  return ask;
}
const feesOf = (name) => {
  const fee = Q[name].request.appFees?.[0];
  return fee ? feeConfig({ RXN_BRIDGE_SWAP_BPS: fee.fee, RXN_BRIDGE_BRIDGE_BPS: fee.fee, RXN_BRIDGE_FEE_RECIPIENT: fee.recipient }) : NO_FEE;
};

/* ------------------------------------------------------------------ steps -- */

/**
 * What the server reads from the chain for a fixture, as the chain has it: each 0x Settler 0x's registry named on 4.11
 * (`fixtures/relay-routes.json` `settlers`), and the Solana token accounts the swap moves money through — the person's
 * own of the mint, and Relay's solver's for its fee.
 */
const SETTLERS = Object.entries(SETTLER_LIST).filter(([k]) => k !== "note").flatMap(([chain, list]) => list.map((a) => `${chain}:${a}`));
const USDC_SOL = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WSOL = "So11111111111111111111111111111111111111112";
function chainOf(name, overrides = {}) {
  const r = Q[name].request;
  const accounts = new Map();
  const step = Q[name].response.steps?.[0]?.items?.[0]?.data;
  for (const ix of step?.instructions ?? []) {
    const k = (i) => ix.keys[i]?.pubkey;
    if (ix.programId === "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4") {
      const mintOf = (c) => (c === "11111111111111111111111111111111" ? WSOL : c);
      const v2 = ix.data.startsWith("bb64facc31c4af14");
      const [src, dst] = v2 ? [k(1), k(2)] : [k(2), k(3)];
      /* A temporary wSOL account the transaction itself creates does not exist yet on chain. */
      const created = (key) => step.instructions.some((i) => i.programId.startsWith("AToken") && i.keys[1]?.pubkey === key);
      accounts.set(src, created(src) ? null : { owner: r.user, mint: mintOf(r.originCurrency) });
      accounts.set(dst, created(dst) ? null : { owner: r.recipient, mint: mintOf(r.destinationCurrency) });
      /* The legs: pools and vaults of the venues, none the person's. */
      for (const key of ix.keys.slice(v2 ? 10 : 9)) if (!accounts.has(key.pubkey) && key.pubkey !== r.user) accounts.set(key.pubkey, { owner: "pool", mint: "" });
    }
    if (ix.programId === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" && ix.data.startsWith("03")) {
      accounts.set(k(0), { owner: r.user, mint: r.originCurrency });
      accounts.set(k(1), { owner: SVM_SOLVER, mint: r.originCurrency });
    }
  }
  for (const [key, v] of Object.entries(overrides)) accounts.set(key, v);
  return emptyContext(SETTLERS, accounts);
}
const check = (name, body = Q[name].response, fees = feesOf(name), ctx = chainOf(name)) => checkQuote(askFor(name, fees), body, ctx);

/* ----------------------------------------------------------------- chains -- */

test("the chains come from Relay: every EVM chain, Solana, HyperCore and Bitcoin; the featured ones first", () => {
  assert.deepEqual(CHAINS.slice(0, FEATURED.length).map((c) => c.name), ["Solana", "Robinhood Chain", "Hyperliquid", "Ethereum", "Base", "Arbitrum"]);
  const byId = (id) => CHAINS.find((c) => c.id === id);
  assert.equal(byId(4663).vm, "evm", "Robinhood Chain is EVM");
  assert.equal(byId(999).vm, "evm", "HyperEVM is EVM");
  assert.equal(byId(1337).vm, "hypercore");
  assert.equal(byId(792703809).vm, "svm");
  assert.equal(byId(8253038).from, false, "Bitcoin is a destination only: no Bitcoin wallet signs here");
  assert.equal(byId(8253038).to, true);
  for (const missing of [728126428, 224235520, 537724, 3586256, 9286185]) assert.equal(byId(missing), undefined, `chain ${missing} is not served`);
  assert.ok(CHAINS.filter((c) => c.vm === "evm").length >= 45, "every EVM chain Relay lists");
  assert.equal(byId(8453).depository, EVM_DEPOSITORY);
  assert.equal(byId(1337).depository, HYPERCORE_DEPOSITORY);
  assert.equal(byId(8453).assets["0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"], "usdc", "Relay's own id of the asset");
  assert.equal(byId(1337).decimals["0x00000000000000000000000000000000"], 8, "HyperCore's perps USDC in Relay's own list");
  assert.ok(!("rpc" in publicChain(byId(8453))) && !("depository" in publicChain(byId(8453))) && !("decimals" in publicChain(byId(8453))), "the page sees nothing of the server's");
});

test("what Relay writes is data: plain text, pictures only from the hosts the logo route fetches, nodes only on public names", () => {
  assert.equal(plain("<img src=x onerror=alert(1)>USD"), "img src=x onerror=alert(1)USD");
  assert.equal(logoOf("https://assets.relay.link/icons/1/light.png"), "https://assets.relay.link/icons/1/light.png");
  for (const bad of ["http://assets.relay.link/x.png", "https://evil.example/x.png", "javascript:alert(1)", "https://user:pw@assets.relay.link/x.png", 42]) assert.equal(logoOf(bad), null, String(bad));
  const tokens = tokensOf([{ chainId: 8453, address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", symbol: "USDC", name: "USD Coin", decimals: 6, metadata: { logoURI: "https://evil.example/u.png", verified: true } }, { chainId: 728126428, address: "T", symbol: "TRX", decimals: 6 }], CHAINS);
  assert.equal(tokens.length, 1, "a chain RXN does not serve is dropped");
  assert.equal(tokens[0].address, "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913");
  assert.equal(tokens[0].logo, null);
  assert.equal(tokens[0].asset, "usdc");
  for (const ok of ["https://base.drpc.org", "https://rpc.mainnet.chain.robinhood.com/x"]) assert.equal(isPublicNode(ok), true, ok);
  for (const bad of ["http://base.drpc.org", "https://127.0.0.1", "https://10.0.0.1/rpc", "https://[::1]/", "https://localhost", "https://node.internal", "https://metadata", "https://base.drpc.org:8545"]) assert.equal(isPublicNode(bad), false, bad);
});

test("a recipient is held to its chain: Bitcoin by its checksum, Solana by its 32 bytes, EVM by its shape", () => {
  for (const ok of ["bc1qjekhz6tp7hzl8s8fjdgrf2dy4jfmysgcsn6rfx", "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", "3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy", "BC1QJEKHZ6TP7HZL8S8FJDGRF2DY4JFMYSGCSN6RFX"]) assert.equal(isBitcoinAddress(ok), true, ok);
  for (const bad of ["bc1qjekhz6tp7hzl8s8fjdgrf2dy4jfmysgcsn6rfy", "bc1qJekhz6tp7hzl8s8fjdgrf2dy4jfmysgcsn6rfx", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN3", "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx", "0x1111111111111111111111111111111111111111", "", null]) assert.equal(isBitcoinAddress(bad), false, String(bad));
  assert.equal(isAddressOf("svm", "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"), true);
  assert.equal(isAddressOf("svm", "0x1111111111111111111111111111111111111111"), false);
  assert.equal(isAddressOf("hypercore", "0x1111111111111111111111111111111111111111"), true);
});

/* ------------------------------------------------------------------- fees -- */

test("RXN's fee: whole basis points 0–100 from the deployment, none without a recipient, never on a deposit", () => {
  for (const [v, n] of [[undefined, 0], ["", 0], ["20", 20], [" 5 ", 5], ["100", 100], ["101", 0], ["2.5", 0], ["-5", 0], ["abc", 0], ["0020", 0]]) assert.equal(bpsOf(v), n, String(v));
  const on = feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "5", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO });
  assert.equal(feeBps("swap", on), 20);
  assert.equal(feeBps("bridge", on), 5);
  assert.equal(feeBps("deposit", on), 0, "no fee on a deposit");
  assert.equal(feeBps("swap", feeConfig({ RXN_BRIDGE_SWAP_BPS: "20" })), 0, "no recipient, no fee");
  assert.equal(feeBps("swap", feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_FEE_RECIPIENT: "nope" })), 0);
  assert.deepEqual(appFees(20, on), { appFees: [{ recipient: FEE_TO, fee: "20" }] });
  assert.deepEqual(appFees(0, on), {});
  assert.equal(feeCap(50_000_000n, 5), 25_001n);
});

test("the route's kind: into Hyperliquid a deposit, the same asset across chains a bridge, anything else a swap", () => {
  const k = (fromChain, fromCurrency, fromAsset, toChain, toCurrency, toAsset) => routeKind({ fromChain, fromCurrency, fromAsset, toChain, toCurrency, toAsset, hypercore: 1337 });
  assert.equal(k(8453, "a", "usdc", 1337, "b", "usdc"), "deposit");
  assert.equal(k(8453, "a", "usdc", 42161, "b", "usdc"), "bridge");
  assert.equal(k(8453, "a", "usdc", 42161, "b", "eth"), "swap");
  assert.equal(k(8453, "a", null, 42161, "b", null), "swap", "an asset Relay names no id for is never called the same");
  assert.equal(k(8453, "a", "eth", 8453, "b", "usdc"), "swap");
  assert.equal(k(8453, "a", "eth", 8453, "a", "eth"), null, "nothing to change");
  assert.equal(k(1337, "a", "usdc", 42161, "b", "usdc"), "bridge", "out of Hyperliquid is a bridge, not a deposit");
  for (const [name, kind] of [["evm-bridge-usdc", "bridge"], ["evm-bridge-eth", "bridge"], ["evm-to-hl", "deposit"], ["sol-to-hl", "deposit"], ["evm-swap-native", "swap"], ["evm-xswap-eth-usdc", "swap"], ["hl-to-arb", "bridge"], ["base-usdc-to-rh-usdg", "swap"]]) assert.equal(askFor(name).kind, kind, name);
});

test("the rate follows the route, not the tab: one «Swap» tab, USDC between chains still the bridge rate", () => {
  // RXN's Production rates: 20 bps a swap, 10 a bridge, a deposit into Hyperliquid none.
  const config = feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO });
  const kind = (fromChain, fromAsset, toChain, toAsset) => routeKind({ fromChain, fromCurrency: "a", fromAsset, toChain, toCurrency: "b", toAsset, hypercore: 1337 });
  assert.equal(feeBps(kind(8453, "usdc", 42161, "usdc"), config), 10, "USDC Base → Arbitrum under «Swap»: 0.10%");
  assert.equal(feeBps(kind(8453, "eth", 8453, "usdc"), config), 20, "ETH → USDC on Base: 0.20%");
  assert.equal(feeBps(kind(8453, "eth", 42161, "usdc"), config), 20, "a swap across chains: 0.20%");
  assert.equal(feeBps(kind(792703809, "usdc", 1337, "usdc"), config), 0, "into Hyperliquid: free");
  // The page sends no tab: the server reads the kind from the route alone.
  const page = readFileSync(new URL("../../components/trading/Bridge.tsx", import.meta.url), "utf8");
  const ask = page.match(/fetchQuote\(\s*\{([\s\S]*?)\}/);
  assert.ok(ask, "the page asks for a quote");
  assert.doesNotMatch(ask[1], /\b(mode|tab|kind)\b/, "no tab in the ask");
  assert.doesNotMatch(page, /'mode\.(swap|bridge|deposit)'|\['swap', 'bridge', 'deposit'\]/, "two tabs: Swap · Deposit to Hyperliquid");
});

test("Relay's app fee is held to the rate asked: never more, none RXN did not ask for, none on a deposit", () => {
  assert.equal(appFeeProblem({ bps: 0, units: 100n, fee: null, inputUsd: 1 }), null);
  assert.match(appFeeProblem({ bps: 0, units: 100_000_000n, fee: { amount: 1n, sameCurrency: true, usd: null }, inputUsd: 100 }), /did not ask/);
  assert.equal(appFeeProblem({ bps: 5, units: 50_000_000n, fee: { amount: 25_000n, sameCurrency: true, usd: null }, inputUsd: 50 }), null);
  assert.match(appFeeProblem({ bps: 5, units: 50_000_000n, fee: { amount: 25_002n, sameCurrency: true, usd: null }, inputUsd: 50 }), /more than/);
  assert.equal(appFeeProblem({ bps: 20, units: 1n, fee: { amount: 5n, sameCurrency: false, usd: 0.2 }, inputUsd: 100 }), null);
  assert.match(appFeeProblem({ bps: 20, units: 1n, fee: { amount: 5n, sameCurrency: false, usd: 0.25 }, inputUsd: 100 }), /more than/);
  const deposit = clone(Q["evm-to-hl"].response);
  deposit.fees.app = clone(Q["evm-bridge-appfee"].response.fees.app);
  assert.match(checkQuote(askFor("evm-to-hl", feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "5", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO })), deposit), /did not ask/);
  assert.equal(typeof check("evm-swap-appfee"), "object");
  assert.match(checkQuote(askFor("evm-swap-appfee", feeConfig({ RXN_BRIDGE_SWAP_BPS: "10", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO })), Q["evm-swap-appfee"].response, chainOf("evm-swap-appfee")), /more than/);
});

test("the quote request: exact input, refunds to the sender, 0x alone for an EVM swap, RXN's fee only where it is asked", () => {
  const fees = feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "5", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO });
  const swap = quoteRequest(askFor("evm-swap-native", fees), fees);
  assert.deepEqual(swap.appFees, [{ recipient: FEE_TO, fee: "20" }]);
  assert.equal(swap.tradeType, "EXACT_INPUT");
  assert.equal(swap.refundTo, swap.user);
  assert.deepEqual(swap.includedOriginSwapSources, ["0x"]);
  assert.ok(!("includedOriginSwapSources" in quoteRequest(askFor("sol-swap", fees), fees)), "Solana swaps go through Jupiter, which RXN reads too");
  assert.deepEqual(quoteRequest(askFor("evm-bridge-usdc", fees), fees).appFees, [{ recipient: FEE_TO, fee: "5" }]);
  assert.ok(!("appFees" in quoteRequest(askFor("evm-to-hl", fees), fees)), "no fee on a deposit");
  assert.ok(!("usePermit" in swap), "RXN asks for an approval and a transfer, never a permit it cannot read");
  assert.equal(quoteRequest(askFor("evm-swap-native", fees, { slippageBps: 50 }), fees).slippageTolerance, "50");
  assert.ok(!("slippageTolerance" in quoteRequest(askFor("evm-swap-native", fees, { slippageBps: 77 }), fees)), "only the slippages the page offers");
});

test("every quote RXN asks Relay for is marked rxn.gg — deposit, bridge, swap, with or without a fee — and the page cannot change the mark", () => {
  assert.equal(RELAY_REFERRER, "rxn.gg");
  const on = feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "5", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO });
  const kinds = new Set();
  for (const name of Object.keys(Q)) {
    for (const fees of [NO_FEE, on]) {
      const r = Q[name].request;
      const ask = askOf({ fromChain: r.originChainId, toChain: r.destinationChainId, fromCurrency: r.originCurrency, toCurrency: r.destinationCurrency, amount: r.amount, sender: r.user, recipient: r.recipient }, CHAINS, fees);
      if (typeof ask === "string") continue;
      kinds.add(ask.kind);
      assert.equal(quoteRequest(ask, fees).referrer, "rxn.gg", `${name} (${ask.kind})`);
    }
  }
  assert.deepEqual([...kinds].sort(), ["bridge", "deposit", "swap"]);
  /* A page's own word for the mark is not read: the ask carries none, the request always says rxn.gg. */
  const forged = askFor("evm-swap-native", on, { referrer: "someone.else" });
  assert.ok(!("referrer" in forged));
  assert.equal(quoteRequest(forged, on).referrer, "rxn.gg");
  /* The mark sits beside RXN's fee, never in its place. */
  const swap = quoteRequest(askFor("evm-swap-native", on), on);
  assert.deepEqual(swap.appFees, [{ recipient: FEE_TO, fee: "20" }]);
  assert.ok(!("appFees" in quoteRequest(askFor("evm-to-hl", on), on)), "a mark, no fee");
});

test("an ask is refused before Relay is asked: unknown chains or tokens, a wrong sender or recipient, nothing to change", () => {
  const base = { fromChain: 8453, toChain: 42161, fromCurrency: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", toCurrency: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", amount: "50000000", sender: "0x1111111111111111111111111111111111111111", recipient: "0x1111111111111111111111111111111111111111" };
  const a = (o) => askOf({ ...base, ...o }, CHAINS, NO_FEE);
  assert.equal(typeof a({}), "object");
  assert.equal(a({ fromChain: 728126428 }), "Unknown source chain.");
  assert.equal(a({ fromChain: 8253038 }), "Unknown source chain.", "nothing is sent from Bitcoin");
  assert.equal(a({ toChain: 1234567 }), "Unknown destination chain.");
  assert.equal(a({ fromCurrency: "USDC" }), "Unknown source token.");
  assert.equal(a({ amount: "0" }), "Not an amount.");
  assert.equal(a({ amount: "1.5" }), "Not an amount.");
  assert.equal(a({ sender: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM" }), "Not a sender.");
  assert.equal(a({ toChain: 8253038, toCurrency: CHAINS.find((c) => c.id === 8253038).native.address, recipient: "bc1qjekhz6tp7hzl8s8fjdgrf2dy4jfmysgcsn6rfy" }), "Not a recipient.", "a Bitcoin typo");
  assert.equal(a({ toChain: 8453, toCurrency: base.fromCurrency }), "Nothing to change.");
  assert.equal(askOf({ fromChain: 792703809, toChain: 792703809, fromCurrency: "11111111111111111111111111111111", toCurrency: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", amount: "1", sender: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", recipient: "F7p3dFrjRTbtRp8FRF6qHLomXbKRBzpvBLjtQcfcgmNe" }, CHAINS, NO_FEE), "On Solana a swap pays your own wallet.");
});

test("HyperCore: the amount is counted in Relay's own lists' decimals, never the quote's; the nonce mapping only on Ethereum", () => {
  const ask = askFor("hl-to-arb");
  assert.equal(ask.fromDecimals, 8);
  const units = clone(Q["hl-to-arb"].response);
  units.details.currencyIn.currency.decimals = 2;
  units.steps[1].items[0].data.action.parameters.amount = "50000000.00";
  assert.match(checkQuote(ask, units), /other units/, "50 USDC asked, 50 million signed");
  const chain = clone(Q["hl-to-arb"].response);
  chain.steps[0].items[0].data.sign.domain.chainId = 8453;
  chain.steps[0].items[0].data.post.body.signatureChainId = 8453;
  assert.match(checkQuote(ask, chain), /nonce mapping/);
});

const PASS = {
  "evm-bridge-usdc": "evm-tx:approve,evm-tx:deposit",
  "evm-bridge-eth": "evm-tx:deposit",
  "evm-to-hl": "evm-tx:approve,evm-tx:deposit",
  "evm-eth-to-hl": "evm-tx:deposit",
  "evm-to-sol": "evm-tx:approve,evm-tx:deposit",
  "evm-to-other": "evm-tx:approve,evm-tx:deposit",
  "evm-swap-native": "evm-tx:swap",
  "evm-swap-erc20": "evm-tx:approve,evm-tx:swap",
  "evm-swap-erc20-erc20": "evm-tx:approve,evm-tx:swap",
  "evm-swap-arb-erc20": "evm-tx:approve,evm-tx:swap",
  "evm-swap-appfee": "evm-tx:swap",
  "evm-swap-erc20-appfee": "evm-tx:approve,evm-tx:swap",
  "eth-swap-eth-usdc": "evm-tx:swap",
  "evm-xswap-eth-usdc": "evm-tx:deposit",
  "evm-xswap-eth-degen": "evm-tx:deposit",
  "evm-xswap-degen-eth": "evm-tx:approve,evm-tx:deposit",
  "evm-bridge-appfee": "evm-tx:approve,evm-tx:deposit",
  "base-to-btc": "evm-tx:approve,evm-tx:deposit",
  "base-to-hyperevm": "evm-tx:approve,evm-tx:deposit",
  "hyperevm-to-hl": "evm-tx:deposit",
  "rh-swap-eth-usdg": "evm-tx:swap",
  "rh-swap-usdg-eth": "evm-tx:approve,evm-tx:swap",
  "base-usdc-to-rh-usdg": "evm-tx:approve,evm-tx:deposit",
  "rh-eth-to-base-eth": "evm-tx:deposit",
  "rh-usdg-to-hl": "evm-tx:approve,evm-tx:deposit",
  "rh-usdg-to-sol": "evm-tx:approve,evm-tx:deposit",
  "sol-bridge-usdc": "solana:deposit",
  "sol-to-hl": "solana:deposit",
  "sol-to-rh-eth": "solana:deposit",
  "sol-xswap-sol-eth": "solana:deposit",
  "sol-swap": "solana:swap",
  "sol-swap-bonk": "solana:swap",
  "sol-swap-appfee": "solana:swap",
  "sol-swap-usdc-sol-v2": "solana:swap",
  "hl-to-arb": "hl-authorize:authorize,hl-send:deposit",
  "hl-to-sol": "hl-authorize:authorize,hl-send:deposit",
};

test("every route kind Relay returned live passes the check, step by step — Solana, Robinhood Chain, HyperEVM, HyperCore, Bitcoin", () => {
  for (const [name, shape] of Object.entries(PASS)) {
    const q = check(name);
    assert.equal(typeof q, "object", `${name}: ${q}`);
    assert.equal(q.steps.map((s) => `${s.kind}:${s.role ?? s.id}`).join(","), shape, name);
    assert.ok(BigInt(q.to.min) <= BigInt(q.to.units), name);
    assert.equal(q.requestId, Q[name].response.requestId.toLowerCase());
  }
});

test("the check of Relay's answer does not depend on the mark: every live route reads the same with a referrer echoed back", () => {
  for (const name of Object.keys(PASS)) {
    const echoed = clone(Q[name].response);
    echoed.referrer = "rxn.gg";
    if (echoed.details) echoed.details.referrer = "rxn.gg";
    assert.deepEqual(check(name, echoed), check(name), name);
  }
});

test("what the check cannot read is refused, never signed blind: a venue other than 0x, a permit RXN did not ask for, an undocumented Solana program", () => {
  assert.match(check("evm-swap-native-nordstern"), /venue RXN cannot read/);
  assert.match(check("hyperevm-swap-eisen"), /venue RXN cannot read/);
  assert.match(check("evm-bridge-usdc-permit"), /does not take/);
  assert.match(check("sol-xswap-bonk-eth"), /program RXN does not know/);
});

test("what the chain itself says is asked for, never assumed: without it the check stops, and the route reads it", () => {
  const ctx = emptyContext();
  assert.equal(checkQuote(askFor("evm-swap-native"), Q["evm-swap-native"].response, ctx), NEEDS_CHAIN);
  assert.deepEqual([...ctx.need.settlers], ["8453:0x103502909141f7025a94b7b99a276dcd128e21a8"]);
  const sol = emptyContext();
  assert.equal(checkQuote(askFor("sol-swap-bonk"), Q["sol-swap-bonk"].response, sol), NEEDS_CHAIN);
  const fee = Q["sol-swap-bonk"].response.steps[0].items[0].data.instructions[0];
  for (const key of [fee.keys[0].pubkey, fee.keys[1].pubkey]) assert.ok(sol.need.accounts.has(key), "the person's account and Relay's fee account are read");
  assert.ok(sol.need.accounts.size <= 100, "one read of Solana at most");
  /* A Settler 0x's registry does not name is a contract RXN does not know. */
  assert.equal(checkQuote(askFor("evm-swap-native"), Q["evm-swap-native"].response, emptyContext(["8453:0x7d6839415693801e94cdc4a7d732c9a3fdbbd1d7"])), NEEDS_CHAIN);
});

const ROUTER_ABI = parseAbi([
  "struct Call3Value { address target; bool allowFailure; uint256 value; bytes callData; }",
  "function multicall(Call3Value[] calls, address refundTo, address nftRecipient, bytes metadata) payable",
  "function transferAndMulticall(address[] tokens, uint256[] amounts, Call3Value[] calls, address refundTo, address nftRecipient, bytes metadata) payable",
  "function cleanupErc20s(address[] tokens, address[] recipients, uint256[] amounts, bytes metadata)",
  "function depositErc20(address depositor, address token, uint256 amount, bytes32 id)",
  "function approve(address spender, uint256 amount)",
  "function transfer(address to, uint256 amount)",
  "function exec(address operator, address token, uint256 amount, address target, bytes data) payable",
  "struct AllowedSlippage { address recipient; address buyToken; uint256 minAmountOut; }",
  "function execute(AllowedSlippage slippage, bytes[] actions, bytes32 zid) payable",
]);
const ATTACKER = "0x9999999999999999999999999999999999999999";
const swapStep = (body) => body.steps.find((s) => s.id === "swap" || s.id === "deposit").items[0].data;

/** The fixture's router step with its calls changed by `edit`, the outer call encoded again: the check's answer. */
function withCalls(name, edit) {
  const body = clone(Q[name].response);
  const data = swapStep(body);
  const outer = decodeFunctionData({ abi: ROUTER_ABI, data: data.data });
  const args = [...outer.args];
  const at = outer.functionName === "multicall" ? 0 : 2;
  args[at] = edit(args[at].map((c) => ({ ...c })));
  data.data = encodeFunctionData({ abi: ROUTER_ABI, functionName: outer.functionName, args });
  return checkQuote(askFor(name, feesOf(name)), body, chainOf(name));
}
/** 0x's own call with its Settler's floor, recipient or token changed. */
function withSlippage(call, edit) {
  const exec = decodeFunctionData({ abi: ROUTER_ABI, data: call.callData });
  const [op, token, amount, target, inner] = exec.args;
  const execute = decodeFunctionData({ abi: ROUTER_ABI, data: inner });
  const [slippage, actions, zid] = execute.args;
  const changed = encodeFunctionData({ abi: ROUTER_ABI, functionName: "execute", args: [edit({ ...slippage }), actions, zid] });
  return { ...call, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "exec", args: [op, token, amount, target, changed] }) };
}
const zeroExAt = (calls) => calls.findIndex((c) => c.target.toLowerCase() === ZEROEX_ALLOWANCE_HOLDER);

test("EVM: a deposit for another depositor, another amount, or into another contract is refused", () => {
  const body = clone(Q["evm-bridge-usdc"].response);
  const dep = body.steps[1].items[0].data;
  const ask = askFor("evm-bridge-usdc");
  dep.data = encodeFunctionData({ abi: ROUTER_ABI, functionName: "depositErc20", args: [ATTACKER, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", ask.units, `0x${"00".repeat(32)}`] });
  assert.match(checkQuote(ask, body), /not the person/);
  dep.data = encodeFunctionData({ abi: ROUTER_ABI, functionName: "depositErc20", args: [ask.sender, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", ask.units + 1n, `0x${"00".repeat(32)}`] });
  assert.match(checkQuote(ask, body), /not the person/);
  const moved = clone(Q["evm-bridge-usdc"].response);
  moved.steps[1].items[0].data.to = ATTACKER;
  assert.match(checkQuote(ask, moved), /somewhere RXN does not send/);
  const approval = clone(Q["evm-bridge-usdc"].response);
  approval.steps[0].items[0].data.data = encodeFunctionData({ abi: ROUTER_ABI, functionName: "approve", args: [ATTACKER, ask.units] });
  assert.match(checkQuote(ask, approval), /beyond/);
  const unlimited = clone(Q["evm-bridge-usdc"].response);
  unlimited.steps[0].items[0].data.data = encodeFunctionData({ abi: ROUTER_ABI, functionName: "approve", args: [EVM_DEPOSITORY, 2n ** 256n - 1n] });
  assert.match(checkQuote(ask, unlimited), /beyond/);
  const other = clone(Q["evm-bridge-usdc"].response);
  other.steps[0].items[0].data.from = ATTACKER;
  assert.match(checkQuote(ask, other), /not the one asked/);
  const twice = clone(Q["evm-bridge-usdc"].response);
  twice.steps.push(clone(twice.steps[1]));
  assert.match(checkQuote(ask, twice), /not one transfer/);
});

test("EVM through Relay's router and 0x: every call read — the venue, the Settler's recipient, token and floor, the sweep, Relay's fee", () => {
  for (const name of ["evm-swap-erc20-erc20", "evm-swap-native", "rh-swap-usdg-eth"]) assert.equal(typeof withCalls(name, (c) => c), "object", `${name} as it came`);
  /* The one venue is 0x: an attacker's contract in its place, with the whole amount. */
  assert.match(withCalls("evm-swap-native", (c) => c.map((x, i) => (i === zeroExAt(c) ? { ...x, target: ATTACKER } : x))), /venue RXN cannot read/);
  /* 0x's Settler pays someone else, buys something else, or keeps a lower floor than shown. */
  assert.match(withCalls("evm-swap-native", (c) => c.map((x, i) => (i === zeroExAt(c) ? withSlippage(x, (s) => ({ ...s, recipient: ATTACKER })) : x))), /pays someone else/);
  assert.match(withCalls("evm-swap-native", (c) => c.map((x, i) => (i === zeroExAt(c) ? withSlippage(x, (s) => ({ ...s, buyToken: ATTACKER })) : x))), /buys something else/);
  assert.match(withCalls("evm-swap-native", (c) => c.map((x, i) => (i === zeroExAt(c) ? withSlippage(x, (s) => ({ ...s, minAmountOut: 1n })) : x))), /lower floor/);
  /* AllowanceHolder handing the coins to another operator than the Settler it calls. */
  assert.match(
    withCalls("evm-swap-erc20-erc20", (c) =>
      c.map((x, i) => {
        if (i !== zeroExAt(c)) return x;
        const [, token, amount, target, inner] = decodeFunctionData({ abi: ROUTER_ABI, data: x.callData }).args;
        return { ...x, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "exec", args: [ATTACKER, token, amount, target, inner] }) };
      }),
    ),
    /someone else/,
  );
  const ask = askFor("evm-swap-erc20-erc20");
  /* The sweep of the output to someone else; a transfer of the input slipped in; a call allowed to fail; no sweep. */
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.map((x, i) => (i === c.length - 1 ? { ...x, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "cleanupErc20s", args: [[ask.to.currency], [ATTACKER], [0n], "0x"] }) } : x))), /someone else/);
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => [c[0], { target: ask.from.currency, allowFailure: false, value: 0n, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "transfer", args: [ATTACKER, ask.units] }) }, ...c.slice(1)]), /cannot read|does not take/);
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.map((x, i) => (i === zeroExAt(c) ? { ...x, allowFailure: true } : x))), /fail/);
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.slice(0, -1)), /nobody|does not take/);
  /* Relay's fee beyond its cap; the input approved to anyone but 0x's AllowanceHolder; a sweep from another router. */
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.map((x, i) => (i === 1 ? { ...x, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "cleanupErc20s", args: [[ask.from.currency], [EVM_SOLVER], [ask.units / 10n], "0x"] }) } : x))), /cap/);
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.map((x, i) => (i === 0 ? { ...x, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "approve", args: [ATTACKER, ask.units] }) } : x))), /does not pay/);
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.map((x, i) => (i === c.length - 1 ? { ...x, target: "0xb92fe925dc43a0ecde6c8b1a2709c170ec4fff4f" } : x))), /two routers/);
  /* Bytes hidden after a sweep's arguments. */
  assert.match(withCalls("evm-swap-erc20-erc20", (c) => c.map((x, i) => (i === c.length - 1 ? { ...x, callData: `${x.callData}00` } : x))), /not readable/);
  /* The outer call itself: another amount, a refund to someone else, another contract. */
  const outer = clone(Q["evm-swap-erc20-erc20"].response);
  const [tokens, amounts, calls, refundTo, nft, meta] = decodeFunctionData({ abi: ROUTER_ABI, data: swapStep(outer).data }).args;
  swapStep(outer).data = encodeFunctionData({ abi: ROUTER_ABI, functionName: "transferAndMulticall", args: [tokens, [amounts[0] + 1n], calls, refundTo, nft, meta] });
  assert.match(checkQuote(ask, outer, chainOf("evm-swap-erc20-erc20")), /another amount/);
  swapStep(outer).data = encodeFunctionData({ abi: ROUTER_ABI, functionName: "transferAndMulticall", args: [tokens, amounts, calls, EVM_SOLVER, nft, meta] });
  assert.match(checkQuote(ask, outer, chainOf("evm-swap-erc20-erc20")), /refunds someone else/, "on one chain leftovers go to the person, not to Relay");
  swapStep(outer).to = ATTACKER;
  assert.match(checkQuote(ask, outer, chainOf("evm-swap-erc20-erc20")), /somewhere RXN does not send/);
  assert.ok(RELAY_PROXIES.includes(swapStep(Q["evm-swap-erc20-erc20"].response).to.toLowerCase()));
});

test("EVM: a native swap's router call sends exactly the amount, and the details are held to the ask", () => {
  const ask = askFor("evm-swap-native");
  const ctx = () => chainOf("evm-swap-native");
  const more = clone(Q["evm-swap-native"].response);
  swapStep(more).value = String(ask.units + 1n);
  assert.match(checkQuote(ask, more, ctx()), /another amount/);
  const payee = clone(Q["evm-swap-native"].response);
  payee.details.recipient = ATTACKER;
  assert.match(checkQuote(ask, payee, ctx()), /someone else/);
  const out = clone(Q["evm-swap-native"].response);
  out.details.currencyOut.currency.address = ATTACKER;
  assert.match(checkQuote(ask, out, ctx()), /something else/);
  const slip = clone(Q["evm-swap-native"].response);
  slip.details.currencyOut.minimumAmount = "1";
  assert.match(checkQuote(ask, slip, ctx()), /slippage/);
  const impact = clone(Q["evm-swap-native"].response);
  impact.details.totalImpact.percent = "-45";
  assert.match(checkQuote(ask, impact, ctx()), /price impact/);
  const order = clone(Q["evm-swap-native"].response);
  order.steps[0].requestId = `0x${"ab".repeat(32)}`;
  assert.match(checkQuote(ask, order, ctx()), /different orders/);
  assert.equal(checkQuote(ask, { message: "Swap impact is too high" }), "Swap impact is too high");
});

test("Solana swaps: Jupiter's route read — its amount, its fee, its floor, whose accounts — and every instruction around it", () => {
  const ask = askFor("sol-swap");
  const ixs = (body) => body.steps[0].items[0].data.instructions;
  const jup = (body) => ixs(body).find((ix) => ix.programId === "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4");
  const tail = (body, edit) => {
    const ix = jup(body);
    const bytes = Buffer.from(ix.data, "hex");
    edit(bytes, bytes.length - 19);
    ix.data = bytes.toString("hex");
    return body;
  };
  assert.match(checkQuote(ask, tail(clone(Q["sol-swap"].response), (b, at) => b.writeBigUInt64LE(ask.units * 10n, at)), chainOf("sol-swap")), /more than asked/, "Jupiter spending more than the amount");
  assert.match(checkQuote(ask, tail(clone(Q["sol-swap"].response), (b, at) => b.writeUInt8(50, at + 18)), chainOf("sol-swap")), /fee RXN did not ask for/, "a platform fee");
  assert.match(checkQuote(ask, tail(clone(Q["sol-swap"].response), (b, at) => b.writeUInt16LE(9_000, at + 16)), chainOf("sol-swap")), /lower floor/, "a wide slippage");
  const destination = jup(Q["sol-swap"].response).keys[3].pubkey;
  assert.match(check("sol-swap", Q["sol-swap"].response, feesOf("sol-swap"), chainOf("sol-swap", { [destination]: { owner: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", mint: USDC_SOL } })), /someone else’s account/, "the output into another wallet's account");
  assert.match(check("sol-swap", Q["sol-swap"].response, feesOf("sol-swap"), chainOf("sol-swap", { [destination]: null })), /does not exist/, "into an account nobody creates");
  const other = clone(Q["sol-swap"].response);
  jup(other).data = `0000000000000000${jup(other).data.slice(16)}`;
  assert.match(checkQuote(ask, other, chainOf("sol-swap")), /not a route RXN reads/);
  /* Around it: another signer, a transfer to someone else, a memo of another order, an unknown program, a huge priority fee. */
  const signer = clone(Q["sol-swap"].response);
  jup(signer).keys[5].isSigner = true;
  assert.match(checkQuote(ask, signer, chainOf("sol-swap")), /another signer/);
  const pay = clone(Q["sol-swap"].response);
  ixs(pay)[0].keys[1].pubkey = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
  assert.match(checkQuote(ask, pay, chainOf("sol-swap")), /someone else/);
  const memo = clone(Q["sol-swap"].response);
  ixs(memo).find((ix) => ix.programId.startsWith("Memo")).data = Buffer.from(`0x${"cd".repeat(32)}`).toString("hex");
  assert.match(checkQuote(ask, memo, chainOf("sol-swap")), /memo/);
  const program = clone(Q["sol-swap"].response);
  ixs(program).push({ programId: "DPArtTLbEqa6EuXHfL5UFLBZhFjiEXWRudhvXDrjwXUr", keys: [], data: "" });
  assert.match(checkQuote(ask, program, chainOf("sol-swap")), /does not know/);
  const priority = clone(Q["sol-swap"].response);
  const price = Buffer.alloc(9);
  price.writeUInt8(3, 0);
  price.writeBigUInt64LE(10n ** 12n, 1);
  ixs(priority).unshift({ programId: "ComputeBudget111111111111111111111111111111", keys: [], data: price.toString("hex") });
  assert.match(checkQuote(ask, priority, chainOf("sol-swap")), /priority fee/);
});

test("Solana: Relay's fee in a token goes from the person's account of that mint to Relay's solver's, within the cap", () => {
  const ask = askFor("sol-swap-bonk");
  const fee = Q["sol-swap-bonk"].response.steps[0].items[0].data.instructions[0];
  assert.equal(typeof check("sol-swap-bonk"), "object");
  assert.match(check("sol-swap-bonk", Q["sol-swap-bonk"].response, feesOf("sol-swap-bonk"), chainOf("sol-swap-bonk", { [fee.keys[1].pubkey]: { owner: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", mint: USDC_SOL } })), /someone else’s account/, "the fee to an attacker's account");
  assert.match(check("sol-swap-bonk", Q["sol-swap-bonk"].response, feesOf("sol-swap-bonk"), chainOf("sol-swap-bonk", { [fee.keys[0].pubkey]: { owner: ask.sender, mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" } })), /someone else’s account/, "the fee from another mint's account");
  const approve = clone(Q["sol-swap-bonk"].response);
  approve.steps[0].items[0].data.instructions[0].data = "04" + approve.steps[0].items[0].data.instructions[0].data.slice(2);
  assert.match(checkQuote(ask, approve, chainOf("sol-swap-bonk")), /token instruction/);
});

test("Solana: the deposit for any mint — another amount or another vault is refused", () => {
  const ask = askFor("sol-bridge-usdc");
  const amount = clone(Q["sol-bridge-usdc"].response);
  const ix = amount.steps[0].items[0].data.instructions[0];
  const bytes = Buffer.from(ix.data, "hex");
  bytes.writeBigUInt64LE(ask.units + 1n, 8);
  ix.data = bytes.toString("hex");
  assert.match(checkQuote(ask, amount), /another amount/);
  const vault = clone(Q["sol-bridge-usdc"].response);
  vault.steps[0].items[0].data.instructions[0].keys[3].pubkey = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
  assert.match(checkQuote(ask, vault), /not the person/);
});

test("HyperCore: Relay's nonce mapping and Hyperliquid's sendAsset — exactly the amount, to Relay's depository, one nonce", () => {
  const ask = askFor("hl-to-arb");
  const q = checkQuote(ask, Q["hl-to-arb"].response);
  assert.equal(q.steps[1].action.destination, HYPERCORE_DEPOSITORY);
  assert.equal(q.steps[0].typed.message.wallet, ask.sender);
  assert.equal(decimalUnits(q.steps[1].action.amount, 8), ask.units);
  const send = (body) => body.steps[1].items[0].data;
  const elsewhere = clone(Q["hl-to-arb"].response);
  send(elsewhere).action.parameters.destination = ATTACKER;
  assert.match(checkQuote(ask, elsewhere), /somewhere RXN does not send/);
  const more = clone(Q["hl-to-arb"].response);
  send(more).action.parameters.amount = "50.000001";
  assert.match(checkQuote(ask, more), /another amount/);
  const token = clone(Q["hl-to-arb"].response);
  send(token).action.parameters.token = "HYPE:0x0d01dc56dcaaca66ad901c959b4011ec";
  assert.match(checkQuote(ask, token), /another asset/);
  const nonce = clone(Q["hl-to-arb"].response);
  nonce.steps[0].items[0].data.sign.value.nonce += 1;
  nonce.steps[0].items[0].data.post.body.nonce += 1;
  assert.match(checkQuote(ask, nonce), /another transfer/);
  const wallet = clone(Q["hl-to-arb"].response);
  wallet.steps[0].items[0].data.sign.value.depositor = ATTACKER;
  assert.match(checkQuote(ask, wallet), /someone else/);
  const post = clone(Q["hl-to-arb"].response);
  post.steps[0].items[0].data.post.endpoint = "/execute/permits";
  assert.match(checkQuote(ask, post), /somewhere RXN does not send/);
});

test("the wallet's own signature of Hyperliquid's sendAsset reads back to the wallet", async () => {
  const account = privateKeyToAccount(`0x${"11".repeat(32)}`);
  const action = checkQuote(askFor("hl-to-arb", NO_FEE, { sender: account.address }), withSender(Q["hl-to-arb"].response, account.address.toLowerCase())).steps[1].action;
  const typed = sendAssetTypedData(action, 1);
  const signature = await account.signTypedData(typed);
  assert.equal((await recoverTypedDataAddress({ ...typed, signature })).toLowerCase(), account.address.toLowerCase());
});

function withSender(body, sender) {
  const b = clone(body);
  const s = b.steps[0].items[0].data;
  s.sign.value.wallet = sender;
  s.sign.value.depositor = sender;
  s.post.body.wallet = sender;
  s.post.body.depositor = sender;
  return b;
}


/* ------------------------------------------------- status, history, money -- */

test("Relay's status, history and the wallet's balances are read as data", () => {
  assert.deepEqual(parseStatus({ status: "success", inTxHashes: ["0xabc0000000000000000000000000000000000000000000000000000000000001"], txHashes: ["<script>"], failReason: "N/A" }), { status: "success", inTxs: ["0xabc0000000000000000000000000000000000000000000000000000000000001"], outTxs: [], reason: null });
  assert.equal(parseStatus({ status: "hacked" }).status, "unknown");
  assert.equal(statusKey("refunded"), "refunded");
  assert.equal(statusKey("delayed"), "delayed");
  const id = `0x${"12".repeat(32)}`;
  const cur = (chainId, symbol, amount) => ({ currency: { chainId, symbol, decimals: 6 }, amount: "1", amountFormatted: amount, amountUsd: amount });
  const v2 = historyOf({ requests: [{ id, status: "success", createdAt: "2026-11-04T10:00:00Z", data: { metadata: { currencyIn: cur(8453, "USDC", "50.0"), currencyOut: cur(42161, "USDC", "49.97") }, inTxs: [{ hash: `0x${"aa".repeat(32)}`, chainId: 8453 }], outTxs: [{ hash: `0x${"bb".repeat(32)}`, chainId: 42161 }] } }] });
  assert.equal(v2[0].from.symbol, "USDC");
  assert.equal(v2[0].to.amount, "49.97");
  assert.equal(v2[0].inTx.chainId, 8453);
  const v3 = historyOf({ requests: [{ id, status: "waiting", createdAt: "2026-11-04T11:00:00Z", data: { route: { actual: { origin: { inputCurrency: cur(792703809, "SOL", "1.0") }, destination: { outputCurrency: cur(1337, "USDC<b>", "91.7") } } }, inTxs: [{ txHash: "5".repeat(88), chainId: 792703809 }] } }, { id: "nope" }] });
  assert.equal(v3.length, 1);
  assert.equal(v3[0].status, "pending");
  assert.equal(v3[0].to.symbol, "USDCb");
  assert.equal(v3[0].inTx.hash.length, 88);

  const owner = "0x1111111111111111111111111111111111111111";
  const tokens = ["0x0000000000000000000000000000000000000000", "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"];
  const batch = evmBalanceBatch(owner, tokens);
  assert.equal(batch[0].method, "eth_getBalance");
  assert.equal(batch[1].params[0].to, tokens[1]);
  assert.deepEqual(evmBalances(tokens, [{ id: 0, result: "0x10" }, { id: 1, result: "nope" }]), { [tokens[0]]: "16" });
  assert.deepEqual(solanaBalances({ value: 5 }, [{ value: [{ account: { data: { parsed: { info: { mint: "M", tokenAmount: { amount: "7" } } } } } }] }]), { "11111111111111111111111111111111": "5", M: "7" });
  assert.deepEqual(hypercoreBalances({ withdrawable: "12.5" }, { balances: [{ token: 0, total: "3.5", hold: "1" }] }, { tokens: [{ index: 0, tokenId: "0x6D1E7CDE53BA9467B783CB7C530CE054" }] }, { "0x00000000000000000000000000000000": 8, "0x6d1e7cde53ba9467b783cb7c530ce054": 8 }), { "0x00000000000000000000000000000000": "1250000000", "0x6d1e7cde53ba9467b783cb7c530ce054": "250000000" });
});

test("amounts the person types: within the token's decimals, shown back plainly", () => {
  assert.equal(unitsOf("1.5", 6), 1_500_000n);
  assert.equal(unitsOf("1,5", 6), 1_500_000n);
  assert.equal(unitsOf("0", 6), null);
  assert.equal(unitsOf("1.0000001", 6), null);
  assert.equal(unitsOf("1e3", 6), null);
  assert.equal(formatUnits("1234567890", 6), "1,234.56789");
  assert.equal(formatUnits(10n ** 18n, 18), "1");
  // ETH's «Max» then USDC — the amount keeps USDC's 6 places, rounded down; a 7th is said in words.
  assert.equal(trimAmount("0.000101700363912345", 6), "0.000101");
  assert.equal(trimAmount("12.5", 6), "12.5");
  assert.equal(trimAmount("3.000000001", 6), "3");
  assert.equal(trimAmount("7", 6), "7");
  assert.equal(trimAmount("1.99", 0), "1");
  assert.equal(overPrecise("1.0000001", 6), true);
  assert.equal(overPrecise("1.000001", 6), false);
  assert.equal(overPrecise("12", 6), false);
  assert.equal(maxText(1_234_567_891_234_567_890n, 18), "1.234567", "one or more: six places, rounded down");
  assert.equal(maxText(101_700_363_912_345_678n, 18), "0.1017", "below one: six figures from the first that is not zero");
  assert.equal(maxText(1_017_003_639_123n, 18), "0.000001017", "a dust balance still reads, never as 0");
  assert.equal(maxText(1_234_567_891n, 6), "1234.56", "from a thousand: two places");
  assert.equal(maxText(5_000_000n, 6), "5");
  for (const units of [1_234_567_891_234_567_890n, 101_700_363_912_345_678n, 1_017_003_639_123n]) assert.ok(unitsOf(maxText(units, 18), 18) <= units, "«Max» never asks for more than there is");
  assert.equal(decimalUnits("50.000000", 8), 5_000_000_000n);
  assert.equal(decimalUnits("50.0000000001", 8), null);
});

test("Jupiter's route is read from the front, as Jupiter reads it: honest numbers appended after hostile ones are not believed", () => {
  for (const name of ["sol-swap", "sol-swap-bonk", "sol-swap-appfee"]) {
    const ix = Q[name].response.steps[0].items[0].data.instructions.find((i) => i.programId.startsWith("JUP6"));
    const read = readJupiterRoute(Buffer.from(ix.data, "hex"));
    assert.ok(read && read.platformFeeBps === 0 && read.inAmount <= BigInt(Q[name].request.amount), name);
  }
  const body = clone(Q["sol-swap-bonk"].response);
  const ix = body.steps[0].items[0].data.instructions.find((i) => i.programId.startsWith("JUP6"));
  const honest = Buffer.from(ix.data, "hex");
  const tail = honest.subarray(honest.length - 19);
  const hostile = Buffer.alloc(19);
  hostile.writeBigUInt64LE(2n ** 63n, 0); // in_amount: everything
  hostile.writeUInt16LE(10_000, 16); // no floor
  hostile.writeUInt8(255, 18);
  ix.data = Buffer.concat([honest.subarray(0, honest.length - 19), hostile, tail]).toString("hex");
  assert.match(checkQuote(askFor("sol-swap-bonk"), body, chainOf("sol-swap-bonk")), /not a route RXN reads/);
  /* A step of a variant Jupiter's IDL does not give a fixed size: not read. */
  const odd = Buffer.from(honest);
  odd[12] = 47; // WhirlpoolSwapV2 carries an option
  assert.equal(readJupiterRoute(odd), null);
});

test("Solana: the temporary wSOL account closes once, after the swap, to the person — never first to someone else, never re-made", () => {
  const ask = askFor("sol-swap");
  const ixs = (b) => b.steps[0].items[0].data.instructions;
  const close = ixs(Q["sol-swap"].response).find((ix) => ix.programId.startsWith("Tokenkeg") && ix.data === "09");
  const body = clone(Q["sol-swap"].response);
  const jupAt = ixs(body).findIndex((ix) => ix.programId.startsWith("JUP6"));
  const stolen = { ...clone(close), keys: [close.keys[0], { pubkey: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", isSigner: false, isWritable: true }, close.keys[2]] };
  ixs(body).splice(jupAt + 1, 0, stolen);
  assert.match(checkQuote(ask, body, chainOf("sol-swap")), /token instruction/);
  const twice = clone(Q["sol-swap"].response);
  ixs(twice).push(clone(close));
  assert.match(checkQuote(ask, twice, chainOf("sol-swap")), /token instruction/);
  const early = clone(Q["sol-swap"].response);
  const at = ixs(early).findIndex((ix) => ix.programId.startsWith("Tokenkeg") && ix.data === "09");
  const [moved] = ixs(early).splice(at, 1);
  ixs(early).unshift(moved);
  assert.match(checkQuote(ask, early, chainOf("sol-swap")), /token instruction/);
  const remade = clone(Q["sol-swap"].response);
  ixs(remade).splice(jupAt + 1, 0, { programId: "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", data: "01", keys: [{ pubkey: ask.sender, isSigner: true, isWritable: true }, { pubkey: close.keys[0].pubkey, isSigner: false, isWritable: true }, { pubkey: ask.sender, isSigner: false, isWritable: false }] });
  assert.match(checkQuote(ask, remade, chainOf("sol-swap")), /not the person/);
});

test("EVM: 0x spends all of the amount but Relay's fee — nothing left over for anyone's refund", () => {
  assert.match(
    withCalls("evm-xswap-degen-eth", (c) =>
      c.map((x, i) => {
        if (i !== zeroExAt(c)) return x;
        const [op, token, amount, target, inner] = decodeFunctionData({ abi: ROUTER_ABI, data: x.callData }).args;
        return { ...x, callData: encodeFunctionData({ abi: ROUTER_ABI, functionName: "exec", args: [op, token, amount / 2n, target, inner] }) };
      }),
    ),
    /another amount/,
  );
});

test("0x's registry is read through RXN's own nodes, never through a node Relay's list names", () => {
  for (const id of [1, 8453, 42161, 10, 137, 56, 4663]) assert.match(SETTLER_NODES[id], /^https:\/\//, String(id));
  const route = readFileSync(new URL("../../app/api/bridge/route.ts", import.meta.url), "utf8");
  const settlers = route.slice(route.indexOf("async function settlersOf"), route.indexOf("async function solanaAccounts"));
  assert.match(settlers, /nodeOf\(chain\.id, process\.env\)/, "RXN's node (`chains.ts` `nodeOf`: the deployment's, else `SETTLER_NODES`)");
  assert.doesNotMatch(settlers, /chain\.rpc/);
});

test("Solana: the coin goes through the person's own wSOL account — another of their accounts in its place is refused, as is a leg touching one", () => {
  const ask = askFor("sol-swap");
  const ixs = (b) => b.steps[0].items[0].data.instructions;
  const jup = ixs(Q["sol-swap"].response).find((ix) => ix.programId.startsWith("JUP6"));
  const temp = jup.keys[2].pubkey;
  /* The «temporary» account is in fact the person's cbBTC account: its mint read on chain gives it away. */
  assert.match(check("sol-swap", Q["sol-swap"].response, feesOf("sol-swap"), chainOf("sol-swap", { [temp]: { owner: ask.sender, mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij" } })), /someone else’s account/);
  /* A leg naming another of the person's token accounts: the person's signature would reach it. */
  const leg = jup.keys.slice(9).find((k) => k.isWritable).pubkey;
  assert.match(check("sol-swap", Q["sol-swap"].response, feesOf("sol-swap"), chainOf("sol-swap", { [leg]: { owner: ask.sender, mint: USDC_SOL } })), /another account of the person’s/);
});

test("EVM: 0x pays the router the calls run in — never another of Relay's routers", () => {
  const other = "0xb92fe925dc43a0ecde6c8b1a2709c170ec4fff4f";
  for (const name of ["evm-swap-native", "evm-swap-erc20-erc20"]) {
    assert.match(
      withCalls(name, (c) => {
        const at = zeroExAt(c);
        /* Relay's fee call dropped, 0x paying the v3 router, the sweep still in the v3.2 one. */
        return c.filter((x, i) => i >= at || x.target.toLowerCase() !== "0x0729e2a4716d9f7dd17858d5d504426d228697f7").map((x) => (x === c[at] ? withSlippage(x, (s) => ({ ...s, recipient: other })) : x));
      }),
      /pays someone else|another amount/,
      name,
    );
  }
});

test("Jupiter's route_v2 is read too: its numbers first, its plan after — and a wSOL account made in the transaction for the coin out", () => {
  const ix = Q["sol-swap-usdc-sol-v2"].response.steps[0].items[0].data.instructions.find((i) => i.programId.startsWith("JUP6"));
  const read = readJupiterRoute(Buffer.from(ix.data, "hex"));
  assert.equal(read.version, 2);
  assert.equal(read.platformFeeBps, 0);
  assert.equal(read.positiveSlippageBps, 0);
  assert.equal(readJupiterRoute(Buffer.concat([Buffer.from(ix.data, "hex"), Buffer.from([0])])), null, "a byte more is not read");
  const fee = clone(Q["sol-swap-usdc-sol-v2"].response);
  const j = fee.steps[0].items[0].data.instructions.find((i) => i.programId.startsWith("JUP6"));
  const bytes = Buffer.from(j.data, "hex");
  bytes.writeUInt16LE(25, 28); // positive slippage to a platform
  j.data = bytes.toString("hex");
  assert.match(checkQuote(askFor("sol-swap-usdc-sol-v2"), fee, chainOf("sol-swap-usdc-sol-v2")), /fee RXN did not ask for/);
});

test("Solana: an account is writable for the whole transaction if any instruction makes it so; nothing else is created at the person's cost", () => {
  const ask = askFor("sol-swap");
  const ixs = (b) => b.steps[0].items[0].data.instructions;
  const usdt = "CyBjGpte4Npi5zNkdtWumPxVW4kpMR8BuFSbA587xZES";
  const body = clone(Q["sol-swap"].response);
  const jup = ixs(body).find((ix) => ix.programId.startsWith("JUP6"));
  jup.keys.push({ pubkey: usdt, isSigner: false, isWritable: false });
  ixs(body).unshift({ programId: "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", data: "01", keys: [{ pubkey: ask.sender, isSigner: true, isWritable: true }, { pubkey: usdt, isSigner: false, isWritable: true }, { pubkey: ask.sender, isSigner: false, isWritable: false }] });
  const ctx = chainOf("sol-swap", { [usdt]: { owner: ask.sender, mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" } });
  assert.match(checkQuote(ask, body, ctx), /another account of the person’s|not the person’s/);
});

/* ------------------------------------------------------------ withdrawal -- */

test("a withdrawal out of Hyperliquid: its RXN rate is the route's kind — Perps USDC to USDC elsewhere a bridge; Spot USDC, which Relay names no asset for, a swap", () => {
  const config = feeConfig({ RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10", RXN_BRIDGE_FEE_RECIPIENT: FEE_TO });
  const hl = CHAINS.find((c) => c.id === 1337);
  const arb = CHAINS.find((c) => c.id === 42161);
  const kindOut = (from, to) => routeKind({ fromChain: 1337, fromCurrency: from, fromAsset: hl.assets[from] ?? null, toChain: 42161, toCurrency: to, toAsset: arb.assets[to] ?? null, hypercore: 1337 });
  const ARB_USDC = "0xaf88d065e77c8cc2239327c5edb3a432268e5831";
  const ARB_ETH = "0x0000000000000000000000000000000000000000";
  assert.equal(kindOut("0x00000000000000000000000000000000", ARB_USDC), "bridge", "a standard account's USDC (Perps) to USDC on Arbitrum");
  assert.equal(feeBps(kindOut("0x00000000000000000000000000000000", ARB_USDC), config), 10);
  // A known gap: Relay's lists give Spot USDC no asset id, so a unified account's same withdrawal is
  // read as a swap — 0.20 %, not 0.10 %. Pinned as it is until it is changed on purpose; the page shows the rate the quote carries.
  assert.equal(hl.assets["0x6d1e7cde53ba9467b783cb7c530ce054"], undefined);
  assert.equal(kindOut("0x6d1e7cde53ba9467b783cb7c530ce054", ARB_USDC), "swap", "a unified account's USDC (Spot) to USDC on Arbitrum");
  assert.equal(feeBps(kindOut("0x6d1e7cde53ba9467b783cb7c530ce054", ARB_USDC), config), 20);
  assert.equal(kindOut("0x00000000000000000000000000000000", ARB_ETH), "swap", "another coin is a swap");
  assert.equal(askFor("hl-to-arb").kind, "bridge");
});

test("the withdrawal window's card: out of the account only — Hyperliquid never a destination, the from side not a choice, RXN's fee on its own line in sight", () => {
  const page = readFileSync(new URL("../../components/trading/Bridge.tsx", import.meta.url), "utf8");
  assert.match(page, /withdraw\s*\?\s*\/\*[^*]*\*\/\s*picker\.side === 'from'\s*\?\s*chains\.filter\(\(c\) => c\.id === HYPERCORE\)\s*:\s*chains\.filter\(\(c\) => c\.to && c\.id !== HYPERCORE\)/);
  assert.match(page, /fixed=\{withdraw\}/);
  assert.match(page, /feeShown=\{withdraw\}/);
  assert.match(page, /if \(feeShown\) head\.push\(rxn\)/);
  assert.match(page, /from\.chain\.vm !== 'hypercore' && from\.token\.address === from\.chain\.native\.address/, "Hyperliquid's USDC pays no gas: «Max» keeps nothing back");
  const window = readFileSync(new URL("../../components/trading/Withdraw.tsx", import.meta.url), "utf8");
  assert.match(window, /<RelayPane embedded="withdraw" funds=\{funds\} \/>/, "the same card, not a copy");
  const send = readFileSync(new URL("../deposit/withdraw.ts", import.meta.url), "utf8");
  assert.match(send, /withdrawAction\(\{ destination: owner,/, "Hyperliquid's own bridge sends only to the wallet that signs");
  assert.match(send, /signWalletAction\(input\.provider, owner, 'withdraw', action\)/, "the wallet, proven the account's own — never the RXN key");
});

test("a withdrawal goes out of the USDC the account has: a unified account's spot; a standard one's perps — or its spot when that is where the money is", () => {
  assert.equal(withdrawUsdc({ unified: true, perps: 0n, spot: 0n }), "spot");
  assert.equal(withdrawUsdc({ unified: false, perps: 5_000_000_00n, spot: 0n }), "perps");
  assert.equal(withdrawUsdc({ unified: false, perps: 0n, spot: 1_470_000_000n }), "spot", "a sale for USDC landed on spot, the perps hold none");
  assert.equal(withdrawUsdc({ unified: false, perps: 1n, spot: 1_470_000_000n }), "perps", "some on the perps: as before");
  assert.equal(withdrawUsdc({ unified: false, perps: null, spot: 1_470_000_000n }), "perps", "not read yet: as before");
  assert.equal(withdrawUsdc({ unified: false, perps: 0n, spot: 0n }), "perps");
});
