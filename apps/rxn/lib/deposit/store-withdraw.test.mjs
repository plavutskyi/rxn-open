import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * The withdrawal window: only where the build offers the bridge; it opens on Relay's card, and the person's own
 * choice of Hyperliquid's bridge to Arbitrum is kept.
 */

/* Read when the module loads: set before the first import. */
process.env.NEXT_PUBLIC_RXN_BRIDGE = "on";

test("the ways out: Relay and Hyperliquid's own bridge with the bridge, none without", async () => {
  const { withdrawWaysOf } = await import("../deposits.ts");
  assert.deepEqual(withdrawWaysOf(true), ["relay", "arbitrum"]);
  assert.deepEqual(withdrawWaysOf(false), [], "without the bridge the terminal stays as it was");
});

test("with the bridge the window opens on Relay; Arbitrum, once picked, is kept", async () => {
  const map = new Map();
  globalThis.localStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)) };
  globalThis.sessionStorage = { getItem: () => null, setItem: () => undefined };
  try {
    const { WITHDRAW_WAYS } = await import("../deposits.ts");
    assert.deepEqual(WITHDRAW_WAYS, ["relay", "arbitrum"]);
    const { useWithdraw } = await import("./store.ts");
    useWithdraw.getState().show();
    assert.equal(useWithdraw.getState().open, true);
    assert.equal(useWithdraw.getState().path, "relay");
    useWithdraw.getState().pick("arbitrum");
    assert.equal(map.get("rxn.withdraw.v1"), "arbitrum");
    useWithdraw.getState().hide();
    useWithdraw.setState({ path: null });
    useWithdraw.getState().show();
    assert.equal(useWithdraw.getState().path, "arbitrum", "the person's choice is kept");
    useWithdraw.getState().pick("unit");
    assert.equal(useWithdraw.getState().path, "arbitrum", "no way out that is not offered");
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});

test("an account opened with a Solana wallet: SOL back to that wallet first, Relay's card beside it, never Arbitrum", async () => {
  const { solanaWithdrawWaysOf, WITHDRAW_WAYS } = await import("../deposits.ts");
  assert.deepEqual(solanaWithdrawWaysOf(["unit", "arbitrum", "exchange"], ["relay", "arbitrum"]), ["unit", "relay"], "production's paths with the bridge");
  assert.deepEqual(solanaWithdrawWaysOf(["arbitrum"], ["relay", "arbitrum"]), ["relay"], "no Unit in the build: Relay's card alone");
  assert.deepEqual(solanaWithdrawWaysOf(["unit"], []), ["unit"], "without the bridge, Unit's way back still");
  assert.deepEqual(solanaWithdrawWaysOf([], []), []);
  // Relay's route in and Relay's card out: the way back is Relay's card alone — no Unit minimum, no dollar for a new address.
  assert.deepEqual(solanaWithdrawWaysOf(["unit", "arbitrum", "route", "exchange"], ["relay", "arbitrum"]), ["relay"], "Relay both ways");
  assert.deepEqual(solanaWithdrawWaysOf(["unit", "route"], []), ["unit"], "the route without the bridge's card: Unit's way back still");
  const { useWithdraw } = await import("./store.ts");
  const store = () => useWithdraw.getState();
  store().hide();
  store().setWays(["unit", "relay"]);
  assert.deepEqual([store().open, store().path], [false, null], "a way on screen that is not the account's is let go");
  store().show();
  assert.equal(store().path, "unit", "the window opens on SOL's way back");
  store().pick("arbitrum");
  assert.equal(store().path, "unit", "Arbitrum is not this account's");
  store().pick("relay");
  assert.equal(store().path, "relay");
  store().pick("unit");
  /* Another kind of account connected: the build's ways again, and SOL's way goes with the Solana account. */
  store().setWays(WITHDRAW_WAYS);
  assert.deepEqual([store().open, store().path, store().ways], [false, null, WITHDRAW_WAYS]);
  store().show("unit");
  assert.equal(store().path, "relay", "no SOL's way for an EVM account");
});

test("another account picked while the wallet signs: the window stays to show the answer, and the way goes once it is shut", async () => {
  const { WITHDRAW_WAYS } = await import("../deposits.ts");
  const { useWithdraw } = await import("./store.ts");
  const store = () => useWithdraw.getState();
  store().setWays(["unit", "relay"]);
  store().show("unit");
  useWithdraw.setState({ signing: true });
  store().setWays(WITHDRAW_WAYS);
  assert.deepEqual([store().open, store().path], [true, "unit"], "not closed under the wallet's window");
  useWithdraw.setState({ signing: false });
  store().hide();
  store().show();
  assert.equal(store().path, "relay", "on the next opening, only this account's ways");
});
