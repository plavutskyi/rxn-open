import assert from "node:assert/strict";
import test from "node:test";

import { IntentEngine } from "./intent.ts";
import { priorityFor } from "./priority.ts";
import { accountRead, actionRequests, HOLD_FRESH_MS, HOLD_LEDGER_MS, HOLD_QUIET_MS, HOLD_SILENT_MS, HOLD_SKEW_MS, lastOffPriority, ledgerSince, offAge, offPriorityFlight, ownBetween, priorityHold, twapsRunning } from "./priority-hold.ts";

/**
 * A priority is promised only on an account seen quiet — read from Hyperliquid, whoever acts on it: a TWAP, a
 * transfer, another tab. The answers are in the shapes Hyperliquid's docs give them (info endpoint: «Query user rate
 * limits», «Retrieve a user's non-funding ledger updates», «Retrieve a user's TWAP history»).
 */

const USER = "0x00000000000000000000000000000000000000aa";
const OTHER = "0x00000000000000000000000000000000000000bb";
const QUIET = { p: 80_000, notionalUsd: 1_000, hypePx: 40, undelegated: 11, delegated: 10, mode: "standard" };
const own = (left, answered = left) => ({ left, answered });
const rate = (used) => ({ cumVlm: "2854574.59", nRequestsUsed: used, nRequestsCap: 2864574, nRequestsSurplus: 0 });
const twap = (status, over = {}) => ({ time: 1_763_000_000, state: { coin: "BTC", executedNtl: "0.0", executedSz: "0.0", minutes: 30, randomize: false, reduceOnly: false, side: "B", sz: "0.1", timestamp: 1_763_000_000_000, user: USER }, status: { status }, twapId: 7, ...over });
const ledger = (time, delta) => ({ time, hash: "0x00", delta });
/** A read of the account as the feed makes it: three answers, and this page's own requests around them. */
/* Hyperliquid's clock seen as the read was asked for, and this machine's on time with it — unless a test says otherwise. */
const read = (at, over = {}) => accountRead({ user: USER, askedAt: at, answeredAt: at + 200, venueAt: over.venueAt === undefined ? at : over.venueAt, rateLimit: rate(over.used ?? 100), ledger: over.ledger ?? [], twapHistory: over.twaps ?? [], ownAtAsk: over.ownAtAsk ?? own(0), ownAtAnswer: over.ownAtAnswer ?? own(0) });

test("what Hyperliquid counts as requests of the address — a batch of n orders, cancels or modifies is n, any other action one", () => {
  assert.equal(actionRequests({ type: "order", orders: [{}, {}, {}], grouping: "na" }), 3);
  assert.equal(actionRequests({ type: "cancel", cancels: [{}, {}] }), 2);
  assert.equal(actionRequests({ type: "cancelByCloid", cancels: [{}] }), 1);
  assert.equal(actionRequests({ type: "batchModify", modifies: [{}, {}] }), 2);
  for (const type of ["updateLeverage", "updateIsolatedMargin", "twapOrder", "twapCancel", "usdClassTransfer", "withdraw3", "noop"]) assert.equal(actionRequests({ type }), 1, type);
  assert.equal(actionRequests(null), 1, "whatever it is, it is at least one");
});

test("the state of the account not known — no read, one read alone, a read too old, a part not answered — is no priority promised", () => {
  const now = 1_000_000;
  assert.equal(priorityHold({ now, last: null, before: null }), "UNREAD", "never read");
  assert.equal(priorityHold({ now, last: read(now), before: null }), "UNREAD", "one read says nothing of what else acts on the account");
  assert.equal(priorityHold({ now, last: read(now - 5_000), before: read(now - 20_000) }), null, "two reads in a row, fresh and quiet: the account is quiet");
  assert.equal(priorityHold({ now: now + HOLD_FRESH_MS + 1, last: read(now), before: read(now - 15_000) }), "UNREAD", "the last read too old");
  assert.equal(priorityHold({ now, last: read(now - 20_000), before: read(now - 5_000) }), "UNREAD", "reads out of order");
  assert.equal(priorityHold({ now, last: read(now, { used: 90 }), before: read(now - 15_000, { used: 100 }) }), "UNREAD", "a count that went back is not a count");
  /* A part not answered: the read is no read. */
  const parts = { user: USER, askedAt: now, answeredAt: now, ownAtAsk: own(0), ownAtAnswer: own(0) };
  assert.ok(accountRead({ ...parts, rateLimit: rate(1), ledger: [], twapHistory: [] }));
  for (const [why, bad] of [
    ["the rate limit refused", { rateLimit: { status: "err" } }],
    ["the ledger not a list", { ledger: null }],
    ["a ledger entry with no time", { ledger: [{ delta: { type: "withdraw" } }] }],
    ["the TWAP history not a list", { twapHistory: "busy" }],
    ["the TWAP history cut short — a long TWAP may be missing", { twapHistory: Array.from({ length: 2_000 }, () => twap("finished")) }],
  ]) {
    assert.equal(accountRead({ ...parts, rateLimit: rate(1), ledger: [], twapHistory: [], ...bad }), null, why);
  }
  /* And the engine's verdict on it: no priority, and why. */
  assert.deepEqual(priorityFor({ ...QUIET, hold: "UNREAD" }), { ok: false, why: "HELD", hold: "UNREAD", usd: 0.8, hype: 0.02 });
  assert.deepEqual(priorityFor(QUIET), { ok: false, why: "HELD", hold: "UNREAD", usd: 0.8, hype: 0.02 }, "a hold left out is not known — never quiet");
  assert.equal(priorityFor({ ...QUIET, hold: null }).ok, true);
});

test("a TWAP that may still run on the account — started here or anywhere — holds the priority off until it ends", () => {
  const now = 1_000_000;
  assert.equal(twapsRunning([twap("activated")]), 1);
  assert.equal(twapsRunning([twap("waitingForTrigger")]), 1, "one waiting for its trigger may start any moment");
  assert.equal(twapsRunning([twap("someNewWord")]), 1, "a word not known is no end");
  assert.equal(twapsRunning([twap("finished"), twap("activated", { time: 1_762_999_000 })]), 0, "the newest word on it is its end");
  assert.equal(twapsRunning([twap("terminated")]), 0);
  assert.equal(priorityHold({ now, last: read(now, { twaps: [twap("activated")] }), before: read(now - 15_000) }), "TWAP");
  assert.equal(priorityHold({ now, last: read(now, { twaps: [twap("finished")] }), before: read(now - 15_000) }), null);
  assert.deepEqual(priorityFor({ ...QUIET, hold: "TWAP" }).why, "HELD");
});

test("a transfer, a withdrawal, a staking or vault move of the account's own in the last minute holds it off; money that only came in does not", () => {
  const now = 1_000_000;
  /* Hyperliquid's clock seen, and this machine's on time: the ledger's times are weighed against Hyperliquid's. */
  const at = (delta, ago = 20_000) => read(now, { venueAt: now, ledger: [ledger(now - ago, delta)] });
  for (const delta of [
    { type: "accountClassTransfer", usdc: "10.0", toPerp: true },
    { type: "withdraw", usdc: "5.0", nonce: 1, fee: "1.0" },
    { type: "internalTransfer", usdc: "1.0", user: USER, destination: OTHER, fee: "0.0" },
    { type: "spotTransfer", token: "HYPE", amount: "1", usdcValue: "40", user: USER, destination: OTHER, fee: "0" },
    { type: "send", token: "USDC", amount: "1", user: USER.toUpperCase().replace("0X", "0x"), destination: OTHER },
    /* A master's move to its sub-account holds both: whoever sent it, it is not money from a stranger. */
    { type: "subAccountTransfer", usdc: "1.0", user: OTHER, destination: USER },
    { type: "vaultDeposit", vault: OTHER, usdc: "100" },
    { type: "cStakingTransfer", token: "HYPE", amount: "10", isDeposit: true },
    { type: "aKindNotSeenYet" },
  ]) {
    assert.equal(priorityHold({ now, last: at(delta), before: read(now - 15_000) }), "MOVED", delta.type);
  }
  for (const delta of [{ type: "deposit", usdc: "100" }, { type: "internalTransfer", usdc: "1.0", user: OTHER, destination: USER, fee: "0.0" }, { type: "send", token: "USDC", amount: "1", user: OTHER, destination: USER }, { type: "liquidation", accountValue: "0" }, { type: "vaultDistribution", vault: OTHER, usdc: "1" }]) {
    assert.equal(priorityHold({ now, last: at(delta), before: read(now - 15_000) }), null, `${delta.type} from ${delta.user ?? "Hyperliquid"}`);
  }
  /* A minute after it, the account is quiet again. */
  const transfer = { type: "accountClassTransfer", usdc: "10.0", toPerp: true };
  assert.equal(priorityHold({ now, last: at(transfer, HOLD_QUIET_MS - 1), before: read(now - 15_000) }), "MOVED");
  assert.equal(priorityHold({ now, last: at(transfer, HOLD_QUIET_MS), before: read(now - 15_000) }), null);
  assert.equal(lastOffPriority([ledger(5, { type: "withdraw" }), ledger(9, { type: "deposit" }), ledger(7, { type: "send", user: USER })], USER), 7, "the newest of the account's own");
});

test("MOVED never weighs Hyperliquid's time against this machine's clock alone — without Hyperliquid's clock no priority is promised (CLOCK)", () => {
  /* Hyperliquid's time now is `venue`; this machine's clock runs a minute ahead of it. A transfer 10 s ago. */
  const venue = 1_763_000_000_000;
  const fast = venue + 60_000;
  const transfer = [ledger(venue - 10_000, { type: "accountClassTransfer", usdc: "10.0", toPerp: true })];
  const pair = (venueAt, at = fast) => ({ now: at, last: read(at, { ledger: transfer, venueAt }), before: read(at - 15_000, { venueAt: venueAt === null ? null : venueAt - 15_000 }) });
  /* Read naively — this machine's time less the transfer's — it would be 70 s old, past the quiet minute. */
  assert.ok(fast - (venue - 10_000) >= HOLD_QUIET_MS, "the naive age is past the window: this is the case the rule guards");
  /* Hyperliquid's clock as the page saw it: the transfer is 10 s old — MOVED. */
  assert.equal(offAge(read(fast, { ledger: transfer, venueAt: venue })), 10_000);
  assert.equal(priorityHold(pair(venue)), "MOVED");
  /* Hyperliquid's clock not seen. A machine a minute fast — the allowance — would still have seen it; one 61 s fast or more
     makes a transfer of a moment ago look older than the quiet minute (`offAge`), and from here that cannot be told apart
     from a machine on time. So the read says CLOCK, whatever its ledger holds: no priority on a guess. */
  const faster = venue + 90_000;
  const recent = [ledger(venue - 40_000, { type: "accountClassTransfer", usdc: "10.0", toPerp: true })];
  assert.ok(offAge(read(faster, { ledger: recent, venueAt: null })) >= HOLD_QUIET_MS, "a machine 90 s fast: the guess ages a transfer of 40 s ago past the quiet minute");
  assert.equal(priorityHold({ now: faster, last: read(faster, { ledger: recent, venueAt: null }), before: read(faster - 15_000, { venueAt: null }) }), "CLOCK", "held, not quiet");
  assert.equal(priorityHold(pair(null)), "CLOCK");
  assert.equal(priorityHold({ now: venue, last: read(venue, { venueAt: null }), before: read(venue - 15_000, { venueAt: null }) }), "CLOCK", "an empty ledger is no proof either: its window is on this machine's clock");
  /* The clock seen again: the same account is weighed as ever. */
  assert.equal(priorityHold({ now: venue, last: read(venue), before: read(venue - 15_000, { venueAt: null }) }), null, "the last read carries the clock: quiet");
  /* A clock that runs slow only holds longer, never shorter: 80 s slow, the transfer 70 s old on Hyperliquid's clock. */
  const slow = venue - 80_000;
  const older = [ledger(venue - 70_000, { type: "withdraw", usdc: "1", nonce: 1, fee: "1" })];
  assert.equal(priorityHold({ now: slow, last: read(slow, { ledger: older, venueAt: venue }), before: read(slow - 15_000, { venueAt: venue - 15_000 }) }), null, "with Hyperliquid's clock: 70 s — quiet");
  assert.equal(priorityHold({ now: slow, last: read(slow, { ledger: older, venueAt: null }), before: read(slow - 15_000, { venueAt: null }) }), "CLOCK", "without it: held, never quiet on a guess");
  /* What comes first stays first: not read, then a TWAP; CLOCK only after them. */
  assert.equal(priorityHold({ now: venue, last: read(venue, { venueAt: null }), before: null }), "UNREAD");
  /* The ledger read reaches back far enough on Hyperliquid's clock. */
  assert.equal(ledgerSince(fast, venue), venue - HOLD_LEDGER_MS);
  assert.ok(HOLD_LEDGER_MS - HOLD_SKEW_MS >= HOLD_QUIET_MS);
  /* A time that is not a figure is not a clock. */
  assert.equal(read(fast, { venueAt: Number.NaN }).venueAt, null);
  assert.equal(priorityHold({ now: fast, last: read(fast, { venueAt: Number.NaN }), before: read(fast - 15_000) }), "CLOCK");
});

test("a build where nothing reads the register keeps no silent action past its window — every record drops what is old", () => {
  const flight = offPriorityFlight();
  /* Without the flag nothing ever asks `held`: a hundred actions Hyperliquid never answered, a minute apart. */
  for (let i = 0; i < 100; i += 1) flight.leaving({ type: "updateLeverage", asset: 0, isCross: true, leverage: 5 }, i * 60_000)(false, i * 60_000 + 20_000);
  assert.equal(flight.kept(), 1, "only the last one is still within its silent window");
  /* One answered, one recorded after the window of the one before: nothing old stays. */
  flight.leaving({ type: "usdClassTransfer" }, 99 * 60_000 + 20_000 + HOLD_SILENT_MS)(true, 99 * 60_000 + 20_000 + HOLD_SILENT_MS + 10);
  assert.equal(flight.kept(), 0, "the silent one past its window went with the next record, the answered one with its answer");
  /* An action still out is never dropped for its age: it is on its way until it is answered or goes silent. */
  const out = flight.leaving({ type: "updateLeverage" }, 0);
  flight.leaving({ type: "order" }, 10 * HOLD_SILENT_MS);
  flight.leaving({ type: "usdSend" }, 10 * HOLD_SILENT_MS)(true, 10 * HOLD_SILENT_MS);
  assert.equal(flight.held(10 * HOLD_SILENT_MS), true, "out, however long");
  out(true, 10 * HOLD_SILENT_MS);
  assert.equal(flight.kept(), 0);
});

test("the page's register of actions that take the priority off — out until answered, a silent one a while longer, any engine's", () => {
  const flight = offPriorityFlight();
  assert.equal(flight.held(0), false);
  /* What keeps the priority is not registered at all. */
  for (const type of ["order", "cancel", "cancelByCloid", "modify", "batchModify", "noop", "scheduledCancel"]) assert.equal(flight.leaving({ type }), null, type);
  /* A leverage change from one engine — the autopilot's — out: held for every other engine on the page. */
  const leverage = flight.leaving({ type: "updateLeverage", asset: 0, isCross: true, leverage: 5 });
  assert.equal(flight.held(1_000), true);
  /* A transfer beside it; answered first: still held by the leverage. */
  const transfer = flight.leaving({ type: "usdClassTransfer", amount: "1", toPerp: false });
  transfer(true, 1_100);
  assert.equal(flight.held(1_200), true);
  leverage(true, 1_300);
  assert.equal(flight.held(1_300), false, "every one answered: nothing holds");
  /* Hyperliquid said nothing: it may still be committed — held for the silent window, then let go. */
  const silent = flight.leaving({ type: "updateIsolatedMargin" });
  silent(false, 2_000);
  assert.equal(flight.held(2_000 + HOLD_SILENT_MS - 1), true);
  assert.equal(flight.held(2_000 + HOLD_SILENT_MS), false);
  /* What is not an action of a known shape takes the priority off: unknown is never «keeps it». */
  const odd = flight.leaving(null);
  assert.equal(flight.held(9_000), true);
  odd(true, 9_000);
  assert.equal(flight.held(9_000), false);
});

test("an engine sees what another engine on the same page sent — its order goes without priority while the other's leverage is out", async () => {
  const flight = offPriorityFlight();
  const sent = [];
  let answerLeverage = null;
  const io = {
    user: USER,
    sign: async () => ({ nonce: Date.now(), signature: { r: "0x1", s: "0x2", v: 27 } }),
    post: async (body) => {
      sent.push(body.action);
      const done = flight.leaving(body.action);
      if (body.action.type === "updateLeverage") {
        await new Promise((resolve) => (answerLeverage = resolve));
        done?.(true, Date.now());
        return { status: "ok", response: { type: "default" } };
      }
      done?.(true, Date.now());
      return { status: "ok", response: { type: "order", data: { statuses: [{ filled: { oid: 1, totalSz: "0.1", avgPx: "68000" } }] } } };
    },
    info: async () => null,
    now: () => Date.now(),
    sleep: async () => undefined,
    priorityHeld: () => flight.held(Date.now()),
  };
  /* The person's engine and the autopilot's: two engines, one page. */
  const person = new IntentEngine(io);
  const pilot = new IntentEngine(io);
  const leverage = pilot.run({ kind: "leverage", asset: 0, coin: "BTC", isCross: true, leverage: 5 }, {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(person.priorityHeld(), true, "the person's engine sees the autopilot's leverage on its way");
  const order = { asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "70000", size: "0.1", reduceOnly: false, kind: { limit: { tif: "Ioc" } } };
  const went = await person.run({ kind: "place", orders: [order], grouping: "na", builder: null, priority: 80_000 }, {});
  assert.deepEqual(went.priority, { p: 80_000, rode: false, dropped: "ACTION" });
  assert.equal(sent.at(-1).grouping, "na", "it left without priority");
  answerLeverage();
  await leverage;
  assert.equal(person.priorityHeld(), false);
  const next = await person.run({ kind: "place", orders: [order], grouping: "na", builder: null, priority: 80_000 }, {});
  assert.deepEqual(next.priority, { p: 80_000, rode: true, dropped: null });
  assert.deepEqual(sent.at(-1).grouping, { p: 80_000 }, "the leverage answered: the next one rides");
  /* An io that knows nothing of the page: the engine knows only its own, as before. */
  const alone = new IntentEngine({ ...io, priorityHeld: undefined });
  assert.equal(alone.priorityHeld(), false);
});

test("more actions counted on the address than this page sent — another tab, a bot, an app — hold it off until two reads say it is quiet", () => {
  const now = 1_000_000;
  const before = read(now - 45_000, { used: 100, ownAtAsk: own(10), ownAtAnswer: own(10) });
  /* This page sent two orders between the reads: the count grew by two — all of it may be this page's. */
  assert.equal(priorityHold({ now, last: read(now, { used: 102, ownAtAsk: own(12), ownAtAnswer: own(12) }), before }), null);
  /* Another tab changed leverage meanwhile: three counted, two sent here. */
  assert.equal(priorityHold({ now, last: read(now, { used: 103, ownAtAsk: own(12), ownAtAnswer: own(12) }), before }), "ELSEWHERE");
  /* Nothing sent here at all, and the count moved: something else acts on the account. */
  assert.equal(priorityHold({ now, last: read(now, { used: 101, ownAtAsk: own(10), ownAtAnswer: own(10) }), before }), "ELSEWHERE");
  /* A request of this page's that left while the first read was out, or came back while the second was: it may be in either count — never taken for another's. */
  const across = read(now - 45_000, { used: 100, ownAtAsk: own(10, 9), ownAtAnswer: own(11, 10) });
  assert.equal(ownBetween(across, read(now, { used: 101, ownAtAsk: own(11), ownAtAnswer: own(12, 11) })), 3);
  assert.equal(priorityHold({ now, last: read(now, { used: 103, ownAtAsk: own(11), ownAtAnswer: own(12, 11) }), before: across }), null);
  assert.equal(priorityHold({ now, last: read(now, { used: 104, ownAtAsk: own(11), ownAtAnswer: own(12, 11) }), before: across }), "ELSEWHERE");
  /* The next pair with nothing from elsewhere: quiet again. */
  const busy = read(now - 45_000, { used: 103 });
  assert.equal(priorityHold({ now, last: read(now, { used: 103 }), before: busy }), null);
});

/**
 * Two tabs of the same account on one venue: Hyperliquid counts every action of the address, whichever tab sent it. What
 * one tab's engine remembers does not see the other's leverage change on its way; the account read does.
 */
test("another tab's action that takes the priority off — this tab's engine does not see it, the account read from Hyperliquid does", async () => {
  let now = 1_000_000;
  const venue = { used: 500, ledger: [], twaps: [], hold: null };
  const tab = (counter) => {
    const io = {
      user: USER,
      async sign() {
        return { nonce: (now += 1), signature: { r: "0x1", s: "0x2", v: 27 } };
      },
      async post(body) {
        counter.left += actionRequests(body.action);
        venue.used += actionRequests(body.action);
        if (venue.hold) await venue.hold;
        counter.answered += actionRequests(body.action);
        return body.action.type === "order" ? { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.001", avgPx: "66000", oid: 1 } }] } } } : { status: "ok", response: { type: "default" } };
      },
      async info(body) {
        if (body.type === "userRateLimit") return rate(venue.used);
        if (body.type === "userNonFundingLedgerUpdates") return venue.ledger;
        if (body.type === "twapHistory") return venue.twaps;
        return null;
      },
      now: () => now,
      sleep: async (ms) => void (now += ms),
    };
    return { engine: new IntentEngine(io), io, counter };
  };
  const a = tab({ left: 0, answered: 0 });
  const b = tab({ left: 0, answered: 0 });
  /* Tab A reads the account, as its feed does, twice — quiet. */
  const readA = async () => {
    const askedAt = now;
    const ownAtAsk = { ...a.counter };
    const [rateLimit, ledgerBody, twapHistory] = await Promise.all([a.io.info({ type: "userRateLimit" }), a.io.info({ type: "userNonFundingLedgerUpdates" }), a.io.info({ type: "twapHistory" })]);
    return accountRead({ user: USER, askedAt, answeredAt: now, venueAt: askedAt, rateLimit, ledger: ledgerBody, twapHistory, ownAtAsk, ownAtAnswer: { ...a.counter } });
  };
  const first = await readA();
  now += 10_000;
  const second = await readA();
  assert.equal(priorityHold({ now, last: second, before: first }), null, "the account is quiet");
  /* Tab B changes leverage — the action is on its way, not committed. */
  let commit;
  venue.hold = new Promise((resolve) => (commit = resolve));
  const leverage = b.engine.run({ kind: "leverage", asset: 0, coin: "BTC", isCross: true, leverage: 5 }, {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(b.engine.priorityHeld(), true, "tab B's own engine knows its action is on its way");
  assert.equal(a.engine.priorityHeld(), false, "tab A's engine knows nothing of it — the gap of one page's memory");
  now += 45_000;
  const third = await readA();
  assert.equal(priorityHold({ now, last: third, before: second }), "ELSEWHERE", "read from Hyperliquid, tab A sees another action on the account");
  assert.equal(priorityFor({ ...QUIET, hold: priorityHold({ now, last: third, before: second }) }).ok, false, "and promises no priority");
  commit();
  venue.hold = null;
  await leverage;
  /* A's own order between reads is A's own: the account stays quiet for A's next pair. */
  await a.engine.run({ kind: "place", orders: [{ asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "66000", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Ioc" } } }], grouping: "na", builder: null }, {});
  now += 45_000;
  const fourth = await readA();
  assert.equal(priorityHold({ now, last: fourth, before: third }), null, "only tab A's own order since: quiet");
});
