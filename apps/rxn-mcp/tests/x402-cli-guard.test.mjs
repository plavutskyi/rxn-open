/**
 * x402 (off by default; prices a proposal), the CLI's refusals around the key, and the package's guard: what it may
 * import of RXN, what it never does (a page, a wallet, a store; `/exchange` from a read tool).
 */

import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { atomic, createPaywall, paymentRequired, PROPOSED_PRICES_USD, PAYMENT_META, PAYMENT_RESPONSE_META, USDC } = await import("../src/x402.ts");
const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { main } = await import("../src/cli.ts");
const { recordedVenue, NOW } = await import("./venue.mjs");
const { AGENT_KEY } = await import("./keys.mjs");

const PAY_TO = "0x00000000000000000000000000000000000000cc";
const config = { payTo: PAY_TO, network: "eip155:8453", facilitator: "https://facilitator.test", prices: PROPOSED_PRICES_USD };

test("x402 prices: a proposal, in USDC's smallest unit, on Base; no receiving address — no paywall", () => {
  assert.deepEqual(PROPOSED_PRICES_USD, { history: "0.002", "screener-depth": "0.005" });
  assert.equal(atomic("0.002"), "2000");
  assert.equal(atomic("1"), "1000000");
  assert.throws(() => atomic("0.0000001"));
  const required = paymentRequired(config, "history");
  assert.equal(required.x402Version, 2);
  assert.deepEqual(required.accepts[0], { scheme: "exact", network: "eip155:8453", amount: "2000", asset: USDC["eip155:8453"], payTo: PAY_TO, maxTimeoutSeconds: 120, extra: { name: "USD Coin", version: "2" } });
  assert.throws(() => createPaywall({ ...config, payTo: "" }), /receiving address/);
});

function paidServer(facilitator) {
  const venue = recordedVenue();
  const fetchImpl = async (url, init) => {
    if (String(url).startsWith("https://facilitator.test")) return new Response(JSON.stringify(facilitator(String(url).split("/").pop(), JSON.parse(init.body))), { status: 200 });
    return venue.fetch(url, init);
  };
  const paywall = createPaywall(config, fetchImpl);
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW, budget: 1e9 }), now: () => NOW, paywall });
  const session = newSession("p");
  return async (args, meta) => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_candles", arguments: args, ...(meta ? { _meta: meta } : {}) } }, session)).result;
}

test("a paid call: no payment — the payment required; verified — served, then settled, the settlement in _meta; refused — required again; a failed call is never charged", async () => {
  const seen = [];
  const call = paidServer((path, body) => {
    seen.push(path);
    if (path === "verify") return body.paymentPayload === "good" ? { isValid: true, payer: "0x1" } : { isValid: false, invalidReason: "insufficient_funds" };
    return { success: true, transaction: "0xabc", network: "eip155:8453", payer: "0x1" };
  });
  const free = await call({ coin: "BTC", interval: "1h", count: 100 });
  assert.equal(free.isError, undefined, "500 candles or fewer are free");
  const unpaid = await call({ coin: "BTC", interval: "1m", count: 2000 });
  assert.equal(unpaid.isError, true);
  assert.equal(unpaid.structuredContent.accepts[0].amount, "2000");
  const paid = await call({ coin: "BTC", interval: "1m", count: 2000 }, { [PAYMENT_META]: "good" });
  assert.equal(paid.isError, undefined);
  assert.equal(paid.structuredContent.candles.length, 2000);
  assert.equal(paid._meta[PAYMENT_RESPONSE_META].transaction, "0xabc");
  assert.deepEqual(seen, ["verify", "settle"], "verified before the work, settled after it");
  const refused = await call({ coin: "BTC", interval: "1m", count: 2000 }, { [PAYMENT_META]: "bad" });
  assert.equal(refused.isError, true);
  assert.match(refused.structuredContent.error, /insufficient_funds/);
  seen.length = 0;
  const failed = await call({ coin: "NOPE", interval: "1m", count: 2000 }, { [PAYMENT_META]: "good" });
  assert.equal(failed.isError, true);
  assert.ok(!seen.includes("settle"), "a call that fails is not charged");
});

async function quiet(run) {
  const write = process.stderr.write;
  const notes = [];
  process.stderr.write = (chunk) => (notes.push(String(chunk)), true);
  try {
    return { code: await run(), notes: notes.join("") };
  } finally {
    process.stderr.write = write;
  }
}

test("the CLI: an agent key is never served to the network, never used without a mandate, and leaves the process's environment", async () => {
  process.env.RXN_AGENT_KEY = AGENT_KEY;
  const exposed = await quiet(() => main(["--http", "--host", "0.0.0.0"], { RXN_MCP_TRADING: "1", RXN_AGENT_KEY: AGENT_KEY }));
  assert.equal(exposed.code, 1);
  assert.match(exposed.notes, /never served to the network/);
  assert.equal(process.env.RXN_AGENT_KEY, undefined, "dropped from the environment once read");
  assert.ok(!exposed.notes.includes(AGENT_KEY.slice(2, 20)), "the key is never printed");
  const unbound = await quiet(() => main([], { RXN_MCP_TRADING: "1", RXN_AGENT_KEY: AGENT_KEY }));
  assert.equal(unbound.code, 1);
  assert.match(unbound.notes, /needs the mandate/);
  const dir = mkdtempSync(join(tmpdir(), "rxn-mcp-"));
  writeFileSync(join(dir, "m.json"), JSON.stringify({ account: "0x1" }));
  const broken = await quiet(() => main([], { RXN_MCP_TRADING: "1", RXN_AGENT_KEY: AGENT_KEY, RXN_MANDATE: join(dir, "m.json") }));
  assert.match(broken.notes, /the mandate: account/);
  const tokenless = await quiet(() => main(["--http"], { RXN_MCP_TRADING: "1", RXN_AGENT_KEY: AGENT_KEY }));
  assert.match(tokenless.notes, /RXN_MCP_TOKEN/);
  const weight = await quiet(() => main([], { RXN_MCP_WEIGHT: "5000" }));
  assert.match(weight.notes, /RXN_MCP_WEIGHT/);
});

test("the CLI's mandate helper prints the typed data for the person's wallet — nothing signed, nothing kept", async () => {
  const out = [];
  const write = process.stdout.write;
  process.stdout.write = (chunk) => (out.push(String(chunk)), true);
  try {
    const { code } = await quiet(() => main(["mandate", "--account", "0x00000000000000000000000000000000000000aa", "--agent", "0x00000000000000000000000000000000000000bb", "--max-loss", "50", "--max-leverage", "3", "--markets", "BTC,ETH", "--days", "7"], {}));
    assert.equal(code, 0);
  } finally {
    process.stdout.write = write;
  }
  const printed = JSON.parse(out.join(""));
  assert.equal(printed.sign.primaryType, "Mandate");
  assert.equal(printed.sign.message.maxLossUsd, "50");
  assert.equal(printed.sign.message.markets, "BTC,ETH");
  assert.match(printed.mandate.signature, /wallet’s signature/);
});

test("the CLI starts as node starts it: on Windows too it serves, says its version and ends with the code it means, cutting off no answer", () => {
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const version = spawnSync(process.execPath, ["--no-warnings", cli, "--version"], { encoding: "utf8" });
  assert.equal(version.status, 0);
  assert.match(version.stdout, /^\d+\.\d+\.\d+\s*$/);
  const refused = spawnSync(process.execPath, ["--no-warnings", cli, "mandate"], { encoding: "utf8" });
  assert.equal(refused.status, 1);
  const lines = [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, { jsonrpc: "2.0", id: 2, method: "tools/list" }, { jsonrpc: "2.0", id: 3, method: "ping" }];
  const served = spawnSync(process.execPath, ["--no-warnings", cli], { input: lines.map((l) => `${JSON.stringify(l)}\n`).join(""), encoding: "utf8", maxBuffer: 1 << 24 });
  assert.equal(served.status, 0);
  assert.deepEqual(served.stdout.trim().split("\n").map((l) => JSON.parse(l).id).sort(), [1, 2, 3]);
});

const SRC = new URL("../src/", import.meta.url);
function sources(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(new URL(`${entry.name}/`, dir)) : entry.name.endsWith(".ts") ? [new URL(entry.name, dir)] : []));
}

test("the guard: of RXN it imports only the engine and pure layers — never a page, a component, a store, the browser's key or wallet; no other package but viem (for the trading stage)", () => {
  /* Skills (`src/tools/skills.ts`): RXN's published skill files, `lib/skills/house.ts` — data over the engine's format. */
  /* Paper (`src/paper/`): Practice's pure layers — its account, book, rules, orders, journal, Guard and types — and the chart's candle parser; never its page module (`engine.ts`) or its stores. */
  /* The MCP core shared with the hosted server at rxn.gg/mcp: the protocol, the pace, the read tools' words and the keyless preview. */
  /* Sub-builders: the site's own signer wrapper (`lib/trading/sub-builders.ts`) — pure, the engine alone under it. */
  /* The market wire: its shared read and the calendar's pure feed. */
  /* Receipts: the MCP core's wrapper and check, the receipt, its key and its check among the shared reads. */
  /* The prediction reads: the Predictions tab's pure readers — HIP-4's list, an AGG event's shape, an address's shares, the ticket's fee rate. */
  const allowed = [/^\.\.\/(\.\.\/)*rxn\/lib\/predictions\/(agg-event|held|hip4|paper)\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/mcp\/(protocol|rate|read-tools|preview|receipts)\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/reads\/(error|hl|market|account|read|schema|verdicts|wire|receipt|receipt-key|verify|trail)\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/reads\/elysium\/(chain|read|sources|share|switch)\.ts$/, /^\.\.\/(\.\.\/)*rxn\/engine\//, /^\.\.\/(\.\.\/)*rxn\/lib\/trading\/tools\//, /^\.\.\/(\.\.\/)*rxn\/lib\/trading\/unified\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/trading\/sub-builders\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/agents\/tag\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/skills\/house\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/(market\/(classes|markets|names)|screener\/screen|spot\/(pairs|basis)|calendar\/(events|schedule|sessions|wire)|book\/book)\.ts$/, /^\.\.\/(\.\.\/)*rxn\/lib\/(practice\/(account|book|rules|drafts|ledger|guard|types)|chart\/hyperliquid)\.ts$/];
  for (const file of sources()) {
    const text = readFileSync(file, "utf8");
    for (const [, spec] of text.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      if (spec.startsWith("node:")) continue;
      if (spec === "viem" || spec === "viem/accounts") {
        assert.ok(/trading\/crypto\.ts$/.test(file.pathname), `viem only through the trading stage's one module: ${file.pathname}`);
        continue;
      }
      if (spec.startsWith("./") || (spec.startsWith("../") && !spec.includes("rxn/"))) continue;
      assert.ok(allowed.some((rule) => rule.test(spec)), `${file.pathname.split("rxn-mcp/")[1]} imports ${spec}`);
    }
    const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.ok(!/components\/|lib\/trading\/(store|key|approvals|io|venue)\.ts|zustand|react/.test(code), file.pathname);
  }
});

/* The reads this server shares with rxn.gg/v1 (`apps/rxn/lib/reads/`): held to the same rule from where they live now. */
const READS = new URL("../../rxn/lib/reads/", import.meta.url);
const RXN = new URL("../../rxn/", import.meta.url);
/* Elysium's reads live beside them, under the same rule. */
const ELYSIUM_READS_DIR = new URL("elysium/", READS);
const readFiles = () => [...readdirSync(READS).filter((name) => name.endsWith(".ts")).map((name) => new URL(name, READS)), ...readdirSync(ELYSIUM_READS_DIR).filter((name) => name.endsWith(".ts")).map((name) => new URL(name, ELYSIUM_READS_DIR))];
/* The MCP core this package shares with the hosted server at rxn.gg/mcp: held to the same rule — the hosted server's own transport (`serve.ts`, `server.ts`) is the site's, never this package's. */
const MCP_CORE = new URL("../../rxn/lib/mcp/", import.meta.url);
const coreFiles = () => ["protocol.ts", "rate.ts", "read-tools.ts", "preview.ts", "receipts.ts"].map((name) => new URL(name, MCP_CORE));

test("the guard: the shared reads (apps/rxn/lib/reads) import only the engine and the same pure layers — never a page, a component, a store, a key, a wallet or a package", () => {
  /* The verdicts take the ticket's own pure adapter of the best venue and its cost guard's thresholds. */
  /* The market wire takes the calendar's own pure feed (`lib/calendar/wire.ts`). */
  /* Elysium's reads take chain 99901 and its bridge's days from where the bridge declares them once — a pure module. */
  /* The trail of an answer's reads (`trail.ts`) is the one module that holds Node's async context — nothing else of Node. */
  const allowed = [/^engine\/[a-z0-9-]+\.ts$/, /^lib\/reads\/[a-z-]+\.ts$/, /^lib\/reads\/elysium\/[a-z-]+\.ts$/, /^lib\/reads\/elysium\/sell-check\/runtime\.ts$/,/^lib\/bridge\/elysium\.ts$/, /^lib\/trading\/tools\//, /^lib\/trading\/unified\.ts$/, /^lib\/trading\/(best-venue|cost-guard)\.ts$/, /^lib\/(market\/(classes|markets|names|lines)|screener\/screen|spot\/(pairs|basis)|calendar\/(events|schedule|sessions|wire)|book\/book)\.ts$/];
  const files = readFiles();
  const names = files.map((f) => f.href.slice(READS.href.length));
  assert.ok(names.includes("read.ts") && names.includes("hl.ts") && names.includes("elysium/read.ts") && names.includes("elysium/sources.ts"));
  for (const file of files) {
    const name = file.href.slice(READS.href.length);
    const text = readFileSync(file, "utf8");
    for (const [, spec] of text.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      if (name === "trail.ts" && spec === "node:async_hooks") continue;
      /* A receipt's digest and its Ed25519 signature: Node's own crypto, nothing else of Node — its key only from the server's environment. */
      if ((name === "receipt.ts" || name === "receipt-key.ts") && spec === "node:crypto") continue;
      assert.ok(spec.startsWith("./") || spec.startsWith("../"), `lib/reads/${name} imports the package ${spec}`);
      const target = new URL(spec, file).href.slice(RXN.href.length);
      assert.ok(allowed.some((rule) => rule.test(target)), `lib/reads/${name} imports ${target}`);
    }
    const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.ok(!/components\/|lib\/trading\/(store|key|approvals|io|venue)\.ts|zustand|react|\.exchange\(|\/exchange/.test(code), `lib/reads/${name}`);
  }
});

test("the MCP core shared with the hosted server imports only the shared reads, the ticket's pure layers and the engine — never a page, a store, a key, a wallet or a package", () => {
  /* The keyless preview takes the ticket's full price and its link's own words (`lib/trading/full-price.ts`, `lib/trading/ticket-link.ts`). */
  const allowed = [/^engine\/[a-z0-9-]+\.ts$/, /^lib\/reads\/[a-z-]+\.ts$/, /^lib\/mcp\/(protocol|rate|read-tools|preview|receipts)\.ts$/, /^lib\/trading\/tools\//, /^lib\/trading\/(full-price|ticket-link)\.ts$/];
  for (const file of coreFiles()) {
    const name = file.href.slice(MCP_CORE.href.length);
    const text = readFileSync(file, "utf8");
    for (const [, spec] of text.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      assert.ok(spec.startsWith("./") || spec.startsWith("../"), `lib/mcp/${name} imports the package ${spec}`);
      const target = new URL(spec, file).href.slice(RXN.href.length);
      assert.ok(allowed.some((rule) => rule.test(target)), `lib/mcp/${name} imports ${target}`);
    }
    const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.ok(!/components\/|lib\/trading\/(store|key|approvals|io|venue)\.ts|zustand|react|\.exchange\(|\/exchange/.test(code), `lib/mcp/${name}`);
  }
  /* The ticket's pure layers it reaches: the full price and the link import only the engine and the quote. */
  for (const name of ["full-price.ts", "ticket-link.ts"]) {
    const file = new URL(`lib/trading/${name}`, RXN);
    for (const [, spec] of readFileSync(file, "utf8").matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      const target = new URL(spec, file).href.slice(RXN.href.length);
      assert.ok(/^engine\/[a-z0-9-]+\.ts$/.test(target) || /^lib\/trading\/tools\//.test(target), `lib/trading/${name} imports ${target}`);
    }
  }
});

test("the guard: a read tool never reaches /exchange; only the trading stage sends, and only signed actions of the short list", () => {
  for (const file of [...sources(), ...readFiles(), ...coreFiles()]) {
    const text = readFileSync(file, "utf8");
    const sends = /\.exchange\(/.test(text);
    /* The trading stage: its trade tools, and the night watch's — whose every action the engine's gate checks first. */
    if (sends) assert.ok(/trading\/(tools|watch)\.ts$/.test(file.pathname), `${file.pathname} sends to /exchange`);
    assert.ok(!/withdraw3|usdSend|spotSend|usdClassTransfer|vaultTransfer|subAccountTransfer|sendAsset/.test(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), `${file.pathname} names a transfer`);
  }
});

test("rxn.gg/docs says what this server does for agents: its read tools, the ceiling on what an agent holds, the longest mandate", async () => {
  const { AGENTS } = await import("../../rxn/lib/docs.ts");
  const { MAX_MANDATE_MS, NOTIONAL_PER_LOSS } = await import("../src/trading/mandate.ts");
  const { readTools } = await import("../src/tools/read.ts");
  assert.equal(AGENTS.notionalPerLoss, NOTIONAL_PER_LOSS);
  assert.equal(AGENTS.maxDays * 86_400_000, MAX_MANDATE_MS);
  assert.equal(AGENTS.readTools, readTools({ hl: null, markets: null, now: Date.now, paywall: null }).length);
});
