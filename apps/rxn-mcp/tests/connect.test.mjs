/**
 * `connect` with rxn.gg/agents/connect: the link carries the key's public address and nothing else, a QR of it
 * for a phone; the mandate the page signs is the server's own format — the engine's typed data and the server's are one,
 * and a signature made on the page's typed data recovers to the account by the server's reading; the code the page gives
 * comes back through `connect --mandate-code`, checked as the server checks it, and saved where it reads it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { privateKeyToAccount } from "viem/accounts";

const { connectCommand, connectLink, mandateOfCode } = await import("../src/connect.ts");
const { mandateSigner, mandateTypedData, mandateTypedDataJson, parseMandate } = await import("../src/trading/mandate.ts");
const { qrModules, qrTerminal, formatBits } = await import("../src/qr.ts");
const { agentMandateCode, agentMandateTypedData, agentMandateTypedDataJson, draftAgentMandate } = await import("../../rxn/engine/agent-mandate.ts");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");
const { CLIENTS } = await import("../src/clients.ts");
const { PUBLISHED, RUN, runLine } = await import("../src/package.ts");
const { childEnv } = await import("./shell.mjs");

const owner = privateKeyToAccount(OWNER_KEY);
const agent = privateKeyToAccount(AGENT_KEY);
const stranger = privateKeyToAccount(`0x${"33".repeat(32)}`);
const DAY = 86_400_000;

const temp = () => mkdtempSync(join(tmpdir(), "rxn-connect-"));
const ioOf = (home, tty = false) => {
  const io = { home, platform: process.platform, tty, said: "", noted: "" };
  io.out = (t) => (io.said += t);
  io.note = (t) => (io.noted += t);
  return io;
};
/** A home with the test's agent key already in place, as `connect` would have made it. */
function homeWithKey() {
  const home = temp();
  mkdirSync(join(home, ".rxn"), { recursive: true });
  writeFileSync(join(home, ".rxn", "agent-key"), `${AGENT_KEY}\n`, { mode: 0o600 });
  return home;
}
const draft = (over = {}) =>
  draftAgentMandate({ account: owner.address, agent: agent.address, network: "mainnet", chainId: 42161, maxLossUsd: 50, maxLeverage: 3, markets: ["BTC", "ETH"], days: 7, now: Date.now() - 1_000, ...over });
const signed = async (m, by = owner) => ({ ...m, signature: await by.signTypedData(agentMandateTypedData(m)) });

test("the page's mandate is the server's: the engine's typed data and the server's are one, field for field and as the wallet's JSON", () => {
  for (const m of [draft(), draft({ maxLossUsd: 12.5, maxLeverage: 20, markets: ["kPEPE"] }), draft({ network: "testnet", chainId: 421614, maxLossUsd: 100_000, markets: ["BTC", "ETH", "SOL", "HYPE"] })]) {
    assert.deepEqual(agentMandateTypedData(m), mandateTypedData(m));
    assert.equal(agentMandateTypedDataJson(m), mandateTypedDataJson(m));
  }
});

test("a signature on the page's typed data recovers to the account by the server's own reading; its code is a mandate the server takes", async () => {
  const s = await signed(draft({ maxLossUsd: 75.5 }));
  const parsed = parseMandate(JSON.parse(Buffer.from(agentMandateCode(s).slice(6), "base64url").toString("utf8")));
  assert.ok("mandate" in parsed, JSON.stringify(parsed));
  assert.equal(await mandateSigner(parsed.mandate), owner.address.toLowerCase());
  assert.equal(parsed.mandate.maxLossUsd, 75.5);
});

test("the link: rxn.gg's page with the key's public address, testnet said; the QR holds exactly the link", () => {
  assert.equal(connectLink(agent.address, "mainnet"), `https://rxn.gg/agents/connect?agent=${agent.address}`);
  assert.equal(connectLink(agent.address, "testnet"), `https://rxn.gg/agents/connect?agent=${agent.address}&network=testnet`);
  assert.equal(connectLink(agent.address, "mainnet", "https://preview.example/"), `https://preview.example/agents/connect?agent=${agent.address}`);
  const modules = qrModules(connectLink(agent.address, "testnet"));
  assert.equal(modules.length, 41, "version 6 for the testnet link");
  assert.equal(qrModules(connectLink(agent.address, "mainnet")).length, 37, "version 5 for the mainnet link");
  /* The three finder patterns: a dark ring, a light ring, a dark 3 × 3 heart. */
  for (const [x, y] of [[0, 0], [modules.length - 7, 0], [0, modules.length - 7]]) {
    for (let i = 0; i < 7; i++) assert.ok(modules[y][x + i] && modules[y + 6][x + i] && modules[y + i][x] && modules[y + i][x + 6]);
    assert.ok(!modules[y + 1][x + 1] && modules[y + 3][x + 3]);
  }
  /* The format information of level M and mask 0, the standard's own example word. */
  assert.equal(formatBits(0), 0b101010000010010);
  assert.equal(qrModules("x".repeat(107)), null);
  assert.equal(qrTerminal("x".repeat(107)), null);
});

test("connect prints the link first — and the QR only to a terminal; the key is never in either", async () => {
  const home = homeWithKey();
  try {
    const plain = ioOf(home, false);
    assert.equal(await connectCommand(["--account", owner.address], plain), 0);
    assert.match(plain.said, new RegExp(`1\\. Open this link[^\\n]*under any name but RXN[^\\n]*\\n   The page shows the key’s address: check that it ends in ${agent.address.slice(-6)}, as here\\.[^\\n]*\\n.*Hyperliquid does not: never approve an address someone else sent you\\.\\n   https://rxn\\.gg/agents/connect\\?agent=${agent.address}\\n`));
    assert.match(plain.said, /→ name it anything but RXN → Authorize/);
    assert.match(plain.said, /Stop anytime: remove the key on Hyperliquid’s API page — rxn\.gg\/agents\/connect lists your keys and opens it\./);
    assert.doesNotMatch(plain.said, /Revoke/, "nothing here revokes: the key is removed on Hyperliquid");
    assert.match(plain.said, /connect --mandate-code <code>/);
    assert.match(plain.said, /Without the page: approve the key at https:\/\/app\.hyperliquid\.xyz\/API/);
    assert.doesNotMatch(plain.said, /\u001b\[/, "no colours where nobody draws them");
    assert.ok(!plain.said.includes(AGENT_KEY.slice(2)));

    const terminal = ioOf(home, true);
    assert.equal(await connectCommand([], terminal), 0);
    assert.match(terminal.said, /Or scan it with your phone:\n   \u001b\[/);
    assert.equal((terminal.said.match(/▀/g) ?? []).length, 45 * 23, "37 modules and a quiet zone of four on each side, two rows a line");
    assert.ok(!terminal.said.includes(AGENT_KEY.slice(2)));

    const json = ioOf(home, true);
    assert.equal(await connectCommand(["--json", "--testnet", "--client", "codex"], json), 0);
    const out = JSON.parse(json.said);
    assert.equal(out.link, `https://rxn.gg/agents/connect?agent=${agent.address}&network=testnet`);
    assert.match(out.again, /connect --testnet --client codex --mandate-code <code>$/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("--mandate-code: the page's code, checked as the server checks it, is saved where the server reads it", async () => {
  const home = homeWithKey();
  try {
    const s = await signed(draft());
    const io = ioOf(home);
    assert.equal(await connectCommand(["--mandate-code", agentMandateCode(s)], io), 0, io.noted);
    const file = JSON.parse(readFileSync(join(home, ".rxn", "mandate.json"), "utf8"));
    assert.deepEqual(file, { account: owner.address.toLowerCase(), agent: agent.address.toLowerCase(), network: "mainnet", maxLossUsd: "50", maxLeverage: 3, markets: ["BTC", "ETH"], validUntil: s.validUntil, issuedAt: s.issuedAt, chainId: 42161, signature: s.signature });
    const parsed = parseMandate(file);
    assert.ok("mandate" in parsed);
    assert.equal(await mandateSigner(parsed.mandate), owner.address.toLowerCase());
    assert.match(io.said, /Mandate saved to .*mandate\.json: at most \$50 lost \(\$1,000 held at most\), leverage up to 3×, BTC, ETH, until /);
    assert.match(io.said, /1\. Add RXN to your AI \(Claude Code\):\n   claude mcp add rxn -e RXN_MCP_TRADING=1 /);
    assert.ok(io.said.includes(`2. Check it all:\n   ${RUN} doctor\n`), io.said);

    /* Elsewhere, when told: --mandate names the file. */
    const other = join(home, "elsewhere", "m.json");
    assert.equal(await connectCommand(["--mandate", other, "--mandate-code", agentMandateCode(s)], ioOf(home)), 0);
    assert.deepEqual(JSON.parse(readFileSync(other, "utf8")), file);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("--mandate-code refuses what the server would refuse, says why, and writes nothing", async () => {
  const home = homeWithKey();
  const file = join(home, ".rxn", "mandate.json");
  const refused = async (argv, words) => {
    const io = ioOf(home);
    assert.equal(await connectCommand(argv, io), 1, argv.join(" "));
    assert.match(io.noted, words);
    assert.throws(() => readFileSync(file), "nothing written");
  };
  try {
    await refused(["--mandate-code"], /takes the code/);
    await refused(["--mandate-code", "not-a-code"], /starts with rxnm1\./);
    await refused(["--mandate-code", "rxnm1.e30"], /The code’s mandate: /);
    await refused(["--mandate-code", agentMandateCode(await signed(draft(), stranger))], /not signed by its account/);
    await refused(["--mandate-code", agentMandateCode(await signed(draft({ agent: stranger.address })))], new RegExp(`for the key ${stranger.address.toLowerCase()}, not this one`));
    await refused(["--testnet", "--mandate-code", agentMandateCode(await signed(draft()))], /for mainnet; this server trades on testnet/);
    await refused(["--mandate-code", agentMandateCode(await signed(draft({ now: Date.now() - 8 * DAY })))], /has ended/);
    /* No key here yet: a code cannot be for the key this run makes. */
    const empty = temp();
    try {
      const io = ioOf(empty);
      assert.equal(await connectCommand(["--mandate-code", agentMandateCode(await signed(draft()))], io), 1);
      assert.match(io.noted, /no agent key .* cannot be for it/);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("mandateOfCode is the check alone: the same reasons, nothing written", async () => {
  const s = await signed(draft());
  const ok = await mandateOfCode(agentMandateCode(s), { agent: agent.address, network: "mainnet", now: Date.now() });
  assert.ok("mandate" in ok);
  assert.match((await mandateOfCode(agentMandateCode(s), { agent: agent.address, network: "mainnet", now: s.validUntil })).problem, /ended/);
});

/** `npx -y <name>`, Gemini's `npx -- -y <name>`, `cmd /c npx`, or npx in a config: a command that starts a package from npm. */
const NPX = /\bnpx\b/;
const ROOT = fileURLToPath(new URL("../", import.meta.url));

test("until the package is published, connect never prints npx: every step starts the build it runs from — text and JSON, every app, Windows too", async () => {
  if (PUBLISHED) return;
  const home = homeWithKey();
  try {
    const build = { node: "/opt/rxn/apps/rxn-mcp/dist/rxn-mcp.js" };
    const windows = { node: "C:\\Users\\Jo Doe\\rxn\\apps\\rxn-mcp\\dist\\rxn-mcp.js" };
    const s = await signed(draft());
    const runs = [];
    for (const [platform, launch] of [["linux", build], ["darwin", build], ["win32", windows], [process.platform, undefined]]) {
      for (const argv of [[], ["--json"], ["--testnet"], ["--client", "all"], ["--client", "all", "--json"], ["--mandate-code", agentMandateCode(s)], ["--mandate-code", agentMandateCode(s), "--client", "all", "--json"]]) {
        const io = Object.assign(ioOf(home), { platform }, launch ? { launch } : {});
        assert.equal(await connectCommand(argv, io), 0, `${platform} ${argv.join(" ")}: ${io.noted}`);
        assert.match(io.said, /rxn/, "it said something");
        runs.push([platform, argv, io.said]);
        assert.doesNotMatch(io.said, NPX, `${platform} ${argv.join(" ")}`);
        assert.doesNotMatch(io.said, /@rxn\/mcp/, "the unpublished name is never in a command");
      }
    }
    /* The build itself is what every step starts. */
    const said = runs.find(([p, a]) => p === "linux" && a.length === 0)[2];
    assert.match(said, /claude mcp add rxn -e RXN_MCP_TRADING=1 -e '?RXN_AGENT_KEY_FILE=\S+ -e '?RXN_MANDATE=\S+ -- node \/opt\/rxn\/apps\/rxn-mcp\/dist\/rxn-mcp\.js\n/);
    assert.match(said, /   node \/opt\/rxn\/apps\/rxn-mcp\/dist\/rxn-mcp\.js connect --mandate-code <code>\n/);
    assert.match(said, /   node \/opt\/rxn\/apps\/rxn-mcp\/dist\/rxn-mcp\.js mandate --account 0xYOUR_ACCOUNT /);
    assert.match(said, /   node \/opt\/rxn\/apps\/rxn-mcp\/dist\/rxn-mcp\.js doctor\n/);
    const all = JSON.parse(runs.find(([p, a]) => p === "linux" && a.join(" ") === "--client all --json")[2]);
    for (const client of CLIENTS) assert.match(all.add[client], /\/opt\/rxn\/apps\/rxn-mcp\/dist\/rxn-mcp\.js/, client);
    assert.deepEqual(JSON.parse(all.add.cursor).mcpServers.rxn.command, "node");
    assert.deepEqual(JSON.parse(Buffer.from(new URL(all.cursorLink).searchParams.get("config"), "base64").toString()).args[0], build.node);
    /* On Windows: no cmd /c for node, and a path with a space in double quotes — as cmd and PowerShell read it. */
    const win = runs.find(([p, a]) => p === "win32" && a.length === 0)[2];
    assert.ok(win.includes(`-- node "${windows.node}"\n`), win);
    assert.ok(win.includes(`   node "${windows.node}" doctor\n`), win);
    assert.doesNotMatch(win, /cmd \/c|'/, "no sh quotes, no cmd /c");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("the real command line: connect, --help and the notes start the file that runs — src/cli.ts here, the bundle when built — never npx", async () => {
  if (PUBLISHED) return;
  const home = homeWithKey();
  try {
    const cli = join(ROOT, "src", "cli.ts");
    const env = childEnv({ HOME: home, USERPROFILE: home });
    const connect = spawnSync(process.execPath, ["--no-warnings", cli, "connect", "--json", "--client", "all"], { env, encoding: "utf8" });
    assert.equal(connect.status, 0, connect.stderr);
    assert.doesNotMatch(connect.stdout, NPX);
    const steps = JSON.parse(connect.stdout);
    assert.equal(steps.doctor, `${runLine({ node: cli, flags: ["--no-warnings"] })} doctor`, "node, the flag a .ts entry ran with, the file");
    assert.equal(JSON.parse(steps.add.desktop).mcpServers.rxn.command, "node");
    assert.deepEqual(JSON.parse(steps.add.desktop).mcpServers.rxn.args, ["--no-warnings", cli]);
    const help = spawnSync(process.execPath, ["--no-warnings", cli, "--help"], { env, encoding: "utf8" });
    assert.equal(help.status, 0, help.stderr);
    assert.doesNotMatch(help.stdout, NPX);
    assert.ok(help.stdout.includes(`claude mcp add rxn --scope user -- ${runLine({ node: cli, flags: ["--no-warnings"] })} --read-only`), help.stdout);
    const noted = spawnSync(process.execPath, ["--no-warnings", cli], { env: childEnv({ HOME: home, RXN_MCP_TRADING: "1", RXN_AGENT_KEY_FILE: join(home, ".rxn", "agent-key") }), input: "", encoding: "utf8" });
    assert.match(noted.stderr, /needs the mandate the person signed/);
    assert.doesNotMatch(noted.stderr, NPX);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
