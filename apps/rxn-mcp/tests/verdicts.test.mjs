/**
 * The four verdicts in the MCP server, on recorded Hyperliquid answers (`venue.mjs` with the verdicts' own
 * additions, `apps/rxn/lib/v1/verdicts-recorded.mjs`): none without `RXN_VERDICTS`, every build may serve them, they read
 * only, each answers as the REST route of the same name does, and `position_risk` reads a public account across dexes.
 * No network, no key; nothing is sent to `/exchange`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { VERDICT_NAMES } = await import("../src/tools/verdicts.ts");
const { recordedVenue, account, state, position, NOW } = await import("./venue.mjs");
const { childEnv } = await import("./shell.mjs");
const { verdictVenue } = await import("../../rxn/lib/v1/verdicts-recorded.mjs");
const { verdictInputs } = await import("../../rxn/lib/reads/verdicts.ts");
const { createHlReader } = await import("../../rxn/lib/reads/hl.ts");
const { createMarketData } = await import("../../rxn/lib/reads/market.ts");
const { serveV1, reserve } = await import("../../rxn/lib/v1/serve.ts");
const { memoryCache } = await import("../../rxn/lib/v1/cache.ts");
const { memoryWindow } = await import("../../rxn/lib/v1/window.ts");
const { sharedReader } = await import("../../rxn/lib/v1/fixed.ts");
const { VERDICT_ROUTES } = await import("../../rxn/lib/v1/routes.ts");

const TRADER = "0x00000000000000000000000000000000000000aa";
const UNIFIED = "0x00000000000000000000000000000000000000cc";

function accounts() {
  return {
    [TRADER]: account({
      dexes: {
        "": state(6_000, 1_200, [position("BTC", 0.05, 105_000, { leverage: 10, liquidation: 99_000 }), position("ETH", 2, 3_800, { type: "cross", leverage: 5, liquidation: 3_300 }), position("SOL", -20, 190, { type: "cross", leverage: 5, liquidation: 215 })], "220.0"),
        xyz: state(900, 400, [position("xyz:TSLA", -2, 430, { type: "cross", leverage: 3, liquidation: 465 })], "40.0"),
      },
    }),
    [UNIFIED]: account({
      mode: "unifiedAccount",
      dexes: { "": state(118_379.66, 0, [position("BTC", 1, 100_000, { type: "cross", leverage: 2, liquidation: 60_000, margin: 54_625 })]), xyz: state(38_945.68, 0, [position("xyz:SP500", 1, 7_600, { type: "cross", leverage: 2, liquidation: 4_000, margin: 3_422 })]) },
      spot: { balances: [{ coin: "USDC", token: 0, total: "277959.32725601", hold: "158932.046672", entryNtl: "0.0" }], tokenToAvailableAfterMaintenance: [[0, "149939.05222701"]] },
    }),
  };
}

function rxn(options = {}) {
  const venue = recordedVenue({ accounts: accounts() });
  const now = () => NOW;
  const fetch = verdictVenue(venue.fetch, now);
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch, now, budget: 1e9 }), now, paywall: null, ...options });
  const session = newSession("t");
  const list = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session)).result.tools;
  const tool = async (name, args = {}) => {
    const result = (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)).result;
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { venue, fetch, list, tool, now };
}

test("none without the switch; with it, the four verdicts after the reads in every build — the catalog's and --read-only's too — read only", async () => {
  const plain = await rxn().list();
  assert.equal(plain.length, 12);
  assert.ok(!plain.some((t) => VERDICT_NAMES.includes(t.name)));
  const inputs = verdictInputs();
  for (const options of [{ verdicts: true }, { verdicts: true, catalog: true }, { verdicts: true, readOnly: true }]) {
    const tools = await rxn(options).list();
    assert.deepEqual(tools.slice(12).map((t) => t.name), [...VERDICT_NAMES], JSON.stringify(options));
    for (const t of tools.slice(12)) {
      assert.deepEqual(t.annotations, { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
      assert.deepEqual(t.inputSchema, inputs[t.name]);
      assert.match(t.description, /Use it/);
      assert.doesNotMatch(t.description, /\bsafe\b|guarantee|profit/i);
    }
  }
});

test("cost_to_hold, pretrade_check, best_venue: the same answer as the REST route of the same name, on the same recorded Hyperliquid", async () => {
  const { fetch, tool, now } = rxn({ verdicts: true });
  const base = createHlReader({ network: "mainnet", fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on: true, verdicts: true, reads: { hl, markets: createMarketData(hl, now), now }, window: memoryWindow(), cache: memoryCache(), now, callerOf: (r) => r.url, origin: "https://rxn.gg" };
  const CALLS = [
    ["/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7", "cost_to_hold", { coin: "BTC", side: "long", sizeUsd: 10000, days: 7 }],
    ["/v1/markets/xyz:TSLA/pretrade?side=short&coins=3&leverage=5", "pretrade_check", { coin: "xyz:TSLA", side: "short", coins: 3, leverage: 5 }],
    ["/v1/assets/flx:TSLA/best-venue?side=long&sizeUsd=5000", "best_venue", { asset: "flx:TSLA", side: "long", sizeUsd: 5000 }],
  ];
  const routes = new Set();
  for (const [path, name, args] of CALLS) {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url), url.pathname.split("/").slice(2).map(decodeURIComponent), deps);
    assert.equal(response.status, 200, path);
    const answer = await tool(name, args);
    assert.equal(answer.error, false, name);
    assert.deepEqual(JSON.parse(await response.text()), answer.data, `${path} = ${name}`);
    routes.add(VERDICT_ROUTES.find((r) => r.read === name).path);
  }
  assert.equal(routes.size, VERDICT_ROUTES.length, "every route against its tool");
});

test("pretrade_check and best_venue say a HIP-3 market's facts: its deployer and oracle, growth mode, its cap, the cheaper venue and why", async () => {
  const { tool, venue } = rxn({ verdicts: true });
  const check = (await tool("pretrade_check", { coin: "xyz:TSLA", side: "long", sizeUsd: 1_000 })).data;
  assert.equal(check.leverage, 2, "RXN's default when not said");
  assert.equal(check.oracle.setBy, "the dex’s deployer");
  assert.equal(check.market.dexName, "XYZ");
  assert.equal(check.market.oiCapUsd, 41_000_000);
  assert.ok(check.warnings.some((w) => w.code === "OI_CAP" && /cap its deployer set/.test(w.words)));
  assert.ok(check.events.length > 0 && check.events.every((e) => typeof e.source === "string"), "Tesla has a calendar: US market hours");
  const btc = (await tool("pretrade_check", { coin: "BTC", side: "long", coins: 0.05, leverage: 40 })).data;
  assert.equal(btc.oracle.setBy, "Hyperliquid’s validators");
  assert.equal(btc.events.length, 0, "crypto has no calendar here");
  assert.ok(btc.warnings.some((w) => w.code === "LIQUIDATION_NEAR"));
  assert.match(btc.verdict, /^RXN’s ticket takes this long/);
  const cheaper = (await tool("best_venue", { asset: "flx:TSLA", side: "long", sizeUsd: 5_000 })).data;
  assert.equal(cheaper.best, "xyz:TSLA");
  assert.equal(cheaper.venues.length, 2);
  assert.ok(["price", "book", "fees", "growth"].includes(cheaper.saving.why));
  const one = (await tool("best_venue", { asset: "BTC", side: "long", sizeUsd: 5_000 })).data;
  assert.match(one.verdict, /trades on one venue/);
  const none = await tool("best_venue", { asset: "NOPE", side: "long", coins: 1 });
  assert.equal(none.error, true);
  assert.match(none.data, /list_markets/);
  assert.equal(venue.sent.length, 0, "nothing sent");
});

test("position_risk: every position on every dex, the cross ones of a dex draining one balance, the account together", async () => {
  const { tool, venue } = rxn({ verdicts: true });
  const r = (await tool("position_risk", { address: TRADER })).data;
  assert.equal(r.marginMode, "standard");
  assert.deepEqual(r.positions.map((p) => p.coin).sort(), ["BTC", "ETH", "SOL", "xyz:TSLA"]);
  const by = Object.fromEntries(r.positions.map((p) => [p.coin, p]));
  /* ETH pays, SOL (short) is paid: Hyperliquid's own cross account drains by both together. */
  assert.ok(by.ETH.fundingUsdPerHour > 0 && by.SOL.fundingUsdPerHour < 0);
  assert.equal(by.ETH.drainUsdPerHour, by.SOL.drainUsdPerHour);
  near(by.ETH.drainUsdPerHour, by.ETH.fundingUsdPerHour + by.SOL.fundingUsdPerHour, 3);
  /* The short on XYZ's cross account is its own pool. */
  assert.equal(by["xyz:TSLA"].drainUsdPerHour, by["xyz:TSLA"].fundingUsdPerHour);
  assert.equal(by.BTC.marginMode, "isolated");
  assert.ok(by.BTC.hoursToLiquidationByFunding > 0);
  assert.ok(by.BTC.liquidationAfterWeek.liquidation > by.BTC.liquidationAfterDay.liquidation, "paying funding, the long's liquidation rises toward the mark");
  assert.equal(r.total.positions, 4);
  /* The short on XYZ: 465 against a mark of 448.27 — 3.73 %, under the 5 % alarm. */
  assert.equal(r.total.nearest.coin, "xyz:TSLA");
  assert.equal(r.total.nearest.distancePct, 3.73);
  assert.equal(by["xyz:TSLA"].near, true);
  assert.equal(r.total.withinAlarm, 1);
  assert.match(r.verdict, /^4 positions worth \$/);
  assert.deepEqual(r.unanswered, []);
  assert.ok(r.source.reads.includes("clearinghouseState"));
  /* A unified account: one USDC balance behind Hyperliquid's perps and XYZ's — one pool. */
  const u = (await tool("position_risk", { address: UNIFIED })).data;
  assert.equal(u.marginMode, "unified");
  assert.equal(u.positions[0].drainUsdPerHour, u.positions[1].drainUsdPerHour);
  const empty = (await tool("position_risk", { address: "0x00000000000000000000000000000000000000dd" })).data;
  assert.equal(empty.verdict, "No open positions on any dex.");
  assert.equal(venue.sent.length, 0);
});

test("the switch is read strictly: a word that is neither on nor off refuses to start; on, tools/list has the verdicts", () => {
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const lines = [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, { jsonrpc: "2.0", id: 2, method: "tools/list" }];
  const input = lines.map((l) => `${JSON.stringify(l)}\n`).join("");
  const refused = spawnSync(process.execPath, ["--no-warnings", cli], { input, encoding: "utf8", env: childEnv({ HOME: "/nonexistent", RXN_VERDICTS: "maybe" }) });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /RXN_VERDICTS=maybe/);
  const served = spawnSync(process.execPath, ["--no-warnings", cli, "--read-only"], { input, encoding: "utf8", maxBuffer: 1 << 24, env: childEnv({ HOME: "/nonexistent", RXN_VERDICTS: "1" }) });
  assert.equal(served.status, 0, served.stderr);
  const tools = served.stdout.trim().split("\n").map((l) => JSON.parse(l)).find((m) => m.id === 2).result.tools.map((t) => t.name);
  assert.deepEqual(tools.slice(12), [...VERDICT_NAMES]);
});

function near(actual, expected, digits) {
  assert.ok(Math.abs(actual - expected) < 10 ** -digits, `${actual} ≠ ${expected}`);
}
