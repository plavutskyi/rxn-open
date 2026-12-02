import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { draftMandate, paramsHash } from "../../engine/mandate.ts";
import { intentAction, legCloid } from "../../engine/intent.ts";
import { isPilotCloid, pilotOperation, PILOT_TAG } from "../../engine/pilot.ts";
import { pilotSignProblem } from "../../engine/pilot-sign.ts";
import { journalWhole, withLine } from "./journal.ts";
import { BOOKKEEPING, lineWords } from "./journal-words.ts";
import { claimExecutor, desktopPilotOf, hostOf, lockName } from "./lease.ts";
import { answeredRun, endedMoney, endRun, FILLS_PAGE, moneyFrom, moneyMore, moneyRead, GUARD_WAIT_MS, HOLD_MS, lined, mergeRun, newRun, openingCloids, parseRun, pilotTick, refusedRun, restingRead, runBusy, runSettling, runStillOn, sendCloids, sentRun, SETTLE_BUSY_MS, SETTLE_MS, startSends, stopsLeft, stopsOffSends, UNSEEN_MS, withMoney } from "./runner.ts";
import { actionCloids, runGate } from "./gate.ts";
import { dcaHeld, dcaReserveCoins, heldByRun, runResult } from "../../engine/pilot.ts";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const AGENT = "0x2222222222222222222222222222222222222222";
const NOW = Date.parse("2026-11-07T12:00:00Z");
const H = 3_600_000;
const DAY = 86_400_000;
const SIG = `0x${"00".repeat(65)}`;

/** Web Locks as a browser keeps them: one holder a name, the rest told «not available». */
function fakeLocks() {
  const held = new Set();
  return {
    held,
    request(name, options, callback) {
      if (held.has(name)) return Promise.resolve(callback(null));
      held.add(name);
      return Promise.resolve(callback({ name })).then(() => held.delete(name));
    },
  };
}
/** The desktop app's shell lease: one window an account. */
function fakeShell() {
  const leases = new Map();
  let token = 0;
  let window = "main";
  return {
    as(label) {
      window = label;
      return this;
    },
    leases,
    lease: async (account) => {
      const holder = leases.get(account);
      if (holder && holder !== window) return { held: false, token: 0 };
      leases.set(account, window);
      return { held: true, token: (token += 1) };
    },
    release: async (account) => {
      if (leases.get(account) === window) leases.delete(account);
    },
  };
}

// ---------- One executor ----------

test("one executor: a second tab of the same browser does not drive the account's runs; when the first lets go, it may", async () => {
  const locks = fakeLocks();
  const first = await claimExecutor(ACCOUNT, { locks, desktop: null, host: "tab" });
  assert.ok(first);
  assert.ok(locks.held.has(lockName(ACCOUNT)));
  assert.equal(await claimExecutor(ACCOUNT, { locks, desktop: null, host: "tab" }), null, "the second tab only shows and stops");
  assert.ok(await claimExecutor("0x3333333333333333333333333333333333333333", { locks, desktop: null, host: "tab" }), "another account is another executor");
  first.release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(await claimExecutor(ACCOUNT, { locks, desktop: null, host: "tab" }), "taken over");
  assert.equal(await claimExecutor(ACCOUNT, { locks: null, desktop: null, host: "tab" }), null, "no Web Locks: one executor cannot be promised — it never drives");
});

test("one executor in the desktop app: the shell's lease is the word — a second window never drives, even where the page's lock would let it", async () => {
  const shell = fakeShell();
  const main = await claimExecutor(ACCOUNT, { locks: fakeLocks(), desktop: shell.as("main"), host: "desktop" });
  assert.ok(main);
  assert.equal(main.host, "desktop");
  /* Another window whose web storage does not share the lock: the shell still says no, and its lock is let go. */
  const otherLocks = fakeLocks();
  assert.equal(await claimExecutor(ACCOUNT, { locks: otherLocks, desktop: shell.as("desk-2"), host: "desktop" }), null);
  assert.equal(otherLocks.held.size, 0, "the page's lock let go when the shell said no");
  assert.equal(await claimExecutor(ACCOUNT, { locks: fakeLocks(), desktop: null, host: "desktop" }), null, "an app with no lease never drives");
  shell.as("main");
  main.release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(await claimExecutor(ACCOUNT, { locks: fakeLocks(), desktop: shell.as("desk-2"), host: "desktop" }), "the next window takes it");
});

test("where the page runs: the desktop app's desk window, or a tab; the shell's lease only from a desk window it knows", () => {
  const pilot = { lease() {}, release() {} };
  assert.equal(hostOf({ __RXN_DESKTOP__: { v: 1, role: "desk" } }), "desktop");
  assert.equal(hostOf({ __RXN_DESKTOP__: { v: 1, role: "block" } }), "tab", "a block's window never drives");
  assert.equal(hostOf({}), "tab");
  assert.equal(hostOf(null), "tab");
  assert.equal(desktopPilotOf({ __RXN_DESKTOP__: { v: 1, role: "desk", pilot } }), pilot);
  assert.equal(desktopPilotOf({ __RXN_DESKTOP__: { v: 2, role: "desk", pilot } }), null, "a bridge it does not know");
  assert.equal(desktopPilotOf({ __RXN_DESKTOP__: { v: 1, role: "desk", pilot: { lease() {} } } }), null);
});

// ---------- The journal ----------

test("the journal is a chain: a line changed or taken out shows", () => {
  let run = { journal: [], head: "" };
  run = withLine(run, 1, "start", { bot: "dca" });
  run = withLine(run, 2, "place", { price: "100000" });
  run = withLine(run, 3, "refused", { layer: "MANDATE", code: "LOSS" });
  assert.ok(journalWhole(run));
  assert.equal(journalWhole({ ...run, journal: [run.journal[0], run.journal[2]] }), false, "a line taken out");
  assert.equal(journalWhole({ ...run, journal: run.journal.map((l, i) => (i === 1 ? { ...l, detail: { price: "1" } } : l)) }), false, "a line changed");
});

// ---------- A DCA run ----------

const DCA_P = { coin: "BTC", szDecimals: 5, amountUsd: 20, everyHours: 4, buys: 6, dipSteps: 0, dipShare: 0.02, dipMultiplier: 1, priceCap: 105_000, stopLine: 80_000 };
function dcaMandate(over = {}) {
  return {
    ...draftMandate({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, runId: "0x0123456789abcdef", strategy: { id: "dca", version: 1, paramsHash: paramsHash(DCA_P) }, maxLossUsd: 100, stopLine: 80_000, markets: ["BTC"], now: NOW, keyValidUntil: NOW + 7 * DAY, ...over }),
    signature: SIG,
  };
}
const dcaRun = () => newRun({ bot: "dca", coin: "BTC", asset: 0, szDecimals: 5, host: "desktop", params: DCA_P, mandate: dcaMandate(), leverage: 1, now: NOW });
const view = (over = {}) => ({ now: NOW + 1000, mark: 100_000, bid: 100_000, ask: 100_001, position: 0, orders: [], bars: null, equity: 1000, ...over });
const BTC_GATE = (run, over = {}) => ({
  now: NOW + 1000,
  host: "desktop",
  markets: [{ asset: 0, coin: "BTC", facts: { coin: "BTC", openInterestUsd: 2e9, dayVolumeUsd: 3e9, depthUsd: 5e7 } }],
  run: { mandate: run.mandate, usage: { lostUsd: 0, dayLostUsd: 0, openRiskUsd: 0, heldNotionalUsd: 0, opensLastHour: 0 }, revoked: new Set(), venue: { network: "testnet", agent: AGENT, chainId: 421614 }, leverage: 1, exitRate: 0.00065, opens: true },
  tags: [PILOT_TAG],
  ownOids: new Set(),
  builder: null,
  ...over,
});
/** A send as the page turns it into the engine's action. */
function actionOf(send) {
  const spec = { kind: "place", grouping: send.place.grouping, builder: null, orders: send.place.orders.map((o) => ({ asset: 0, coin: "BTC", szDecimals: 5, ...o })) };
  return intentAction({ id: send.op, spec });
}

test("a DCA run's buy goes post-only at the bid with its stop line in the same action — the signer lets it go; without the stop it would not", () => {
  const run = dcaRun();
  assert.equal(run.journal[0].what, "start");
  const step = pilotTick(run, view());
  assert.equal(step.sends.length, 1);
  const send = step.sends[0];
  assert.equal(send.kind, "place");
  assert.ok(isPilotCloid(send.op, run.runId), "the run in its cloid");
  assert.equal(send.place.grouping, "normalTpsl");
  assert.deepEqual(send.place.orders.map((o) => [o.isBuy, o.reduceOnly, "limit" in o.kind ? o.kind.limit.tif : o.kind.trigger.triggerPx]), [[true, false, "Alo"], [false, true, "80000"]]);
  assert.equal(pilotSignProblem(actionOf(send), BTC_GATE(run)), null);
  const bare = { ...send, place: { grouping: "na", orders: [send.place.orders[0]] } };
  assert.equal(pilotSignProblem(actionOf(bare), BTC_GATE(run))?.code, "NO_STOP", "the stop must stand the moment it fills");
  const sent = sentRun(step.run, send, NOW + 1000);
  assert.deepEqual(sent.written, sendCloids(send), "every leg written before it goes");
  assert.equal(sent.opens.length, 1);
  assert.equal(sent.journal.at(-1).what, "place");
  assert.equal(answeredRun(sent, send, [{ kind: "resting" }, { kind: "waiting" }], null, NOW + 1500), sent, "resting: nothing more to do");
  const refused = answeredRun(sent, send, [{ kind: "error", detail: "Post only order would have immediately matched" }], null, NOW + 1500);
  assert.equal(refused.dca.resting, null, "not placed: the next step places again");
});

test("a DCA run counts what its buy filled — from the list as it fills, and by its id once it is gone", () => {
  let run = dcaRun();
  const step = pilotTick(run, view());
  run = sentRun(step.run, step.sends[0], NOW + 1000);
  const key = run.dca.resting.key;
  const size = run.dca.resting.size;
  const half = Number((size / 2).toFixed(5));
  const resting = { coin: "BTC", oid: 9, cloid: key, side: "buy", size: size - half, filled: half, reduceOnly: false, trigger: false };
  let next = pilotTick(run, view({ now: NOW + 5000, position: half, orders: [resting] }));
  assert.ok(Math.abs(next.run.dca.coins - half) < 1e-12, "the part filled counted");
  assert.notEqual(next.run.status, "stopped", "what it holds is what it bought");
  /* Gone from the list: asked by its id before anything else. */
  const gone = pilotTick(next.run, view({ now: NOW + 2000 + UNSEEN_MS, position: size, orders: [] }));
  assert.equal(gone.ask, key);
  const done = restingRead(gone.run, key, { status: "filled", originalSize: size, size: 0 }, NOW + 20_000);
  assert.ok(Math.abs(done.dca.coins - size) < 1e-12);
  assert.equal(done.dca.resting, null);
  assert.equal(done.dca.bought, 1);
});

test("a DCA run's market is its own: the person's order there, another executor's order of the run, a cancel not its own — each ends it", () => {
  const run = dcaRun();
  const persons = pilotTick(run, view({ orders: [{ coin: "BTC", oid: 1, cloid: null, side: "buy", size: 0.001, reduceOnly: false, trigger: false }] }));
  assert.equal(persons.run.end, "OUTSIDE");
  const theirReduce = pilotTick(run, view({ orders: [{ coin: "BTC", oid: 1, cloid: null, side: "sell", size: 0.001, reduceOnly: true, trigger: true, tpsl: "sl" }] }));
  assert.equal(theirReduce.run.status, "running", "a reduce-only order of theirs opens nothing");
  const elsewhere = pilotTick(run, view({ orders: [{ coin: "BTC", oid: 2, cloid: `0x${PILOT_TAG}0123456789abcdef00000700`, side: "buy", size: 0.001, reduceOnly: false, trigger: false }] }));
  assert.equal(elsewhere.run.end, "ELSEWHERE", "an order of this run it never wrote: another executor");
  const grown = pilotTick(run, view({ position: 0.01 }));
  assert.equal(grown.run.end, "OUTSIDE", "more on its market than it bought");
  let placed = pilotTick(run, view());
  placed = { ...placed, run: sentRun(placed.run, placed.sends[0], NOW + 1000) };
  const key = placed.run.dca.resting.key;
  const cancelled = restingRead(placed.run, key, { status: "canceled", originalSize: 0.0002, size: 0.0002 }, NOW + 20_000);
  assert.equal(cancelled.end, "ELSEWHERE", "its buy cancelled by someone else — «Stop all» on another device, or a hand");
  const own = restingRead({ ...placed.run, cancelling: [key] }, key, { status: "canceled", originalSize: 0.0002, size: 0.0002 }, NOW + 20_000);
  assert.equal(own.status, "running", "its own cancel");
});

test("a DCA run at its stop line: what could open goes, what it holds is closed reduce-only, and it ends once flat", () => {
  let run = { ...dcaRun(), dca: { ...dcaRun().dca, coins: 0.0004, cost: 40, first: 100_000, done: 2, bought: 2, nextAt: NOW + 4 * H } };
  /* Its one stop at the stop line rests on Hyperliquid (placed at the start): the coverage holds, the bot's own logic speaks. */
  const reserve = { coin: "BTC", oid: 8, cloid: null, side: "sell", size: 0.0006, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000 };
  const step = pilotTick(run, view({ mark: 79_900, bid: 79_900, position: 0.0004, orders: [reserve] }));
  assert.equal(step.run.status, "stopping");
  assert.equal(step.sends.length, 1);
  assert.deepEqual(step.sends[0].place.orders.map((o) => [o.isBuy, o.reduceOnly]), [[false, true]]);
  assert.equal(pilotSignProblem(actionOf(step.sends[0]), BTC_GATE(step.run, { run: { ...BTC_GATE(step.run).run, opens: false } })), null, "a way out goes with nothing open");
  const flat = pilotTick(step.run, view({ now: NOW + 9000, mark: 79_000, bid: 79_000, position: 0, orders: [reserve] }));
  assert.equal(flat.run.status, "stopped");
  assert.equal(flat.run.end, "STOP_LINE");
});

test("refusals of the signer: a day's loss pauses to the next UTC day, the loss limit ends the run, a market off the list skips, a missing stop ends it", () => {
  const run = dcaRun();
  const paused = refusedRun(run, { layer: "MANDATE", code: "DAILY", words: "day" }, NOW);
  assert.equal(paused.status, "paused");
  assert.equal(pilotTick(paused, view({ now: NOW + H })).run.status, "paused", "the same UTC day");
  const resumed = pilotTick(paused, view({ now: NOW + DAY }));
  assert.equal(resumed.run.journal.some((l) => l.what === "resume"), true);
  assert.equal(refusedRun(run, { layer: "MANDATE", code: "LOSS", words: "loss" }, NOW).end, "MANDATE");
  assert.equal(refusedRun(run, { layer: "MARKET", code: "DEPTH", words: "thin" }, NOW).status, "running");
  assert.equal(refusedRun(run, { layer: "GUARD", code: "NO_STOP", words: "stop" }, NOW).end, "REFUSED");
  assert.equal(refusedRun(run, { layer: "NEVER", code: "NEVER", words: "money" }, NOW).end, "REFUSED");
  const lined = refusedRun(run, { layer: "MANDATE", code: "PACE", words: "pace" }, NOW);
  assert.deepEqual(lined.journal.at(-1).detail, { layer: "MANDATE", code: "PACE" }, "the refusal and the check that refused, in the journal");
  assert.equal(pilotTick(run, view({ now: run.mandate.validUntil })).run.end, "EXPIRED");
});

test("a run that stops cancels only what could open: its stops on Hyperliquid stay", () => {
  const run = endRun(dcaRun(), "HAND", NOW);
  const entry = `0x${PILOT_TAG}0123456789abcdef00000100`;
  const stop = `0x${PILOT_TAG}0123456789abcdef00000101`;
  const orders = [
    { coin: "BTC", oid: 1, cloid: entry, side: "buy", size: 0.0002, reduceOnly: false, trigger: false },
    { coin: "BTC", oid: 2, cloid: stop, side: "sell", size: 0.0002, reduceOnly: true, trigger: true, tpsl: "sl" },
    { coin: "BTC", oid: 3, cloid: `0x${PILOT_TAG}fedcba987654321000000100`, side: "buy", size: 0.0002, reduceOnly: false, trigger: false },
  ];
  assert.deepEqual(openingCloids(run, orders), [entry]);
  assert.equal(run.journal.at(-1).what, "end");
  assert.equal(endRun(run, "STOP_ALL", NOW + 1), run, "stopped once");
});

// ---------- A trend run ----------

const TREND_P = { coin: "BTC", szDecimals: 5, frame: "1h", mode: "breakout", lookback: 10, atrStop: 2, trail: true, sides: "both", riskPerTradeUsd: 10, leverage: 3, maxNotionalUsd: 2000, takerRate: 0.00065 };
function trendRun() {
  const mandate = { ...draftMandate({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, runId: "0x00000000000000aa", strategy: { id: "trend", version: 1, paramsHash: paramsHash(TREND_P) }, maxLossUsd: 100, stopLine: null, riskPerTradeUsd: 10, markets: ["BTC"], now: NOW, keyValidUntil: NOW + 7 * DAY }), signature: SIG };
  return newRun({ bot: "trend", coin: "BTC", asset: 0, szDecimals: 5, host: "desktop", params: TREND_P, mandate, leverage: 3, now: NOW });
}
/** Flat candles, then one that closes above their range: a breakout up. */
function breakout() {
  const bars = [];
  for (let i = 0; i < 30; i += 1) bars.push({ t: NOW - (31 - i) * H, o: 100_000, h: 100_300, l: 99_700, c: 100_000 + (i % 2 ? 50 : -50) });
  bars.push({ t: NOW - H, o: 100_000, h: 101_200, l: 99_900, c: 101_000 });
  return bars;
}

test("a trend run's entry goes at the market with its ATR stop in the same action; filled, the stop leg is the run's — closed, it is taken off", () => {
  const run = trendRun();
  const step = pilotTick(run, view({ mark: 101_000, bid: 101_000, bars: breakout(), equity: 1000 }));
  assert.equal(step.sends.length, 1);
  const send = step.sends[0];
  assert.equal(send.place.grouping, "normalTpsl");
  assert.equal(send.place.orders[0].kind.limit.tif, "Ioc");
  assert.equal(send.place.orders[1].reduceOnly, true);
  const gate = BTC_GATE(step.run, { run: { ...BTC_GATE(step.run).run, leverage: 3 } });
  assert.equal(pilotSignProblem(actionOf(send), gate), null, "its risk to the stop within the person's per-trade risk");
  let sent = sentRun(step.run, send, NOW + 1000);
  sent = answeredRun(sent, send, [{ kind: "filled", size: Number(send.place.orders[0].size), averagePrice: 101_050 }, { kind: "waiting" }], null, NOW + 1200);
  assert.ok(sent.trend.position, "entered");
  assert.equal(sent.stopCloid, sendCloids(send)[1], "the stop leg on Hyperliquid");
  const size = sent.trend.position.size;
  const holding = pilotTick(sent, view({ now: NOW + 5000, mark: 101_100, position: size, bars: breakout() }));
  assert.equal(holding.run.status, "running");
  /* The stop fired on Hyperliquid while the page was closed: flat, the trade counted. */
  const closed = pilotTick(holding.run, view({ now: NOW + 9000, mark: 99_000, position: 0, bars: breakout(), orders: [] }));
  assert.equal(closed.run.trend.position, null);
  assert.equal(closed.run.trend.trades, 1);
  const leftover = pilotTick({ ...holding.run, trend: { ...holding.run.trend, position: null } }, view({ now: NOW + 9000, position: 0, bars: breakout(), orders: [{ coin: "BTC", oid: 4, cloid: sent.stopCloid, side: "sell", size, reduceOnly: true, trigger: true, tpsl: "sl" }] }));
  assert.deepEqual(leftover.sends, [{ kind: "cancel", cloids: [sent.stopCloid] }]);
  const unfilled = answeredRun(sentRun(step.run, send, NOW + 1000), send, [{ kind: "error", detail: "Order could not immediately match" }], null, NOW + 1200);
  assert.equal(unfilled.pending, null);
  assert.equal(unfilled.trend.position, null);
});

// ---------- Kept runs ----------

test("a kept run comes back only whole: its mandate, its parameters by their hash, its journal", () => {
  const run = dcaRun();
  assert.deepEqual(parseRun(JSON.parse(JSON.stringify(run))), JSON.parse(JSON.stringify(run)));
  assert.equal(parseRun({ ...run, params: { ...run.params, amountUsd: 50 } }), null, "other parameters than it signed");
  assert.equal(parseRun({ ...run, journal: [{ ...run.journal[0], what: "x" }] }), null, "a journal changed");
  assert.equal(parseRun({ ...run, mandate: { ...run.mandate, maxLossUsd: -1 } }), null);
  assert.equal(parseRun({ ...run, coin: "ETH" }), null);
  assert.equal(parseRun(null), null);
});

// ---------- The mandate signed in the wallet ----------

test("the mandate the wallet signs recovers to the account; a declined signature, another account, a contract's signature — no run", async () => {
  const { privateKeyToAccount } = await import("viem/accounts");
  const { signPilotMandate } = await import("./sign.ts");
  const wallet = privateKeyToAccount(`0x${"5".repeat(64)}`);
  const other = privateKeyToAccount(`0x${"6".repeat(64)}`);
  const { chainId: _, signature: __, ...draft } = { ...dcaMandate(), account: wallet.address.toLowerCase() };
  /* A wallet as a page sees it: it signs the JSON it is given, numbers as the JSON says them. */
  const provider = (signer, accounts = [wallet.address], decline = false) => ({
    async request({ method, params }) {
      if (method === "eth_accounts") return accounts;
      if (method === "eth_chainId") return "0x66eee";
      if (method !== "eth_signTypedData_v4") throw new Error(method);
      if (decline) throw Object.assign(new Error("no"), { code: 4001 });
      const typed = JSON.parse(params[1]);
      const { EIP712Domain: ___, ...types } = typed.types;
      const message = { ...typed.message, issuedAt: BigInt(typed.message.issuedAt), validUntil: BigInt(typed.message.validUntil), keyValidUntil: BigInt(typed.message.keyValidUntil) };
      return signer.signTypedData({ domain: typed.domain, types, primaryType: typed.primaryType, message });
    },
  });
  const ok = await signPilotMandate(provider(wallet), wallet.address, draft);
  assert.equal(ok.ok, true);
  assert.equal(ok.signed.chainId, 0x66eee, "the chain the wallet is on");
  assert.deepEqual(await signPilotMandate(provider(wallet, [wallet.address], true), wallet.address, draft), { ok: false, reason: "DECLINED" });
  assert.deepEqual(await signPilotMandate(provider(wallet, [other.address]), wallet.address, draft), { ok: false, reason: "ACCOUNT" });
  assert.deepEqual(await signPilotMandate(provider(other), wallet.address, draft), { ok: false, reason: "CONTRACT_SIGNER" }, "a signature that does not recover to the account");
});

// ---------- Stops: a stop is final, nothing counted twice, a stop on every fill ----------

/** What the page read, as the store hands it to the gate. */
function readOf(over = {}) {
  return {
    now: NOW + 1000,
    host: "desktop",
    network: "testnet",
    agent: AGENT,
    open: true,
    builder: null,
    markets: [{ asset: 0, coin: "BTC", facts: { coin: "BTC", openInterestUsd: 2e9, dayVolumeUsd: 3e9, depthUsd: 5e7 } }],
    mark: () => 100_000,
    exitRate: 0.00065,
    held: new Map([["BTC", { coins: 0, orders: [] }]]),
    leverage: () => 1,
    stale: new Set(),
    revoked: new Set(),
    tags: [PILOT_TAG],
    ...over,
  };
}
const gateCheck = (run, send, read) => {
  const action = actionOf(send);
  return pilotSignProblem(action, runGate(run, read, actionCloids(action)));
};

test("a stop is final: a step that awaited never brings a stopped run back, and the signer then refuses its entries", () => {
  const run = dcaRun();
  const step = pilotTick(run, view());
  const stopped = endRun(run, "STOP_ALL", NOW + 500);
  /* The step was computed before «Stop all» and is written back after it. */
  assert.equal(mergeRun(stopped, step.run).status, "stopped");
  assert.equal(mergeRun(stopped, step.run).end, "STOP_ALL");
  assert.equal(mergeRun(run, step.run), step.run, "a live run takes its step");
  const refusal = gateCheck(stopped, step.sends[0], readOf());
  assert.equal(refusal?.layer, "RUN", "nothing of a stopped run opens");
  /* Revoked on this device: the mandate itself says no. */
  const revoked = gateCheck({ ...run, status: "running" }, step.sends[0], readOf({ revoked: new Set([`${ACCOUNT.toLowerCase()}:${run.runId}`]) }));
  assert.ok(revoked && (revoked.code === "STOPPED" || revoked.code === "REVOKED"), JSON.stringify(revoked));
});

test("a DCA through the gate, $12 × 2 under a $35 ceiling: the buy being signed is not counted twice — it goes; counted twice it would not", () => {
  const p = { ...DCA_P, amountUsd: 12, everyHours: 1, buys: 2 };
  assert.equal(dcaHeld(p), 37, "what it may hold now: each buy raised a lot at the cap ($1.10), and one $10 order more");
  /* The testnet run was signed under $35 — what the engine counted then; the gate holds it to that. */
  const m = { ...draftMandate({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, runId: "0x0123456789abcdef", strategy: { id: "dca", version: 1, paramsHash: paramsHash(p) }, maxLossUsd: 30, stopLine: 80_000, maxNotionalUsd: 35, maxLeverage: 1, markets: ["BTC"], now: NOW, keyValidUntil: NOW + 7 * DAY }), signature: SIG };
  let run = newRun({ bot: "dca", coin: "BTC", asset: 0, szDecimals: 5, host: "desktop", params: p, mandate: m, leverage: 1, now: NOW });
  /* The first buy: placed through the gate, filled. */
  let step = pilotTick(run, view());
  assert.equal(gateCheck(step.run, step.sends[0], readOf()), null);
  run = sentRun(step.run, step.sends[0], NOW + 1000);
  run = answeredRun(run, step.sends[0], [{ kind: "resting" }, { kind: "waiting" }], null, NOW + 1500);
  const first = run.dca.resting;
  run = restingRead(run, first.key, { status: "filled", originalSize: first.size, size: 0 }, NOW + 60_000);
  assert.equal(run.dca.bought, 1);
  /* An hour on: the second buy, with the first held on Hyperliquid and its stop resting. */
  const stopLeg = { coin: "BTC", oid: 5, cloid: sendCloids(step.sends[0])[1], side: "sell", size: first.size, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000 };
  const held = new Map([["BTC", { coins: first.size, orders: [stopLeg] }]]);
  step = pilotTick(run, view({ now: NOW + 3_600_000 + 2000, position: first.size, orders: [stopLeg] }));
  assert.equal(step.sends.length, 1);
  const second = step.sends[0];
  assert.ok(second.opens);
  const read = readOf({ now: NOW + 3_600_000 + 2000, held });
  assert.equal(gateCheck(step.run, second, read), null, "$12 held + $12 signed = $24 ≤ $35");
  /* The old way — the buy written as resting and counted again as the order: $36 > $35, the DCA would stop itself. */
  const twice = pilotSignProblem(actionOf(second), runGate(step.run, read, new Set()));
  assert.equal(twice?.code, "NOTIONAL");
});

test("the gate: a position that changed opens nothing until its fills are read; Hyperliquid's leverage unread or not isolated opens nothing", () => {
  const run = dcaRun();
  const step = pilotTick(run, view());
  assert.equal(gateCheck(step.run, step.sends[0], readOf({ stale: new Set([run.runId]) }))?.code, "STOPPED");
  assert.equal(gateCheck(step.run, step.sends[0], readOf({ leverage: () => null }))?.code, "LEVERAGE_UNREAD");
  assert.equal(gateCheck(step.run, step.sends[0], readOf({ leverage: () => 2 }))?.code, "LEVERAGE", "Hyperliquid's leverage above the mandate's");
  assert.equal(runGate(step.run, readOf({ agent: null })), null, "no key here: no gate, nothing signs");
});

test("the gate says where it runs and each market's mark and lot — a DCA runs from desktop or tab on Hyperliquid perps, while desktop-only bots are refused from a tab; its builder fee is the engine's rate", () => {
  const run = dcaRun();
  const step = pilotTick(run, view());
  assert.equal(gateCheck(step.run, step.sends[0], readOf()), null, "the desktop app");
  assert.equal(gateCheck(step.run, step.sends[0], readOf({ host: "tab" })), null, "a tab: live Hyperliquid perps DCA runs here too");
  const deskOnly = { ...step.run, mandate: { ...step.run.mandate, strategy: { ...step.run.mandate.strategy, id: "earnings" } } };
  assert.equal(gateCheck(deskOnly, step.sends[0], readOf({ host: "tab" }))?.code, "HOST", "a desktop-only bot from a tab: refused by the signer");
  const gate = runGate(step.run, readOf({ markets: [{ asset: 0, coin: "BTC", facts: null, growth: false, szDecimals: 5 }], mark: (c) => (c === "BTC" ? 101_000 : null) }));
  assert.equal(gate.host, "desktop");
  assert.deepEqual(gate.markets, [{ asset: 0, coin: "BTC", facts: null, growth: false, szDecimals: 5, mark: 101_000 }]);
  assert.equal(runGate(null, readOf({ host: "tab" })).host, "tab", "«Stop all» too");
  const store = readFileSync(new URL("./store.ts", import.meta.url), "utf8");
  assert.match(store, /tenthsBps: botTenths\(taker \? 'ioc' : 'alo', growth\)/, "the executor's builder fee is the engine's rate, the one its signer holds it to");
  assert.match(store, /host: get\(\)\.host,/);
  assert.match(store, /growth: m\.growth === true, szDecimals: m\.szDecimals/);
});

test("the same refusal twice holds the run 15 minutes instead of asking every step; the journal says it once", () => {
  let run = dcaRun();
  const lines = run.journal.length;
  run = refusedRun(run, { layer: "MARKET", code: "DEPTH", words: "thin" }, NOW + 1000);
  run = refusedRun(run, { layer: "MARKET", code: "DEPTH", words: "thin" }, NOW + 12_000);
  assert.equal(run.journal.length, lines + 2, "one «refused», one «hold»");
  assert.deepEqual(run.journal.map((l) => l.what).slice(-2), ["refused", "hold"]);
  assert.equal(run.holdUntil, NOW + 12_000 + HOLD_MS);
  assert.equal(pilotTick(run, view({ now: NOW + 60_000 })).sends.length, 0, "no new entry while it holds");
  assert.equal(pilotTick(run, view({ now: NOW + 13_000 + HOLD_MS })).sends.length, 1, "after it, the next step asks again");
  run = refusedRun(run, { layer: "MARKET", code: "DEPTH", words: "thin" }, NOW + 20_000);
  assert.equal(run.journal.length, lines + 2, "the same refusal again is counted, not written again");
});

test("the journal keeps its start, fills and stops however long it grows", () => {
  let run = dcaRun();
  for (let i = 0; i < 700; i += 1) run = lined(run, NOW + i, "resume", { i });
  assert.equal(run.journal.length, 500);
  assert.ok(!run.journal.some((l) => l.what === "start"), "the chain lets its oldest lines go");
  assert.equal(run.marks[0].what, "start", "the milestones keep it");
  assert.equal(parseRun(JSON.parse(JSON.stringify(run)))?.runId, run.runId, "and the run reads back whole");
});

test("a stop on every fill: a held DCA without its stop gets one apart at once — through the signer as a way out; if it cannot be placed, the position is closed", () => {
  let run = { ...dcaRun(), dca: { ...dcaRun().dca, coins: 0.0004, cost: 40, first: 100_000, done: 2, bought: 2, nextAt: NOW + 4 * H } };
  const bare = pilotTick(run, view({ position: 0.0004, orders: [] }));
  assert.equal(bare.sends.length, 1);
  const guard = bare.sends[0];
  assert.equal(guard.why, "GUARD");
  assert.deepEqual(guard.place.orders.map((o) => [o.isBuy, o.reduceOnly, o.kind.trigger?.triggerPx, o.size]), [[false, true, "80000", "0.0004"]]);
  assert.equal(gateCheck(bare.run, guard, readOf({ held: new Map([["BTC", { coins: 0.0004, orders: [] }]]) })), null, "a stop only reduces: it goes");
  run = sentRun(bare.run, guard, NOW + 1000);
  assert.equal(pilotTick(run, view({ now: NOW + 2000, position: 0.0004, orders: [] })).sends.length, 0, "waited for while it is on its way");
  const failed = answeredRun(run, guard, [{ kind: "error", detail: "Reduce only order would increase position" }], null, NOW + 1500);
  assert.equal(failed.status, "stopping");
  assert.equal(failed.end, "GUARD");
  assert.match(failed.words, /closed/);
  const close = pilotTick(failed, view({ now: NOW + 3000, position: 0.0004, orders: [] }));
  assert.deepEqual(close.sends[0].place.orders.map((o) => [o.isBuy, o.reduceOnly, o.kind.limit?.tif]), [[false, true, "Ioc"]]);
  assert.equal(pilotTick(close.run, view({ now: NOW + 3000 + GUARD_WAIT_MS / 2, position: 0.0004, orders: [] })).sends.length, 0, "the close is not asked again at once");
  assert.equal(pilotTick(close.run, view({ now: NOW + 9000, position: 0, orders: [] })).run.end, "GUARD", "flat: the run ends, said why");
  /* Covered by its stops — no stop apart. */
  const covered = pilotTick(run, view({ now: NOW + 3000 + GUARD_WAIT_MS, position: 0.0004, orders: [{ coin: "BTC", oid: 9, cloid: null, side: "sell", size: 0.0004, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000 }] }));
  assert.ok(covered.sends.every((x) => x.why !== "GUARD"));
});

test("a DCA starts with one stop at its stop line on all it may ever hold", () => {
  const run = dcaRun();
  const out = startSends(run);
  assert.equal(out.sends.length, 1);
  const s = out.sends[0];
  assert.equal(s.why, "STOP_LINE_SET");
  assert.ok(isPilotCloid(s.op, run.runId));
  assert.deepEqual(s.place.orders.map((o) => [o.isBuy, o.reduceOnly, o.kind.trigger?.triggerPx]), [[false, true, "80000"]]);
  assert.ok(Math.abs(Number(s.place.orders[0].size) - dcaReserveCoins(DCA_P)) < 1e-5);
  assert.equal(gateCheck(out.run, s, readOf()), null, "a reduce-only stop: a way out");
  const refused = answeredRun(sentRun(out.run, s, NOW), s, [{ kind: "error", detail: "Reduce only order would increase position" }], null, NOW + 100);
  assert.equal(refused.status, "running", "Hyperliquid may refuse it with nothing held: the stop on each fill still holds");
  assert.equal(startSends(trendRun()).sends.length, 0, "a trend's stop goes with each entry");
});

// ---------- More stops: nothing left resting, no stop left behind, a stop is a stop, a stop found by its price ----------

/** Any send as the page turns it into the engine's action — a place, a cancel by cloid or by id, a stop moved. */
function actionOfSend(send) {
  if (send.kind === "place") return actionOf(send);
  const id = `0x${PILOT_TAG}0123456789abcdefffffff00`;
  if (send.kind === "cancel") return intentAction({ id, spec: { kind: "cancel", by: "cloid", cancels: send.cloids.map((cloid) => ({ asset: 0, coin: "BTC", cloid })) } });
  if (send.kind === "cancelOid") return intentAction({ id, spec: { kind: "cancel", by: "oid", cancels: send.oids.map((oid) => ({ asset: 0, coin: "BTC", oid })) } });
  return intentAction({ id, spec: { kind: "modify", target: send.target, order: { asset: 0, coin: "BTC", szDecimals: 5, ...send.order }, keepCloid: typeof send.target === "string" ? send.target : null } });
}
const signs = (run, send, read) => {
  const action = actionOfSend(send);
  return pilotSignProblem(action, runGate(run, read, actionCloids(action)));
};
const slStop = (over = {}) => ({ coin: "BTC", oid: 11, cloid: null, side: "sell", size: 0.0004, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000, ...over });

test("a buy the signer refused before it went is not left resting: the run reads at the calm pace on hold or paused, and places again after", () => {
  const run = dcaRun();
  const step = pilotTick(run, view());
  assert.ok(step.run.dca.resting, "written as resting before it goes");
  assert.equal(runBusy(step.run, NOW + 1000, false), true, "a buy on its way: the account read every 3 s");
  const thin = { layer: "MARKET", code: "DEPTH", words: "thin" };
  let r = refusedRun(step.run, thin, NOW + 1000, step.sends[0]);
  assert.equal(r.dca.resting, null, "it never went: nothing rests");
  assert.equal(runBusy(r, NOW + 1000, false), false);
  const again = pilotTick(r, view({ now: NOW + 4000 }));
  assert.equal(again.sends.length, 1, "the next step asks again");
  r = refusedRun(again.run, thin, NOW + 4000, again.sends[0]);
  assert.ok(r.holdUntil > NOW + 4000, "the same refusal twice: on hold");
  assert.equal(r.dca.resting, null);
  assert.equal(runBusy(r, NOW + 5000, false), false, "on hold: the calm pace");
  assert.equal(runBusy({ ...refusedRun(run, { layer: "MANDATE", code: "DAILY", words: "day" }, NOW + 1000, step.sends[0]) }, NOW + 5000, false), false, "paused for the day: the calm pace");
  assert.equal(runBusy({ ...r, holdUntil: null, guarding: { op: "0x1", at: NOW } }, NOW + 5000, false), true, "a stop apart on its way: often");
  assert.equal(runBusy(r, NOW + 5000, true), true, "a position changed: its fills read at once");
  assert.equal(pilotTick(r, view({ now: NOW + 5000 + HOLD_MS })).sends.length, 1, "after the hold it places again");
  /* A trend's entry refused: its entry on its way let go. */
  const t = pilotTick(trendRun(), view({ mark: 101_000, bid: 101_000, bars: breakout(), equity: 1000 }));
  assert.ok(t.run.pending);
  assert.equal(refusedRun(t.run, thin, NOW + 1000, t.sends[0]).pending, null);
});

test("on hold or paused a run opens nothing, and its ways out go: a DCA's stop line closes it", () => {
  const holding = { ...dcaRun(), dca: { ...dcaRun().dca, coins: 0.0004, cost: 40, first: 100_000, done: 2, bought: 2, nextAt: NOW }, holdUntil: NOW + HOLD_MS };
  const reserve = slStop({ size: 0.0006 });
  assert.equal(pilotTick(holding, view({ position: 0.0004, orders: [reserve] })).sends.length, 0, "a buy due: none on hold");
  const atLine = view({ mark: 79_900, bid: 79_900, position: 0.0004, orders: [reserve] });
  const held = pilotTick(holding, atLine);
  assert.equal(held.run.status, "stopping");
  assert.deepEqual(held.sends.map((x) => x.place.orders[0].reduceOnly), [true], "its close goes on hold");
  const paused = pilotTick({ ...holding, holdUntil: null, status: "paused", pausedAt: NOW }, atLine);
  assert.equal(paused.run.status, "stopping", "and paused for the day");
});

test("no stop left behind: a DCA stopped before its first fill has its stop line taken off — the signer lets a stop go only with nothing held", () => {
  const start = startSends(dcaRun());
  const run = sentRun(start.run, start.sends[0], NOW);
  const reserve = slStop({ cloid: sendCloids(start.sends[0])[0], size: Number(start.sends[0].place.orders[0].size) });
  assert.deepEqual(stopsLeft(run, [reserve], 0), [], "live: its stop line stays before its first buy");
  const stopped = endRun(run, "STOP_ALL", NOW + 1000);
  const left = stopsLeft(stopped, [reserve], 0);
  assert.deepEqual(left.map((o) => o.oid), [11]);
  const sends = stopsOffSends(left);
  assert.deepEqual(sends, [{ kind: "cancel", cloids: [reserve.cloid], why: "STOPS_LEFT" }]);
  const flat = readOf({ held: new Map([["BTC", { coins: 0, orders: [reserve] }]]) });
  assert.equal(signs(stopped, sends[0], flat), null, "nothing held: it goes");
  const holding = readOf({ held: new Map([["BTC", { coins: 0.0002, orders: [reserve] }]]) });
  assert.equal(signs(stopped, sends[0], holding)?.code, "STOP_HELD", "something held: the stop stays");
  assert.deepEqual(stopsLeft(stopped, [reserve], 0.0002), [], "and the page does not ask");
  const entry = { coin: "BTC", oid: 12, cloid: pilotOperation(stopped.runId, 5), side: "buy", size: 0.0002, reduceOnly: false, trigger: false };
  assert.deepEqual(stopsLeft(stopped, [reserve, entry], 0), [], "a buy of it still resting: a fill on its way would need it");
  assert.equal(sentRun(stopped, sends[0], NOW + 2000).journal.at(-1).what, "stops_off");
});

test("no stop left behind after «…and close»: stop legs kept without a cloid are found at the stop line and taken off by id; the person's never", () => {
  const run = endRun({ ...dcaRun(), dca: { ...dcaRun().dca, coins: 0.0004, cost: 40, first: 100_000, done: 2, bought: 2 } }, "STOP_ALL", NOW);
  const legs = [
    slStop({ oid: 21, size: 0.0002 }),
    slStop({ oid: 22, size: 0.0002, cloid: legCloid(pilotOperation(run.runId, 3), 1) }),
    slStop({ oid: 23, triggerPx: 75_000 }),
    slStop({ oid: 24, tpsl: "tp", triggerPx: 120_000 }),
  ];
  const left = stopsLeft(run, legs, 0);
  assert.deepEqual(left.map((o) => o.oid).sort(), [21, 22]);
  const sends = stopsOffSends(left);
  assert.deepEqual(sends.map((x) => x.kind), ["cancel", "cancelOid"]);
  const read = readOf({ held: new Map([["BTC", { coins: 0, orders: legs }]]) });
  for (const x of sends) assert.equal(signs(run, x, read), null, x.kind);
  assert.equal(signs(run, { kind: "cancelOid", oids: [23] }, read)?.code, "NOT_OWN", "the person's stop at a price of their own is never the bot's");
  assert.deepEqual(stopsLeft(run, legs, 0, true).map((o) => o.oid), [22], "another run on the market: only its own by cloid");
});

test("a stop is a stop: a take-profit resting on a held DCA is no stop — the fill gets one apart", () => {
  const run = { ...dcaRun(), dca: { ...dcaRun().dca, coins: 0.0004, cost: 40, first: 100_000, done: 2, bought: 2, nextAt: NOW + 4 * H } };
  const tp = slStop({ tpsl: "tp", triggerPx: 120_000 });
  const step = pilotTick(run, view({ position: 0.0004, orders: [tp] }));
  assert.equal(step.sends[0]?.why, "GUARD");
});

test("a trend's stop found by its price when Hyperliquid kept no cloid on the stop leg: trailed and taken off by Hyperliquid's id; a refusal keeps the stop and the run", () => {
  const step = pilotTick(trendRun(), view({ mark: 101_000, bid: 101_000, bars: breakout(), equity: 1000 }));
  const send = step.sends[0];
  let run = sentRun(step.run, send, NOW + 1000);
  run = answeredRun(run, send, [{ kind: "filled", size: Number(send.place.orders[0].size), averagePrice: 101_050 }, { kind: "waiting" }], null, NOW + 1200);
  const size = run.trend.position.size;
  const stopPx = run.stopPx;
  assert.equal(stopPx, run.trend.position.stop);
  /* The stop leg rests with no cloid, at the stop's price. */
  const leg = slStop({ oid: 77, size, triggerPx: stopPx });
  const seen = pilotTick(run, view({ now: NOW + 20_000, mark: 101_100, position: size, bars: breakout(), orders: [leg] }));
  assert.equal(seen.run.stopOid, 77);
  assert.equal(seen.run.stopCloid, null);
  assert.equal(seen.run.journal.at(-1).what, "stop_by_price");
  assert.equal(seen.sends.length, 0, "covered: no stop apart");
  /* A new candle: the trail moves it by Hyperliquid's id — on hold too. */
  const bars = [...breakout(), { t: NOW, o: 101_000, h: 103_000, l: 100_900, c: 102_800 }];
  const trailView = view({ now: NOW + H + 1000, mark: 102_800, position: size, bars, orders: [leg] });
  const trail = pilotTick(seen.run, trailView);
  const move = trail.sends.find((x) => x.kind === "modify");
  assert.ok(move, JSON.stringify(trail.sends));
  assert.equal(move.target, 77);
  assert.ok(pilotTick({ ...seen.run, holdUntil: NOW + 2 * H }, trailView).sends.some((x) => x.kind === "modify"), "on hold the trail goes");
  const read = readOf({ now: NOW + H + 1000, held: new Map([["BTC", { coins: size, orders: [leg] }]]) });
  assert.equal(signs(trail.run, move, read), null, "its own stop by id, moved closer");
  const persons = readOf({ now: NOW + H + 1000, held: new Map([["BTC", { coins: size, orders: [slStop({ oid: 88, size, triggerPx: 95_000 })] }]]) });
  assert.equal(signs(trail.run, { ...move, target: 88 }, persons)?.code, "NOT_OWN", "a stop of the person's at a price of their own is not the run's");
  /* The signer would not move it: the stop stands, the run goes on — not «REFUSED». */
  const kept = refusedRun(trail.run, { layer: "GUARD", code: "STOP_UNKNOWN", words: "not shown" }, NOW + H + 2000, move);
  assert.equal(kept.status, "running");
  assert.equal(kept.end, null);
  assert.equal(kept.trend.position.stop, stopPx, "the run's word on its stop is the one standing");
  assert.equal(kept.journal.at(-1).what, "stop_kept");
  /* Moved: its price the new one; then flat — its stop taken off by id. */
  const moved = answeredRun(sentRun(trail.run, move, NOW + H + 1500), move, [{ kind: "success" }], null, NOW + H + 2000);
  const newPx = Number(move.order.kind.trigger.triggerPx);
  assert.equal(moved.stopPx, newPx);
  const flat = pilotTick(moved, view({ now: NOW + H + 30_000, mark: newPx, position: 0, bars, orders: [{ ...leg, triggerPx: newPx }] }));
  assert.deepEqual(flat.sends, [{ kind: "cancelOid", oids: [77] }]);
  assert.equal(signs(flat.run, flat.sends[0], readOf({ held: new Map([["BTC", { coins: 0, orders: [{ ...leg, triggerPx: newPx }] }]]) })), null, "flat: its leftover stop goes");
});

// ---------- The page's notes of the first live run ----------

/** The live run of 10.11 in small: one buy filled, «Stop all and close» — the close's fill comes after the run's end. */
function closedByStopAll() {
  const held = { ...dcaRun(), dca: { ...dcaRun().dca, coins: 0.0002, cost: 20, first: 100_000, done: 1, bought: 1 } };
  const buy = { time: NOW + 10_000, side: "buy", size: 0.0002, closedPnl: 0, fee: 0.003, builderFee: 0.002, key: "1:1" };
  const END = NOW + 180_000;
  const run = endRun(withMoney(held, [buy], []), "STOP_ALL", END);
  const close = { time: END + 2_000, side: "sell", size: 0.0002, closedPnl: 0.03, fee: 0.009, builderFee: 0.004, key: "2:2" };
  return { run, buy, close, END };
}

test("the page's notes: a run closed by «Stop all and close» reads its money once more — the close's fill and fees count, then it is settled", () => {
  const { run, buy, close, END } = closedByStopAll();
  assert.ok(Math.abs(run.fees - 0.005) < 1e-12 && Math.abs(run.realised + 0.005) < 1e-12, "what the card showed: the buy's fees alone");
  assert.equal(runSettling(run, END + 1_000), true, "just ended and not settled: the account is read at the busy pace");
  assert.equal(runSettling(run, END + SETTLE_BUSY_MS + 1), false, "then at the calm one");
  /* The close's fill not in Hyperliquid's list yet: read, not settled. */
  const early = endedMoney(run, [buy], [], { position: 0, now: END + 1_000 });
  assert.equal(early.settledAt ?? null, null, "flat on Hyperliquid but its fills say it holds: read again");
  /* Still held on Hyperliquid («Stop» alone): its money is kept fresh, never settled. */
  const kept = endedMoney(run, [buy], [{ time: END + 3_600_000, usdc: -0.01, key: "f1" }], { position: 0.0002, now: END + 3_700_000 });
  assert.equal(kept.settledAt ?? null, null);
  assert.equal(kept.funding.length, 1, "funding of what it still holds is its own");
  /* Both fills in the list, the market flat: the whole result, once. */
  const done = endedMoney(run, [buy, close], [], { position: 0, now: END + SETTLE_MS });
  assert.equal(done.settledAt, END + SETTLE_MS);
  assert.ok(Math.abs(done.fees - 0.018) < 1e-12, `fees ${done.fees}`);
  assert.ok(Math.abs(done.realised - 0.012) < 1e-12, `realised ${done.realised}`);
  assert.equal(done.fills.length, 2);
  assert.deepEqual(Object.keys(done.fills[1]).sort(), ["builderFee", "closedPnl", "fee", "key", "side", "size", "time"], "kept with what it did to the position: the next read goes on from it");
  assert.equal(done.journal.at(-1).what, "settled");
  assert.equal(journalWhole(done), true);
  assert.equal(runSettling(done, END + SETTLE_MS + 1), false);
  assert.equal(endedMoney(done, [buy, close, { ...close, time: END + 9_000, key: "3:3" }], [], { position: 0, now: END + 60_000 }), done, "settled: nothing more is its own");
  assert.ok(parseRun(JSON.parse(JSON.stringify(done))), "kept and read back");
  /* The card: a settled run holds nothing, whatever its own count of coins says — no price moves its result. */
  const count = heldByRun({ dca: done.dca, stopLine: DCA_P.stopLine, trend: null });
  assert.equal(count.coins, 0.0002, "its own count still names the coins it bought");
  assert.equal(runResult({ realised: done.realised, coins: done.settledAt ? 0 : count.coins, entry: count.entry, mark: 90_000 }).net, done.realised);
});

test("the page's notes: an ended run's fills too fresh to be whole wait; the person's later trades and another run's fills are never its own; a live run is read as ever", () => {
  const { run, buy, close, END } = closedByStopAll();
  /* Ended with no fill at all (stopped before its first buy): settled once Hyperliquid's list had a moment to show one. */
  const bare = endRun(dcaRun(), "HAND", END);
  assert.equal(endedMoney(bare, [], [], { position: 0, now: END + SETTLE_MS - 1 }).settledAt ?? null, null, "a fill of its last moment may not be listed yet");
  assert.equal(endedMoney(bare, [], [], { position: 0, now: END + SETTLE_MS }).settledAt, END + SETTLE_MS);
  /* The person bought the market by hand an hour after the run went flat — and a new run holds it now. */
  const hand = { time: END + 3_600_000, side: "buy", size: 0.001, closedPnl: 0, fee: 0.5, builderFee: 0, key: "9:9" };
  const done = endedMoney(run, [buy, close, hand], [{ time: END + 2 * 3_600_000, usdc: -0.4, key: "f2" }], { position: 0.001, now: END + 3 * 3_600_000 });
  assert.equal(done.settledAt, END + 3 * 3_600_000, "flat after its end by its own fills: settled, whatever the market holds now");
  assert.equal(done.fills.length, 2);
  assert.equal(done.funding.length, 0, "funding of the later position is not its own");
  assert.ok(Math.abs(done.realised - 0.012) < 1e-12);
  /* A live run: every fill of its market since it began, no end to look for. */
  const live = { ...dcaRun(), dca: run.dca };
  const read = endedMoney(live, [buy], [], { position: 0.0002, now: NOW + 20_000 });
  assert.equal(read.settledAt ?? null, null);
  assert.equal(read.fills.length, 1);
  assert.equal(runSettling(live, NOW + 20_000), false);
});

test("the page's notes: «Started» is said only while the run it started still goes", () => {
  const run = dcaRun();
  assert.equal(runStillOn([run], run.runId), true);
  assert.equal(runStillOn([{ ...run, status: "paused" }], run.runId), true);
  assert.equal(runStillOn([endRun(run, "STOP_ALL", NOW + 1)], run.runId), false, "stopped: the line goes");
  assert.equal(runStillOn([], run.runId), false, "removed");
  assert.equal(runStillOn([run], null), false);
});

// ---------- A long history: the money is read on from the last row seen ----------

test("a long history: a run's money is read on from the last row Hyperliquid gave — never again from its start; a full page is not the whole", () => {
  const { run, buy, close, END } = closedByStopAll();
  const row = (f, coin = "BTC") => ({ ...f, coin });
  /* A run kept before this: no word on where its reads stand — from its start, once. */
  assert.deepEqual(moneyFrom(run), { fills: run.startedAt, funding: run.startedAt });
  /* The first read: its buy, and other markets' fills after it — the account trades a lot. */
  const others = Array.from({ length: 5 }, (_, i) => row({ time: NOW + 20_000 + i, side: "buy", size: 1, closedPnl: 0, fee: 0.1, builderFee: 0, key: `o:${i}` }, "SOL"));
  const first = moneyRead(run, { fills: [row(buy), ...others], funding: [{ time: NOW + 15_000, usdc: -0.01, key: "f0", coin: "BTC" }, { time: NOW + 16_000, usdc: -9, key: "f1", coin: "SOL" }] }, { position: 0.0002, now: END + 1_000 });
  assert.equal(first.fills.length, 1, "only its market's");
  assert.equal(first.funding.length, 1);
  assert.deepEqual(moneyFrom(first), { fills: NOW + 20_004, funding: NOW + 16_000 }, "the next read starts at the last row seen — another market's too");
  assert.equal(first.settledAt ?? null, null);
  /* The next read gives only what is new: the close. The run's money is its buy and its close. */
  const next = moneyRead(first, { fills: [others[4], row(close)], funding: [] }, { position: 0, now: END + SETTLE_MS });
  assert.equal(next.fills.length, 2);
  assert.ok(Math.abs(next.fees - 0.018) < 1e-12, `fees ${next.fees}`);
  assert.ok(Math.abs(next.realised - 0.012 - -0.01) < 1e-12, `realised ${next.realised}`);
  assert.equal(next.settledAt, END + SETTLE_MS, "flat by all its fills, old and new: settled");
  assert.deepEqual(moneyFrom(next).fills, close.time);
  /* The same rows read twice (the read starts at the last row's own millisecond) are counted once. */
  const again = moneyRead(first, { fills: [others[4], row(close)], funding: [{ time: NOW + 16_000, usdc: -9, key: "f1", coin: "SOL" }] }, { position: 0.0002, now: END + 2_000 });
  assert.equal(moneyRead(again, { fills: [row(close)], funding: [] }, { position: 0.0002, now: END + 3_000 }).fills.length, 2);
  /* A full page: Hyperliquid cut its answer — more is to come, nothing is settled on it, and the next read goes on. */
  const page = Array.from({ length: FILLS_PAGE }, (_, i) => row({ time: END + 5_000 + i, side: "buy", size: 1, closedPnl: 0, fee: 0, builderFee: 0, key: `p:${i}` }, "SOL"));
  assert.equal(moneyMore({ fills: page, funding: [] }), true);
  assert.equal(moneyMore({ fills: page.slice(1), funding: [] }), false);
  const cut = moneyRead(first, { fills: page, funding: [] }, { position: 0, now: END + 60_000 });
  assert.equal(cut.settledAt ?? null, null, "its close may be past the cut");
  const bare = endRun(dcaRun(), "HAND", END);
  assert.equal(moneyRead(bare, { fills: page, funding: [] }, { position: 0, now: END + 60_000 }).settledAt ?? null, null, "flat, and not one fill of its own in the page — still not the whole answer");
  assert.equal(moneyRead(bare, { fills: page.slice(1), funding: [] }, { position: 0, now: END + 60_000 }).settledAt, END + 60_000);
  assert.equal(moneyFrom(cut).fills, END + 5_000 + FILLS_PAGE - 1);
  const rest = moneyRead(cut, { fills: [page.at(-1), row({ ...close, time: END + 9_000_000 })], funding: [] }, { position: 0, now: END + 9_100_000 });
  assert.equal(rest.settledAt, END + 9_100_000, "read on to its close, however many fills the account made meanwhile");
  assert.equal(rest.fills.length, 2);
  /* A live run reads the same way: every fill once, the mandate's count whole. */
  const live = { ...dcaRun(), dca: run.dca };
  const l1 = moneyRead(live, { fills: [row(buy)], funding: [] }, { position: 0.0002, now: NOW + 20_000 });
  const l2 = moneyRead(l1, { fills: [row(buy)], funding: [] }, { position: 0.0002, now: NOW + 40_000 });
  assert.equal(l2.fills.length, 1);
  assert.equal(l2.fees, l1.fees);
  assert.ok(parseRun(JSON.parse(JSON.stringify(next))), "kept and read back");
});

// ---------- The journal for a reader (no technical text on the page) ----------

test("the journal for a reader: every kind of line the executor writes reads as words — or is its own bookkeeping, by name; never a code on the card", () => {
  /* Every kind the runner writes, read off its source: a new kind without words fails here. */
  const source = readFileSync(new URL("./runner.ts", import.meta.url), "utf8");
  const kinds = new Set([...source.matchAll(/lined\((?:[^()]|\([^()]*\))*?, '([a-z_]+)'/g)].map((m) => m[1]));
  for (const kind of ["place", "guard", "stop_line_set", "close", "stops_off", "cancel", "move_stop", "stop_kept", "refused", "end", "settled", "start", "leverage"]) kinds.add(kind);
  assert.ok(kinds.size >= 24, `${kinds.size} kinds read off the runner`);
  const sample = { bot: "dca", coin: "BTC", leverage: 1, margin: "isolated", why: "SCHEDULE", side: "buy", price: "108712", size: "0.00012", stop: "92406", cloid: "0x72786e70", net: 1.5, orders: 2, by: "cloid", layer: "MANDATE", code: "DAILY", minutes: 15, buys: 2, detail: "x", mark: 90000, result: 0.02, fees: 0.01, oid: 7 };
  const run = { bot: "dca", stopLine: 92_406 };
  const silent = [];
  for (const kind of kinds) {
    const words = lineWords({ what: kind, detail: sample }, run);
    if (!words) silent.push(kind);
    else assert.ok(["bots", "pilot"].includes(words.ns) && words.key.length > 0, kind);
  }
  assert.deepEqual(silent.filter((k) => !BOOKKEEPING.has(k)).sort(), [], "kinds with neither words nor a place among the bookkeeping");
  /* What a person reads of the live run of 10.11: the stop line they set — not the stop order's limit — the buy, the fill, the end, the result. */
  assert.deepEqual(lineWords({ what: "stop_line_set", detail: { why: "STOP_LINE_SET", side: "sell", price: "83165", size: "0.00025", cloid: "0x72" } }, run), { ns: "bots", key: "lines.stop_line", values: { price: 92_406 } });
  assert.deepEqual(lineWords({ what: "place", detail: { why: "SCHEDULE", side: "buy", price: "108712", size: "0.00012", stop: "92406", cloid: "0x72" } }, run), { ns: "bots", key: "lines.place", values: { price: 108_712 } });
  assert.deepEqual(lineWords({ what: "filled", detail: { price: 108_712, size: 0.00012 } }, run), { ns: "bots", key: "lines.fill", values: { side: "buy", size: 0.00012, price: 108_712 } });
  assert.deepEqual(lineWords({ what: "end", detail: { why: "STOP_ALL" } }, run), { ns: "pilot", key: "ended", values: { why: "STOP_ALL" } });
  assert.deepEqual(lineWords({ what: "settled", detail: { result: 0.02, fees: 0.01 } }, run), { ns: "pilot", key: "lines.settled", values: { result: 0.02, fees: 0.01 } });
  assert.deepEqual(lineWords({ what: "refused", detail: { layer: "MARKET", code: "DEPTH" } }, run), { ns: "pilot", key: "lines.offList", values: {} });
  assert.deepEqual(lineWords({ what: "refused", detail: { layer: "MANDATE", code: "DAILY" } }, run), { ns: "bots", key: "lines.mandate", values: { code: "DAILY" } });
  /* A trend's entry reads as its side, size and stop; a line with a field missing says nothing rather than a blank. */
  assert.deepEqual(lineWords({ what: "place", detail: { why: "SIGNAL", side: "sell", price: "100", size: "0.5", stop: "110" } }, { bot: "trend", stopLine: null }), { ns: "bots", key: "lines.enter", values: { side: "short", size: 0.5, stop: 110 } });
  assert.equal(lineWords({ what: "filled", detail: {} }, run), null);
  assert.equal(lineWords({ what: "stop_by_price", detail: { oid: 7 } }, run), null);
  /* No value a line hands the page is an order's id or a moment in milliseconds. */
  for (const kind of kinds) for (const v of Object.values(lineWords({ what: kind, detail: { ...sample, until: 1794404042832 } }, run)?.values ?? {})) assert.ok(!/^0x/.test(String(v)) && Number(v) !== 1794404042832, kind);
});
