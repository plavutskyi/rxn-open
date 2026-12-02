/**
 * A mainnet build whose deployment does not say `RXN_PAUSED=false` (or `close`) — rxn.gg's preview, or a paused mainnet —
 * trades nothing: whatever code asks, nothing is sent to `/exchange` (the route's 404 — `tests/door.test.mjs`). The flags
 * are set here, before the modules are read, as `buildEnv` writes them for such a build, whatever shell runs it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "mainnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "off";

const { buildEnv, HL, tradingOf } = await import("../network.ts");
const { NotTradingError, postExchange } = await import("./venue.ts");

test("a mainnet build without RXN_PAUSED=false does not trade", () => {
  assert.equal(HL.network, "mainnet");
  assert.equal(HL.trading, false);
  assert.equal(tradingOf("mainnet", undefined), false, "a deployment that says nothing is the preview");
  assert.equal(tradingOf("mainnet", "true"), false, "and so is a paused one");
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_TRADING, process.env.NEXT_PUBLIC_RXN_TRADING, "the flag set above is the one such a build writes");
});

test("a build that does not trade sends nothing to /exchange, whatever code asks", async () => {
  let called = false;
  await assert.rejects(postExchange({ action: { type: "order" } }, undefined, async () => ((called = true), new Response("{}"))), NotTradingError);
  assert.equal(called, false);
});
