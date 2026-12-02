import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * The deposit window where the build offers the bridge: it opens on Relay's card; a way that is no longer on
 * screen — Unit, the exchange — is never the one it opens on, whatever the person used before or a link asks for.
 */

test("with the bridge the window opens on Relay; a hidden way is never opened, remembered or picked", async () => {
  process.env.NEXT_PUBLIC_RXN_DEPOSITS = "unit,arbitrum,exchange";
  process.env.NEXT_PUBLIC_RXN_BRIDGE = "on";
  const map = new Map([["rxn.deposit.v1", "unit"]]);
  globalThis.localStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)) };
  globalThis.sessionStorage = { getItem: () => null, setItem: () => undefined };
  try {
    const { WAYS } = await import("../deposits.ts");
    assert.deepEqual(WAYS, ["relay", "arbitrum"]);
    const { useDeposit } = await import("./store.ts");
    useDeposit.getState().show();
    assert.equal(useDeposit.getState().path, "relay", "Unit, remembered from before, is not on screen: Relay");
    useDeposit.setState({ open: false, path: null });
    useDeposit.getState().show("exchange");
    assert.equal(useDeposit.getState().path, "relay", "the exchange asked for by name is not on screen either");
    useDeposit.getState().pick("unit");
    assert.equal(useDeposit.getState().path, "relay");
    useDeposit.getState().pick("arbitrum");
    assert.equal(useDeposit.getState().path, "arbitrum", "Hyperliquid's own bridge stays a choice");
    useDeposit.setState({ open: false, path: null });
    useDeposit.getState().show();
    assert.equal(useDeposit.getState().path, "arbitrum", "and the person's choice is kept");
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});
