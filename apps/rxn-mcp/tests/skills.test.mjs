/**
 * Skills, memory and passports in the MCP server, on recorded Hyperliquid answers
 * (`apps/rxn/engine/skill-recorded.mjs`): none without `RXN_SKILLS`, every build may serve them, they read only; a skill
 * file checked and hashed; the memory losses first with fill ids; a passport from rxn.gg recounted here to the same hash,
 * and to another when Hyperliquid's answers differ; a market agent under a skill marks the orders it places alone;
 * `verify-passport` from a file. No network, no key sent anywhere.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { SKILL_TOOL_NAMES } = await import("../src/tools/skills.ts");
const { verifyPassportCommand } = await import("../src/verify.ts");
const { main, readSkill } = await import("../src/cli.ts");
const { SKILL_SCHEMA, skillHashOf, cloidMarks } = await import("../../rxn/engine/skill.ts");
const { passportOf, readPassport } = await import("../../rxn/engine/skill-passport.ts");
const { AGENT, DEMO_A, DEMO_B, flood, FROM, MARK_V1, MARK_V2, recordedInfo, TO, V1, V2, VISIBLE_FILLS } = await import("../../rxn/engine/skill-recorded.mjs");
const { mandateTypedData, parseMandate } = await import("../src/trading/mandate.ts");
const { createSigner } = await import("../src/trading/signer.ts");
const { RXN_BUILDER } = await import("../src/trading/standing.ts");
const { recoverL1Signer } = await import("../../rxn/engine/signing.ts");
const { recordedVenue, account, state, NOW, priceOf } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

/** Hyperliquid's info over the recorded answers, as a fetch; rxn.gg's passport route as one too. */
function venueFetch(recorded, passport = null) {
  return async (url, init) => {
    const u = String(url);
    if (u.endsWith("/info")) return new Response(JSON.stringify(await recorded.info(JSON.parse(init.body))), { headers: { "content-type": "application/json" } });
    if (u.includes("/v1/agents/")) {
      const id = u.split("/v1/agents/")[1].split("/")[0];
      if (!passport || id !== AGENT.id) return new Response(JSON.stringify({ error: `No agent «${id}» on rxn.gg.` }), { status: 404 });
      return new Response(JSON.stringify(passport), { headers: { "content-type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  };
}

async function rxn({ skills = true, recorded = recordedInfo(), passport = null, catalog = false, skill = null } = {}) {
  const fetch = venueFetch(recorded, passport);
  const now = () => TO;
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch, now, budget: 1e9 }), fetch, now, paywall: null, skills, catalog, skill });
  const session = newSession("t");
  const list = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session)).result.tools;
  const tool = async (name, args = {}) => {
    const result = (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)).result;
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  const init = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }, session)).result;
  return { list, tool, init };
}

const HOME = { agent: AGENT, network: "mainnet", to: TO, runs: [DEMO_A, DEMO_B].map((account) => ({ account, from: FROM, until: TO })), skills: [V1, V2] };
const homePassport = () => readPassport(HOME, recordedInfo().info);

test("off without RXN_SKILLS; on, four tools in every build — the catalog's too — each read only", async () => {
  const names = (tools) => tools.map((t) => t.name);
  assert.ok(!names(await (await rxn({ skills: false })).list()).some((n) => SKILL_TOOL_NAMES.includes(n)));
  for (const catalog of [false, true]) {
    const tools = await (await rxn({ catalog })).list();
    for (const name of SKILL_TOOL_NAMES) {
      const t = tools.find((x) => x.name === name);
      assert.ok(t, `${name} (catalog: ${catalog})`);
      assert.equal(t.annotations.readOnlyHint, true);
      assert.equal(t.annotations.destructiveHint, false);
      assert.ok(!/self-learn|AI score|learns from every/i.test(t.description), `${name}: no claim of learning`);
    }
  }
  assert.throws(() => buildServer({ network: "mainnet", hl: createHl({ network: "mainnet" }), skill: V1 }), /RXN_SKILLS/);
});

test("get_skill and check_skill: RXN's published file with its hash and mark; a draft checked in words", async () => {
  const { tool } = await rxn();
  const index = await tool("get_skill");
  assert.equal(index.error, false);
  assert.equal(index.data.running, null);
  assert.deepEqual(index.data.published.map((s) => [s.name, s.version, s.agent]), [["trend-rider-4h", 1, "trend-rider"]]);
  const one = await tool("get_skill", { name: "trend-rider-4h" });
  assert.deepEqual(one.data.skill, V1);
  assert.equal(one.data.hash, skillHashOf(V1));
  assert.equal(one.data.mark, MARK_V1);
  const none = await tool("get_skill", { name: "trend-rider-4h", version: 7 });
  assert.equal(none.error, true);
  assert.match(none.data, /publishes no skill/);

  const ok = await tool("check_skill", { skill: V2 });
  assert.deepEqual([ok.data.ok, ok.data.hash], [true, skillHashOf(V2)]);
  const bad = await tool("check_skill", { skill: { ...V1, rules: ["A sure profit every day."] } });
  assert.deepEqual([bad.data.ok, bad.data.hash], [false, null]);
  assert.match(bad.data.problem, /promises profit/);

  const running = await rxn({ skill: V1 });
  assert.equal((await running.tool("get_skill")).data.running.hash, skillHashOf(V1));
  const { instructions } = await running.init();
  assert.match(instructions, /You run under the skill "trend-rider-4h" version 1/);
  assert.match(instructions, /the mandate wins/);
  assert.ok(instructions.includes(`- ${V1.rules[0]}`));
});

test("recall_trades: the agent's own trades on the account, losses first, each with how it ended and its fills", async () => {
  const { tool } = await rxn();
  const all = await tool("recall_trades", { account: DEMO_A, agent: 2, days: 30 });
  assert.equal(all.error, false, JSON.stringify(all.data));
  assert.ok(all.data.trades.length > 5);
  assert.ok(all.data.trades[0].netUsd < 0, "a loss first");
  assert.ok(all.data.trades.every((t) => t.fills.every((f) => f.hash && f.tid && f.link)));
  assert.ok(all.data.requests.length >= 3 && all.data.requests.every((r) => /^0x[0-9a-f]{64}$/.test(r.answerSha256)));
  assert.match(all.data.says, /No conclusion and no advice/);
  const eth = await tool("recall_trades", { account: DEMO_A, agent: 2, days: 30, coin: "ETH", side: "long", hourUtc: 11, budgetUsd: 500 });
  assert.ok(eth.data.trades.every((t) => t.coin === "ETH" && t.side === "long" && t.sizeOfBudget !== null));
  const nobody = await tool("recall_trades", { account: DEMO_A });
  assert.equal(nobody.error, true);
  assert.match(nobody.data, /agent’s number/);
  assert.equal((await tool("recall_trades", { account: "0x123", agent: 2 })).error, true);
  assert.deepEqual([all.data.history.whole, all.data.history.says], [true, null]);
  assert.doesNotMatch(all.data.says, /Part of history/);
});

test("recall_trades: history Hyperliquid no longer answers is said — part of history, from when it sees the account", async () => {
  const recorded = recordedInfo({ change: (fills) => flood(fills, DEMO_B, VISIBLE_FILLS, Date.UTC(2026, 10, 10, 15)) });
  const { tool } = await rxn({ recorded });
  const onB = await tool("recall_trades", { account: DEMO_B, agent: 2, days: 30 });
  assert.equal(onB.error, false, JSON.stringify(onB.data));
  assert.equal(onB.data.history.whole, false);
  assert.equal(onB.data.history.seenFrom, "2026-11-10T15:00:00.000Z");
  assert.match(onB.data.says, /^Part of history: Hyperliquid answers only an account’s last 10,000 fills: 0x0+de0b2 is seen from 2026-11-10T15:00:00\.000Z\. Facts from/);
});

test("get_passport: rxn.gg's passport recounted here from the requests it names — the same hash; another when an answer differs", async () => {
  const passport = await homePassport();
  const same = await (await rxn({ passport })).tool("get_passport", { agent: "trend-rider" });
  assert.equal(same.error, false, JSON.stringify(same.data));
  assert.equal(same.data.passport.hash, passport.hash);
  assert.equal(same.data.verified.same, true);
  const skipped = await (await rxn({ passport })).tool("get_passport", { agent: "trend-rider", verify: false });
  assert.equal(skipped.data.verified, null);

  const changed = recordedInfo({ change: (fills) => {
    const f = fills.get(DEMO_B).find((x) => x.coin === "ETH" && x.dir === "Close");
    f.sz = String(Number(f.sz) / 2);
  } });
  const parted = await (await rxn({ passport, recorded: changed })).tool("get_passport", { agent: "trend-rider" });
  assert.equal(parted.data.verified.same, false);
  assert.ok(parted.data.verified.answersDiffer.length > 0);

  const missing = await (await rxn({ passport })).tool("get_passport", { agent: "nobody-here" });
  assert.equal(missing.error, true);
  assert.match(missing.data, /serves no passport/);
});

test("verify-passport: a file recounted from Hyperliquid — 0 when the same, 1 when it parts", async () => {
  const passport = await homePassport();
  const dir = mkdtempSync(join(tmpdir(), "rxn-passport-"));
  try {
    const file = join(dir, "passport.json");
    writeFileSync(file, JSON.stringify(passport));
    const run = async (recorded) => {
      const out = [];
      const notes = [];
      const hl = createHl({ network: "mainnet", fetch: venueFetch(recorded), budget: 1e9 });
      const code = await verifyPassportCommand([file], { out: (t) => out.push(t), note: (t) => notes.push(t), hlOf: () => hl });
      return { code, out: JSON.parse(out.join("")), notes: notes.join("\n") };
    };
    const ok = await run(recordedInfo());
    assert.equal(ok.code, 0);
    assert.equal(ok.out.same, true);
    assert.match(ok.notes, /the same passport/);
    const bad = await run(recordedInfo({ change: (fills) => (fills.get(DEMO_A)[0].fee = "9.0") }));
    assert.equal(bad.code, 1);
    assert.equal(bad.out.same, false);
    assert.match(bad.notes, /it parts/);

    // A passport forged by hand — the same window and runs, its requests narrowed to day 4 on and to account A only, its
    // own hash recomputed: v2's liquidation is gone from it. The recount makes its own requests and says it parts.
    const { info } = recordedInfo();
    const bodies = [
      { type: "userFillsByTime", user: DEMO_A, startTime: FROM + 4 * 86_400_000, endTime: TO - 1, aggregateByTime: false },
      { type: "userFunding", user: DEMO_A, startTime: FROM + 4 * 86_400_000, endTime: TO - 1 },
    ];
    const forged = passportOf(HOME, await Promise.all(bodies.map(async (body) => ({ body, answer: await info(body) }))));
    assert.equal(forged.rows.find((r) => r.mark === MARK_V2).trades, 0);
    writeFileSync(file, JSON.stringify(forged));
    const caught = await run(recordedInfo());
    assert.equal(caught.code, 1);
    assert.equal(caught.out.same, false);
    assert.ok(caught.out.requestsDiffer.length > 0);
    assert.match(caught.notes, /it parts: .*rows.*requests it names are not the ones its window and runs make/);
    const notes = [];
    assert.equal(await verifyPassportCommand([], { out: () => {}, note: (t) => notes.push(t) }), 1);
    assert.match(notes.join(""), /usage/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("RXN_SKILL: a file checked at start; refused without RXN_SKILLS, refused in the catalog", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rxn-skill-"));
  const written = [];
  const write = process.stderr.write;
  process.stderr.write = (chunk) => (written.push(String(chunk)), true);
  try {
    const file = join(dir, "skill.json");
    writeFileSync(file, JSON.stringify(V1));
    assert.deepEqual(readSkill(file), V1);
    assert.deepEqual(readSkill(JSON.stringify(V2)), V2);
    assert.match(readSkill(JSON.stringify({ ...V1, version: 2 })), /not a skill: previous/);
    assert.match(readSkill(join(dir, "none.json")), /not read/);
    assert.equal(await main([], { RXN_SKILL: file }), 1);
    assert.equal(await main(["--catalog"], { RXN_SKILL: file, RXN_SKILLS: "1" }), 1);
    assert.equal(await main([], { RXN_SKILLS: "maybe" }), 1);
  } finally {
    process.stderr.write = write;
    rmSync(dir, { recursive: true, force: true });
  }
  const said = written.join("");
  assert.match(said, /set RXN_SKILLS=1 too/);
  assert.match(said, /catalog build reads and checks only.*RXN_SKILL/);
  assert.match(said, /RXN_SKILLS=maybe/);
});

test("the package's JSON Schema is the engine's", () => {
  const file = JSON.parse(readFileSync(new URL("../schemas/skill.schema.json", import.meta.url), "utf8"));
  assert.deepEqual(file, JSON.parse(JSON.stringify(SKILL_SCHEMA)));
});

test("a market agent under a skill: an order alone carries the agent and the skill's mark; a bracket keeps the agent's shape", async () => {
  const DAY = 86_400_000;
  const ownerAccount = privateKeyToAccount(OWNER_KEY);
  const OWNER = ownerAccount.address.toLowerCase();
  const signer = await createSigner(AGENT_KEY, "mainnet", () => NOW);
  const raw = { account: OWNER, agent: signer.address, network: "mainnet", maxLossUsd: 100, maxLeverage: 5, markets: ["BTC", "ETH"], validUntil: NOW + 7 * DAY, issuedAt: NOW - 3_600_000, chainId: 42161 };
  const { mandate } = parseMandate({ ...raw, maxLossUsd: String(raw.maxLossUsd), signature: await ownerAccount.signTypedData(mandateTypedData(raw)) });
  const site = { open: true, agents: true, network: "mainnet", builder: { address: RXN_BUILDER, tenthsBps: 50, maxFeeRate: "0.05%" }, builderState: "ACTIVE" };
  const accounts = { [OWNER]: account({ dexes: { "": state(1_000, 1_000) }, agents: [{ name: "RXN MCP", address: signer.address, validUntil: NOW + 7 * DAY }], maxBuilderFee: 50 }) };
  const venue = recordedVenue({ accounts, site, recover: recoverL1Signer, now: () => NOW });
  const marketAgent = { id: "trend-rider", n: 2, name: "Trend Rider", pitch: "Follows the trend.", strategy: "Long BTC above the 20 average.", markets: ["BTC", "ETH"], maxLeverage: 3 };
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => NOW, budget: 1e9 }), fetch: venue.fetch, now: () => NOW, trading: { signer, mandate, marketAgent }, skills: true, skill: V1 });
  const session = newSession("agent");
  const tool = async (name, args = {}) => {
    const { result } = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session);
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  const alone = await tool("preview_order", { coin: "BTC", side: "long", marginUsd: 40, leverage: 2 });
  assert.equal(alone.error, false, JSON.stringify(alone.data));
  const placed = await tool("execute_preview", { previewId: alone.data.previewId });
  assert.equal(placed.data.ok, true, JSON.stringify(placed.data));
  const entry = venue.sent.find((s) => s.action.type === "order" && s.action.grouping === "na").action;
  assert.deepEqual(cloidMarks(entry.orders[0].c), { agent: 2, mark: MARK_V1, protective: null }, "the agent and the skill's mark");
  assert.deepEqual((await tool("get_mandate")).data.skill.mark, MARK_V1);

  const before = venue.sent.length;
  const bracket = await tool("preview_order", { coin: "ETH", side: "long", marginUsd: 40, leverage: 2, sl: Math.round(priceOf("ETH") * 0.97) });
  assert.equal((await tool("execute_preview", { previewId: bracket.data.previewId })).data.ok, true);
  const legs = venue.sent.slice(before).find((s) => s.action.type === "order" && s.action.grouping === "normalTpsl").action.orders;
  for (const o of legs) assert.match(o.c, /^0x72786e6578697473a6000002/, "a bracket: the agent's shape, no room for the mark");
});
