/**
 * The catalog build: what Claude's connector directory connects to. It reads and checks only —
 * twelve read tools, each with a title and its hints, and no tool that signs, sends or moves money; it
 * refuses every switch that would add one; its answers fit a chat; its calls keep a pace; the HTTP transport says every
 * failure in words; the pages the directory links to — the server, the privacy policy, the terms — are served beside
 * `/mcp`. And every tool of every build carries the hints the directory reads.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { buildServer, CATALOG_LIMITS } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { createMcpServer, newSession } = await import("../src/protocol.ts");
const { serveHttp, addressOf, SESSION_IDLE_MS } = await import("../src/http.ts");
const { createLimiter, MAX_KEYS } = await import("../src/rate.ts");
const { childEnv } = await import("./shell.mjs");
const { pageAt } = await import("../src/pages.ts");
const { PRIVACY, TERMS, LEGAL } = await import("../src/legal.ts");
const { main } = await import("../src/cli.ts");
const { obj, str, int } = await import("../src/schema.ts");
const { recordedVenue, NOW } = await import("./venue.mjs");

const READ_TOOLS = ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events"];

function catalog(options = {}) {
  const venue = recordedVenue();
  const now = options.now ?? (() => NOW);
  return { venue, server: buildServer({ network: "mainnet", catalog: true, now, hl: createHl({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9 }), ...options.build }) };
}
const list = async (server) => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, newSession("l"))).result.tools;

test("the catalog build: the twelve read tools only — each with a title and readOnlyHint, none that signs, sends, previews or executes", async () => {
  const { server } = catalog();
  const tools = await list(server);
  assert.deepEqual(tools.map((t) => t.name), READ_TOOLS);
  for (const t of tools) {
    assert.ok(t.name.length <= 64 && /^[a-z][a-z0-9_]*$/.test(t.name), t.name);
    assert.ok(t.title && t.annotations.title === t.title, `${t.name}: a title, in the annotations too`);
    assert.deepEqual([t.annotations.readOnlyHint, t.annotations.destructiveHint, t.annotations.openWorldHint], [true, false, true], t.name);
    assert.ok(/\bUse it\b/.test(t.description), `${t.name}: says when to use it`);
    assert.ok(!/x402|paid call|execute_preview|preview_/i.test(t.description), `${t.name}: offers nothing this build cannot do`);
    assert.ok(!JSON.stringify(t.inputSchema).includes('"depth"'), `${t.name}: no paid parameter`);
  }
  const hello = await server.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, newSession("i"));
  assert.match(hello.result.instructions, /places none/);
  assert.match(hello.result.instructions, /outside the chat/);
  assert.match(hello.result.instructions, /not financial advice/);
  assert.equal(hello.result.serverInfo.websiteUrl, "https://rxn.gg");
  assert.ok(hello.result.serverInfo.description.length > 40);
  assert.deepEqual(server.limits, { maxResultChars: CATALOG_LIMITS.maxResultChars, callsPerMinute: CATALOG_LIMITS.callsPerMinute });
});

test("the catalog build refuses orders and paid calls — in the server and on the command line, with the reason", async () => {
  const venue = recordedVenue();
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW });
  assert.throws(() => buildServer({ network: "mainnet", catalog: true, hl, trading: { signer: null, mandate: null } }), /reads and checks only/);
  assert.throws(() => buildServer({ network: "mainnet", catalog: true, hl, paywall: { gate: async () => ({ data: null }) } }), /reads and checks only/);
  const said = [];
  const write = process.stderr.write;
  process.stderr.write = (text) => (said.push(String(text)), true);
  try {
    for (const env of [{ RXN_MCP_TRADING: "1" }, { RXN_AGENT_KEY: "0xabc" }, { RXN_MANDATE: "m.json" }, { RXN_MCP_AGENT: "trend-rider" }, { RXN_MCP_X402: "1" }, { RXN_MCP_CATALOG: "1", RXN_MCP_TRADING: "true" }]) {
      assert.equal(await main(["--catalog"], env), 1, JSON.stringify(env));
    }
    assert.equal(await main(["--catalog", "--trading"], {}), 1);
    assert.equal(await main(["--catalog"], { RXN_MCP_RATE_SESSION: "fast" }), 1);
    assert.equal(await main(["--catalog"], { RXN_MCP_PUBLIC_URL: "http://mcp.rxn.gg/mcp" }), 1, "only https");
  } finally {
    process.stderr.write = write;
  }
  assert.ok(said.some((s) => /reads and checks only.*Remove RXN_MCP_TRADING/.test(s)), said.join(""));
  assert.ok(said.some((s) => /RXN_MCP_PUBLIC_URL/.test(s)));
});

test("every tool of every build says what it does to the world: a title, readOnlyHint, and destructiveHint where it acts", async () => {
  const venue = recordedVenue();
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW });
  const tools = await list(buildServer({ network: "mainnet", hl, now: () => NOW, trading: { signer: null, mandate: null } }));
  assert.equal(tools.length, 18);
  for (const t of tools) {
    assert.ok(t.title && typeof t.annotations.readOnlyHint === "boolean" && typeof t.annotations.destructiveHint === "boolean", t.name);
    if (t.annotations.readOnlyHint) assert.equal(t.annotations.destructiveHint, false, t.name);
  }
  const by = Object.fromEntries(tools.map((t) => [t.name, t]));
  assert.equal(by.execute_preview.annotations.destructiveHint, true, "sending an order always asks");
  for (const name of ["preview_order", "preview_close", "preview_cancel", "preview_protection"]) assert.equal(by[name].annotations.readOnlyHint, true, `${name}: nothing is sent`);
  assert.equal(by.get_mandate.annotations.readOnlyHint, false, "it keeps the Guard: it may place or move that stop");
  assert.match(by.get_mandate.description, /may place or move that one reduce-only protective stop/);
});

test("an answer past a chat's size is said with what to ask instead; a failure is never cut; the catalog's lists fit", async () => {
  const big = { name: "big", title: "Big", description: "Too much.", inputSchema: obj({ n: int("How many.") }), annotations: { readOnlyHint: true, destructiveHint: false }, run: async (args) => ({ data: { rows: Array.from({ length: args.n ?? 10 }, (_, i) => ({ i, pad: "x".repeat(90) })) } }) };
  const fails = { ...big, name: "fails", run: async () => ({ data: "y".repeat(500), error: true }) };
  const server = createMcpServer({ name: "t", title: "T", version: "0", instructions: "" }, [big, fails], { maxResultChars: 1_000 });
  const call = async (name, args) => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, newSession("s"))).result;
  assert.equal((await call("big", { n: 5 })).isError, undefined);
  const cut = await call("big", { n: 50 });
  assert.equal(cut.isError, true);
  assert.match(cut.structuredContent.error, /characters — more than this server puts into a chat \(1,000\)\. Ask for less/);
  assert.equal((await call("fails", {})).content[0].text.length, 500, "a failure's own words go as they are");
  const { server: rxn } = catalog();
  const session = newSession("c");
  for (const [name, args] of [["list_markets", { limit: 100 }], ["screen_markets", { limit: 100 }], ["get_candles", { coin: "BTC", interval: "1m", count: 500 }], ["get_funding", { coin: "BTC", hours: 168 }], ["get_order_book", { coin: "BTC", levels: 20 }]]) {
    const result = (await rxn.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)).result;
    assert.equal(result.isError, undefined, `${name}: ${result.content[0].text.slice(0, 120)}`);
    assert.ok(result.content[0].text.length <= CATALOG_LIMITS.maxResultChars, name);
  }
});

test("the pace: N tool calls a minute on one connection — then the words and when to ask again; another connection is not held", async () => {
  let clock = NOW;
  const echo = { name: "echo", title: "Echo", description: "Says it back.", inputSchema: obj({ text: str("What.") }), annotations: { readOnlyHint: true, destructiveHint: false }, run: async () => ({ data: { ok: true } }) };
  const server = createMcpServer({ name: "t", title: "T", version: "0", instructions: "" }, [echo], { callsPerMinute: 2, now: () => clock });
  const a = newSession("a");
  const call = async (session) => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "echo", arguments: {} } }, session)).result;
  assert.equal((await call(a)).isError, undefined);
  clock += 10_000;
  assert.equal((await call(a)).isError, undefined);
  const held = await call(a);
  assert.equal(held.isError, true);
  assert.match(held.structuredContent.error, /Too many calls on this connection: 2 a minute\. Ask again in 50 s\./);
  assert.equal(held.structuredContent.retryInSeconds, 50);
  assert.equal((await call(newSession("b"))).isError, undefined, "another connection");
  assert.deepEqual((await server.handle({ jsonrpc: "2.0", id: 2, method: "ping" }, a)).result, {}, "only tool calls are paced");
  clock += 50_000;
  assert.equal((await call(a)).isError, undefined, "a minute on, it fits again");
});

test("the limiter: a rolling minute per key; memory bounded — idle keys swept when the map is full", () => {
  let clock = 0;
  const limiter = createLimiter(3, () => clock);
  assert.deepEqual([limiter.take("k"), limiter.take("k"), limiter.take("k")], [0, 0, 0]);
  assert.equal(limiter.take("k"), 60_000);
  clock = 30_000;
  assert.equal(limiter.take("k"), 30_000, "not counted while held");
  clock = 60_001;
  assert.equal(limiter.take("k"), 0);
  assert.throws(() => createLimiter(0), /whole number/);
  const many = createLimiter(1, () => clock);
  for (let i = 0; i < MAX_KEYS; i += 1) many.take(`a${i}`);
  assert.equal(many.size(), MAX_KEYS);
  clock += 60_001;
  many.take("new");
  assert.equal(many.size(), 1, "a full map sheds what a minute left idle");
});

test("Streamable HTTP for the catalog: 429 past an address's pace with Retry-After and words; behind a proxy, the hop it wrote", async () => {
  const { server } = catalog();
  const http = await serveHttp(server, { host: "127.0.0.1", port: 0, perAddress: 3, trustProxy: true });
  const base = `http://127.0.0.1:${http.address().port}`;
  const init = (from) => fetch(`${base}/mcp`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `6.6.6.6, ${from}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) });
  try {
    for (let i = 0; i < 3; i += 1) assert.equal((await init("1.1.1.1")).status, 200);
    const held = await init("1.1.1.1");
    assert.equal(held.status, 429);
    assert.ok(Number(held.headers.get("retry-after")) > 0);
    const body = await held.json();
    assert.match(body.error.message, /Too many requests from this address: 3 a minute\. Try again in \d+ s\./);
    assert.ok(body.error.data.retryInSeconds > 0);
    assert.equal((await init("2.2.2.2")).status, 200, "another address; the client's own first hop is not trusted");
  } finally {
    http.close();
  }
  const req = (headers, remoteAddress = "9.9.9.9") => ({ headers, socket: { remoteAddress } });
  assert.equal(addressOf(req({ "x-forwarded-for": "1.2.3.4" })), "9.9.9.9", "no proxy trusted: the socket");
  assert.equal(addressOf(req({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }), true), "5.6.7.8");
});

test("Streamable HTTP: a browser page of an allowed origin gets CORS and the session id; any other site 403; a session an hour unused is gone", async () => {
  let clock = NOW;
  const { server } = catalog({ now: () => clock });
  const http = await serveHttp(server, { host: "127.0.0.1", port: 0, origins: ["https://claude.ai"], now: () => clock });
  const base = `http://127.0.0.1:${http.address().port}/mcp`;
  const post = (body, headers = {}) => fetch(base, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  try {
    const pre = await fetch(base, { method: "OPTIONS", headers: { origin: "https://claude.ai", "access-control-request-method": "POST" } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get("access-control-allow-origin"), "https://claude.ai");
    assert.match(pre.headers.get("access-control-allow-headers"), /mcp-session-id/);
    assert.equal((await fetch(base, { method: "OPTIONS", headers: { origin: "https://evil.example" } })).status, 403);
    const init = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, { origin: "https://claude.ai" });
    assert.equal(init.headers.get("access-control-expose-headers"), "mcp-session-id");
    const session = init.headers.get("mcp-session-id");
    const refused = await post({ jsonrpc: "2.0", id: 2, method: "ping" }, { "mcp-session-id": session, origin: "https://evil.example" });
    assert.equal(refused.status, 403);
    assert.match((await refused.json()).error.message, /another site/);
    clock += SESSION_IDLE_MS + 1;
    const gone = await post({ jsonrpc: "2.0", id: 3, method: "ping" }, { "mcp-session-id": session });
    assert.equal(gone.status, 404);
    assert.match((await gone.json()).error.message, /an hour unused.*Initialize again/);
    const wrong = await fetch(base.replace("/mcp", "/nope"));
    assert.equal(wrong.status, 404);
    assert.match((await wrong.json()).error.message, /answers MCP at \/mcp/);
  } finally {
    http.close();
  }
});

test("the pages: / lists every tool as tools/list does, with the limits; /privacy and /terms — locked down, nothing loaded from anywhere", async () => {
  const { server } = catalog();
  const http = await serveHttp(server, { host: "127.0.0.1", port: 0, perAddress: 600, publicUrl: "https://mcp.rxn.gg/mcp" });
  const base = `http://127.0.0.1:${http.address().port}`;
  try {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get("content-type"), /text\/html/);
    assert.match(home.headers.get("content-security-policy"), /default-src 'none'/);
    const html = await home.text();
    for (const t of server.tools) assert.ok(html.includes(`<code class="name">${t.name}</code>`), t.name);
    assert.equal((html.match(/kind read/g) ?? []).length, 12);
    assert.ok(html.includes("https://mcp.rxn.gg/mcp") && html.includes("60 tool calls a minute") && html.includes("600 requests a minute"));
    assert.ok(!/<script|src=|@import|url\(/i.test(html), "nothing loaded");
    for (const [path, text] of [["/privacy", PRIVACY], ["/terms", TERMS]]) {
      const page = await fetch(`${base}${path}`);
      assert.equal(page.status, 200);
      const body = await page.text();
      for (const s of text.sections) assert.ok(body.includes(s.heading), `${path}: ${s.heading}`);
      assert.ok(body.includes(LEGAL.contact) && body.includes(LEGAL.effective));
    }
    assert.equal((await fetch(`${base}/terms`, { method: "HEAD" })).status, 200);
  } finally {
    http.close();
  }
  assert.equal(pageAt("/nope", server), null);
  const odd = { name: "odd", title: "<b>Odd</b>", description: 'Says "<script>alert(1)</script>".', inputSchema: obj({}), annotations: { readOnlyHint: false, destructiveHint: true }, run: async () => ({ data: {} }) };
  const page = pageAt("/", createMcpServer({ name: "t", title: "T", version: "0", instructions: "" }, [odd]));
  assert.ok(!page.includes("<script>") && page.includes("&lt;script&gt;") && page.includes("&lt;b&gt;Odd"), "a tool's words are text, never markup");
  assert.match(page, /acts — asks first/);
});

test("the privacy policy says what the directory asks: collection, use, storage, sharing, retention, contact — and the README carries it", () => {
  const headings = PRIVACY.sections.map((s) => s.heading.toLowerCase()).join(" | ");
  for (const word of ["receives", "used", "sharing", "kept", "contact"]) assert.ok(headings.includes(word), word);
  const all = JSON.stringify(PRIVACY);
  assert.match(all, /api\.hyperliquid\.xyz/);
  assert.match(all, /no log of calls/);
  assert.match(JSON.stringify(TERMS), /not financial, investment, legal or tax advice/);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.match(readme, /^## Privacy Policy$/m);
  assert.match(readme, /\/privacy/);
});

test("the CLI's catalog build, as a host runs it: Streamable HTTP, the twelve tools, the pages, then it stops on a signal", async () => {
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const port = 39_000 + Math.floor(Math.random() * 2_000);
  const child = spawn(process.execPath, ["--no-warnings", cli, "--catalog", "--http", "--port", String(port)], { env: childEnv({ RXN_MCP_PUBLIC_URL: "https://mcp.rxn.gg/mcp" }), stdio: ["ignore", "ignore", "pipe"] });
  let said = "";
  child.stderr.on("data", (chunk) => (said += chunk));
  try {
    for (let i = 0; i < 100 && !said.includes("/mcp"); i += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.match(said, /catalog: read and check only · http:\/\/127\.0\.0\.1:\d+\/mcp \(https:\/\/mcp\.rxn\.gg\/mcp\)/);
    const base = `http://127.0.0.1:${port}`;
    const post = (body, headers = {}) => fetch(`${base}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify(body) });
    const init = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    const session = init.headers.get("mcp-session-id");
    assert.equal((await init.json()).result.protocolVersion, "2025-11-25");
    assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" }, { "mcp-session-id": session })).status, 202);
    const tools = (await (await post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { "mcp-session-id": session, "mcp-protocol-version": "2025-11-25" })).json()).result.tools;
    assert.deepEqual(tools.map((t) => t.name), READ_TOOLS);
    assert.equal((await fetch(`${base}/privacy`)).status, 200);
  } finally {
    child.kill("SIGTERM");
  }
});
