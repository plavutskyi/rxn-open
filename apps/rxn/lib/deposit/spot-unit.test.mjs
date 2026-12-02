import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { destinationOk, outState, unitCoins } from "./spot-unit.ts";
import { waysOf, withdrawWaysOf } from "../deposits.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the spot page's Unit coins: BTC, ETH, SOL in that order, each with Unit's own minimum", () => {
  for (const network of ["mainnet", "testnet"]) {
    const coins = unitCoins(network);
    assert.deepEqual(coins.map((a) => a.symbol), ["BTC", "ETH", "SOL"], network);
    assert.deepEqual(coins.map((a) => a.min), [0.0003, 0.007, 0.12]);
  }
});

test("with the bridge on, the account's windows show Relay first — so the spot page never opens them: each coin's Unit way is its own", () => {
  /* What the windows do on a build with RXN_BRIDGE=on: Unit is not among their ways at all. */
  assert.deepEqual(waysOf(["unit", "arbitrum", "route", "exchange"], true), ["relay", "arbitrum"]);
  assert.deepEqual(withdrawWaysOf(true), ["relay", "arbitrum"]);
  /* The spot page's transfers open the coin's own Unit panel under its row, not those windows. */
  const live = read("../../components/trading/SpotProLive.tsx");
  assert.doesNotMatch(live, /useDeposit|useWithdraw|show\('unit'\)/, "no window of every way in from the spot page");
  assert.match(live, /<UnitIn owner=\{owner\} asset=\{a\}/);
  assert.match(live, /<UnitOut owner=\{owner\} asset=\{a\}/);
  const way = read("../../components/trading/spot-pro/UnitWay.tsx");
  /* The deposit's minimum stands right under the address it is about. */
  assert.match(way, /<AddressBox value=\{asked\.value\.address\}[^\n]*\/>\s*<p className=\{s\.unitMin\} data-testid="spot-unit-min">/);
  assert.match(way, /depositAddress\(HL\.network, asset, owner/, "the address for this very coin");
  assert.match(way, /withdrawalAddress\(HL\.network, asset, destination/, "the way back for this very coin and address");
});

test("a withdrawal address must be one of the coin's chain", () => {
  const [btc, eth, sol] = unitCoins("mainnet");
  assert.equal(destinationOk(btc, " bc1pxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh ", "mainnet"), true, "trimmed");
  assert.equal(destinationOk(btc, "0x00000000000000000000000000000000000000a1", "mainnet"), false, "an EVM address for BTC");
  assert.equal(destinationOk(btc, "tb1pxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh", "mainnet"), false, "a testnet address on mainnet");
  assert.equal(destinationOk(eth, "0x00000000000000000000000000000000000000a1", "mainnet"), true);
  assert.equal(destinationOk(sol, "0x00000000000000000000000000000000000000a1", "mainnet"), false);
  assert.equal(destinationOk(sol, "So11111111111111111111111111111111111111112", "mainnet"), true);
});

test("the withdrawal form, in the order a person would fix it", () => {
  const min = 30_000n; /* 0.0003 BTC in sats */
  const base = { free: 100_000n, min, units: 50_000n, fresh: false, usdc: 5 };
  assert.equal(outState({ ...base, free: null }), "reading");
  assert.equal(outState({ ...base, free: 0n }), "none");
  assert.equal(outState({ ...base, free: 20_000n }), "short", "under Unit's minimum: nothing can go back");
  assert.equal(outState({ ...base, fresh: true, usdc: 0.5 }), "activation", "a new address and no USDC for its fee");
  assert.equal(outState({ ...base, fresh: true, usdc: null }), "ready", "the USDC not read: not said to be missing");
  assert.equal(outState({ ...base, units: null }), "amount");
  assert.equal(outState({ ...base, units: 10_000n }), "minimum", "an order under the minimum");
  assert.equal(outState({ ...base, units: 200_000n }), "balance");
  assert.equal(outState(base), "ready");
});
