import { test } from "node:test";
import assert from "node:assert/strict";

import { bridgeRatesOf } from "../legal/values.ts";
import { feeBps, feeConfig } from "./fees.ts";

// The Terms state the bridge's rates (lib/legal/values.ts), read outside the trading door: the same reading as here.
test("the legal pages read the bridge's rates exactly as the bridge charges them", () => {
  const to = "0x" + "a".repeat(40);
  const envs = [{}, { RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10" }, { RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10", RXN_BRIDGE_FEE_RECIPIENT: to }, { RXN_BRIDGE_SWAP_BPS: "101", RXN_BRIDGE_BRIDGE_BPS: "1.5", RXN_BRIDGE_FEE_RECIPIENT: ` ${to} ` }, { RXN_BRIDGE_SWAP_BPS: " 7 ", RXN_BRIDGE_FEE_RECIPIENT: "nope" }];
  for (const env of envs) {
    const config = feeConfig(env);
    assert.deepEqual(bridgeRatesOf(env), { swapBps: feeBps("swap", config), bridgeBps: feeBps("bridge", config) }, JSON.stringify(env));
  }
});
