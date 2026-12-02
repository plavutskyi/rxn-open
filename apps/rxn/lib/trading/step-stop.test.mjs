import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import * as gates from "../order-gate.ts";
import * as risk from "../prodom/risk.ts";
import { useProHand } from "../prodom/hand.ts";
import { createDay } from "./tools/day.ts";

/**
 * An algorithm's steps under the desk's limits. A TWAP or a chase is weighed whole as it starts, so its steps
 * are no new trades — but they were let through the gate entirely, the day's loss with it: a TWAP of 240 slices started
 * at a day of −$100 under a limit of $500 kept opening after the tenth slice took the day to −$600, the shield red
 * beside it, and past midnight the same. A step now asks what stops the day — its loss reached, or the day not read —
 * and never the trades limit its own slices fill.
 */

const { setOrderGate } = gates;
const gateStep = (mode) => {
  const r = gates.gateStep(mode);
  return r === null || typeof r === "string" ? r : r.problem;
};
const { riskState, setDaySource, startDeskGate, useDeskRisk } = risk;
const stopsDesk = (mode) => risk.stopsDesk(mode);
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const BUY = { kind: "perp", coin: "BTC", side: "buy", size: 0.01, price: 97_000 };
const ME = "0x0000000000000000000000000000000000000001";

function desk(limits, fills, open = () => 0, holdings = {}) {
  useDeskRisk.setState({ loaded: true, limits: { dayLossUsd: null, tradesPerDay: null, maxPositionUsd: null, ...limits }, sent: { live: [], paper: [] } });
  setDaySource("live", fills === null ? null : { fills, open });
  useProHand.setState({ liveHoldings: holdings, paperHoldings: holdings });
}

const lost = (usd) => [{ time: Date.now() - 1_000, order: 1, result: -usd, trade: true }];
const filledN = (n) => Array.from({ length: n }, (_, i) => ({ time: Date.now() - 1_000 - i, order: i + 1, result: 0, trade: true }));
const dayOf = () => createDay({ info: async () => [], user: () => ME, now: () => Date.now() });

/** The mark a step carries to the trade tools, as RXN's own TWAP's part and the live chase send it. */
const carried = (text, tail) => {
  const mark = text.match(new RegExp(`${tail}, (\\w+): true \\}`))?.[1];
  assert.ok(mark, "the step's mark is found where it is sent");
  return { [mark]: true };
};

test("a TWAP's slice and a chase's step at the day's loss: stopped — the run never opens on past the limit", async () => {
  desk({ dayLossUsd: 500 }, lost(600));
  const release = startDeskGate((why) => `desk ${why}`);
  try {
    const day = dayOf();
    assert.equal(riskState("live").block, "DAY_LOSS");
    const part = carried(read("../algos/tools-port.ts"), "reduceOnly: order\\.reduceOnly");
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 970, leverage: 2, order: BUY, ...part })).exitOnly, { code: "DAY_LOSS" }, "the old rule: RXN's own TWAP's part went at the day's loss, part after part");
    const step = carried(read("./algo/store.ts"), "reduceOnly: c\\.plan\\.reduceOnly");
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 970, leverage: 2, order: BUY, ...step })).exitOnly, { code: "DAY_LOSS" }, "the old rule: a chase's step went at the day's loss");
    /* Only as a way out: the trade tools read the account fresh and find no room for a buy with nothing short (`exit-room.test.mjs`). */
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 970, leverage: 2, order: BUY, step: true })).exitOnly, { code: "DAY_LOSS" });
    assert.deepEqual(await day.problems({ opens: false, valueUsd: 970, order: BUY, step: true }), [], "a step that brings the position down is a way out");
    assert.equal(riskState("live").day.trades, 1, "a step stopped is no order on its way");
  } finally {
    release();
  }
});

test("a step at the trades limit its own slices filled goes: the trades were counted as the run began", async () => {
  desk({ tradesPerDay: 10 }, filledN(10));
  const release = startDeskGate((why) => why);
  try {
    const day = dayOf();
    assert.equal(riskState("live").block, "TRADES");
    assert.equal(stopsDesk("live"), null);
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 2, order: BUY, step: true }), []);
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 2, order: BUY }), ["page:TRADES"], "a new order still asks the trades limit");
  } finally {
    release();
  }
});

test("a day not read stops a step as it stops a new order; a gate that cannot answer stops it too", async () => {
  desk({ dayLossUsd: 500 }, lost(10), () => null);
  const release = startDeskGate((why) => why);
  try {
    assert.equal(stopsDesk("live"), "UNREAD");
    assert.deepEqual((await dayOf().gated({ opens: true, valueUsd: 970, leverage: 2, order: BUY, step: true })).exitOnly, { code: "UNREAD" }, "only as a way out while the day is not read");
  } finally {
    release();
  }
  const broken = setOrderGate({ ask: () => null, stops: () => { throw new Error("no"); }, words: (c) => c });
  assert.equal(gateStep("live"), "page:UNREAD");
  broken();
  const bare = setOrderGate({ ask: () => "TRADES", words: (c) => c });
  assert.equal(gateStep("live"), null, "a gate with nothing that stops a step lets it go");
  bare();
  assert.equal(gateStep("live"), null, "no gate: as it always was");
});

test("a resting order moved is still no new order: the day's loss leaves a drag alone, as a live modify", async () => {
  desk({ dayLossUsd: 500 }, lost(600));
  const release = startDeskGate((why) => why);
  try {
    assert.deepEqual(await dayOf().problems({ opens: true, valueUsd: 970, leverage: 2, order: BUY, moved: true }), []);
  } finally {
    release();
  }
});

test("every algorithm's step is sent as a step: the live chase's, RXN's own TWAP's, Demo's chase and TWAP", () => {
  const chase = read("./algo/store.ts");
  assert.equal((chase.match(/reduceOnly: c\.plan\.reduceOnly, step: true \}/g) ?? []).length, 2, "a chase's next order and its take");
  assert.doesNotMatch(chase, /moved: true/);
  assert.match(read("../algos/tools-port.ts"), /tif: 'Ioc', reduceOnly: order\.reduceOnly, step: true \}/, "RXN's own TWAP's part");
  assert.match(read("./tools/tools.ts"), /step: request\.step === true \}, dexOfCoin\(market\.coin\), true\);/);
  assert.match(read("./tools/day.ts"), /const stepped = action\.opens && action\.step === true \? gateStep\('live', gateOrders\(action\)\) : null;\n    if \(stepped\?\.problem\) return \{ problems: \[stepped\.problem\], release: NOTHING \};/);
  const practice = read("../practice/engine.ts");
  assert.match(practice, /const answer = asStep\(step, \(\) =>/);
  const paper = read("../practice/algos.ts");
  assert.equal((paper.match(/algoOrder\(coin, [^\n]*, true\);/g) ?? []).length, 3, "Demo's chase, its take and a TWAP's slice");
  assert.match(paper, /if \(!answer\.ok && answer\.stopped\) \{\n      putPaperAlgo\(\{ \.\.\.algo, slicing: false \}\);\n      return finish\(coin, 'stopped', 'REFUSED'\);/, "a Demo TWAP the day stopped ends, as a live one does");
  assert.match(read("../algos/twap-run.ts"), /if \(answer\.kind === 'refused'\) \{[\s\S]{0,200}ended\(refused, 'stopped', 'REFUSED'/, "a live TWAP's part refused ends the run");
});

/* ------------------------------------------------------------------ the way out, and a moment's unread day -- */

const LONG = { "perp:ETH": { orders: [], stops: [], position: { size: 0.5, entry: 3_000, liquidation: null }, exitRate: 0, pending: [] } };
const SELL = { kind: "perp", coin: "ETH", side: "sell", size: 0.2, price: 3_000 };

test("at the day's loss a step goes in Live only as a way out — the gate says so; the room is read fresh by the trade tools", async () => {
  desk({ dayLossUsd: 500 }, lost(600), () => 0, LONG);
  const release = startDeskGate((why) => why);
  try {
    const day = dayOf();
    /* A chase selling out of the long, or RXN's own TWAP on the way out, sent without reduce-only. */
    const out = await day.gated({ opens: true, valueUsd: 600, leverage: 2, order: SELL, step: true });
    assert.deepEqual(out.problems, [], "the old rule: page:DAY_LOSS at its second step, and the TWAP ended REFUSED half way out");
    assert.deepEqual(out.exitOnly, { code: "DAY_LOSS" }, "reduce-only, within the room the trade tools read fresh");
    /* The page's view is not weighed: a hidden tab's holdings are a moment old, and may list the step's own order. */
    desk({ dayLossUsd: 500 }, lost(600), () => 0, { "perp:ETH": { ...LONG["perp:ETH"], orders: [{ side: "sell", size: 0.5, oid: 9 }] } });
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 600, leverage: 2, order: SELL, step: true })).exitOnly, { code: "DAY_LOSS" }, "the old rule: 0.5 − 0.5 = no room — the chase stopped at its first step");
    assert.equal(stopsDesk("live"), "DAY_LOSS", "a step with nothing to weigh is taken as one that adds");
  } finally {
    release();
  }
});

test("the trade tools send a closing step under the day's stop reduce-only and trimmed, so two exits on one position never sell twice; Demo the same", () => {
  const tools = read("./tools/tools.ts");
  assert.match(tools, /if \(exitOnly\) \{\n        const lot = 10 \*\* -market\.szDecimals;\n        const read = await exitRoom\(market\.coin, side\)\.catch\(\(\) => null\);/, "the room read fresh from the venue, never the page's view");
  assert.match(tools, /if \(!\(coins > 0\)\) return read\.held \? refused\(\['page:UNREAD'\], 'WAIT'\) : refused\(\[`page:\$\{exitOnly\.code\}`\]\);/, "no room for standing orders: a wait; nothing held: none");
  assert.match(tools, /const exitOnly = gate\.exitOnly \?\? \(asked\?\.exitOnly && asked\.code \? \{ code: asked\.code \} : null\);/, "a step sent reduce-only goes through the room too");
  assert.match(tools, /return \{ room: deskExitRoom\(\{ side, position, resting: opening > 0 \? opening \+ exits : 0 \}\), held: true \};/, "reduce-only orders take room only beside one that could open");
  assert.match(tools, /price: request\.price, size, reduceOnly, kind: \{ limit: \{ tif: request\.tif \} \} \}/);
  const practice = read("../practice/engine.ts");
  assert.match(practice, /const verdict = stepVerdict\(\{ kind: 'perp', coin: book\.instrument\.id, side: order\.side, size, price \}\);/);
  assert.match(practice, /const room = deskExitRoom\(\{ side: order\.side, position, resting: opening > 0 \? opening \+ exits : 0 \}\);/, "Demo's room from the paper book as it is now");
  assert.match(practice, /const draft: ChartIntentDraft = exitOnly \? \{ \.\.\.made, params: \{ \.\.\.made\.params, reduce_only: true \} \} : made;/, "Demo's step under the stop: reduce-only too");
  assert.match(practice, /if \(movedPlacing \|\| stepPlacing \|\| draft\.action !== 'perp_order' \|\| !draft\.size\) return null;/, "the old rule: Demo asked only a step that opened — a closing one went as it was");
});

test("a day not read for a moment holds a running algorithm's step and tries it again; only the day's loss ends the run", () => {
  assert.match(read("../algos/tools-port.ts"), /if \(outcome\.state === 'refused' && outcome\.problems\.length === 1 && outcome\.problems\[0\] === 'page:UNREAD'\) return \{ kind: 'unsent', detail: outcome\.detail === 'WAIT' \? 'WAIT' : 'UNREAD' \};/, "the old rule: REFUSED — a TWAP ended at midnight, or by a ledger that did not answer");
  assert.match(read("../algos/twap-run.ts"), /if \(answer\.kind === 'unsent'\) \{[\s\S]{0,900}return blind\(\{ \.\.\.back, waits, waitUntil: now \+ Math\.min\(WAIT_MAX_MS, WAIT_MS \* 2 \*\* \(waits - 1\)\) \}, port, now, 'UNREAD'\);/, "unsent: the run waits, and stops only once blind too long — with its own word");
  const chase = read("./algo/store.ts");
  assert.match(chase, /if \(outcome\.state === 'refused' && outcome\.problems\.includes\('page:UNREAD'\)\) return patch\(c\.id, \{ sending: null, lastMoveAt: now \+ unreadWait\(after\.unread\),/);
  assert.match(chase, /if \(outcome\?\.state === 'refused' && outcome\.problems\.includes\('page:UNREAD'\)\) return patch\(chaseId, \{ \.\.\.over, lastMoveAt: Date\.now\(\) \+ unreadWait\(c\.unread\)/);
  assert.match(read("../algos/practice-port.ts"), /if \(!answer\.ok && \(answer\.stopped === 'UNREAD' \|\| answer\.stopped === 'WAIT'\)\) return \{ kind: 'unsent', detail: answer\.stopped \};/);
  const paper = read("../practice/algos.ts");
  assert.equal((paper.match(/\(answer\.stopped === 'UNREAD' \|\| answer\.stopped === 'WAIT'\)\) return putPaperAlgo/g) ?? []).length, 2, "Demo's chase and its take wait");
  assert.match(paper, /if \(!answer\.ok && answer\.stopped === 'UNREAD'\) \{\n      const since = a\.heldSince \?\? now;/, "a TWAP's slice waits, a minute at most");
  assert.match(read("../practice/engine.ts"), /if \(stepStopped !== 'UNREAD'\) say\(/, "a moment's wait is not said at every step");
  assert.match(read("../algos/twap-run.ts"), /if \(answer\.detail === 'WAIT'\) \{\n      const waits = \(back\.waits \?\? 0\) \+ 1;\n      return \{ \.\.\.back, waits, waitUntil: now \+ Math\.min\(WAIT_MAX_MS, WAIT_MS \* 2 \*\* \(waits - 1\)\), waitSince: back\.waitSince \?\? now \};/, "the old rule: after a minute it ended NO_VENUE — «Hyperliquid did not answer», though it had");
  assert.match(paper, /if \(now - since >= UNREAD_WAIT_MS\) \{\n        putPaperAlgo\(\{ \.\.\.a, filled, slicing: false \}\);\n        return finish\(coin, 'stopped', 'UNREAD'\);/, "the old rule: Demo's TWAP waited with no bound");
  assert.match(paper, /const resumed = a\.heldSince != null \? \{ waited: \(a\.waited \?\? 0\) \+ \(now - a\.heldSince\), heldSince: null \} : \{\};/, "the old rule: then a burst of slices to catch up");
});

/* ------------------------------------------------------------------ a day a moment old -- */

test("a day read minutes ago is not read: a hidden tab's page reads nothing, and a TWAP stepping from its worker waits", async () => {
  const at = Date.now() - 30_000;
  useDeskRisk.setState({ loaded: true, limits: { dayLossUsd: 500, tradesPerDay: null, maxPositionUsd: null }, sent: { live: [], paper: [] } });
  setDaySource("live", { fills: lost(100), open: () => 0, at: () => at });
  useProHand.setState({ liveHoldings: {}, paperHoldings: {} });
  const release = startDeskGate((why) => why);
  try {
    assert.equal(riskState("live").block, "UNREAD", "the old rule: the day of a minute ago stood — a TWAP bought on past a loss it could not see");
    assert.equal(stopsDesk("live"), "UNREAD");
    setDaySource("live", { fills: lost(100), open: () => 0, at: () => Date.now() });
    assert.equal(riskState("live").block, null, "read now: the day as it is");
  } finally {
    release();
  }
  assert.match(read("../../components/trading/ProDomHand.tsx"), /at: \(\) => useTrading\.getState\(\)\.accountsAt,/, "the live hand tells when the store read the account — not when its effect ran (a socket's word runs it in a hidden tab too)");
  const store = read("./store.ts");
  assert.match(store, /set\(\{ accountsAt, accounts, account,/);
  assert.match(store, /document\.addEventListener\('visibilitychange', onShown\);/, "back to the tab: read at once, never five seconds of an unread day");
});

test("the day's loss sweeps every order that could open, on both accounts; a chase waiting out the day backs off", () => {
  const links = read("../../components/workspace/DeskLinks.tsx");
  assert.match(links, /watchDayLoss\(mode, async \(\) => \{/);
  assert.match(read("../../components/trading/ProDomHand.tsx"), /const out = await tools\.cancelOpening\(\)\.catch\(\(\) => null\);/);
  const paper = read("../prodom/paper.ts");
  assert.match(paper, /turnReduceOnly\(coin, line\.id, coins\.toFixed\(decimals\)\);/, "Demo: the exits of a position kept, turned reduce-only");
  assert.match(paper, /if \(isPaperExit\(line\) \|\| kept\.has\(line\.id\)\) continue;\n          if \(cancelOrder\(coin, line\.id\)\.ok\) n \+= 1;/, "Demo: every other paper order not reduce-only taken off");
  assert.match(paper, /for \(const order of spot\.orders\.filter\(\(o\) => o\.side === 'buy'\)\)/, "and a paper spot buy");
  const chase = read("./algo/store.ts");
  assert.match(chase, /const unreadWait = \(n: number \| undefined\): number => Math\.min\(30_000, 3_000 \* 2 \*\* Math\.max\(0, n \?\? 0\)\);/, "the old rule: every 3 s, with no end");
  assert.match(chase, /lastMoveAt: now \+ unreadWait\(after\.unread\), unread: \(after\.unread \?\? 0\) \+ 1,/);
});

test("after a long wait a run out sends one child and keeps its pace; the day's sweep reads every dex only now and then", () => {
  const run = read("../algos/twap-run.ts");
  assert.match(run, /const planNow = \(typeof r\.waitSince === 'number' \? Math\.min\(now, r\.waitSince\) : now\) - \(r\.pausedMs \?\? 0\);/, "the old rule: one child for every part the wait let pass");
  assert.match(run, /pausedMs: \(r\.pausedMs \?\? 0\) \+ \(typeof r\.waitSince === 'number' \? Math\.max\(0, now - r\.waitSince\) : 0\)/);
  const tools = read("./tools/tools.ts");
  assert.match(tools, /const dexes = full \? await dexList\(\) : \(await dexList\(\)\)\.filter\(\(dex\) => dex === '' \|\| sweptBusy\.has\(dex\)\);/, "the old rule: every dex every half-minute all day");
  assert.match(tools, /parseTwaps\(body\) \?\? Promise\.reject\(new Error\('twaps'\)\)/, "an answer not read is «not read», never «no TWAP»");
});

test("Demo keeps its exits reduce-only itself — the paper executor marks a limit's and a stop's reduce-only but does not act on it", () => {
  const engine = read("../practice/engine.ts");
  assert.match(engine, /export const isPaperExit = \(line: Readonly<\{ id: string; reduce_only\?: boolean \| null \}>\): boolean => line\.reduce_only === true \|\| paperExits\.has\(line\.id\);/);
  assert.match(engine, /export function guardPaperExits\(\): void \{/, "the old rule: a stop placed again reduce-only stayed one that could open, placed again every 30 s");
  assert.match(engine, /const opening = mine\.filter\(\(l\) => !isPaperExit\(l\)\)/);
  const paper = read("../prodom/paper.ts");
  assert.match(paper, /const stop = usePractice\.subscribe\(\(\) => \{\n    guardPaperExits\(\);\n    sync\(\);\n  \}\);/);
  assert.match(paper, /if \(isPaperExit\(line\) \|\| kept\.has\(line\.id\)\) continue;/, "an exit of the desk's is not placed again at every sweep");
});
