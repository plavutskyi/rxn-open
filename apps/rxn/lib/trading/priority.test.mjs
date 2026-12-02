import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { holdNow, priorityBlock, priorityNow, priorityVerdict, usePriority } from "../speed/priority.ts";
import { FORM_DEFAULT } from "./form.ts";
import { BALANCE_AFTER_MS, BALANCE_EVERY_MS, BALANCE_RETRY_MS, prioritized, priorityAhead, priorityAnswered, priorityGoing, requestUsd, startPriorityFeed, takesPriority, ticketUsd } from "./priority-feed.ts";
import { PRIORITY_SETTLE_MS, priorityFor, priorityOfBps } from "../../engine/priority.ts";
import { HOLD_EVERY_MS, HOLD_LEDGER_MS, HOLD_PAIR_MS, HOLD_QUIET_MS } from "../../engine/priority-hold.ts";

/**
 * Priority on the Scalp desk between the desk's switch and an order: which orders may carry one, when the
 * switch gives one, and what the trading code tells the switch. The price itself is the engine's
 * (`engine/priority.test.mjs`), as is the proof that an order without a priority is the bytes it always was.
 */

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const market = (over = {}) => ({ coin: "BTC", side: "long", type: "market", size: { coins: 0.5 }, leverage: 10, margin: "cross", ...over });
const OWNER = "0x00000000000000000000000000000000000000a1";
/** A read of the whole account (`engine/priority-hold.ts`): Hyperliquid's count of its actions, nothing of its own lately, no TWAP. */
const accountAt = (askedAt, over = {}) => ({ askedAt, answeredAt: askedAt, venueAt: askedAt, used: 100, ownAtAsk: { left: 0, answered: 0 }, ownAtAnswer: { left: 0, answered: 0 }, lastOffAt: null, twaps: 0, ...over });
/** Two reads in a row of a quiet account, fresh now. */
const QUIET = () => [accountAt(Date.now() - 1_000), accountAt(Date.now() - 11_000)];
/* A staking balance RXN lets a priority ride on: 10 HYPE delegated, and 11 not — 10 kept, and one that pays — on a quiet account. */
const reset = (over = {}) => usePriority.setState({ bps: 0, shown: 0, owner: OWNER, undelegated: 11, delegated: 10, mode: "standard", hypePx: 40, ticketUsd: null, last: null, readAt: 0, spent: [], declined: null, reads: QUIET(), ...over });
const READ = { owner: OWNER, undelegated: 11, delegated: 10, mode: "standard", hypePx: 40, reads: QUIET() };
/** Hyperliquid's answer to an immediate order that filled, and what the engine says of its priority. */
const FILLED = { ok: true, state: "confirmed", legs: [{ kind: "filled", oid: 1, cloid: null, size: 0.5, averagePrice: 68_000 }], priority: { p: 80_000, rode: true, dropped: null } };

test("which orders may carry a priority: placed by hand, immediate, standing alone, on a perp — and nothing else", () => {
  assert.equal(takesPriority(market()), true, "a market order");
  assert.equal(takesPriority(market({ type: "limit", tif: "Ioc", price: 68_000 })), true, "a limit that is immediate-or-cancel");
  assert.equal(takesPriority(market({ reduceOnly: true })), true, "a market order that only reduces, placed by hand from the ticket");
  assert.equal(takesPriority(market({ coin: "xyz:NVDA" })), true, "a HIP-3 market");
  for (const [why, request] of [
    ["a resting limit", market({ type: "limit", tif: "Gtc", price: 68_000 })],
    ["a limit with no time in force said rests", market({ type: "limit", price: 68_000 })],
    ["a post-only", market({ type: "limit", tif: "Alo", price: 68_000 })],
    ["a stop", market({ type: "stop", trigger: 60_000 })],
    ["an order with a take-profit", market({ tp: 70_000 })],
    ["an order with a stop-loss", market({ sl: 60_000 })],
    ["an algorithm's order", market({ algo: true })],
    ["an outcome market", market({ coin: "#4821" })],
  ]) {
    assert.equal(takesPriority(request), false, why);
  }
});

test("what an order is worth: its coins at the market's price, or at its own; its margin at its leverage", () => {
  assert.equal(requestUsd(market(), 68_000), 34_000);
  assert.equal(requestUsd(market({ type: "limit", tif: "Ioc", price: 60_000 }), 68_000), 30_000, "a limit is worth what it names");
  assert.equal(requestUsd(market({ size: { margin: 100 } }), null), 1_000);
  assert.equal(requestUsd(market(), null), null, "coins with no price: not known");
  assert.equal(requestUsd(market({ size: { risk: 20 } }), 68_000), null);
});

test("the switch gives an order its priority only on screen, with a rate chosen and a balance that covers the fee — and says so", () => {
  reset();
  const order = market();
  assert.equal(prioritized(order, 68_000, OWNER), order, "nothing chosen: the order as it is — the very object");
  reset({ bps: 2 });
  assert.equal(prioritized(order, 68_000, OWNER), order, "chosen, and the switch out of sight: no fee the person cannot see");
  reset({ bps: 2, shown: 1 });
  /* $34,000 at 2 bps is $6.80 — 0.17 HYPE at $40; the balance holds 1 above the 10 kept. */
  assert.deepEqual(prioritized(order, 68_000, OWNER), { ...order, priority: 20_000 });
  assert.deepEqual(usePriority.getState().spent, [], "saying is not counting: nothing is counted or written by the choice alone");
  assert.equal(usePriority.getState().last, null);
  assert.deepEqual(priorityVerdict(usePriority.getState(), 34_000), { ok: true, p: 20_000, usd: 6.8, hype: 6.8 / 40 });
  /* The same order with what does not take one. */
  for (const other of [market({ tp: 70_000 }), market({ algo: true }), market({ type: "limit", tif: "Alo", price: 68_000 })]) assert.equal(prioritized(other, 68_000, OWNER), other);
  /* A balance that does not cover the fee, one not read, HYPE without a price, a size not known, the whole account not
     read or not quiet: the order goes as it always did. */
  for (const state of [{ undelegated: 10.17 }, { undelegated: 1 }, { undelegated: 0 }, { undelegated: null }, { hypePx: null }, { delegated: 9 }, { reads: [] }, { reads: QUIET().slice(0, 1) }, { reads: [accountAt(Date.now(), { twaps: 1 }), accountAt(Date.now() - 10_000)] }]) {
    reset({ bps: 2, shown: 1, ...state });
    assert.equal(prioritized(order, 68_000, OWNER), order, JSON.stringify(state));
  }
  reset({ bps: 2, shown: 1 });
  assert.equal(prioritized(order, null, OWNER), order, "no price to weigh the order at");
  assert.equal(priorityNow(34_000, OWNER), 20_000);
  assert.equal(priorityNow(34_000, OWNER, { bps: 8, shown: 1, ...READ }), 80_000);
  assert.equal(priorityNow(34_000_000, OWNER, { bps: 8, shown: 1, ...READ }), 0, "an order too big for the balance");
  /* What was read is one owner's: an order of another, or of nobody, carries none. */
  assert.equal(priorityNow(34_000, "0x00000000000000000000000000000000000000b2", { bps: 8, shown: 1, ...READ }), 0);
  assert.equal(priorityNow(34_000, null, { bps: 8, shown: 1, ...READ }), 0);
  assert.equal(priorityNow(34_000, OWNER.toUpperCase().replace("0X", "0x"), { bps: 8, shown: 1, ...READ }), 80_000, "an address in any case");
});

test("the choice: off unless a rate the engine sends is chosen; shown while a switch is on screen, and counted", () => {
  reset();
  const { choose, show } = usePriority.getState();
  for (const bps of [1, 2, 4, 8]) {
    choose(bps);
    assert.equal(usePriority.getState().bps, bps);
  }
  for (const not of [9, -1, Number.NaN, 100]) {
    choose(not);
    assert.equal(usePriority.getState().bps, 0, `${not} is no rate: off`);
  }
  const hideA = show();
  const hideB = show();
  assert.equal(usePriority.getState().shown, 2);
  hideA();
  hideA();
  assert.equal(usePriority.getState().shown, 1, "a switch that goes is counted once");
  hideB();
  assert.equal(usePriority.getState().shown, 0);
  /* An account gone takes its balance, its stake and its mode with it. */
  reset({ last: { owner: OWNER, bps: 2, usd: 1, hype: 0.025, at: 1 } });
  usePriority.getState().feed({ owner: null });
  assert.deepEqual([usePriority.getState().undelegated, usePriority.getState().delegated, usePriority.getState().mode, usePriority.getState().last, usePriority.getState().reads], [null, null, null, null, []]);
});

test("what the ticket's order is worth, whatever kind of order the ticket is on: the desk's keys send its size at the market", () => {
  const btc = { coin: "BTC", maxLeverage: 40, isolatedOnly: false };
  const form = (over) => ({ ...FORM_DEFAULT, ...over });
  assert.equal(ticketUsd({ form: form({ unit: "coins", amount: "0.5" }), coin: "BTC", market: btc, account: null, price: 68_000 }), 34_000);
  assert.equal(ticketUsd({ form: form({ unit: "coins", amount: "0.5", kind: "limit", price: "60000", tpsl: true, tp: "70000" }), coin: "BTC", market: btc, account: null, price: 68_000 }), 34_000, "a limit with exits typed: still the size, at the market");
  assert.equal(ticketUsd({ form: form({ unit: "margin", amount: "100", leverage: 20 }), coin: "BTC", market: btc, account: null, price: null }), 2_000);
  assert.equal(ticketUsd({ form: form({ unit: "risk", amount: "20" }), coin: "BTC", market: btc, account: null, price: 68_000 }), null, "a size by risk goes with its stop: no priority, no figure");
  assert.equal(ticketUsd({ form: form({ amount: "" }), coin: "BTC", market: btc, account: null, price: 68_000 }), null);
  assert.equal(ticketUsd({ form: form({ unit: "coins", amount: "0.5" }), coin: "BTC", market: null, account: null, price: 68_000 }), null, "a market not read yet");
  /* An order on a held market goes at the position's own leverage. */
  const held = { accountValue: 1, withdrawable: 1, positions: [{ coin: "BTC", size: 1, leverage: { type: "cross", value: 5 } }] };
  assert.equal(ticketUsd({ form: form({ unit: "margin", amount: "100", leverage: 20 }), coin: "BTC", market: btc, account: held, price: 68_000 }), 500);
});

/** A feed on a page of the test's own. */
function feeding(over = {}) {
  const page = { owner: OWNER, summary: { delegated: "12.0", undelegated: "11.5", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 }, abstraction: "default", hint: "standard", hypePx: 40, ticketUsd: 1_000, asked: [], modes: [], at: Date.now(), timers: [], listeners: new Set(), fail: false, pending: null, used: 100, ledger: [], twaps: [], own: { left: 0, answered: 0 }, holds: [], holdFail: false, ...over };
  const feed = startPriorityFeed({
    owner: () => page.owner,
    summary: async (user) => {
      page.asked.push(user);
      if (page.pending) await page.pending;
      if (page.fail) throw new Error("429");
      return page.summaries?.[user] ?? page.summary;
    },
    abstraction: async (user) => {
      page.modes.push(user);
      return page.abstraction;
    },
    modeHint: () => page.hint,
    rateLimit: async (user) => {
      page.holds.push({ user, at: page.at });
      if (page.holdFail) throw new Error("429");
      return { cumVlm: "0.0", nRequestsUsed: page.used, nRequestsCap: 10_000, nRequestsSurplus: 0 };
    },
    ledger: async (user, since) => {
      page.holds.at(-1).since = since;
      return page.ledger;
    },
    twaps: async () => page.twaps,
    own: () => page.own,
    /* Hyperliquid's clock as the trading code saw it: on time with this machine's, unless a test says otherwise (null — not seen). */
    venueNow: () => (page.venue === null ? null : page.at + (page.venue ?? 0)),
    hypePx: () => page.hypePx,
    ticketUsd: () => page.ticketUsd,
    onChange: (listener) => (page.listeners.add(listener), () => page.listeners.delete(listener)),
    now: () => page.at,
    timers: { set: (run, ms) => (page.timers.push({ run, ms }), page.timers.length), clear: (handle) => (page.timers[handle - 1] = null) },
  });
  page.changed = () => {
    for (const listener of page.listeners) listener();
  };
  /** The second read of the whole account, a moment after the first: two quiet reads in a row. */
  page.quiet = async () => {
    page.at += HOLD_PAIR_MS;
    page.changed();
    await settle();
  };
  return { page, feed };
}
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

test("the feed reads the balance that pays — the staking balance not delegated — only while a switch is on screen", async () => {
  usePriority.setState({ bps: 0, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null });
  const { page, feed } = feeding();
  page.changed();
  await settle();
  assert.deepEqual(page.asked, [], "no switch on screen: nothing is read");
  assert.equal(usePriority.getState().ticketUsd, null, "and nothing is counted");
  const hide = usePriority.getState().show();
  await settle();
  assert.deepEqual(page.asked, [page.owner], "the switch comes on screen: the balance is read");
  assert.deepEqual(page.modes, [page.owner], "and the account's mode with it");
  const fns = { choose: 0, show: 0, feed: 0, staked: 0, unmode: 0, seen: 0, going: 0, taken: 0, released: 0, dropped: 0 };
  assert.deepEqual({ ...usePriority.getState(), ...fns }, { bps: 0, shown: 1, owner: OWNER, undelegated: 11.5, delegated: 12, mode: "standard", hypePx: 40, ticketUsd: 1_000, last: null, readAt: page.at, spent: [], declined: null, reads: [], ...fns });
  assert.deepEqual(page.holds, [], "no rate chosen: the whole account is not read — nothing would ride on it");
  /* The ticket and the prices move: told at once, with no read. */
  page.ticketUsd = 2_500;
  page.hypePx = 41;
  page.changed();
  await settle();
  assert.equal(usePriority.getState().ticketUsd, 2_500);
  assert.equal(usePriority.getState().hypePx, 41);
  assert.equal(page.asked.length, 1);
  /* A rate chosen costs no read of its own: the balance read a moment ago stands, and a minute's weight is the trading's first. */
  usePriority.getState().choose(2);
  await settle();
  assert.equal(page.asked.length, 1);
  /* While a rate is chosen the balance is read again every few minutes — not sooner. */
  page.at += BALANCE_EVERY_MS - 1;
  page.changed();
  await settle();
  assert.equal(page.asked.length, 1);
  page.at += 1;
  page.changed();
  await settle();
  assert.equal(page.asked.length, 2);
  /* With no rate chosen, nothing is read on the clock. */
  usePriority.getState().choose(0);
  page.at += 10 * BALANCE_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(page.asked.length, 2);
  /* After an order that carried a priority the fee has been charged: the balance is read again, a moment later. */
  feed.after();
  assert.equal(page.timers.at(-1).ms, BALANCE_AFTER_MS);
  page.summary = { ...page.summary, undelegated: "11.4" };
  page.timers.at(-1).run();
  await settle();
  assert.equal(usePriority.getState().undelegated, 11.4);
  hide();
  feed.stop();
  page.changed();
  assert.equal(page.listeners.size, 0);
});

test("an account gone, another account, a read that fails: a balance is never assumed", async () => {
  usePriority.setState({ bps: 2, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null });
  const { page, feed } = feeding({ fail: true });
  const hide = usePriority.getState().show();
  await settle();
  assert.equal(usePriority.getState().undelegated, null, "not read: not a balance — the switch stays off");
  assert.equal(priorityNow(1_000, OWNER), 0);
  page.fail = false;
  /* A read that failed — the venue busy, no room in the minute — is not tried again at every tick of the market. */
  page.at += BALANCE_RETRY_MS - 1;
  page.changed();
  await settle();
  assert.equal(page.asked.length, 1);
  page.at += 1;
  page.changed();
  await settle();
  assert.equal(usePriority.getState().undelegated, 11.5, "a little later it is asked again");
  assert.equal(priorityNow(1_000, OWNER), 20_000);
  /* Another wallet: its own balance is read, and until it is the first one's does not stand. */
  const other = "0x00000000000000000000000000000000000000b2";
  page.owner = null;
  page.changed();
  assert.equal(usePriority.getState().owner, null);
  assert.equal(usePriority.getState().undelegated, null);
  assert.equal(priorityNow(1_000, null), 0);
  page.owner = other;
  page.summary = { delegated: "0.0", undelegated: "0.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 };
  page.changed();
  await settle();
  assert.equal(page.asked.at(-1), other);
  assert.equal(usePriority.getState().undelegated, 0);
  assert.equal(priorityNow(1_000, other), 0, "no HYPE that may pay it: no priority");
  /* An answer that is not a summary changes nothing. */
  page.summary = { status: "err" };
  usePriority.getState().choose(4);
  page.at += BALANCE_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(page.asked.length, 4, "asked: the first that failed, its retry, the other wallet's, and this one");
  assert.equal(usePriority.getState().undelegated, 0);
  hide();
  feed.stop();
});

test("the one way a priority reaches an order: the tools pass the store's word to the engine and nothing else — the store's wiring is proven as it runs", () => {
  /* What the store's place() does with the switch — the account it is weighed on, the verdict the order's confirmation
     showed, Hyperliquid's clock for the feed, a close, «Flip» and «Panic» that never ask it — runs for real in
     `priority-store.test.mjs` (and without the flag in `priority-store-off.test.mjs`). Here only what those runs cannot
     see: the venue's own count of what this page sent, around every action. */
  const venue = read("lib/trading/venue.ts");
  assert.match(venue, /const counted = actionRequests\(\(body as \{ action\?: unknown \} \| null\)\?\.action\);\n\s+requests = \{ \.\.\.requests, left: requests\.left \+ counted \};\n\s+const off = offPriority\.leaving\([^\n]*\n\s+try \{\n\s+const answer = await exchange\(body, signal, fetchImpl\);[\s\S]*?\} finally \{[\s\S]*?requests = \{ \.\.\.requests, answered: requests\.answered \+ counted \};/);
  const tools = read("lib/trading/tools/tools.ts");
  assert.equal(tools.split("\n").filter((line) => /priority/i.test(line)).length, 3, "the tools pass it in, and pass back what became of it — nothing else");
  assert.match(tools, /builder: builderOn\(quote\.ryntraTenths, rate\.standing\), \.\.\.\(request\.priority \? \{ priority: request\.priority \} : \{\}\) \};/);
  assert.match(tools, /\.\.\.\(intent\.priority \? \{ priority: intent\.priority \} : \{\}\),/);
  /* The desk draws the switch only in a build that names it, and reaches no trading code to do it. */
  const desk = read("components/scalp/ScalpDesk.tsx");
  assert.match(desk, /\{PRIORITY \? <Priority \/> : null\}/);
  const network = read("lib/network.ts");
  assert.match(network, /^export const PRIORITY: boolean = process\.env\.NEXT_PUBLIC_RXN_PRIORITY === 'on';$/m);
  const view = read("components/scalp/Priority.tsx");
  assert.equal(/from '[^']*lib\/(trading|wallet)/.test(view), false, "it imports no trading code: the trading code calls in");
  assert.match(view, /useEffect\(\(\) => usePriority\.getState\(\)\.show\(\), \[\]\);/, "a priority rides only while this switch is on screen");
  /* Bots never carry one: their signer takes an order's grouping as words it knows, and `{p}` is none of them. */
  assert.match(read("engine/pilot-sign.ts"), /if \(grouping !== "na" && grouping !== "normalTpsl"\) return no\("ACTION", "GROUPING"/);
});

test("wallet A, then wallet B — A's HYPE never pays for B: until B's own stake is read, B's order carries no priority", async () => {
  usePriority.setState({ bps: 8, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null });
  const { page, feed } = feeding({ summary: { delegated: "100.0", undelegated: "50.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 } });
  const hide = usePriority.getState().show();
  await settle();
  await page.quiet();
  const order = market();
  assert.equal(priorityNow(1_000, OWNER), 80_000, "A's stake read: A's order rides");
  /* B connects; its read is out and does not answer yet. */
  const B = "0x00000000000000000000000000000000000000b2";
  let answer;
  page.pending = new Promise((resolve) => (answer = resolve));
  page.summary = { delegated: "0.0", undelegated: "0.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 };
  page.owner = B;
  page.changed();
  assert.equal(usePriority.getState().owner, B);
  assert.equal(usePriority.getState().undelegated, null, "A's balance went with A");
  assert.deepEqual(usePriority.getState().reads.filter((r) => r.askedAt < page.at - 1), [], "and A's account reads with it");
  assert.equal(priorityNow(1_000, B), 0);
  assert.equal(prioritized(order, 68_000, B), order, "B's order goes as it always did — the very object");
  /* Even the trading code's owner and the switch's owner apart for a moment: an order of A after B came carries none. */
  assert.equal(priorityNow(1_000, OWNER), 0);
  answer();
  await settle();
  assert.equal(usePriority.getState().undelegated, 0, "B's own: nothing that may pay");
  assert.equal(priorityNow(1_000, B), 0);
  page.pending = null;
  hide();
  feed.stop();
});

test("a read of A still out when B connects never lands on B, and B's own is asked for as soon as it is over", async () => {
  usePriority.setState({ bps: 8, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null });
  let answer;
  const { page, feed } = feeding({ pending: new Promise((resolve) => (answer = resolve)), summary: { delegated: "100.0", undelegated: "50.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 } });
  const hide = usePriority.getState().show();
  await settle();
  assert.deepEqual(page.asked, [OWNER]);
  const B = "0x00000000000000000000000000000000000000b2";
  page.summaries = { [B]: { delegated: "20.0", undelegated: "2.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 } };
  page.owner = B;
  page.changed();
  assert.deepEqual(page.asked, [OWNER], "one read at a time");
  /* A's answer comes now — with A's 50 HYPE — and B's own is asked for at once. */
  page.pending = null;
  answer();
  await settle();
  assert.deepEqual(page.asked, [OWNER, B]);
  assert.equal(usePriority.getState().undelegated, 2, "B's own balance, never A's 50");
  assert.equal(usePriority.getState().delegated, 20);
  hide();
  feed.stop();
});

test("the feed reads the account's mode with its stake — a unified account, portfolio margin, less than 10 HYPE delegated: no priority; a mode change reads again", async () => {
  usePriority.setState({ bps: 2, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null });
  const { page, feed } = feeding({ abstraction: "unifiedAccount", hint: "unified" });
  const hide = usePriority.getState().show();
  await settle();
  assert.equal(usePriority.getState().mode, "unified");
  assert.equal(priorityNow(1_000, OWNER), 0, "a unified account pays for nothing in the mempool");
  assert.equal(priorityVerdict(usePriority.getState(), 1_000).why, "MODE");
  /* The person moves the account to Standard: the trading code sees it, and the feed reads again at once. */
  page.abstraction = "disabled";
  page.hint = "standard";
  page.changed();
  await settle();
  await page.quiet();
  assert.equal(page.modes.length, 2);
  assert.equal(usePriority.getState().mode, "standard");
  assert.equal(priorityNow(1_000, OWNER), 20_000);
  /* Without a change of mode, a change of the page reads nothing. */
  page.changed();
  await settle();
  assert.equal(page.modes.length, 2);
  /* Portfolio margin: the same. */
  page.abstraction = "portfolioMargin";
  page.hint = "unified";
  page.changed();
  await settle();
  assert.equal(usePriority.getState().mode, "portfolio");
  assert.equal(priorityNow(1_000, OWNER), 0);
  /* Standard, and less than 10 HYPE delegated. */
  page.abstraction = "default";
  page.hint = "standard";
  page.summary = { delegated: "9.5", undelegated: "40.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 };
  page.changed();
  await settle();
  assert.equal(usePriority.getState().delegated, 9.5);
  assert.equal(priorityVerdict(usePriority.getState(), 1_000).why, "STAKE");
  assert.equal(priorityNow(1_000, OWNER), 0);
  /* The trading code sees the mode change and the mode does not read: the one read before no longer stands — no priority. */
  page.summary = { delegated: "12.0", undelegated: "40.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 };
  page.abstraction = 42;
  page.hint = null;
  page.changed();
  await settle();
  assert.equal(usePriority.getState().mode, null, "a mode the trading code saw change is not the one read before");
  assert.equal(priorityNow(1_000, OWNER), 0);
  hide();
  feed.stop();
});


test("no fee is written before Hyperliquid takes it — as the order leaves its fee is only counted; refused, unknown, filled nothing or stopped: nothing written", () => {
  /* 0.5 BTC at $68,000, 8 bps: $27.20 — 0.68 HYPE at $40, on a balance of 100 not delegated. */
  const order = market();
  const go = () => priorityGoing(order, 68_000, OWNER, 5_000);
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const going = go();
  assert.equal(going.request.priority, 80_000, "the order leaves with it");
  assert.deepEqual({ ...going.ride, hype: Math.round(going.ride.hype * 1e9) / 1e9 }, { owner: OWNER, bps: 8, usd: 27.2, hype: 0.68, at: 5_000, px: 68_000 });
  assert.equal(usePriority.getState().last, null, "left, not taken: nothing written yet");
  assert.deepEqual(usePriority.getState().spent, [{ hype: going.ride.hype, at: 5_000 }], "its fee is counted against the balance while it is out");
  /* Hyperliquid's answers that charge nothing known: given back, nothing written. */
  for (const [why, outcome] of [
    ["refused before signing — the engine's own check", { ok: false, state: "refused", id: null, problems: ["HALTED"], legs: [], detail: null }],
    ["refused by Hyperliquid", { ok: false, state: "rejected", id: "0x1", problems: [], legs: [{ kind: "error", detail: "Insufficient margin to place order." }], detail: null, priority: { p: 80_000, rode: true, dropped: null } }],
    ["an IOC that matched nothing", { ok: false, state: "confirmed", id: "0x1", problems: [], legs: [{ kind: "error", detail: "Order could not immediately match against any resting orders." }], detail: null, priority: { p: 80_000, rode: true, dropped: null } }],
    ["expired before it was committed", { ok: false, state: "expired", id: "0x1", problems: [], legs: [], detail: null, priority: { p: 80_000, rode: true, dropped: null } }],
  ]) {
    reset({ bps: 8, shown: 1, undelegated: 100 });
    priorityAnswered(go().ride, outcome);
    assert.equal(usePriority.getState().last, null, why);
    assert.deepEqual(usePriority.getState().spent, [], `${why}: its fee given back`);
  }
  /* Its end not known yet — Hyperliquid was silent and the order was not found: nothing written, but its fee stays counted
     until a read holds it, and the balance is read again. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  let after = 0;
  priorityAnswered(go().ride, { ok: false, state: "unknown", id: "0x1", problems: [], legs: [{ kind: "waiting" }], detail: "unknown", priority: { p: 80_000, rode: true, dropped: null } }, { after: () => (after += 1) });
  assert.equal(usePriority.getState().last, null);
  assert.equal(usePriority.getState().spent.length, 1);
  assert.equal(after, 1);
  /* Taken: it stands and filled — now, and only now, the fee is written down; the balance is read again a moment later. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const ride = go().ride;
  priorityAnswered(ride, FILLED, { after: () => (after += 1) });
  assert.deepEqual(usePriority.getState().last, ride);
  assert.deepEqual(usePriority.getState().spent, [{ hype: ride.hype, at: 5_000 }], "and counted until a read holds it");
  assert.equal(after, 2);
  /* An answer for a wallet no longer connected writes nothing on the one that is. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const gone = go().ride;
  usePriority.getState().feed({ owner: "0x00000000000000000000000000000000000000b2" });
  priorityAnswered(gone, FILLED);
  assert.equal(usePriority.getState().last, null);
  /* An order that carries none counts and writes nothing at all. */
  reset({ bps: 8, shown: 1, undelegated: 10.5 });
  assert.deepEqual(priorityGoing(order, 68_000, OWNER, 6_000), { request: order, ride: null });
  assert.deepEqual([usePriority.getState().spent, usePriority.getState().last], [[], null]);
});

test("the fee the desk writes is the one of the order that went — an order from the book of another size than the ticket's", () => {
  /* The ticket says $1,000; the book sends 0.5 BTC at $68,000: $34,000, 4 bps — $13.60, 0.34 HYPE at $40. */
  reset({ bps: 4, shown: 1, ticketUsd: 1_000, undelegated: 11 });
  const { request, ride } = priorityGoing(market({ type: "limit", tif: "Ioc", price: 68_000 }), 67_990, OWNER, 5_000);
  assert.equal(request.priority, 40_000);
  priorityAnswered(ride, FILLED);
  const last = usePriority.getState().last;
  assert.deepEqual({ ...last, usd: Math.round(last.usd * 1e6) / 1e6, hype: Math.round(last.hype * 1e6) / 1e6 }, { owner: OWNER, bps: 4, usd: 13.6, hype: 0.34, at: 5_000, px: 68_000 });
  /* The desk shows it beside its own line. */
  const view = read("components/scalp/Priority.tsx");
  assert.match(view, /data-testid="desk-priority-last"/);
  assert.match(view, /t\('priority\.last', \{ usd: usd\(last\.usd\), hype: hype\(last\.hype\) \}\)/);
});

test("the chart's review says the priority of that very order — its own size, at the price the order's fee is counted at as it leaves: the same sum the record writes", () => {
  /* 0.5 BTC at $68,000 from the chart while the ticket says $1,000: the fee is on $34,000, not on the ticket. */
  reset({ bps: 4, shown: 1, ticketUsd: 1_000, undelegated: 11 });
  const order = market();
  const px = 68_000;
  const ahead = priorityAhead(order, px, OWNER);
  assert.equal(ahead.bps, 4);
  assert.equal(ahead.takes, true);
  assert.equal(ahead.verdict.ok, true);
  assert.equal(ahead.declined, false);
  assert.ok(Math.abs(ahead.verdict.usd - 13.6) < 1e-9, "4 bps of $34,000");
  /* Confirmed: the order leaves at that price, Hyperliquid takes it — the record is the confirmation's sum, to the cent and the HYPE. */
  const { request, ride } = priorityGoing(order, px, OWNER, 7_000);
  assert.equal(request.priority, 40_000, "and the order goes with exactly that");
  priorityAnswered(ride, FILLED);
  assert.equal(usePriority.getState().last.usd, ahead.verdict.usd);
  assert.equal(usePriority.getState().last.hype, ahead.verdict.hype);
  /* A balance short of this order's fee: the review says it goes without — and it does. */
  reset({ bps: 4, shown: 1, ticketUsd: 1_000, undelegated: 10.2 });
  const short = priorityAhead(order, px, OWNER);
  assert.deepEqual([short.verdict.ok, short.verdict.why], [false, "SHORT"]);
  assert.equal(priorityGoing(order, px, OWNER).ride, null);
  /* The account not seen quiet: the review says why, and the order goes without. */
  reset({ bps: 4, shown: 1, undelegated: 11, reads: [accountAt(Date.now(), { used: 105 }), accountAt(Date.now() - 45_000)] });
  const held = priorityAhead(order, px, OWNER);
  assert.deepEqual([held.verdict.ok, held.verdict.why, held.verdict.hold], [false, "HELD", "ELSEWHERE"]);
  assert.equal(priorityGoing(order, px, OWNER).ride, null);
  /* Refused since the last read: said, and nothing rides. */
  reset({ bps: 4, shown: 1, undelegated: 11, declined: 1 });
  assert.equal(priorityAhead(order, px, OWNER).declined, true);
  assert.equal(priorityGoing(order, px, OWNER).ride, null);
  /* Nothing in play: no rate, the switch out of sight, another account, no wallet. */
  for (const [why, state, owner] of [
    ["no rate chosen", { bps: 0, shown: 1 }, OWNER],
    ["the switch out of sight", { bps: 4, shown: 0 }, OWNER],
    ["another account's stake", { bps: 4, shown: 1 }, "0x00000000000000000000000000000000000000b2"],
    ["no wallet", { bps: 4, shown: 1 }, null],
  ]) {
    reset({ ...state, undelegated: 11 });
    assert.equal(priorityAhead(order, px, owner), null, why);
  }
  /* A rate chosen and an order that takes none — what the chart places today: a resting limit, a stop, exits — says so. */
  for (const [why, request] of [["a resting limit", market({ type: "limit", tif: "Gtc", price: 60_000 })], ["a post-only", market({ type: "limit", tif: "Alo", price: 60_000 })], ["a stop", market({ type: "stop", trigger: 60_000 })], ["an order with a stop-loss", market({ sl: 60_000 })]]) {
    reset({ bps: 4, shown: 1, undelegated: 11 });
    assert.deepEqual(priorityAhead(request, px, OWNER), { bps: 4, takes: false, verdict: null, declined: false }, why);
    assert.equal(priorityGoing(request, px, OWNER).ride, null, `${why}: and it goes without`);
  }
  /* The chart passes that price on with the order, and the store counts the fee at it. */
  const chart = read("components/trading/TradingChart.tsx");
  assert.match(chart, /const ahead = shown\?\.kind === 'place' && priority\.shown > 0 \? priorityAhead\(shown\.request, marketPx, owner, Date\.now\(\), account\) : null;/);
  assert.match(chart, /void runAction\(shown, book, \{ px: ahead\?\.takes \? marketPx : undefined, review: ahead \}\);/);
  assert.match(chart, /\$\{none\} \$\{ts\('priority\.aboutWhich'\)\}/);
  assert.match(chart, /ts\('priority\.review', \{ bps, usd: f\.usd\(verdict\.usd,/);
  assert.match(chart, /ts\(`priority\.held\.\$\{verdict\.hold\}`\)/);
  assert.match(chart, /data-testid="review-priority"/);
  assert.equal(/review\.priority/.test(chart), false, "the line's words live with the desk's, in scalp");
  /* What runAction passes on to place() — and what place() sends — runs for real in `priority-store.test.mjs`. */
});

test("why the switch is off is the engine's own verdict, in the engine's order — and the account not quiet is no block: the rate stays, the line says why", () => {
  assert.equal(priorityBlock(READ, true), "practice");
  assert.equal(priorityBlock({ ...READ, owner: null }, false), "wallet");
  assert.equal(priorityBlock(READ, false), null);
  const words = { UNREAD: "reading", MODE: "mode", STAKE: "stake" };
  for (const mode of [null, "standard", "unified", "portfolio"]) for (const delegated of [null, 0, 9.99, 10]) for (const undelegated of [null, 0, 10.5]) for (const hypePx of [null, 40]) {
    const state = { owner: OWNER, mode, delegated, undelegated, hypePx };
    const engine = priorityFor({ p: priorityOfBps(1), notionalUsd: null, ...state, hold: null });
    assert.equal(priorityBlock(state, false), engine.ok ? null : (words[engine.why] ?? null), JSON.stringify(state));
  }
  /* A refusal since the last read stands after «not read», before the mode and the stake. */
  assert.equal(priorityBlock({ ...READ, declined: 5 }, false), "refused");
  assert.equal(priorityBlock({ ...READ, declined: 5, mode: null }, false), "reading");
  /* The account not read, or not quiet: no block — a rate may be chosen, and the line says orders go without it now. */
  assert.equal(priorityBlock({ ...READ, reads: [] }, false), null);
  reset({ bps: 2, shown: 1, reads: [accountAt(Date.now(), { lastOffAt: Date.now() - 1_000 }), accountAt(Date.now() - 10_000)] });
  assert.deepEqual([priorityVerdict(usePriority.getState(), 1_000).why, priorityVerdict(usePriority.getState(), 1_000).hold], ["HELD", "MOVED"]);
  assert.equal(holdNow(usePriority.getState()), "MOVED");
  const view = read("components/scalp/Priority.tsx");
  assert.match(view, /const blocked = priorityBlock\(\{ owner, \.\.\.read, declined \}, practice\);/);
  assert.match(view, /!verdict\.ok && verdict\.why === 'HELD' \? \(/);
  assert.match(view, /\{t\(`priority\.held\.\$\{verdict\.hold\}`\)\}/);
  assert.match(view, /t\('priority\.aboutQuiet'\)/);
  assert.match(view, /t\('priority\.aboutNeeds', \{ min: f\.number\(PRIORITY_MIN_HYPE\) \}\)/);
  assert.match(view, /t\('priority\.refused', \{ min: f\.number\(PRIORITY_MIN_HYPE\) \}\)/);
  assert.match(view, /t\('priority\.lastAction'\)/);
});

test("the switch's and the chart confirmation's sentences in every language — the held reasons, the order's fee with its figures", () => {
  for (const lang of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const text = read(`i18n/messages/${lang}/scalp.ts`);
    for (const key of ["mode", "stake", "short", "refused", "lastAction", "last", "aboutNeeds", "aboutQuiet", "review", "reviewNone", "UNREAD", "TWAP", "CLOCK", "MOVED", "ELSEWHERE"]) assert.match(text, new RegExp(`\\n {4,6}${key}: '`), `${lang}: ${key}`);
    assert.doesNotMatch(text, /\n    noHype: '/, `${lang}: «no HYPE» is the stake sentence now`);
    const stake = text.match(/\n    stake: '([^\n]*)',/)[1];
    for (const slot of ["{min}", "{delegated}", "{undelegated}"]) assert.ok(stake.includes(slot), `${lang}: the stake sentence names ${slot}`);
    for (const slot of ["{need}", "{have}", "{min}"]) assert.ok(text.match(/\n    short: '([^\n]*)',/)[1].includes(slot), `${lang}: the short sentence names ${slot}`);
    assert.ok(text.match(/\n    refused: '([^\n]*)',/)[1].includes("{min}"), `${lang}: the refusal names the 10 HYPE`);
    assert.match(text.match(/\n    aboutNeeds: '([^\n]*)',/)[1], /\{min\}/, `${lang}: the hover names the 10 HYPE`);
    for (const slot of ["{bps}", "{usd}", "{hype}"]) assert.ok(text.match(/\n    review: '([^\n]*)',/)[1].includes(slot), `${lang}: the confirmation's fee names ${slot}`);
    assert.ok(text.match(/\n    reviewNone: '([^\n]*)',/)[1].includes("{bps}"), `${lang}: reviewNone names the rate`);
    assert.doesNotMatch(read(`i18n/messages/${lang}/trade.ts`), /\n    priority(None)?: '/, `${lang}: the chart's words are not in trade`);
  }
});

test("two orders a moment apart never pay their cover from the same balance — the first one's fee is counted from the moment it leaves until a read holds it", () => {
  /* 0.1 BTC at $68,000, 8 bps: $5.44 — 0.136 HYPE at $40, 0.1496 with its cover. 10.2 not delegated has room for one. */
  reset({ bps: 8, shown: 1, undelegated: 10.2, readAt: 1_000 });
  const order = market({ size: { coins: 0.1 } });
  assert.equal(priorityGoing(order, 68_000, OWNER, 2_000).request.priority, 80_000, "the first rides");
  assert.equal(usePriority.getState().spent.length, 1);
  assert.equal(priorityGoing(order, 68_000, OWNER, 2_500).request, order, "the second, a moment later, while the first is out: the same balance no longer covers it");
  assert.equal(usePriority.getState().spent.length, 1, "nothing counted for an order that carries none");
  /* A read asked for before the fee was surely charged does not hold it: the fee still counts. */
  usePriority.getState().staked(OWNER, { undelegated: 10.2, delegated: 10, mode: "standard" }, 2_000 + PRIORITY_SETTLE_MS - 1);
  assert.equal(priorityGoing(order, 68_000, OWNER, 6_000).request, order);
  /* One asked for after it holds it — the balance is what Hyperliquid says now, and the next order is weighed on that. */
  usePriority.getState().staked(OWNER, { undelegated: 10.5, delegated: 10, mode: "standard" }, 2_000 + PRIORITY_SETTLE_MS);
  assert.deepEqual(usePriority.getState().spent, []);
  assert.equal(priorityGoing(order, 68_000, OWNER, 7_000).request.priority, 80_000);
  /* An answer asked for earlier that lands later never replaces a newer one. */
  usePriority.getState().staked(OWNER, { undelegated: 50, delegated: 10, mode: "standard" }, 1_500);
  assert.equal(usePriority.getState().undelegated, 10.5);
});

test("Hyperliquid refused the priority — the order went again without it: its fee is given back, the switch says why and stays off until the balance is read again", () => {
  reset({ bps: 8, shown: 1, readAt: 1_000 });
  const order = market({ size: { coins: 0.1 } });
  const { ride } = priorityGoing(order, 68_000, OWNER, 2_000);
  assert.ok(ride);
  let refused = 0;
  /* The same order went again without it and filled: no fee taken — the engine's note says so. */
  priorityAnswered(ride, { ...FILLED, priority: { p: 80_000, rode: false, dropped: "REFUSED" } }, { refused: () => (refused += 1) });
  assert.equal(refused, 1, "the feed is told: the read asked for after the order is not made");
  const state = usePriority.getState();
  assert.deepEqual(state.spent, [], "no fee was taken: none is counted");
  assert.equal(state.last.dropped, "REFUSED");
  assert.equal(state.declined, 2_000);
  assert.equal(priorityNow(1_000, OWNER), 0, "the switch is off");
  assert.equal(prioritized(order, 68_000, OWNER, 3_000), order, "the next order goes without one: no second refusal on its way");
  /* A read asked for before the refusal changes nothing; one asked for after it turns the switch back on. */
  usePriority.getState().staked(OWNER, { undelegated: 11, delegated: 10, mode: "standard" }, 2_000);
  assert.equal(usePriority.getState().declined, 2_000);
  usePriority.getState().staked(OWNER, { undelegated: 11, delegated: 10, mode: "standard" }, 400_000);
  assert.equal(usePriority.getState().declined, null);
  assert.equal(priorityNow(1_000, OWNER), 80_000);
  /* Of another wallet: nothing changes. */
  reset({ bps: 8, shown: 1 });
  priorityAnswered({ owner: "0x00000000000000000000000000000000000000b2", bps: 8, usd: 1, hype: 0.025, at: 2_000 }, { ...FILLED, priority: { p: 80_000, rode: false, dropped: "REFUSED" } }, { refused: () => (refused += 1) });
  assert.equal(usePriority.getState().declined, null);
  assert.equal(refused, 1);
  /* Another wallet connected forgets the refusal and the fees with the balance. */
  reset({ bps: 8, shown: 1, declined: 5, spent: [{ hype: 1, at: 5 }] });
  usePriority.getState().feed({ owner: "0x00000000000000000000000000000000000000b2" });
  assert.deepEqual([usePriority.getState().declined, usePriority.getState().spent, usePriority.getState().readAt], [null, [], null]);
});

test("an order that went without priority because another action was on its way — its fee given back, said in one line, the switch stays on", () => {
  reset({ bps: 8, shown: 1, readAt: 1_000 });
  const { ride } = priorityGoing(market({ size: { coins: 0.1 } }), 68_000, OWNER, 2_000);
  let refused = 0;
  priorityAnswered(ride, { ...FILLED, priority: { p: 80_000, rode: false, dropped: "ACTION" } }, { refused: () => (refused += 1) });
  assert.equal(refused, 0);
  assert.deepEqual(usePriority.getState().spent, []);
  assert.equal(usePriority.getState().last.dropped, "ACTION");
  assert.equal(usePriority.getState().declined, null);
  assert.equal(priorityNow(1_000, OWNER), 80_000);
  const view = read("components/scalp/Priority.tsx");
  assert.match(view, /last && !blocked && last\.dropped === 'ACTION' \?/);
});

test("the feed reads the whole account only while a rate is chosen — twice, a moment apart, then on the clock — and an order rides only on two quiet reads in a row", async () => {
  usePriority.setState({ bps: 0, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null, readAt: null, spent: [], declined: null, reads: [] });
  const { page, feed } = feeding();
  const hide = usePriority.getState().show();
  await settle();
  assert.deepEqual(page.holds, [], "no rate chosen: nothing is read of the account");
  usePriority.getState().choose(2);
  await settle();
  assert.equal(page.holds.length, 1, "a rate chosen: the account is read at once");
  assert.equal(page.holds[0].since, page.at - HOLD_LEDGER_MS, "its ledger of the last three minutes: the quiet one, and room for a clock that is off");
  assert.equal(holdNow(usePriority.getState()), "UNREAD", "one read says nothing of what else acts on the account");
  assert.equal(priorityNow(1_000, OWNER), 0);
  page.at += HOLD_PAIR_MS - 1;
  page.changed();
  await settle();
  assert.equal(page.holds.length, 1);
  page.at += 1;
  page.changed();
  await settle();
  assert.equal(page.holds.length, 2, "the second, a moment after the first");
  assert.equal(priorityNow(1_000, OWNER), 20_000, "two quiet reads in a row: it rides");
  /* Another tab changes leverage: Hyperliquid counts an action this page did not send. */
  page.used += 1;
  page.at += HOLD_EVERY_MS - 1;
  page.changed();
  await settle();
  assert.equal(page.holds.length, 2, "not before its time");
  page.at += 1;
  page.changed();
  await settle();
  assert.equal(page.holds.length, 3);
  assert.equal(holdNow(usePriority.getState()), "ELSEWHERE");
  assert.equal(priorityNow(1_000, OWNER), 0);
  /* This page's own order since: counted by Hyperliquid and by this page alike — the account is quiet again. */
  page.used += 1;
  page.own = { left: 1, answered: 1 };
  page.at += HOLD_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(holdNow(usePriority.getState()), null);
  assert.equal(priorityNow(1_000, OWNER), 20_000);
  /* A TWAP started anywhere, a transfer of its own a moment ago: no priority while they say so. */
  page.twaps = [{ time: Math.floor(page.at / 1_000), state: { coin: "BTC", executedNtl: "0.0", executedSz: "0.0", minutes: 30, randomize: false, reduceOnly: false, side: "B", sz: "0.1", timestamp: page.at, user: OWNER }, status: { status: "activated" }, twapId: 9 }];
  page.at += HOLD_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(holdNow(usePriority.getState()), "TWAP");
  page.twaps = [];
  page.ledger = [{ time: page.at, hash: "0x00", delta: { type: "accountClassTransfer", usdc: "10.0", toPerp: true } }];
  page.at += HOLD_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(holdNow(usePriority.getState()), "MOVED");
  /* A read that fails: not tried again at every tick — and while the last one grows old, no priority is promised. */
  page.ledger = [];
  page.holdFail = true;
  page.at += HOLD_EVERY_MS;
  page.changed();
  await settle();
  const asked = page.holds.length;
  page.at += BALANCE_RETRY_MS - 1;
  page.changed();
  await settle();
  assert.equal(page.holds.length, asked);
  assert.equal(holdNow(usePriority.getState(), page.at + 30_000), "UNREAD", "the last read too old: not known");
  page.holdFail = false;
  page.at += 1;
  page.changed();
  await settle();
  assert.equal(page.holds.length, asked + 1, "a little later it is asked again");
  assert.equal(holdNow(usePriority.getState()), null);
  /* Another wallet starts with nothing read of its account. */
  page.owner = "0x00000000000000000000000000000000000000b2";
  page.changed();
  assert.deepEqual(usePriority.getState().reads.filter((r) => r.askedAt < page.at), []);
  hide();
  feed.stop();
});

test("the feed after a refusal — the read asked for after the order is not made; a mode changed drops the mode read before at once, and a read out across the change is asked again", async () => {
  usePriority.setState({ bps: 8, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null, readAt: null, spent: [], declined: null, reads: [] });
  const { page, feed } = feeding();
  const hide = usePriority.getState().show();
  await settle();
  await page.quiet();
  assert.equal(priorityNow(1_000, OWNER), 80_000);
  feed.after();
  const handle = page.timers.length;
  feed.refused();
  assert.equal(page.timers[handle - 1], null, "the read after the order is called off");
  /* The person makes the account unified: until its mode is read again, no order rides on the old one. */
  let answer;
  page.pending = new Promise((resolve) => (answer = resolve));
  page.hint = "unified";
  page.changed();
  assert.equal(usePriority.getState().mode, null);
  assert.equal(priorityNow(1_000, OWNER), 0);
  /* While that read is out the mode changes once more: what it answers may be the old mode — dropped, and asked again. */
  page.hint = "standard";
  page.abstraction = "unifiedAccount";
  page.pending = null;
  answer();
  await settle();
  await settle();
  assert.equal(page.modes.length, 3, "the read across the change, and one more after it");
  assert.equal(usePriority.getState().mode, "unified", "the mode read after the change");
  assert.equal(priorityNow(1_000, OWNER), 0);
  hide();
  feed.stop();
});

/** An account holding a BTC position at `leverage`× cross: an order on BTC goes at that leverage, whatever the ticket says. */
const holding = (leverage) => ({ accountValue: 10_000, withdrawable: 5_000, crossValue: 10_000, crossMaintenance: 100, positions: [{ coin: "BTC", size: 0.1, entry: 68_000, value: 6_800, pnl: 0, liquidation: null, margin: 6_800 / leverage, leverage: { type: "cross", value: leverage }, roe: 0, fundingPaid: 0 }] });
const filled = (size, averagePrice, over = {}) => ({ ok: true, state: "confirmed", legs: [{ kind: "filled", oid: 1, cloid: null, size, averagePrice }], priority: { p: 80_000, rode: true, dropped: null }, ...over });
const round = (value, digits = 9) => Math.round(value * 10 ** digits) / 10 ** digits;

test("an IOC that filled in part — the fee written is on what filled, not on the whole order; the cover counted as it left stays counted", () => {
  /* 1 BTC at $68,000, 8 bps: $54.40 — 1.36 HYPE at $40, on 100 HYPE not delegated. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const order = market({ type: "limit", tif: "Ioc", price: 68_000, size: { coins: 1 } });
  const { ride } = priorityGoing(order, 68_000, OWNER, 5_000);
  assert.deepEqual([round(ride.usd), round(ride.hype)], [54.4, 1.36]);
  /* 0.1 of it filled: a tenth of the fee — not ten times it. */
  priorityAnswered(ride, filled(0.1, 68_000));
  const last = usePriority.getState().last;
  assert.deepEqual([round(last.usd), round(last.hype)], [5.44, 0.136], "the fee on 0.1 BTC");
  assert.equal(last.bps, 8);
  assert.equal(last.at, 5_000);
  assert.deepEqual(usePriority.getState().spent, [{ hype: ride.hype, at: 5_000 }], "the cover stays the whole order's until a read holds it");
  /* Filled at another price: the fee is on what filled, at it — still at the HYPE price the fee was counted at. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  priorityAnswered(priorityGoing(order, 68_000, OWNER, 6_000).ride, filled(0.25, 68_100));
  assert.deepEqual([round(usePriority.getState().last.usd), round(usePriority.getState().last.hype)], [round(0.25 * 68_100 * 0.0008), round((0.25 * 68_100 * 0.0008) / 40)]);
  /* Two orders of one action filled: both count. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  priorityAnswered(priorityGoing(order, 68_000, OWNER, 7_000).ride, { ...filled(0.1, 68_000), legs: [{ kind: "filled", oid: 1, cloid: null, size: 0.1, averagePrice: 68_000 }, { kind: "filled", oid: 2, cloid: null, size: 0.2, averagePrice: 68_000 }] });
  assert.equal(round(usePriority.getState().last.usd), round(0.3 * 68_000 * 0.0008));
  /* What filled not known — a fill with no size Hyperliquid named: the fee counted as it left, the most it could be. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const whole = priorityGoing(order, 68_000, OWNER, 8_000).ride;
  priorityAnswered(whole, filled(0, 0));
  assert.deepEqual(usePriority.getState().last, whole);
  /* Filled whole: the fee as it left. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const all = priorityGoing(order, 68_000, OWNER, 9_000).ride;
  priorityAnswered(all, filled(1, 68_000));
  assert.deepEqual([round(usePriority.getState().last.usd), round(usePriority.getState().last.hype)], [round(all.usd), round(all.hype)]);
});

test("a fill known only by asking — Hyperliquid silent, `orderStatus` says 0.1 of 1 BTC filled and names no price: $5.44 written, not $54.40", () => {
  /* A market order of 1 BTC with the market at $68,000, 8 bps: $54.40 — 1.36 HYPE at $40. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const { ride } = priorityGoing(market({ size: { coins: 1 } }), 68_000, OWNER, 5_000);
  assert.equal(ride.px, 68_000, "the price its fee was counted at goes with it");
  assert.deepEqual([round(ride.usd), round(ride.hype)], [54.4, 1.36]);
  /* What the engine says of it after asking (`engine/intent.ts`, a fill from `orderStatus`): its size, no average price. */
  const asked = { ok: true, state: "confirmed", settledBy: "status", legs: [{ kind: "filled", oid: 1, cloid: null, size: 0.1, averagePrice: Number.NaN }], priority: { p: 80_000, rode: true, dropped: null } };
  priorityAnswered(ride, asked);
  const last = usePriority.getState().last;
  assert.deepEqual([round(last.usd), round(last.hype)], [5.44, 0.136], "the fee on 0.1 BTC at the price it left at");
  /* A limit IOC: at its own price, the one its fee was counted at. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const limit = priorityGoing(market({ type: "limit", tif: "Ioc", price: 68_500, size: { coins: 1 } }), 68_000, OWNER, 6_000).ride;
  assert.equal(limit.px, 68_500);
  priorityAnswered(limit, asked);
  assert.equal(round(usePriority.getState().last.usd), round(0.1 * 68_500 * 0.0008));
  /* Nor the size known: the most it could be. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const unknown = priorityGoing(market({ size: { coins: 1 } }), 68_000, OWNER, 7_000).ride;
  priorityAnswered(unknown, { ...asked, legs: [{ kind: "filled", oid: 1, cloid: null, averagePrice: Number.NaN }] });
  assert.deepEqual(usePriority.getState().last, unknown);
});

test("the fee is counted at the leverage the order goes at — the position's, as the tools send it — so the confirmation's line and the order agree", () => {
  /* The ticket says $100 of margin at 20×; BTC is held at 5× cross: the order goes at 5× — $500, not $2,000. */
  const order = market({ size: { margin: 100 }, leverage: 20 });
  const account = holding(5);
  assert.equal(requestUsd(order, 68_000), 2_000, "the ticket's own terms");
  assert.equal(requestUsd(order, 68_000, account), 500, "the position's");
  assert.equal(requestUsd(order, 68_000, holding(5)), requestUsd({ ...order, leverage: 5 }, 68_000), "as `atHeldTerms` sends it");
  assert.equal(requestUsd(market({ coin: "ETH", size: { margin: 100 }, leverage: 20 }), 3_000, account), 2_000, "another market: the ticket's terms");
  assert.equal(requestUsd(market(), 68_000, account), 34_000, "coins are coins at any leverage");
  reset({ bps: 4, shown: 1, undelegated: 100 });
  const ahead = priorityAhead(order, 68_000, OWNER, Date.now(), account);
  assert.equal(round(ahead.verdict.usd), 0.2, "the confirmation: 4 bps of $500");
  const { request, ride } = priorityGoing(order, 68_000, OWNER, 5_000, { account, reviewed: ahead });
  assert.equal(request.priority, 40_000);
  assert.equal(round(ride.usd), round(ahead.verdict.usd), "the order: the same sum the review showed");
  priorityAnswered(ride, filled(500 / 68_000, 68_000));
  assert.equal(round(usePriority.getState().last.usd), 0.2, "and the record, once it filled whole");
  /* A balance that covers the fee on $500 but not on $2,000 rides at the position's terms. */
  reset({ bps: 8, shown: 1, undelegated: 10.03 });
  assert.equal(priorityGoing(order, 68_000, OWNER, 6_000).ride, null, "at the ticket's 20×: $1.60, 0.04 HYPE — short");
  reset({ bps: 8, shown: 1, undelegated: 10.03 });
  assert.equal(priorityGoing(order, 68_000, OWNER, 6_000, { account }).request.priority, 80_000, "at the position's 5×: $0.40, 0.01 HYPE — covered");
});

test("what the review showed goes with the order — it never leaves with more priority than the person confirmed", () => {
  const order = market();
  const px = 68_000;
  /* The review said «goes without»: the account not read yet. A read lands before the press reaches the send — the order still goes without. */
  reset({ bps: 4, shown: 1, undelegated: 11, reads: [] });
  const held = priorityAhead(order, px, OWNER);
  assert.deepEqual([held.verdict.ok, held.verdict.why, held.verdict.hold], [false, "HELD", "UNREAD"]);
  usePriority.setState({ reads: QUIET() });
  assert.equal(priorityAhead(order, px, OWNER).verdict.ok, true, "now it would ride");
  assert.deepEqual(priorityGoing(order, px, OWNER, 5_000, { reviewed: held }), { request: order, ride: null }, "the review said without: without");
  assert.deepEqual([usePriority.getState().spent, usePriority.getState().last], [[], null], "no fee counted or written");
  /* Short when reviewed, covered since: without. */
  reset({ bps: 4, shown: 1, undelegated: 10.2 });
  const short = priorityAhead(order, px, OWNER);
  assert.equal(short.verdict.why, "SHORT");
  usePriority.setState({ undelegated: 100 });
  assert.equal(priorityGoing(order, px, OWNER, 5_000, { reviewed: short }).ride, null);
  /* No priority in play at the review (null), an order that takes none, a refusal said: without. */
  for (const [why, review] of [["nothing in play", null], ["takes none", { bps: 4, takes: false, verdict: null, declined: false }], ["a refusal said", { ...priorityAhead(order, px, OWNER), declined: true }]]) {
    reset({ bps: 4, shown: 1, undelegated: 100 });
    assert.equal(priorityGoing(order, px, OWNER, 5_000, { reviewed: review }).ride, null, why);
  }
  /* Reviewed at 2 bps, the rate raised to 8 before the send: it goes at 2, its fee at 2. */
  reset({ bps: 2, shown: 1, undelegated: 100 });
  const two = priorityAhead(order, px, OWNER);
  usePriority.getState().choose(8);
  const raised = priorityGoing(order, px, OWNER, 5_000, { reviewed: two });
  assert.equal(raised.request.priority, 20_000);
  assert.deepEqual([raised.ride.bps, round(raised.ride.usd)], [2, round(two.verdict.usd)]);
  /* Reviewed at 8, lowered to 4 since: the lower, 4. */
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const eight = priorityAhead(order, px, OWNER);
  usePriority.getState().choose(4);
  const lowered = priorityGoing(order, px, OWNER, 5_000, { reviewed: eight });
  assert.equal(lowered.request.priority, 40_000);
  assert.equal(round(lowered.ride.usd), 13.6);
  /* Reviewed yes, and as it leaves the account is not quiet: without. */
  reset({ bps: 4, shown: 1, undelegated: 100 });
  const yes = priorityAhead(order, px, OWNER);
  usePriority.setState({ reads: [accountAt(Date.now(), { used: 105 }), accountAt(Date.now() - 45_000)] });
  assert.equal(priorityGoing(order, px, OWNER, Date.now(), { reviewed: yes }).ride, null);
  /* No review — the desk's keys, one click: what holds as it leaves, as before. */
  reset({ bps: 4, shown: 1, undelegated: 100 });
  assert.equal(priorityGoing(order, px, OWNER, 5_000).request.priority, 40_000);
});

test("an action of this page that takes the priority off is on its way — the order goes without, no fee is counted, and the desk says why", () => {
  reset({ bps: 8, shown: 1, undelegated: 100 });
  const order = market();
  const out = priorityGoing(order, 68_000, OWNER, 5_000, { onPage: () => true });
  assert.deepEqual(out, { request: order, ride: null });
  assert.deepEqual(usePriority.getState().spent, []);
  assert.equal(usePriority.getState().last.dropped, "ACTION", "the desk's last order: without priority, another action was on its way");
  assert.equal(usePriority.getState().declined, null, "not a refusal: the switch stays on");
  /* Nothing out: it rides. */
  assert.equal(priorityGoing(order, 68_000, OWNER, 6_000, { onPage: () => false }).request.priority, 80_000);
});

test("the feed reads the ledger on Hyperliquid's clock as the trading code saw it — a machine a minute fast still holds a transfer of a moment ago; with the clock not seen, CLOCK", async () => {
  usePriority.setState({ bps: 0, shown: 0, owner: null, undelegated: null, delegated: null, mode: null, hypePx: null, ticketUsd: null, last: null, readAt: null, spent: [], declined: null, reads: [] });
  /* This machine's clock runs a minute ahead of Hyperliquid's (`venue` — Hyperliquid's less this machine's). */
  const { page, feed } = feeding({ venue: -60_000 });
  const hide = usePriority.getState().show();
  usePriority.getState().choose(2);
  await settle();
  const venueNow = page.at - 60_000;
  assert.equal(page.holds[0].since, venueNow - HOLD_LEDGER_MS, "the ledger from Hyperliquid's time, not this machine's");
  assert.equal(usePriority.getState().reads[0].venueAt, venueNow);
  /* A transfer of the account's own 10 s ago on Hyperliquid's clock — 70 s ago on this machine's. */
  page.ledger = [{ time: venueNow + HOLD_PAIR_MS - 10_000, hash: "0x00", delta: { type: "accountClassTransfer", usdc: "10.0", toPerp: true } }];
  await page.quiet();
  assert.equal(holdNow(usePriority.getState(), page.at), "MOVED");
  /* Hyperliquid's clock not seen lately: against this machine's alone a transfer's age is a guess — a machine more than a
     minute fast makes one of a moment ago look old — so the read holds the priority off, and the desk says why. */
  page.venue = null;
  page.at += HOLD_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(usePriority.getState().reads[0].venueAt, null);
  assert.equal(holdNow(usePriority.getState(), page.at), "CLOCK");
  usePriority.setState({ undelegated: 100, delegated: 10, mode: "standard", hypePx: 40 });
  const verdict = priorityVerdict(usePriority.getState(), 1_000, page.at);
  assert.deepEqual([verdict.ok, verdict.why, verdict.hold], [false, "HELD", "CLOCK"], "no priority on it");
  assert.equal(priorityGoing(market(), 68_000, OWNER, page.at).ride, null, "the order goes without");
  /* The desk's line and the chart's review say it in a sentence of its own, every language (the held keys below). */
  assert.match(read("components/scalp/Priority.tsx"), /verdict\.hold === 'UNREAD' \|\| verdict\.hold === 'CLOCK' \? s\.priorityWhy/);
  /* Seen again: the next pair weighs the ledger on Hyperliquid's clock as ever. */
  page.venue = -60_000;
  page.ledger = [];
  page.at += HOLD_EVERY_MS;
  page.changed();
  await settle();
  assert.equal(holdNow(usePriority.getState(), page.at), null);
  feed.stop();
  hide();
});
