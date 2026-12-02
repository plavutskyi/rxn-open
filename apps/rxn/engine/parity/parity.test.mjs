/**
 * The money logic of RXN's engine is the futures engine's, byte for byte
 * (the builder's 2 bps and 0 on Alo, the 0.05 % ceiling the
 * person approves, the signatures, the wire) — but for the one change made
 * for RXN alone: 0.5 bps on a HIP-3 market in
 * growth mode, and the builder on post-only at 0 — and the leverage up to the
 * market's own maximum, no ceiling of RXN's.
 *
 * Three checks:
 * 1. RXN's copy answers every parity case (`cases.mjs`: msgpack, the actions,
 *    the signatures, the intent engine, the ticket, the approvals) with the
 *    original's bytes as `golden.json` keeps them — always, also once RXN is
 *    a repository of its own. Two differences are the copy's by right: the
 *    name — the trading key's («RXN») and the fee's in the error above 5 bps
 *    (`FEE_CASES`) — and the fee change, the leverage change
 *    (`LEVERAGE_CHANGE_CASES`) and the key's life (`KEY_LIFE_CHANGE_CASES`). With all
 *    written back (`loadCopyAsOriginal`) the copy gives the original's bytes
 *    on every case; with the name alone written back it differs in exactly
 *    the fee change's cases (`FEE_CHANGE_CASES`), each in the one way the
 *    fee change says; under its own name in those and in the cases that say the name
 *    (`NAME_CASES`, `FEE_CASES`) — a difference anywhere else fails.
 * 2. Where the original is in the checkout (`lib/arc/perps`), both engines
 *    are run side by side on the same cases, and the golden file is held to
 *    the original too — neither can drift without this test saying so.
 * 3. The files: every file copied from the original is still the original's,
 *    byte for byte, but the four that leave out Arc — and of those the money
 *    rules are compared as text; the approvals are the original's text but
 *    for the three lines that say the name and the blocks of the key's life.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { allCases, groupOf, outputs } from "./cases.mjs";
import { ENGINE, KEY_NAME, NAMED, ORIGINAL, OWN_WORDS, RXN_CHANGES, loadCopy, loadCopyAsOriginal, loadCopyUnderOriginalName, loadOriginal, originalPresent, originalWordsPresent, underRxnChangesUndone, underOriginalName } from "./load.mjs";

const golden = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8"));
const copy = await outputs(await loadCopy());
const copyUnderOriginalName = await outputs(await loadCopyUnderOriginalName());
const copyAsOriginal = await outputs(await loadCopyAsOriginal());
const original = originalPresent() ? await outputs(await loadOriginal()) : null;

/**
 * The cases that say the trading key's name, and so differ under RXN's: the approval's action, its typed data, the
 * wallet's JSON and its signature (on mainnet and testnet — the signer recovered is the same key either way), the name
 * itself, and reading the name back. Every other case gives the original's bytes under RXN's name too.
 */
const NAME_CASES = [
  ...["approveAgent", "approveAgent testnet"].flatMap((name) => ["action", "typed data", "wallet JSON", "signature"].map((part) => `signing · ${name} · ${part}`)),
  "agentKey · AGENT_NAME",
  'agentKey · agentNameUntil "Ryntra valid_until 1791000000000"',
  'agentKey · agentNameUntil "RXN valid_until 1791000000000"',
];
/**
 * The cases that say whose fee it is: the error `builderFee` throws above 5 bps — «RXN's fee» in the copy, «Ryntra's fee»
 * in the original. Every other word of theirs is the original's.
 */
const FEE_CASES = [
  "actions · market order refuses builder 51",
  "actions · market order refuses builder 51 · packed",
  ...["51", "100", "-1", "2.5"].map((tenths) => `market · builderFee ${tenths}`),
  "market · buildTicket 5",
];
/**
 * The fee change's cases, every one named: the growth rate itself, the rate of each order that may take liquidity on a HIP-3
 * market in growth mode (5 where the original, knowing no growth mode, says 20), and a post-only order with the builder
 * at 0 — its action, its bytes, its hash and its whole run carry `"builder":{…,"f":0}` where the original's carry none.
 * Post-only and a trailing stop on a market in growth mode stay 0, as in the original.
 */
const FEE_CHANGE_CASES = [
  "ticket · RYNTRA_GROWTH_TENTHS",
  ...["market Gtc", "market Ioc", "market Alo", "limit Gtc", "limit Ioc", "stop Gtc", "stop Ioc", "stop Alo"].map((order) => `ticket · ryntraTenthsFor ${order} growth`),
  ...["action", "packed", "hash expires"].map((part) => `intent · place Alo + builder 0 · ${part}`),
  "intent · engine run · place Alo + builder 0",
];
/**
 * The leverage change's cases: the leverage a person may choose is the market's own maximum — 40× on BTC, 25× on ETH, 50× on a
 * HIP-3 market that allows it — where the original holds it to 20× or 10×; with it the default (2×), the steps up to it
 * and the word asked; and a ticket asked for 30× on a 25× market works at 25×, where the original's at 20×. Nothing else.
 */
const LEVERAGE_CHANGE_CASES = ["market · leverage BTC 40", "market · leverage ETH 25", "market · leverage para:US10Y 50", "market · buildTicket 3"];
/**
 * The key's life change's cases: the default itself — seven days where the original's is one — and every lifetime the
 * person may not choose (8, 0, "x", 2.5, null), which falls back to that default. A lifetime the person may choose (1, 3,
 * 7, "3"), the ceiling of seven days, the choices, the slack and the last two minutes answer as before.
 */
const KEY_LIFE_CHANGE_CASES = ["agentKey · AGENT_DAYS", ...[8, 0, "x", 2.5, null].map((value) => `agentKey · agentDays ${JSON.stringify(value)}`)];
/**
 * The liquidation change's cases: every ticket the engine builds — each now says the rate its TP or SL pays to
 * leave (`exitRate`), and an isolated ticket's liquidation is worked with the order's fee out of its margin. Nothing else.
 */
const LIQUIDATION_CHANGE_CASES = Object.keys(golden.outputs).filter((name) => name.startsWith("ticket · buildOrderTicket "));
/** Every case the changes made for RXN touch. */
const RXN_CHANGE_CASES = [...FEE_CHANGE_CASES, ...LEVERAGE_CHANGE_CASES, ...KEY_LIFE_CHANGE_CASES, ...LIQUIDATION_CHANGE_CASES];
const sorted = (list) => [...list].sort();
const noOriginal = original === null && "the original engine (lib/arc/perps) is not in this checkout — golden.json stands for it";

function compare(left, right) {
  const groups = new Map();
  const differ = [];
  for (const name of Object.keys(right)) {
    const group = groupOf(name);
    const entry = groups.get(group) ?? { cases: 0, same: 0 };
    entry.cases += 1;
    if (left[name] === right[name]) entry.same += 1;
    else differ.push(name);
    groups.set(group, entry);
  }
  return { groups, differ };
}

function report(t, title, groups) {
  t.diagnostic(title);
  for (const [group, { cases, same }] of groups) t.diagnostic(`${group.padEnd(9)} ${String(same).padStart(4)}/${String(cases).padEnd(4)} identical`);
}

test("every parity case has a golden answer, and nothing else does", () => {
  assert.deepEqual(Object.keys(golden.outputs), allCases().map(([name]) => name));
  assert.equal(golden.cases, Object.keys(golden.outputs).length);
  assert.ok(golden.cases > 1_000);
});

test("RXN's copy, its key's name and the fee change written back, gives the original's bytes on every case (golden.json)", (t) => {
  const { groups, differ } = compare(copyAsOriginal, golden.outputs);
  report(t, "copy with the name and the fee change written back vs golden (the original's recorded bytes):", groups);
  assert.deepEqual(differ, [], `differs: ${differ.slice(0, 5).join(" | ")}`);
});

test("the fee change: under the original's name, the copy differs only in its cases — and each the one way it says", () => {
  assert.deepEqual(sorted(compare(copyUnderOriginalName, golden.outputs).differ), sorted(RXN_CHANGE_CASES));
  const mine = copyUnderOriginalName;
  const theirs = golden.outputs;
  /* The growth rate: 0.5 bps, a constant the original does not have. */
  assert.equal(mine["ticket · RYNTRA_GROWTH_TENTHS"], "5");
  assert.equal(theirs["ticket · RYNTRA_GROWTH_TENTHS"], '"<undefined>"');
  /* On a market in growth mode an order that may take liquidity carries 5 where the original says 20; elsewhere 20 stays. */
  for (const name of FEE_CHANGE_CASES.filter((item) => item.includes("ryntraTenthsFor"))) {
    assert.equal(mine[name], "5", name);
    assert.equal(theirs[name], "20", name);
    assert.equal(mine[name.replace(/ growth$/, "")], "20", name);
  }
  for (const order of ["limit Alo", "trailing Gtc", "trailing Ioc", "trailing Alo"]) assert.equal(mine[`ticket · ryntraTenthsFor ${order} growth`], "0", order);
  /* Post-only with the builder at 0: the original's action with `"builder":{"b":…,"f":0}` after its grouping, nothing else. */
  const builderZero = ',"builder":{"b":"0xabababababababababababababababababababab","f":0}';
  const action = mine["intent · place Alo + builder 0 · action"];
  assert.ok(action.endsWith(`"grouping":"na"${builderZero}}`), action);
  assert.equal(action.replace(builderZero, ""), theirs["intent · place Alo + builder 0 · action"]);
  /* Its whole run: what is signed and what is posted carry the builder at 0 — once each. */
  const run = mine["intent · engine run · place Alo + builder 0"];
  assert.equal(run.split(builderZero).length - 1, 2, "signed and posted, once each");
  /* A builder above 0 rides as before: the same action, bytes and hash in both — 2 bps and 0.5 bps alike. */
  for (const part of ["action", "packed", "hash expires"]) {
    assert.equal(mine[`intent · place market + builder 2 bps · ${part}`], theirs[`intent · place market + builder 2 bps · ${part}`]);
    assert.equal(mine[`intent · place HIP-3 growth + builder 0.5 bps · ${part}`], theirs[`intent · place HIP-3 growth + builder 0.5 bps · ${part}`]);
  }
});

test("the liquidation change: a ticket says its exit rate, and only its liquidation moves — the size, the margin, the fees as the original's", () => {
  assert.ok(LIQUIDATION_CHANGE_CASES.length >= 10);
  for (const name of LIQUIDATION_CHANGE_CASES) {
    const mine = JSON.parse(copyUnderOriginalName[name]);
    const theirs = JSON.parse(golden.outputs[name]);
    assert.equal(typeof mine.exitRate, "number", name);
    assert.ok(mine.exitRate > 0, `${name}: leaving at the market pays a taker's rate`);
    const { exitRate: _rate, liquidationPrice: a, ...rest } = mine;
    const { liquidationPrice: b, ...original } = theirs;
    assert.deepEqual(rest, original, name);
    if (a !== null && b !== null) assert.ok(Math.abs(a / b - 1) < 0.01, `${name}: ${a} beside ${b}`);
  }
});

test("the leverage change: the leverage is the market's own maximum — the original's ceiling gone, nothing else", () => {
  const mine = copyUnderOriginalName;
  const theirs = golden.outputs;
  for (const [name, max, ceiling] of [["market · leverage BTC 40", 40, 20], ["market · leverage ETH 25", 25, 20], ["market · leverage para:US10Y 50", 50, 10]]) {
    const a = JSON.parse(mine[name]);
    const b = JSON.parse(theirs[name]);
    assert.equal(a.ceiling, max, name);
    assert.equal(b.ceiling, ceiling, name);
    assert.equal(a.default, b.default, "2× until chosen, as in the original");
    assert.equal(a.steps.at(-1), max);
    assert.deepEqual(a.steps.slice(0, b.steps.length - 1), b.steps.slice(0, -1), "the original's steps, then the market's maximum");
  }
  /* A market at or under the original's ceiling answers as before. */
  for (const name of Object.keys(theirs).filter((item) => item.startsWith("market · leverage ") && !LEVERAGE_CHANGE_CASES.includes(item))) assert.equal(mine[name], theirs[name], name);
  /* 30× asked on a 25× market: worked at 25× (the original: 20×), and still refused as above the market's. */
  const ticket = JSON.parse(mine["market · buildTicket 3"]);
  const original = JSON.parse(theirs["market · buildTicket 3"]);
  assert.equal(ticket.problem, "ABOVE_CEILING");
  assert.equal(original.problem, "ABOVE_CEILING");
  assert.ok(Math.abs(ticket.notional / original.notional - 25 / 20) < 0.001, "the same margin behind 25× instead of 20×");
});

test("the key's life change: seven days unless the person chose shorter — the choices, the ceiling and the margins as the original's", () => {
  const mine = copyUnderOriginalName;
  const theirs = golden.outputs;
  assert.equal(mine["agentKey · AGENT_DAYS"], "7");
  assert.equal(theirs["agentKey · AGENT_DAYS"], "1");
  /* A lifetime the person may not choose is the default: seven days in the copy, a day in the original. */
  for (const name of KEY_LIFE_CHANGE_CASES.filter((item) => item.startsWith("agentKey · agentDays "))) {
    assert.equal(mine[name], "7", name);
    assert.equal(theirs[name], "1", name);
  }
  /* What the person may choose, the ceiling, the choices, the slack and the last two minutes: the original's, byte for byte. */
  for (const name of ["agentKey · AGENT_MAX_DAYS", "agentKey · AGENT_DAY_CHOICES", "agentKey · AGENT_WARN_MS", "agentKey · AGENT_END_MARGIN_MS", ...[1, 3, 7, "3"].map((value) => `agentKey · agentDays ${JSON.stringify(value)}`)]) {
    assert.equal(mine[name], theirs[name], name);
  }
  assert.equal(mine["agentKey · AGENT_MAX_DAYS"], "7");
  assert.equal(mine["agentKey · AGENT_DAY_CHOICES"], "[1,3,7]");
  /* The approval signed for a key is the original's: its life is said in its name, whatever the default. */
  for (const name of ["approveAgent", "approveAgent testnet"]) {
    for (const part of ["action", "typed data", "wallet JSON", "signature", "signer recovered"]) assert.equal(mine[`signing · ${name} · ${part}`], theirs[`signing · ${name} · ${part}`], `${name} · ${part}`);
  }
});

test("under its own name «RXN», the copy differs from the original only in the cases that say the name and the changes made for RXN", () => {
  assert.equal(copy["agentKey · AGENT_NAME"], KEY_NAME.copy);
  assert.equal(golden.outputs["agentKey · AGENT_NAME"], KEY_NAME.original);
  assert.deepEqual(sorted(compare(copy, golden.outputs).differ), sorted([...NAME_CASES, ...FEE_CASES, ...RXN_CHANGE_CASES]));
  /* The fee above 5 bps is refused in RXN's name, word for word the original's but for it. */
  for (const name of FEE_CASES) {
    assert.equal(copy[name], "throws: RXN's fee on perps is at most 5 bps.", name);
    assert.equal(golden.outputs[name], "throws: Ryntra's fee on perps is at most 5 bps.", name);
  }
  /* What differs is the name and nothing else: a text answer with the name written back is the original's. */
  const back = (text) => text.replaceAll(`${KEY_NAME.copy} valid_until`, `${KEY_NAME.original} valid_until`);
  for (const name of NAME_CASES.filter((item) => / · (action|typed data|wallet JSON)$/.test(item))) {
    assert.match(copy[name], /"RXN valid_until \d{13}"/, name);
    assert.equal(back(copy[name]), golden.outputs[name], name);
  }
  /* A name is read back only as the copy's own: «RXN valid_until …» gives its end, «Ryntra valid_until …» nothing. */
  assert.equal(copy['agentKey · agentNameUntil "RXN valid_until 1791000000000"'], golden.outputs['agentKey · agentNameUntil "Ryntra valid_until 1791000000000"']);
  assert.equal(copy['agentKey · agentNameUntil "Ryntra valid_until 1791000000000"'], golden.outputs['agentKey · agentNameUntil "RXN valid_until 1791000000000"']);
  /* And the wallet's signature still recovers the signer, whatever the name. */
  for (const name of ["approveAgent", "approveAgent testnet"]) assert.equal(copy[`signing · ${name} · signer recovered`], golden.outputs[`signing · ${name} · signer recovered`]);
});

test("RXN's copy and the original, run side by side, give the same bytes — but where the key's name is said and the changes made for RXN", { skip: noOriginal }, (t) => {
  const { groups, differ } = compare(copyAsOriginal, original);
  report(t, "copy with the name and the fee change written back vs original (lib/arc/perps, live):", groups);
  assert.deepEqual(differ, [], `differs: ${differ.slice(0, 5).join(" | ")}`);
  assert.deepEqual(sorted(compare(copyUnderOriginalName, original).differ), sorted(RXN_CHANGE_CASES));
  assert.deepEqual(sorted(compare(copy, original).differ), sorted([...NAME_CASES, ...FEE_CASES, ...RXN_CHANGE_CASES]));
  /* And the record is the original's own: golden.json is not a copy's echo. */
  assert.deepEqual(compare(original, golden.outputs).differ, []);
});

test("the money rules the cases pin: 2 bps an order, 0 on Alo and trailing, a 0.05 % ceiling, at most 5 bps", () => {
  const out = golden.outputs;
  assert.equal(out["ticket · RYNTRA_FEE_TENTHS"], '{"order":20,"maker":0}');
  assert.equal(out["ticket · ryntraTenthsFor limit Alo"], "0");
  assert.equal(out["ticket · ryntraTenthsFor trailing Gtc"], "0");
  assert.equal(out["ticket · ryntraTenthsFor market Ioc"], "20");
  assert.equal(out["market · RYNTRA_PERP_MAX_FEE_RATE"], "0.05%");
  assert.equal(out["market · RYNTRA_PERP_FEE_TENTHS_BPS"], "50");
  assert.match(out["market · builderFee 51"], /^throws: /);
  assert.match(out["actions · market order with builder 2 bps"], /"builder":\{"b":"0x(ab){20}","f":20\}/);
  assert.doesNotMatch(out["actions · market order with builder 0"], /builder/);
  assert.match(out["intent · place Alo + builder 0 · action"], /^\{"type":"order","orders":\[[^\]]*\],"grouping":"na"\}$/);
});

test("the copy's money rules: 2 bps, 0.5 bps on a HIP-3 market in growth mode, 0 on Alo with the builder on it, the same 0.05 % ceiling", () => {
  const out = copy;
  assert.equal(out["ticket · RYNTRA_FEE_TENTHS"], '{"order":20,"maker":0}');
  assert.equal(out["ticket · RYNTRA_GROWTH_TENTHS"], "5");
  assert.equal(out["ticket · ryntraTenthsFor market Ioc"], "20");
  assert.equal(out["ticket · ryntraTenthsFor market Ioc growth"], "5");
  assert.equal(out["ticket · ryntraTenthsFor limit Alo growth"], "0");
  assert.equal(out["market · RYNTRA_PERP_MAX_FEE_RATE"], "0.05%");
  assert.equal(out["market · RYNTRA_PERP_FEE_TENTHS_BPS"], "50");
  assert.match(out["intent · place Alo + builder 0 · action"], /"builder":\{"b":"0x(ab){20}","f":0\}\}$/);
  assert.match(out["intent · place HIP-3 growth + builder 0.5 bps · action"], /"builder":\{"b":"0x(ab){20}","f":5\}\}$/);
  /* A market order built by market.ts (RXN's tools build none) is untouched: 0 there still means no builder. */
  assert.doesNotMatch(out["actions · market order with builder 0"], /builder/);
});

/* ------------------------------------------------------------- files -- */

const sha = (url) => createHash("sha256").update(readFileSync(url)).digest("hex");

/** Copied, then changed to leave Arc out — everything else that shares a name with the original must be the original's. */
const CHANGED = new Set(["config.ts", "country.ts", "journal.ts", "venues.ts", "config.test.mjs", "country.test.mjs", "journal.test.mjs", "venues.test.mjs"]);

test("every file copied from the original is the original's, byte for byte, but the four that leave Arc out — and those with RXN's changes or its own words, but for their lines", { skip: noOriginal }, (t) => {
  const mine = readdirSync(ENGINE).filter((name) => /\.(ts|mjs|json|sql)$/.test(name) && !name.startsWith("package") && name !== "tsconfig.json");
  const theirs = new Set(readdirSync(ORIGINAL));
  const shared = mine.filter((name) => theirs.has(name));
  const same = shared.filter((name) => !CHANGED.has(name));
  for (const name of same) {
    if (Object.hasOwn(RXN_CHANGES, name) || Object.hasOwn(NAMED, name)) {
      /* The changed files: not the original's as they stand, and the original's text once their lines are written back. */
      const mine = readFileSync(new URL(name, ENGINE), "utf8");
      const theirs = readFileSync(new URL(name, ORIGINAL), "utf8");
      assert.notEqual(mine, theirs, `${name} carries a change made for RXN`);
      const named = Object.hasOwn(NAMED, name) ? underOriginalName(mine, name) : mine;
      assert.equal(Object.hasOwn(RXN_CHANGES, name) ? underRxnChangesUndone(name, named) : named, theirs, name);
    } else assert.equal(sha(new URL(name, ENGINE)), sha(new URL(name, ORIGINAL)), name);
  }
  for (const name of CHANGED) assert.ok(theirs.has(name) && mine.includes(name), name);
  t.diagnostic(`${same.length} files identical to lib/arc/perps (${Object.keys(RXN_CHANGES).join(", ")} but for the changed blocks); changed: ${[...CHANGED].join(", ")}`);
  for (const name of ["msgpack.ts", "actions.ts", "signing.ts", "intent.ts", "market.ts", "ticket.ts", "info.ts", "key-vault.ts", "sdk-vectors.json"]) assert.ok(same.includes(name), `${name} is kept byte for byte`);
});

const noOriginalWords = !originalWordsPresent() && "the original's own lines (`ORIGINAL_WORDS` of load.mjs) are not in this checkout — nothing to write back";

test("the copy says in its own words what the original said of another product: each line once, written back as the original's", { skip: noOriginalWords }, () => {
  for (const [file, pairs] of Object.entries(OWN_WORDS)) {
    const mine = readFileSync(new URL(file, ENGINE), "utf8");
    const theirs = underOriginalName(mine, file);
    for (const [ours, original] of pairs) {
      assert.ok(mine.includes(ours) && !mine.includes(original), `${file}: the copy says «${ours.split("\n")[0]}» and not the original's line`);
      assert.ok(!theirs.includes(ours) && theirs.includes(original), `${file}: «${original.split("\n")[0]}» written back`);
    }
    assert.equal(theirs.split("\n").length, mine.split("\n").length, `${file}: as many lines as the copy's`);
  }
});

const text = (url) => readFileSync(url, "utf8");
/** The code of a file without its opening comment and its imports — what it does, not what it names. */
function body(source) {
  return source
    .replace(/^\/\*\*[\s\S]*?\*\/\n/, "")
    .split("\n")
    .filter((line) => !/^import |^\} from "|^export \{$/.test(line))
    .join("\n")
    .trim();
}

test("journal.ts and country.ts: only their imports, and country's store name, differ from the original", { skip: noOriginal }, () => {
  assert.equal(body(text(new URL("journal.ts", ENGINE))), body(text(new URL("journal.ts", ORIGINAL))));
  const theirs = body(text(new URL("country.ts", ORIGINAL)))
    .replace('/** The Guard collection the confirmations are kept in. */\nexport const COUNTRY_COLLECTION = "arcPerpsAttestations" as const;\n\n', "")
    /* The least life of a key is the shortest choice, no longer the default (the key's life change). */
    .replace("until - nonce < AGENT_DAYS * 86_400_000", "until - nonce < AGENT_MIN_DAYS * 86_400_000");
  assert.equal(body(text(new URL("country.ts", ENGINE))), theirs);
});

test("the approvals in agent-key.ts are the original's text, line for line, but the three lines that say the name and the key's life", { skip: noOriginal }, () => {
  const original = text(new URL("transfer.ts", ORIGINAL));
  const block = original.slice(original.indexOf("/**\n * The person's approval of the trading key"));
  assert.ok(block.length > 1_000);
  const mine = text(new URL("agent-key.ts", ENGINE));
  assert.ok(!mine.endsWith(block), "the copy says its own name");
  assert.ok(underRxnChangesUndone("agent-key.ts", underOriginalName(mine)).endsWith(block), "and with the name and the key's life written back it is the original's text");
});

test("config.ts: the builder's rules are the original's text; only the variables' names are RXN's", { skip: noOriginal }, () => {
  /* From where it starts to where it ends: a line, a top-level function, or a method. */
  const pick = (source, start, end = start.startsWith("  ") ? "\n  }\n" : start.includes("function") ? "\n}\n" : "\n") => {
    const at = source.indexOf(start);
    assert.ok(at >= 0, start);
    return source.slice(at, source.indexOf(end, at) + end.length);
  };
  const mine = text(new URL("config.ts", ENGINE));
  const theirs = text(new URL("config.ts", ORIGINAL));
  for (const start of ["export const BUILDER_MINIMUM_USD", "const STANDARD_MODES", "export async function builderReady", "  private async builderState"]) {
    assert.equal(pick(mine, start), pick(theirs, start), start);
  }
  assert.equal(pick(mine, "export function perpsBuilderAddress"), pick(theirs, "export function perpsBuilderAddress").replace("ARC_PERPS_BUILDER", "RXN_BUILDER"));
  assert.equal(pick(mine, "export function perpsPaused"), pick(theirs, "export function perpsPaused").replace("ARC_PERPS_PAUSED", "RXN_PAUSED"));
  assert.match(mine, /builder: address && builderState === "ACTIVE" \? \{ address, tenthsBps: RYNTRA_PERP_FEE_TENTHS_BPS, maxFeeRate: RYNTRA_PERP_MAX_FEE_RATE \} : null,/);
  assert.match(theirs, /builder: address && builderState === "ACTIVE" \? \{ address, tenthsBps: RYNTRA_PERP_FEE_TENTHS_BPS, maxFeeRate: RYNTRA_PERP_MAX_FEE_RATE \} : null,/);
});

test("the OFAC list is the original's: the same rows, the same date", { skip: noOriginal }, async () => {
  const mine = await import(new URL("ofac-list.ts", ENGINE).href);
  const theirs = await import(new URL("../../guard/arc-sanctions-list.ts", ORIGINAL).href);
  assert.deepEqual(mine.OFAC_SDN_EVM_ADDRESSES, theirs.ARC_OFAC_SDN_EVM_ADDRESSES);
  assert.deepEqual(mine.OFAC_SDN_SOURCE, theirs.ARC_OFAC_SDN_SOURCE);
});
