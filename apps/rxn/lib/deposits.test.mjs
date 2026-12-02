import { test } from "node:test";
import assert from "node:assert/strict";

import { DEPOSITS, depositOrigins, depositsOf } from "./deposits.ts";

test("mainnet offers a way to deposit only when the deployment names it — each on its own, after its own canary", () => {
  assert.deepEqual(depositsOf("mainnet", true, undefined), []);
  assert.deepEqual(depositsOf("mainnet", true, ""), []);
  assert.deepEqual(depositsOf("mainnet", true, "all"), [], "no word turns on every way at once");
  assert.deepEqual(depositsOf("mainnet", true, "arbitrum"), ["arbitrum"]);
  assert.deepEqual(depositsOf("mainnet", true, "exchange, unit ,ROUTE,arbitrum,typo"), ["unit", "arbitrum", "route", "exchange"], "the window's order, whatever the order named");
});

test("a testnet build offers every way that moves test money; the router has no Hyperliquid testnet", () => {
  assert.deepEqual(depositsOf("testnet", true, undefined), ["unit", "arbitrum", "exchange"]);
  assert.deepEqual(depositsOf("testnet", true, "route,unit"), ["unit"]);
});

test("a build without the trading code offers none: the window lives with the wallet", () => {
  assert.deepEqual(depositsOf("mainnet", false, "unit,arbitrum,route,exchange"), []);
  assert.deepEqual(depositsOf("testnet", false, undefined), []);
  assert.deepEqual(DEPOSITS, [], "the tests' build names none");
});

test("the services each way talks to", () => {
  assert.deepEqual(depositOrigins("mainnet", ["unit"]), ["https://api.hyperunit.xyz"]);
  assert.deepEqual(depositOrigins("testnet", ["exchange"]), ["https://api.hyperunit-testnet.xyz"]);
  assert.deepEqual(depositOrigins("mainnet", ["arbitrum", "route"]), []);
});

test("the deposit window's ways: with the bridge, Relay first and only Hyperliquid's own Arbitrum beside it", async () => {
  const { waysOf } = await import("./deposits.ts");
  // Production today: unit, arbitrum and exchange, and the bridge on — Relay's card, then Arbitrum; Unit and the
  // exchange stay in the code, not on screen (one way to deposit).
  assert.deepEqual(waysOf(["unit", "arbitrum", "exchange"], true), ["relay", "arbitrum"]);
  assert.deepEqual(waysOf(["unit", "exchange"], true), ["relay"], "no Arbitrum named: Relay alone");
  assert.deepEqual(waysOf(["unit", "arbitrum", "route", "exchange"], true), ["relay", "arbitrum"], "the old router never shows beside Relay");
  // Without the bridge, the window as it was.
  assert.deepEqual(waysOf(["unit", "arbitrum", "exchange"], false), ["unit", "arbitrum", "exchange"]);
  // A build that offers no deposit (no trading code) offers no window, bridge or not.
  assert.deepEqual(waysOf([], true), []);
});
