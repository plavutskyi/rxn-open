import { test } from "node:test";
import assert from "node:assert/strict";

import { AGENT_NAME, agentEndingSoon, agentEndsAt, agentNonce, agentReady, agentReplaced, isSignerWindow, keyDaysChosen, makeAgent, rememberKeyDays } from "./key.ts";
import { orderBuilder, MARKET_TENTHS } from "./order.ts";
import { accessOf, accountFor, afterStep, keptDexes, mergeAccounts } from "./store.ts";
import { outcomeWords, problemWords, refusalWords } from "./words.ts";

const OWNER = "0x1111111111111111111111111111111111111111";
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

function memory(seed = {}) {
  const data = new Map(Object.entries(seed));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}

test("the key's name is «RXN»", () => {
  assert.equal(AGENT_NAME, "RXN");
});

test("only the main window holds the key: not a block's own window, not a frame", () => {
  const main = { name: "", top: 1, self: 1 };
  assert.equal(isSignerWindow(main), true);
  assert.equal(isSignerWindow({ ...main, name: "rxn-window-trade" }), false);
  assert.equal(isSignerWindow({ name: "", top: 1, self: 2 }), false);
  assert.equal(isSignerWindow(null), false);
});

test("a new key lives the days chosen — seven unless the person picked a day or three — and is a key for its own address", () => {
  for (const [days, expect] of [[1, 1], [3, 3], [7, 7], [8, 7], [0, 7]]) {
    const agent = makeAgent(OWNER.toUpperCase().replace("0X", "0x"), NOW, days);
    assert.equal(agent.validUntil, NOW + expect * DAY);
    assert.equal(agent.owner, OWNER);
    assert.match(agent.key, /^0x[0-9a-f]{64}$/);
  }
  assert.equal(makeAgent(OWNER, NOW).validUntil, NOW + 7 * DAY, "nothing chosen: seven days");
  const storage = memory();
  assert.equal(keyDaysChosen(storage), 7, "a browser that never chose starts at seven days");
  rememberKeyDays(storage, 1);
  assert.equal(keyDaysChosen(storage), 1, "a day the person chose is kept");
  rememberKeyDays(storage, 3);
  assert.equal(keyDaysChosen(storage), 3);
  rememberKeyDays(storage, 5);
  assert.equal(keyDaysChosen(storage), 7, "a lifetime the page does not offer is the default seven");
  assert.equal(keyDaysChosen(null), 7);
  assert.equal(keyDaysChosen({ getItem: () => { throw new Error("blocked"); } }), 7);
});

test("the key works while the account lists it as «RXN» with more than two minutes left — another app's key under its own name is not this one", () => {
  const agent = makeAgent(OWNER, NOW, 1);
  const rxn = { name: "RXN", address: agent.address, validUntil: NOW + DAY };
  assert.equal(agentEndsAt(agent, [rxn]), NOW + DAY);
  assert.equal(agentReady(agent, [rxn], NOW), true);
  assert.equal(agentReady(agent, [{ ...rxn, name: "Ryntra" }], NOW), false, "the same address under another name is not RXN's approval");
  assert.equal(agentReady(agent, [{ ...rxn, validUntil: NOW + 60_000 }], NOW), false, "in its last two minutes it signs nothing");
  assert.equal(agentReady(agent, [], NOW), false);
  assert.equal(agentReady(null, [rxn], NOW), false);
});

test("«Renew» shows in the key's last day only — a seven-day key for six days says nothing, and never in its last two minutes", () => {
  const agent = makeAgent(OWNER, NOW);
  const rxn = { name: "RXN", address: agent.address, validUntil: NOW + 7 * DAY };
  assert.equal(agentEndingSoon(agent, [rxn], NOW), false, "a fresh seven-day key");
  assert.equal(agentEndingSoon(agent, [rxn], NOW + 6 * DAY - 1), false, "a day and a moment left");
  assert.equal(agentEndingSoon(agent, [rxn], NOW + 6 * DAY), true, "its last day starts");
  assert.equal(agentEndingSoon(agent, [{ ...rxn, validUntil: NOW + 23 * 3_600_000 }], NOW), true);
  assert.equal(agentEndingSoon(agent, [{ ...rxn, validUntil: NOW + 30 * 60_000 }], NOW), true);
  assert.equal(agentEndingSoon(agent, [{ ...rxn, validUntil: NOW + 60_000 }], NOW), false, "in its last two minutes it no longer works");
  assert.equal(agentEndingSoon(agent, [{ ...rxn, address: "0x2222222222222222222222222222222222222222" }], NOW + 6.5 * DAY), false, "another key's end is not this one's");
  /* A key approved for a day before seven became the default works to its end, and shows «Renew» for that day. */
  const dayKey = makeAgent(OWNER, NOW, 1);
  const approvedDay = [{ name: "RXN", address: dayKey.address, validUntil: NOW + DAY }];
  assert.equal(agentReady(dayKey, approvedDay, NOW + 1_000), true);
  assert.equal(agentEndingSoon(dayKey, approvedDay, NOW + 1_000), true);
  assert.equal(agentReady(dayKey, approvedDay, NOW + DAY - 3 * 60_000), true);
  assert.equal(agentReady(dayKey, approvedDay, NOW + DAY - 60_000), false);
});

test("replaced: another «RXN» key took this one's place — never another app's key, never «Turn off»'s two minutes", () => {
  const agent = makeAgent(OWNER, NOW, 1);
  const other = "0x2222222222222222222222222222222222222222";
  assert.equal(agentReplaced(agent, [{ name: "RXN", address: other, validUntil: NOW + DAY }], NOW), true);
  assert.equal(agentReplaced(agent, [{ name: "Ryntra", address: other, validUntil: NOW + DAY }], NOW), false, "the two keys live side by side for now");
  assert.equal(agentReplaced(agent, [{ name: "RXN", address: other, validUntil: NOW + 120_000 }], NOW), false);
  assert.equal(agentReplaced(agent, [{ name: "RXN", address: agent.address, validUntil: NOW + DAY }], NOW), false);
});

test("the key's nonce: never twice the same, one counter for every tab", () => {
  const storage = memory();
  const address = "0x3333333333333333333333333333333333333333";
  const a = agentNonce(storage, address, NOW);
  const b = agentNonce(storage, address, NOW);
  assert.ok(b > a);
  // Another tab reads the same counter.
  const kept = JSON.parse(storage.getItem("rxn.key.nonce.v1"));
  assert.equal(kept[address], b);
});

test("the builder rides on an order only once the person's ceiling covers RXN's 0.02 %", () => {
  const builder = "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2";
  assert.equal(MARKET_TENTHS, 20);
  assert.equal(orderBuilder(builder, 50), builder);
  assert.equal(orderBuilder(builder, 20), builder);
  assert.equal(orderBuilder(builder, 10), null);
  assert.equal(orderBuilder(builder, null), null);
  assert.equal(orderBuilder(null, 50), null);
});

test("where the person stands: fund, turn on, approve the fee, trade — or trading paused by the server", () => {
  const agent = makeAgent(OWNER, NOW, 1);
  const config = { open: true, builder: "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2", builderState: "ACTIVE", at: NOW };
  const profile = { exists: true, agents: [{ name: "RXN", address: agent.address, validUntil: NOW + DAY }], builderApproved: 50, takerRate: null, makerRate: null };
  const base = { owner: OWNER, config, listed: false, profile, agent };
  assert.equal(accessOf(base, NOW), "ready");
  assert.equal(accessOf({ ...base, owner: null }, NOW), "loading");
  assert.equal(accessOf({ ...base, listed: true }, NOW), "listed");
  assert.equal(accessOf({ ...base, profile: { ...profile, exists: false } }, NOW), "unfunded");
  assert.equal(accessOf({ ...base, agent: null }, NOW), "off");
  assert.equal(accessOf({ ...base, profile: { ...profile, builderApproved: 0 } }, NOW), "fee");
  assert.equal(accessOf({ ...base, config: { ...config, builder: null, builderState: "NOT_READY" }, profile: { ...profile, builderApproved: null } }, NOW), "ready", "no paid builder: trading without RXN's fee");
  assert.equal(accessOf({ ...base, config: { ...config, open: false } }, NOW), "paused", "RXN_PAUSED=close: no new key, no new order");
});

test("a step shows as taken at once: the new key under «RXN» (any older «RXN» gone, another app's key kept), the fee's ceiling, «Turn off»", () => {
  const agent = makeAgent(OWNER, NOW, 3);
  const before = { agents: [{ name: "RXN", address: "0x2222222222222222222222222222222222222222", validUntil: NOW + DAY }, { name: "Ryntra", address: "0x4444444444444444444444444444444444444444", validUntil: NOW + DAY }], builderApproved: 0 };
  assert.deepEqual(afterStep(before, { key: agent }).agents, [before.agents[1], { name: "RXN", address: agent.address, validUntil: NOW + 3 * DAY }]);
  assert.equal(afterStep(before, { fee: true }).builderApproved, 50);
  assert.deepEqual(afterStep(before, { off: true }).agents, [before.agents[1]]);
});

test("the words after a step or an order are short and plain", () => {
  assert.equal(refusalWords("DECLINED"), "You declined in your wallet.");
  assert.equal(refusalWords("REFUSED", "Must deposit before performing actions."), "Hyperliquid refused: Must deposit before performing actions.");
  const done = (legs, extra = {}) => ({ ok: true, state: "confirmed", id: null, problems: [], legs, detail: null, ...extra });
  assert.equal(outcomeWords(done([{ kind: "filled", oid: 1, cloid: null, size: 0.0002, averagePrice: 110_000 }]), "order", "BTC"), "Filled 0.0002 BTC at 110000");
  assert.equal(outcomeWords(done([{ kind: "filled", oid: 1, cloid: null, size: 0.0002, averagePrice: 110_000 }]), "close", "BTC"), "Closed 0.0002 BTC at 110000");
  assert.equal(outcomeWords(done([{ kind: "resting", oid: 1, cloid: null }]), "order", "BTC"), "Order placed.");
  assert.equal(outcomeWords(done([{ kind: "error", detail: "Builder fee has not been approved." }], { ok: false }), "order", "BTC"), "Hyperliquid refused RXN’s fee. Approve it again.");
  assert.equal(outcomeWords(done([{ kind: "error", detail: "Order could not immediately match against any resting orders. asset=3" }], { ok: false }), "order", "BTC"), "The price moved. Try again.");
  assert.equal(outcomeWords(done([], { ok: false, state: "refused", problems: ["BELOW_MINIMUM"] }), "order", "BTC"), "Below Hyperliquid’s $10 minimum.");
  assert.equal(outcomeWords(done([], { ok: false, state: "unknown" }), "order", "BTC"), "Hyperliquid did not answer. Check your orders before trying again.");
  assert.equal(problemWords("COST_TOO_HIGH"), "Fees and a day of funding would take over a tenth of the margin. Lower the leverage.");
  assert.equal(problemWords("nonsense"), "Check the order.");
});

test("HIP-3 dexes: each dex's account apart, all of them together for the facts; a dex holding money is never dropped", () => {
  const acc = (value, positions = []) => ({ accountValue: value, withdrawable: value, positions, crossValue: value, crossMaintenance: 0 });
  const accounts = { "": acc(3), xyz: acc(2, [{ coin: "xyz:JPY", size: 0.07 }]), io: acc(0) };
  const all = mergeAccounts(accounts);
  assert.deepEqual([all.accountValue, all.withdrawable, all.positions.map((p) => p.coin), all.crossValue], [5, 5, ["xyz:JPY"], 3]);
  assert.equal(mergeAccounts({ xyz: acc(2) }), null, "nothing without Hyperliquid's own dex");
  assert.equal(accountFor(accounts, "xyz:JPY").accountValue, 2);
  assert.equal(accountFor(accounts, "ETH").accountValue, 3);
  assert.equal(accountFor(accounts, "para:US10Y"), null);
  /* Past sixteen, the oldest idle dex makes room; one holding money stays, and so does the one just added. */
  const many = Array.from({ length: 16 }, (_, i) => `d${i}`);
  const held = { d0: acc(1), d1: acc(0), d2: acc(0, [{ coin: "d2:X", size: 1 }]) };
  assert.deepEqual(keptDexes(many, ["new"], held).slice(0, 3), ["d0", "d2", "d3"]);
  assert.equal(keptDexes(many, ["new"], held).length, 16);
  assert.ok(keptDexes(many, ["new"], held).includes("new"));
  /* Nothing idle to drop: every dex is kept rather than one with money lost. */
  const rich = Object.fromEntries(many.map((d) => [d, acc(1)]));
  assert.equal(keptDexes(many, ["new"], rich).length, 17);
  assert.deepEqual(keptDexes(["xyz"], ["xyz", "", "BAD!"], null), ["xyz"]);
});

test("a HIP-3 coin in the words after an order: its symbol, not its dex", () => {
  const done = (legs) => ({ ok: true, state: "confirmed", id: null, problems: [], legs, detail: null });
  assert.equal(outcomeWords(done([{ kind: "filled", oid: 1, cloid: null, size: 0.07, averagePrice: 157.51 }]), "order", "xyz:JPY"), "Filled 0.07 JPY at 157.51");
});
