import { test } from "node:test";
import assert from "node:assert/strict";

import {
  checkDailyStreak,
  checkDailyToday,
  checkGuard,
  checkInvite,
  checkStop,
  checkTelegram,
  checkWeek,
  checkXpChain,
  claimKeyOf,
  depositsOf,
  FORBIDDEN_BASES,
  friendDaysOf,
  GENESIS,
  INVITE_MOST,
  lastWeekOf,
  lessonPasses,
  LEVELS,
  levelOf,
  MISSIONS,
  missionOf,
  moneyOf,
  nextXpEntry,
  parseXpEntry,
  ruleHashOf,
  ruleOf,
  SOON,
  statesOf,
  tradeFactsOf,
  UNLOCKS,
  weekStartOf,
  xpOf,
} from "./missions.ts";
import { GUARD_TAG } from "./discipline.ts";

/**
 * Missions, XP and levels: the XP rule (never for the number of trades or volume), the levels, the journal's
 * chain, a second Verify that gives nothing, and the trade checks on fills and orders as Hyperliquid tells them — an
 * order as an `open` row when it was placed and another row of how it ended.
 */

const USER = "0xa11ce00000000000000000000000000000000001";
const FRIEND = "0xb0b0000000000000000000000000000000000002";
const MIN = 60_000;
const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 10, 2, 9); // Monday 2 November 2026
const NOW = Date.UTC(2026, 10, 18, 12); // Wednesday 18 November

let tid = 100;
function fill({ user = USER, coin = "BTC", time, side, px, sz, start, oid = 1, liq = false, shareTid = null }) {
  const id = shareTid ?? (tid += 1);
  return {
    coin,
    px: String(px),
    sz: String(sz),
    side,
    time,
    startPosition: String(start),
    dir: side === "B" ? (start < 0 ? "Close Short" : "Open Long") : start > 0 ? "Close Long" : "Open Short",
    closedPnl: "0",
    hash: `0x${id.toString(16).padStart(64, "0")}`,
    oid,
    crossed: true,
    fee: "0.1",
    builderFee: "0",
    tid: id,
    feeToken: "USDC",
    twapId: null,
    ...(liq ? { liquidation: { liquidatedUser: user, markPx: String(px), method: "market" } } : {}),
  };
}

/** A long of `sz` from `at`, closed `hold` later. */
function long({ coin = "BTC", at, hold = H, px = 100, exit = 101, sz = 1, liq = false, openOid = 1, closeOid = 2 }) {
  return [fill({ coin, time: at, side: "B", px, sz, start: 0, oid: openOid }), fill({ coin, time: at + hold, side: "A", px: exit, sz, start: sz, oid: closeOid, liq })];
}

let oidN = 5_000;
/** A stop over a long as `historicalOrders` tells it: an `open` row when placed, then the row of how it ended. */
function stopRows({ coin = "BTC", from, to, px = 95, sz = 1, status = "canceled", cloid = null, oid }) {
  const id = oid ?? (oidN += 1);
  const order = { coin, side: "A", limitPx: String(px), sz: String(sz), oid: id, timestamp: from, triggerCondition: "Price below", isTrigger: true, triggerPx: String(px), children: [], isPositionTpsl: false, reduceOnly: true, orderType: "Stop Market", origSz: String(sz), tif: null, cloid };
  return [
    { order, status: "open", statusTimestamp: from },
    { order: { ...order, sz: "0" }, status, statusTimestamp: to },
  ];
}

const GUARD_CLOID = `${GUARD_TAG}00000000000000000001`;

const facts = (fills, orders, { whole = true, readAt = NOW, user = USER } = {}) => tradeFactsOf({ address: user, fills: [fills], fillsWhole: whole, orders, readAt });

/* ------------------------------------------------------------------ the XP rule */

test("the XP rule: no mission rewards the number of trades or volume, and none repeats per trade", () => {
  for (const m of MISSIONS) {
    assert.ok(!FORBIDDEN_BASES.includes(m.basis), `${m.id} rewards ${m.basis}`);
    assert.ok(["once", "daily", "weekly", "per-friend"].includes(m.repeat), `${m.id} repeats ${m.repeat}`);
    assert.ok(Number.isSafeInteger(m.xp) && m.xp > 0 && m.xp <= 200, `${m.id} gives ${m.xp}`);
    assert.equal(Object.keys(ruleOf(m)).some((k) => /trade|volume|notional|count/i.test(k)), false);
  }
  assert.deepEqual(new Set(MISSIONS.map((m) => m.group)), new Set(["start", "learn", "daily", "demo", "invite"]));
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
});

test("the XP rule: a thousand big trades earn exactly what one small trade earns from each trade mission", () => {
  const small = [...long({ at: T0, sz: 0.01 })];
  const smallOrders = stopRows({ from: T0 + 400, to: T0 + H, sz: 0.01 });
  const many = [];
  const manyOrders = [];
  for (let i = 0; i < 1_000; i++) {
    const at = T0 + i * 2 * H;
    many.push(...long({ at, sz: 50, px: 90_000, exit: 90_100 }));
    manyOrders.push(...stopRows({ from: at + 400, to: at + H, sz: 50, px: 85_000 }));
  }
  const a = facts(small, smallOrders);
  const b = facts(many, manyOrders);
  assert.ok(b.trades > a.trades * 900);
  const xpFor = (f, check) => {
    const r = check(f);
    return r.ok ? missionOf(check === checkStop ? "first-stop" : "first-guard").xp : 0;
  };
  assert.equal(xpFor(a, checkStop), xpFor(b, checkStop));
  assert.equal(xpFor(a, checkGuard), xpFor(b, checkGuard));
  // And the journal takes the mission once, whatever the trades.
  let journal = [];
  for (const f of [a, b, b, b]) {
    const r = checkStop(f);
    const next = nextXpEntry(journal, { wallet: USER, mission: missionOf("first-stop"), result: r, facts: { trade: r.proof.trade }, money: false, at: NOW });
    if (next.kind === "new") journal = [...journal, next.entry];
  }
  assert.equal(xpOf(journal), 150);
});

test("what a level opens is a description only, and AI credits, USDC and chests are «soon»", () => {
  assert.ok(UNLOCKS.length >= 3);
  for (const u of UNLOCKS) {
    assert.equal(u.on, false);
    assert.ok(LEVELS.some((l) => l.n === u.level));
  }
  assert.deepEqual([...SOON], ["ai-credits", "usdc", "chests"]);
});

/* ------------------------------------------------------------------ levels */

test("levels: thresholds in order, the bar inside a level, the top level full", () => {
  for (let i = 1; i < LEVELS.length; i++) assert.ok(LEVELS[i].from > LEVELS[i - 1].from && LEVELS[i].n === i + 1);
  assert.equal(levelOf(0).level.n, 1);
  assert.equal(levelOf(-50).xp, 0);
  assert.equal(levelOf(99).level.n, 1);
  assert.equal(levelOf(100).level.n, 2);
  const mid = levelOf(175);
  assert.equal(mid.level.n, 2);
  assert.equal(mid.into, 75);
  assert.equal(mid.span, 150);
  assert.equal(mid.share, 0.5);
  const top = levelOf(1_000_000);
  assert.equal(top.level.n, LEVELS.length);
  assert.equal(top.next, null);
  assert.equal(top.share, 1);
});

/* ------------------------------------------------------------------ journal */

const claimOf = (id, result, at = NOW) => ({ wallet: USER, mission: missionOf(id), result, facts: result, money: false, at });

test("the journal: only added to, each entry chained to the one before, its hash its own", () => {
  let journal = [];
  const add = (id, result, at) => {
    const next = nextXpEntry(journal, claimOf(id, result, at));
    assert.equal(next.kind, "new");
    journal = [...journal, next.entry];
    return next.entry;
  };
  const first = add("first-stop", { ok: true, period: "once", proof: { trade: "x" } }, NOW);
  assert.equal(first.prev, GENESIS);
  assert.equal(first.n, 1);
  assert.equal(first.rule, "first-stop@1");
  assert.equal(first.ruleHash, ruleHashOf(missionOf("first-stop")));
  add("daily-today", checkDailyToday(true, NOW), NOW);
  add("daily-today", checkDailyToday(true, NOW + DAY), NOW + DAY);
  assert.deepEqual(checkXpChain(journal), []);
  assert.equal(xpOf(journal), 170);
  // A changed entry, a dropped one, one out of turn: each shows.
  const forged = journal.map((e, i) => (i === 1 ? { ...e, xp: 1_000 } : e));
  assert.ok(checkXpChain(forged).some((p) => p.includes("hash is not its own")));
  assert.ok(checkXpChain([journal[0], journal[2]]).length > 0);
  assert.ok(checkXpChain([journal[1], journal[0], journal[2]]).length > 0);
  // Read back from JSON, the same.
  assert.deepEqual(journal.map((e) => parseXpEntry(JSON.parse(JSON.stringify(e)))), journal);
  assert.equal(parseXpEntry({ ...journal[0], money: "no" }), null);
});

test("a second Verify of the same mission and period gives nothing: the entry already there", () => {
  const r = { ok: true, period: "once", proof: { trade: "x" } };
  const one = nextXpEntry([], claimOf("first-guard", r));
  const again = nextXpEntry([one.entry], claimOf("first-guard", r, NOW + 5 * MIN));
  assert.equal(again.kind, "already");
  assert.equal(again.entry, one.entry);
  // A daily mission: once a day, again the next day.
  const today = nextXpEntry([one.entry], claimOf("daily-today", checkDailyToday(true, NOW)));
  const j = [one.entry, today.entry];
  assert.equal(nextXpEntry(j, claimOf("daily-today", checkDailyToday(true, NOW + H))).kind, "already");
  assert.equal(nextXpEntry(j, claimOf("daily-today", checkDailyToday(true, NOW + DAY))).kind, "new");
  // A once mission is never claimed for another period.
  assert.throws(() => nextXpEntry([], claimOf("first-stop", { ok: true, period: "2026-11-18", proof: {} })));
  // A forged journal that writes a claim twice is not a chain.
  assert.ok(checkXpChain([one.entry, nextXpEntry([one.entry], claimOf("daily-today", checkDailyToday(true, NOW))).entry, { ...one.entry }]).length > 0);
  assert.equal(claimKeyOf("a", "b"), "a|b");
});

test("friends: each once, at most INVITE_MOST", () => {
  let journal = [];
  for (let i = 0; i < INVITE_MOST + 2; i++) {
    const friend = `0x${String(i + 1).padStart(40, "f")}`;
    const next = nextXpEntry(journal, claimOf("invite", { ok: true, period: friend, proof: { friend } }));
    if (i < INVITE_MOST) {
      assert.equal(next.kind, "new");
      journal = [...journal, next.entry];
      assert.equal(nextXpEntry(journal, claimOf("invite", { ok: true, period: friend, proof: { friend } })).kind, "already");
    } else assert.deepEqual(next, { kind: "refused", reason: "friends-most" });
  }
  assert.equal(xpOf(journal), INVITE_MOST * missionOf("invite").xp);
});

test("money: never while the wallet's first fill is younger than 14 days, or unknown", () => {
  assert.equal(moneyOf(null, NOW), false);
  assert.equal(moneyOf(NOW - 13 * DAY, NOW), false);
  assert.equal(moneyOf(NOW - 14 * DAY, NOW), true);
});

test("states: done for the period, Demo not checkable, a hidden mission left out", () => {
  const e1 = nextXpEntry([], claimOf("daily-today", checkDailyToday(true, NOW))).entry;
  const states = statesOf([e1], NOW, new Set(["telegram"]));
  assert.equal(states.find((s) => s.id === "daily-today").done, true);
  assert.equal(statesOf([e1], NOW + DAY).find((s) => s.id === "daily-today").done, false);
  assert.equal(states.find((s) => s.id === "demo-stop").open, false);
  assert.equal(states.some((s) => s.id === "telegram"), false);
});

/* ------------------------------------------------------------------ trade checks */

test("first stop: a stop placed with the opening and kept to the close, told in two rows, is found", () => {
  const fills = long({ at: T0, exit: 95, closeOid: 7001 });
  const orders = stopRows({ from: T0 + 400, to: T0 + H, status: "triggered", oid: 7001 });
  const r = checkStop(facts(fills, orders));
  assert.equal(r.ok, true);
  assert.equal(r.period, "once");
  assert.match(String(r.proof.trade), /-BTC$/);
});

test("first stop: the `open` row alone is not a stop still standing when the order's last word ended it early", () => {
  // Placed with the opening, cancelled ten minutes in: the trade was bare after — not a stop from the opening.
  const fills = long({ at: T0, hold: H });
  const orders = stopRows({ from: T0 + 400, to: T0 + 10 * MIN, status: "canceled" });
  assert.deepEqual(checkStop(facts(fills, orders)), { ok: false, reason: "no-stop" });
  // Read with the `open` row only (one row an order hides the end): it would look like it stood — the reason the
  // fixtures keep both rows.
  const openOnly = [orders[0]];
  assert.equal(checkStop(facts(fills, openOnly)).ok, true);
});

test("first stop: a late stop, a Guard only, no trades, an open trade, orders not read", () => {
  const fills = long({ at: T0 });
  assert.deepEqual(checkStop(facts(fills, stopRows({ from: T0 + 20 * MIN, to: T0 + H }))), { ok: false, reason: "no-stop" });
  assert.deepEqual(checkStop(facts(fills, stopRows({ from: T0 + 400, to: T0 + H, cloid: GUARD_CLOID }))), { ok: false, reason: "no-stop" });
  assert.deepEqual(checkStop(facts([], [])), { ok: false, reason: "no-trades" });
  assert.deepEqual(checkStop(facts([fill({ time: T0, side: "B", px: 100, sz: 1, start: 0 })], [])), { ok: false, reason: "no-closed" });
  assert.deepEqual(checkStop(facts(fills, null)), { ok: false, reason: "orders-unread" });
});

test("first stop: trades older than the orders Hyperliquid keeps are unknown, never «no stop»", () => {
  const fills = long({ at: T0 });
  const orders = [];
  for (let i = 0; i < 1_000; i++) orders.push(...stopRows({ coin: "ETH", from: T0 + DAY + i * MIN, to: T0 + DAY + i * MIN + 1_000 }));
  assert.equal(orders.length, 2_000);
  assert.deepEqual(checkStop(facts(fills, orders)), { ok: false, reason: "orders-old" });
});

test("first Guard: RXN's Guard standing at the opening; placed an hour later it is not", () => {
  const fills = long({ at: T0 });
  assert.equal(checkGuard(facts(fills, stopRows({ from: T0 + 400, to: T0 + H, cloid: GUARD_CLOID }))).ok, true);
  assert.deepEqual(checkGuard(facts(fills, stopRows({ from: T0 + H / 2, to: T0 + H, cloid: GUARD_CLOID }))), { ok: false, reason: "no-guard" });
  assert.deepEqual(checkGuard(facts(fills, stopRows({ from: T0 + 400, to: T0 + H }))), { ok: false, reason: "no-guard" });
  // A Guard on a position still open counts too.
  const open = [fill({ time: T0, side: "B", px: 100, sz: 1, start: 0 })];
  assert.equal(checkGuard(facts(open, [stopRows({ from: T0 + 400, to: T0 + 400, cloid: GUARD_CLOID })[0]])).ok, true);
});

test("a clean week: the last whole week, a trade closed in it, none liquidated; its period is the week", () => {
  const w = lastWeekOf(NOW);
  assert.equal(new Date(w.from).getUTCDay(), 1);
  assert.equal(w.to - w.from, 7 * DAY);
  assert.equal(w.name, "w2026-11-09");
  assert.equal(weekStartOf(Date.UTC(2026, 10, 15, 23)), Date.UTC(2026, 10, 9));
  const inWeek = long({ at: w.from + DAY });
  const ok = checkWeek(facts(inWeek, []), NOW);
  assert.deepEqual(ok, { ok: true, period: "w2026-11-09", proof: { week: "w2026-11-09" } });
  assert.deepEqual(checkWeek(facts(long({ at: w.from + DAY, liq: true, exit: 80 }), []), NOW), { ok: false, reason: "liquidated" });
  assert.deepEqual(checkWeek(facts(long({ at: w.to + H }), []), NOW), { ok: false, reason: "no-week-trades" });
});

/* ------------------------------------------------------------------ other checks */

test("a lesson: all three answers right; the count of right ones otherwise", () => {
  assert.deepEqual(lessonPasses([1, 0, 2], [1, 0, 2]), { ok: true, period: "once", proof: { right: 3 } });
  assert.deepEqual(lessonPasses([1, 1, 2], [1, 0, 2]), { ok: false, reason: "wrong-answers", have: 2, need: 3 });
  assert.equal(lessonPasses([1, 0], [1, 0, 2]).ok, false);
  assert.equal(lessonPasses("1,0,2", [1, 0, 2]).ok, false);
  assert.equal(lessonPasses(["1", 0, 2], [1, 0, 2]).ok, false);
});

test("Daily Call: today's answer once a day; a streak of seven once", () => {
  assert.deepEqual(checkDailyToday(true, NOW), { ok: true, period: "2026-11-18", proof: { day: "2026-11-18" } });
  assert.deepEqual(checkDailyToday(false, NOW), { ok: false, reason: "no-answer-today" });
  assert.equal(checkDailyStreak(7, 7).ok, true);
  assert.deepEqual(checkDailyStreak(4, 7), { ok: false, reason: "streak-short", have: 4, need: 7 });
});

test("Telegram: a member, an admin or a restricted member is in the chat; one who left is not", () => {
  for (const s of ["member", "administrator", "creator"]) assert.equal(checkTelegram(s).ok, true);
  assert.equal(checkTelegram("restricted", true).ok, true);
  assert.equal(checkTelegram("restricted", false).ok, false);
  assert.equal(checkTelegram("left").ok, false);
  assert.equal(checkTelegram("kicked").ok, false);
});

test("an invitation: $100 deposited and two trading days — days against the inviter do not count", () => {
  const ledger = [
    { time: T0, hash: "0x1", delta: { type: "deposit", usdc: "60.0" } },
    { time: T0 + H, hash: "0x2", delta: { type: "internalTransfer", usdc: "500.0", user: USER, destination: FRIEND, fee: "0" } },
    { time: T0 + 2 * H, hash: "0x3", delta: { type: "deposit", usdc: "45.5" } },
  ];
  assert.equal(depositsOf(ledger), 105.5);
  const day1 = long({ at: T0 + DAY }).map((f) => ({ ...f }));
  const day2 = long({ at: T0 + 2 * DAY });
  // Day three is a trade against the inviter: the same trade id on both sides.
  const ringTid = 999_001;
  const day3Friend = [fill({ user: FRIEND, time: T0 + 3 * DAY, side: "B", px: 100, sz: 1, start: 0, shareTid: ringTid })];
  const inviterFills = [fill({ time: T0 + 3 * DAY, side: "A", px: 100, sz: 1, start: 0, shareTid: ringTid })];
  assert.deepEqual(friendDaysOf([[...day1, ...day3Friend]], [inviterFills]), ["2026-11-03"]);
  const base = { inviter: USER, friend: FRIEND, ledger, inviterFills: [inviterFills], counted: 0, since: T0 - DAY };
  assert.deepEqual(checkInvite({ ...base, friendFills: [[...day1, ...day3Friend]] }), { ok: false, reason: "days-short", have: 1, need: 2 });
  assert.deepEqual(checkInvite({ ...base, friendFills: [[...day1, ...day2]] }), { ok: true, period: FRIEND, proof: { friend: FRIEND, days: 2 } });
  assert.deepEqual(checkInvite({ ...base, ledger: ledger.slice(0, 2), friendFills: [[...day1, ...day2]] }), { ok: false, reason: "deposit-short", have: 60, need: 100 });
  assert.deepEqual(checkInvite({ ...base, friend: USER, friendFills: [[...day1, ...day2]] }), { ok: false, reason: "self" });
  assert.deepEqual(checkInvite({ ...base, counted: INVITE_MOST, friendFills: [[...day1, ...day2]] }), { ok: false, reason: "friends-most", have: INVITE_MOST, need: INVITE_MOST });
  // Money and days before the friend took the invitation do not count: an old trader is no new friend.
  assert.deepEqual(checkInvite({ ...base, since: T0 + 1.5 * DAY, friendFills: [[...day1, ...day2]] }), { ok: false, reason: "deposit-short", have: 0, need: 100 });
  assert.equal(depositsOf(ledger, T0 + H), 45.5);
  assert.deepEqual(friendDaysOf([[...day1, ...day2]], [], T0 + 1.5 * DAY), ["2026-11-04"]);
});

test("an invitation: money moved in from outside counts — an exchange or Relay `send`, Unit's `spotTransfer`; the account's own moves and the inviter's money do not", () => {
  // Rows as Hyperliquid answers them: most active accounts have no `deposit` at all. Made-up addresses.
  const SOLVER = "0x5017e40000000000000000000000000000000003";
  const UNIT = "0x0417000000000000000000000000000000000004";
  const ledger = [
    { time: T0, hash: "0x1", delta: { type: "send", user: SOLVER, destination: FRIEND, sourceDex: "spot", destinationDex: "", token: "USDC", amount: "70.0", usdcValue: "70.0", fee: "0.0", nativeTokenFee: "0.0", nonce: 1, feeToken: "" } },
    { time: T0 + H, hash: "0x2", delta: { type: "spotTransfer", token: "UBTC", amount: "0.0004", usdcValue: "40.5", user: UNIT, destination: FRIEND, fee: "0.0", nativeTokenFee: "0.0", nonce: 2, feeToken: "" } },
    // Its own money between its perps and spot: no new money.
    { time: T0 + 2 * H, hash: "0x3", delta: { type: "send", user: FRIEND, destination: FRIEND, sourceDex: "", destinationDex: "spot", token: "USDC", amount: "500.0", usdcValue: "500.0", fee: "0.0", nativeTokenFee: "0.0", nonce: 3, feeToken: "" } },
    { time: T0 + 2 * H, hash: "0x4", delta: { type: "accountClassTransfer", usdc: "500.0", toPerp: true } },
    // The inviter's own money: no new friend's.
    { time: T0 + 3 * H, hash: "0x5", delta: { type: "send", user: USER, destination: FRIEND, sourceDex: "", destinationDex: "", token: "USDC", amount: "900.0", usdcValue: "900.0", fee: "0.0", nativeTokenFee: "0.0", nonce: 4, feeToken: "" } },
    // Money the friend sent away is not money in.
    { time: T0 + 4 * H, hash: "0x6", delta: { type: "send", user: FRIEND, destination: SOLVER, sourceDex: "", destinationDex: "spot", token: "USDC", amount: "20.0", usdcValue: "20.0", fee: "0.0", nativeTokenFee: "0.0", nonce: 5, feeToken: "" } },
  ];
  assert.equal(depositsOf(ledger, 0, FRIEND, USER), 110.5);
  assert.equal(depositsOf(ledger), 0, "without the account named, only bridge deposits are known");
  const days = [...long({ at: T0 + DAY }), ...long({ at: T0 + 2 * DAY })];
  assert.deepEqual(checkInvite({ inviter: USER, friend: FRIEND, ledger, friendFills: [days], inviterFills: [[]], counted: 0, since: T0 - DAY }), { ok: true, period: FRIEND, proof: { friend: FRIEND, days: 2 } });
  assert.deepEqual(checkInvite({ inviter: USER, friend: FRIEND, ledger: ledger.slice(1), friendFills: [days], inviterFills: [[]], counted: 0, since: T0 - DAY }), { ok: false, reason: "deposit-short", have: 40, need: 100 });
});
