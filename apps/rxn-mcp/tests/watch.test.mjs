/**
 * The night watch through MCP, on the recorded venue: the switch (off — the server does not know the mandate),
 * the tools (the watch's moves and reading, nothing else), and each move end to end — preview, execute, the agent's
 * signature, the watch's tag, the journal line — with the engine's gate refusing what would add risk. And the
 * holes of earlier versions as Hyperliquid's own page leaves an account: a Stop Market or a limit exit without «Reduce Only», a stop
 * on the whole position (size 0) — never offered or cancelled as an entry, never replaced by a smaller stop; a stop moved
 * keeps a limit it fills at. The rule: while the person's order could open the other way, every move is refused
 * with its code but the watch's own stop cancelled; with nothing held, entries go all at once. A watch the person revoked
 * signs nothing from its next check.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { privateKeyToAccount } from "viem/accounts";

const { buildServer } = await import("../src/server.ts");
const { createHl } = await import("../src/hl.ts");
const { newSession } = await import("../src/protocol.ts");
const { createSigner } = await import("../src/trading/signer.ts");
const { RXN_BUILDER } = await import("../src/trading/standing.ts");
const { isWatchFile, parseWatchMandate, revocationsFrom, watchMandateProblem, watchMandateSigner, watchRevocation, MAY_OPEN_PAST_LINE, QUICK_STREAM_MS, TWAP_HISTORY_UNREAD_LINE, TWAPS_UNREAD_LINE, WATCH_LINE, WATCH_SWITCH } = await import("../src/trading/watch.ts");
const { TWAP_KEPT_MS } = await import("../../rxn/engine/twap-state.ts");
const { draftReduceOnly, reduceOnlyTypedData, isWatchCloid, isWatchMovedCloid, watchCloid, watchIdOf, WATCH_MOVES, WATCH_REFUSALS } = await import("../../rxn/engine/reduce-only.ts");
const { revocationTypedData, revokedKey } = await import("../../rxn/engine/mandate.ts");
const { recoverL1Signer } = await import("../../rxn/engine/signing.ts");
const { recordedVenue, account, state, position, order, twap, twapFrame, NOW, priceOf } = await import("./venue.mjs");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

const owner = privateKeyToAccount(OWNER_KEY);
const OWNER = owner.address.toLowerCase();
const DAY = 86_400_000;
const SITE_OPEN = { open: true, agents: true, network: "mainnet", builder: { address: RXN_BUILDER, tenthsBps: 50, maxFeeRate: "0.05%" }, builderState: "ACTIVE" };
const BTC = priceOf("BTC");
const CLI = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

async function signedWatch(agent, over = {}) {
  const draft = { ...draftReduceOnly({ account: OWNER, agent, network: "mainnet", chainId: 42161, markets: ["BTC", "ETH"], now: NOW - 3_600_000 }), ...over };
  return { ...draft, signature: await owner.signTypedData(reduceOnlyTypedData(draft)) };
}

/** A long of 0.02 BTC with the person's stop at -5 %, an order that would add at -1 %, and the person's take-profit. */
function holding() {
  return {
    dexes: { "": state(5_000, 3_000, [position("BTC", 0.02, BTC, { leverage: 5 })]) },
    orders: {
      "": [
        order("BTC", 41, { side: "A", limitPx: Math.round(BTC * 0.85), sz: 0.02, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market", reduceOnly: true }),
        order("BTC", 42, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01 }),
        order("BTC", 43, { side: "A", limitPx: Math.round(BTC * 1.2), sz: 0.02, triggerPx: Math.round(BTC * 1.2), orderType: "Take Profit Market", reduceOnly: true }),
      ],
    },
  };
}

async function setup({ holder = holding(), reduceOnly = true, revoked, twapStates } = {}) {
  let clock = NOW;
  const signer = await createSigner(AGENT_KEY, "mainnet", () => clock);
  const raw = await signedWatch(signer.address);
  const parsed = parseWatchMandate(raw, { enabled: true });
  assert.ok("mandate" in parsed, JSON.stringify(parsed));
  const accounts = { [OWNER]: account({ agents: [{ name: "RXN watch", address: signer.address, validUntil: NOW + 7 * DAY }], maxBuilderFee: 50, ...holder }) };
  const venue = recordedVenue({ accounts, site: SITE_OPEN, recover: recoverL1Signer, now: () => clock });
  const server = buildServer({ network: "mainnet", hl: createHl({ network: "mainnet", fetch: venue.fetch, now: () => clock, budget: 1e9 }), fetch: venue.fetch, now: () => clock, reduceOnly, watch: { signer, mandate: parsed.mandate, revoked, twapStates } });
  const session = newSession("watch");
  const call = async (method, params = {}) => (await server.handle({ jsonrpc: "2.0", id: 1, method, params }, session)).result;
  const tool = async (name, args = {}) => {
    const result = await call("tools/call", { name, arguments: args });
    return { error: result.isError === true, data: result.structuredContent ?? result.content[0].text };
  };
  return { tool, call, venue, signer, mandate: parsed.mandate, tick: (ms) => (clock += ms) };
}

test("off by default: without RXN_MCP_REDUCE_ONLY the server does not know a reduce-only mandate", async () => {
  const signer = await createSigner(AGENT_KEY, "mainnet", () => NOW);
  const raw = await signedWatch(signer.address);
  assert.ok(isWatchFile(raw));
  assert.match(parseWatchMandate(raw, { enabled: false }).problem, new RegExp(`does not know a reduce-only mandate: ${WATCH_SWITCH} is off`));
  const { mandate } = parseWatchMandate(raw, { enabled: true });
  assert.throws(() => buildServer({ network: "mainnet", watch: { signer, mandate } }), /does not know a reduce-only mandate/);
  assert.throws(() => buildServer({ network: "mainnet", reduceOnly: true, watch: { signer, mandate }, readOnly: true }), /runs alone/);
  /* The CLI: an agent key with a watch's mandate and the switch off refuses to start, and says why. */
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, RXN_MCP_TRADING: "1", RXN_AGENT_KEY: AGENT_KEY, RXN_MANDATE: JSON.stringify(raw) };
  const off = spawnSync(process.execPath, ["--no-warnings", CLI], { env, input: "", encoding: "utf8" });
  assert.equal(off.status, 1);
  assert.match(off.stderr, /does not know a reduce-only mandate: RXN_MCP_REDUCE_ONLY is off/);
  const command = spawnSync(process.execPath, ["--no-warnings", CLI, "mandate", "--reduce-only", "--account", OWNER, "--agent", signer.address, "--markets", "BTC"], { env: { PATH: process.env.PATH, HOME: process.env.HOME }, encoding: "utf8" });
  assert.equal(command.status, 1);
  assert.match(command.stderr, /night watch is off/);
});

test("the mandate: signed by the account in its wallet, its own primary type, for this key and network only", async () => {
  const signer = await createSigner(AGENT_KEY, "mainnet", () => NOW);
  const { mandate } = parseWatchMandate(await signedWatch(signer.address), { enabled: true });
  assert.equal(await watchMandateSigner(mandate), OWNER);
  assert.equal(watchMandateProblem(mandate, { signer: OWNER, agent: signer.address, network: "mainnet", now: NOW }), null);
  assert.match(watchMandateProblem(mandate, { signer: OWNER, agent: signer.address, network: "testnet", now: NOW }), /for mainnet/);
  assert.match(watchMandateProblem(mandate, { signer: OWNER, agent: OWNER, network: "mainnet", now: NOW }), /another key/);
  assert.match(watchMandateProblem(mandate, { signer: signer.address, agent: signer.address, network: "mainnet", now: NOW }), /not signed by its account/);
  /* A field changed after signing no longer recovers to the account. */
  const { mandate: edited } = parseWatchMandate({ ...(await signedWatch(signer.address)), markets: ["BTC", "ETH", "SOL"] }, { enabled: true });
  assert.notEqual(await watchMandateSigner(edited), OWNER);
  assert.match(parseWatchMandate({ ...(await signedWatch(signer.address)), markets: ["*"] }, { enabled: true }).problem, /engine’s list/);
  /* The CLI with the switch on prints what the wallet signs, the scope in it. */
  const printed = spawnSync(process.execPath, ["--no-warnings", CLI, "mandate", "--reduce-only", "--account", OWNER, "--agent", signer.address, "--markets", "BTC,ETH", "--days", "7"], { env: { PATH: process.env.PATH, HOME: process.env.HOME, RXN_MCP_REDUCE_ONLY: "1" }, encoding: "utf8" });
  assert.equal(printed.status, 0, printed.stderr);
  const out = JSON.parse(printed.stdout);
  assert.equal(out.sign.primaryType, "ReduceOnly");
  assert.match(out.sign.message.scope, /^Only reduces risk/);
});

test("the tools: the twelve reads and the watch's seven — no tool that opens, adds, loosens, changes leverage or moves money", async () => {
  const { call } = await setup();
  const { tools } = await call("tools/list");
  const names = tools.map((t) => t.name);
  const reads = buildServer({ network: "mainnet", readOnly: true });
  const readNames = (await reads.handle({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }, newSession("r"))).result.tools.map((t) => t.name);
  const own = names.filter((n) => !readNames.includes(n));
  assert.deepEqual(own, ["get_watch", "preview_cancel_entry", "preview_place_stop", "preview_tighten_stop", "preview_close", "preview_cancel_own_stop", "execute_preview"]);
  for (const name of ["preview_order", "preview_protection", "preview_cancel", "get_mandate"]) assert.ok(!names.includes(name), name);
  /* Each of the watch's tools says the line in its description, in one place. */
  for (const t of tools.filter((t) => own.includes(t.name))) assert.ok(t.description.startsWith(WATCH_LINE), t.name);
  assert.equal(WATCH_MOVES.length, 5);
});

test("get_watch: the mandate in words, the truth line, the positions with their stops, the entries, the risk sum", async () => {
  const { tool, venue, mandate } = await setup();
  const seen = await tool("get_watch");
  assert.equal(seen.error, false, JSON.stringify(seen.data));
  assert.equal(seen.data.watchId, watchIdOf(mandate));
  assert.match(seen.data.truth, /RXN holds this line, not the exchange/);
  assert.equal(seen.data.key.canOpen, false);
  assert.equal(seen.data.positions[0].coin, "BTC");
  assert.equal(seen.data.positions[0].stops[0].oid, 41);
  assert.deepEqual(seen.data.entries.map((e) => e.oid), [42]);
  assert.ok(seen.data.riskUsd > 0);
  assert.equal(venue.sent.length, 0, "reading sends nothing");
});

test("cancel an entry, place a stop, tighten a stop, close: each a preview then an execute signed by the agent, with the watch's tag", async () => {
  const { tool, venue, mandate } = await setup();
  const id = watchIdOf(mandate);

  const cancel = await tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(cancel.error, false, JSON.stringify(cancel.data));
  assert.deepEqual(cancel.data.moves, ["CANCEL_ENTRY"]);
  assert.equal(venue.sent.length, 0, "a preview sends nothing");
  const cancelled = await tool("execute_preview", { previewId: cancel.data.previewId });
  assert.equal(cancelled.error, false, JSON.stringify(cancelled.data));
  assert.deepEqual(venue.sent.at(-1).action, { type: "cancel", cancels: [{ a: 0, o: 42 }] });
  assert.equal(cancelled.data.journal.fact, "signed");

  const stop = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.97), share: 0.5 });
  assert.equal(stop.error, false, JSON.stringify(stop.data));
  await tool("execute_preview", { previewId: stop.data.previewId });
  const placed = venue.sent.at(-1).action;
  assert.equal(placed.type, "order");
  assert.equal(placed.orders[0].r, true);
  assert.equal(placed.orders[0].b, false);
  assert.equal(placed.orders[0].t.trigger.tpsl, "sl");
  assert.ok(isWatchCloid(placed.orders[0].c, id));
  /* RXN's fee rides as on any close: the person approved a ceiling that covers it. */
  assert.deepEqual(placed.builder, { b: RXN_BUILDER, f: 20 });

  const tighten = await tool("preview_tighten_stop", { coin: "BTC", oid: 41, trigger: Math.round(BTC * 0.96) });
  assert.equal(tighten.error, false, JSON.stringify(tighten.data));
  await tool("execute_preview", { previewId: tighten.data.previewId });
  const moved = venue.sent.at(-1).action;
  assert.equal(moved.type, "modify");
  assert.equal(moved.oid, 41);
  assert.ok(isWatchCloid(moved.order.c, id));
  /* The person's stop, moved: marked moved — it stays theirs, never cancelled as the watch's own. */
  assert.ok(isWatchMovedCloid(moved.order.c, id));
  assert.ok(!isWatchMovedCloid(placed.orders[0].c, id));

  const close = await tool("preview_close", { coin: "BTC", share: 0.5 });
  assert.equal(close.error, false, JSON.stringify(close.data));
  const closed = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(closed.error, false, JSON.stringify(closed.data));
  const out = venue.sent.at(-1).action.orders[0];
  assert.deepEqual([out.r, out.b, out.t.limit.tif, out.s], [true, false, "Ioc", "0.01"]);
  assert.ok(isWatchCloid(out.c, id));
  assert.deepEqual(closed.data.journal.moves, ["CLOSE"]);
  /* Every signature was the agent's, as Hyperliquid checks it. */
  assert.equal(venue.sent.length, 4);
});

test("a close Hyperliquid refuses at the market for its oracle rests on the book — reduce-only, the watch's tag, the gate told of that refusal only", async () => {
  const { tool, venue, mandate } = await setup();
  const id = watchIdOf(mandate);
  const close = await tool("preview_close", { coin: "BTC" });
  assert.equal(close.error, false, JSON.stringify(close.data));
  /* Testnet, 14.11.2026, word for word: the action taken, the order refused. */
  venue.refuse.push({ when: (a) => a.type === "order" && a.orders[0].t.limit?.tif === "Ioc", words: "Price too far from oracle asset=0", order: true });
  const done = await tool("execute_preview", { previewId: close.data.previewId });
  const [first, again] = venue.sent.slice(-2).map((s) => s.action.orders[0]);
  assert.deepEqual([first.t.limit.tif, again.t.limit.tif], ["Ioc", "Gtc"]);
  assert.deepEqual([again.r, again.b, again.s], [true, false, "0.02"], "reduce-only, the same side and size");
  assert.ok(isWatchCloid(again.c, id) && again.c !== first.c, "a tag of its own");
  assert.ok(venue.asked.some((b) => b.type === "l2Book"), "the book was read");
  assert.ok(Math.abs(Number(again.p) - BTC) / BTC < 0.01, `on the book near the mark: ${again.p}`);
  assert.equal(done.error, true, "the position is still open");
  assert.equal(done.data.onBook.state, "resting");
  assert.match(done.data.onBook.words, /would not close BTC at the market.*waits on the book.*0\.02 BTC stays open until it fills/);
  assert.deepEqual(done.data.onBook.journal.moves, ["CLOSE"]);
  /* Refused for anything else: nothing rests. */
  const other = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: (a) => a.type === "order" && a.orders[0].t.limit?.tif === "Ioc", words: "Order could not immediately match against any resting orders. asset=0", order: true });
  const before = venue.sent.length;
  const no = await tool("execute_preview", { previewId: other.data.previewId });
  assert.equal(venue.sent.length, before + 1);
  assert.equal(no.data.onBook, undefined);
});

test("execute_preview of a close again after the refusal — the watch's own close on the book comes off first, one stays; a smaller close keeps the larger", async () => {
  const { tool, venue, mandate } = await setup();
  const id = watchIdOf(mandate);
  const ioc = (a) => a.type === "order" && a.orders[0].t.limit?.tif === "Ioc";
  const watchBooks = () => venue.accounts[OWNER].orders[""].filter((o) => isWatchCloid(o.cloid, id) && o.isTrigger === false);
  /* The first close: refused at the market, it rests on the book. */
  const first = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: ioc, words: "Price too far from oracle asset=0", order: true });
  const one = await tool("execute_preview", { previewId: first.data.previewId });
  assert.equal(one.data.onBook.state, "resting");
  assert.equal(watchBooks().length, 1);
  const was = watchBooks()[0].cloid;
  /* The same close again, refused the same way: the one before off by its cloid — the gate lets it, only here — then one new. */
  const second = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: ioc, words: "Price too far from oracle asset=0", order: true });
  const before = venue.sent.length;
  const two = await tool("execute_preview", { previewId: second.data.previewId });
  assert.deepEqual(venue.sent.slice(before).map((s) => (s.action.type === "order" ? s.action.orders[0].t.limit.tif : s.action.type)), ["Ioc", "cancelByCloid", "Gtc"]);
  assert.deepEqual(venue.sent[before + 1].action.cancels.map((c) => c.cloid), [was]);
  assert.equal(two.data.onBook.state, "resting");
  assert.equal(two.data.onBook.replaced, 1);
  assert.match(two.data.onBook.words, /came off first/);
  assert.equal(watchBooks().length, 1, "one on the position, never two");
  assert.notEqual(watchBooks()[0].cloid, was);
  /* A quarter after the whole: the one on the book stays at the whole, and the words say both sizes. */
  const quarter = await tool("preview_close", { coin: "BTC", share: 0.25 });
  assert.equal(quarter.error, false, JSON.stringify(quarter.data));
  venue.refuse.push({ when: ioc, words: "Price too far from oracle asset=0", order: true });
  const three = await tool("execute_preview", { previewId: quarter.data.previewId });
  assert.equal(three.data.onBook.size, "0.02");
  assert.equal(three.data.onBook.asked, "0.005");
  assert.match(three.data.onBook.words, /stays at 0\.02 BTC, not the 0\.005 BTC asked now/);
  assert.equal(watchBooks().length, 1);
  assert.equal(watchBooks()[0].sz, "0.02");
  /* The cancel refused whole (a rate limit): the old one may rest — nothing new beside it. */
  const fourth = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: ioc, words: "Price too far from oracle asset=0", order: true });
  venue.refuse.push({ when: (a) => a.type === "cancelByCloid", words: "Too many cumulative requests sent" });
  const sentBefore = venue.sent.length;
  const four = await tool("execute_preview", { previewId: fourth.data.previewId });
  assert.equal(four.data.onBook.state, "refused");
  assert.match(four.data.onBook.words, /could not be taken off/);
  assert.deepEqual(venue.sent.slice(sentBefore).map((s) => s.action.type), ["order", "cancelByCloid"], "no new limit");
  assert.equal(watchBooks().length, 1);
});

test("the watch's close on the book taken off, and the orders' read right before the new one fails — the new one goes all the same, and the words say the list was not read again", async () => {
  const { tool, venue, mandate } = await setup();
  const id = watchIdOf(mandate);
  const ioc = (a) => a.type === "order" && a.orders[0].t.limit?.tif === "Ioc";
  const acct = venue.accounts[OWNER];
  const watchBooks = () => acct.orders[""].filter((o) => isWatchCloid(o.cloid, id) && o.isTrigger === false);
  const first = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: ioc, words: "Price too far from oracle asset=0", order: true });
  await tool("execute_preview", { previewId: first.data.previewId });
  assert.equal(watchBooks().length, 1);
  /* The reads of the orders after the old one comes off: Hyperliquid does not answer them. */
  let listed = acct.orders[""];
  let failing = false;
  Object.defineProperty(acct.orders, "", { configurable: true, enumerable: true, get: () => {
      if (failing) throw new Error("no answer");
      return listed;
    },
    set: (v) => void (listed = v) });
  const push = venue.sent.push.bind(venue.sent);
  venue.sent.push = (x) => {
    /* Once Hyperliquid has taken the old one off, every read of the list fails — until the next order goes. */
    if (x.action.type === "cancelByCloid") queueMicrotask(() => (failing = true));
    if (x.action.type === "order") failing = false;
    return push(x);
  };
  const second = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: ioc, words: "Price too far from oracle asset=0", order: true });
  const before = venue.sent.length;
  const two = await tool("execute_preview", { previewId: second.data.previewId });
  assert.deepEqual(venue.sent.slice(before).map((s) => (s.action.type === "order" ? s.action.orders[0].t.limit.tif : s.action.type)), ["Ioc", "cancelByCloid", "Gtc"], "the old one off, then the new one — never none");
  assert.equal(watchBooks().length, 1, "the position keeps its way out");
  assert.equal(two.data.onBook.state, "resting");
  assert.equal(two.data.onBook.unchecked, true);
  assert.match(two.data.onBook.words, /orders were not read again right before it went/);
});

test("the gate lets the watch take off its own close on the book only where Hyperliquid just refused that close — never elsewhere, never the person's", async () => {
  const { tool, venue, mandate } = await setup();
  const id = watchIdOf(mandate);
  const close = await tool("preview_close", { coin: "BTC" });
  venue.refuse.push({ when: (a) => a.type === "order" && a.orders[0].t.limit?.tif === "Ioc", words: "Price too far from oracle asset=0", order: true });
  await tool("execute_preview", { previewId: close.data.previewId });
  const own = venue.accounts[OWNER].orders[""].find((o) => isWatchCloid(o.cloid, id) && o.isTrigger === false);
  /* As an entry to cancel — the tool's own move — it is a close: refused. */
  const cancel = await tool("preview_cancel_entry", { coin: "BTC", oid: own.oid });
  assert.equal(cancel.error, true);
  assert.equal(cancel.data.refused.code, "CLOSE_CANCEL");
});

test("what would add risk is refused before the key signs: a stop moved away, a stop or a take-profit cancelled, a market outside the mandate", async () => {
  const { tool, venue } = await setup();
  const looser = await tool("preview_tighten_stop", { coin: "BTC", oid: 41, trigger: Math.round(BTC * 0.9) });
  assert.equal(looser.error, true);
  assert.equal(looser.data.refused.code, "STOP_LOOSER");
  const removeStop = await tool("preview_cancel_entry", { coin: "BTC", oid: 41 });
  assert.equal(removeStop.data.refused.code, "STOP_REMOVE");
  const removeTp = await tool("preview_cancel_entry", { coin: "BTC", oid: 43 });
  assert.equal(removeTp.data.refused.code, "CLOSE_CANCEL");
  const tpAsStop = await tool("preview_tighten_stop", { coin: "BTC", oid: 43, trigger: Math.round(BTC * 1.1) });
  assert.equal(tpAsStop.data.refused.code, "MODIFY_OTHER");
  const outside = await tool("preview_close", { coin: "SOL" });
  assert.equal(outside.error, true);
  assert.match(String(outside.data), /not in the watch’s mandate/);
  const nothing = await tool("preview_place_stop", { coin: "ETH", trigger: 1 });
  assert.equal(nothing.error, true);
  assert.equal(venue.sent.length, 0, "nothing refused was sent");
});

test("execute checks again on the account as it is now: a preview made stale by the venue is refused, nothing signed", async () => {
  const { tool, venue } = await setup();
  const tighten = await tool("preview_tighten_stop", { coin: "BTC", oid: 41, trigger: Math.round(BTC * 0.96) });
  assert.equal(tighten.error, false);
  /* Meanwhile the person moved the stop closer by hand: the watch's «tighten» to 96 % would now move it away. */
  const acct = venue.accounts[OWNER];
  acct.orders[""] = acct.orders[""].map((o) => (o.oid === 41 ? { ...o, triggerPx: String(Math.round(BTC * 0.98)) } : o));
  const stale = await tool("execute_preview", { previewId: tighten.data.previewId });
  assert.equal(stale.error, true);
  assert.equal(stale.data.refused.code, "STOP_LOOSER");
  assert.equal(stale.data.journal.fact, "refused");
  assert.equal(venue.sent.length, 0);
  /* A preview is executed once. */
  const again = await tool("execute_preview", { previewId: tighten.data.previewId });
  assert.equal(again.error, true);
});

/**
 * A long of 0.02 BTC as Hyperliquid's own page leaves it when «Reduce Only» is not ticked: a Stop Market at −5 % and a
 * limit exit at +10 %, neither reduce-only (`ticked` — those of them it is ticked on); a stop on the whole position (size
 * 0) at −6 %; and one order that adds at −1 %.
 */
function unticked({ ticked = [] } = {}) {
  return {
    dexes: { "": state(5_000, 3_000, [position("BTC", 0.02, BTC, { leverage: 5 })]) },
    orders: {
      "": [
        order("BTC", 51, { side: "A", limitPx: Math.round(BTC * 0.855), sz: 0.02, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market", reduceOnly: ticked.includes(51) }),
        order("BTC", 52, { side: "A", limitPx: Math.round(BTC * 1.1), sz: 0.02, reduceOnly: ticked.includes(52) }),
        order("BTC", 53, { side: "A", limitPx: Math.round(BTC * 0.846), sz: 0, triggerPx: Math.round(BTC * 0.94), orderType: "Stop Market", reduceOnly: true, positionTpsl: true }),
        order("BTC", 54, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01 }),
      ],
    },
  };
}

test("hole 1: a stop or an exit without reduce-only, a stop on the whole position — never shown, offered or cancelled as an entry", async () => {
  const { tool, venue } = await setup({ holder: unticked() });
  const seen = await tool("get_watch");
  assert.equal(seen.error, false, JSON.stringify(seen.data));
  assert.deepEqual(seen.data.entries.map((e) => e.oid), [54]);
  assert.deepEqual(seen.data.positions[0].stops.map((s) => [s.oid, s.reduceOnly, s.size]).sort(), [[51, false, 0.02], [53, true, "whole position"]]);
  /* Without an oid, «every order that would open or add» is the one that adds — never the stops or the exit. And it stays:
     the Stop Market and the exit, neither reduce-only, could open the other way — while they rest the watch cancels
     nothing there. The tool says why in the gate's words, and get_watch says it up front. */
  assert.deepEqual(seen.data.mayOpen, [{ coin: "BTC", oids: [51, 52], code: "MAY_OPEN", words: WATCH_REFUSALS.MAY_OPEN }]);
  assert.deepEqual(seen.data.entries.map((e) => [e.oid, e.cancellable, e.alone]), [[54, false, false]]);
  const kept = await tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(kept.error, true);
  assert.match(String(kept.data), /none of the 1 order\(s\) on BTC that would open — MAY_OPEN: No entry is cancelled while an order of the person’s/);
  /* Named by oid, each is refused by the engine's gate before any key signs. */
  for (const [oid, code] of [[51, "STOP_REMOVE"], [53, "STOP_REMOVE"], [52, "CLOSE_CANCEL"], [54, "MAY_OPEN"]]) {
    const named = await tool("preview_cancel_entry", { coin: "BTC", oid });
    assert.equal(named.error, true, String(oid));
    assert.equal(named.data.refused.code, code, String(oid));
  }
  assert.equal(venue.sent.length, 0);
});

test("hole 1, ticked: the exits reduce-only, the order that adds goes — and only it is cancelled", async () => {
  const { tool, venue } = await setup({ holder: unticked({ ticked: [51, 52] }) });
  const all = await tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(all.error, false, JSON.stringify(all.data));
  assert.match(all.data.plan, /order 54/);
  await tool("execute_preview", { previewId: all.data.previewId });
  assert.deepEqual(venue.sent.map((x) => x.action), [{ type: "cancel", cancels: [{ a: 0, o: 54 }] }]);
  /* With nothing left that would open, there is nothing to cancel. */
  const none = await tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(none.error, true);
  assert.match(String(none.data), /No order on BTC would open or add/);
});

test("hole 2: a moved stop keeps a limit it fills at; the stop on the whole position is never replaced by a smaller one", async () => {
  const { tool, venue } = await setup({ holder: unticked() });
  /* The whole-position stop: the gate refuses a sized one in its place and says to place a closer stop beside it. */
  const whole = await tool("preview_tighten_stop", { coin: "BTC", oid: 53, trigger: Math.round(BTC * 0.96) });
  assert.equal(whole.error, true);
  assert.equal(whole.data.refused.code, "STOP_SMALLER");
  assert.match(whole.data.refused.words, /closer stop goes beside it/);
  /* Beside it, a closer stop of the whole: once it fires, the Stop Market and the exit — neither reduce-only — could open a
     short. A stop is a way out: it goes, and says which of the person's orders could open past it. */
  const beside = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.96) });
  assert.equal(beside.error, false, JSON.stringify(beside.data));
  assert.deepEqual(beside.data.mayOpen, { coin: "BTC", oids: [51, 52], words: MAY_OPEN_PAST_LINE });
  /* The Stop Market without reduce-only, moved closer: reduce-only after it; the exit at +10 % is still not — it goes, said. */
  const unsure = await tool("preview_tighten_stop", { coin: "BTC", oid: 51, trigger: Math.round(BTC * 0.97) });
  assert.deepEqual([unsure.error, unsure.data.mayOpen?.oids], [false, [52]], JSON.stringify(unsure.data));
  /* The exit reduce-only: the Stop Market is the one order left that could open, and the move makes it reduce-only — the
     account it leaves has none, so it goes; its limit the 85.5 % it had, never nearer; its cloid marked moved. */
  const ticked = await setup({ holder: unticked({ ticked: [52] }) });
  const moved = await ticked.tool("preview_tighten_stop", { coin: "BTC", oid: 51, trigger: Math.round(BTC * 0.97) });
  assert.equal(moved.error, false, JSON.stringify(moved.data));
  await ticked.tool("execute_preview", { previewId: moved.data.previewId });
  const sent = ticked.venue.sent.at(-1).action;
  assert.equal(sent.type, "modify");
  assert.equal(sent.order.r, true);
  assert.equal(Number(sent.order.p), Math.round(BTC * 0.855));
  assert.ok(isWatchMovedCloid(sent.order.c, watchIdOf(ticked.mandate)));
  /* A stop past the price is refused: it would fire at once, past the close's band. */
  const past = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 1.01) });
  assert.equal(past.error, true);
  assert.equal(past.data.refused.code, "STOP_FIRES");
  const both = await setup({ holder: unticked({ ticked: [51, 52] }) });
  assert.equal((await both.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 1.01) })).data.refused.code, "STOP_FIRES");
  assert.equal(venue.sent.length, 0);
  assert.equal(ticked.venue.sent.length, 1);
});

// ---------- Before it is switched on ----------

/** A way out past the person's orders that could open: it goes, and names them — their order ids and their TWAPs. */
const goesPast = (out) => (out.error ? `refused ${out.data.refused?.code ?? String(out.data)}` : out.data.mayOpen ? [...out.data.mayOpen.oids, ...(out.data.mayOpen.twaps ?? []).map((t) => `twap ${t.twapId}`)] : "nothing named");

const long = (size = 0.02, over = {}) => ({ dexes: { "": state(5_000, 3_000, [position("BTC", size, BTC, { leverage: 5 })]) }, orders: { "": [] }, ...over });

test("a stop by the mark is refused before any key signs; a stop or a close past the person's exit that could open goes — and says so", async () => {
  /* The account: a long of 0.02 BTC and the person's sell of 0.02 at +10 % without «Reduce Only». */
  const exit = (reduceOnly) => order("BTC", 61, { side: "A", limitPx: Math.round(BTC * 1.1), sz: 0.02, reduceOnly });
  const { tool, venue } = await setup({ holder: long(0.02, { orders: { "": [exit(false)] } }) });
  const near = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.9995) });
  assert.equal(near.error, true);
  assert.equal(near.data.refused.code, "STOP_FIRES");
  /* A way out is never refused for the person's own order: it goes, and names it. */
  const far = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) });
  assert.deepEqual([far.error, far.data.mayOpen], [false, { coin: "BTC", oids: [61], words: MAY_OPEN_PAST_LINE }]);
  const close = await tool("preview_close", { coin: "BTC" });
  assert.deepEqual([close.error, close.data.moves, close.data.mayOpen?.oids], [false, ["CLOSE"], [61]]);
  await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(venue.sent.at(-1).action.orders[0].r, true);
  /* The exit reduce-only: the stop 5 % down goes, one a hair under the mark still does not. */
  const ro = await setup({ holder: long(0.02, { orders: { "": [exit(true)] } }) });
  assert.equal((await ro.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) })).error, false);
  const stillNear = (await ro.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.9995) })).data.refused;
  assert.equal(stillNear.code, "STOP_FIRES");
  assert.match(stillNear.words, /at least 1 % from the mark/);
});

test("the person's reduce-only exit closes first — a close or a stop that would leave their exit behind it to open still goes, and says so", async () => {
  /* The account at this size: a long of 0.02 BTC, the person's reduce-only sell of 0.01 at +5 % — as a limit, or as
     a take-profit at +10 % — and their sell of 0.01 at +20 % without «Reduce Only». As the mark rises the long goes
     0.02 → 0.01 → 0; with half of it closed by the watch, 0.01 → 0 → a short of 0.01. */
  const behind = (reduceOnly) => order("BTC", 92, { side: "A", limitPx: Math.round(BTC * 1.2), sz: 0.01, reduceOnly });
  const exits = [
    order("BTC", 91, { side: "A", limitPx: Math.round(BTC * 1.05), sz: 0.01, reduceOnly: true }),
    order("BTC", 91, { side: "A", limitPx: Math.round(BTC * 1.1 * 0.9), sz: 0.01, triggerPx: Math.round(BTC * 1.1), orderType: "Take Profit Market", reduceOnly: true }),
  ];
  for (const exit of exits) {
    const { tool, venue } = await setup({ holder: long(0.02, { orders: { "": [exit, behind(false)] } }) });
    const close = await tool("preview_close", { coin: "BTC", share: 0.5 });
    assert.deepEqual([close.error, close.data.mayOpen?.oids], [false, [92]], JSON.stringify(close.data));
    const stop = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95), share: 0.5 });
    assert.deepEqual([stop.error, stop.data.mayOpen?.oids], [false, [92]], JSON.stringify(stop.data));
    assert.equal(venue.sent.length, 0);
  }
  /* «Reduce Only» ticked on the exit behind too: nothing can open, and both go. */
  const ticked = await setup({ holder: long(0.02, { orders: { "": [exits[0], behind(true)] } }) });
  assert.equal((await ticked.tool("preview_close", { coin: "BTC", share: 0.5 })).error, false);
  assert.equal((await ticked.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95), share: 0.5 })).error, false);
});

test("the person's entries add before their exits come, a bracket's leg waits for its entry — a cancel that would let the exit behind open is refused; a close, a stop and a tighter stop go, said (A–D)", async () => {
  /* The hard cases' accounts at this size: a long of 0.02 BTC. A — the person's buy-stop of 0.01 at +3 %, a reduce-only sell of
     0.02 at +5 %, a sell of 0.01 at +10 % without «Reduce Only». B — a buy of 0.01 at −3 %, a reduce-only stop of 0.02 at
     −7 %, a stop of 0.01 at −10 % without it (C: and a reduce-only stop of 0.01 at −15 %, which the watch moves to −4 %).
     D — a reduce-only sell of 0.01 at +10 %, a sell of 0.01 at +20 % without it, and a bracket: a buy of 0.02 at −2 % with
     its take-profit leg of 0.02 at +5 %. */
  const px = (x) => Math.round(BTC * x);
  const plain = (reduceOnly) => ({ reduceOnly });
  const a = (behind) => [order("BTC", 101, { side: "B", limitPx: px(1.13), sz: 0.01, triggerPx: px(1.03), orderType: "Stop Market" }), order("BTC", 102, { side: "A", limitPx: px(1.05), sz: 0.02, reduceOnly: true }), order("BTC", 103, { side: "A", limitPx: px(1.1), sz: 0.01, ...plain(behind) })];
  const b = (behind, more = []) => [order("BTC", 111, { side: "B", limitPx: px(0.97), sz: 0.01 }), order("BTC", 112, { side: "A", limitPx: px(0.93 * 0.9), sz: 0.02, triggerPx: px(0.93), orderType: "Stop Market", reduceOnly: true }), order("BTC", 113, { side: "A", limitPx: px(0.9 * 0.9), sz: 0.01, triggerPx: px(0.9), orderType: "Stop Market", ...plain(behind) }), ...more];
  const tp = order("BTC", 124, { side: "A", limitPx: px(1.05 * 0.9), sz: 0.02, triggerPx: px(1.05), orderType: "Take Profit Market", reduceOnly: true });
  const d = (behind) => [order("BTC", 121, { side: "A", limitPx: px(1.1), sz: 0.01, reduceOnly: true }), order("BTC", 122, { side: "A", limitPx: px(1.2), sz: 0.01, ...plain(behind) }), order("BTC", 123, { side: "B", limitPx: px(0.98), sz: 0.02, children: [tp] }), tp];
  const moved = order("BTC", 114, { side: "A", limitPx: px(0.85 * 0.9), sz: 0.01, triggerPx: px(0.85), orderType: "Stop Market", reduceOnly: true });
  const refused = async (orders, name, args) => {
    const { tool, venue } = await setup({ holder: long(0.02, { orders: { "": orders } }) });
    const out = await tool(name, { coin: "BTC", ...args });
    assert.equal(venue.sent.length, 0);
    return out.data.refused?.code ?? (out.error ? String(out.data) : "ok");
  };
  /* A way out goes past the person's orders that could open. */
  assert.equal(await refused(a(false), "preview_close", { share: 0.5 }), "ok");
  assert.equal(await refused(b(false), "preview_place_stop", { trigger: px(0.96), share: 0.5 }), "ok");
  assert.equal(await refused(b(false, [moved]), "preview_tighten_stop", { oid: 114, trigger: px(0.96) }), "ok");
  assert.equal(await refused(d(false), "preview_close", { share: 0.5 }), "ok");
  /* Without B's buy, the reduce-only stop takes the long and the stop behind opens a short: the cancel is refused, and the
     entry is not offered as one the watch may cancel — by its oid or without one, the same rule. */
  assert.equal(await refused(b(false), "preview_cancel_entry", { oid: 111 }), "MAY_OPEN");
  assert.match(await refused(b(false), "preview_cancel_entry", {}), /MAY_OPEN: No entry is cancelled while an order of the person’s/);
  const seen = await (await setup({ holder: long(0.02, { orders: { "": b(false) } }) })).tool("get_watch");
  assert.deepEqual(seen.data.entries.map((e) => [e.oid, e.cancellable, e.alone]), [[111, false, false]]);
  /* «Reduce Only» on the exit behind: each move goes. */
  assert.equal(await refused(a(true), "preview_close", { share: 0.5 }), "ok");
  assert.equal(await refused(b(true), "preview_place_stop", { trigger: px(0.96), share: 0.5 }), "ok");
  assert.equal(await refused(b(true, [moved]), "preview_tighten_stop", { oid: 114, trigger: px(0.96) }), "ok");
  assert.equal(await refused(d(true), "preview_close", { share: 0.5 }), "ok");
  assert.equal(await refused(b(true), "preview_cancel_entry", { oid: 111 }), "ok");
});

// ---------- The rule — the person's order that could open the other way, said; the watch's own stops ----------

test("nothing held, a buy and a sell-stop of the person's — get_watch, a preview by oid and one without say the same: all at once", async () => {
  /* Case 5.3, at this size: nothing held, the person's buy of 0.01 at −3 % and their sell-stop of 0.01 at −5 %. */
  const flat = { dexes: { "": state(5_000, 3_000, []) }, orders: { "": [order("BTC", 131, { side: "B", limitPx: Math.round(BTC * 0.97), sz: 0.01 }), order("BTC", 132, { side: "A", limitPx: Math.round(BTC * 0.855), sz: 0.01, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market" })] } };
  const { tool, venue } = await setup({ holder: flat });
  const seen = await tool("get_watch");
  assert.deepEqual(seen.data.entries.map((e) => [e.oid, e.cancellable, e.alone]), [[131, true, false], [132, true, false]]);
  assert.deepEqual(seen.data.mayOpen, [{ coin: "BTC", oids: [131, 132], code: "CANCEL_ALL", words: WATCH_REFUSALS.CANCEL_ALL }]);
  for (const oid of [131, 132]) assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid })).data.refused?.code, "CANCEL_ALL", String(oid));
  const all = await tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(all.error, false, JSON.stringify(all.data));
  assert.deepEqual(all.data.moves, ["CANCEL_ENTRY", "CANCEL_ENTRY"]);
  await tool("execute_preview", { previewId: all.data.previewId });
  assert.deepEqual(venue.sent.map((x) => x.action), [{ type: "cancel", cancels: [{ a: 0, o: 131 }, { a: 0, o: 132 }] }]);
});

test("the watch's own stop — cancelled only while the person's order could open the other way, never the person's or one it moved", async () => {
  const { tool, venue, mandate } = await setup();
  const id = watchIdOf(mandate);
  /* The watch places its stop while every exit of the person's is reduce-only. */
  const stop = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.97) });
  assert.equal(stop.error, false, JSON.stringify(stop.data));
  await tool("execute_preview", { previewId: stop.data.previewId });
  const own = venue.accounts[OWNER].orders[""].find((o) => isWatchCloid(o.cloid, id));
  assert.ok(own, "the watch's stop rests");
  /* Nothing of the person's could open: its own stop stays as every stop does. */
  const calm = await tool("get_watch");
  assert.deepEqual(calm.data.positions[0].stops.filter((s) => s.own).map((s) => [s.oid, s.cancellable]), [[own.oid, false]]);
  assert.deepEqual(calm.data.mayOpen, []);
  assert.match(String((await tool("preview_cancel_own_stop", { coin: "BTC" })).data), /STOP_REMOVE: The watch never cancels the person’s stop/);
  assert.equal((await tool("preview_cancel_own_stop", { coin: "BTC", oid: own.oid })).data.refused?.code, "STOP_REMOVE");
  /* Then the person adds a sell of 0.02 at +10 % without «Reduce Only»: the watch's stop could fire first and leave it to
     open a short. A cancel of the person's entry is refused; a close goes past it and names it; its own stop cancelled goes
     — never the person's stop beside it. */
  venue.accounts[OWNER].orders[""].push(order("BTC", 44, { side: "A", limitPx: Math.round(BTC * 1.1), sz: 0.02 }));
  const seen = await tool("get_watch");
  assert.deepEqual(seen.data.mayOpen, [{ coin: "BTC", oids: [44], code: "MAY_OPEN", words: WATCH_REFUSALS.MAY_OPEN }]);
  assert.deepEqual(seen.data.positions[0].stops.map((s) => [s.oid, s.own, s.cancellable]).sort(), [[41, false, false], [own.oid, true, true]].sort());
  assert.deepEqual(goesPast(await tool("preview_close", { coin: "BTC", share: 0.5 })), [44]);
  assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 42 })).data.refused?.code, "MAY_OPEN");
  assert.equal((await tool("preview_cancel_own_stop", { coin: "BTC", oid: 41 })).data.refused?.code, "STOP_REMOVE");
  const sent = venue.sent.length;
  const back = await tool("preview_cancel_own_stop", { coin: "BTC" });
  assert.equal(back.error, false, JSON.stringify(back.data));
  assert.deepEqual(back.data.moves, ["CANCEL_OWN_STOP"]);
  const done = await tool("execute_preview", { previewId: back.data.previewId });
  assert.equal(done.error, false, JSON.stringify(done.data));
  assert.deepEqual(venue.sent.at(-1).action, { type: "cancel", cancels: [{ a: 0, o: own.oid }] });
  assert.deepEqual(done.data.journal.moves, ["CANCEL_OWN_STOP"]);
  assert.equal(venue.sent.length, sent + 1);
  /* A stop it moved for the person carries the mark of a moved one: never its own. */
  assert.ok(isWatchMovedCloid(watchCloid(id, 5, true), id));
});

test("the price is Hyperliquid's mark, read with the account — not the book's middle: a stop by the mark is refused, a close is priced from it", async () => {
  /* A fast market: the mark 1.5 % under the book's middle. The account's own read says so — its value is its size at the mark. */
  const mark = BTC * 0.985;
  const held = position("BTC", 0.02, BTC, { leverage: 5 });
  held.position.positionValue = String(0.02 * mark);
  const { tool, venue } = await setup({ holder: { dexes: { "": state(5_000, 3_000, [held]) }, orders: { "": [] } } });
  /* 2 % under the middle is 0.5 % under the mark: the next tick fires it. */
  const stop = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.98) });
  assert.equal(stop.error, true);
  assert.equal(stop.data.refused?.code, "STOP_FIRES");
  const seen = await tool("get_watch");
  assert.ok(Math.abs(seen.data.positions[0].price / mark - 1) < 1e-6, String(seen.data.positions[0].price));
  assert.equal((await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(mark * 0.985) })).error, false);
  /* A close: its limit 3 % under the mark, within the band around the mark. */
  const close = await tool("preview_close", { coin: "BTC" });
  assert.equal(close.error, false, JSON.stringify(close.data));
  await tool("execute_preview", { previewId: close.data.previewId });
  const out = venue.sent.at(-1).action.orders[0];
  assert.ok(Math.abs(Number(out.p) / (mark * 0.97) - 1) < 1e-4, out.p);
  /* The watch asks Hyperliquid for no book at all. */
  assert.equal(venue.asked.filter((b) => b.type === "l2Book").length, 0);
});

test("Hyperliquid's stop on the whole position is never moved — shown with a size, too", async () => {
  const whole = order("BTC", 71, { side: "A", limitPx: Math.round(BTC * 0.855), sz: 0.02, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market", reduceOnly: true, positionTpsl: true });
  const { tool, venue } = await setup({ holder: long(0.02, { orders: { "": [whole] } }) });
  const seen = await tool("get_watch");
  assert.deepEqual(seen.data.positions[0].stops.map((s) => [s.oid, s.size]), [[71, "whole position"]]);
  const moved = await tool("preview_tighten_stop", { coin: "BTC", oid: 71, trigger: Math.round(BTC * 0.96) });
  assert.equal(moved.error, true);
  assert.equal(moved.data.refused.code, "STOP_SMALLER");
  assert.equal((await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.96) })).error, false);
  assert.equal(venue.sent.length, 0);
});

/**
 * A bracket as Hyperliquid lists it (testnet, 01.11): a buy of 0.02 at −1 %, half of it filled — a long of 0.01 — its stop
 * at −6 % and take-profit at +10 % listed on their own, reduce-only, and named under it in `children`.
 */
function bracketed() {
  const sl = order("BTC", 82, { side: "A", limitPx: Math.round(BTC * 0.94 * 0.9), sz: 0.02, triggerPx: Math.round(BTC * 0.94), orderType: "Stop Market", reduceOnly: true });
  const tp = order("BTC", 83, { side: "A", limitPx: Math.round(BTC * 1.1 * 0.9), sz: 0.02, triggerPx: Math.round(BTC * 1.1), orderType: "Take Profit Market", reduceOnly: true });
  const entry = order("BTC", 81, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01, origSz: 0.02, children: [tp, sl] });
  return long(0.01, { orders: { "": [sl, tp, entry] } });
}

test("a bracket's legs are the entry's — not the long's stops, never cancelled or moved — and the rest of its partly filled entry stays", async () => {
  const { tool, venue } = await setup({ holder: bracketed() });
  const seen = await tool("get_watch");
  assert.equal(seen.error, false, JSON.stringify(seen.data));
  /* The leg waits for its entry: the long shows no stop, so the agent knows to place one. */
  assert.deepEqual(seen.data.positions[0].stops, []);
  const [entry] = seen.data.entries;
  assert.deepEqual([entry.oid, entry.filled, entry.cancellable, entry.legs.map((l) => [l.oid, l.kind]).sort()], [81, 0.01, false, [[82, "stop"], [83, "take-profit"]]]);
  /* Cancelling the rest might take the legs off the half that filled. */
  const all = await tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(all.error, true);
  assert.match(String(all.data), /ENTRY_LEGS: Part of this entry has filled and a stop or take-profit may ride on it/);
  assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 81 })).data.refused.code, "ENTRY_LEGS");
  assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 82 })).data.refused.code, "LEG");
  assert.equal((await tool("preview_tighten_stop", { coin: "BTC", oid: 82, trigger: Math.round(BTC * 0.96) })).data.refused.code, "LEG");
  /* The half that filled can be stopped: the watch's own stop beside the legs. */
  assert.equal((await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.96) })).error, false);
  assert.equal(venue.sent.length, 0);
  /* Nothing of it filled: the legs protect nothing yet, and the entry goes with them. */
  const waiting = bracketed();
  waiting.dexes[""] = state(5_000, 3_000, []);
  waiting.orders[""] = waiting.orders[""].map((o) => (o.oid === 81 ? { ...o, sz: "0.02" } : o));
  const w = await setup({ holder: waiting });
  const cancel = await w.tool("preview_cancel_entry", { coin: "BTC" });
  assert.equal(cancel.error, false, JSON.stringify(cancel.data));
  assert.deepEqual(cancel.data.moves, ["CANCEL_ENTRY"]);
});

test("revoked: the person's signed revocation of the watch's id stops it at its next check — a forged one counts for nothing", async () => {
  const signer = await createSigner(AGENT_KEY, "mainnet", () => NOW);
  const { mandate } = parseWatchMandate(await signedWatch(signer.address), { enabled: true });
  const revocation = watchRevocation(mandate, NOW);
  assert.equal(revocation.runId, watchIdOf(mandate));
  const signed = { ...revocation, signature: await owner.signTypedData(revocationTypedData(revocation)) };
  const forged = { ...revocation, signature: await privateKeyToAccount(AGENT_KEY).signTypedData(revocationTypedData(revocation)) };
  let file = null;
  const revoked = revocationsFrom(() => file);
  assert.equal((await revoked()).size, 0, "no file, none revoked");
  file = JSON.stringify([forged]);
  assert.equal((await revoked()).size, 0, "a revocation the account did not sign");
  file = JSON.stringify([forged, signed]);
  assert.deepEqual([...(await revoked())], [revokedKey(OWNER, watchIdOf(mandate))]);
  file = "{ not a list";
  await assert.rejects(revoked(), /not a list of signed revocations/);
  /* At startup: the mandate does not stand. */
  file = JSON.stringify([signed]);
  assert.match(watchMandateProblem(mandate, { signer: OWNER, agent: signer.address, network: "mainnet", now: NOW, revoked: await revoked() }), /revoked this watch/);

  /* Running: a preview made before the revocation is refused at execute, and nothing is signed. */
  file = null;
  const { tool, venue } = await setup({ revoked });
  const close = await tool("preview_close", { coin: "BTC" });
  assert.equal(close.error, false, JSON.stringify(close.data));
  file = JSON.stringify([signed]);
  const after = await tool("execute_preview", { previewId: close.data.previewId });
  assert.equal(after.error, true);
  assert.equal(after.data.refused.code, "REVOKED");
  assert.equal(after.data.journal.fact, "refused");
  const again = await tool("preview_close", { coin: "BTC" });
  assert.equal(again.data.refused.code, "REVOKED");
  /* A file that cannot be read stops every signature: nothing is signed blind. */
  file = "{ not a list";
  const broken = await tool("preview_close", { coin: "BTC" });
  assert.equal(broken.error, true);
  assert.equal(venue.sent.length, 0);

  /* The CLI prints what the account's wallet signs to revoke it: the watch's id, the account, the chain. */
  const watchFile = JSON.stringify(await signedWatch(signer.address));
  const printed = spawnSync(process.execPath, ["--no-warnings", CLI, "mandate", "--reduce-only", "--revoke", watchFile], { env: { PATH: process.env.PATH, HOME: process.env.HOME, RXN_MCP_REDUCE_ONLY: "1" }, encoding: "utf8" });
  assert.equal(printed.status, 0, printed.stderr);
  const out = JSON.parse(printed.stdout);
  assert.equal(out.sign.primaryType, "Revoke");
  assert.equal(out.sign.message.runId, watchIdOf(mandate));
  assert.equal(out.revocation.account, OWNER);
  assert.match(printed.stderr, /RXN_MCP_WATCH_REVOKED/);
});

// ---------- Before the switch: the person's TWAP; the watch's own stops, one rule ----------

test("a TWAP of the person's that runs is read with the account: while it could open the other way, a cancel is refused, a close and a stop go and name it", async () => {
  /* A long of 0.02 BTC and the person's TWAP selling 0.02 over 30 minutes without «Reduce Only», as Hyperliquid's own page
     and RXN's ticket send one unless it is ticked; and their buy of 0.01 at −1 %. The slices take the long and go on into a
     short: once the watch had closed the long, the rest of the TWAP would open one. */
  const buy = order("BTC", 151, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01 });
  const holder = (over = {}) => long(0.02, { orders: { "": [buy] }, twaps: [twap("BTC", 31, { sz: 0.02, ...over })] });
  const { tool, venue } = await setup({ holder: holder() });
  assert.deepEqual(goesPast(await tool("preview_close", { coin: "BTC" })), ["twap 31"]);
  assert.deepEqual(goesPast(await tool("preview_close", { coin: "BTC", share: 0.5 })), ["twap 31"]);
  assert.deepEqual(goesPast(await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) })), ["twap 31"]);
  assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 151 })).data.refused?.code, "MAY_OPEN");
  assert.match(String((await tool("preview_cancel_entry", { coin: "BTC" })).data), /MAY_OPEN: No entry is cancelled while/);
  const seen = await tool("get_watch");
  assert.equal(seen.error, false, JSON.stringify(seen.data));
  /* Read from the history alone: its size as placed, counted whole and said so (`sent: "unread"`). */
  const running = { twapId: 31, coin: "BTC", side: "sell", size: 0.02, left: 0.02, sent: "unread", state: "running", reduceOnly: false };
  assert.deepEqual(seen.data.twaps, [running]);
  assert.deepEqual([seen.data.twapsRead, seen.data.twapsComplete, seen.data.twapReading, seen.data.twapsNote], [false, true, { history: true, stream: "unread", historyCut: false }, undefined]);
  assert.deepEqual(seen.data.mayOpen, [{ coin: "BTC", oids: [], twaps: [running], code: "MAY_OPEN", words: WATCH_REFUSALS.MAY_OPEN }]);
  assert.deepEqual(seen.data.entries.map((e) => [e.oid, e.cancellable, e.alone]), [[151, false, false]]);
  assert.ok(venue.asked.some((b) => b.type === "twapHistory" && b.user === OWNER), "the history is read with the account");
  assert.equal(venue.sent.length, 0);
  /* Half of it sent. Hyperliquid's history still says 0 — its «activated» entry is written at the start — and the stream
     of running TWAPs says 0.01: what is left is the stream's, and it still could. */
  const sent = twap("BTC", 31, { sz: 0.02, executed: 0.01 });
  const half = await setup({ holder: holder(), twapStates: async (user, dexes) => dexes.map((dex) => twapFrame(user, dex, dex === "" ? [sent] : [])) });
  assert.deepEqual(goesPast(await half.tool("preview_close", { coin: "BTC" })), ["twap 31"]);
  const halfSeen = (await half.tool("get_watch")).data;
  assert.deepEqual(halfSeen.twaps, [{ ...running, left: 0.01, sent: "live" }]);
  assert.deepEqual([halfSeen.twapsRead, halfSeen.twapsComplete, halfSeen.twapReading], [true, true, { history: true, stream: "live", historyCut: false }]);
  /* «Reduce Only» on it, ended, or sent whole: the moves go as before. */
  for (const over of [{ reduceOnly: true }, { status: "finished" }, { status: "terminated" }, { executed: 0.02 }]) {
    const t = await setup({ holder: holder(over) });
    const said = JSON.stringify(over);
    assert.equal((await t.tool("preview_close", { coin: "BTC" })).error, false, said);
    assert.equal((await t.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) })).error, false, said);
    assert.equal((await t.tool("preview_cancel_entry", { coin: "BTC", oid: 151 })).error, false, said);
  }
  /* A TWAP buying on the long adds: it opens nothing the other way, and the watch's moves go. A TWAP on a market outside
     the mandate is not the watch's to read. */
  for (const other of [twap("BTC", 33, { side: "B", sz: 0.02 }), twap("SOL", 34, { sz: 5 })]) {
    const t = await setup({ holder: long(0.02, { orders: { "": [buy] }, twaps: [other] }) });
    assert.equal((await t.tool("preview_close", { coin: "BTC" })).error, false, other.state.coin);
  }
});

test("a TWAP of the person's that waits for its trigger is in no list of open orders, yet it is read: a cancel is refused, a close and a stop name it — and a word Hyperliquid has not named as an end counts too", async () => {
  /* Seen on Hyperliquid: a TWAP placed with a trigger sits as «waitingForTrigger» in the history and nowhere else until its
     trigger fires; then its slices go at the market. A long of 0.02 BTC, a TWAP selling 0.02 without «Reduce Only» waiting
     under the mark: once the watch closed the long, the trigger would open a short. */
  const buy = order("BTC", 171, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01 });
  for (const status of ["waitingForTrigger", "someStatusNotYetNamed"]) {
    const { tool, venue } = await setup({ holder: long(0.02, { orders: { "": [buy] }, twaps: [twap("BTC", 41, { sz: 0.02, status })] }) });
    assert.deepEqual(goesPast(await tool("preview_close", { coin: "BTC" })), ["twap 41"], status);
    assert.deepEqual(goesPast(await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) })), ["twap 41"], status);
    assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 171 })).data.refused?.code, "MAY_OPEN", status);
    assert.deepEqual((await tool("get_watch")).data.twaps.map((x) => x.twapId), [41], status);
    assert.equal(venue.sent.length, 0, status);
  }
  /* Ended in any of Hyperliquid's words: nothing left that could, and the moves go. */
  for (const status of ["finished", "terminated", "stopped", "error"]) {
    const t = await setup({ holder: long(0.02, { orders: { "": [buy] }, twaps: [twap("BTC", 42, { sz: 0.02, status })] }) });
    assert.equal((await t.tool("preview_close", { coin: "BTC" })).error, false, status);
  }
});

// ---------- Hyperliquid's stream of running TWAPs beside its history ----------

/** The stream as a venue's: a frame for each dex asked, the TWAPs given on Hyperliquid's own dex. */
const streamOf = (twaps, asked = []) => async (user, dexes) => (asked.push([user, [...dexes]]), dexes.map((dex) => twapFrame(user, dex, dex === "" ? twaps : [])));

test("a TWAP held at its price bound is not ended: it stays «activated», is said as held, and what is left of it is still named by every way out", async () => {
  /* Since 31 October 2026 a TWAP's price bound is a limit on its slices: past it they do not fill and the TWAP falls behind —
     it is no longer ended there. A long of 0.02 BTC; the person's TWAP sells 0.02 with a min price above the mark, so it
     is held now and sends again the moment the price comes back up: once the watch closed the long, that would open a short. */
  const buy = order("BTC", 181, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01 });
  const held = twap("BTC", 51, { sz: 0.02, stopPx: Math.round(BTC * 1.01) });
  const asked = [];
  const { tool, venue } = await setup({ holder: long(0.02, { orders: { "": [buy] }, twaps: [held] }), twapStates: streamOf([twap("BTC", 51, { sz: 0.02, executed: 0.005, stopPx: Math.round(BTC * 1.01) })], asked) });
  assert.deepEqual(goesPast(await tool("preview_close", { coin: "BTC" })), ["twap 51"]);
  assert.deepEqual(goesPast(await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) })), ["twap 51"]);
  assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 181 })).data.refused?.code, "MAY_OPEN");
  const seen = (await tool("get_watch")).data;
  assert.deepEqual(seen.twaps, [{ twapId: 51, coin: "BTC", side: "sell", size: 0.02, left: 0.015, sent: "live", state: "held", priceBound: Math.round(BTC * 1.01), reduceOnly: false }]);
  assert.deepEqual(seen.mayOpen.map((m) => [m.coin, m.code, m.twaps.map((t) => t.state)]), [["BTC", "MAY_OPEN", ["held"]]]);
  /* The stream is asked for the account on the mandate's dexes, with the account's other reads. */
  assert.deepEqual(asked[0], [OWNER, [""]]);
  assert.equal(venue.sent.length, 0);
  /* The bound below the mark: the same TWAP runs. */
  const runs = await setup({ holder: long(0.02, { twaps: [twap("BTC", 52, { sz: 0.02, stopPx: Math.round(BTC * 0.9) })] }) });
  assert.deepEqual((await runs.tool("get_watch")).data.twaps.map((t) => [t.state, t.priceBound]), [["running", Math.round(BTC * 0.9)]]);
  /* Waiting for its trigger: said so, with the trigger. */
  const waits = await setup({ holder: long(0.02, { twaps: [twap("BTC", 53, { sz: 0.02, status: "waitingForTrigger", trigger: { px: String(Math.round(BTC * 0.97)), above: false } })] }) });
  assert.deepEqual((await waits.tool("get_watch")).data.twaps.map((t) => [t.state, t.trigger]), [["waiting", { px: Math.round(BTC * 0.97), above: false }]]);
});

test("a history cut at Hyperliquid's 2 000 entries: the stream still names the TWAP whose start fell off — and with the stream unread every way out still goes, get_watch says so, and the watch keeps its own stops", async () => {
  /* An account with many TWAPs: 2 000 ended entries fill the answer, and the «activated» entry of a long TWAP that still
     runs is past its end. The history alone says nothing runs. */
  const ended = Array.from({ length: 2_000 }, (_, i) => twap("ETH", 1_000 + i, { sz: 1, status: "finished", executed: 1 }));
  const lost = twap("BTC", 61, { sz: 0.02, executed: 0.004 });
  const holder = () => long(0.02, { twaps: ended });
  /* The stream read: the TWAP is there, with what it has sent — and the watch's close names it. */
  const withStream = await setup({ holder: holder(), twapStates: streamOf([lost]) });
  assert.deepEqual(goesPast(await withStream.tool("preview_close", { coin: "BTC" })), ["twap 61"]);
  const seen = (await withStream.tool("get_watch")).data;
  assert.deepEqual(seen.twaps, [{ twapId: 61, coin: "BTC", side: "sell", size: 0.02, left: 0.016, sent: "live", state: "running", reduceOnly: false }]);
  assert.deepEqual([seen.twapsRead, seen.twapsComplete, seen.twapReading, seen.twapsNote], [true, true, { history: true, stream: "live", historyCut: true }, undefined]);
  /* The stream unread — no reader, one that fails, one that answers null, a frame that is no frame. Before, every tool
     stopped here; now get_watch reads and says what it could not, and every way out goes on what was read. */
  for (const twapStates of [undefined, async () => null, async () => { throw new Error("socket"); }, async () => [{ channel: "twapStates" }]]) {
    const blind = await setup({ holder: holder(), twapStates });
    const watch = await blind.tool("get_watch");
    assert.equal(watch.error, false, JSON.stringify(watch.data));
    assert.deepEqual([watch.data.twapsRead, watch.data.twapsComplete, watch.data.twapReading, watch.data.twapsNote], [false, false, { history: true, stream: "unread", historyCut: true }, TWAPS_UNREAD_LINE]);
    assert.deepEqual(watch.data.twaps, []);
    const stop = await blind.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) });
    assert.deepEqual([stop.error, stop.data.moves], [false, ["PLACE_STOP"]], JSON.stringify(stop.data));
    const close = await blind.tool("preview_close", { coin: "BTC", share: 0.5 });
    assert.deepEqual([close.error, close.data.moves], [false, ["CLOSE"]], JSON.stringify(close.data));
    /* Signed and sent: the close is built again on the account now, the stream still silent. */
    const done = await blind.tool("execute_preview", { previewId: close.data.previewId });
    assert.equal(done.error, false, JSON.stringify(done.data));
    assert.equal(blind.venue.sent.at(-1).action.orders[0].r, true);
  }
  /* A history under the limit with the stream unread: complete, each TWAP counted whole. */
  const short = await setup({ holder: long(0.02, { twaps: ended.slice(0, 1_999) }), twapStates: async () => null });
  assert.equal((await short.tool("preview_close", { coin: "BTC" })).error, false);
  assert.deepEqual([(await short.tool("get_watch")).data.twapsComplete], [true]);
});

test("not every TWAP read: the one move that takes cover off — the watch's own stop — waits (TWAPS_UNREAD); with the stream it goes", async () => {
  const ended = Array.from({ length: 2_000 }, (_, i) => twap("ETH", 1_000 + i, { sz: 1, status: "finished", executed: 1 }));
  for (const [twapStates, code] of [[async () => null, "TWAPS_UNREAD"], [streamOf([]), null]]) {
    const t = await setup({ holder: long(0.02, { twaps: ended }), twapStates });
    const id = watchIdOf(t.mandate);
    /* The watch's own stop on the long, and the person's sell of 0.02 at +10 % without «Reduce Only» past it. */
    t.venue.accounts[OWNER].orders[""] = [
      order("BTC", 201, { side: "A", limitPx: Math.round(BTC * 0.873), sz: 0.02, triggerPx: Math.round(BTC * 0.97), orderType: "Stop Market", reduceOnly: true, cloid: watchCloid(id, 7) }),
      order("BTC", 202, { side: "A", limitPx: Math.round(BTC * 1.1), sz: 0.02 }),
    ];
    const said = await t.tool("preview_cancel_own_stop", { coin: "BTC", oid: 201 });
    assert.equal(said.data.refused?.code ?? null, code, JSON.stringify(said.data));
    if (code) assert.equal(said.data.refused.words, WATCH_REFUSALS.TWAPS_UNREAD);
    assert.equal(t.venue.sent.length, 0);
  }
});

test("the TWAP history not read — an answer that is no list, or none: a read that is not complete; every way out goes, only the watch's own stop waits — and, the stream unread too, an entry's cancel", async () => {
  for (const twaps of [{ error: "busy" }, "not a list", 42]) {
    for (const twapStates of [undefined, streamOf([])]) {
      const t = await setup({ holder: long(0.02, { twaps }), twapStates });
      const watch = await t.tool("get_watch");
      assert.equal(watch.error, false, JSON.stringify(watch.data));
      assert.deepEqual([watch.data.twapsComplete, watch.data.twapReading.history, watch.data.twapsNote], [false, false, TWAP_HISTORY_UNREAD_LINE], JSON.stringify(twaps));
      /* Close, stop and cancel an entry: they go — and are signed and sent with reduce-only. */
      const stop = await t.tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.95) });
      assert.deepEqual([stop.error, stop.data.moves], [false, ["PLACE_STOP"]], JSON.stringify(stop.data));
      const close = await t.tool("preview_close", { coin: "BTC", share: 0.5 });
      assert.deepEqual([close.error, close.data.moves], [false, ["CLOSE"]], JSON.stringify(close.data));
      const done = await t.tool("execute_preview", { previewId: close.data.previewId });
      assert.equal(done.error, false, JSON.stringify(done.data));
      assert.equal(t.venue.sent.at(-1).action.orders[0].r, true);
      /* The watch's own stop, the one move that takes cover off: it waits until every TWAP is read. */
      const id = watchIdOf(t.mandate);
      t.venue.accounts[OWNER].orders[""] = [
        order("BTC", 201, { side: "A", limitPx: Math.round(BTC * 0.873), sz: 0.02, triggerPx: Math.round(BTC * 0.97), orderType: "Stop Market", reduceOnly: true, cloid: watchCloid(id, 7) }),
        order("BTC", 202, { side: "A", limitPx: Math.round(BTC * 1.1), sz: 0.02 }),
      ];
      assert.equal((await t.tool("preview_cancel_own_stop", { coin: "BTC", oid: 201 })).data.refused?.code, "TWAPS_UNREAD");
      /* An entry: with neither the history nor the stream read, never cancelled blind (TWAPS_BLIND); with the stream read, the rule decides as ever. */
      t.venue.accounts[OWNER].orders[""].push(order("BTC", 203, { side: "B", limitPx: Math.round(BTC * 0.98), sz: 0.005 }));
      const entry = await t.tool("preview_cancel_entry", { coin: "BTC", oid: 203 });
      if (twapStates === undefined) assert.deepEqual([entry.error, entry.data.refused?.code], [true, "TWAPS_BLIND"], JSON.stringify(entry.data));
      else assert.notEqual(entry.data.refused?.code, "TWAPS_BLIND", JSON.stringify(entry.data));
    }
  }
});

test("a way out waits for no stream: the kept list stands in, a new one is asked for beside it; with none kept, a moment at most", async () => {
  const ended = Array.from({ length: 2_000 }, (_, i) => twap("ETH", 1_000 + i, { sz: 1, status: "finished", executed: 1 }));
  const lost = twap("BTC", 61, { sz: 0.02, executed: 0.004 });
  /* The stream answers once, then never again — a socket that hangs to its own timeout. */
  let calls = 0;
  const hangs = async (user, dexes) => (++calls === 1 ? dexes.map((dex) => twapFrame(user, dex, dex === "" ? [lost] : [])) : new Promise(() => {}));
  const t = await setup({ holder: long(0.02, { twaps: ended }), twapStates: hangs });
  const first = (await t.tool("get_watch")).data;
  assert.deepEqual([first.twapsRead, first.twaps.map((x) => x.twapId)], [true, [61]]);
  /* The close reads the account now and takes the kept list: it goes and names the TWAP the list holds — at once. */
  const started = Date.now();
  const close = await t.tool("preview_close", { coin: "BTC" });
  const took = Date.now() - started;
  assert.deepEqual(goesPast(close), ["twap 61"]);
  assert.ok(took < QUICK_STREAM_MS / 2, `the close waited ${took} ms`);
  assert.equal(calls, 2, "a new list was asked for beside it");
  /* Past the kept list's time it no longer stands in: the close goes on what was read, never later than a moment. */
  t.tick(TWAP_KEPT_MS + 1);
  const late = Date.now();
  const after = await t.tool("preview_close", { coin: "BTC" });
  assert.equal(after.error, false, JSON.stringify(after.data));
  assert.ok(Date.now() - late < QUICK_STREAM_MS + 500, "a moment at most");
  /* A fresh session with nothing kept and a stream that hangs: the first way out waits a moment, not the socket's 5 s. */
  const cold = await setup({ holder: long(0.02, { twaps: ended }), twapStates: () => new Promise(() => {}) });
  const t0 = Date.now();
  const coldClose = await cold.tool("preview_close", { coin: "BTC" });
  const waited = Date.now() - t0;
  assert.equal(coldClose.error, false, JSON.stringify(coldClose.data));
  assert.ok(waited >= QUICK_STREAM_MS - 50 && waited < QUICK_STREAM_MS + 500, `waited ${waited} ms`);
});

test("the stream alone never hides a TWAP: one the history ends and the stream still lists counts, one on another market does not", async () => {
  const buy = order("BTC", 191, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.01 });
  /* The two reads are a moment apart: the history already says «finished», the stream still lists it — it counts. */
  const both = await setup({ holder: long(0.02, { orders: { "": [buy] }, twaps: [twap("BTC", 71, { sz: 0.02, status: "finished", executed: 0.02 })] }), twapStates: streamOf([twap("BTC", 71, { sz: 0.02, executed: 0.019 })]) });
  assert.deepEqual(goesPast(await both.tool("preview_close", { coin: "BTC" })), ["twap 71"]);
  assert.deepEqual((await both.tool("get_watch")).data.twaps.map((t) => [t.twapId, t.left, t.sent]), [[71, 0.001, "live"]]);
  /* The stream lists nothing and the history ends it: the moves go. A TWAP of a market outside the mandate is not read. */
  const none = await setup({ holder: long(0.02, { orders: { "": [buy] }, twaps: [twap("BTC", 72, { sz: 0.02, status: "terminated" })] }), twapStates: streamOf([twap("SOL", 73, { sz: 5 })]) });
  assert.equal((await none.tool("preview_close", { coin: "BTC" })).error, false);
  assert.deepEqual((await none.tool("get_watch")).data.twaps, []);
});

test("nothing held, the person's buy and a TWAP of theirs selling: the buy is not cancelled, by its oid or without one — and the TWAP never", async () => {
  const flat = (twaps) => ({ dexes: { "": state(5_000, 3_000, []) }, orders: { "": [order("BTC", 161, { side: "B", limitPx: Math.round(BTC * 0.97), sz: 0.01 })] }, twaps });
  const { tool, venue } = await setup({ holder: flat([twap("BTC", 32, { sz: 0.01 })]) });
  assert.equal((await tool("preview_cancel_entry", { coin: "BTC", oid: 161 })).data.refused?.code, "CANCEL_ALL");
  assert.match(String((await tool("preview_cancel_entry", { coin: "BTC" })).data), /CANCEL_ALL: With nothing held/);
  const seen = await tool("get_watch");
  assert.deepEqual(seen.data.entries.map((e) => [e.oid, e.cancellable, e.alone]), [[161, false, false]]);
  assert.deepEqual(seen.data.mayOpen.map((m) => [m.oids, m.twaps.map((t) => t.twapId), m.code]), [[[161], [32], "CANCEL_ALL"]]);
  assert.equal(venue.sent.length, 0);
  /* Without the TWAP the buy goes, as before. */
  const alone = await setup({ holder: flat([]) });
  assert.equal((await alone.tool("preview_cancel_entry", { coin: "BTC", oid: 161 })).error, false);
});

test("get_watch's own stops are the ones preview_cancel_own_stop without an oid cancels: only against a held position, while the person's order could open past it", async () => {
  const ownStop = (watchId, oid, side, px) => order("BTC", oid, { side, limitPx: Math.round(px * (side === "A" ? 0.9 : 1.1)), sz: 0.02, triggerPx: Math.round(px), orderType: "Stop Market", reduceOnly: true, cloid: watchCloid(watchId, 700 + oid) });
  const cases = [
    /* Case C2 — nothing held: its stop left from a long, the person's buy at −3 % and sell-stop at −5 %. It stays. */
    ["nothing held", (id) => ({ dexes: { "": state(5_000, 3_000, []) }, orders: { "": [ownStop(id, 173, "A", BTC * 0.96), order("BTC", 174, { side: "B", limitPx: Math.round(BTC * 0.97), sz: 0.01 }), order("BTC", 175, { side: "A", limitPx: Math.round(BTC * 0.855), sz: 0.01, triggerPx: Math.round(BTC * 0.95), orderType: "Stop Market" })] } }), []],
    /* Case C1' — the long turned short: its sell stop from the long on the short's own side, the person's buy without
       «Reduce Only». It stays. */
    ["on the position's own side", (id) => long(-0.02, { orders: { "": [ownStop(id, 176, "A", BTC * 0.97), order("BTC", 177, { side: "B", limitPx: Math.round(BTC * 0.99), sz: 0.04 })] } }), []],
    /* A long, its own stop at −3 % and the person's sell at +10 % without «Reduce Only»: it goes. */
    ["against the long", (id) => long(0.02, { orders: { "": [ownStop(id, 171, "A", BTC * 0.97), order("BTC", 172, { side: "A", limitPx: Math.round(BTC * 1.1), sz: 0.02 })] } }), [171]],
  ];
  for (const [said, holderOf, goes] of cases) {
    const { tool, venue, mandate } = await setup({ holder: long(0.02) });
    const holder = holderOf(watchIdOf(mandate));
    Object.assign(venue.accounts[OWNER], { dexes: holder.dexes, orders: holder.orders });
    /* get_watch before the move, then the move itself: the same stops. */
    const seen = await tool("get_watch");
    assert.equal(seen.error, false, JSON.stringify(seen.data));
    const back = await tool("preview_cancel_own_stop", { coin: "BTC" });
    let cancelled = [];
    if (!back.error) {
      await tool("execute_preview", { previewId: back.data.previewId });
      cancelled = venue.sent.at(-1).action.cancels.map((c) => c.o);
    } else assert.match(String(back.data), /STOP_REMOVE/, said);
    assert.deepEqual(cancelled, goes, said);
    assert.equal(seen.data.ownStops?.length, 1, said);
    assert.deepEqual(seen.data.ownStops.filter((s) => s.cancellable).map((s) => s.oid), cancelled, said);
  }
});

test("get_watch reads the rule as the gate does — on the account a move leaves: the person's one stop that could open is listed, and moving it closer, which leaves none, goes", async () => {
  /* The exit ticked «Reduce Only»; the person's Stop Market at −5 % is the one order left that could open a short. */
  const { tool } = await setup({ holder: unticked({ ticked: [52] }) });
  const seen = await tool("get_watch");
  assert.deepEqual(seen.data.mayOpen, [{ coin: "BTC", oids: [51], code: "MAY_OPEN", words: WATCH_REFUSALS.MAY_OPEN }]);
  /* The same words as the gate's refusal of a cancel that leaves it; a stop goes past it and names it. */
  assert.match(seen.data.mayOpen[0].words, /^No entry is cancelled while an order of the person’s/);
  const stop = await tool("preview_place_stop", { coin: "BTC", trigger: Math.round(BTC * 0.96) });
  assert.deepEqual(goesPast(stop), [51]);
  assert.equal((await tool("preview_tighten_stop", { coin: "BTC", oid: 51, trigger: Math.round(BTC * 0.97) })).error, false);
});
