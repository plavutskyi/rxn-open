/**
 * A market agent from rxn.gg: read once at start from `GET /api/agents?id=`, or the server does not start —
 * an agent that ran untagged would earn its creator nothing. Never without the person's own key and mandate.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

const { loadMarketAgent, main } = await import("../src/cli.ts");

const answer = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const AGENT = { id: "trend-rider", n: 2, name: "Trend Rider", pitch: "Follows the trend.", strategy: "Long BTC above the 20 average.", markets: ["BTC", "ETH"], maxLeverage: 5, lossUsd: 100, days: 14, house: true };

test("an agent rxn.gg names is loaded whole; anything else is refused in words", async () => {
  const loaded = await loadMarketAgent("trend-rider", answer(200, { open: true, agent: AGENT }));
  assert.deepEqual(loaded, { id: "trend-rider", n: 2, name: "Trend Rider", pitch: "Follows the trend.", strategy: "Long BTC above the 20 average.", markets: ["BTC", "ETH"], maxLeverage: 5 });
  assert.match(await loadMarketAgent("trend-rider", answer(404, { error: "No agent has this address." })), /has no agent «trend-rider» \(HTTP 404\)/);
  assert.match(await loadMarketAgent("trend-rider", answer(200, { agent: { ...AGENT, id: "other" } })), /not an agent/);
  assert.match(await loadMarketAgent("trend-rider", answer(200, { agent: { ...AGENT, n: 0 } })), /not an agent/);
  assert.match(await loadMarketAgent("../etc", answer(200, { agent: AGENT })), /3 to 20 of a–z/);
  assert.match(
    await loadMarketAgent("trend-rider", async () => {
      throw new Error("offline");
    }),
    /did not answer.*offline/,
  );
});

test("RXN_MCP_AGENT never runs without trading on, the person's key and mandate", async () => {
  const written = [];
  const write = process.stderr.write;
  process.stderr.write = (chunk) => (written.push(String(chunk)), true);
  try {
    assert.equal(await main([], { RXN_MCP_AGENT: "trend-rider" }), 1);
    assert.equal(await main([], { RXN_MCP_AGENT: "trend-rider", RXN_MCP_TRADING: "1" }), 1);
  } finally {
    process.stderr.write = write;
  }
  assert.match(written.join(""), /set RXN_MCP_TRADING=1 with your agent key and mandate/);
  assert.match(written.join(""), /runs a market agent with your own key: set RXN_AGENT_KEY_FILE and RXN_MANDATE/);
});
