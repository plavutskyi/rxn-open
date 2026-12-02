import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { EARN_PATH, EARN_SWITCH, earnOn, REWARDS_HUB_PATH, REWARDS_HUB_SWITCH, rewardsHubOn, switchOf } from "./switch.ts";
import { candidatesOf, CANDIDATES, FAILED_RETRY_MS, failureGate, HLP_VAULTS, readPools } from "./pools.ts";
import { earnView, LIVE_ACTIONS, stateOf } from "./view.ts";
import { hypePriceOf, readMine } from "./mine.ts";
import { browserMessages, DICTIONARIES } from "../../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { FIXTURE, hlpDetails, personAnswers, traderDetails, validatorSummaries, vaultList } from "./fixtures.ts";

const NOW = Date.UTC(2026, 10, 17, 12);
const SOURCES = { info: "https://info.test/info", list: "https://list.test/vaults", hlp: FIXTURE.hlp };

/** Hyperliquid as the fixtures answer it: `/info` by its body, the list by its address. */
function venue(over = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push(body?.type ?? url);
    const answer = (value) => (value instanceof Error ? new Response("no", { status: 500 }) : new Response(JSON.stringify(value), { status: 200 }));
    if (url === SOURCES.list) return answer(over.list ?? vaultList(NOW));
    if (body.type === "validatorSummaries") return answer(over.validators ?? validatorSummaries());
    if (body.type === "vaultDetails") {
      if (body.vaultAddress === FIXTURE.hlp) return answer(over.hlp ?? hlpDetails(NOW));
      return answer(traderDetails(NOW).find((v) => v.vaultAddress === body.vaultAddress) ?? null);
    }
    throw new Error(`unexpected ${url}`);
  };
  return { fetchImpl, calls };
}

test("the switches: on only when the deployment says so; anything else is off, and a typo is no «on»", () => {
  assert.equal(EARN_SWITCH, "RXN_EARN");
  assert.equal(REWARDS_HUB_SWITCH, "RXN_REWARDS_HUB");
  for (const word of ["1", "true", "YES", " on "]) assert.equal(switchOf(word), true, word);
  for (const word of [undefined, "", "0", "false", "No", "off"]) assert.equal(switchOf(word), false, String(word));
  assert.equal(switchOf("onn"), null);
  assert.equal(earnOn({}), false);
  assert.equal(earnOn({ RXN_EARN: "onn" }), false, "neither on nor off: off");
  assert.equal(earnOn({ RXN_EARN: "on" }), true);
  assert.equal(rewardsHubOn({ RXN_EARN: "on" }), false, "each page its own switch");
  assert.equal(rewardsHubOn({ RXN_REWARDS_HUB: "1" }), true);
  assert.equal(EARN_PATH, "/earn");
  assert.equal(REWARDS_HUB_PATH, "/rewards/hub", "beside the register of fee refunds, which keeps /rewards");
  for (const address of Object.values(HLP_VAULTS)) assert.match(address, /^0x[0-9a-f]{40}$/, "HLP's address, lower-cased as the venue answers it");
  // Both pages are written whole by the server: their words never ride in another page's payload.
  for (const ns of ["earn", "rewards"]) assert.deepEqual(browserMessages("en", true)[ns], {}, ns);
});

test("the list of vaults gives only addresses: a trader's own, open, the biggest first", () => {
  const list = vaultList(NOW);
  const picked = candidatesOf(list);
  assert.ok(!picked.includes(FIXTURE.hlp), "HLP is its own card");
  assert.ok(!picked.includes("0x1212121212121212121212121212121212121212"), "a closed vault is never read");
  assert.equal(picked[0], FIXTURE.vaults[1], "the biggest first");
  assert.equal(candidatesOf(list, 2).length, 2);
  assert.ok(CANDIDATES >= 8);
  assert.deepEqual(candidatesOf([{ vaultAddress: FIXTURE.vaults[0], tvl: "5", isClosed: false, relationship: { type: "normal" } }]), [FIXTURE.vaults[0]], "the fields bare, too");
  assert.equal(candidatesOf({}), null);
  assert.equal(candidatesOf([{ what: 1 }]), null, "a list of something else is no list");
  assert.deepEqual(candidatesOf([]), []);
});

test("the pools read on their own: one that fails is null, the others stand", async () => {
  const { fetchImpl, calls } = venue();
  const read = await readPools(fetchImpl, SOURCES, NOW);
  assert.equal(read.hlp.address, FIXTURE.hlp);
  assert.equal(read.validators.length, 4);
  assert.equal(read.traders.length, 6);
  assert.equal(calls.filter((c) => c === "vaultDetails").length, 7, "HLP and the six candidates, nothing more");
  const broken = await readPools(venue({ hlp: new Error("down"), list: { not: "a list" } }).fetchImpl, SOURCES, NOW);
  assert.equal(broken.hlp, null);
  assert.equal(broken.traders, null);
  assert.equal(broken.validators.length, 4);
});

test("a failed round is remembered a minute: the next visitors are not held on Hyperliquid's timeouts", () => {
  const gate = failureGate();
  assert.equal(gate.shut(NOW), false, "nothing failed yet: ask");
  gate.failed(NOW);
  assert.equal(gate.shut(NOW + 1), true);
  assert.equal(gate.shut(NOW + FAILED_RETRY_MS - 1), true);
  assert.equal(gate.shut(NOW + FAILED_RETRY_MS), false, "then ask again");
  assert.equal(FAILED_RETRY_MS, 60_000);
});

test("the cards: the engine's figures in place, the past said as the past, a pool not read said so, no card for a pool that does not exist yet", async () => {
  const view = earnView(await readPools(venue().fetchImpl, SOURCES, NOW));
  assert.deepEqual(view.cards.map((c) => c.id), ["hlp", "stake", "vaults"]);
  assert.ok(view.cards.every((c) => c.soon === false), "no pool is listed «soon»: one that does not exist has no card");
  const [hlp, stake, vaults] = view.cards;
  assert.equal(hlp.yield.kind, "month", "HLP: its last 30 days as they were");
  assert.ok(hlp.read && hlp.yield.year > 0.08 && hlp.yield.year < 0.14, `HLP's pace as a year: ${hlp.yield.year}`);
  assert.ok(Math.abs(hlp.yield.month - (hlp.yield.year * view.hlpDays) / 365) < 1e-12, "the year is the month at its pace, nothing more");
  assert.deepEqual(hlp.wait, { kind: "lock", days: 4 });
  assert.equal(hlp.risk, "medium");
  assert.equal(hlp.size.kind, "tvl");
  assert.equal(stake.size.value, 3, "a jailed validator cannot be backed");
  assert.equal(stake.yield.kind, "rate");
  assert.ok(stake.yield.year > 0.02 && stake.yield.year < 0.03, `staking: ${stake.yield.year}`);
  assert.deepEqual(stake.wait, { kind: "unstake", days: 7 });
  assert.equal(stake.risk, "medium", "HYPE's price and seven days out: never «low»");
  assert.equal(vaults.action, "browse");
  assert.deepEqual(vaults.wait, { kind: "lock", days: 1 });
  assert.equal(vaults.risk, "high");
  assert.equal(vaults.yield.kind, "median", "never the best vault's month made a year");
  assert.equal(vaults.yield.count, view.traders.length);
  assert.equal(vaults.yield.gained, view.traders.filter((r) => r.month > 0).length);
  assert.ok(!("year" in vaults.yield));
  const months = view.traders.map((r) => r.month).sort((a, b) => a - b);
  assert.ok(vaults.yield.month <= months.at(-1) && vaults.yield.month >= months[0]);
  assert.ok(!view.traders.some((r) => r.name === "New Kid"), "under a month old: not listed");
  assert.ok(view.traders.some((r) => r.name === "Momentum 5x" && r.month < 0), "the losing vault is listed like any other");
  const sizes = view.traders.map((r) => r.tvl);
  assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a), "by size, not by result");
  assert.ok(view.traders.every((r) => !("year" in r) && !("risk" in r)), "no trader's month made a year; one risk word, on the card");
  // A pool says «Open» only while its action works on RXN. Deposits and stakes wait for their testnet check and
  // browsing traders' vaults only reads: no pool is «Open» now, and none carries any other label.
  assert.deepEqual(view.cards.map((c) => c.state), ["view", "view", "view"]);
  assert.equal(LIVE_ACTIONS.size, 0, "no deposit, stake or vault action is open on RXN yet");
  assert.equal(stateOf("stake"), "view");
  const none = earnView({ at: NOW, hlp: null, validators: null, traders: null });
  assert.deepEqual(none.cards.slice(0, 3).map((c) => [c.read, c.yield, c.size]), [[false, null, null], [false, null, null], [false, null, null]]);
  assert.equal(none.traders, null);
  assert.ok(none.cards.every((c) => c.state !== "open"), "a pool not read is never «Open»");
});

test("the person's tiles: their vaults and staking from public reads, a failed read leaves the tiles partial", async () => {
  const answers = personAnswers(NOW);
  const info = async (body) => {
    if (body.type === "vaultDetails") return answers.vaultDetails[body.vaultAddress];
    return answers[body.type];
  };
  const tiles = await readMine(FIXTURE.person.toUpperCase().replace("0X", "0x"), info, NOW);
  assert.equal(tiles.partial, false);
  assert.equal(tiles.deposits, 1500 + 500 + 10 * 38.5);
  assert.ok(Math.abs(tiles.earned - (21.4 - 3.1 + 0.023 * 38.5)) < 1e-9);
  assert.equal(tiles.withdrawNow, 1500 + 10 * 38.5, "the trader's vault still in its day");
  const failing = await readMine(FIXTURE.person, async (body) => (body.type === "allMids" ? Promise.reject(new Error("down")) : info(body)), NOW);
  assert.equal(failing.partial, true);
  assert.equal(await readMine(FIXTURE.person, async () => Promise.reject(new Error("down")), NOW), null, "nothing read: no tiles at all");
  assert.equal(hypePriceOf({ HYPE: "38.5" }), 38.5);
  assert.equal(hypePriceOf({}), null);
});

test("the page: no «Soon», no «View only» beside a button that does nothing — each button says what it does", () => {
  const page = readFileSync(new URL("../../components/earn/EarnPage.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /viewOnly|testnetFirst|\bdisabled\b|pillSoon|pillView/);
  assert.match(page, /\{card\.state === 'open' \? <span className=\{`\$\{s\.pill\} \$\{s\.pillOpen\}`\}>\{t\('open'\)\}<\/span> : null\}/, "«Open» only while its action works on RXN");
  assert.match(page, /href=\{venuePageOf\(/, "a deposit or a stake opens the pool on Hyperliquid's own page");
  assert.match(page, /\{t\('view'\)\} ↗/);
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].earn;
    for (const key of ["viewOnly", "testnetFirst"]) assert.equal(key in words, false, `${locale}: no ${key}`);
    assert.ok(words.view, `${locale}: the button's words`);
  }
});
