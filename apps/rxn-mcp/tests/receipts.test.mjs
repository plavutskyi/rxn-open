/**
 * The receipt on every read tool's answer and `verify_receipt`, on recorded Hyperliquid answers (`venue.mjs`,
 * the verdicts' and the wire's additions, Elysium's and the skills' own records): none without `RXN_RECEIPTS` and the
 * operator's key; with them, every tool that only reads answers with a signed receipt of one format, its digest
 * recounted from the answer, its figure the one Hyperliquid's question answers; the check holds the signature first,
 * reads that question once, says `same` for a fixed record and `moving` — never a verdict — for a price that moved, and
 * stops at a receipt changed after it was signed. No network; the key is made by the test; nothing is sent to `/exchange`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { createElysiumSources } = await import("../src/tools/elysium.ts");
const { recordedVenue, account, state, position, NOW } = await import("./venue.mjs");
const { verdictVenue } = await import("../../rxn/lib/v1/verdicts-recorded.mjs");
const { ELYSIUM_NOW, KNTQ, OWN_RPC, recordedElysium } = await import("../../rxn/lib/reads/elysium/recorded.mjs");
const { AGENT, DEMO_A, recordedInfo, TO, V2 } = await import("../../rxn/engine/skill-recorded.mjs");
const { digestOf, RECEIPT_FORMAT, restamp, signedBytesOf, signReceipt } = await import("../../rxn/lib/reads/receipt.ts");
const { receiptsOf } = await import("../../rxn/lib/reads/receipt-key.ts");
const { generateKeyPairSync } = await import("node:crypto");

/** The operator's own key, made here, as `RXN_RECEIPT_KEY` holds it. */
const KEYED = receiptsOf({ RXN_RECEIPTS: "1", RXN_RECEIPT_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") });
const { VERIFY_LIMITS } = await import("../../rxn/lib/reads/verify.ts");

const TRADER = "0x00000000000000000000000000000000000000aa";
const OTHER = "0x00000000000000000000000000000000000000bb";
const HOUR = 3_600_000;

/**
 * The recorded venue with what the verdicts and the wire need, and a market that can move: `shift` added to every
 * price Hyperliquid answers from then on.
 */
function venue() {
  const recorded = recordedVenue({
    accounts: {
      [TRADER]: account({ dexes: { "": state(6_000, 1_200, [position("BTC", 0.05, 105_000, { leverage: 10, liquidation: 99_000 })], "220.0"), xyz: state(900, 400, [position("xyz:TSLA", -2, 430, { type: "cross", leverage: 3, liquidation: 465 })], "40.0") } }),
      [OTHER]: account({ dexes: { "": state(10, 10, [], "0.0") } }),
    },
  });
  const clock = { t: NOW };
  const now = () => clock.t;
  const inner = verdictVenue(recorded.fetch, now);
  const move = { by: 1 };
  const asked = [];
  const fetch = async (url, init = {}) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
    if (body && /\/info$/.test(String(url))) asked.push(body);
    if (body?.type === "fundingHistory") {
      const rows = [];
      for (let t = Math.ceil(body.startTime / HOUR) * HOUR; t <= (body.endTime ?? NOW); t += HOUR) rows.push({ coin: body.coin, fundingRate: "0.000001", premium: "0", time: t });
      return new Response(JSON.stringify(rows), { status: 200, headers: { "content-type": "application/json" } });
    }
    const response = await inner(url, init);
    if (move.by === 1 || !body) return response;
    /* A market that moved: every price, mark and middle a tenth of a percent away. */
    const text = await response.text();
    const moved = text.replace(/"(px|markPx|midPx|oraclePx|c)":"([0-9.]+)"/g, (_, key, value) => `"${key}":"${Number((Number(value) * move.by).toPrecision(8))}"`);
    return new Response(moved, { status: response.status, headers: { "content-type": "application/json" } });
  };
  return { fetch, now, move, asked, clock };
}

function rxn(options = {}, record = venue()) {
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: record.fetch, now: record.now, budget: 1e9 }), fetch: record.fetch, now: record.now, paywall: null, ...options });
  const session = newSession("t");
  const list = async () => (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session)).result.tools;
  const tool = async (name, args = {}) => {
    const result = (await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)).result;
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { ...record, list, tool };
}

/** Every tool that reads Hyperliquid, with arguments it answers. */
const CALLS = [
  ["list_markets", { limit: 3 }],
  ["screen_markets", { view: "volume", limit: 3 }],
  ["get_market", { coin: "BTC" }],
  ["get_order_book", { coin: "xyz:TSLA", levels: 3 }],
  ["get_recent_trades", { coin: "ETH", limit: 5 }],
  ["get_candles", { coin: "BTC", interval: "1h", count: 4 }],
  ["get_funding", { coin: "BTC", hours: 6 }],
  ["get_spot_basis", { coin: "BTC" }],
  ["get_account", { address: TRADER }],
  ["size_for_risk", { coin: "BTC", side: "long", stop: 100_000, riskUsd: 50 }],
  ["quote_order", { coin: "ETH", side: "long", marginUsd: 100, leverage: 5 }],
  ["get_events", { coin: "xyz:TSLA" }],
  ["cost_to_hold", { coin: "BTC", side: "long", sizeUsd: 10_000, days: 7 }],
  ["pretrade_check", { coin: "xyz:TSLA", side: "short", coins: 3, leverage: 5 }],
  ["best_venue", { asset: "flx:TSLA", side: "long", sizeUsd: 5_000 }],
  ["position_risk", { address: TRADER }],
  ["get_market_wire", { coin: "BTC" }],
];
/** The tools whose answer names no figure of one question to Hyperliquid: the calendar. (The wire names its latest funding payment.) */
const NO_FIGURE = new Set(["get_events"]);

const hexAddresses = (value) => JSON.stringify(value).match(/0x[0-9a-fA-F]{40}/g) ?? [];

/** What every receipt holds, whatever the tool. */
function holds(name, answer, at = NOW) {
  const r = answer.receipt;
  assert.ok(r, `${name}: a receipt`);
  assert.equal(r.format, RECEIPT_FORMAT);
  assert.equal(r.tool, name);
  assert.equal(r.network, "mainnet");
  assert.equal(r.verify, "verify_receipt");
  assert.equal(r.digest, digestOf(answer), `${name}: the digest is the answer's, recounted`);
  assert.match(r.digest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(r.key, KEYED.signer.keyId);
  assert.equal(KEYED.keys.verify(r.key, signedBytesOf(r), r.signature), "valid", `${name}: signed`);
  assert.ok(Date.parse(r.readAt) <= at && Date.parse(r.servedAt) === at, name);
  assert.equal(typeof r.fresh.ageSeconds, "number");
  assert.equal(r.fresh.stale, r.fresh.ageSeconds > r.fresh.staleAfterSeconds);
  if (r.check?.path) assert.equal(r.check.value, r.check.path.match(/[^.[\]]+/g).reduce((v, k) => v?.[k], answer), `${name}: the figure is the answer's own`);
  /* Nothing of anyone but the address the answer was about. */
  for (const found of hexAddresses(r)) assert.ok(found.toLowerCase() === TRADER || hexAddresses(answer).includes(found), `${name}: ${found}`);
  return r;
}

test("off, or on without a key: every tool and every answer byte for byte as without receipts; on, the answer's own bytes untouched", async () => {
  const warn = console.warn;
  console.warn = () => {};
  /* Every byte the server sends: its tool list and each tool's whole JSON-RPC answer, on the same recorded venue and clock. */
  const wire = async (options) => {
    const record = venue();
    const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: record.fetch, now: record.now, budget: 1e9 }), fetch: record.fetch, now: record.now, paywall: null, verdicts: true, wire: true, ...options });
    const session = newSession("w");
    const out = [JSON.stringify(await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, session))];
    for (const [name, args] of CALLS) {
      record.clock.t += 61_000;
      out.push(JSON.stringify(await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, session)));
    }
    return out;
  };
  try {
    const base = await wire({});
    assert.ok(base.every((text) => !text.includes('"receipt"') && !text.includes("verify_receipt")));
    for (const env of [{ RXN_RECEIPTS: "1" }, { RXN_RECEIPTS: "1", RXN_RECEIPT_KEY: "nonsense" }, { RXN_RECEIPTS: "0", RXN_RECEIPT_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") }]) {
      assert.deepEqual(await wire({ receipts: receiptsOf(env) }), base, JSON.stringify(Object.keys(env)));
    }
  } finally {
    console.warn = warn;
  }
  /* On: the answer as off gives it, and the receipt after it. */
  for (const [name, args] of CALLS) {
    const [a, b] = [await rxn({ verdicts: true, wire: true }).tool(name, args), await rxn({ verdicts: true, wire: true, receipts: KEYED }).tool(name, args)];
    const { receipt, ...rest } = b.data;
    assert.ok(receipt, name);
    assert.equal(JSON.stringify(rest), JSON.stringify(a.data), name);
  }
});

test("none without RXN_RECEIPTS: the same tools, the same answers", async () => {
  const off = rxn({ verdicts: true });
  const names = (await off.list()).map((t) => t.name);
  assert.ok(!names.includes("verify_receipt"));
  for (const [name, args] of CALLS.slice(0, 4)) assert.equal((await off.tool(name, args)).data.receipt, undefined, name);
});

test("with it: every read tool answers with its receipt in every build — the catalog's too — and verify_receipt after them, read only", async () => {
  for (const options of [{}, { catalog: true }, { readOnly: true }]) {
    const tools = await rxn({ receipts: KEYED, verdicts: true, ...options }).list();
    const check = tools.find((t) => t.name === "verify_receipt");
    assert.ok(check, JSON.stringify(options));
    assert.deepEqual(check.annotations, { title: check.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
    assert.doesNotMatch(check.description, /\bsafe\b|guarantee|profit/i);
  }
});

test("each tool: a receipt of one format, and its check agrees on the recorded answers — one read of Hyperliquid a check", async () => {
  const s = rxn({ receipts: KEYED, verdicts: true, wire: true });
  const fixed = { fixed: [], moving: [] };
  for (const [name, args] of CALLS) {
    /* A minute between tools: the checks' pace and budget free again, as they would. */
    s.clock.t += 61_000;
    const answer = await s.tool(name, args);
    assert.equal(answer.error, false, `${name}: ${JSON.stringify(answer.data).slice(0, 200)}`);
    const r = holds(name, answer.data, s.clock.t);
    if (NO_FIGURE.has(name)) assert.equal(r.check, null, name);
    else assert.ok(r.check, `${name}: a figure to check`);
    if (name !== "get_events") {
      assert.ok(r.sources.includes("hyperliquid-info") && r.api === "https://api.hyperliquid.xyz/info" && r.reads.length > 0, name);
      for (const read of r.reads) assert.ok(typeof read.request.type === "string" && Number.isFinite(Date.parse(read.readAt)) && typeof read.cached === "boolean", name);
    }
    const before = s.asked.length;
    const checked = await s.tool("verify_receipt", { answer: answer.data });
    assert.equal(checked.error, false, `${name}: ${JSON.stringify(checked.data)}`);
    assert.deepEqual(checked.data.digest, { inReceipt: r.digest, ofAnswer: r.digest, matches: true }, name);
    assert.deepEqual([checked.data.signature.valid, checked.data.reads.matches, checked.data.time.inOrder], [true, true, true], name);
    if (r.check === null) {
      assert.equal(checked.data.verdict, "nothing-to-check", name);
      assert.equal(checked.data.checked, false, name);
      assert.equal(s.asked.length, before, `${name}: nothing to read`);
      continue;
    }
    assert.equal(s.asked.length, before + 1, `${name}: one read`);
    assert.deepEqual(s.asked.at(-1), r.check.request, `${name}: the receipt's own question`);
    assert.equal(checked.data.checked, true);
    assert.equal(checked.data.verdict, r.check.kind === "fixed" ? "same" : "moving", `${name}: ${JSON.stringify(checked.data.figure)}`);
    assert.equal(checked.data.same, r.check.kind === "fixed" ? true : undefined, name);
    const inAnswer = r.check.path === null ? {} : { inAnswer: r.check.value, receiptMatchesAnswer: true };
    assert.deepEqual(checked.data.figure, { path: r.check.path, inReceipt: r.check.value, now: r.check.value, difference: 0, differencePct: 0, ...inAnswer }, name);
    fixed[r.check.kind].push(name);
  }
  assert.deepEqual(fixed.fixed.sort(), ["cost_to_hold", "get_candles", "get_funding", "get_market_wire", "get_spot_basis"], JSON.stringify(fixed));
});

test("the reads it stands on: the kept market lists said as kept, with the time Hyperliquid gave them; a book read for the answer, not kept", async () => {
  const s = rxn({ receipts: KEYED });
  const first = (await s.tool("get_market", { coin: "BTC" })).data.receipt;
  assert.ok(first.reads.some((r) => r.request.type === "metaAndAssetCtxs" && r.cached === false));
  const again = (await s.tool("get_market", { coin: "BTC" })).data.receipt;
  assert.ok(again.reads.filter((r) => r.request.type === "metaAndAssetCtxs").every((r) => r.cached), "the lists kept a minute");
  assert.equal(again.reads.find((r) => r.request.type === "l2Book").cached, false, "a book is never kept");
  assert.equal(again.fresh.cached, true);
  const book = (await s.tool("get_order_book", { coin: "BTC" })).data;
  assert.equal(book.receipt.venueTime, book.time, "Hyperliquid's own time of the book");
});

test("an old answer says so: stamped again later, its age counts from the oldest read and past the tool's keeping it is stale", async () => {
  const s = rxn({ receipts: KEYED });
  const r = (await s.tool("list_markets", { limit: 2 })).data.receipt;
  const later = restamp(r, NOW + 30_000, KEYED.signer);
  assert.deepEqual([later.fresh.ageSeconds, later.fresh.cached, later.fresh.stale], [30, true, false]);
  const old = restamp(r, NOW + (r.fresh.staleAfterSeconds + 1) * 1000, KEYED.signer);
  assert.equal(old.fresh.stale, true);
  assert.equal(old.digest, r.digest, "the answer is the same: only its age changed");
});

test("the market moved: a price, a book, a trade are moving — the figure now shown beside the answer's with the difference, never judged", async () => {
  const s = rxn({ receipts: KEYED, verdicts: true });
  for (const [name, args] of [["get_market", { coin: "BTC" }], ["get_order_book", { coin: "ETH" }], ["get_recent_trades", { coin: "ETH" }], ["pretrade_check", { coin: "BTC", side: "long", coins: 0.05 }]]) {
    const answer = (await s.tool(name, args)).data;
    s.move.by = 1.001;
    const checked = (await s.tool("verify_receipt", { receipt: answer.receipt })).data;
    s.move.by = 1;
    assert.equal(checked.verdict, "moving", name);
    assert.equal("same" in checked, false, name);
    assert.match(checked.note, /moves by itself/, name);
    assert.ok(checked.figure.difference > 0, `${name}: ${JSON.stringify(checked.figure)}`);
    assert.ok(Math.abs(checked.figure.differencePct - 0.1) < 0.01, `${name}: ${checked.figure.differencePct}`);
    assert.equal(checked.digest, null, "no answer given: no digest to recount");
  }
});

test("the check refuses what is not a receipt's own question — another read, another market's form, another network — and holds its pace", async () => {
  const s = rxn({ receipts: KEYED });
  const answer = (await s.tool("get_market", { coin: "BTC" })).data;
  const r = answer.receipt;
  const refused = async (receipt) => {
    const before = s.asked.length;
    const out = await s.tool("verify_receipt", { receipt });
    assert.equal(s.asked.length, before, "nothing read");
    return out;
  };
  /* Changed after it was signed: the check stops at the signature. */
  const changed = await refused({ ...r, check: { ...r.check, request: { type: "userFills", user: OTHER } } });
  assert.deepEqual([changed.data.verdict, changed.data.signature.valid, changed.data.checked], ["bad-signature", false, false]);
  /* Even a receipt signed with the key is held to its form: its question rebuilt, never sent as given. */
  const signed = (receipt) => signReceipt(receipt, KEYED.signer);
  assert.match((await refused(signed({ ...r, check: { ...r.check, request: { type: "userFills", user: OTHER } } }))).data, /not the one its figure stands on/);
  assert.match((await refused(signed({ ...r, check: { ...r.check, pick: "userFills" } }))).data, /reads nothing this check knows/);
  assert.match((await refused(signed({ ...r, check: { ...r.check, coin: "BTC\"}" } }))).data, /not a market/);
  assert.match((await refused({ ...r, network: "testnet" })).data, /testnet/);
  assert.match((await refused({ ...r, format: "other/1" })).data, /format/);
  assert.match((await s.tool("verify_receipt", {})).data, /Give the receipt/);
  /* A changed answer beside its true receipt: the verdict says it — «mismatch», not «moving» or «same» — and nothing is read. */
  const asked = s.asked.length;
  const tampered = await s.tool("verify_receipt", { answer: { ...answer, price: answer.price + 1 } });
  assert.equal(s.asked.length, asked, "nothing read");
  assert.deepEqual([tampered.data.verdict, tampered.data.mismatches, tampered.data.checked, tampered.data.signature.valid, tampered.data.digest.matches], ["mismatch", ["digest"], false, true, false]);
  /* Its reads changed beside the digest the signature holds of them. */
  const fewer = await s.tool("verify_receipt", { receipt: { ...r, reads: [] } });
  assert.deepEqual([fewer.data.verdict, fewer.data.mismatches], ["mismatch", ["reads"]]);
  /* The pace: so many checks a minute on a connection, then when to ask again. */
  const pace = rxn({ receipts: KEYED });
  const one = (await pace.tool("get_order_book", { coin: "BTC" })).data;
  for (let i = 0; i < VERIFY_LIMITS.perCallerPerMinute; i += 1) assert.equal((await pace.tool("verify_receipt", { receipt: one.receipt })).error, false, String(i));
  const over = await pace.tool("verify_receipt", { receipt: one.receipt });
  assert.equal(over.error, true);
  assert.ok(over.data.retryInSeconds >= 1);
});

test("Elysium's five read tools: a receipt with the sources each answer names and Elysium's block; nothing of Hyperliquid's to check", async () => {
  const record = recordedElysium({});
  const now = () => ELYSIUM_NOW;
  const hl = createHl({ network: "mainnet", fetch: record.fetch, now });
  const elysium = createElysiumSources({ fetch: record.fetch, now, rpcUrl: OWN_RPC });
  const server = buildServer({ network: "mainnet", hl, now, elysium, receipts: KEYED });
  const call = async (name, args = {}) => (await server.handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } }, newSession("c"))).result;
  for (const [name, args] of [["elysium_network"], ["elysium_new_tokens"], ["elysium_token", { address: KNTQ }], ["elysium_bridge_flows"], ["elysium_price_gap"]]) {
    const result = await call(name, args);
    assert.notEqual(result.isError, true, name);
    const r = holds(name, result.structuredContent, ELYSIUM_NOW);
    assert.equal(r.check, null, name);
    assert.ok(r.sources.length > 0, name);
    if (typeof result.structuredContent.block === "number") assert.equal(r.block, result.structuredContent.block, name);
    const checked = await call("verify_receipt", { answer: result.structuredContent });
    assert.equal(checked.structuredContent.checked, false, name);
    assert.equal(checked.structuredContent.digest.matches, true, name);
  }
});

test("the skills' four read tools: a receipt on each, RXN's skill files or the account's fills as their source", async () => {
  const recorded = recordedInfo();
  const fetch = async (url, init) => (String(url).endsWith("/info") ? new Response(JSON.stringify(await recorded.info(JSON.parse(init.body))), { headers: { "content-type": "application/json" } }) : new Response("{}", { status: 404 }));
  const now = () => TO;
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch, now, budget: 1e9 }), fetch, now, paywall: null, skills: true, receipts: KEYED });
  const call = async (name, args) => (await server.handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } }, newSession("s"))).result;
  for (const [name, args, source] of [["get_skill", { name: "trend-rider-4h" }, "rxn-skills"], ["check_skill", { skill: V2 }, "rxn-skills"], ["recall_trades", { account: DEMO_A, agent: 2, days: 30 }, "hyperliquid-info"]]) {
    const result = await call(name, args);
    assert.notEqual(result.isError, true, `${name}: ${result.content[0].text.slice(0, 200)}`);
    const answer = result.structuredContent;
    const r = answer.receipt;
    assert.equal(r.digest, digestOf(answer), name);
    assert.ok(r.sources.includes(source), `${name}: ${r.sources}`);
    if (name !== "recall_trades") {
      assert.equal(r.check, null, name);
      continue;
    }
    /* An account's memory names its latest fill: a record that never changes, checked by its id and time. */
    assert.deepEqual([r.check.pick, r.check.kind, r.check.path, r.check.user], ["fill", "fixed", null, DEMO_A.toLowerCase()]);
    const checked = (await call("verify_receipt", { answer })).structuredContent;
    assert.deepEqual([checked.verdict, checked.same, checked.signature.valid, checked.digest.matches], ["same", true, true, true], JSON.stringify(checked.figure));
  }
  const passport = await call("get_passport", { agent: AGENT.id, verify: false });
  if (passport.isError !== true) assert.equal(passport.structuredContent.receipt.tool, "get_passport");
});
