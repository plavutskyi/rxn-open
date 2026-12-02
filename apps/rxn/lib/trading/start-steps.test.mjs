import { test } from "node:test";
import assert from "node:assert/strict";

import { anyNetwork, START_STEPS, startMarks, startShown, startStepOf } from "./start-steps.ts";
import { makeAgent } from "./key.ts";
import { accessOf } from "./store.ts";

const OWNER = "0x1111111111111111111111111111111111111111";
const BUILDER = "0x2222222222222222222222222222222222222222";
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

test("four steps, in the order a person walks them: connect, add money, turn trading on, trade", () => {
  assert.deepEqual(START_STEPS, ["connect", "fund", "enable", "trade"]);
});

test("where the account stands picks the step: no wallet, no money, no key or fee, ready", () => {
  assert.equal(startStepOf(null), "connect", "no wallet connected");
  assert.equal(startStepOf("unfunded"), "fund");
  for (const access of ["off", "replaced", "fee"]) assert.equal(startStepOf(access), "enable", access);
  assert.equal(startStepOf("ready"), "trade");
  for (const access of ["loading", "listed", "paused"]) assert.equal(startStepOf(access), null, `${access}: the steps say nothing`);
});

test("the marks: every step before the current one done, the current one now, the rest later", () => {
  assert.deepEqual(startMarks("connect"), [["connect", "now"], ["fund", "later"], ["enable", "later"], ["trade", "later"]]);
  assert.deepEqual(startMarks("fund"), [["connect", "done"], ["fund", "now"], ["enable", "later"], ["trade", "later"]]);
  assert.deepEqual(startMarks("enable"), [["connect", "done"], ["fund", "done"], ["enable", "now"], ["trade", "later"]]);
  assert.deepEqual(startMarks("trade"), [["connect", "done"], ["fund", "done"], ["enable", "done"], ["trade", "now"]]);
  for (const at of START_STEPS) assert.equal(startMarks(at).filter(([, mark]) => mark === "now").length, 1, `${at}: one step is now`);
});

test("the list stands on the money step; on the next only for the account seen with no money here; never on connect or trade", () => {
  assert.equal(startShown("fund", false), "fund");
  assert.equal(startShown("fund", true), "fund");
  assert.equal(startShown("enable", true), "enable", "money just came: the list goes on to the next step");
  assert.equal(startShown("enable", false), null, "a key run out on a funded account: the panel as it was");
  for (const at of ["connect", "trade", null]) {
    assert.equal(startShown(at, true), null, String(at));
    assert.equal(startShown(at, false), null, String(at));
  }
});

test("read as the store reads the account: no money → step 2 of 4 with step 1 done; money in → step 3; key and fee approved → the ticket", () => {
  const agent = makeAgent(OWNER, NOW, 1);
  const config = { open: true, builder: BUILDER, builderState: "ACTIVE", at: NOW };
  const ready = { exists: true, agents: [{ name: "RXN", address: agent.address, validUntil: NOW + DAY }], builderApproved: 50, takerRate: null, makerRate: null };
  const empty = { exists: false, agents: [], builderApproved: null, takerRate: null, makerRate: null };
  const base = { owner: OWNER, config, listed: false, agent };
  const step = (profile, extra = {}) => startStepOf(accessOf({ ...base, profile, ...extra }, NOW));

  assert.equal(step(empty), "fund", "Hyperliquid does not know the account");
  assert.deepEqual(startMarks(step(empty)).map(([, mark]) => mark), ["done", "now", "later", "later"]);
  assert.equal(step(empty, { config: { ...config, open: false } }), "fund", "paused or not, money can come in");
  assert.equal(step({ ...empty, exists: true }, { agent: null }), "enable", "money in, no key yet");
  assert.equal(step({ ...ready, builderApproved: 0 }), "enable", "the key on, RXN's fee not approved");
  assert.equal(step(ready), "trade");
  assert.equal(startShown(step(ready), true), null, "ready: the ticket, not the list");
  assert.equal(step(empty, { listed: true }), null, "an address that cannot trade on RXN hears no steps");
});

test("«any network» is said only where a way in takes it: Relay's card or its route", () => {
  assert.equal(anyNetwork(["relay", "arbitrum"]), true);
  assert.equal(anyNetwork(["route"]), true, "an account opened with a Solana wallet: Relay's route from that wallet");
  assert.equal(anyNetwork(["arbitrum"]), false);
  assert.equal(anyNetwork(["unit", "exchange"]), false);
  assert.equal(anyNetwork([]), false);
});
