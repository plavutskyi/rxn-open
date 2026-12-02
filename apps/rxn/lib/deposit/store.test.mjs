import { test } from "node:test";
import assert from "node:assert/strict";

import { APP_FIRST_ASSET } from "../app-shell.ts";

/**
 * The deposit window in RXN for Android (`lib/app-shell.ts`): a first opening is Crypto with SOL picked; the
 * person's own choice, a path asked for by name and a browser tab are left as they were.
 */

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => void map.set(k, String(v)), map };
}

test("the deposit window in the app: Crypto with SOL first; the person's choice and a browser tab are left alone", async () => {
  process.env.NEXT_PUBLIC_RXN_DEPOSITS = "arbitrum,unit,exchange";
  const store = storage();
  globalThis.sessionStorage = store;
  try {
    const { useDeposit } = await import("./store.ts");
    // A browser tab: the first path the build names, nothing picked.
    useDeposit.getState().show();
    assert.deepEqual([useDeposit.getState().path, useDeposit.getState().asset], ["arbitrum", null]);
    useDeposit.setState({ open: false, path: null, asset: null });
    // The app: Crypto (Unit) with SOL.
    store.setItem("rxn.app.v1", "android");
    useDeposit.getState().show();
    assert.deepEqual([useDeposit.getState().path, useDeposit.getState().asset], ["unit", APP_FIRST_ASSET]);
    // The person picks BTC and Arbitrum: the next opening keeps both.
    useDeposit.getState().pickAsset("btc");
    useDeposit.getState().pick("arbitrum");
    useDeposit.getState().hide();
    useDeposit.getState().show();
    assert.deepEqual([useDeposit.getState().path, useDeposit.getState().asset], ["arbitrum", "btc"]);
    // A path asked for by name wins in the app too.
    useDeposit.setState({ open: false, path: null, asset: null });
    useDeposit.getState().show("exchange");
    assert.equal(useDeposit.getState().path, "exchange");
  } finally {
    delete globalThis.sessionStorage;
  }
});
