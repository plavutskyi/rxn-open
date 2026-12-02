/**
 * An agent's skill passport at rxn.gg/v1/agents/{id}/passport, on recorded Hyperliquid answers
 * (`engine/skill-recorded.mjs`): no route and not in the document while `RXN_SKILLS` is off — the document then is the
 * one production serves — and on, the passport by its OpenAPI schema, with its requests and hash, recounted to the same
 * hash from the same answers, and to another when one fill changes. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { verifyPassport } from "../../engine/skill-passport.ts";
import { AGENT, DEMO_A, DEMO_B, MARK_V1, recordedInfo, TO } from "../../engine/skill-recorded.mjs";
import { passportFor } from "../skills/passport.ts";
import { memoryCache } from "./cache.ts";
import { openApiOf, V1_SCHEMAS } from "./openapi.ts";
import { routeOf, routesOf, SKILL_ROUTES, V1_INPUTS } from "./routes.ts";
import { serveV1 } from "./serve.ts";
import { SKILL_SCHEMAS } from "./skills-openapi.ts";
import { memoryWindow } from "./window.ts";

const RUNS = [
  { agent: "trend-rider", account: DEMO_A, lossUsd: 100, from: TO - 9 * 86_400_000, until: TO },
  { agent: "trend-rider", account: DEMO_B, lossUsd: 100, from: TO - 9 * 86_400_000, until: TO },
  { agent: "trend-rider", account: DEMO_A, lossUsd: 50, from: TO - 2 * 86_400_000, until: TO },
  { agent: "momentum", account: DEMO_B, lossUsd: 50, from: TO - 2 * 86_400_000, until: TO },
];

function rest({ skills = true, change, passport = true } = {}) {
  const recorded = recordedInfo({ change });
  const now = () => TO + 90_000;
  const deps = {
    on: true,
    skills,
    ...(passport ? { passport: (id) => passportFor(id, { listing: async () => null, runs: async () => RUNS, info: recorded.info, network: "mainnet", now }) } : {}),
    reads: { hl: null, markets: null, now },
    window: memoryWindow(),
    cache: memoryCache(),
    now,
    callerOf: () => "one",
    origin: "https://rxn.gg",
  };
  const get = async (path) => {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url), url.pathname.split("/").slice(2).map(decodeURIComponent), deps);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body };
  };
  return { get, recorded };
}

/* A small JSON Schema check: the parts of 2020-12 the passport's schema uses. */
const ROOT = { ...V1_SCHEMAS, ...SKILL_SCHEMAS };
function check(schema, value, path = "$") {
  if (schema.$ref) return check(ROOT[schema.$ref.split("/").pop()], value, path);
  if ("const" in schema) return JSON.stringify(schema.const) === JSON.stringify(value) ? null : `${path}: not ${JSON.stringify(schema.const)}`;
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => check(s, value, path) === null);
    return fits.length === 1 ? null : `${path}: fits ${fits.length} of oneOf`;
  }
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;
  const types = schema.type === undefined ? null : [schema.type].flat();
  if (types && !types.some((t) => t === kind || (t === "number" && kind === "integer"))) return `${path}: ${kind} is not ${types.join("|")}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path}: ${JSON.stringify(value)} not in enum`;
  if (schema.pattern && typeof value === "string" && !new RegExp(schema.pattern).test(value)) return `${path}: not in its pattern`;
  if (schema.format === "date-time" && typeof value === "string" && Number.isNaN(Date.parse(value))) return `${path}: not a date-time`;
  if (kind === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) return `${path}.${key}: missing`;
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key];
      if (!sub) {
        if (schema.additionalProperties === false) return `${path}.${key}: not in the schema`;
        continue;
      }
      const problem = check(sub, item, `${path}.${key}`);
      if (problem) return problem;
    }
  }
  if (kind === "array" && schema.items) {
    for (const [i, item] of value.entries()) {
      const problem = check(schema.items, item, `${path}[${i}]`);
      if (problem) return problem;
    }
  }
  return null;
}

test("off: no route, not in the index or the document — the document is the one production serves", async () => {
  for (const options of [{ skills: false }, { skills: true, passport: false }]) {
    const { get } = rest(options);
    assert.equal((await get("/v1/agents/trend-rider/passport")).status, 404);
    const index = await get("/v1");
    assert.ok(!index.body.routes.some((r) => r.includes("passport")));
    const doc = await get("/v1/openapi.json");
    assert.deepEqual(doc.body, openApiOf("https://rxn.gg", {}));
    assert.ok(!("/agents/{id}/passport" in doc.body.paths));
    assert.ok(!("Passport" in doc.body.components.schemas));
  }
  assert.equal(routeOf(["agents", "trend-rider", "passport"]), null);
  assert.ok(routeOf(["agents", "trend-rider", "passport"], { skills: true }));
  assert.ok(!routesOf({}).some((r) => r.read === "get_passport"));
});

test("on: the passport by its schema, with every request it was counted from and its hash — anyone recounts it", async () => {
  const { get } = rest();
  const doc = (await get("/v1/openapi.json")).body;
  const path = doc.paths["/agents/{id}/passport"];
  assert.ok(path, "in the document");
  assert.deepEqual(path.get.parameters.map((p) => [p.name, p.in, p.required]), [["id", "path", true]]);
  assert.ok(path.get.responses["404"]);
  assert.ok(doc.tags.some((t) => t.name === "Agents"));
  assert.ok((await get("/v1")).body.routes.includes("/v1/agents/{id}/passport"));

  const first = await get("/v1/agents/trend-rider/passport");
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("x-rxn-cache"), "miss");
  assert.equal(check({ $ref: "#/components/schemas/Passport" }, first.body), null);
  const p = first.body;
  assert.deepEqual(p.agent, { ...AGENT, tag: "0x72786e6100000002" });
  assert.equal(p.window.to, new Date(TO).toISOString(), "a minute before the last whole minute");
  assert.equal(p.window.from, new Date(TO - 9 * 86_400_000).toISOString(), "from the first run");
  assert.deepEqual(p.accounts, [DEMO_A, DEMO_B], "each run account once");
  assert.deepEqual(p.runs.map((r) => [r.account, Date.parse(r.until) - Date.parse(r.from)]), [[DEMO_A, 9 * 86_400_000], [DEMO_A, 2 * 86_400_000], [DEMO_B, 9 * 86_400_000]], "every signed run of this agent, with its own days — not another agent’s");
  assert.equal(p.history.whole, true);
  assert.equal(p.files.length, 1, "RXN's own skill for its agent");
  assert.equal(p.rows.find((r) => r.mark === MARK_V1).file, "shown");
  assert.ok(p.requests.length >= 4);

  const verdict = await verifyPassport(p, recordedInfo().info);
  assert.equal(verdict.same, true, "the same requests, the same passport and hash");

  const again = await get("/v1/agents/trend-rider/passport");
  assert.equal(again.headers.get("x-rxn-cache"), "hit");
  assert.equal(again.body.hash, p.hash);

  // One fill changed in Hyperliquid's answers: the route's passport and its hash change.
  const changed = rest({ change: (fills) => {
    const f = fills.get(DEMO_A).find((x) => x.dir === "Close" && x.cloid?.startsWith(`0x72786e6101000002${MARK_V1.slice(2)}`));
    f.px = String(Number(f.px) - 40);
  } });
  const other = (await changed.get("/v1/agents/trend-rider/passport")).body;
  assert.notEqual(other.hash, p.hash);
  assert.notEqual(other.rows[0].netUsd, p.rows[0].netUsd);
  assert.equal((await verifyPassport(p, changed.recorded.info)).same, false);
});

test("failures in words: no such agent 404, a malformed id 400, a parameter it does not take 400", async () => {
  const { get } = rest();
  const none = await get("/v1/agents/nobody-here/passport");
  assert.equal(none.status, 404);
  assert.match(none.body.error, /No agent «nobody-here»/);
  assert.equal((await get("/v1/agents/Bad_Id!/passport")).status, 400);
  assert.equal((await get("/v1/agents/trend-rider/passport?from=1")).status, 400);
  assert.equal(SKILL_ROUTES.length, 1);
  assert.deepEqual(V1_INPUTS.get_passport.required, ["id"]);
});
