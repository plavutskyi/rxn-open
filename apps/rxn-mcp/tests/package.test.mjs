/**
 * The package as a person gets it: `--read-only` serves the read tools and nothing else; `connect` makes a key
 * on this machine and never prints it; the server reads a key from a file; `doctor` says what is wrong in words; the
 * Skills follow agentskills.io and promise nothing; the configs and manifests are made from `package.json`; and the
 * tarball `npm pack` makes — installed in an empty folder outside this repository — starts the server with one command
 * and holds nothing private.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { privateKeyToAccount } from "viem/accounts";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { main } = await import("../src/cli.ts");
const { connectCommand } = await import("../src/connect.ts");
const { runChecks } = await import("../src/doctor.ts");
const { mandateTypedData } = await import("../src/trading/mandate.ts");
const { BUILD_PLACEHOLDER, CLIENTS, commandFor, serverOf, cursorLink } = await import("../src/clients.ts");
const { launchOf, PACKAGE, PUBLISHED, RUN, runLine } = await import("../src/package.ts");
const { childEnv, runNpm } = await import("./shell.mjs");
const { recordedVenue, account, state, NOW } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

const ROOT = fileURLToPath(new URL("../", import.meta.url));
/* The bundle carries the chart core's paper executor (`@ryntra/core`, installed with the site): a tree without the core skips the build. */
const SKIP_BUNDLE = existsSync(new URL("../../rxn/node_modules/@ryntra/core/package.json", import.meta.url)) ? false : "the bundle carries the chart core (@ryntra/core), which is not in this tree";
const READ_TOOLS = ["list_markets", "screen_markets", "get_market", "get_order_book", "get_recent_trades", "get_candles", "get_funding", "get_spot_basis", "get_account", "size_for_risk", "quote_order", "get_events"];
const TRADE_TOOLS = ["get_mandate", "preview_order", "preview_close", "preview_cancel", "preview_protection", "execute_preview"];
const DAY = 86_400_000;
const owner = privateKeyToAccount(OWNER_KEY);
const AGENT = privateKeyToAccount(AGENT_KEY).address;

const temp = (name) => mkdtempSync(join(tmpdir(), `rxn-${name}-`));
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** A command that starts a package from npm: `npx -y <name>`, Gemini's `npx -- -y <name>`, or `npx` in a config. */
const NPX = /\bnpx (?:-- )?-y [@a-z0-9]|"npx"|'npx'/;
async function quiet(run) {
  const said = [];
  const write = process.stderr.write;
  process.stderr.write = (text) => (said.push(String(text)), true);
  try {
    return { code: await run(), said: said.join("") };
  } finally {
    process.stderr.write = write;
  }
}
async function signedMandate(over = {}) {
  const m = { account: owner.address.toLowerCase(), agent: AGENT.toLowerCase(), network: "mainnet", maxLossUsd: 50, maxLeverage: 3, markets: ["BTC", "ETH"], validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161, ...over };
  return { ...m, maxLossUsd: String(m.maxLossUsd), signature: await owner.signTypedData(mandateTypedData(m)) };
}

test("--read-only: the twelve read tools, never a trade tool — and it refuses to start with anything that would bring one", async () => {
  const venue = recordedVenue();
  const hl = createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW });
  const server = buildServer({ network: "mainnet", readOnly: true, hl, now: () => NOW });
  const tools = (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, newSession("r"))).result.tools.map((t) => t.name);
  assert.deepEqual(tools, READ_TOOLS);
  assert.throws(() => buildServer({ network: "mainnet", readOnly: true, hl, trading: { signer: null, mandate: null } }), /read tools only/);
  for (const env of [{ RXN_MCP_TRADING: "1" }, { RXN_AGENT_KEY: AGENT_KEY }, { RXN_AGENT_KEY_FILE: "/k" }, { RXN_MANDATE: "m.json" }, { RXN_MCP_AGENT: "trend-rider" }, { RXN_MCP_READ_ONLY: "1", RXN_MCP_TRADING: "true" }]) {
    const { code, said } = await quiet(() => main(env.RXN_MCP_READ_ONLY ? [] : ["--read-only"], env));
    assert.equal(code, 1, JSON.stringify(env));
    assert.match(said, /--read-only serves the read tools only .* Remove /);
  }
  assert.equal((await quiet(() => main(["--read-only", "--trading"], {}))).code, 1);
  const cli = join(ROOT, "src/cli.ts");
  const lines = [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, { jsonrpc: "2.0", id: 2, method: "tools/list" }];
  const served = spawnSync(process.execPath, ["--no-warnings", cli, "--read-only"], { input: lines.map((l) => `${JSON.stringify(l)}\n`).join(""), encoding: "utf8", env: childEnv() });
  assert.equal(served.status, 0, served.stderr);
  assert.deepEqual(JSON.parse(served.stdout.trim().split("\n")[1]).result.tools.map((t) => t.name), READ_TOOLS);
  assert.match(served.stderr, /read only \(--read-only: no trade tools\) · stdio/);
});

test("--help says every command as this server runs — no npx until it is published; an unknown command is refused", async () => {
  const said = [];
  const write = process.stdout.write;
  process.stdout.write = (text) => (said.push(String(text)), true);
  try {
    assert.equal(await main(["--help"], {}), 0);
  } finally {
    process.stdout.write = write;
  }
  const usage = said.join("");
  for (const word of ["--read-only", "--http", "--testnet", "connect", "mandate", "doctor", "skills"]) assert.match(usage, new RegExp(word));
  assert.ok(usage.includes(`${RUN} connect`), "every command starts the server as this process runs");
  if (!PUBLISHED) assert.doesNotMatch(usage, NPX, "no npx of a name RXN has not published");
  assert.match(usage, /no promise of profit/);
  assert.equal((await quiet(() => main(["serve"], {}))).code, 1);
});

test("connect: a key made on this machine, readable by its user only, never printed; the steps name the file, never the key; run again, the same key", async () => {
  const home = temp("home");
  try {
    let out = "";
    const io = { home, platform: process.platform, out: (t) => (out += t), note: () => {} };
    assert.equal(await connectCommand(["--json", "--client", "all", "--account", owner.address], io), 0);
    const first = JSON.parse(out);
    const keyFile = join(home, ".rxn", "agent-key");
    assert.equal(first.keyFile, keyFile);
    assert.equal(first.created, true);
    const key = readFileSync(keyFile, "utf8").trim();
    assert.match(key, /^0x[0-9a-f]{64}$/);
    assert.equal(privateKeyToAccount(key).address, first.address);
    if (process.platform !== "win32") assert.equal(statSync(keyFile).mode & 0o777, 0o600);
    assert.ok(!out.includes(key.slice(2)), "the key is never printed");
    assert.match(first.approve, /^https:\/\/app\.hyperliquid\.xyz\/API$/);
    assert.match(first.mandate, new RegExp(`^${escape(RUN)} mandate --account ${owner.address} --agent ${first.address} .* --sign --out ${escape(first.mandateFile)}$`));
    assert.deepEqual(Object.keys(first.add), [...CLIENTS]);
    assert.match(first.add.claude, new RegExp(`^claude mcp add rxn -e RXN_MCP_TRADING=1 -e RXN_AGENT_KEY_FILE=\\S+ -e RXN_MANDATE=\\S+ -- ${escape(RUN)}$`), "this project only: no --scope user with a key");
    assert.match(first.add.codex, /^codex mcp add rxn --env RXN_MCP_TRADING=1 /);
    assert.match(first.add.gemini, new RegExp(`^gemini mcp add -s project -e RXN_MCP_TRADING=1 .* rxn ${PUBLISHED ? "npx -- -y " : "node -- "}`));
    assert.match(first.add.cursor, /"RXN_AGENT_KEY_FILE"/);
    assert.match(first.cursorLink, /^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?name=rxn&config=/);
    for (const step of Object.values(first.add)) assert.ok(!step.includes(key.slice(2)) && !/RXN_AGENT_KEY=/.test(step), "a config names the file, never the key");

    out = "";
    assert.equal(await connectCommand(["--testnet"], io), 0);
    assert.match(out, new RegExp(`RXN agent key ${first.address} — the one already here · testnet`));
    assert.match(out, /app\.hyperliquid-testnet\.xyz\/API/);
    assert.match(out, /--testnet --sign --out/);
    assert.match(out, /no promise of profit/);
    assert.equal(readFileSync(keyFile, "utf8").trim(), key, "the same key");

    assert.equal(await connectCommand(["--account", "0x123"], io), 1);
    assert.equal(await connectCommand(["--client", "vim"], io), 1);
    writeFileSync(join(home, "bad-key"), "not a key");
    assert.equal(await connectCommand(["--key-file", join(home, "bad-key")], io), 1, "a file that holds no key is not overwritten");
    assert.equal(readFileSync(join(home, "bad-key"), "utf8"), "not a key");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("the server reads the agent key from RXN_AGENT_KEY_FILE — not both, not a file without a key, and still never without a mandate", async () => {
  const dir = temp("keyfile");
  try {
    const file = join(dir, "agent-key");
    writeFileSync(file, `${AGENT_KEY}\n`, { mode: 0o600 });
    const run = (env) => quiet(() => main([], { RXN_MCP_TRADING: "1", ...env }));
    assert.match((await run({ RXN_AGENT_KEY_FILE: file })).said, /needs the mandate the person signed/);
    assert.match((await run({ RXN_AGENT_KEY_FILE: file, RXN_AGENT_KEY: AGENT_KEY })).said, /not both/);
    assert.match((await run({ RXN_AGENT_KEY_FILE: join(dir, "missing") })).said, /no agent key at/);
    writeFileSync(join(dir, "empty"), "\n");
    assert.match((await run({ RXN_AGENT_KEY_FILE: join(dir, "empty") })).said, /does not hold an agent key/);
    if (process.platform !== "win32") {
      chmodSync(file, 0o644);
      assert.match((await run({ RXN_AGENT_KEY_FILE: file })).said, /can be read by other users/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("doctor: read only says how to trade; with a key and a mandate it checks the signature, the key, the approval and RXN's fee — each failure in words", async () => {
  const site = { open: true, agents: true, network: "mainnet", builder: { address: "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2" } };
  const io = (home, venue) => ({ home, platform: process.platform, fetch: venue.fetch, now: () => NOW, nodeVersion: "v24.0.0", out: () => {} });
  const status = (checks) => Object.fromEntries(checks.map((c) => [c.name, c.status]));
  const home = temp("doctor");
  try {
    const bare = await runChecks([], {}, io(home, recordedVenue({ site })));
    assert.deepEqual(status(bare), { "Node.js": "ok", Package: "info", Hyperliquid: "ok", "rxn.gg": "ok", Trading: "info" });
    assert.match(bare.at(-1).detail, /connect/);
    assert.equal(status(await runChecks([], {}, { ...io(home, recordedVenue({ site })), nodeVersion: "v20.10.0" }))["Node.js"], "fail");
    assert.equal(status(await runChecks([], {}, io(home, recordedVenue({ site: 503 }))))["rxn.gg"], "warn");

    const keyFile = join(home, "agent-key");
    writeFileSync(keyFile, AGENT_KEY, { mode: 0o600 });
    const mandateFile = join(home, "mandate.json");
    writeFileSync(mandateFile, JSON.stringify(await signedMandate()));
    const holder = (over = {}) => ({ [owner.address.toLowerCase()]: account({ dexes: { "": state(1_000, 1_000) }, agents: [{ name: "RXN MCP", address: AGENT.toLowerCase(), validUntil: NOW + 7 * DAY }], maxBuilderFee: 50, ...over }) });
    const flags = ["--key-file", keyFile, "--mandate", mandateFile];
    const ready = await runChecks(flags, {}, io(home, recordedVenue({ site, accounts: holder() })));
    assert.deepEqual(status(ready), { "Node.js": "ok", Package: "info", Hyperliquid: "ok", "rxn.gg": "ok", "Agent key": "ok", Mandate: "ok", Approval: "ok", "RXN fee": "ok" }, JSON.stringify(ready));
    assert.ok(!JSON.stringify(ready).includes(AGENT_KEY.slice(2)), "the key is never said");
    assert.match(ready.find((c) => c.name === "Mandate").detail, /at most \$50 lost · up to 3× · BTC, ETH/);

    const notApproved = await runChecks(flags, {}, io(home, recordedVenue({ site, accounts: holder({ agents: [], maxBuilderFee: 0 }) })));
    assert.equal(status(notApproved).Approval, "fail");
    assert.match(notApproved.find((c) => c.name === "Approval").detail, /not an approved agent/);
    assert.equal(status(notApproved)["RXN fee"], "warn");

    writeFileSync(mandateFile, JSON.stringify(await signedMandate({ network: "testnet" })));
    assert.equal(status(await runChecks(flags, {}, io(home, recordedVenue({ site, accounts: holder() })))).Mandate, "fail", "a testnet mandate on mainnet");
    writeFileSync(mandateFile, JSON.stringify({ ...(await signedMandate()), maxLossUsd: "5000" }));
    assert.match((await runChecks(flags, {}, io(home, recordedVenue({ site, accounts: holder() })))).find((c) => c.name === "Mandate").detail, /not signed by its account/);

    const noMandate = await runChecks(["--key-file", keyFile], {}, io(home, recordedVenue({ site })));
    assert.equal(status(noMandate).Mandate, "fail");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("each app's command is one line that starts the same server; read only for every project, trading for this one", () => {
  const read = serverOf("@x/y", ["--read-only"]);
  assert.equal(commandFor("claude", read, true), "claude mcp add rxn --scope user -- npx -y @x/y --read-only");
  assert.equal(commandFor("codex", read, true), "codex mcp add rxn -- npx -y @x/y --read-only");
  assert.equal(commandFor("gemini", read, true), "gemini mcp add -s user rxn npx -- -y @x/y --read-only");
  assert.equal(commandFor("cursor", read, true), null);
  assert.deepEqual(serverOf("@x/y", [], {}, "win32"), { command: "cmd", args: ["/c", "npx", "-y", "@x/y"], env: {} });
  const link = new URL(cursorLink(read));
  assert.deepEqual(JSON.parse(Buffer.from(link.searchParams.get("config"), "base64").toString()), { command: "npx", args: ["-y", "@x/y", "--read-only"] });
  assert.equal(commandFor("claude", serverOf("@x/y", [], { RXN_MANDATE: "/a b/m.json" }), false), "claude mcp add rxn -e 'RXN_MANDATE=/a b/m.json' -- npx -y @x/y");
});

test("a build on this computer: node and its file — no shell on Windows either; a Windows path quoted as cmd and PowerShell take it", () => {
  const build = serverOf({ node: "/opt/rxn/dist/rxn-mcp.js" }, ["--read-only"]);
  assert.deepEqual(build, { command: "node", args: ["/opt/rxn/dist/rxn-mcp.js", "--read-only"], env: {} });
  assert.equal(commandFor("claude", build, true), "claude mcp add rxn --scope user -- node /opt/rxn/dist/rxn-mcp.js --read-only");
  assert.equal(commandFor("gemini", build, true), "gemini mcp add -s user rxn node -- /opt/rxn/dist/rxn-mcp.js --read-only");
  const file = "C:\\Users\\Jo Doe\\rxn\\apps\\rxn-mcp\\dist\\rxn-mcp.js";
  const windows = serverOf({ node: file }, [], { RXN_AGENT_KEY_FILE: "C:\\Users\\Jo Doe\\.rxn\\agent-key", RXN_MCP_TRADING: "1" }, "win32");
  assert.deepEqual([windows.command, windows.args], ["node", [file]], "node.exe is a program: no cmd /c");
  assert.equal(commandFor("claude", windows, false, "win32"), `claude mcp add rxn -e "RXN_AGENT_KEY_FILE=C:\\Users\\Jo Doe\\.rxn\\agent-key" -e RXN_MCP_TRADING=1 -- node "${file}"`);
  assert.equal(commandFor("codex", serverOf({ node: "C:\\rxn\\rxn-mcp.js" }, [], {}, "win32"), false, "win32"), "codex mcp add rxn -- node C:\\rxn\\rxn-mcp.js", "a backslash needs no quotes there");
  assert.deepEqual(launchOf({ published: true }), { npx: PACKAGE.name });
  assert.deepEqual(launchOf({ published: false, script: "/no/such/dist/rxn-mcp.js", execArgv: ["--no-warnings"] }), { node: "/no/such/dist/rxn-mcp.js" }, "a bundle takes none of node's flags");
  assert.deepEqual(launchOf({ published: false, script: "/no/such/src/cli.ts", execArgv: ["--inspect", "--experimental-strip-types"] }), { node: "/no/such/src/cli.ts", flags: ["--experimental-strip-types"] }, "a .ts entry keeps what it needs to run, and nothing else");
  assert.equal(runLine({ node: "/a b/rxn-mcp.js" }, "linux"), "node '/a b/rxn-mcp.js'");
  assert.equal(runLine({ npx: "@x/y" }, "linux"), "npx -y @x/y");
});

const SKILLS = join(ROOT, "skills");
const PROMISE = /guarantee|risk[- ]free|no risk|can['’]t lose|sure (win|thing|profit)|passive income|easy money|get rich|double your|make money|profitable|will profit|earn(s|ing)? (yield|returns?)/i;

test("the Skills follow agentskills.io: a name as its folder, a description that says when, a short body, real tool names — and no promise of profit", async () => {
  const names = readdirSync(SKILLS);
  assert.deepEqual(names.sort(), ["rxn-connect", "rxn-markets", "rxn-size-from-risk", "rxn-trade-under-mandate"]);
  const venue = recordedVenue();
  const all = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW }), trading: { signer: null, mandate: null }, now: () => NOW });
  const tools = new Set((await all.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, newSession("s"))).result.tools.map((t) => t.name));
  for (const name of names) {
    const text = readFileSync(join(SKILLS, name, "SKILL.md"), "utf8");
    const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
    assert.ok(head && body, `${name}: frontmatter`);
    const field = (k) => new RegExp(`^${k}: (.+)$`, "m").exec(head)?.[1];
    assert.equal(field("name"), name);
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(name.length <= 64);
    const description = field("description");
    assert.ok(description && description.length <= 1024 && /\bUse it\b/.test(description), `${name}: a description that says when to use it`);
    assert.ok((field("compatibility") ?? "").length <= 500);
    for (const key of head.split("\n").map((l) => l.split(":")[0])) assert.ok(["name", "description", "license", "compatibility", "metadata", "allowed-tools"].includes(key), `${name}: ${key}`);
    assert.ok(text.split("\n").length < 500, `${name}: under 500 lines`);
    assert.doesNotMatch(text, PROMISE, `${name}: promises nothing`);
    for (const [, tool] of body.matchAll(/`([a-z]+_[a-z_]+)`/g)) assert.ok(tools.has(tool), `${name} names ${tool}, which the server does not have`);
    for (const [, pkg] of text.matchAll(/npx (?:-- )?-y (@?[a-z0-9][\w./-]*[a-z0-9])/g)) assert.equal(pkg, PACKAGE.name, `${name}: the package's own name`);
  }
  assert.doesNotMatch(readFileSync(join(ROOT, "README.md"), "utf8"), PROMISE);
});

test("configs, the plugin and the extension are made from package.json, and in step with it — until published, the build, never npx", () => {
  const sync = spawnSync(process.execPath, ["--no-warnings", join(ROOT, "scripts/sync.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(sync.status, 0, sync.stderr);
  const start = PUBLISHED ? { command: "npx", args: ["-y", PACKAGE.name, "--read-only"] } : { command: "node", args: [BUILD_PLACEHOLDER, "--read-only"] };
  for (const file of ["claude-code.mcp.json", "claude-desktop.json", "cursor.mcp.json", "gemini.settings.json"]) {
    assert.deepEqual(JSON.parse(readFileSync(join(ROOT, "configs", file), "utf8")), { mcpServers: { rxn: start } }, file);
  }
  assert.equal(readFileSync(join(ROOT, "configs/codex.config.toml"), "utf8"), `[mcp_servers.rxn]\ncommand = "${start.command}"\nargs = [${start.args.map((a) => JSON.stringify(a)).join(", ")}]\n`);
  const plugin = JSON.parse(readFileSync(join(ROOT, ".claude-plugin/plugin.json"), "utf8"));
  assert.equal(plugin.name, "rxn");
  assert.equal(plugin.version, PACKAGE.version);
  assert.deepEqual(plugin.mcpServers.rxn, PUBLISHED ? start : { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/dist/rxn-mcp.js", "--read-only"] }, "the plugin starts the build in its own folder");
  const extension = JSON.parse(readFileSync(join(ROOT, "gemini-extension.json"), "utf8"));
  assert.deepEqual([extension.name, extension.version], ["rxn", PACKAGE.version]);
  assert.deepEqual(extension.mcpServers.rxn, PUBLISHED ? start : { command: "node", args: ["${extensionPath}${/}dist${/}rxn-mcp.js", "--read-only"] }, "so does the extension, in Gemini's own words for its folder");
  assert.ok(!existsSync(join(ROOT, ".mcp.json")), "no .mcp.json at the root: Claude Code would load it for anyone working in this folder");
});

test("until it is published, nothing a person or an AI copies runs npx: README, Skills, configs, the plugin, the extension", () => {
  if (PUBLISHED) return;
  const files = ["README.md", "configs/README.md", "configs/claude-code.mcp.json", "configs/claude-desktop.json", "configs/cursor.mcp.json", "configs/gemini.settings.json", "configs/codex.config.toml", ".claude-plugin/plugin.json", ".claude-plugin/marketplace.json", "gemini-extension.json", ...readdirSync(SKILLS).map((n) => `skills/${n}/SKILL.md`)];
  for (const file of files) {
    const text = readFileSync(join(ROOT, file), "utf8");
    const m = NPX.exec(text);
    assert.equal(m, null, `${file}: «${m ? text.slice(Math.max(0, m.index - 40), m.index + 40) : ""}»`);
  }
  const link = /cursor:\/\/\S+/.exec(readFileSync(join(ROOT, "configs/README.md"), "utf8"))[0];
  assert.deepEqual(JSON.parse(Buffer.from(new URL(link).searchParams.get("config"), "base64").toString()), { command: "node", args: [BUILD_PLACEHOLDER, "--read-only"] }, "the one-tap link too");
  assert.match(readFileSync(join(ROOT, "skills/rxn-connect/SKILL.md"), "utf8"), /\*\*Not on npm yet\.\*\*[^\n]*never run it with `npx`/, "the Skill that sets RXN up tells the AI so");
});

test("npm run sync flips every command both ways: published — npx and the name; private again — the build, byte for byte as before", () => {
  const dir = temp("sync");
  try {
    for (const part of ["scripts", "src/clients.ts", "src/package.ts", "skills", "README.md", "configs", ".claude-plugin", "gemini-extension.json"]) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const sync = (manifest) => {
      writeFileSync(join(dir, "package.json"), JSON.stringify(manifest));
      const ran = spawnSync(process.execPath, ["--no-warnings", join(dir, "scripts/sync.mjs")], { encoding: "utf8" });
      assert.equal(ran.status, 0, ran.stderr);
    };
    const { private: _private, ...published } = { ...pkg, name: "@owner/final" };
    sync(published);
    const readme = readFileSync(join(dir, "README.md"), "utf8");
    assert.ok(!readme.includes(BUILD_PLACEHOLDER), "no build path left");
    assert.match(readme, /claude mcp add rxn --scope user -- npx -y @owner\/final --read-only/);
    assert.match(readme, /gemini mcp add -s user rxn npx -- -y @owner\/final --read-only/);
    assert.match(readme, /command: 'npx', args: \['-y', '@owner\/final', '--read-only'\]/);
    assert.match(readFileSync(join(dir, "skills/rxn-connect/SKILL.md"), "utf8"), /"command":"npx","args":\["-y","@owner\/final","--read-only"\]/);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, ".claude-plugin/plugin.json"), "utf8")).mcpServers.rxn, { command: "npx", args: ["-y", "@owner/final", "--read-only"] });
    assert.doesNotMatch(readFileSync(join(dir, "configs/README.md"), "utf8"), /Not published yet/);
    sync(pkg);
    for (const file of ["README.md", "configs/README.md", "configs/codex.config.toml", ".claude-plugin/plugin.json", "gemini-extension.json", ...readdirSync(SKILLS).map((n) => `skills/${n}/SKILL.md`)]) {
      assert.equal(readFileSync(join(dir, file), "utf8"), readFileSync(join(ROOT, file), "utf8"), `${file}: back as it was`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("not on npm while private: the README, the configs and the setup Skill say so, and how to run the server from a copy — and once published, they do not", () => {
  const notes = ["README.md", "configs/README.md", "skills/rxn-connect/SKILL.md"];
  if (PUBLISHED) {
    for (const file of notes) assert.doesNotMatch(readFileSync(join(ROOT, file), "utf8"), /Not (published|on npm) yet/, `${file}: the note goes when the package is on npm`);
    return;
  }
  for (const file of notes) {
    const text = readFileSync(join(ROOT, file), "utf8");
    assert.match(text, /\*\*Not (published|on npm) yet\.\*\*/, `${file}: says the package is not on npm`);
    assert.match(text, /someone else's/, `${file}: says what npm serves under the name now is not RXN's`);
    assert.match(text, /npm ci && npm run build/, `${file}: how to build it from a copy`);
    assert.match(text, /dist\/rxn-mcp\.js/, `${file}: and where the build is`);
  }
  for (const file of ["README.md", "configs/README.md"]) assert.match(readFileSync(join(ROOT, file), "utf8"), /The `@rxn` scope on npm is not RXN's/, `${file}: the scope said plainly`);
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  assert.ok(readme.indexOf("Not published yet") < readme.indexOf(BUILD_PLACEHOLDER), "the note comes before the first command");
  assert.match(readme, /```powershell\n/, "the build's steps for PowerShell too");
});

test("npm publish stops unless the operator names exactly what is published — and while rxn.gg does not read the whole order a keyless preview links to", async () => {
  assert.equal(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).private, true, "npm itself refuses: --ignore-scripts skips the guard, not this");
  const guard = join(ROOT, "scripts/publish-guard.mjs");
  const refused = spawnSync(process.execPath, [guard], { encoding: "utf8", env: childEnv() });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /explicit go-ahead/);
  assert.equal(spawnSync(process.execPath, [guard], { env: childEnv({ RXN_MCP_PUBLISH: "yes" }) }).status, 1);

  /* The site the links lead to, here: off — its /mcp is a 404 and its ticket reads no whole order; on — /mcp answers. */
  const { createServer } = await import("node:http");
  const { execFile } = await import("node:child_process");
  let hosted = false;
  const asked = [];
  const site = createServer((request, response) => {
    asked.push(`${request.method} ${request.url}`);
    response.writeHead(hosted && request.url === "/mcp" ? 405 : 404).end();
  });
  await new Promise((done) => site.listen(0, "127.0.0.1", done));
  const run = () => new Promise((done) => execFile(process.execPath, [guard], { encoding: "utf8", env: childEnv({ RXN_MCP_PUBLISH: `${PACKAGE.name}@${PACKAGE.version}`, RXN_MCP_PUBLISH_SITE: `http://127.0.0.1:${site.address().port}` }) }, (error, stdout, stderr) => done({ status: error ? error.code : 0, stderr })));
  try {
    const early = await run();
    assert.equal(early.status, 1, "named exactly, but rxn.gg would fill nothing from this version's links");
    assert.match(early.stderr, /whole order/);
    assert.deepEqual(asked, ["GET /mcp"], "it asks the site one thing: whether its hosted server answers");
    hosted = true;
    assert.equal((await run()).status, 0, "named exactly, and the site reads the whole order");
  } finally {
    site.close();
  }
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  assert.match(readme, /Released only while rxn\.gg reads its links/, "the README says why");
});

/** What never goes into the package: this machine's paths, internal records, task and decision numbers, keys, Ukrainian notes. */
const PRIVATE = [
  [/\/home\/|\/Users\/|[A-Z]:\\Users\\/, "a machine's path"],
  [/\bdocs\/[\w\/.-]*\.md\b|\bdocs\/futures-line|\bCATALOG\.md\b/, "an internal record"],
  [/\bRXN-\d+[a-z]?\b|\bdecision \d+\b|рішення/i, "a task or decision number"],
  [/github\.com\/[\w-]+\/(rxn|ryntra)\b/i, "a repository that is not this package's"],
  [/[ЄєЇїІіҐґ]|[А-Яа-я]{4,}/, "Cyrillic words"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(sk-(ant-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,})\b/, "a secret"],
];

test("npm and npx on Windows: one line through the shell, each word whole — a path with a space included", () => {
  const dir = temp("a space");
  try {
    const file = join(dir, "x y.txt");
    /* Run here through sh, on Windows through cmd: both read the same double quotes. */
    const ran = runNpm(process.execPath.includes(" ") ? "node" : process.execPath, ["-e", "process.stdout.write(process.argv.slice(1).join('|'))", file, "--flag"], { encoding: "utf8" }, "win32");
    assert.equal(ran.status, 0, ran.stderr);
    assert.equal(ran.stdout, `${file}|--flag`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("npm pack: one tarball — the bundle, the Skills, the configs, the manifests, the README — nothing private; installed outside this repository, one command starts the server", { timeout: 180_000, skip: SKIP_BUNDLE }, () => {
  const out = temp("pack");
  const app = temp("app");
  try {
    const pack = runNpm("npm", ["pack", "--json", "--pack-destination", out], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    assert.equal(pack.status, 0, pack.stderr);
    const [packed] = JSON.parse(pack.stdout);
    const files = packed.files.map((f) => f.path).sort();
    assert.deepEqual(files.filter((f) => !f.startsWith("skills/") && !f.startsWith("configs/")), [".claude-plugin/marketplace.json", ".claude-plugin/plugin.json", "README.md", "dist/rxn-mcp.js", "gemini-extension.json", "package.json", "schemas/skill.schema.json"]);
    assert.ok(files.includes("skills/rxn-trade-under-mandate/SKILL.md") && files.includes("configs/codex.config.toml"));
    /* 420 kB: the prediction reads bring the Predictions tab's own HIP-4 reader and its English words. */
    assert.ok(packed.size < 420_000, `the tarball is ${packed.size} bytes`);
    const tarball = join(out, packed.filename);

    /* Every file of the package, read as text: nothing private in it. tar is given names relative to its folder: a GNU
       tar on Windows reads «C:» in a path as another host. */
    const unpacked = join(out, "unpacked");
    mkdirSync(unpacked);
    try {
      execFileSync("tar", ["-xzf", packed.filename, "-C", "unpacked"], { cwd: out });
      const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
      for (const file of walk(join(unpacked, "package"))) {
        const text = readFileSync(file, "utf8");
        for (const [re, what] of PRIVATE) {
          const m = re.exec(text);
          assert.equal(m, null, `${relative(join(unpacked, "package"), file)}: ${what} «${m?.[0]}» at ${m ? text.slice(Math.max(0, m.index - 60), m.index + 40) : ""}`);
        }
      }
      const manifest = JSON.parse(readFileSync(join(unpacked, "package/package.json"), "utf8"));
      assert.equal(manifest.private, true, "the tarball still builds; npm refuses to publish it");
      assert.deepEqual(manifest.bin, { "rxn-mcp": "dist/rxn-mcp.js" });
      assert.equal(manifest.dependencies, undefined, "nothing to resolve at install time");
    } finally {
      rmSync(unpacked, { recursive: true, force: true });
    }

    /* One command, from the tarball, in an empty folder: npx installs it and starts the server over stdio. */
    copyFileSync(tarball, join(app, packed.filename));
    const spec = `./${packed.filename}`;
    /* This folder is the home on every system: HOME, and USERPROFILE, which Windows reads. */
    const env = childEnv({ HOME: app, USERPROFILE: app, npm_config_cache: join(app, ".npm"), npm_config_update_notifier: "false", npm_config_fund: "false", npm_config_audit: "false" });
    const npx = (args, options) => runNpm("npx", ["-y", spec, ...args], { cwd: app, env, encoding: "utf8", timeout: 60_000, ...options });
    const lines = [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, { jsonrpc: "2.0", id: 2, method: "tools/list" }];
    const served = npx(["--read-only"], { input: lines.map((l) => `${JSON.stringify(l)}\n`).join(""), timeout: 120_000 });
    assert.equal(served.status, 0, served.stderr);
    const answers = served.stdout.trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(answers[0].result.serverInfo.version, PACKAGE.version);
    assert.deepEqual(answers[1].result.tools.map((t) => t.name), READ_TOOLS);
    const trading = npx([], { env: { ...env, RXN_MCP_TRADING: "1" }, input: lines.map((l) => `${JSON.stringify(l)}\n`).join("") });
    assert.deepEqual(JSON.parse(trading.stdout.trim().split("\n")[1]).result.tools.map((t) => t.name), [...READ_TOOLS, ...TRADE_TOOLS], "trading without a key: every action as a link");
    /* Paper from the bundle: Practice's book and the core's paper executor in it, the account in this home. */
    const paperRun = npx(["--paper"], { input: lines.map((l) => `${JSON.stringify(l)}\n`).join("") });
    assert.equal(paperRun.status, 0, paperRun.stderr);
    assert.deepEqual(JSON.parse(paperRun.stdout.trim().split("\n")[1]).result.tools.map((t) => t.name), [...READ_TOOLS, ...TRADE_TOOLS], "paper: the same tools");
    const paperAccount = npx(["paper", "--reset"]);
    assert.equal(paperAccount.status, 0, paperAccount.stderr);
    assert.equal(JSON.parse(paperAccount.stdout).balanceUsd, 10_000);
    assert.ok(existsSync(join(app, ".rxn", "paper.json")));

    /* The bundle's own viem: connect makes a key, mandate --check recovers a signature, skills copies the Skills. */
    const connect = npx(["connect", "--json", "--client", "all"]);
    assert.equal(connect.status, 0, connect.stderr);
    const steps = JSON.parse(connect.stdout);
    assert.match(steps.address, /^0x[0-9a-fA-F]{40}$/);
    /* Not published: every step starts this build, never npx — and the command it prints for an app starts the server. */
    assert.doesNotMatch(connect.stdout, NPX, "no npx of a name RXN has not published");
    const entry = JSON.parse(steps.add.cursor).mcpServers.rxn;
    assert.equal(entry.command, "node");
    assert.match(entry.args[0], /[\\/]dist[\\/]rxn-mcp\.js$/);
    assert.ok(existsSync(entry.args[0]), `${entry.args[0]}: the installed build`);
    assert.ok(steps.doctor.startsWith("node ") && steps.doctor.endsWith(" doctor"), steps.doctor);
    const started = spawnSync(entry.command, [...entry.args, "--read-only"], { cwd: app, env, input: lines.map((l) => `${JSON.stringify(l)}\n`).join(""), encoding: "utf8", timeout: 60_000 });
    assert.equal(started.status, 0, started.stderr);
    assert.deepEqual(JSON.parse(started.stdout.trim().split("\n")[1]).result.tools.map((t) => t.name), READ_TOOLS, "the printed command starts the server");
    const skills = npx(["skills", "--to", join(app, "skills")]);
    assert.equal(skills.status, 0, skills.stderr);
    assert.deepEqual(readdirSync(join(app, "skills")).sort(), ["rxn-connect", "rxn-markets", "rxn-size-from-risk", "rxn-trade-under-mandate"]);
    const help = npx(["--help"]);
    assert.match(help.stdout, /connect/);
    assert.doesNotMatch(help.stdout, NPX);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(app, { recursive: true, force: true });
  }
});

test("mandate --check through the bundle recovers the wallet's signature with the bundled viem", { timeout: 60_000, skip: SKIP_BUNDLE }, async () => {
  const bundle = join(ROOT, "dist/rxn-mcp.js");
  if (!existsSync(bundle)) execFileSync(process.execPath, [join(ROOT, "scripts/build.mjs")]);
  const dir = temp("check");
  try {
    const file = join(dir, "mandate.json");
    writeFileSync(file, JSON.stringify(await signedMandate()));
    const checked = spawnSync(process.execPath, [bundle, "mandate", "--check", file], { encoding: "utf8", env: childEnv() });
    assert.equal(checked.status, 0, checked.stderr);
    assert.equal(JSON.parse(checked.stdout).signer, owner.address.toLowerCase());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
