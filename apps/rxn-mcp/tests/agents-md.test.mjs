/**
 * Rxn.gg/agents.md (`apps/rxn/lib/seo/agents-md.ts`) says this server's tools, their arguments, its Skills and
 * how each app adds it. The site cannot import this package; this package imports the site's reads already — so the
 * file is held to the server here: the same twelve read tools in the same order, the four verdicts in the
 * order the server lists them with the arguments it takes, the six trade tools with their own arguments and which of
 * them are required, the Skills in `skills/`, and the lines the configs in `configs/` say.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const { readTools } = await import("../src/tools/read.ts");
const { verdictTools } = await import("../src/tools/verdicts.ts");
const { TRADE_SCHEMAS } = await import("../src/trading/contract.ts");
const { BUILD_PLACEHOLDER: CLIENT_BUILD } = await import("../src/clients.ts");
const { agentsMd, APPS, BUILD_PLACEHOLDER, connectLines, READ_RETURNS, SKILLS, TRADE_TOOLS, VERDICT_RETURNS } = await import("../../rxn/lib/seo/agents-md.ts");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("agents.md names the server's twelve read tools, in its order, each with what it returns", () => {
  const tools = readTools({ paywall: null });
  assert.equal(tools.length, 12);
  assert.deepEqual(Object.keys(READ_RETURNS), tools.map((t) => t.name));
  for (const tool of tools) assert.ok(READ_RETURNS[tool.name].length > 20, tool.name);
});

test("agents.md names the server's four verdicts, in its order, with the arguments each tool takes", () => {
  const tools = verdictTools({});
  assert.equal(tools.length, 4);
  assert.deepEqual(Object.keys(VERDICT_RETURNS), tools.map((t) => t.name));
  /* Every switch off: the file as a build without any of them. */
  const flags = new Proxy({}, { has: () => true, get: () => false });
  const text = agentsMd({ flags, packageName: null });
  for (const tool of tools) {
    assert.ok(VERDICT_RETURNS[tool.name].length > 20, tool.name);
    assert.equal(tool.annotations.readOnlyHint, true, tool.name);
    const row = text.split("\n").find((l) => l.startsWith(`| \`${tool.name}\` |`));
    assert.ok(row, `${tool.name}: its row`);
    const required = new Set(tool.inputSchema.required ?? []);
    for (const field of Object.keys(tool.inputSchema.properties ?? {})) assert.ok(row.includes(`\`${field}${required.has(field) ? "" : "?"}\``), `${tool.name}: ${field}`);
  }
  // The switch the file names is the one the server reads.
  assert.ok(read("src/cli.ts").includes("RXN_VERDICTS=1 node src/cli.ts"));
  assert.ok(text.includes("`RXN_VERDICTS=1`"));
});

test("agents.md names the server's six trade tools, with their own arguments and which are required", () => {
  assert.deepEqual(TRADE_TOOLS.map((t) => t.name).sort(), Object.keys(TRADE_SCHEMAS).sort());
  const source = read("src/trading/tools.ts");
  for (const tool of TRADE_TOOLS) {
    assert.ok(source.includes(`name: '${tool.name}'`), `${tool.name} is a tool of the server`);
    const schema = TRADE_SCHEMAS[tool.name];
    const required = new Set(schema.required ?? []);
    assert.deepEqual(tool.takes, Object.keys(schema.properties ?? {}).map((f) => (required.has(f) ? f : `${f}?`)), tool.name);
  }
});

test("agents.md names the package's Skills, and each app's line is the one its config says", () => {
  const folders = readdirSync(new URL("../skills", import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.deepEqual(SKILLS.map((s) => s.name).sort(), folders.sort());
  assert.equal(BUILD_PLACEHOLDER, CLIENT_BUILD);
  // Until the package is on npm: the build on the person's computer, as `npm run sync` writes the configs.
  const configs = read("configs/README.md");
  const lines = Object.fromEntries(connectLines(null));
  assert.deepEqual(Object.keys(lines), [...APPS]);
  for (const app of ["Claude Code", "Codex", "Gemini CLI"]) assert.ok(configs.includes(lines[app]), `${app}: ${lines[app]}`);
  const json = JSON.parse(read("configs/cursor.mcp.json"));
  assert.deepEqual(json, JSON.parse(read("configs/claude-desktop.json")));
  for (const app of ["Cursor", "Claude Desktop"]) assert.deepEqual(JSON.parse(lines[app].match(/`(\{.+\})`$/)[1]), json, app);
  assert.ok(json.mcpServers.rxn.args.includes(BUILD_PLACEHOLDER));
});
