/**
 * The agents' tag and the skill's reading of a `cloid` are one reading (`lib/agents/tag.ts`, `engine/skill.ts`);
 * an order under a skill counts for its agent everywhere the agents' fills are counted; RXN's own skill is the file the
 * recorded answers use; the switch is off unless the deployment says on.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { agentExitId, agentOfCloid, agentOperationId, protectiveOf } from "../agents/tag.ts";
import { cloidMarks, parseSkill, skillHashOf, skillOperationId } from "../../engine/skill.ts";
import { V1 } from "../../engine/skill-recorded.mjs";
import { HOUSE_SKILLS, houseSkill, houseSkillList, skillsOfAgent } from "./house.ts";
import { skillsOn } from "./flag.ts";
import { HOUSE } from "../agents/house.ts";

let seed = 1;
const random = (bytes) => bytes.map(() => (seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) & 0xff);

test("one reading of a cloid: the agents' tag and the skill's", () => {
  const ids = [];
  for (const n of [1, 2, 99, 100, 4_242, 0xff_ffff]) {
    ids.push(agentOperationId(n, random), agentExitId(n, random), skillOperationId(n, "0x80cd24a2", random));
    const exit = agentExitId(n, random);
    ids.push(`${exit.slice(0, 32)}01`, `${exit.slice(0, 32)}02`);
  }
  ids.push(`0x72786e6578697473${"cd".repeat(7)}00`, `0x72786e6578697473${"cd".repeat(7)}02`, `0x72786e6775617264${"00".repeat(7)}00`, `0x${"ab".repeat(16)}`, null, "0x72786e61");
  for (const id of ids) {
    assert.equal(cloidMarks(id).agent, agentOfCloid(id), `the agent of ${id}`);
    assert.equal(cloidMarks(id).protective, protectiveOf(id), `protective ${id}`);
  }
  const under = skillOperationId(258, "0x80cd24a2", random);
  assert.equal(agentOfCloid(under), 258, "an order under a skill is its agent's for the ledger, the arena, the receipts");
});

test("RXN's own skill: a valid file, for a house agent, the one the recorded answers use", () => {
  for (const { agent, skill } of HOUSE_SKILLS) {
    assert.ok(!("problem" in parseSkill(skill)), `${skill.name} v${skill.version}`);
    assert.ok(HOUSE.some((l) => l.id === agent), `${agent} is a house agent`);
    assert.ok(skill.markets === "*" || skill.markets.every((m) => HOUSE.find((l) => l.id === agent).markets === "*" || HOUSE.find((l) => l.id === agent).markets.includes(m)), "within its agent's markets");
  }
  assert.deepEqual(houseSkill("trend-rider-4h"), V1);
  assert.equal(skillHashOf(houseSkill("trend-rider-4h", 1)), skillHashOf(V1));
  assert.equal(houseSkill("trend-rider-4h", 9), null);
  assert.deepEqual(skillsOfAgent("trend-rider"), [V1]);
  assert.deepEqual(skillsOfAgent("funding-harvest"), []);
  assert.equal(houseSkillList()[0].mark, skillHashOf(V1).slice(0, 10));
  // Every version kept: a later one names the one before it, and it is here.
  const names = new Set(HOUSE_SKILLS.map((h) => h.skill.name));
  for (const name of names) {
    const versions = HOUSE_SKILLS.filter((h) => h.skill.name === name).map((h) => h.skill).sort((a, b) => a.version - b.version);
    versions.forEach((s, i) => {
      assert.equal(s.version, i + 1, `${name}: no version left out`);
      assert.equal(s.previous, i === 0 ? null : skillHashOf(versions[i - 1]));
    });
  }
});

test("RXN_SKILLS: on only when the deployment says on", () => {
  for (const v of ["1", "true", "YES", " on "]) assert.equal(skillsOn({ RXN_SKILLS: v }), true, v);
  for (const v of [undefined, "", "0", "off", "no", "false", "maybe"]) assert.equal(skillsOn({ RXN_SKILLS: v }), false, String(v));
});
