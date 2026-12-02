/**
 * The protocol and both transports: the handshake, versions, tools/list, a call with arguments out of its schema, an
 * unknown tool or method, notifications and batches; stdio line by line; Streamable HTTP with sessions, Origin, sizes.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";

const { createMcpServer, newSession, PROTOCOL_VERSIONS } = await import("../src/protocol.ts");
const { serveStdio } = await import("../src/stdio.ts");
const { serveHttp, originAllowed, MAX_BODY } = await import("../src/http.ts");
const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { recordedVenue, NOW } = await import("./venue.mjs");
const { obj, str } = await import("../src/schema.ts");

const echo = {
  name: "echo",
  title: "Echo",
  description: "Says it back.",
  inputSchema: obj({ text: str("What to say.", { maxLength: 10 }) }, ["text"]),
  annotations: { readOnlyHint: true },
  run: async (args) => ({ data: { said: args.text } }),
};
const server = createMcpServer({ name: "t", title: "T", version: "0", instructions: "x" }, [echo]);
const call = (message, session = newSession("s")) => server.handle(message, session);

test("initialize answers the client's version when spoken, else the server's own; ping; tools/list", async () => {
  const s = newSession("a");
  const hello = await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "c", version: "1" } } }, s);
  assert.equal(hello.result.protocolVersion, "2025-06-18");
  assert.deepEqual(hello.result.capabilities, { tools: { listChanged: false } });
  assert.equal(s.protocolVersion, "2025-06-18");
  const future = await call({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2099-01-01" } });
  assert.ok(PROTOCOL_VERSIONS.includes(future.result.protocolVersion));
  assert.deepEqual((await call({ jsonrpc: "2.0", id: 3, method: "ping" })).result, {});
  const list = await call({ jsonrpc: "2.0", id: 4, method: "tools/list" });
  assert.equal(list.result.tools[0].name, "echo");
  assert.equal(list.result.tools[0].annotations.readOnlyHint, true);
});

test("a call: checked against the tool's schema first — a field it did not declare, a missing one, a wrong type are said, never run", async () => {
  const good = await call({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "echo", arguments: { text: "hi" } } });
  assert.deepEqual(good.result.structuredContent, { said: "hi" });
  assert.equal(JSON.parse(good.result.content[0].text).said, "hi");
  for (const [args, words] of [[{}, /required/], [{ text: "hi", extra: 1 }, /not a field/], [{ text: 5 }, /string/], [{ text: "much too long" }, /too long/]]) {
    const bad = await call({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "echo", arguments: args } });
    assert.equal(bad.result.isError, true);
    assert.match(bad.result.content[0].text, words);
  }
  assert.equal((await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "nope" } })).error.code, -32602);
  assert.equal((await call({ jsonrpc: "2.0", id: 4, method: "resources/list" })).error.code, -32601);
  assert.equal((await call({ jsonrpc: "1.0", id: 5, method: "ping" })).error.code, -32600);
});

test("notifications and responses get no answer; a batch answers each request", async () => {
  assert.equal(await call({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal(await call({ jsonrpc: "2.0", id: 9, result: {} }), null);
  const batch = await call([{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }, { jsonrpc: "2.0", id: 2, method: "ping" }]);
  assert.deepEqual(batch.map((a) => a.id), [1, 2]);
});

test("stdio: one message a line, answers by id, a line that is not JSON is a parse error — nothing else on stdout", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = [];
  output.on("data", (chunk) => lines.push(...String(chunk).split("\n").filter(Boolean)));
  const done = serveStdio(server, input, output);
  input.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
  input.write("not json\n");
  input.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\r\n{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"echo","arguments":{"text":"a"}}}\n');
  input.end();
  await done;
  await new Promise((resolve) => setTimeout(resolve, 20));
  const answers = lines.map((l) => JSON.parse(l));
  assert.deepEqual(answers.find((a) => a.id === 1).result, {});
  assert.equal(answers.find((a) => a.error)?.error.code, -32700);
  assert.deepEqual(answers.find((a) => a.id === 2).result.structuredContent, { said: "a" });
  assert.equal(answers.length, 3, "the notification has no answer");
});

test("Origin: no Origin (not a browser) and this machine's pages pass; any other site is refused unless named", () => {
  assert.equal(originAllowed(undefined), true);
  assert.equal(originAllowed("http://localhost:6274"), true);
  assert.equal(originAllowed("http://127.0.0.1:3000"), true);
  assert.equal(originAllowed("https://evil.example"), false);
  assert.equal(originAllowed("http://localhost.evil.example"), false);
  assert.equal(originAllowed("https://claude.ai", ["https://claude.ai"]), true);
});

test("Streamable HTTP: initialize opens a session; later messages carry it; GET 405; DELETE closes; Origin, version, size", async () => {
  const http = await serveHttp(server, { host: "127.0.0.1", port: 0 });
  const base = `http://127.0.0.1:${http.address().port}/mcp`;
  const post = (body, headers = {}) => fetch(base, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  try {
    const init = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
    assert.equal(init.status, 200);
    const session = init.headers.get("mcp-session-id");
    assert.match(session, /^[0-9a-f-]{36}$/);
    assert.equal((await init.json()).result.protocolVersion, "2025-06-18");

    assert.equal((await post({ jsonrpc: "2.0", id: 2, method: "tools/list" })).status, 400, "no session");
    assert.equal((await post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { "mcp-session-id": "00000000-0000-0000-0000-000000000000" })).status, 404, "unknown session");
    const list = await post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { "mcp-session-id": session, "mcp-protocol-version": "2025-06-18" });
    assert.equal(list.status, 200);
    assert.equal((await list.json()).result.tools.length, 1);
    assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" }, { "mcp-session-id": session })).status, 202);
    assert.equal((await post({ jsonrpc: "2.0", id: 3, method: "ping" }, { "mcp-session-id": session, "mcp-protocol-version": "1999-01-01" })).status, 400);
    assert.equal((await post({ jsonrpc: "2.0", id: 3, method: "ping" }, { "mcp-session-id": session, origin: "https://evil.example" })).status, 403);
    assert.equal((await post("x".repeat(MAX_BODY + 10), { "mcp-session-id": session })).status, 413);
    assert.equal((await post("{oops", { "mcp-session-id": session })).status, 400);
    assert.equal((await fetch(base, { method: "GET" })).status, 405);
    assert.equal((await fetch(base, { method: "DELETE", headers: { "mcp-session-id": session } })).status, 204);
    assert.equal((await post({ jsonrpc: "2.0", id: 4, method: "ping" }, { "mcp-session-id": session })).status, 404, "closed");
    assert.equal((await fetch(`http://127.0.0.1:${http.address().port}/healthz`)).status, 200);
  } finally {
    http.close();
  }
});

test("RXN's server lists plain-English tools with closed schemas; read only by default — no tool that sends, signs or moves money", async () => {
  const venue = recordedVenue();
  const rxn = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW }), now: () => NOW });
  const { result } = await rxn.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, newSession("r"));
  const names = result.tools.map((t) => t.name);
  assert.deepEqual(names, ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events"]);
  for (const tool of result.tools) {
    assert.equal(tool.inputSchema.type, "object");
    assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
    assert.equal(tool.annotations.readOnlyHint, true, tool.name);
    assert.ok(tool.description.length > 60 && !/engine|api\/v1/i.test(tool.description), tool.name);
  }
  assert.ok(!names.some((n) => /withdraw|transfer|deposit|send|bridge/i.test(n)));
});

test("an unknown version gets the newest this server speaks; batches end with 2025-06-18", async () => {
  const s = newSession("v");
  const hello = await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2099-01-01" } }, s);
  assert.equal(hello.result.protocolVersion, PROTOCOL_VERSIONS[0]);
  const batch = await call([{ jsonrpc: "2.0", id: 2, method: "ping" }], s);
  assert.equal(batch.error.code, -32600);
  const old = newSession("o");
  await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, old);
  assert.equal((await call([{ jsonrpc: "2.0", id: 2, method: "ping" }], old)).length, 1);
});

test("Streamable HTTP with a token: every request carries «Authorization: Bearer» — without it, 401", async () => {
  const { tokenMatches } = await import("../src/http.ts");
  const token = "a".repeat(32);
  assert.equal(tokenMatches(`Bearer ${token}`, token), true);
  assert.equal(tokenMatches(`Bearer ${"b".repeat(32)}`, token), false);
  assert.equal(tokenMatches(undefined, token), false);
  const http = await serveHttp(server, { host: "127.0.0.1", port: 0, token });
  const base = `http://127.0.0.1:${http.address().port}/mcp`;
  const init = (headers) => fetch(base, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) });
  try {
    assert.equal((await init({})).status, 401);
    assert.equal((await init({ authorization: "Bearer nope" })).status, 401);
    assert.equal((await init({ authorization: `Bearer ${token}` })).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${http.address().port}/`)).status, 404, "a server with a key shows no page");
  } finally {
    http.close();
  }
});
