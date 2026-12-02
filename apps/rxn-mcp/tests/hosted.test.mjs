/**
 * RXN's hosted MCP server at rxn.gg/mcp and this package are one server where they overlap: the hosted one
 * serves this package's twelve read tools — the same names, titles, words and schemas — and its `preview_order` without a
 * key, with the same arguments and the same answer on the same recorded Hyperliquid, less what only a session keeps (the
 * preview's id and how long it stands). Both are built from one core (`apps/rxn/lib/mcp/`).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { recordedVenue, NOW } = await import("./venue.mjs");
const { buildHostedServer } = await import("../../rxn/lib/mcp/hosted.ts");
const { createMarketData } = await import("../../rxn/lib/reads/market.ts");

function both() {
  const venue = recordedVenue();
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW });
  const now = () => NOW;
  const local = buildServer({ network: "mainnet", hl, now, trading: { signer: null, mandate: null } });
  const hosted = buildHostedServer({ hl, markets: createMarketData(hl, now), now }, "https://rxn.gg");
  const call = async (server, name, args) => {
    const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, newSession("s"));
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { local, hosted, call, venue };
}

const list = async (server) => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, newSession("l"))).result.tools;

test("the hosted server's read tools are this package's, word for word; its preview_order takes the same arguments", async () => {
  const { local, hosted } = both();
  const mine = await list(local);
  const theirs = await list(hosted);
  const reads = theirs.filter((t) => t.name !== "preview_order");
  assert.equal(reads.length, 12);
  for (const tool of reads) assert.deepEqual(tool, mine.find((t) => t.name === tool.name), tool.name);
  const preview = theirs.find((t) => t.name === "preview_order");
  assert.deepEqual(preview.inputSchema, mine.find((t) => t.name === "preview_order").inputSchema);
  assert.equal(preview.annotations.readOnlyHint, true);
  assert.ok(!theirs.some((t) => ["execute_preview", "get_mandate", "preview_close", "preview_cancel", "preview_protection"].includes(t.name)));
  /* The README names what the hosted server lists, and says it is live — as it is (receipts add `verify_receipt`). */
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const section = readme.slice(readme.indexOf("## Hosted at rxn.gg/mcp"), readme.indexOf("## Skills"));
  assert.match(section, /^## Hosted at rxn\.gg\/mcp — nothing to install \(live\)$/m);
  assert.equal(Number(/its `tools\/list` answers with\s+(\d+) tools — (\d+) while its receipts are on/.exec(section)?.[1]), theirs.length);
  assert.equal(Number(/(\d+) while its receipts are on, `verify_receipt`/.exec(section)?.[1]), theirs.length + 1);
  assert.doesNotMatch(section, /until then the address is a 404|Not released before/);
});

test("a preview without a key answers alike on both — the quote, the full price, the Guard and the link that fills the whole ticket", async () => {
  const { local, hosted, call, venue } = both();
  for (const args of [
    { coin: "BTC", side: "long", marginUsd: 50, leverage: 3 },
    { coin: "BTC", side: "short", type: "limit", price: 120_000, coins: 0.002, tp: 100_000, sl: 125_000, leverage: 4, margin: "cross" },
    { coin: "ETH", side: "long", type: "stop", trigger: 4_500, riskUsd: 30, sl: 4_300 },
    { coin: "xyz:TSLA", side: "short", type: "limit", price: 460, coins: 0.1, leverage: 2, postOnly: true },
  ]) {
    const a = await call(local, "preview_order", args);
    const b = await call(hosted, "preview_order", args);
    assert.equal(a.error, false, JSON.stringify(a.data));
    assert.equal(b.error, false, JSON.stringify(b.data));
    const { previewId, expiresAt, ...kept } = a.data;
    const { asOf, ...said } = b.data;
    assert.match(previewId, /^[0-9a-f-]{36}$/);
    assert.ok(expiresAt && asOf);
    assert.deepEqual(said, kept, JSON.stringify(args));
    assert.equal(new URL(b.data.sign.url).searchParams.get("type"), args.type ?? "market");
  }
  assert.equal(venue.sent.length, 0, "neither sends anything");
});
