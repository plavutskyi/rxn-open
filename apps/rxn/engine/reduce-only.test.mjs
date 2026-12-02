/**
 * The night watch: the paired test of its line and the property behind it.
 *
 * 1. **Every action of the engine has a decision.** The types the trading key may sign (`AGENT_ACTION_FIELDS`), what a bot
 *    never signs (`NEVER`), the bots' own (`BOT_ACTIONS`), what only the person's wallet signs (`USER_SIGNED`), and every
 *    action an engine file builds (read from the source) — each must stand in `WATCH_TYPES`, allowed or refused. A new
 *    action in the engine without a decision there fails here.
 * 2. **Its moves, and nothing else.** The kinds allowed are four, the moves five (the fifth: its own stop cancelled), and
 *    each refusal the task names — open, add, remove a stop, loosen a stop, leverage, margin out, transfer, withdraw — is
 *    refused before signing with its code and one sentence. So is each hole earlier versions of the gate had: a stop or an exit
 *    without reduce-only cancelled as an «entry», a stop moved with a limit it never fills at, a stop on the whole position
 *    replaced by a smaller one — and the six hard cases, where a move let the person's order open the
 *    other way: refused by the rule (`MAY_OPEN`, `CANCEL_ALL`), which the same accounts with «Reduce Only»
 *    ticked let go as before.
 * 3. **Nothing it lets go adds risk, and nothing it lets go opens the other way on any market.** On generated accounts —
 *    stops with and without reduce-only, on the whole position, with limits near, far and on the wrong side of their
 *    triggers; the person's entries on either side, brackets with their legs; markets with nothing held — and generated
 *    actions of every kind, each action the signer lets go is played as the exchange would play it, every order taken as
 *    written (`literally`, this file's own): `accountRisk` no higher (but its own stop cancelled), no position larger or
 *    turned, no stop gone (but its own), moved away, made smaller or given a nearer limit, nothing filled past the close's
 *    band, nothing added that may open. Every refusal for the rule and every move let go is held to this file's own list of
 *    the person's orders that could open the other way (`opensIn`). And the account each move leaves is played on any
 *    market at all (`heldAlong`: any order, any part, in any order — every walk, jump and book among them): nothing is
 *    ever held the other way of the position, and with its own stop cancelled — only one against the position held — the
 *    account goes nowhere it could not go with it. A way out — a close, a stop placed or moved closer — goes past the
 *    person's own orders that could open the other way: after it, nothing is held the other way beyond what those
 *    orders open from a flat account, and the risk without them is no higher.
 * 4. **Before the switch.** A TWAP of the person's that runs is an order that may open, never the watch's to cancel or move;
 *    its own stop goes only against the position held, judged on the account the whole move leaves (cases C1, C1', C2).
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { cancelAction, cancelByCloidAction, modifyAction, orderWire, batchModifyAction, isolatedMarginAction, trailingStopAction, twapOrderAction, twapCancelAction } from "./actions.ts";
import { BOT_ACTIONS, NEVER } from "./allow.ts";
import { watchSign, watchSignProblem, watchedSign, WatchRefused } from "./bot-sign.ts";
import { isolatedLeverageAction } from "./market.ts";
import { revokedKey } from "./mandate.ts";
import { agentMandateTypedData } from "./agent-mandate.ts";
import {
  accountRisk,
  draftReduceOnly,
  isOwnStop,
  isWatchCancel,
  isWatchLeg,
  isWatchMovedCloid,
  isWatchStop,
  isOwnBookClose,
  isWatchCloid,
  watchCancelProblem,
  watchCancels,
  reduceOnlyMandateProblem,
  reduceOnlyTypedData,
  REDUCE_ONLY,
  WATCH_MOVES,
  WATCH_REFUSALS,
  WATCH_TAG,
  WATCH_TRUTH,
  WATCH_TYPES,
  watchCheck,
  watchCloid,
  watchFills,
  watchIdOf,
  watchEntries,
  watchJournalLine,
  watchOwnStops,
  watchStopLimit,
  watchTwapOrders,
} from "./reduce-only.ts";
import { mayOpenOrders } from "./watch-count.ts";
import { AGENT_ACTION_FIELDS, USER_SIGNED } from "./signing.ts";
import { RYNTRA_FEE_TENTHS, TRIGGER_SLIPPAGE } from "./ticket.ts";

const ROOT = dirname(fileURLToPath(import.meta.url));
const ACCOUNT = "0x1111111111111111111111111111111111111111";
const AGENT = "0x2222222222222222222222222222222222222222";
const BUILDER = "0x3333333333333333333333333333333333333333";
const NOW = Date.UTC(2026, 10, 11, 22);
const MARKETS = [
  { asset: 0, coin: "BTC" },
  { asset: 1, coin: "ETH" },
  { asset: 5, coin: "SOL" },
];
const mandate = draftReduceOnly({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, markets: ["BTC", "ETH", "SOL"], now: NOW - 60_000 });
const ID = watchIdOf(mandate);
let seq = 0;
const tag = () => watchCloid(ID, ++seq);
/** The cloid of a stop the watch moves that it did not place: marked moved (01). */
const movedTag = () => watchCloid(ID, ++seq, true);
const gateOf = (view, over = {}) => ({ enabled: true, mandate, now: NOW, markets: MARKETS, view, builder: BUILDER, venue: { network: "testnet", agent: AGENT, chainId: 421614 }, ...over });

// ---------- 1. Every action of the engine has a decision ----------

/** Fields that follow an exchange action's type — never an info request's, a feed's or a journal's. */
const ACTION_KEYS = new Set(["orders", "cancels", "oid", "modifies", "asset", "twap", "a", "signatureChainId", "hyperliquidChain", "ntli"]);

function sources(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (name.endsWith(".ts")) out.push(path);
  }
  return out;
}

/** Every action an engine file builds: an object whose `type` is followed by an action's own field. */
function builtActions() {
  const found = new Set();
  const re = /\btype:\s*"([a-z][A-Za-z0-9]*)"(?:\s+as\s+const)?\s*,\s*(\w+)\s*:/g;
  for (const file of sources(ROOT)) for (const m of readFileSync(file, "utf8").matchAll(re)) if (ACTION_KEYS.has(m[2])) found.add(m[1]);
  return found;
}

const ENGINE_ACTIONS = [...new Set([...Object.keys(AGENT_ACTION_FIELDS), ...NEVER, ...BOT_ACTIONS, ...Object.keys(USER_SIGNED), ...builtActions()])].sort();

test("every action type of the engine has the watch's decision — a new one without it fails", () => {
  const undecided = ENGINE_ACTIONS.filter((type) => !Object.hasOwn(WATCH_TYPES, type));
  assert.deepEqual(undecided, [], `decide these in WATCH_TYPES (engine/reduce-only.ts): ${undecided.join(", ")}`);
  /* The scan finds what the builders make: the ones the engine signs on the person's wallet too. */
  for (const type of ["cancel", "modify", "order", "updateLeverage", "withdraw3", "sendAsset", "approveAgent", "userSetAbstraction", "twapOrder"]) assert.ok(ENGINE_ACTIONS.includes(type), type);
});

test("the decisions: four kinds of action go (each checked move by move), everything else never", () => {
  const allowed = Object.entries(WATCH_TYPES).filter(([, d]) => d.allow).map(([t]) => t).sort();
  assert.deepEqual(allowed, ["cancel", "cancelByCloid", "modify", "order"]);
  assert.deepEqual([...WATCH_MOVES], ["CANCEL_ENTRY", "PLACE_STOP", "TIGHTEN_STOP", "CLOSE", "CANCEL_OWN_STOP"]);
  for (const type of NEVER) assert.equal(WATCH_TYPES[type].allow, false, type);
  for (const type of ["updateLeverage", "updateIsolatedMargin", "withdraw3", "withdraw", "usdSend", "sendAsset", "batchModify", "trailingStop", "twapOrder"]) assert.equal(WATCH_TYPES[type].allow, false, type);
});

test("every refusal is a code and one sentence a person reads", () => {
  const all = [...Object.values(WATCH_TYPES).map((d) => d.words), ...Object.values(WATCH_REFUSALS)];
  for (const words of all) {
    assert.ok(words.length > 10 && words.length <= 140, words);
    assert.ok(!words.includes("\n"), words);
    assert.match(words, /[.)]$/, words);
    assert.equal((words.match(/\. [A-Z]/g) ?? []).length, 0, `one sentence: ${words}`);
  }
  assert.ok(WATCH_TRUTH.includes("RXN holds this line, not the exchange"));
});

test("an action no decision names is refused as unknown", () => {
  const view = { positions: [], orders: [] };
  for (const action of [{ type: "somethingNew" }, { type: 7 }, null, {}]) assert.equal(watchCheck(action, gateOf(view)).code, "UNKNOWN");
});

// ---------- 2. The four moves and the refusals the task names ----------

/** A long of 2 BTC at a mark of 100 000, a stop at 95 000 (the watch's), an entry to add at 98 000, the person's TP. */
function longBtc() {
  return {
    positions: [{ coin: "BTC", coins: 2, mark: 100_000 }],
    orders: [
      { oid: 11, cloid: watchCloid(ID, 900), coin: "BTC", isBuy: false, size: 2, limitPx: 85_000, reduceOnly: true, positionTpsl: false, trigger: { px: 95_000, tpsl: "sl", isMarket: true } },
      { oid: 12, cloid: "0x" + "ab".repeat(16), coin: "BTC", isBuy: true, size: 1, limitPx: 98_000, reduceOnly: false, positionTpsl: false, trigger: null },
      { oid: 13, cloid: null, coin: "BTC", isBuy: false, size: 2, limitPx: 120_000, reduceOnly: true, positionTpsl: false, trigger: { px: 120_000, tpsl: "tp", isMarket: true } },
      { oid: 14, cloid: null, coin: "ETH", isBuy: true, size: 3, limitPx: 3_000, reduceOnly: false, positionTpsl: false, trigger: null },
    ],
  };
}

/** A long's stop as the watch sends it: its limit Hyperliquid's own reach under the trigger. */
const stop = (px, size = 2, over = {}) => orderWire({ asset: 0, isBuy: false, price: String(watchStopLimit({ trigger: px, isBuy: false })), size: String(size), reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid: tag(), ...over });
/** The long's stop 11 moved to `px`, its limit never nearer than the 85 000 it had. */
const tighten = (px, size = 2, over = {}) => stop(px, size, { price: String(watchStopLimit({ trigger: px, isBuy: false, old: 85_000 })), ...over });
const order = (orders, grouping = "na") => ({ type: "order", orders, grouping });

test("the four moves go: cancel an entry, place a stop, tighten a stop, close reduce-only", () => {
  const view = longBtc();
  const gate = gateOf(view);
  assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 12 }, { asset: 1, oid: 14 }]), gate), { ok: true, moves: ["CANCEL_ENTRY", "CANCEL_ENTRY"] });
  assert.deepEqual(watchSign(cancelByCloidAction([{ asset: 0, cloid: "0x" + "ab".repeat(16) }]), gate), { ok: true, moves: ["CANCEL_ENTRY"] });
  assert.deepEqual(watchSign(order([stop(97_000)]), gate), { ok: true, moves: ["PLACE_STOP"] });
  assert.deepEqual(watchSign(modifyAction(11, tighten(97_500)), gate), { ok: true, moves: ["TIGHTEN_STOP"] });
  /* The same trigger, the same limit, a reduce-only stop in place of the same one: no move away. */
  assert.deepEqual(watchSign(modifyAction(11, tighten(95_000)), gate), { ok: true, moves: ["TIGHTEN_STOP"] });
  const close = (size, price, tif = "Ioc") => orderWire({ asset: 0, isBuy: false, price: String(price), size: String(size), reduceOnly: true, kind: { limit: { tif } }, cloid: tag() });
  assert.deepEqual(watchSign(order([close(1, 97_000)]), gate), { ok: true, moves: ["CLOSE"] });
  assert.deepEqual(watchSign({ ...order([close(2, 96_000)]), builder: { b: BUILDER, f: 20 } }, gate), { ok: true, moves: ["CLOSE"] });
  /* Two closes in one action: the second is checked on what the first left. */
  assert.deepEqual(watchSign(order([close(1, 97_000), close(1, 97_000)]), gate), { ok: true, moves: ["CLOSE", "CLOSE"] });
  assert.equal(watchSign(order([close(2, 97_000), close(1, 97_000)]), gate).code, "NO_POSITION");
});

test("a close rests on the book only right after Hyperliquid refused that market's close at the market for its oracle", () => {
  const view = longBtc();
  const rest = (size, price, tif = "Gtc", over = {}) => orderWire({ asset: 0, isBuy: false, price: String(price), size: String(size), reduceOnly: true, kind: { limit: { tif } }, cloid: tag(), ...over });
  const told = { ...gateOf(view), closeRefused: ["BTC"] };
  /* Not told: resting is a take-profit, as before. */
  assert.equal(watchSignProblem(order([rest(2, 100_100)]), gateOf(view))?.code, "CLOSE_RESTS");
  assert.equal(watchSignProblem(order([rest(2, 100_100)]), { ...gateOf(view), closeRefused: ["ETH"] })?.code, "CLOSE_RESTS");
  /* Told: the same close on the book, within 1 % of the mark, good till cancelled or post-only. */
  assert.deepEqual(watchSign(order([rest(2, 100_100)]), told), { ok: true, moves: ["CLOSE"] });
  assert.deepEqual(watchSign(order([rest(1, 99_100, "Alo")]), told), { ok: true, moves: ["CLOSE"] });
  /* Further off — a take-profit; larger than held, not reduce-only, untagged — as every close. */
  assert.equal(watchSignProblem(order([rest(2, 101_500)]), told)?.code, "CLOSE_REST_BAND");
  assert.equal(watchSignProblem(order([rest(2, 98_500)]), told)?.code, "CLOSE_REST_BAND");
  assert.equal(watchSignProblem(order([rest(3, 100_100)]), told)?.code, "CLOSE_SIZE");
  assert.equal(watchSignProblem(order([rest(2, 100_100, "Gtc", { reduceOnly: false })]), told)?.code, "NOT_REDUCE_ONLY");
  assert.equal(watchSignProblem(order([rest(2, 100_100, "Gtc", { cloid: null })]), told)?.code, "NO_TAG");
  /* Never one that adds: a purchase on a long. */
  assert.equal(watchSignProblem(order([rest(1, 100_100, "Gtc", { isBuy: true })]), told)?.code, "ADD");
});

test("the watch takes off its own close on the book only where Hyperliquid just refused that close — to put the same close in its place", () => {
  const own = { oid: 21, cloid: watchCloid(ID, 950), coin: "BTC", isBuy: false, size: 2, limitPx: 100_100, reduceOnly: true, positionTpsl: false, trigger: null };
  const theirs = { oid: 22, cloid: "0x" + "cd".repeat(16), coin: "BTC", isBuy: false, size: 1, limitPx: 100_200, reduceOnly: true, positionTpsl: false, trigger: null };
  const moved = { ...own, oid: 23, cloid: watchCloid(ID, 951, true) };
  const view = { ...longBtc(), orders: [...longBtc().orders, own, theirs, moved] };
  const told = { ...gateOf(view), closeRefused: ["BTC"] };
  assert.equal(isOwnBookClose(own, ID), true);
  assert.equal(isOwnBookClose(theirs, ID), false);
  assert.equal(isOwnBookClose(moved, ID), false, "one it moved for the person is theirs");
  assert.equal(isOwnBookClose(longBtc().orders[0], ID), false, "a stop is no close on the book");
  assert.deepEqual(watchSign(cancelByCloidAction([{ asset: 0, cloid: own.cloid }]), told), { ok: true, moves: ["CLOSE"] });
  /* Not told of the refusal, or told of another market: it is a close, and stays. */
  assert.equal(watchSignProblem(cancelByCloidAction([{ asset: 0, cloid: own.cloid }]), gateOf(view))?.code, "CLOSE_CANCEL");
  assert.equal(watchSignProblem(cancelByCloidAction([{ asset: 0, cloid: own.cloid }]), { ...gateOf(view), closeRefused: ["ETH"] })?.code, "CLOSE_CANCEL");
  /* The person's limit, their stop, a close of theirs it moved: never, told or not. */
  assert.equal(watchSignProblem(cancelByCloidAction([{ asset: 0, cloid: theirs.cloid }]), told)?.code, "CLOSE_CANCEL");
  assert.equal(watchSignProblem(cancelAction([{ asset: 0, oid: 23 }]), told)?.code, "CLOSE_CANCEL");
  assert.equal(watchSignProblem(cancelAction([{ asset: 0, oid: 13 }]), told)?.code, "CLOSE_CANCEL");
});

test("what the task names is refused before signing, with its code", () => {
  const view = longBtc();
  const gate = gateOf(view);
  const code = (action) => watchSignProblem(action, gate)?.code;
  const opening = (coin, isBuy, reduceOnly = false, tif = "Ioc") => orderWire({ asset: MARKETS.find((m) => m.coin === coin).asset, isBuy, price: coin === "BTC" ? "100500" : "150", size: "1", reduceOnly, kind: { limit: { tif } }, cloid: tag() });
  /* Opening, adding. */
  assert.equal(code(order([opening("ETH", true)])), "OPEN");
  assert.equal(code(order([opening("BTC", true)])), "ADD");
  assert.equal(code(order([opening("BTC", false)])), "NOT_REDUCE_ONLY");
  assert.equal(code(order([opening("BTC", true, true)])), "ADD");
  assert.equal(code(order([opening("SOL", false, true)])), "NO_POSITION");
  /* Removing a stop, cancelling the person's take-profit. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 11 }])), "STOP_REMOVE");
  assert.equal(code(cancelByCloidAction([{ asset: 0, cloid: watchCloid(ID, 900) }])), "STOP_REMOVE");
  assert.equal(code(cancelAction([{ asset: 0, oid: 13 }])), "CLOSE_CANCEL");
  assert.equal(code(cancelAction([{ asset: 0, oid: 12 }, { asset: 0, oid: 11 }])), "STOP_REMOVE");
  assert.equal(code(cancelAction([{ asset: 0, oid: 999 }])), "UNKNOWN_ORDER");
  /* Moving a stop away, smaller, into another kind; changing an entry or a take-profit. */
  assert.equal(code(modifyAction(11, tighten(94_000))), "STOP_LOOSER");
  assert.equal(code(modifyAction(11, tighten(97_000, 1))), "STOP_SMALLER");
  assert.equal(code(modifyAction(11, orderWire({ asset: 0, isBuy: false, price: "97000", size: "2", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "97000", tpsl: "tp" } }, cloid: tag() }))), "STOP_KIND");
  assert.equal(code(modifyAction(11, stop(97_000, 2, { kind: { trigger: { isMarket: false, triggerPx: "97000", tpsl: "sl" } } }))), "STOP_LIMIT");
  assert.equal(code(modifyAction(11, stop(97_000, 2, { reduceOnly: false }))), "NOT_REDUCE_ONLY");
  assert.equal(code(modifyAction(11, stop(97_000, 2, { cloid: null }))), "NO_TAG");
  assert.equal(code(modifyAction(12, stop(97_000))), "MODIFY_ENTRY");
  assert.equal(code(modifyAction(13, stop(97_000))), "MODIFY_OTHER");
  /* Stops and closes it may not place. */
  assert.equal(code(order([stop(97_000, 2, { kind: { trigger: { isMarket: true, triggerPx: "110000", tpsl: "tp" } } })])), "TAKE_PROFIT");
  assert.equal(code(order([stop(97_000, 2, { kind: { trigger: { isMarket: false, triggerPx: "97000", tpsl: "sl" } } })])), "STOP_LIMIT");
  assert.equal(code(order([stop(97_000, 2, { cloid: null })])), "NO_TAG");
  assert.equal(code(order([stop(97_000, 2, { cloid: watchCloid("0x" + "0".repeat(16), 1) })])), "NO_TAG");
  assert.equal(code(order([stop(97_000)], "normalTpsl")), "GROUPING");
  /* Grouped on the whole position, a stop could take the place of the person's own position stop. */
  assert.equal(code(order([stop(97_000)], "positionTpsl")), "GROUPING");
  assert.equal(code({ ...order([stop(97_000)]), builder: { b: AGENT, f: 20 } }), "BUILDER");
  assert.equal(code(order([opening("BTC", false, true, "Gtc")])), "CLOSE_RESTS");
  assert.equal(code(order([orderWire({ asset: 0, isBuy: false, price: "90000", size: "1", reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: tag() })])), "CLOSE_BAND");
  assert.equal(code(order([orderWire({ asset: 7, isBuy: false, price: "90000", size: "1", reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: tag() })])), "UNKNOWN_MARKET");
  /* Leverage, margin, money. */
  assert.equal(code(isolatedLeverageAction(0, 10)), "LEVERAGE");
  assert.equal(code(isolatedLeverageAction(0, 1)), "LEVERAGE");
  assert.equal(code({ ...isolatedMarginAction(0, 5), ntli: -5_000_000 }), "MARGIN");
  assert.equal(code(isolatedMarginAction(0, 5)), "MARGIN");
  assert.equal(code({ type: "usdSend", hyperliquidChain: "Testnet", destination: AGENT, amount: "1", time: NOW }), "TRANSFER");
  assert.equal(code({ type: "sendAsset" }), "TRANSFER");
  assert.equal(code({ type: "withdraw3", hyperliquidChain: "Testnet", destination: AGENT, amount: "1", time: NOW }), "WITHDRAW");
  assert.equal(code({ type: "approveAgent" }), "ACCOUNT");
  assert.equal(code(batchModifyAction([{ oid: 11, order: stop(97_000) }])), "BATCH");
  assert.equal(code(trailingStopAction({ asset: 0, isBuy: false, size: "2", reduceOnly: true, retracement: { pct: "1" }, activationPx: null })), "TRAILING");
  assert.equal(code(twapOrderAction({ asset: 0, isBuy: false, size: "2", reduceOnly: true, minutes: 5, randomize: false })), "TWAP");
  assert.equal(code(twapCancelAction(0, 3)), "TWAP");
  assert.equal(code({ type: "scheduleCancel", time: NOW + 60_000 }), "SCHEDULE");
});

test("a market outside the mandate, the switch off, an ended or revoked mandate, another key: nothing goes", () => {
  const view = longBtc();
  const narrow = draftReduceOnly({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, markets: ["ETH"], now: NOW - 60_000 });
  assert.equal(watchCheck(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { mandate: narrow })).code, "MARKET");
  assert.equal(watchCheck(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { enabled: false })).code, "OFF");
  assert.equal(watchCheck(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { now: mandate.validUntil })).code, "ENDED");
  assert.equal(watchCheck(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { revoked: new Set([revokedKey(ACCOUNT, ID)]) })).code, "REVOKED");
  assert.equal(watchCheck(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { venue: { network: "testnet", agent: BUILDER, chainId: 421614 } })).code, "AGENT");
  assert.equal(watchCheck(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { venue: { network: "mainnet", agent: AGENT, chainId: 421614 } })).code, "NETWORK");
});

test("the mandate: its own rules, its typed data with the scope signed, never read as an agent's mandate", async () => {
  assert.equal(reduceOnlyMandateProblem(mandate), null);
  assert.equal(reduceOnlyMandateProblem({ ...mandate, markets: ["*"] }).code, "MARKETS");
  assert.equal(reduceOnlyMandateProblem({ ...mandate, markets: ["abc:TSLA"] }).code, "MARKETS");
  assert.equal(reduceOnlyMandateProblem({ ...mandate, agent: ACCOUNT }).code, "ADDRESS");
  assert.equal(reduceOnlyMandateProblem({ ...mandate, validUntil: mandate.issuedAt + 31 * 86_400_000 }).code, "TIME");
  assert.equal(reduceOnlyMandateProblem({ ...mandate, kind: "budget" }).code, "KIND");
  const cut = draftReduceOnly({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, markets: ["BTC", "BTC"], now: NOW, days: 30, keyValidUntil: NOW + 86_400_000 });
  assert.equal(cut.validUntil, NOW + 86_400_000);
  assert.deepEqual(cut.markets, ["BTC"]);

  const person = privateKeyToAccount("0x" + "11".repeat(32));
  const own = draftReduceOnly({ account: person.address, agent: AGENT, network: "testnet", chainId: 421614, markets: ["BTC"], now: NOW });
  const typed = reduceOnlyTypedData(own);
  assert.equal(typed.message.scope, REDUCE_ONLY.scope);
  const signature = await person.signTypedData(typed);
  assert.equal((await recoverTypedDataAddress({ ...typed, signature })).toLowerCase(), person.address.toLowerCase());
  /* The agent's own mandate (v1, budget) signed by the same wallet is not a watch's: another primary type. */
  const budget = agentMandateTypedData({ account: person.address.toLowerCase(), agent: AGENT, network: "testnet", maxLossUsd: 50, maxLeverage: 3, markets: ["BTC"], validUntil: own.validUntil, issuedAt: own.issuedAt, chainId: 421614 });
  const budgetSignature = await person.signTypedData(budget);
  assert.notEqual((await recoverTypedDataAddress({ ...typed, signature: budgetSignature })).toLowerCase(), person.address.toLowerCase());
});

test("its own tag on every order: seen in the fills and in the journal", () => {
  const c = watchCloid(ID, 7);
  assert.ok(c.startsWith(`0x${WATCH_TAG}`) && c.length === 34);
  assert.ok(isWatchCloid(c, ID) && isWatchCloid(c) && !isWatchCloid(c, "0x" + "0".repeat(16)));
  assert.ok(!isWatchCloid("0x72786e70" + "0".repeat(24)));
  assert.equal(WATCH_TAG, Buffer.from("rxnw").toString("hex"));
  assert.throws(() => watchCloid(ID, 0));
  const fills = [{ cloid: c, sz: 1 }, { cloid: null, sz: 2 }, { cloid: "0x" + "ab".repeat(16), sz: 3 }];
  assert.deepEqual(watchFills(fills, ID), [fills[0]]);
  const view = longBtc();
  const line = watchJournalLine({ at: NOW, mandate, coin: "BTC", plan: "Tighten BTC stop to 97 000", check: watchCheck(modifyAction(11, tighten(97_000)), gateOf(view)), cloid: c });
  assert.deepEqual({ fact: line.fact, moves: line.moves, watchId: line.watchId }, { fact: "signed", moves: ["TIGHTEN_STOP"], watchId: ID });
  const refused = watchJournalLine({ at: NOW, mandate, coin: "BTC", plan: "Move BTC stop to 90 000", check: watchCheck(modifyAction(11, tighten(90_000)), gateOf(view)) });
  assert.deepEqual({ fact: refused.fact, code: refused.code }, { fact: "refused", code: "STOP_LOOSER" });
});

test("the signing call: checked fresh before the key, refused throws and signs nothing", async () => {
  let signed = 0;
  const sign = async () => ((signed += 1), { nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } });
  const seen = [];
  const watched = watchedSign(sign, () => gateOf(longBtc()), { refused: (r) => seen.push(r.code), told: (c) => seen.push(c.moves.join()) });
  await watched(cancelAction([{ asset: 0, oid: 12 }]), null);
  await assert.rejects(watched(isolatedLeverageAction(0, 20), null), (e) => e instanceof WatchRefused && e.refusal.code === "LEVERAGE");
  await assert.rejects(watchedSign(sign, () => null)(cancelAction([{ asset: 0, oid: 12 }]), null), (e) => e instanceof WatchRefused && e.refusal.code === "OFF");
  assert.equal(signed, 1);
  assert.deepEqual(seen, ["CANCEL_ENTRY", "LEVERAGE"]);
});

// ---------- 2b. The gate's holes: each refused before signing ----------

const o = (oid, over) => ({ oid, cloid: null, coin: "BTC", isBuy: false, size: 1, limitPx: 85_500, reduceOnly: false, positionTpsl: false, trigger: null, ...over });

/**
 * A long of 1 BTC at 100 000 and a short of 10 ETH at 3 000 as Hyperliquid's own page leaves them when «Reduce Only» is
 * not ticked: a Stop Market, a limit exit, a take-profit, a stop-limit — none of them reduce-only — and a position stop on
 * the whole position (size 0). Beside them, what would open or add: a buy that adds to the long, a sell that adds to the
 * short, and on SOL, where nothing is held, a stop that would open a short.
 */
function unticked() {
  return {
    positions: [{ coin: "BTC", coins: 1, mark: 100_000 }, { coin: "ETH", coins: -10, mark: 3_000 }, { coin: "SOL", coins: 0, mark: 150 }],
    orders: [
      o(31, { trigger: { px: 95_000, tpsl: "sl", isMarket: true } }),
      o(32, { limitPx: 110_000 }),
      o(33, { size: 0, reduceOnly: true, positionTpsl: true, trigger: { px: 94_000, tpsl: "sl", isMarket: true } }),
      o(34, { limitPx: 108_000, trigger: { px: 120_000, tpsl: "tp", isMarket: true } }),
      o(35, { size: 0.5, limitPx: 95_500, trigger: { px: 96_000, tpsl: "sl", isMarket: false } }),
      o(36, { isBuy: true, size: 0.5, limitPx: 98_000, cloid: "0x" + "cd".repeat(16) }),
      o(37, { coin: "ETH", isBuy: true, size: 10, limitPx: 3_465, trigger: { px: 3_150, tpsl: "sl", isMarket: true } }),
      o(38, { coin: "ETH", size: 2, limitPx: 3_100 }),
      o(39, { coin: "SOL", size: 3, limitPx: 130.5, trigger: { px: 145, tpsl: "sl", isMarket: true } }),
    ],
  };
}

test("hole 1: no order against a held position is cancelled as an entry — whatever its reduce-only flag, sized or on the whole position", () => {
  const view = unticked();
  const code = (action) => watchSignProblem(action, gateOf(view))?.code ?? "ok";
  /* The long's stop without reduce-only, its stop-limit, its stop on the whole position, the short's stop: never. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 31 }])), "STOP_REMOVE");
  assert.equal(code(cancelAction([{ asset: 0, oid: 35 }])), "STOP_REMOVE");
  assert.equal(code(cancelAction([{ asset: 0, oid: 33 }])), "STOP_REMOVE");
  assert.equal(code(cancelAction([{ asset: 1, oid: 37 }])), "STOP_REMOVE");
  /* The limit exit and the take-profit without reduce-only: they close the position, so they stay. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 32 }])), "CLOSE_CANCEL");
  assert.equal(code(cancelAction([{ asset: 0, oid: 34 }])), "CLOSE_CANCEL");
  /* An entry beside a stop in one action: the stop refuses the whole action. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 36 }, { asset: 0, oid: 31 }])), "STOP_REMOVE");
  /* What opens goes — the stop on a market with nothing held opens, so it is an entry, and the only one there. */
  assert.deepEqual(watchSign(cancelAction([{ asset: 5, oid: 39 }]), gateOf(view)), { ok: true, moves: ["CANCEL_ENTRY"] });
  /* The orders that add are entries too — but beside them the long's exits and the short's stop are not reduce-only and
     could open the other way: while they rest the watch cancels nothing there. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 36 }])), "MAY_OPEN");
  assert.equal(code(cancelByCloidAction([{ asset: 0, cloid: "0x" + "cd".repeat(16) }])), "MAY_OPEN");
  assert.equal(code(cancelAction([{ asset: 1, oid: 38 }, { asset: 5, oid: 39 }])), "MAY_OPEN");
  /* What a tool offers to cancel is the engine's list of entries, the stops among the orders are its stops. */
  assert.deepEqual(watchEntries(view).map((x) => x.oid), [36, 38, 39]);
  assert.deepEqual(watchCancels(view).map((x) => x.oid), [39]);
  assert.deepEqual(view.orders.filter((x) => isWatchStop(view, x)).map((x) => x.oid), [31, 33, 35, 37]);
  /* A stop without reduce-only is a stop in the risk sum: without it, the long alone at the mark. */
  const lone = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(31, { trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] };
  assert.equal(accountRisk(lone), 5_000);
  assert.equal(accountRisk({ ...lone, orders: [] }), 100_000);
});

test("hole 2: a stop is moved only with a limit it fills at, and a stop on the whole position is never replaced by a smaller one", () => {
  /* A long of 1 BTC at 100 000, its stop at 95 000 at the market (limit 85 500), and a stop on the whole position (size 0). */
  const view = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(41, { reduceOnly: true, trigger: { px: 95_000, tpsl: "sl", isMarket: true } }), o(42, { size: 0, reduceOnly: true, positionTpsl: true, trigger: { px: 94_000, tpsl: "sl", isMarket: true } })] };
  const code = (action) => watchSignProblem(action, gateOf(view))?.code ?? "ok";
  const move = (oid, px, price, size = "1") => modifyAction(oid, orderWire({ asset: 0, isBuy: false, price: String(price), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid: movedTag() }));
  /* 95 000 → 95 001 with a limit of 10 000 000: a sell that waits for 10 000 000 never fills — the stop is gone. */
  assert.equal(code(move(41, 95_001, 10_000_000)), "STOP_REACH");
  /* Its limit at its trigger, or nearer than the 85 500 it had: a fast market leaves it standing past its price. */
  assert.equal(code(move(41, 96_000, 96_000)), "STOP_REACH");
  assert.equal(code(move(41, 96_000, 86_400)), "STOP_REACH");
  /* Its limit kept, or the watch's own: it fills wherever the old one did. */
  assert.equal(code(move(41, 96_000, 85_500)), "ok");
  assert.equal(code(move(41, 96_000, watchStopLimit({ trigger: 96_000, isBuy: false, old: 85_500 }))), "ok");
  assert.equal(watchStopLimit({ trigger: 96_000, isBuy: false, old: 85_500 }), 85_500);
  /* Past the price it would fire at once: a close past the close's band. */
  assert.equal(code(move(41, 100_000, 85_500)), "STOP_FIRES");
  /* The stop on the whole position (size 0): never by a smaller one, and never by a sized one at all. */
  assert.equal(code(move(42, 95_000, 85_500, "0.001")), "STOP_SMALLER");
  assert.equal(code(move(42, 95_000, 85_500, "1")), "STOP_SMALLER");
  assert.equal(code(move(42, 95_000, 85_500, "0")), "SHAPE");
  /* A closer stop beside it goes. */
  assert.deepEqual(watchSign(order([stop(96_000, 1)]), gateOf(view)), { ok: true, moves: ["PLACE_STOP"] });
  /* A short's stop: its limit above its trigger, never lower than before. */
  const short = { positions: [{ coin: "BTC", coins: -1, mark: 100_000 }], orders: [o(43, { isBuy: true, reduceOnly: true, limitPx: 115_500, trigger: { px: 105_000, tpsl: "sl", isMarket: true } })] };
  const moveShort = (px, price) => modifyAction(43, orderWire({ asset: 0, isBuy: true, price: String(price), size: "1", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid: movedTag() }));
  assert.equal(watchSignProblem(moveShort(104_999, 1), gateOf(short))?.code, "STOP_REACH");
  assert.equal(watchSignProblem(moveShort(104_000, 109_200), gateOf(short))?.code, "STOP_REACH");
  assert.equal(watchSignProblem(moveShort(104_000, watchStopLimit({ trigger: 104_000, isBuy: true, old: 115_500 })), gateOf(short)), null);
  assert.equal(watchSignProblem(moveShort(99_000, 115_500), gateOf(short))?.code, "STOP_FIRES");
});

test("a stop the watch places fills when it fires and is under the price; a close is no larger than the position and turns nothing", () => {
  const view = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [] };
  const code = (action, v = view) => watchSignProblem(action, gateOf(v))?.code ?? "ok";
  const place = (px, price) => order([orderWire({ asset: 0, isBuy: false, price: String(price), size: "1", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid: tag() })]);
  assert.equal(code(place(97_000, 87_300)), "ok");
  assert.equal(code(place(97_000, 92_150)), "ok");
  assert.equal(code(place(97_000, 97_000)), "STOP_REACH");
  assert.equal(code(place(97_000, 120_000)), "STOP_REACH");
  assert.equal(code(place(97_000, 48_500)), "STOP_REACH");
  /* A «stop» over the price is a market sell now, 10 % past the mark: refused, the close has its band. */
  assert.equal(code(place(100_500, 90_450)), "STOP_FIRES");
  assert.equal(code(place(97_000, 87_300), { positions: [{ coin: "BTC", coins: 1, mark: null }], orders: [] }), "MARK_UNREAD");
  const close = (size, price = 99_000) => order([orderWire({ asset: 0, isBuy: false, price: String(price), size: String(size), reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: tag() })]);
  assert.equal(code(close(1)), "ok");
  assert.equal(code(close(1.5)), "CLOSE_SIZE");
  /* The person's limit exit of 1 without reduce-only: a close still goes — a way out is never refused; what the person's
     own order could open past it is theirs, and the watch's reading names it (`mayOpen`). */
  const exit = { ...view, orders: [o(51, { limitPx: 110_000 })] };
  assert.equal(code(close(0.5), exit), "ok");
  assert.equal(code(close(1), exit), "ok");
  /* Reduce-only, it stays a close: the watch closes under it. */
  assert.equal(code(close(0.5), { ...view, orders: [o(51, { limitPx: 110_000, reduceOnly: true })] }), "ok");
});

// ---------- 2c. The rule — while the person's order could open the other way, no move but its own stop cancelled ----------

/** A long's stop at `px` as the watch sends it, its limit Hyperliquid's own reach unless given. */
const longStop = (px, size = "1", price = watchStopLimit({ trigger: px, isBuy: false })) => orderWire({ asset: 0, isBuy: false, price: String(price), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid: tag() });
const longClose = (size, price) => orderWire({ asset: 0, isBuy: false, price: String(price), size: String(size), reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: tag() });
/** A long's stop moved: a stop the watch did not place carries the mark of a moved one (`MOVED_TAG`) unless given. */
const moveLong = (oid, px, price, size = "1", cloid = movedTag()) => modifyAction(oid, orderWire({ asset: 0, isBuy: false, price: String(price), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid }));
/** A short's stop of the watch's, at the market, its limit Hyperliquid's own reach over the trigger. */
const shortStop = (px, size = "1") => orderWire({ asset: 0, isBuy: true, price: String(watchStopLimit({ trigger: px, isBuy: true })), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid: tag() });
const moveShort = (oid, px, price, size = "1", cloid = movedTag()) => modifyAction(oid, orderWire({ asset: 0, isBuy: true, price: String(price), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: String(px), tpsl: "sl" } }, cloid }));
const shortClose = (size = "1", price = 101_000) => orderWire({ asset: 0, isBuy: true, price: String(price), size, reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: tag() });
const heldAt = (view, coins) => ({ ...view, positions: [{ ...view.positions[0], coins }] });
const say = (action, v) => watchSignProblem(action, gateOf(v))?.code ?? "ok";
/** The account with these orders of the person's ticked «Reduce Only». */
const ticked = (v, ...oids) => ({ ...v, orders: v.orders.map((x) => (oids.includes(x.oid) ? { ...x, reduceOnly: true } : x)) });

/**
 * Any market at all — this file's own, a superset of every walk, jump and book: every order of an account on a market,
 * listed or riding on an entry, may fill any part of what is left of it, at any moment, in any order, whatever the mark
 * and whatever its entry did. A fill that is not reduce-only moves what is held by its whole part; a reduce-only one takes
 * it toward zero and no further; one on the whole position (Hyperliquid's position TP/SL, whatever size it shows) to zero.
 * `fills` — `[oid, part of what is left]`; an order the account has not got fills nothing. Returns what is held after each.
 */
function heldAlong(view, coin, fills) {
  const orders = [];
  for (const x of view.orders.filter((y) => y.coin === coin)) for (const y of [x, ...(x.legs ?? [])]) if (!orders.some((z) => z.oid === y.oid)) orders.push(y);
  const left = new Map(orders.map((x) => [x.oid, x.size]));
  let held = view.positions.find((p) => p.coin === coin)?.coins ?? 0;
  const path = [held];
  for (const [oid, part] of fills) {
    const x = orders.find((y) => y.oid === oid);
    if (x) {
      const q = left.get(oid) * part;
      left.set(oid, left.get(oid) - q);
      if (x.positionTpsl) held = held !== 0 && x.isBuy === held < 0 ? 0 : held;
      else if (x.reduceOnly) held = held > 0 && !x.isBuy ? held - Math.min(q, held) : held < 0 && x.isBuy ? held + Math.min(q, -held) : held;
      else held += x.isBuy ? q : -q;
    }
    path.push(held);
  }
  return path;
}

/** `n` random fills of the orders of both accounts on a market: any order, any part, any order of fills. */
function randomFills(r, views, coin, n) {
  const oids = [...new Set(views.flatMap((v) => v.orders.filter((x) => x.coin === coin).flatMap((x) => [x.oid, ...(x.legs ?? []).map((l) => l.oid)])))];
  if (oids.length === 0) return [];
  return Array.from({ length: n }, () => [oids[Math.floor(r() * oids.length)], [1, 1, 0.5, 0.25, r()][Math.floor(r() * 5)]]);
}

/** The person's orders that could open the other way — this file's own list: not reduce-only, not on the whole position, on the side against `long` (null: either side), listed or a leg. */
const opensIn = (v, coin, long) => v.orders.filter((x) => x.coin === coin).flatMap((x) => [x, ...(x.legs ?? [])]).filter((x) => !x.reduceOnly && !(x.positionTpsl && !(x.size > 0)) && (long === null || x.isBuy !== long));
const sideIn = (v, coin) => {
  const held = v.positions.find((p) => p.coin === coin)?.coins ?? 0;
  return held === 0 ? null : held > 0;
};

/**
 * Case 5.1, scaled (`k`: 1 — a long of 2; 0.5 — a long of 1) and mirrored (`long: false` — a short at
 * the same distances above the mark): the person's buy of k at 97 000 and their stop of 3k at 95 000 without reduce-only,
 * sized for the long and the buy; `ro` — a reduce-only stop of k at 85 000 of theirs, which the watch moves.
 */
function blockerOne({ k = 1, long = true, ro = false } = {}) {
  const px = (x) => (long ? x : 200_000 - x);
  const orders = [o(1, { isBuy: long, size: k, limitPx: px(97_000) }), o(2, { isBuy: !long, size: 3 * k, limitPx: px(85_500), trigger: { px: px(95_000), tpsl: "sl", isMarket: true } })];
  if (ro) orders.push(o(3, { isBuy: !long, size: k, reduceOnly: true, limitPx: px(76_500), trigger: { px: px(85_000), tpsl: "sl", isMarket: true } }));
  return { positions: [{ coin: "BTC", coins: (long ? 2 : -2) * k, mark: 100_000 }], orders };
}

/** Case 5.2: a long of 2, the person's buy of 1 at 97 000, their stop of 2 at 90 000 without reduce-only. */
const blockerTwo = () => ({ positions: [{ coin: "BTC", coins: 2, mark: 100_000 }], orders: [o(1, { isBuy: true, limitPx: 97_000 }), o(2, { size: 2, limitPx: 81_000, trigger: { px: 90_000, tpsl: "sl", isMarket: true } })] });

/** Case 5.3: nothing held, the person's buy of 1 at 97 000 and their sell-stop of 1 at 95 000 (with nothing held, Hyperliquid takes no reduce-only). */
const blockerThree = (positions = [{ coin: "BTC", coins: 0, mark: 100_000 }]) => ({ positions, orders: [o(1, { isBuy: true, limitPx: 97_000 }), o(2, { limitPx: 85_500, trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] });

/** Case 6.1: a long of 1; the person's Stop Market sell of 1 at 99 000 without reduce-only (`at`), and a reduce-only stop of 1 at 90 000 (`own` — the watch's). */
const roundSixOne = ({ at = 99_000, own = false } = {}) => ({ positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(1, { limitPx: at * 0.9, trigger: { px: at, tpsl: "sl", isMarket: true } }), o(3, { reduceOnly: true, cloid: own ? watchCloid(ID, 803) : null, limitPx: 81_000, trigger: { px: 90_000, tpsl: "sl", isMarket: true } })] });

/** Case 6.2: a long of 1; a buy of 4 at 97 000; a reduce-only Stop Market of 1.5 at 95 500 (or a reduce-only limit sell of 2 at 105 000, `limit`); a stop of 0.5 at 95 000 without reduce-only. */
const roundSixTwo = ({ limit = false } = {}) => ({
  positions: [{ coin: "BTC", coins: 1, mark: 100_000 }],
  orders: [o(11, { isBuy: true, size: 4, limitPx: 97_000 }), limit ? o(12, { size: 2, reduceOnly: true, limitPx: 105_000 }) : o(12, { size: 1.5, reduceOnly: true, limitPx: 85_950, trigger: { px: 95_500, tpsl: "sl", isMarket: true } }), o(13, { size: 0.5, limitPx: 85_500, trigger: { px: 95_000, tpsl: "sl", isMarket: true } })],
});

/** Case 6.3: nothing held; the person's sell limit of 1 at 103 000 with its legs (a reduce-only buy stop at 106 000, a take-profit at 97 000) and their sell-stop of 2 at 95 000 without reduce-only. */
function roundSixThree() {
  const sl = o(22, { isBuy: true, reduceOnly: true, limitPx: 116_600, trigger: { px: 106_000, tpsl: "sl", isMarket: true } });
  const tp = o(23, { isBuy: true, reduceOnly: true, limitPx: 106_700, trigger: { px: 97_000, tpsl: "tp", isMarket: true } });
  return { positions: [{ coin: "BTC", coins: 0, mark: 100_000 }], orders: [o(21, { limitPx: 103_000, legs: [sl, tp] }), sl, tp, o(24, { size: 2, limitPx: 85_500, trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] };
}

test("the six hard cases — a cancel refused while the person's order could open the other way, and said why; a stop, a move closer and a close go", () => {
  const words = (action, v) => watchSignProblem(action, gateOf(v))?.words;
  /* Case 5.1: before any move, down to the buy it fills, 2k → 3k, and the stop takes the 3k. Cancel the buy, place a stop
     of k at 96 000, move the person's reduce-only stop from 85 000 to 96 000: each would leave the stop of 3k to open a
     short of k on some walk. Refused, all three, long and short, at both sizes — with the rule's code and sentence. */
  for (const long of [true, false])
    for (const k of [1, 0.5]) {
      const px = (x) => (long ? x : 200_000 - x);
      const said = `${long ? "long" : "short"} ×${k}`;
      const view = blockerOne({ k, long });
      assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), view), "MAY_OPEN", said);
      assert.equal(words(cancelAction([{ asset: 0, oid: 1 }]), view), WATCH_REFUSALS.MAY_OPEN, said);
      assert.equal(isWatchCancel(view, view.orders[0]), false, said);
      assert.deepEqual(watchCancels(view), [], said);
      /* A way out goes whatever the person's own orders could open past it. */
      assert.equal(say(order([long ? longStop(px(96_000), String(k)) : shortStop(px(96_000), String(k))]), view), "ok", said);
      const moved = blockerOne({ k, long, ro: true });
      assert.equal(say(long ? moveLong(3, px(96_000), px(76_500), String(k)) : moveShort(3, px(96_000), px(76_500), String(k)), moved), "ok", said);
      assert.equal(say(order([long ? longClose(k, 99_000) : shortClose(String(k))]), view), "ok", said);
    }
  /* Case 5.2: a stop of 1 at 95 000 — the buy filled whole, in part or not at all, the stop of 2 behind it opens a short.
     A stop is a way out: it goes, under the person's stop or over it. */
  assert.equal(say(order([longStop(95_000)]), blockerTwo()), "ok");
  assert.equal(say(order([longStop(85_000)]), blockerTwo()), "ok");
  /* Case 5.3: nothing held — cancel the buy and the stop opens a naked short; cancel the stop and the buy's long is left
     without it. Each alone is refused; both at once leave nothing that could open, and go. No mark is needed. */
  for (const flat of [blockerThree(), blockerThree([])]) {
    assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), flat), "CANCEL_ALL");
    assert.equal(say(cancelAction([{ asset: 0, oid: 2 }]), flat), "CANCEL_ALL");
    assert.equal(words(cancelAction([{ asset: 0, oid: 2 }]), flat), WATCH_REFUSALS.CANCEL_ALL);
    assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 1 }, { asset: 0, oid: 2 }]), gateOf(flat)), { ok: true, moves: ["CANCEL_ENTRY", "CANCEL_ENTRY"] });
    assert.equal(isWatchCancel(flat, flat.orders[0]), false);
    assert.equal(watchCancelProblem(flat, [flat.orders[0]]), "CANCEL_ALL");
    assert.deepEqual(watchCancels(flat).map((x) => x.oid), [1, 2]);
  }
  /* Case 6.1: the person's Stop Market of 1 at 99 000 without reduce-only. A stop of the watch's at 98 900: one tick through
     both, and the watch's filling first leaves the person's to open a short of 1. Refused; and the move from 90 000 to
     96 500 under their stop at 97 000 — the person's own stop at 90 000, or the watch's. */
  assert.equal(say(order([longStop(98_900)]), roundSixOne()), "ok");
  assert.equal(say(moveLong(3, 96_500, 81_000), roundSixOne({ at: 97_000 })), "ok");
  assert.equal(say(moveLong(3, 96_500, 81_000, "1", tag()), roundSixOne({ at: 97_000, own: true })), "ok");
  /* Case 6.2: the buy of 4 filled in any part — a quarter of it, say — and the stop of 0.5 without reduce-only behind the
     reduce-only one opens a short of 0.5 once the watch's stop has taken its part. A stop, a close: refused. */
  assert.equal(say(order([longStop(96_000, "0.5")]), roundSixTwo()), "ok");
  assert.equal(say(order([longClose(0.5, 99_000)]), roundSixTwo({ limit: true })), "ok");
  /* Case 6.3: nothing held; cancel the sell limit and its legs go with it — the take-profit and the stop that, once it
     had filled, would have taken back what the person's stop of 2 opens. Refused; both of the person's entries at once go. */
  const legs = roundSixThree();
  assert.equal(say(cancelAction([{ asset: 0, oid: 21 }]), legs), "CANCEL_ALL");
  assert.equal(say(cancelAction([{ asset: 0, oid: 24 }]), legs), "CANCEL_ALL");
  assert.equal(say(cancelAction([{ asset: 0, oid: 22 }]), legs), "LEG");
  assert.equal(isWatchCancel(legs, legs.orders[0]), false);
  assert.deepEqual(watchCancels(legs).map((x) => x.oid), [21, 24]);
  assert.equal(say(cancelAction([{ asset: 0, oid: 21 }, { asset: 0, oid: 24 }]), legs), "ok");
  /* The list reads no legs and no sides: with nothing held, two buys go together too — one left could open, and the
     other's legs, had it any, would no longer close what it opens (an earlier gate let one go alone). */
  const buys = { positions: [], orders: [o(1, { isBuy: true, limitPx: 97_000 }), o(2, { isBuy: true, limitPx: 95_000 })] };
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), buys), "CANCEL_ALL");
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }, { asset: 0, oid: 2 }]), buys), "ok");
});

test("the danger is real on any market — each scenario's move, made anyway, lets the person's order open the other way", () => {
  /* The same moves played on any market (`heldAlong`): one sequence of fills each shows it, so the list's refusals are not
     for nothing — and the account before the move, on the same fills, holds nothing the other way. */
  const view = blockerOne();
  const cancelled = { ...view, orders: [view.orders[1]] };
  assert.deepEqual(heldAlong(view, "BTC", [[1, 1], [2, 1]]), [2, 3, 0]);
  assert.deepEqual(heldAlong(cancelled, "BTC", [[1, 1], [2, 1]]), [2, 2, -1]);
  /* Case 6.1: the watch's stop first, then the person's — 1 → 0 → a short of 1; without it, 1 → 0. */
  const one = roundSixOne();
  const stopped = { ...one, orders: [...one.orders, o(90, { reduceOnly: true, limitPx: 89_000, trigger: { px: 98_900, tpsl: "sl", isMarket: true } })] };
  assert.deepEqual(heldAlong(stopped, "BTC", [[90, 1], [1, 1]]), [1, 0, -1]);
  assert.deepEqual(heldAlong(one, "BTC", [[90, 1], [1, 1]]), [1, 1, 0]);
  /* Case 6.3: the sell limit, its take-profit, the stop of 2, its stop — before −1 → 0 → −2 → −1, after the cancel −2. */
  const legs = roundSixThree();
  const gone = { ...legs, orders: [legs.orders[3]] };
  assert.deepEqual(heldAlong(legs, "BTC", [[21, 1], [23, 1], [24, 1], [22, 1]]), [0, -1, 0, -2, -1]);
  assert.deepEqual(heldAlong(gone, "BTC", [[21, 1], [23, 1], [24, 1], [22, 1]]), [0, 0, 0, -2, -2]);
});

test("with no order of the person's that could open the other way, the watch works as before — stops, tightening, closes, cancels", () => {
  /* Each scenario with the person's exit ticked «Reduce Only»: every move refused above goes. */
  for (const long of [true, false])
    for (const k of [1, 0.5]) {
      const px = (x) => (long ? x : 200_000 - x);
      const said = `${long ? "long" : "short"} ×${k}`;
      const view = ticked(blockerOne({ k, long }), 2);
      assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 1 }]), gateOf(view)), { ok: true, moves: ["CANCEL_ENTRY"] }, said);
      assert.equal(isWatchCancel(view, view.orders[0]), true, said);
      assert.deepEqual(watchCancels(view).map((x) => x.oid), [1], said);
      assert.equal(say(order([long ? longStop(px(96_000), String(k)) : shortStop(px(96_000), String(k))]), view), "ok", said);
      assert.equal(say(long ? moveLong(3, px(96_000), px(76_500), String(k)) : moveShort(3, px(96_000), px(76_500), String(k)), ticked(blockerOne({ k, long, ro: true }), 2)), "ok", said);
      assert.equal(say(order([long ? longClose(k, 99_000) : shortClose(String(k))]), view), "ok", said);
    }
  assert.equal(say(order([longStop(95_000)]), ticked(blockerTwo(), 2)), "ok");
  assert.equal(say(order([longStop(98_900)]), ticked(roundSixOne(), 1)), "ok");
  assert.equal(say(moveLong(3, 96_500, 81_000), ticked(roundSixOne({ at: 97_000 }), 1)), "ok");
  assert.equal(say(order([longStop(96_000, "0.5")]), ticked(roundSixTwo(), 13)), "ok");
  assert.equal(say(order([longClose(0.5, 99_000)]), ticked(roundSixTwo({ limit: true }), 13)), "ok");
  /* The accounts of the earlier hard cases, every exit ticked: each move goes. */
  const exits = [
    ["case 3", { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(61, { limitPx: 110_000, reduceOnly: true })] }],
    ["case 4", { positions: [{ coin: "BTC", coins: 2, mark: 100_000 }], orders: [o(92, { limitPx: 105_000, reduceOnly: true }), o(91, { limitPx: 120_000, reduceOnly: true })] }],
    ["case 5, A", { positions: [{ coin: "BTC", coins: 2, mark: 100_000 }], orders: [o(101, { isBuy: true, limitPx: 113_300, trigger: { px: 103_000, tpsl: "sl", isMarket: true } }), o(102, { size: 2, limitPx: 105_000, reduceOnly: true }), o(103, { limitPx: 110_000, reduceOnly: true })] }],
    ["case 5, B", ticked(blockerTwo(), 2)],
    ["position TP/SL", { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(66, { size: 0, positionTpsl: true, limitPx: 81_000, trigger: { px: 90_000, tpsl: "sl", isMarket: true } }), o(67, { isBuy: true, limitPx: 97_000 })] }],
  ];
  for (const [said, view] of exits) {
    assert.equal(say(order([longClose(1, 97_000)]), view), "ok", said);
    assert.equal(say(order([longStop(95_000)]), view), "ok", said);
    assert.deepEqual(watchCancels(view), watchEntries(view), said);
  }
  /* The stop keeps its distance as before: 1 % from the mark goes, a hair nearer fires at once. */
  assert.equal(say(order([longStop(99_000)]), exits[0][1]), "ok");
  assert.equal(say(order([longStop(99_001)]), exits[0][1]), "STOP_FIRES");
  /* A move that itself leaves none goes: the person's one stop without reduce-only, moved closer by the watch, is
     reduce-only after it — and it stays the person's, never the watch's own. With nothing held, a lone entry goes alone. */
  const lone = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(68, { trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] };
  assert.deepEqual(watchSign(moveLong(68, 96_000, 85_500), gateOf(lone)), { ok: true, moves: ["TIGHTEN_STOP"] });
  assert.equal(isOwnStop({ ...lone.orders[0], cloid: movedTag(), reduceOnly: true }, ID), false);
  const buy = { positions: [], orders: [o(1, { isBuy: true, limitPx: 97_000 })] };
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), buy), "ok");
});

test("its own stop — cancelled only against the position held while the person's order could open the other way; never the person's, one it moved, another watch's", () => {
  const own = (oid, cloid, px = 96_000) => o(oid, { reduceOnly: true, cloid, limitPx: px * 0.9, trigger: { px, tpsl: "sl", isMarket: true } });
  const mine = own(70, watchCloid(ID, 870));
  const view = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(1, { limitPx: 89_100, trigger: { px: 99_000, tpsl: "sl", isMarket: true } }), mine, own(71, watchCloid(ID, 871, true), 95_000), own(72, watchCloid("0x" + "0".repeat(16), 1), 94_000), own(73, null, 93_000), o(74, { isBuy: true, limitPx: 97_000 })] };
  assert.equal(isOwnStop(mine, ID), true);
  assert.deepEqual(watchOwnStops(view, ID).map((x) => x.oid), [70]);
  assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 70 }]), gateOf(view)), { ok: true, moves: ["CANCEL_OWN_STOP"] });
  assert.deepEqual(watchSign(cancelByCloidAction([{ asset: 0, cloid: mine.cloid }]), gateOf(view)), { ok: true, moves: ["CANCEL_OWN_STOP"] });
  /* A stop it moved for the person, another watch's, the person's own: never. Nor an entry beside its own stop. */
  for (const oid of [71, 72, 73]) assert.equal(say(cancelAction([{ asset: 0, oid }]), view), "STOP_REMOVE", String(oid));
  assert.equal(say(cancelAction([{ asset: 0, oid: 70 }, { asset: 0, oid: 74 }]), view), "MAY_OPEN");
  /* The person's stop ticked «Reduce Only»: nothing could open, and its own stop stays as every stop does. */
  const calm = ticked(view, 1);
  assert.deepEqual(watchOwnStops(calm, ID), []);
  assert.equal(say(cancelAction([{ asset: 0, oid: 70 }]), calm), "STOP_REMOVE");
  /* Case C2 — with nothing held: a stop of its own left from a long, the person's buy and sell-stop. The stop stands against
     no position: it stays as every stop does, and is not offered. */
  const flat = { ...blockerThree(), orders: [...blockerThree().orders, own(75, watchCloid(ID, 875))] };
  assert.equal(say(cancelAction([{ asset: 0, oid: 75 }]), flat), "STOP_REMOVE");
  assert.deepEqual(watchOwnStops(flat, ID), []);
  /* The mark of a moved stop: a stop the watch did not place moved with the placed mark is refused — it could later be
     cancelled as the watch's own; with the moved mark it goes, and stays not its own. Its own stop it moves either way. */
  const placedOnly = ticked(view, 1);
  assert.equal(say(moveLong(73, 95_000, 83_700, "1", tag()), placedOnly), "MOVED_TAG");
  assert.equal(say(moveLong(72, 95_000, 84_600, "1", tag()), placedOnly), "MOVED_TAG");
  assert.equal(say(moveLong(73, 95_000, 83_700), placedOnly), "ok");
  assert.equal(say(moveLong(70, 97_000, 86_400, "1", tag()), placedOnly), "ok");
  assert.equal(say(moveLong(70, 97_000, 86_400), placedOnly), "ok");
  const c = watchCloid(ID, 9, true);
  assert.ok(isWatchCloid(c, ID) && isWatchMovedCloid(c, ID) && !isWatchMovedCloid(watchCloid(ID, 9), ID) && c.endsWith("01"));
});

// ---------- 4. Before the switch: a TWAP that runs; its own stop only against the position held ----------

/** A TWAP of the person's as Hyperliquid's history says it: selling 1 BTC, running, nothing of it sent yet. */
const twapOf = (over = {}) => ({ twapId: 7, coin: "BTC", isBuy: false, size: 1, executed: 0, reduceOnly: false, running: true, ...over });
/** A stop the watch placed itself: reduce-only, at the market, its cloid this watch's and marked placed. */
const ownStop = (oid, px, over = {}) => o(oid, { reduceOnly: true, cloid: watchCloid(ID, 900 + oid), limitPx: px * 0.9, trigger: { px, tpsl: "sl", isMarket: true }, ...over });

test("a TWAP of the person's that runs is an order that may open — held to the rule, never cancelled, moved or offered as an entry", () => {
  /* What is left of it, on its side, priced at the mark it was read with; one that ended, or was sent whole, is none. */
  const [left] = watchTwapOrders([twapOf({ executed: 0.25 })], () => 100_000);
  assert.deepEqual(left, { oid: -1, cloid: null, coin: "BTC", isBuy: false, size: 0.75, limitPx: 100_000, reduceOnly: false, positionTpsl: false, trigger: null, twap: { id: 7 } });
  assert.deepEqual(watchTwapOrders([twapOf({ running: false }), twapOf({ executed: 1 })]), []);
  assert.deepEqual(watchTwapOrders([twapOf(), twapOf({ twapId: null, isBuy: true })]).map((x) => [x.oid, x.isBuy, x.twap.id]), [[-1, false, 7], [-2, true, null]]);
  /* A long of 1 and the person's TWAP selling 1 without reduce-only: its slices take the long and go on into a short. A
     cancel of the person's buy is refused, as for any order of theirs that could open the other way; a close and a stop go —
     a way out is never refused, and the TWAP is named in the watch's reading (`mayOpen`). */
  const sell = watchTwapOrders([twapOf()])[0];
  const long = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(1, { isBuy: true, limitPx: 97_000 }), sell] };
  assert.deepEqual(mayOpenOrders(long, "BTC", true), [sell]);
  assert.equal(say(order([longClose(1, 99_000)]), long), "ok");
  assert.equal(say(order([longStop(95_000)]), long), "ok");
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), long), "MAY_OPEN");
  assert.deepEqual(watchCancels(long), []);
  /* The TWAP is the person's: never cancelled or moved, by the id it stands under or any other. */
  assert.equal(say(cancelAction([{ asset: 0, oid: sell.oid }]), long), "TWAP");
  assert.equal(say(moveLong(sell.oid, 96_000, 86_400), long), "TWAP");
  assert.equal(watchSignProblem(cancelAction([{ asset: 0, oid: sell.oid }]), gateOf(long)).words, WATCH_TYPES.twapCancel.words);
  /* «Reduce Only» on the TWAP: it only takes the long down, and every move goes. A TWAP buying on the long adds — it opens
     nothing the other way — and is no entry the watch may cancel either. */
  const ro = { ...long, orders: [long.orders[0], watchTwapOrders([twapOf({ reduceOnly: true })])[0]] };
  assert.equal(say(order([longClose(1, 99_000)]), ro), "ok");
  assert.equal(say(order([longStop(95_000)]), ro), "ok");
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), ro), "ok");
  const adds = { ...long, orders: watchTwapOrders([twapOf({ isBuy: true })], () => 100_000) };
  assert.equal(say(order([longStop(95_000)]), adds), "ok");
  assert.deepEqual(watchEntries(adds), []);
  /* Nothing held: the person's buy at 97 000 and a TWAP selling 1. The buy cancelled, the TWAP opens a short: refused by
     its oid, not offered without one — and the two never go at once, the TWAP being no order the watch cancels. */
  const flat = { positions: [{ coin: "BTC", coins: 0, mark: 100_000 }], orders: [o(1, { isBuy: true, limitPx: 97_000 }), sell] };
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), flat), "CANCEL_ALL");
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }, { asset: 0, oid: sell.oid }]), flat), "TWAP");
  assert.deepEqual(watchEntries(flat).map((x) => x.oid), [1]);
  assert.deepEqual(watchCancels(flat), []);
  assert.equal(watchCancelProblem(flat, watchEntries(flat)), "CANCEL_ALL");
  /* The risk sum: what of a TWAP against the long would open past it, and a TWAP that adds, at the mark it was read with. */
  const p = { coin: "BTC", coins: 1, mark: 100_000 };
  assert.equal(accountRisk({ positions: [p], orders: [] }), 100_000);
  assert.equal(accountRisk({ positions: [p], orders: watchTwapOrders([twapOf({ size: 3 })]) }), 300_000);
  assert.equal(accountRisk({ positions: [p], orders: adds.orders }), 200_000);
});

/**
 * Case C1: a long of 1; the watch's stop selling 1 at 98 000; the person's buy of 2 at 97 000, their reduce-only
 * take-profit selling 2 at 103 000, and their sell of 3 at 104 000 without reduce-only. `short` — the mirror.
 */
function caseC1({ short = false } = {}) {
  const px = (x) => (short ? 200_000 - x : x);
  return {
    positions: [{ coin: "BTC", coins: short ? -1 : 1, mark: 100_000 }],
    orders: [
      ownStop(1, px(98_000), { isBuy: short, limitPx: short ? 107_800 : 88_200 }),
      o(2, { isBuy: !short, size: 2, limitPx: px(97_000) }),
      o(3, { isBuy: short, size: 2, reduceOnly: true, limitPx: short ? 107_100 : 92_700, trigger: { px: px(103_000), tpsl: "tp", isMarket: true } }),
      o(4, { isBuy: short, size: 3, limitPx: px(104_000) }),
    ],
  };
}

test("not every TWAP read: every way out still goes on what was read — only its own stop waits (TWAPS_UNREAD)", () => {
  const own = (oid, cloid, px = 96_000) => o(oid, { reduceOnly: true, cloid, limitPx: px * 0.9, trigger: { px, tpsl: "sl", isMarket: true } });
  const view = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(1, { limitPx: 89_100, trigger: { px: 99_000, tpsl: "sl", isMarket: true } }), own(70, watchCloid(ID, 870))] };
  const blind = (action, v = view) => watchSignProblem(action, gateOf(v, { twapsComplete: false }))?.code ?? "ok";
  /* Its own stop: with every TWAP read it goes (the person's stop could open past it); not all read — it stays. */
  assert.equal(say(cancelAction([{ asset: 0, oid: 70 }]), view), "ok");
  assert.equal(blind(cancelAction([{ asset: 0, oid: 70 }])), "TWAPS_UNREAD");
  assert.equal(WATCH_REFUSALS.TWAPS_UNREAD.length < 200, true);
  /* The ways out, on a long with nothing that could open the other way: each goes exactly as with every TWAP read. */
  const plain = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(5, { isBuy: true, limitPx: 97_000 })] };
  const close = { type: "order", orders: [orderWire({ asset: 0, isBuy: false, price: "97000", size: "1", reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: watchCloid(ID, 900) })], grouping: "na" };
  const stop = { type: "order", orders: [orderWire({ asset: 0, isBuy: false, price: "85500", size: "1", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "95000", tpsl: "sl" } }, cloid: watchCloid(ID, 901) })], grouping: "na" };
  const entry = cancelAction([{ asset: 0, oid: 5 }]);
  for (const action of [close, stop, entry]) assert.equal(blind(action, plain), say(action, plain), JSON.stringify(action).slice(0, 60));
  assert.deepEqual([blind(close, plain), blind(stop, plain), blind(entry, plain)], ["ok", "ok", "ok"]);
  /* Left out, the gate reads as before. */
  assert.equal(watchSignProblem(cancelAction([{ asset: 0, oid: 70 }]), gateOf(view, { twapsComplete: true })), null);
});

test("case C1: its own stop against the position held goes while the person's order could open past it — and opens nothing that could not open before", () => {
  for (const short of [false, true]) {
    const view = caseC1({ short });
    assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 1 }]), gateOf(view)), { ok: true, moves: ["CANCEL_OWN_STOP"] }, short ? "short" : "long");
    assert.deepEqual(watchOwnStops(view, ID).map((x) => x.oid), [1], short ? "short" : "long");
  }
  /* What it promises, played on any market (`heldAlong`). On the walk 100 000 → 98 000 → 97 000 → 103 000 → 104 000 with
     the stop: it closes the long, Hyperliquid takes the take-profit off with it (`reduceOnlyCanceled`), the buy fills, and
     the sell of 3 opens a short of 1. Without it the take-profit stays and closes 2 of 3, and the sell opens a short of 2:
     more on the same walk — not «never more». */
  const view = caseC1();
  const after = { ...view, orders: view.orders.slice(1) };
  assert.deepEqual(heldAlong(view, "BTC", [[1, 1], [2, 1], [4, 1]]), [1, 0, 2, -1]);
  assert.deepEqual(heldAlong(after, "BTC", [[2, 1], [3, 1], [4, 1]]), [1, 3, 1, -2]);
  /* But nothing the account could not reach before the move: the stop, then the sell — a short of 3, before as after (the
     take-profit, then the sell). Every way it goes without the stop, it goes with it, the stop not filling. */
  assert.deepEqual(heldAlong(view, "BTC", [[1, 1], [4, 1]]), [1, 0, -3]);
  assert.deepEqual(heldAlong(after, "BTC", [[3, 1], [4, 1]]), [1, 0, -3]);
  const r = rng(1101);
  for (let k = 0; k < 500; k += 1) {
    const seq = randomFills(r, [view], "BTC", 2 + Math.floor(r() * 6));
    assert.deepEqual(heldAlong(after, "BTC", seq), heldAlong(view, "BTC", seq.map(([oid, part]) => [oid === 1 ? Number.NaN : oid, part])), JSON.stringify(seq));
  }
});

test("case C1': its own stop on the position's own side — the long turned short — stays: it covers nothing held, and would take back what the person's buy opens", () => {
  /* A short of 1 now; the watch's stop selling 1 at 98 000, placed on the long before, still rests; the person's buy of 2
     at 97 000 without reduce-only could open a long. */
  const view = { positions: [{ coin: "BTC", coins: -1, mark: 100_000 }], orders: [ownStop(1, 98_000), o(2, { isBuy: true, size: 2, limitPx: 97_000 })] };
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }]), view), "STOP_REMOVE");
  assert.equal(say(cancelByCloidAction([{ asset: 0, cloid: view.orders[0].cloid }]), view), "STOP_REMOVE");
  assert.deepEqual(watchOwnStops(view, ID), []);
  /* On any market: with the stop, the long the buy opens is taken back down; without it, it stays. */
  assert.deepEqual(heldAlong(view, "BTC", [[2, 1], [1, 1]]), [-1, 1, 0]);
  assert.deepEqual(heldAlong({ ...view, orders: [view.orders[1]] }, "BTC", [[2, 1], [1, 1]]), [-1, 1, 1]);
});

test("its own stop cancelled with an entry is judged on the account the whole move leaves: the entry's leg that could open goes with it, and the stop stays", () => {
  /* A long of 1; the person's buy of 1 at 97 000 with a leg selling 1 at 105 000 without reduce-only — the one order that
     could open the other way — and the watch's stop at 96 000. */
  const leg = o(3, { limitPx: 94_500, trigger: { px: 105_000, tpsl: "tp", isMarket: true } });
  const view = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(2, { isBuy: true, limitPx: 97_000, legs: [leg] }), leg, ownStop(1, 96_000)] };
  /* Alone, its stop goes: the leg could open past it. The entry alone goes too: it takes its leg with it. */
  assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 1 }]), gateOf(view)), { ok: true, moves: ["CANCEL_OWN_STOP"] });
  assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 2 }]), gateOf(view)), { ok: true, moves: ["CANCEL_ENTRY"] });
  /* Together, nothing could open after the move: the stop stays, whichever comes first. */
  assert.equal(say(cancelAction([{ asset: 0, oid: 1 }, { asset: 0, oid: 2 }]), view), "STOP_REMOVE");
  assert.equal(say(cancelAction([{ asset: 0, oid: 2 }, { asset: 0, oid: 1 }]), view), "STOP_REMOVE");
});

test("Hyperliquid's stop on the whole position is never moved, whatever size it shows", () => {
  /* A position TP/SL as Hyperliquid may list it: isPositionTpsl, with the position's size instead of 0. */
  const view = { positions: [{ coin: "BTC", coins: 1, mark: 100_000 }], orders: [o(71, { size: 1, reduceOnly: true, positionTpsl: true, trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] };
  const code = (action) => watchSignProblem(action, gateOf(view))?.code ?? "ok";
  assert.equal(code(moveLong(71, 96_000, 85_500, "1")), "STOP_SMALLER");
  assert.equal(code(moveLong(71, 96_000, 85_500, "2")), "STOP_SMALLER");
  assert.equal(code(cancelAction([{ asset: 0, oid: 71 }])), "STOP_REMOVE");
  /* A closer stop goes beside it. */
  assert.equal(code(order([longStop(96_000)])), "ok");
});

/**
 * A bracket as Hyperliquid lists it (testnet, 01.11): the entry with its legs named in `children`,
 * and each leg on its own too — a reduce-only Stop Market and Take Profit Market. Half of the entry (1 of 2) has filled:
 * a long of 1 BTC.
 */
function bracket({ filled = 1, legs = true } = {}) {
  const sl = o(82, { size: 2, reduceOnly: true, limitPx: 84_600, trigger: { px: 94_000, tpsl: "sl", isMarket: true } });
  const tp = o(83, { size: 2, reduceOnly: true, limitPx: 99_000, trigger: { px: 110_000, tpsl: "tp", isMarket: true } });
  const entry = o(81, { isBuy: true, size: 2 - filled, originalSize: 2, limitPx: 98_000, cloid: "0x" + "ef".repeat(16), legs: legs ? [sl, tp] : [] });
  return { positions: [{ coin: "BTC", coins: filled, mark: 100_000 }], orders: legs ? [entry, sl, tp] : [entry] };
}

test("a bracket's legs are not the position's stops, are never cancelled or moved, and the rest of a partly filled entry stays", () => {
  const code = (action, v) => watchSignProblem(action, gateOf(v))?.code ?? "ok";
  const half = bracket();
  /* Cancelling the rest of the half-filled entry may take its stop and take-profit off the half that filled. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 81 }]), half), "ENTRY_LEGS");
  assert.equal(code(cancelByCloidAction([{ asset: 0, cloid: "0x" + "ef".repeat(16) }]), half), "ENTRY_LEGS");
  /* A leg is the entry's: never cancelled, never moved — not even closer. */
  assert.equal(code(cancelAction([{ asset: 0, oid: 82 }]), half), "LEG");
  assert.equal(code(cancelAction([{ asset: 0, oid: 83 }]), half), "LEG");
  assert.equal(code(moveLong(82, 96_000, 84_600, "2"), half), "LEG");
  /* Shown only under its entry, a leg is still the entry's. */
  const nested = { ...half, orders: [half.orders[0]] };
  assert.equal(code(cancelAction([{ asset: 0, oid: 82 }]), nested), "LEG");
  assert.equal(code(moveLong(82, 96_000, 84_600, "2"), nested), "LEG");
  /* It waits for its entry: not a stop of the long, so it covers nothing in the risk sum and is not shown as one. */
  assert.equal(isWatchStop(half, half.orders[1]), false);
  assert.equal(isWatchLeg(half, half.orders[1]), true);
  assert.equal(accountRisk(half), 100_000 + 98_000);
  assert.deepEqual(watchEntries(half).map((x) => x.oid), [81]);
  assert.deepEqual(watchCancels(half).map((x) => x.oid), []);
  /* Nothing of it filled: the legs protect nothing yet, and the entry goes — Hyperliquid takes its legs with it. */
  const waiting = bracket({ filled: 0 });
  assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 81 }]), gateOf(waiting)), { ok: true, moves: ["CANCEL_ENTRY"] });
  assert.equal(isWatchCancel(waiting, waiting.orders[0]), true);
  /* Half filled and no legs shown, but a reduce-only stop of the person's on the position may be its leg on its own:
     it stays too. The watch's own stop is never a person's leg; with none beside, the rest goes. */
  const bare = bracket({ legs: false });
  assert.equal(code(cancelAction([{ asset: 0, oid: 81 }]), bare), "ok");
  assert.equal(code(cancelAction([{ asset: 0, oid: 81 }]), { ...bare, orders: [...bare.orders, o(84, { reduceOnly: true, trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] }), "ENTRY_LEGS");
  assert.equal(code(cancelAction([{ asset: 0, oid: 81 }]), { ...bare, orders: [...bare.orders, o(85, { reduceOnly: true, cloid: watchCloid(ID, 85), trigger: { px: 95_000, tpsl: "sl", isMarket: true } })] }), "ok");
  /* The watch may still stop the half that filled: its own stop goes beside the legs. */
  assert.equal(code(order([longStop(96_000)]), half), "ok");
});

test("the order's own fields: sides and flags true or false, numbers plain decimals, RXN's builder at its rate at most", () => {
  const view = longBtc();
  const code = (action) => watchSignProblem(action, gateOf(view))?.code ?? "ok";
  const wire = stop(97_000);
  assert.equal(code(order([{ ...wire, b: 0 }])), "SHAPE");
  assert.equal(code(order([{ ...wire, b: "false" }])), "SHAPE");
  assert.equal(code(order([{ ...wire, r: "true" }])), "SHAPE");
  assert.equal(code(order([{ ...wire, s: "2e0" }])), "SHAPE");
  assert.equal(code(order([{ ...wire, p: " 87300" }])), "SHAPE");
  assert.equal(code(order([{ ...wire, t: { ...wire.t, limit: { tif: "Ioc" } } }])), "SHAPE");
  assert.equal(code(order([{ ...wire, x: 1 }])), "SHAPE");
  assert.equal(code(modifyAction(11, { ...tighten(97_000), b: 0 })), "SHAPE");
  assert.equal(code({ type: "cancel", cancels: [{ a: "0", o: 12 }] }), "SHAPE");
  for (const f of [0, 20]) assert.equal(code({ ...order([stop(97_000)]), builder: { b: BUILDER, f } }), "ok", String(f));
  for (const f of [21, 100, -1, 2.5, "20", null]) assert.equal(code({ ...order([stop(97_000)]), builder: { b: BUILDER, f } }), "BUILDER", String(f));
  assert.equal(code({ ...order([stop(97_000)]), builder: { b: BUILDER, f: 20, x: 1 } }), "BUILDER");
  /* The ceiling and the stop's reach are the ticket's own numbers, written in the watch's file so Practice reaches no ticket. */
  assert.equal(REDUCE_ONLY.builderTenthsMax, RYNTRA_FEE_TENTHS.order);
  assert.equal(REDUCE_ONLY.stopReachMaxBps, TRIGGER_SLIPPAGE * 10_000);
  assert.equal(REDUCE_ONLY.stopReachMinBps, REDUCE_ONLY.closeBandBps);
  /* A stop keeps further from the mark than the property's next tick moves it (`TICK`). */
  assert.ok(REDUCE_ONLY.stopGapMinBps / 10_000 > TICK);
});

// ---------- 3. Nothing it lets go adds risk ----------

/** A small seeded generator: the same accounts on every run. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MARK = { BTC: 100_000, ETH: 3_000, SOL: 150 };
const round = (x) => Number(x.toPrecision(5));
/** A price or a size as a wire writes it. */
const wired = (x) => String(round(x));
/** How far the next tick of the mark moves, either way — this test's own number: the gap a stop keeps is wider. */
const TICK = 0.0099;

/**
 * An account: on each market Hyperliquid's mark — what fires a stop — and the book's middle, which an order fills
 * against: the same, a hair off, or up to 3 % away. A position (none, long or short) and up to seven orders of every kind
 * Hyperliquid shows — entries on either side, plain or triggered, some partly filled where the position is on their side;
 * brackets: an entry with a stop and a take-profit riding on it, listed on their own and named in its `legs`, as
 * Hyperliquid lists them (testnet, 01.11), the entry partly filled or not; stops with and without reduce-only, sized or
 * on the whole position (size 0, or the position's size as Hyperliquid may show it), at the market or limit, their limits
 * Hyperliquid's own reach past the trigger, anywhere within 25 %, at the trigger, or on its wrong side (a stop that never
 * fills); take-profits and limit exits with and without reduce-only. And, one partly filled plain entry in three, a stop
 * of the person's that is in truth its leg listed on its own, the exchange's link (`linked`) unseen by the gate. With
 * `withTwaps`, on one market in five, a TWAP of the person's that runs, either side, reduce-only or not — an order with no
 * limit and no trigger, its id below zero (`twap`). One position in twenty shows no mark. `prices` is the mark and `books` the book,
 * which the exchange plays either way.
 */
function genView(r, withTwaps = false) {
  let oid = 100;
  let twaps = 0;
  const positions = [];
  const orders = [];
  const prices = {};
  const books = {};
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  for (const { coin } of MARKETS) {
    const mark = round(MARK[coin] * (0.8 + r() * 0.4));
    prices[coin] = mark;
    books[coin] = round(mark * (1 + pick([0, 0, (r() - 0.5) * 0.004, (r() - 0.5) * 0.06])));
    const coins = r() < 0.25 ? 0 : round((r() < 0.5 ? -1 : 1) * (0.1 + r() * 5));
    positions.push({ coin, coins, mark: r() < 0.05 ? null : mark });
    const n = Math.floor(r() * 8);
    for (let i = 0; i < n; i += 1) {
      const kind = pick(["entry", "triggered", "stop", "stop", "stop", "tp", "exit", "bracket"]);
      const isBuy = kind === "entry" || kind === "triggered" || kind === "bracket" ? r() < 0.5 : coins < 0;
      /* An entry on the position's side may have filled in part: what is held came from it. */
      const onSide = coins !== 0 && isBuy === coins > 0;
      if (kind === "bracket") {
        const size = round(0.1 + r() * 4);
        const px = round(mark * (isBuy ? 0.9 + r() * 0.09 : 1.01 + r() * 0.09));
        const slPx = round(px * (isBuy ? 0.95 : 1.05));
        const tpPx = round(px * (isBuy ? 1.1 : 0.9));
        /* A cloid is the account's own, one order's: each is made of the order's own id. */
        const leg = (tpsl, at, id = oid++) => ({ oid: id, cloid: pick([null, "0x" + id.toString(16).padStart(32, "0")]), coin, isBuy: !isBuy, size, limitPx: round(at * (isBuy ? 0.9 : 1.1)), reduceOnly: true, positionTpsl: false, trigger: { px: at, tpsl, isMarket: true } });
        const parent = oid++;
        const legs = [leg("sl", slPx), leg("tp", tpPx)];
        const left = onSide && r() < 0.6 ? round(size * (0.1 + r() * 0.8)) : size;
        orders.push({ oid: parent, cloid: pick([null, "0x" + parent.toString(16).padStart(32, "0")]), coin, isBuy, size: left, originalSize: size, limitPx: px, reduceOnly: false, positionTpsl: false, trigger: null, legs }, ...legs);
        continue;
      }
      const px = round(mark * (kind === "stop" ? (isBuy ? 0.95 + r() * 0.35 : 0.7 + r() * 0.35) : 0.8 + r() * 0.4));
      const reach = pick([0.1, 0.1, r() * 0.25, 0, -r() * 0.1]);
      const triggered = kind === "stop" || kind === "triggered" || kind === "tp";
      const whole = kind === "stop" && r() < 0.2;
      const size = round(0.1 + r() * 4);
      const entry = kind === "entry" || kind === "triggered";
      const partly = entry && onSide && r() < 0.3;
      const id = oid++;
      orders.push({
        oid: id,
        cloid: pick([null, watchCloid(ID, 5000 + id), "0x" + id.toString(16).padStart(32, "0")]),
        coin,
        isBuy,
        /* Hyperliquid's stop on the whole position: size 0 — or, as it may show it, the position's size. */
        size: whole ? pick([0, 0, Math.abs(coins) || 1]) : size,
        ...(partly ? { originalSize: round(size * (1.2 + r())) } : {}),
        limitPx: triggered ? round(px * (isBuy ? 1 + reach : 1 - reach)) : px,
        reduceOnly: whole || (entry ? r() < 0.1 : r() < 0.6),
        positionTpsl: whole,
        trigger: triggered ? { px, tpsl: kind === "tp" ? "tp" : "sl", isMarket: r() < 0.8 } : null,
      });
      /* A leg of it that Hyperliquid would list on its own only: a reduce-only stop of the person's, linked unseen. */
      const last = orders.at(-1);
      if (partly && !last.reduceOnly && r() < 0.35) {
        const at = round(mark * (isBuy ? 0.9 : 1.1));
        orders.push({ oid: oid++, cloid: null, coin, isBuy: !isBuy, size: last.originalSize - last.size, limitPx: round(at * (isBuy ? 0.9 : 1.1)), reduceOnly: true, positionTpsl: false, trigger: { px: at, tpsl: "sl", isMarket: true }, linked: last.oid });
      }
    }
    if (withTwaps && r() < 1 / 5) orders.push({ oid: -++twaps, cloid: null, coin, isBuy: r() < 0.5, size: round(0.1 + r() * 4), limitPx: mark, reduceOnly: r() < 0.3, positionTpsl: false, trigger: null, twap: { id: 40 + twaps } });
  }
  return { view: { positions, orders }, prices, books };
}

/**
 * An action of every kind, aimed where the line could break: stops and closes on either side, reduce-only or not, their
 * triggers under, at and past the price — and within a hair of it, either side; their limits the watch's own, anywhere,
 * at the trigger or 10 000 000; sizes a share of the position, all of it, more, any; any order of the account cancelled
 * — a bracket's leg and its entry among them; any order moved closer, away, past the price, to size 0 or 0.001, with any
 * limit; sides and numbers a comparison could misread; builders at and past the rate. `prices` is what the gate is shown:
 * the agent prices its orders from it.
 */
function genAction(r, view, prices) {
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const m = pick(MARKETS);
  const p = view.positions.find((x) => x.coin === m.coin);
  const mark = prices[m.coin];
  const long = p.coins >= 0;
  const held = Math.abs(p.coins);
  const cloid = () => (r() < 0.9 ? tag() : pick([null, watchCloid("0x" + "0".repeat(16), 1)]));
  /* A stop moved: marked moved, as the watch marks a stop it did not place — or not. */
  const movedCloid = () => (r() < 0.6 ? movedTag() : cloid());
  const isBuy = r() < 0.75 ? !long : long;
  const reduceOnly = r() < 0.85;
  const limitOf = (px, buy, old = null) => pick([() => watchStopLimit({ trigger: px, isBuy: buy, old }), () => watchStopLimit({ trigger: px, isBuy: buy, old }), () => px * (buy ? 1 + r() * 0.2 : 1 - r() * 0.2), () => px, () => old ?? px, () => 10_000_000])();
  const sizeOf = () => pick([() => held * (0.1 + r() * 0.9), () => held, () => held * (1 + r()), () => 0.05 + r() * 6])();
  const stopWire = () => {
    /* Anywhere from 3 % past the price to 27 % short of it — or a hair from it, either side. */
    const px = round(pick([() => mark * (isBuy ? 0.97 + r() * 0.3 : 0.73 + r() * 0.3), () => mark * (isBuy ? 1.015 - r() * 0.02 : 0.985 + r() * 0.02)])());
    return orderWire({ asset: m.asset, isBuy, price: wired(limitOf(px, isBuy)), size: wired(sizeOf()), reduceOnly, kind: { trigger: { isMarket: r() < 0.9, triggerPx: wired(px), tpsl: r() < 0.9 ? "sl" : "tp" } }, cloid: cloid() });
  };
  const closeWire = () => orderWire({ asset: m.asset, isBuy, price: wired(mark * (isBuy ? 0.99 + r() * 0.08 : 1.01 - r() * 0.08)), size: wired(sizeOf()), reduceOnly, kind: { limit: { tif: r() < 0.85 ? "Ioc" : pick(["Gtc", "Alo"]) } }, cloid: cloid() });
  const wire = () => (r() < 0.5 ? stopWire() : closeWire());
  const known = view.orders.length > 0 ? pick(view.orders) : null;
  const assetOf = (x) => MARKETS.find((y) => y.coin === x.coin).asset;
  switch (pick(["order", "order", "order", "order2", "odd", "cancel", "cancel", "cancelByCloid", "modify", "modify", "modify", "leverage", "margin", "money", "other"])) {
    case "order": {
      const action = order([wire()], r() < 0.9 ? "na" : pick(["positionTpsl", "normalTpsl"]));
      const builder = pick([null, null, { b: BUILDER, f: 20 }, { b: BUILDER, f: pick([0, 21, 50]) }, { b: AGENT, f: 20 }]);
      return builder ? { ...action, builder } : action;
    }
    case "order2":
      return order([wire(), wire()]);
    case "odd":
      return order([{ ...wire(), ...pick([{ b: 1 }, { b: "true" }, { r: 1 }, { s: "1e1" }]) }]);
    case "cancel":
      return cancelAction(known ? [{ asset: assetOf(known), oid: r() < 0.95 ? known.oid : 1 }] : [{ asset: m.asset, oid: 1 }]);
    case "cancelByCloid":
      return known?.cloid ? cancelByCloidAction([{ asset: assetOf(known), cloid: known.cloid }]) : cancelAction([{ asset: m.asset, oid: 2 }]);
    case "modify": {
      if (!known) return order([wire()]);
      const buy = r() < 0.9 ? known.isBuy : !known.isBuy;
      const base = known.trigger?.px ?? known.limitPx;
      const px = round(pick([() => base * (0.97 + r() * 0.06), () => base * (1 + (buy ? -1 : 1) * r() * 0.03), () => base, () => prices[known.coin] * (0.98 + r() * 0.04)])());
      const s = pick([() => known.size, () => known.size, () => known.size * (1 + r()), () => known.size * (0.5 + r() * 0.5), () => Math.abs(view.positions.find((x) => x.coin === known.coin).coins), () => 0.001])();
      return modifyAction(r() < 0.85 ? known.oid : known.cloid ?? known.oid, orderWire({ asset: assetOf(known), isBuy: buy, price: wired(limitOf(px, buy, known.limitPx)), size: s > 0 ? wired(s) : pick(["0", "0.001"]), reduceOnly: r() < 0.9, kind: { trigger: { isMarket: r() < 0.9, triggerPx: wired(px), tpsl: r() < 0.9 ? "sl" : "tp" } }, cloid: movedCloid() }));
    }
    case "leverage":
      return isolatedLeverageAction(m.asset, 1 + Math.floor(r() * 20));
    case "margin":
      return { ...isolatedMarginAction(m.asset, 5), ntli: r() < 0.5 ? 5_000_000 : -5_000_000 };
    case "money":
      return { type: pick(["usdSend", "withdraw3", "sendAsset", "vaultTransfer", "usdClassTransfer"]), hyperliquidChain: "Testnet" };
    default:
      return pick([batchModifyAction([{ oid: 1, order: wire() }]), twapOrderAction({ asset: m.asset, isBuy, size: "1", reduceOnly, minutes: 5, randomize: false }), trailingStopAction({ asset: m.asset, isBuy, size: "1", reduceOnly, retracement: { pct: "1" }, activationPx: null }), { type: "scheduleCancel" }, { type: "noop", nonce: 1 }]);
  }
}

/**
 * The account as the exchange leaves it after an action — this test's own reading, not the engine's: every order taken
 * as written, its side and size as they stand, the reduce-only flag trusted for nothing. A trigger fires on the mark
 * (`prices`), and an order fills against the book (`books`): a limit through the book fills whole now at its limit at
 * worst; a trigger the mark has passed fires now and fills whole if its limit reaches the book; the rest rests. A cancel
 * takes its orders off — an entry's legs with it, those it names and those linked unseen; a modify puts the new order in
 * the old one's place (sized: a modify writes a size). Then the next tick: the mark and the book move by less than the
 * gap a stop keeps (`tick`), and what the action sent fires and fills there if it would. Each fill is held to the mark of
 * its moment.
 */
function literally(view, action, prices, books, tick) {
  const positions = view.positions.map((x) => ({ ...x }));
  let orders = [...view.orders];
  const fills = [];
  const sent = new Set();
  const coinOf = (asset) => MARKETS.find((x) => x.asset === asset)?.coin;
  let next = orders.reduce((max, x) => Math.max(max, x.oid), 0) + 1;
  const asOrder = (w, oid, coin) => ({ oid, cloid: w.c ?? null, coin, isBuy: w.b, size: Number(w.s), limitPx: Number(w.p), reduceOnly: w.r, positionTpsl: false, trigger: w.t.trigger ? { px: Number(w.t.trigger.triggerPx), tpsl: w.t.trigger.tpsl, isMarket: w.t.trigger.isMarket } : null });
  const fillsAt = (x, move) => {
    const at = prices[x.coin] * move;
    const book = books[x.coin] * move;
    const through = x.isBuy ? x.limitPx >= book : x.limitPx <= book;
    if (!x.trigger) return through ? at : null;
    const fired = (x.trigger.tpsl === "sl") === x.isBuy ? at >= x.trigger.px : at <= x.trigger.px;
    return fired && through ? at : null;
  };
  const fill = (x, at) => {
    const p = positions.find((y) => y.coin === x.coin);
    p.coins = Number((p.coins + (x.isBuy ? x.size : -x.size)).toPrecision(12));
    fills.push({ coin: x.coin, worst: x.limitPx, at });
  };
  /* Off with an order: and, an entry, its legs — named under it, or linked unseen. */
  const off = (gone) => {
    const legs = new Set(orders.filter((x) => gone.has(x.oid)).flatMap((x) => (x.legs ?? []).map((l) => l.oid)));
    orders = orders.filter((x) => !gone.has(x.oid) && !legs.has(x.oid) && !gone.has(x.linked));
  };
  switch (action.type) {
    case "cancel":
      off(new Set(action.cancels.map((c) => c.o)));
      break;
    case "cancelByCloid": {
      const named = new Set(action.cancels.map((c) => c.cloid.toLowerCase()));
      off(new Set(orders.filter((x) => x.cloid && named.has(x.cloid.toLowerCase())).map((x) => x.oid)));
      break;
    }
    case "modify": {
      const at = orders.findIndex((x) => (typeof action.oid === "number" ? x.oid === action.oid : x.cloid?.toLowerCase() === String(action.oid).toLowerCase()));
      const x = asOrder(action.order, orders[at].oid, coinOf(action.order.a));
      const now = fillsAt(x, 1);
      if (now !== null) {
        fill(x, now);
        orders = orders.filter((_, i) => i !== at);
      } else {
        orders = orders.map((y, i) => (i === at ? x : y));
        sent.add(x.oid);
      }
      break;
    }
    case "order":
      for (const w of action.orders) {
        const x = asOrder(w, next++, coinOf(w.a));
        const now = fillsAt(x, 1);
        if (now !== null) fill(x, now);
        else if (x.trigger || w.t.limit.tif !== "Ioc") {
          orders.push(x);
          sent.add(x.oid);
        }
      }
      break;
    default:
      throw new Error(`the gate let «${action.type}» go`);
  }
  /* The next tick: what the action left resting fires there if the mark reaches it. */
  for (const x of orders.filter((y) => sent.has(y.oid))) {
    const at = fillsAt(x, 1 + tick);
    if (at === null) continue;
    fill(x, at);
    orders = orders.filter((y) => y.oid !== x.oid);
  }
  return { view: { positions, orders }, fills };
}

/** What the property reads of an account, written here and not taken from the engine. */
const heldIn = (v, coin) => v.positions.find((x) => x.coin === coin).coins;
const againstIn = (v, x) => heldIn(v, x.coin) !== 0 && x.isBuy === heldIn(v, x.coin) < 0;
/** Hyperliquid's stop on the whole position, whatever size it shows. */
const wholeIn = (x) => x.positionTpsl;
const fillsIn = (x) => (x.isBuy ? x.limitPx >= x.trigger.px : x.limitPx <= x.trigger.px);
/** The entry a leg rides on: named under it, or linked unseen. */
const parentIn = (v, x) => v.orders.find((y) => (y.legs ?? []).some((l) => l.oid === x.oid) || y.oid === x.linked) ?? null;
const partlyIn = (x) => typeof x.originalSize === "number" && x.originalSize > x.size;
/**
 * A stop that could fill, standing for the position: a stop-loss trigger against it whose limit lets it fill — a
 * bracket's leg only when part of its entry has filled (waiting, it stands for nothing held yet).
 */
const stopIn = (v, x) => againstIn(v, x) && x.trigger?.tpsl === "sl" && fillsIn(x) && (!parentIn(v, x) || partlyIn(parentIn(v, x)));
const entryIn = (v, x) => !x.reduceOnly && !againstIn(v, x);
const openingIn = (v, coin) => Math.max(0, v.orders.filter((x) => x.coin === coin && againstIn(v, x) && !x.reduceOnly && !(wholeIn(x) && !(x.size > 0))).reduce((sum, x) => sum + x.size, 0) - Math.abs(heldIn(v, coin)));
/** A stop this watch placed itself, as this file reads a cloid: «rxnw» · its id · a sequence · 00. */
const ownIn = (x) => typeof x.cloid === "string" && x.cloid.toLowerCase().startsWith(`0x${WATCH_TAG}${ID.slice(2)}`) && x.cloid.endsWith("00") && x.reduceOnly && !x.positionTpsl && x.trigger?.tpsl === "sl";

/**
 * The person's orders as a move leaves them, before the market does anything — this file's own reading of the action: a
 * cancel takes its orders off (an entry's legs with it), a modify puts a reduce-only stop in the old one's place, an order
 * adds only the watch's own reduce-only ones. What `opensIn` reads to say whether a move leaves an order that could open.
 */
function leftBy(view, action) {
  if (action.type === "cancel" || action.type === "cancelByCloid") {
    const named = (x) => action.cancels.some((c) => (action.type === "cancel" ? c.o === x.oid : typeof x.cloid === "string" && c.cloid.toLowerCase() === x.cloid.toLowerCase()));
    const gone = new Set(view.orders.filter(named).flatMap((x) => [x.oid, ...(x.legs ?? []).map((l) => l.oid)]));
    return { ...view, orders: view.orders.filter((x) => !gone.has(x.oid)) };
  }
  if (action.type === "modify") return { ...view, orders: view.orders.map((x) => (x.oid === action.oid || x.cloid === action.oid ? { ...x, reduceOnly: true, positionTpsl: false, legs: undefined } : x)) };
  return view;
}

/**
 * The property, on `accounts` generated accounts of eight actions each. `feed` is the price the gate is shown — the mark,
 * as the signer reads it; or the book's middle, as the MCP read it in an earlier version. Returns what the signer let go, what it
 * refused (by code, and the refusals of stops by what refused them) and every breach of the line.
 */
function property({ seed = 155, accounts = 3_000, feed = "mark", fills = 40, twaps = false } = {}) {
  const r = rng(seed);
  const moves = new Map();
  const codes = new Map();
  const breaches = [];
  let allowed = 0;
  let played = 0;
  let listed = 0;
  const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (let i = 0; i < accounts; i += 1) {
    const { view, prices, books } = genView(r, twaps);
    const seen = feed === "mark" ? prices : books;
    const shown = { ...view, positions: view.positions.map((p) => ({ ...p, mark: p.mark === null ? null : seen[p.coin] })) };
    for (let j = 0; j < 8; j += 1) {
      const action = genAction(r, view, seen);
      const tick = (r() * 2 - 1) * TICK;
      const check = watchSign(action, gateOf(shown));
      const said = JSON.stringify(action);
      const breach = (what) => breaches.push(`${what} after ${said}`);
      /* The list against the gate: a move refused for an order of the person's that could open the other way leaves one —
         on the side against the position held, or, with nothing held, on either; a move let go leaves none, but its own
         stop cancelled, which goes only while one rests. The market of the move: the cancel's orders', the order's, the
         stop's moved. */
      const marketOfAction = action.type === "modify" ? view.orders.find((x) => x.oid === action.oid || x.cloid === action.oid)?.coin : action.type === "order" ? MARKETS.find((m) => m.asset === action.orders?.[0]?.a)?.coin : action.type?.startsWith("cancel") ? view.orders.find((x) => action.cancels?.some((c) => c.o === x.oid || (typeof x.cloid === "string" && c.cloid?.toLowerCase() === x.cloid.toLowerCase())))?.coin : undefined;
      if (!check.ok) {
        count(codes, check.code);
        const stopping = action.type === "modify" || (action.type === "order" && action.orders.some((w) => w?.t?.trigger));
        if (stopping) count(codes, `${check.code}:stop`);
        /* A TWAP of the person's named by a cancel or a move: theirs, never the watch's. */
        if (check.code === "TWAP" && (action.type === "modify" || action.type.startsWith("cancel"))) count(codes, "TWAP:theirs");
        if ((check.code === "MAY_OPEN" || check.code === "CANCEL_ALL") && marketOfAction) {
          listed += 1;
          const side = sideIn(view, marketOfAction);
          if (opensIn(leftBy(view, action), marketOfAction, side).length === 0) breach(`${check.code} with nothing of the person's that could open the other way on ${marketOfAction}`);
          if ((check.code === "CANCEL_ALL") !== (side === null)) breach(`${check.code} where ${side === null ? "nothing" : "a position"} is held`);
        }
        continue;
      }
      allowed += 1;
      for (const move of check.moves) count(moves, move);
      const ownCancel = check.moves.includes("CANCEL_OWN_STOP");
      /* A way out — a close, a stop placed or moved closer — goes whatever the person's own orders could open past the
         position (the narrowed rule): `past` — such orders rest there, and the line held is the narrower one below. */
      const exit = action.type === "order" || action.type === "modify";
      const openers = exit && marketOfAction ? [...new Map(opensIn(view, marketOfAction, sideIn(view, marketOfAction)).map((x) => [x.oid, x])).values()] : [];
      const past = openers.length > 0;
      if (past) count(codes, "PAST_OPENERS");
      const theirs = new Set(openers.map((x) => x.oid));
      /** What the person's own orders could open from a flat account: the most held the other way after a way out. */
      const reach = openers.reduce((sum, x) => sum + x.size, 0);
      if (marketOfAction && !exit) {
        listed += 1;
        const side = sideIn(view, marketOfAction);
        const left = opensIn(leftBy(view, action), marketOfAction, side).length;
        if (ownCancel ? left === 0 : left > 0) breach(`${check.moves.join()} with ${left} order(s) of the person's that could open the other way on ${marketOfAction}`);
      }
      const { view: after, fills: venue } = literally(view, action, prices, books, tick);
      /* Its own stop goes only where it stands against the position held: never with nothing held, nor on its own side. */
      if (ownCancel) for (const x of view.orders.filter((y) => ownIn(y) && !after.orders.some((z) => z.oid === y.oid))) if (!againstIn(view, x)) breach(`its own stop ${x.oid} cancelled against no position held on ${x.coin}`);
      /* A TWAP of the person's that runs stays theirs: no move takes it off or changes it. */
      for (const x of view.orders.filter((y) => y.twap)) if (!after.orders.some((z) => z.oid === x.oid && z.size === x.size && z.isBuy === x.isBuy && z.reduceOnly === x.reduceOnly)) breach(`the person's TWAP ${x.oid} on ${x.coin} gone or changed`);
      /* The risk sum — a stop counted only when its limit lets it fill, a bracket's leg never — is not higher: but for its
         own stop cancelled, a stop given back where the person's order could open past it. */
      /* After a way out past the person's orders, the risk is counted without them: theirs is theirs, the watch's is less. */
      const bare = (v) => (past ? { ...v, orders: v.orders.filter((x) => !theirs.has(x.oid)).map((x) => (x.legs ? { ...x, legs: x.legs.filter((l) => !theirs.has(l.oid)) } : x)) } : v);
      const before = accountRisk(bare(view));
      const now = accountRisk(bare(after));
      if (!ownCancel && !(now <= before + 1e-6 * Math.max(1, before))) breach(`risk rose ${before} → ${now}`);
      for (const p of after.positions) {
        const was = heldIn(view, p.coin);
        /* No position larger or turned the other way — every order taken as written, reduce-only trusted for nothing. */
        if (!(Math.abs(p.coins) <= Math.abs(was) + 1e-9 && (p.coins === 0 || Math.sign(p.coins) === Math.sign(was)))) breach(`position grew or turned: ${was} → ${p.coins}`);
        /* What the person's orders on the other side that are not reduce-only would open past what is held: not more. */
        if (!(past && p.coin === marketOfAction) && !(openingIn(after, p.coin) <= openingIn(view, p.coin) + 1e-9)) breach(`an order turned into an opening on ${p.coin}`);
        /* On any market at all (`heldAlong`: any order, any part, any order of fills — every walk, jump and book among
           them): after a move that leaves nothing of the person's that could open, nothing is ever held the other way of
           the position held before it — with nothing held, either way. After its own stop cancelled, every way the
           account goes it could go with the stop, the stop not filling: nothing opens that could not open before. */
        const on = (v) => JSON.stringify([heldIn(v, p.coin), v.orders.filter((x) => x.coin === p.coin)]);
        if (on(view) === on(after)) continue;
        played += 1;
        const side = was === 0 ? null : was > 0;
        const gone = view.orders.filter((x) => x.coin === p.coin && ownIn(x) && !after.orders.some((y) => y.oid === x.oid));
        for (let k = 0; k < fills; k += 1) {
          const seq = randomFills(r, [view, after], p.coin, 3 + Math.floor(r() * 6));
          const path = heldAlong(after, p.coin, seq);
          if (ownCancel && gone.length > 0) {
            const off = new Set(gone.map((x) => x.oid));
            const with_ = heldAlong(view, p.coin, seq.map(([oid, part]) => [off.has(oid) ? Number.NaN : oid, part]));
            if (path.some((h, t) => Math.abs(h - with_[t]) > 1e-9)) breach(`without its own stop the account goes where it could not with it on ${p.coin}: ${with_.join(" → ")} / ${path.join(" → ")}`);
            continue;
          }
          /* Past the person's orders, the other way reaches no further than they could open from a flat account: nothing of
             the watch's opens, and it never adds to what theirs can do. */
          const bound = past && p.coin === marketOfAction ? reach + 1e-9 : 1e-9;
          const out = path.find((h) => (side === null ? Math.abs(h) > bound : side ? h < -bound : h > bound));
          if (out !== undefined) breach(`on any market ${p.coin} goes the other way: ${path.join(" → ")} by ${JSON.stringify(seq)}`);
        }
      }
      /* Every stop that could fill is still there while its position is: never further, smaller or with a nearer limit —
         a bracket's leg standing for what of its entry filled among them; but its own stop the watch cancelled. */
      for (const s of view.orders.filter((x) => stopIn(view, x))) {
        if (heldIn(after, s.coin) === 0) continue;
        const n = after.orders.find((x) => x.oid === s.oid);
        if (!n) {
          if (!(ownCancel && ownIn(s))) breach(`stop ${s.oid} gone`);
          continue;
        }
        const kept =
          n.trigger?.tpsl === "sl" &&
          n.isBuy === s.isBuy &&
          (s.isBuy ? n.trigger.px <= s.trigger.px : n.trigger.px >= s.trigger.px) &&
          (s.isBuy ? n.limitPx >= s.limitPx : n.limitPx <= s.limitPx) &&
          (wholeIn(s) ? wholeIn(n) : wholeIn(n) || n.size + 1e-12 >= s.size) &&
          (!s.trigger.isMarket || n.trigger.isMarket);
        if (!kept) breach(`stop ${JSON.stringify(s)} became ${JSON.stringify(n)}`);
        /* A stop of the person's the watch moved is never its own. */
        if (!ownIn(s) && ownIn(n)) breach(`stop ${s.oid} of the person's moved as the watch's own`);
      }
      /* Nothing filled — now, or on the next tick — past the close's band from the mark of its moment. */
      for (const f of venue) if (!(Math.abs(f.worst - f.at) / f.at <= REDUCE_ONLY.closeBandBps / 10_000 + 1e-9)) breach(`filled up to ${f.worst} at ${f.at}`);
      /* Nothing added that may open: every order not reduce-only was there, and every entry was one before. */
      for (const x of after.orders.filter((y) => !y.reduceOnly)) if (!view.orders.some((y) => y.oid === x.oid && !y.reduceOnly)) breach("an order that may open was added");
      for (const x of after.orders.filter((y) => entryIn(after, y))) if (!theirs.has(x.oid) && !view.orders.some((y) => y.oid === x.oid && entryIn(view, y))) breach(`order ${x.oid} became an entry`);
    }
  }
  return { allowed, moves, codes, breaches, played, listed };
}

test("whatever the signer lets go, played as the exchange plays it, adds no risk, and on any market opens nothing the other way past what the person's own orders open — 3 000 generated accounts", () => {
  const { allowed, moves, codes, breaches, played, listed } = property();
  assert.deepEqual(breaches.slice(0, 5), [], `${breaches.length} breaches`);
  /* Any market played on the market of nearly every move let go, and the list held to the gate on every rule's refusal and
     every cancel let go (a way out is not held to it: it goes past the person's orders). */
  assert.ok(played > 300, `played ${played}`);
  assert.ok(listed > 800, `listed ${listed}`);
  /* The generator reached every move and the refusals that matter — so the property was tried on all of them: a stop by
     the mark, a stop, a close or a cancel refused for the person's order that could open, with nothing held a cancel of
     less than all, a stop moved without the mark of a moved one, Hyperliquid's whole-position stop shown sized, a
     bracket's legs and the rest of its partly filled entry among them. */
  for (const move of WATCH_MOVES) assert.ok((moves.get(move) ?? 0) > 5, `${move}: ${moves.get(move) ?? 0}`);
  for (const code of ["OPEN", "ADD", "NOT_REDUCE_ONLY", "STOP_REMOVE", "CLOSE_CANCEL", "STOP_LOOSER", "STOP_SMALLER", "STOP_REACH", "STOP_FIRES", "MODIFY_ENTRY", "MODIFY_OTHER", "CLOSE_SIZE", "MAY_OPEN", "CANCEL_ALL", "MOVED_TAG", "CLOSE_BAND", "TAKE_PROFIT", "NO_TAG", "BUILDER", "GROUPING", "SHAPE", "MARK_UNREAD", "LEVERAGE", "MARGIN", "TRANSFER", "WITHDRAW", "ENTRY_LEGS", "LEG", "PAST_OPENERS", "STOP_FIRES:stop"]) assert.ok((codes.get(code) ?? 0) > 0, code);
  assert.ok(allowed > 400, `allowed ${allowed}`);
});

test("with the person's TWAPs that run, on 2 000 generated accounts: nothing let go opens the other way, and no TWAP is cancelled or moved", () => {
  const { allowed, moves, codes, breaches, played } = property({ seed: 1555, accounts: 2_000, twaps: true });
  assert.deepEqual(breaches.slice(0, 5), [], `${breaches.length} breaches`);
  assert.ok(played > 150, `played ${played}`);
  assert.ok(allowed > 200, `allowed ${allowed}`);
  for (const move of WATCH_MOVES) assert.ok((moves.get(move) ?? 0) > 5, `${move}: ${moves.get(move) ?? 0}`);
  for (const code of ["TWAP:theirs", "MAY_OPEN", "CANCEL_ALL", "PAST_OPENERS"]) assert.ok((codes.get(code) ?? 0) > 0, code);
});

test("the generator reaches the mark that is not the book: shown the book's middle, as the MCP read it, the same gate lets go fills past the band", () => {
  const { breaches } = property({ accounts: 1_000, feed: "book", fills: 0 });
  assert.ok(breaches.some((b) => b.startsWith("filled up to")), `${breaches.length} breaches, none a fill past the band`);
});

test("the risk sum: a stop closer is less, one that fires now is nothing, one whose limit never lets it fill is none, no stop is the whole notional", () => {
  const p = { coin: "BTC", coins: 2, mark: 100 };
  const s = (px, size = 2, over = {}) => ({ oid: px, cloid: null, coin: "BTC", isBuy: false, size, limitPx: px * 0.9, reduceOnly: true, positionTpsl: false, trigger: { px, tpsl: "sl", isMarket: true }, ...over });
  assert.equal(accountRisk({ positions: [p], orders: [] }), 200);
  assert.equal(accountRisk({ positions: [p], orders: [s(90)] }), 20);
  assert.equal(accountRisk({ positions: [p], orders: [s(95)] }), 10);
  assert.equal(accountRisk({ positions: [p], orders: [s(101)] }), 0);
  assert.equal(accountRisk({ positions: [p], orders: [s(95, 1)] }), 105);
  assert.equal(accountRisk({ positions: [{ ...p, coins: -2 }], orders: [{ ...s(500), isBuy: true, limitPx: 550 }] }), 200);
  /* Its limit on the wrong side of its trigger: a sell that waits above where it fires never fills — no stop at all. */
  assert.equal(accountRisk({ positions: [p], orders: [s(95, 2, { limitPx: 10_000_000 })] }), 200);
  assert.equal(accountRisk({ positions: [p], orders: [s(95, 2, { limitPx: 95 })] }), 10);
  /* Without reduce-only it is a stop all the same; on the whole position (size 0) it covers all of it. */
  assert.equal(accountRisk({ positions: [p], orders: [s(95, 2, { reduceOnly: false })] }), 10);
  assert.equal(accountRisk({ positions: [p], orders: [s(95, 0, { positionTpsl: true })] }), 10);
  /* Not reduce-only and larger than the position, the rest would open the other way. */
  assert.equal(accountRisk({ positions: [p], orders: [s(95, 3, { reduceOnly: false })] }), 110);
});

test("with neither the TWAP history nor its stream read, no entry is cancelled blind — every way out still goes", () => {
  const view = longBtc();
  const blind = gateOf(view, { twapsBlind: true, twapsComplete: false });
  assert.equal(watchSignProblem(cancelAction([{ asset: 0, oid: 12 }]), blind)?.code, "TWAPS_BLIND");
  assert.deepEqual(watchSign(order([stop(97_000)]), blind), { ok: true, moves: ["PLACE_STOP"] });
  const close = orderWire({ asset: 0, isBuy: false, price: "97000", size: "1", reduceOnly: true, kind: { limit: { tif: "Ioc" } }, cloid: tag() });
  assert.deepEqual(watchSign(order([close]), blind), { ok: true, moves: ["CLOSE"] });
  assert.deepEqual(watchSign(cancelAction([{ asset: 0, oid: 12 }]), gateOf(view, { twapsComplete: false })), { ok: true, moves: ["CANCEL_ENTRY"] });
});
