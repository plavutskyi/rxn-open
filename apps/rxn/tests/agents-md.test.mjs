/**
 * Rxn.gg/agents.md — the one file an AI agent reads to connect to RXN. It stays short (under 40 000 tokens,
 * counted from its characters), every address it names is a route of the site, its read tools take the reads' own
 * arguments, and it runs no `npx` while the package is not on npm. That every tool, argument, Skill and config it names
 * is the MCP package's own is held on the package's side, which imports this app (`apps/rxn-mcp/tests/agents-md.test.mjs`).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { AGENTS } from "../lib/docs.ts";
import { ENGLISH } from "../lib/docs/content/index.ts";
import { flagsOf } from "../lib/docs/facts.ts";
import { FEATURES, stateOf } from "../lib/docs/features.ts";
import { DOC_PATHS } from "../lib/docs/sections.ts";
import { READ_NAMES, readInputs } from "../lib/reads/read.ts";
import { VERDICT_NAMES, verdictInputs } from "../lib/reads/verdicts.ts";
import { AGENTS_MD_PATH, agentsMd, connectLines, READ_RETURNS, SETUP_SENTENCE, VERDICT_RETURNS } from "../lib/seo/agents-md.ts";
import { llmsTxt } from "../lib/seo/llms.ts";
import { SITE } from "../lib/site.ts";
import { argsOf, routeOf, routesOf, V1_ROUTES, VERDICT_ROUTES } from "../lib/v1/routes.ts";

const here = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(here(path), "utf8");

const PLAIN = flagsOf({});
const ALL_ON = Object.fromEntries(Object.keys(PLAIN).map((k) => [k, true]));
const ALL_OFF = Object.fromEntries(Object.keys(PLAIN).map((k) => [k, false]));
/** As rxn.gg is built now: the REST on (`RXN_API=on`), the package not on npm. */
const PRODUCTION = { ...PLAIN, publicApi: true };
const VARIANTS = [
  ["production", { flags: PRODUCTION, packageName: null }],
  ["plain", { flags: PLAIN, packageName: null }],
  ["all off", { flags: ALL_OFF, packageName: null }],
  ["all on, published", { flags: ALL_ON, packageName: "rxn-mcp" }],
  ["as built", { flags: PLAIN, packageName: AGENTS.package }],
];

/** Tokens, counted from characters: about four a token in English, three here to count high for code and tables. */
const tokensOf = (text) => Math.ceil(text.length / 3);

/** A heading's anchor as Markdown renderers make it. */
const slug = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");

/** The anchors of a docs chapter, in English. */
function anchorsOf(path) {
  const section = path === "/docs" ? "intro" : path.slice("/docs/".length);
  const ids = [];
  const walk = (blocks) => {
    for (const b of blocks) {
      if (b.id) ids.push(b.id);
      if (b.body) walk(b.body);
    }
  };
  walk(ENGLISH[section].blocks);
  return new Set(ids);
}

/** Whether an address on rxn.gg is a route of this site — its page, its file's route, a docs part, a /v1 route. */
function resolves(href, text) {
  const { pathname, hash, searchParams } = new URL(href);
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === AGENTS_MD_PATH) return !hash || text.split("\n").some((l) => /^#{1,6} /.test(l) && `#${slug(l.replace(/^#+ /, ""))}` === hash);
  if (DOC_PATHS.includes(path)) return !hash || anchorsOf(path).has(hash.slice(1));
  if (path === "/v1" || path === "/v1/openapi.json" || path === "/v1/webhooks") return existsSync(here("app/v1/[[...path]]/route.ts"));
  if (path.startsWith("/v1/")) {
    const found = routeOf(path.slice(4).split("/").map(decodeURIComponent));
    return Boolean(found) && !("problem" in argsOf(found.route, found.params, searchParams));
  }
  if (path === "/api/trading") return read("app/api/trading/route.ts").includes(`case '${searchParams.get("op")}'`);
  return [`app/(site)${path}/page.tsx`, `app${path}/page.tsx`, `app${path}/route.ts`].some((file) => existsSync(here(file)));
}

const addressesOf = (text) => [...new Set([...text.matchAll(/https:\/\/rxn\.gg[^\s`"'),*»]*/g)].map((m) => m[0].replace(/[.;:]$/, "")))];

test("agents.md stays short — under 40 000 tokens, whatever is switched on", () => {
  for (const [name, input] of VARIANTS) {
    const text = agentsMd(input);
    assert.ok(tokensOf(text) < 40_000, `${name}: ${tokensOf(text)} tokens`);
    assert.equal(text.split("\n")[0], "# RXN for AI agents", name);
    assert.ok(text.includes(SETUP_SENTENCE), `${name}: the sentence a person pastes`);
  }
  assert.equal(SETUP_SENTENCE, "Set up RXN for me: read https://rxn.gg/agents.md");
});

test("every address agents.md names is a route of the site, and every route it lists is /v1's", () => {
  for (const [name, input] of VARIANTS) {
    const text = agentsMd(input);
    const addresses = addressesOf(text);
    assert.ok(addresses.length >= 10, name);
    for (const href of addresses) assert.ok(resolves(href, text), `${name}: ${href} is no route of the site`);
    for (const [, route] of text.matchAll(/`GET \/v1(\/[^`]*)`/g)) assert.ok(routesOf({ verdicts: true }).some((r) => r.path === route), `${name}: GET /v1${route}`);
    for (const r of V1_ROUTES) assert.ok(text.includes(`\`GET /v1${r.path}\``), `${name}: /v1${r.path} listed`);
  }
  // A route the file would send an agent to while it is off is a 404: with the REST off, no address under /v1 to call.
  const off = agentsMd({ flags: ALL_OFF, packageName: null });
  assert.doesNotMatch(off, /v1\/openapi\.json/);
  assert.match(off, /Not switched on at rxn\.gg yet/);
  // The resolver itself tells a route from what is not one.
  for (const bad of [`${SITE}/agents.mdx`, `${SITE}/docs/developers#nothing`, `${SITE}/v1/nothing`, `${SITE}/api/trading?op=nothing`, `${SITE}/agents.md#nothing`, `${SITE}/v1/markets/BTC/size?nothing=1`]) assert.ok(!resolves(bad, agentsMd(VARIANTS[0][1])), bad);
});

test("the read tools are the reads' twelve, each with its own arguments, and the docs' commands once published", () => {
  assert.equal(READ_NAMES.length, AGENTS.readTools);
  assert.deepEqual(Object.keys(READ_RETURNS).sort(), [...READ_NAMES].sort());
  const text = agentsMd(VARIANTS[0][1]);
  const inputs = readInputs(false);
  for (const name of READ_NAMES) {
    const row = text.split("\n").find((l) => l.startsWith(`| \`${name}\` |`));
    assert.ok(row, `${name}: its row`);
    for (const field of Object.keys(inputs[name].properties ?? {})) {
      const optional = !(inputs[name].required ?? []).includes(field);
      assert.ok(row.includes(`\`${field}${optional ? "?" : ""}\``), `${name}: ${field}${optional ? "?" : ""}`);
    }
  }
  // Once published: the commands the docs give (/docs/developers#mcp), with the package's name.
  const docs = JSON.stringify(ENGLISH.developers.blocks).replaceAll("{agentPackage}", "rxn-mcp");
  for (const [app, how] of connectLines("rxn-mcp")) {
    const command = how.match(/`([^`]+)`$/)[1];
    assert.ok(docs.includes(JSON.stringify(command).slice(1, -1)), `${app}: ${command}`);
  }
});

test("the verdicts are the code's four, each with its own arguments and REST route, in the state the build has", () => {
  assert.deepEqual(Object.keys(VERDICT_RETURNS), [...VERDICT_NAMES]);
  const inputs = verdictInputs();
  for (const [name, input] of VARIANTS) {
    const text = agentsMd(input);
    for (const verdict of VERDICT_NAMES) {
      const row = text.split("\n").find((l) => l.startsWith(`| \`${verdict}\` |`));
      assert.ok(row, `${name}: ${verdict}'s row`);
      for (const field of Object.keys(inputs[verdict].properties ?? {})) {
        const optional = !(inputs[verdict].required ?? []).includes(field);
        assert.ok(row.includes(`\`${field}${optional ? "?" : ""}\``), `${name}: ${verdict} ${field}${optional ? "?" : ""}`);
      }
      const route = VERDICT_ROUTES.find((r) => r.read === verdict);
      assert.ok(route ? row.endsWith(`| \`GET /v1${route.path}\` |`) : row.endsWith("| MCP only: no REST route reads an account |"), `${name}: ${verdict}'s REST`);
    }
    assert.ok(text.includes("`RXN_VERDICTS=1`"), `${name}: how the MCP server turns them on`);
  }
  // Off on rxn.gg as built now: «built, not released», and no promise that /v1 answers them.
  const now = agentsMd(VARIANTS[0][1]);
  assert.match(now, /\| Verdicts — `cost_to_hold`, `pretrade_check`, `best_venue`, `position_risk`: one call, one answer \| Built, not released yet \|/);
  assert.match(now, /State: Built, not released yet\./);
  assert.match(now, /https:\/\/rxn\.gg\/v1 does not serve them yet: the routes below answer `404` until it does\./);
  // With the REST and RXN_VERDICTS on: early access, and the routes are served — as the server serves them then.
  const on = agentsMd({ flags: { ...PRODUCTION, verdicts: true }, packageName: null });
  assert.match(on, /\| Early access \|/);
  assert.match(on, /https:\/\/rxn\.gg\/v1 serves the routes below, read only, no key\./);
  for (const r of VERDICT_ROUTES) assert.ok(routeOf(r.path.slice(1).split("/").map((p) => (p.startsWith("{") ? "BTC" : p)), { verdicts: true }), r.path);
  // The verdicts' switch without the REST is no route at rxn.gg.
  assert.match(agentsMd({ flags: { ...ALL_OFF, verdicts: true }, packageName: null }), /does not serve them yet/);
});

test("agents.md never sends a person to a private message: help goes through rxn.gg/support", () => {
  for (const [name, input] of VARIANTS) {
    const text = agentsMd(input);
    assert.doesNotMatch(text, /ask RXN on X|write to RXN on X|DM|direct message/i, name);
    if (input.packageName === null) assert.ok(text.includes("they can ask for one through https://rxn.gg/support"), name);
  }
});

test("no npx while the package is not on npm; never a key asked for; no profit promised", () => {
  for (const [name, input] of VARIANTS) {
    const text = agentsMd(input);
    if (input.packageName === null) {
      assert.doesNotMatch(text, /npx -y|npx -- -y|"command":"npx"/, `${name}: npx of a package that is not RXN's`);
      assert.match(text, /not on npm yet/, name);
    } else assert.ok(text.includes(`npx -y ${input.packageName} --read-only`), name);
    assert.match(text, /Never ask for a private key or a seed phrase/, name);
    assert.match(text, /cannot withdraw/, name);
    assert.doesNotMatch(text.replace("no promise of profit", "").replace(/take-profits?/g, ""), /profit|guarantee|risk-free|get rich|no fees|zero fees/i, name);
    assert.doesNotMatch(text, /\{(?:agentPackage|mcpTools)\}|undefined|NaN/, `${name}: a figure left unfilled`);
  }
  // The states are the docs' registry's: the REST is Live only where the build has it on.
  assert.match(agentsMd(VARIANTS[0][1]), /\| REST API at https:\/\/rxn\.gg\/v1 — read only, no key \| Live \|/);
  assert.doesNotMatch(agentsMd(VARIANTS[2][1]), /\| REST API at https:\/\/rxn\.gg\/v1 — read only, no key \| Live \|/);
  // The hosted MCP server: Live only where the build has it on, and then the file gives its address.
  const hosted = FEATURES.find((f) => f.id === "hosted-mcp");
  assert.equal(stateOf(hosted, ALL_ON), "live");
  assert.equal(stateOf(hosted, ALL_OFF), "building");
  assert.match(agentsMd({ flags: ALL_ON, packageName: null }), /\| Hosted MCP at https:\/\/rxn\.gg\/mcp — one address, nothing to install \| Live \|/);
  assert.match(agentsMd(VARIANTS[0][1]), /\| Hosted MCP — one address, nothing to install \| Built, not released yet \|/);
});

test("rxn.gg/agents.md is its own route, Markdown, built once", () => {
  const route = read("app/agents.md/route.ts");
  assert.match(route, /export const dynamic = 'force-static'/);
  assert.match(route, /'Content-Type': 'text\/markdown; charset=utf-8'/);
  assert.match(route, /flagsOf\(process\.env\)/);
  assert.match(route, /packageName: AGENTS\.package/);
  // llms.txt sends an agent there first, and to OpenAPI only where the REST answers.
  const on = llmsTxt({ publicApi: true });
  const off = llmsTxt({ publicApi: false });
  assert.ok(on.includes(`(${SITE}${AGENTS_MD_PATH})`) && off.includes(`(${SITE}${AGENTS_MD_PATH})`));
  assert.ok(on.includes(`(${SITE}/v1/openapi.json)`));
  assert.ok(!off.includes("/v1/openapi.json"));
  // agents.md itself and what it answers for — not a docs chapter's own Markdown (`/docs/agents.md`).
  for (const href of [...on.matchAll(/\]\((https:\/\/rxn\.gg[^)]+)\)/g)].map((m) => m[1]).filter((h) => /^https:\/\/rxn\.gg\/agents\.md|\/v1|#mcp/.test(h))) assert.ok(resolves(href, agentsMd(VARIANTS[0][1])), href);
});

test("agents.md names the hosted MCP server's address and its one-line setups only while it answers, with the docs' own lines", async () => {
  const { hostedLines } = await import("../lib/seo/agents-md.ts");
  const { MCP_LIMITS } = await import("../lib/mcp/limits.ts");
  const on = agentsMd({ flags: { ...PRODUCTION, mcpHosted: true }, packageName: null });
  const off = agentsMd({ flags: { ...PRODUCTION, mcpHosted: false }, packageName: null });
  assert.match(on, /## Hosted MCP — nothing to install\n\nState: Live\./);
  for (const [, how] of hostedLines("https://rxn.gg/mcp")) assert.ok(on.includes(how), how);
  assert.ok(on.includes(`${MCP_LIMITS.callsPerMinute} tool calls a minute and ${MCP_LIMITS.callsPerHour} an hour per address`));
  assert.doesNotMatch(off, /rxn\.gg\/mcp\b/, "off, the address is a 404: never named");
  assert.match(off, /## Hosted MCP — nothing to install\n\nState: Built, not released yet\. Not switched on at rxn\.gg yet/);
  // The lines /docs/developers#hosted shows are these, every one, in every language: the commands are the same words.
  const docs = JSON.stringify(ENGLISH.developers.blocks);
  for (const line of ["claude mcp add --transport http rxn {mcpUrl}", "gemini mcp add --transport http rxn {mcpUrl}", '{\\"mcpServers\\":{\\"rxn\\":{\\"url\\":\\"{mcpUrl}\\"}}}']) assert.ok(docs.includes(line), line);
  for (const [, how] of hostedLines("{mcpUrl}")) for (const command of how.match(/`[^`]+`/g) ?? []) if (command !== "`~/.cursor/mcp.json`") assert.ok(docs.includes(JSON.stringify(command.slice(1, -1)).slice(1, -1)), command);
});
