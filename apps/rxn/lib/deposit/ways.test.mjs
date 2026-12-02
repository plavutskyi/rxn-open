import { test } from "node:test";
import assert from "node:assert/strict";

import { solanaWaysOf, waysOf } from "../deposits.ts";
import { useDeposit } from "./store.ts";

/**
 * The ways in for an account opened with a Solana wallet. On a build with the bridge the window is Relay's
 * card and Hyperliquid's bridge from Arbitrum — both paid by an EVM wallet, which such an account does not have. In RXN
 * for Android on rxn.gg the third step of the Seeker's sign-in then had no button at all.
 */

test("an account opened with a Solana wallet gets the build's own paths that need no EVM transaction — whatever the bridge shows everyone else", () => {
  const production = ["unit", "arbitrum", "exchange"];
  assert.deepEqual(waysOf(production, true), ["relay", "arbitrum"], "the build's window with the bridge");
  assert.deepEqual(solanaWaysOf(production), ["unit", "exchange"], "a Solana wallet's: Unit's address and an exchange's withdrawal");
  // Relay's route offered: it is the way in, first, and Unit's address is not shown — USDC on the account in seconds, from cents up.
  assert.deepEqual(solanaWaysOf(["unit", "arbitrum", "route", "exchange"]), ["route", "exchange"]);
  assert.deepEqual(solanaWaysOf(["exchange", "route"]), ["route", "exchange"], "first, whatever the build's order");
  assert.deepEqual(solanaWaysOf(["unit", "route"]), ["route"]);
  assert.deepEqual(solanaWaysOf(["arbitrum"]), [], "only Hyperliquid's bridge: nothing this account can pay");
  assert.deepEqual(solanaWaysOf([]), []);
});

test("the deposit window follows the account's ways: only they open, and a way that is no longer the account's is let go", () => {
  const store = useDeposit.getState();
  assert.deepEqual(store.ways, [], "this test's build offers none");
  store.show("unit");
  assert.equal(useDeposit.getState().open, false, "no ways: no window");
  store.setWays(["unit", "exchange"]);
  store.show("relay");
  assert.deepEqual([useDeposit.getState().open, useDeposit.getState().path], [true, "unit"], "a way that is not the account's: its first");
  store.pick("relay");
  assert.equal(useDeposit.getState().path, "unit", "not picked");
  store.pick("exchange");
  assert.equal(useDeposit.getState().path, "exchange");
  store.hide();
  store.show();
  assert.equal(useDeposit.getState().path, "exchange", "the way last on screen is kept while it is the account's");
  // Another kind of account connected: the window on a way that is not its own closes, and opens on its own next time.
  store.setWays(["relay", "arbitrum"]);
  assert.deepEqual([useDeposit.getState().open, useDeposit.getState().path], [false, null]);
  store.show();
  assert.deepEqual([useDeposit.getState().open, useDeposit.getState().path], [true, "relay"]);
  store.hide();
  store.setWays(["relay", "arbitrum", "unit"]);
  assert.equal(useDeposit.getState().path, "relay", "a way still the account's stays");
  store.setWays([]);
});
