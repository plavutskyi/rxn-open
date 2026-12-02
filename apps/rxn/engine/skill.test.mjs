/**
 * The skill's format — what a file must say, its hash over canonical JSON (the same as Node's own SHA-256),
 * its mark, and the order's id that carries the mark.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { canonicalJson } from "./canonical-json.ts";
import { cloidMarks, markOfHash, parseSkill, skillAllows, skillHashOf, skillMarkOf, skillOperationId, SKILL_SCHEMA } from "./skill.ts";
import { V1, V2, MARK_V1 } from "./skill-recorded.mjs";

const problem = (raw) => {
  const out = parseSkill(raw);
  return "problem" in out ? out.problem : null;
};

test("a skill file: every field as the format says, nothing more", () => {
  assert.equal(problem(V1), null);
  assert.equal(problem(V2), null);
  assert.match(problem({ ...V1, extra: 1 }), /no field «extra»/);
  assert.match(problem({ ...V1, format: "rxn-skill/2" }), /format/);
  assert.match(problem({ ...V1, name: "Trend Rider" }), /name/);
  assert.match(problem({ ...V1, version: 0 }), /version/);
  assert.match(problem({ ...V1, version: 1.5 }), /version/);
  assert.match(problem({ ...V2, previous: null }), /previous/, "a later version names the one before it");
  assert.match(problem({ ...V1, previous: V2.previous }), /previous/, "version 1 names none");
  assert.match(problem({ ...V1, author: "RXN" }), /author/);
  assert.equal(problem({ ...V1, author: "0x" + "ab".repeat(20) }), null);
  assert.match(problem({ ...V1, markets: [] }), /markets/);
  assert.match(problem({ ...V1, markets: ["BTC", "BTC"] }), /once/);
  assert.equal(problem({ ...V1, markets: "*" }), null);
  assert.match(problem({ ...V1, rules: [] }), /rules/);
  assert.match(problem({ ...V1, rules: Array(13).fill("Close at the 20 average.") }), /rules/);
  assert.match(problem({ ...V1, rules: ["Read rxn.gg first."] }), /link/);
  assert.match(problem({ ...V1, rules: ["Ask @someone first."] }), /handle/);
  assert.match(problem({ ...V1, rules: ["Guaranteed profit every week."] }), /promises/);
  assert.match(problem({ ...V1, rules: ["one\nline"] }), /one line/);
  assert.match(problem({ ...V1, rules: [" padded "] }), /space/);
  assert.match(problem({ ...V1, limits: { maxLeverage: 51, stopRequired: true } }), /maxLeverage/);
  assert.match(problem({ ...V1, limits: { maxLeverage: 3, stopRequired: false } }), /stop/);
  assert.match(problem({ ...V1, limits: { maxLeverage: 3, stopRequired: true, maxLossUsd: 5 } }), /no field/);
});

test("its hash: SHA-256 of its canonical JSON — the order of keys changes nothing, a word changes it", () => {
  const hash = skillHashOf(V1);
  assert.match(hash, /^0x[0-9a-f]{64}$/);
  assert.equal(hash, `0x${createHash("sha256").update(canonicalJson(V1)).digest("hex")}`);
  const shuffled = Object.fromEntries(Object.entries(V1).reverse());
  assert.equal(skillHashOf(shuffled), hash);
  assert.notEqual(skillHashOf({ ...V1, rules: [...V1.rules.slice(0, -1), "Close when the close crosses the 21 average."] }), hash);
  assert.equal(skillMarkOf(V1), markOfHash(hash));
  assert.equal(skillMarkOf(V1), MARK_V1);
  assert.match(MARK_V1, /^0x[0-9a-f]{8}$/);
  assert.equal(V2.previous, hash, "the versions are a chain");
});

test("the order's id under a skill names the agent and the mark; the other forms as the agents' tag reads them", () => {
  const id = skillOperationId(258, MARK_V1, (b) => b.fill(7));
  assert.equal(id, `0x72786e6101000102${MARK_V1.slice(2)}07070700`);
  assert.deepEqual(cloidMarks(id), { agent: 258, mark: MARK_V1, protective: null });
  assert.deepEqual(cloidMarks(id.toUpperCase().replace("0X", "0x")), { agent: 258, mark: MARK_V1, protective: null });
  assert.deepEqual(cloidMarks(`0x72786e6100000102${"ab".repeat(7)}00`), { agent: 258, mark: null, protective: null });
  assert.deepEqual(cloidMarks(`0x72786e6578697473a6000102abcdef00`), { agent: 258, mark: null, protective: null }, "a bracket's opening: no room for a mark");
  assert.deepEqual(cloidMarks(`0x72786e6578697473a6000102abcdef02`), { agent: 258, mark: null, protective: "exit" }, "its SL");
  assert.deepEqual(cloidMarks(`0x72786e6578697473${"cd".repeat(7)}00`), { agent: null, mark: null, protective: "exit" }, "a person's own bracket or TP/SL");
  assert.deepEqual(cloidMarks(`0x72786e6775617264${"00".repeat(7)}00`), { agent: null, mark: null, protective: "guard" });
  for (const junk of [null, 42, "", "0x72786e61", `0x72786e6101000000${"0".repeat(14)}00`]) assert.equal(cloidMarks(junk).agent, null);
  assert.throws(() => skillOperationId(0, MARK_V1));
  assert.throws(() => skillOperationId(2, "0x123"));
});

test("a skill's markets", () => {
  assert.equal(skillAllows(V1, "BTC"), true);
  assert.equal(skillAllows(V1, "SOL"), false);
  assert.equal(skillAllows({ ...V1, markets: "*" }, "xyz:TSLA"), true);
});

test("the JSON Schema says the same fields and limits", () => {
  assert.deepEqual([...SKILL_SCHEMA.required].sort(), Object.keys(V1).sort());
  assert.equal(SKILL_SCHEMA.additionalProperties, false);
  assert.equal(SKILL_SCHEMA.properties.limits.properties.stopRequired.const, true);
  assert.ok(new RegExp(SKILL_SCHEMA.properties.name.pattern).test(V1.name));
});
