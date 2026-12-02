/**
 * In RXN's MCP server: Elysium's five read tools — none unless `RXN_ELYSIUM_READS` is on; on, after the twelve
 * read tools in every build, the catalog's too (they only read), each with its title, hints and when to use it; calls
 * answered from the shared reads on recorded sources, within the sources' own budgets and never Hyperliquid's weight —
 * over HTTP each caller within its share of them; the way out with no figure of Relay's cost; the switch read strictly;
 * the RPC's own address never printed or inherited.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { main } = await import("../src/cli.ts");
const { createElysiumSources, ELYSIUM_READ_NAMES, memoryShares, callerLimitOf, sharesPerCaller } = await import("../src/tools/elysium.ts");
const { childEnv } = await import("./shell.mjs");
const { ELYSIUM_NOW, HEAD, KNTQ, OWN_RPC, recordedElysium } = await import("../../rxn/lib/reads/elysium/recorded.mjs");

const READ_TOOLS = ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events"];
const ELYSIUM_TOOLS = ["elysium_network", "elysium_new_tokens", "elysium_token", "elysium_bridge_flows", "elysium_price_gap"];

function server(build = {}, { budgets, fail, shares = null } = {}) {
  const venue = recordedElysium({ fail });
  const now = () => ELYSIUM_NOW;
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now });
  const elysium = createElysiumSources({ fetch: venue.fetch, now, rpcUrl: OWN_RPC, budgets });
  return { venue, hl, elysium, server: buildServer({ network: "mainnet", hl, now, elysium, elysiumShares: shares, ...build }) };
}
const list = async (s) => (await s.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, newSession("l"))).result.tools;
/** A tool call; `caller` — the network address it comes from over HTTP (none — stdio). */
const call = async (s, name, args = {}, caller) => (await s.handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } }, newSession("c"), undefined, caller)).result;

test("off by default: no Elysium tool in any build", async () => {
  const venue = recordedElysium();
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now: () => ELYSIUM_NOW });
  for (const build of [{}, { catalog: true }, { readOnly: true }]) {
    const names = (await list(buildServer({ network: "mainnet", hl, now: () => ELYSIUM_NOW, ...build }))).map((t) => t.name);
    assert.deepEqual(names, READ_TOOLS, JSON.stringify(build));
  }
  assert.deepEqual(ELYSIUM_READ_NAMES, ELYSIUM_TOOLS);
});

test("on: the five tools after the twelve, in every build — the catalog's too — read only, each saying when to use it", async () => {
  for (const build of [{}, { readOnly: true }, { catalog: true }]) {
    const { server: s } = server(build);
    const tools = await list(s);
    assert.deepEqual(tools.map((t) => t.name), [...READ_TOOLS, ...ELYSIUM_TOOLS], JSON.stringify(build));
    for (const t of tools.slice(READ_TOOLS.length)) {
      assert.ok(t.title && t.annotations.title === t.title, t.name);
      assert.deepEqual([t.annotations.readOnlyHint, t.annotations.destructiveHint, t.annotations.idempotentHint, t.annotations.openWorldHint], [true, false, true, true], t.name);
      assert.match(t.description, /\bUse it\b/, t.name);
      assert.doesNotMatch(t.description, /x402|paid|execute_preview|preview_|\bsafe\b|scam|rug/i, t.name);
      // What the answer carries is said where an agent chooses the tool; no way out is promised fast or cheap, and no token named canonical that Elysium's documentation does not name.
      assert.match(t.description, /source, asOf and Elysium’s block height/, t.name);
      assert.doesNotMatch(t.description, /\b(fast|cheap|instant|quick)\w*|kHYPE/i, t.name);
      assert.equal(t.inputSchema.additionalProperties, false, t.name);
    }
    const hello = await s.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, newSession("i"));
    assert.match(hello.result.instructions, /Elysium \(Kinetiq's L2 for Hyperliquid, chain 99901/);
    assert.match(hello.result.instructions, /a DEX pool's \(poolPriceUsd\), not an oracle's.*Leaving Elysium has two ways: through Relay it costs what a quote of the amount says at that moment — no answer gives a figure for it — and through its own bridge it takes about 7 days, with no fee for speed: a gap is not profit/);
    // No figure of Relay's cost anywhere an agent reads before it calls: Relay quoted −8.3 % out of Elysium on 11 November 2026, past the «5–7 %» once written here.
    for (const text of [hello.result.instructions, ...tools.map((t) => t.description)]) assert.doesNotMatch(text, /\d\s*%[^.]*Relay|Relay[^.]*\d\s*%|leftAfterRelay/, text.slice(0, 80));
    if (build.catalog) assert.match(hello.result.instructions, /places none/);
  }
});

test("calls: the shared reads' answers as JSON, failures in words, a spent budget with when to ask again — Hyperliquid's weight untouched", async () => {
  const { server: s, hl, venue } = server({ catalog: true }, { budgets: { geckoterminal: 2 } });
  const token = await call(s, "elysium_token", { address: KNTQ });
  assert.equal(token.isError, undefined, token.content[0].text.slice(0, 200));
  assert.equal(token.structuredContent.canonical, "KNTQ");
  assert.deepEqual(token.structuredContent.block, { height: HEAD.latest, at: new Date(ELYSIUM_NOW).toISOString(), ageSec: 0, rpc: "own" });
  assert.equal(token.structuredContent.poolPriceUsd, 48.91);
  assert.equal(token.structuredContent.holders.top10Pct, 61.42);
  assert.deepEqual(JSON.parse(token.content[0].text), token.structuredContent);
  assert.equal(hl.spent(), 0, "no Hyperliquid weight for a token");
  const spent = await call(s, "elysium_new_tokens");
  assert.equal(spent.isError, true);
  assert.match(spent.structuredContent.error, /budget for GeckoTerminal is spent/);
  assert.ok(spent.structuredContent.retryInSeconds >= 1);
  const bad = await call(s, "elysium_token", { address: "0x12" });
  assert.equal(bad.isError, true, "an address that is not one never reaches a source");
  // With GeckoTerminal's budget spent a token no pool shows is not «no such token»: when to ask again.
  const unsure = await call(s, "elysium_token", { address: "0x9999999999999999999999999999999999999999" });
  assert.equal(unsure.isError, true);
  assert.ok(unsure.structuredContent.retryInSeconds >= 1);
  const none = await call(server({ catalog: true }).server, "elysium_token", { address: "0x9999999999999999999999999999999999999999" });
  assert.equal(none.isError, true);
  assert.match(none.content[0].text, /elysium_new_tokens lists the newest pools/);
  const network = await call(s, "elysium_network");
  assert.equal(network.structuredContent.block.rpc, "own");
  assert.doesNotMatch(network.content[0].text, /secret-key|rpc\.example/);
  for (const name of ["elysium_bridge_flows", "elysium_price_gap"]) {
    const answer = await call(s, name);
    assert.equal(answer.isError, undefined, name);
    assert.equal(answer.structuredContent.block.height, HEAD.latest, name);
    assert.ok(answer.structuredContent.asOf && answer.structuredContent.source, name);
  }
  const gap = await call(s, "elysium_price_gap");
  assert.equal(gap.structuredContent.wayOut.relayCostPct, undefined, "no figure of Relay's cost");
  assert.doesNotMatch(gap.content[0].text, /leftAfterRelay|relayCost|relayReadOn/);
  assert.equal(gap.structuredContent.wayOut.bridgeDays, 7);
  // The RPC silent: the tool still answers, with no block and the reason in words.
  const quiet = server({ catalog: true }, { fail: { rpcOwn: "down", rpcPublic: "down" } });
  const unstamped = await call(quiet.server, "elysium_bridge_flows");
  assert.equal(unstamped.isError, undefined);
  assert.equal(unstamped.structuredContent.block, null);
  assert.match(unstamped.structuredContent.warnings[0], /^Elysium RPC did not answer\. No block height/);
  assert.ok(venue.asked.every((a) => !/\/exchange/.test(a.url)), "nothing is ever sent");
});

test("over HTTP each caller its share of a source: one address spends its quarter of GeckoTerminal and is told when to ask again — another is still answered, and what is kept is answered to all", async () => {
  const shares = memoryShares(() => ELYSIUM_NOW);
  const { server: s, venue } = server({ catalog: true }, { shares });
  assert.equal(callerLimitOf("geckoterminal"), 6, "a quarter of GeckoTerminal's 25 a minute");
  const gecko = () => venue.asked.filter((a) => a.url.includes("geckoterminal")).length;
  // Three tokens, two requests of GeckoTerminal each: this address's six.
  for (const n of [1, 2, 3]) assert.ok(await call(s, "elysium_token", { address: `0x${String(n).repeat(40)}` }, "203.0.113.7"));
  assert.equal(gecko(), 6);
  const refused = await call(s, "elysium_token", { address: KNTQ }, "203.0.113.7");
  assert.equal(refused.isError, true);
  assert.match(refused.structuredContent.error, /^This address asked GeckoTerminal for its share this minute \(6 requests\); what is kept on the server is still answered\.$/);
  assert.ok(refused.structuredContent.retryInSeconds >= 1);
  assert.equal(gecko(), 6, "nothing went out on the refused call");
  // Another address is answered from its own share.
  const other = await call(s, "elysium_token", { address: KNTQ }, "198.51.100.4");
  assert.equal(other.isError, undefined, other.content[0].text.slice(0, 200));
  assert.equal(other.structuredContent.canonical, "KNTQ");
  // What another address's call keeps is answered to the spent one, charged nothing.
  const kept = await call(s, "elysium_token", { address: KNTQ }, "203.0.113.7");
  assert.equal(kept.isError, undefined, "kept on the server: answered");
  // Over stdio — no caller — the server is one person's: no share.
  const own = server({ catalog: true });
  for (const n of [1, 2, 3, 4]) assert.equal((await call(own.server, "elysium_token", { address: `0x${String(n).repeat(40)}` })).structuredContent?.retryInSeconds, undefined);
});

test("the command line: the switch strictly, mainnet only, an RPC of one's own over https — and its address never said", async () => {
  const said = [];
  const write = process.stderr.write;
  process.stderr.write = (text) => (said.push(String(text)), true);
  try {
    assert.equal(await main([], { RXN_ELYSIUM_READS: "maybe" }), 1);
    assert.equal(await main(["--testnet"], { RXN_ELYSIUM_READS: "1" }), 1);
    assert.equal(await main([], { RXN_ELYSIUM_READS: "1", RXN_ELYSIUM_RPC: "http://rpc.example/key" }), 1);
  } finally {
    process.stderr.write = write;
  }
  assert.ok(said.some((s) => /RXN_ELYSIUM_READS=maybe: a switch is 1 \(on\) or 0 \(off\)/.test(s)), said.join(""));
  assert.ok(said.some((s) => /without --testnet/.test(s)));
  assert.ok(said.some((s) => /RXN_ELYSIUM_RPC is an https:\/\/ address/.test(s)));
  assert.ok(said.every((s) => !s.includes("rpc.example/key")), "the address is never printed back");

  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const lines = [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, { jsonrpc: "2.0", id: 2, method: "tools/list" }];
  for (const args of [["--read-only"], ["--catalog"]]) {
    const served = spawnSync(process.execPath, ["--no-warnings", cli, ...args], { env: childEnv({ RXN_ELYSIUM_READS: "1", RXN_ELYSIUM_RPC: "https://elysium.rpc.example/v1/secret-key-123" }), input: lines.map((l) => `${JSON.stringify(l)}\n`).join(""), encoding: "utf8", maxBuffer: 1 << 24 });
    assert.equal(served.status, 0, served.stderr);
    assert.deepEqual(JSON.parse(served.stdout.trim().split("\n")[1]).result.tools.map((t) => t.name), [...READ_TOOLS, ...ELYSIUM_TOOLS], args.join(" "));
    assert.match(served.stderr, /Elysium reads \(own RPC\)/);
    assert.doesNotMatch(served.stderr + served.stdout, /secret-key/);
  }
  const plain = spawnSync(process.execPath, ["--no-warnings", cli, "--read-only"], { env: childEnv({ RXN_ELYSIUM_READS: "1" }), input: lines.map((l) => `${JSON.stringify(l)}\n`).join(""), encoding: "utf8" });
  assert.match(plain.stderr, /Elysium reads \(public RPC\)/);
});

test("on 127.0.0.1 behind a proxy it trusts, the server serves the world — each forwarded address its own share too", () => {
  assert.equal(sharesPerCaller({ http: true, host: "0.0.0.0", trustProxy: false }), true, "served beyond this machine");
  assert.equal(sharesPerCaller({ http: true, host: "127.0.0.1", trustProxy: true }), true, "behind a proxy that names each caller");
  assert.equal(sharesPerCaller({ http: true, host: "localhost", trustProxy: true }), true);
  assert.equal(sharesPerCaller({ http: true, host: "127.0.0.1", trustProxy: false }), false, "one person's own server");
  assert.equal(sharesPerCaller({ http: false, host: "0.0.0.0", trustProxy: true }), false, "stdio is one person's");
});
