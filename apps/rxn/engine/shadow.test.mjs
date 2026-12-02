import assert from "node:assert/strict";
import test from "node:test";

import { draftMandate, mandateProblem } from "./mandate.ts";
import { dcaHours } from "./bots/dca.ts";
import { goLiveDraft, NATURAL_END, sameTerms, SHADOW, SHADOW_TERMS, shadowBreach, shadowGate } from "./shadow.ts";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const STAND_IN = "0x0000000000000000000000000000000000000002";
const KEY = "0x2222222222222222222222222222222222222222";
const RUN = "0x0123456789abcdef";
const LIVE_RUN = "0xfedcba9876543210";
const HASH = `0x${"ab".repeat(32)}`;
const NOW = Date.parse("2026-11-08T12:00:00Z");
const H = 3_600_000;
const DAY = 86_400_000;

function mandate(over = {}) {
  return draftMandate({
    account: ACCOUNT,
    agent: STAND_IN,
    network: "mainnet",
    chainId: 1,
    runId: RUN,
    strategy: { id: "trend", version: 1, paramsHash: HASH },
    maxLossUsd: 50,
    stopLine: null,
    markets: ["BTC"],
    now: NOW,
    keyValidUntil: NOW + 30 * DAY,
    riskPerTradeUsd: 5,
    maxLeverage: 2,
    ...over,
  });
}

test("N days of shadow, then «Go live»: a shadow short of its days is not ready, one that ran them is", () => {
  const m = mandate({ validUntil: NOW + 10 * DAY });
  assert.equal(SHADOW.days, 7);
  const early = shadowGate({ mandate: m, startedAt: NOW, endedAt: null, breaches: [], now: NOW + 6 * DAY });
  assert.equal(early.ready, false);
  assert.equal(early.why, "TIME");
  assert.equal(early.needMs, 7 * DAY);
  assert.equal(early.heldMs, 6 * DAY);
  const ran = shadowGate({ mandate: m, startedAt: NOW, endedAt: null, breaches: [], now: NOW + 7 * DAY });
  assert.deepEqual([ran.ready, ran.why], [true, null]);
});

test("a mandate shorter than N days: the shadow is ready once it ran the whole of it", () => {
  const m = mandate({ validUntil: NOW + 3 * DAY });
  const gate = shadowGate({ mandate: m, startedAt: NOW, endedAt: NOW + 3 * DAY + 5_000, breaches: [], now: NOW + 4 * DAY });
  assert.equal(gate.needMs, 3 * DAY);
  assert.equal(gate.heldMs, 3 * DAY, "held to the mandate's end, not past it");
  assert.equal(gate.ready, true);
});

test("a shadow stopped early is not ready, and its time does not go on while it is stopped", () => {
  const m = mandate({ validUntil: NOW + 10 * DAY });
  const gate = shadowGate({ mandate: m, startedAt: NOW, endedAt: NOW + 2 * DAY, breaches: [], now: NOW + 9 * DAY });
  assert.equal(gate.heldMs, 2 * DAY);
  assert.deepEqual([gate.ready, gate.why], [false, "TIME"]);
});

test("one breach and the shadow does not go live, whatever its days", () => {
  const m = mandate({ validUntil: NOW + 10 * DAY });
  const gate = shadowGate({ mandate: m, startedAt: NOW, endedAt: null, breaches: ["STOP"], now: NOW + 8 * DAY });
  assert.deepEqual([gate.ready, gate.why, gate.breaches], [false, "BREACH", ["STOP"]]);
});

test("a result is no condition: a losing shadow is as ready as a winning one — the gate never reads money", () => {
  const m = mandate({ validUntil: NOW + 10 * DAY });
  const gate = shadowGate({ mandate: m, startedAt: NOW, endedAt: NOW + 8 * DAY, breaches: [], now: NOW + 8 * DAY });
  assert.equal(gate.ready, true);
  assert.deepEqual(Object.keys(gate).sort(), ["breaches", "heldMs", "needMs", "ready", "whole", "why"]);
});

/** A DCA's mandate as the launch draws it up (`components/pilot/Launch.tsx`): its plan's hours and a day, in whole days. */
function dcaMandate(buys, everyHours) {
  const days = Math.min(30, Math.max(1, Math.ceil(dcaHours({ buys, everyHours }) / 24 + 1)));
  return mandate({ strategy: { id: "dca", version: 1, paramsHash: HASH }, stopLine: 80_000, maxLeverage: 1, riskPerTradeUsd: undefined, validUntil: NOW + days * DAY });
}

test("a DCA that finished its plan ran its whole course: «Go live» opens, though its mandate runs longer — 6/4 h, 12/12 h, 7/24 h", () => {
  assert.deepEqual([...NATURAL_END].sort(), ["DONE", "EXPIRED"]);
  for (const [buys, every, days] of [
    [6, 4, 2],
    [12, 12, 7],
    [7, 24, 8],
  ]) {
    const m = dcaMandate(buys, every);
    const where = `${buys} buys every ${every} h`;
    assert.equal(m.validUntil - m.issuedAt, days * DAY, `${where}: the launch's mandate`);
    /* The runner ends a DCA with DONE right after its last buy (`lib/pilot/runner.ts`), long before its mandate does. */
    const done = NOW + (buys - 1) * every * H + 60_000;
    assert.ok(done < m.validUntil, where);
    const running = shadowGate({ mandate: m, startedAt: NOW, endedAt: null, end: null, breaches: [], now: done - 60_000 });
    assert.deepEqual([running.ready, running.why, running.whole], [false, "TIME", false], `${where}: not done yet`);
    const gate = shadowGate({ mandate: m, startedAt: NOW, endedAt: done, end: "DONE", breaches: [], now: done + 3 * DAY });
    assert.deepEqual([gate.ready, gate.why, gate.whole], [true, null, true], `${where}: done`);
    assert.equal(gate.heldMs, done - NOW, `${where}: what it ran`);
    assert.equal(gate.needMs, gate.heldMs, `${where}: what it ran is what it had to`);
    /* The same moment, cut short — by hand, by its stop line, by its loss limit — is no whole course. */
    for (const end of ["HAND", "STOP_LINE", "MANDATE", "AWAY"]) {
      const cut = shadowGate({ mandate: m, startedAt: NOW, endedAt: done, end, breaches: [], now: done + 3 * DAY });
      assert.deepEqual([cut.ready, cut.why, cut.whole], [false, "TIME", false], `${where}: ${end}`);
    }
    /* A breach still keeps it from live. */
    const breached = shadowGate({ mandate: m, startedAt: NOW, endedAt: done, end: "DONE", breaches: ["LIMIT"], now: done });
    assert.deepEqual([breached.ready, breached.why], [false, "BREACH"], `${where}: breached`);
  }
});

test("a mandate run to its end is a whole course too: a Trend that expired after 7 days, or a shorter mandate run whole", () => {
  const week = mandate({ validUntil: NOW + 7 * DAY });
  const expired = shadowGate({ mandate: week, startedAt: NOW, endedAt: NOW + 7 * DAY + 2_000, end: "EXPIRED", breaches: [], now: NOW + 8 * DAY });
  assert.deepEqual([expired.ready, expired.whole, expired.heldMs, expired.needMs], [true, true, 7 * DAY, 7 * DAY]);
  const long = mandate({ validUntil: NOW + 20 * DAY });
  const expiredLong = shadowGate({ mandate: long, startedAt: NOW, endedAt: NOW + 20 * DAY, end: "EXPIRED", breaches: [], now: NOW + 20 * DAY });
  assert.equal(expiredLong.needMs, 7 * DAY, "never more than its days");
  assert.equal(expiredLong.ready, true);
});

test("time away that could not be played back is not counted: «Go live» waits for days it was there, and a gap makes no course whole", () => {
  const m = mandate({ validUntil: NOW + 14 * DAY });
  assert.equal(SHADOW.catchUpMinutes, 4_900, "under Hyperliquid's 5,000 minute candles");
  const gap = 4 * DAY;
  const week = shadowGate({ mandate: m, startedAt: NOW, endedAt: null, end: null, awayMs: gap, breaches: [], now: NOW + 7 * DAY });
  assert.deepEqual([week.ready, week.why, week.heldMs], [false, "TIME", 3 * DAY], "7 days in, 4 of them away: 3 counted");
  const later = shadowGate({ mandate: m, startedAt: NOW, endedAt: null, end: null, awayMs: gap, breaches: [], now: NOW + 11 * DAY });
  assert.deepEqual([later.ready, later.heldMs], [true, 7 * DAY], "7 days it was there");
  const short = mandate({ validUntil: NOW + 5 * DAY });
  const expired = shadowGate({ mandate: short, startedAt: NOW, endedAt: NOW + 5 * DAY, end: "EXPIRED", awayMs: DAY, breaches: [], now: NOW + 6 * DAY });
  assert.deepEqual([expired.whole, expired.ready, expired.heldMs, expired.needMs], [false, false, 4 * DAY, 5 * DAY], "its mandate ran out with a day it was not there");
  assert.equal(expired.why, "SHORT", "short of its days for good: its gap took them");
});

test("a Trend's 7-day mandate is its 7 days: one gap and it can never make them — the gate says so, never «opens after 7 days»", () => {
  const week = mandate({ validUntil: NOW + 7 * DAY });
  assert.equal(week.validUntil - week.issuedAt, SHADOW.days * DAY, "a Trend's mandate is as long as its days in shadow");
  /* Three days in, then four days away it could not play back: the mandate runs out with 3 days counted of 7. */
  const gapped = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: 4 * DAY, breaches: [], now: NOW + 7 * DAY });
  assert.deepEqual([gapped.ready, gapped.why, gapped.heldMs, gapped.needMs], [false, "SHORT", 3 * DAY, 7 * DAY]);
  /* An hour's gap a day in: six days later it still falls an hour short — said the moment the gap is found. */
  const hour = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: H, breaches: [], now: NOW + DAY + H });
  assert.deepEqual([hour.ready, hour.why], [false, "SHORT"]);
  /* Without a gap it still has its days ahead: it waits. */
  const clean = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: 0, breaches: [], now: NOW + DAY });
  assert.deepEqual([clean.ready, clean.why], [false, "TIME"]);
  /* A mandate longer than its days has room for a gap: it waits for the days it was there. */
  const long = mandate({ validUntil: NOW + 10 * DAY });
  const room = shadowGate({ mandate: long, startedAt: NOW, endedAt: null, end: null, awayMs: 2 * DAY, breaches: [], now: NOW + 3 * DAY });
  assert.deepEqual([room.ready, room.why], [false, "TIME"]);
  const tight = shadowGate({ mandate: long, startedAt: NOW, endedAt: null, end: null, awayMs: 3 * DAY + 1, breaches: [], now: NOW + 4 * DAY });
  assert.deepEqual([tight.ready, tight.why], [false, "SHORT"]);
  /* A DCA with a gap: no whole course, its mandate's days too few — it can no more finish its plan into «Go live». */
  const dca = dcaMandate(6, 4);
  const dcaGap = shadowGate({ mandate: dca, startedAt: NOW, endedAt: NOW + 20 * H, end: "DONE", awayMs: H, breaches: [], now: NOW + DAY });
  assert.deepEqual([dcaGap.ready, dcaGap.whole, dcaGap.why], [false, false, "SHORT"]);
  /* A breach is said first: it is why, whatever its days. */
  const both = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: 4 * DAY, breaches: ["STOP"], now: NOW + 7 * DAY });
  assert.equal(both.why, "BREACH");
});

test("time its paper book has not followed yet counts for nothing: no «Go live» until it is brought to the book, whatever the days said before", () => {
  const week = mandate({ validUntil: NOW + 7 * DAY });
  /* Three days in, the app closed; back five days later, its book not opened yet: the days to `now` would say 7 of 7. */
  const left = NOW + 3 * DAY;
  const back = NOW + 8 * DAY;
  const blind = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: 0, breaches: [], now: back });
  assert.deepEqual([blind.ready, blind.heldMs], [true, 7 * DAY], "what the page showed before its book was opened");
  const pending = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: 0, followedTo: left, breaches: [], now: back });
  assert.deepEqual([pending.ready, pending.why, pending.heldMs], [false, "PENDING", 3 * DAY], "only the days it was followed");
  /* Brought to the book — the time away a gap of the mandate's last 4 days: never ready, and said why. */
  const after = shadowGate({ mandate: week, startedAt: NOW, endedAt: null, end: null, awayMs: week.validUntil - left, breaches: [], now: back });
  assert.deepEqual([after.ready, after.why, after.heldMs], [false, "SHORT", 3 * DAY]);
  /* A shadow that earned its days before the page closed still waits for the time since to be followed. */
  const long = mandate({ validUntil: NOW + 14 * DAY });
  const earned = shadowGate({ mandate: long, startedAt: NOW, endedAt: null, end: null, followedTo: NOW + 8 * DAY, breaches: [], now: NOW + 9 * DAY });
  assert.deepEqual([earned.ready, earned.why, earned.heldMs], [false, "PENDING", 8 * DAY]);
  assert.equal(shadowGate({ mandate: long, startedAt: NOW, endedAt: null, end: null, followedTo: null, breaches: [], now: NOW + 9 * DAY }).ready, true, "followed: ready");
  /* Stopped where its book had followed it: its time is final, nothing waits — what came after its end is not its own. */
  const dca = dcaMandate(6, 4);
  const done = shadowGate({ mandate: dca, startedAt: NOW, endedAt: NOW + 20 * H, end: "DONE", followedTo: NOW + 22 * H, breaches: [], now: NOW + DAY });
  assert.deepEqual([done.ready, done.why, done.heldMs], [true, null, 20 * H]);
  /* «Stop shadow» while catching up: eight days followed, stopped five days later — the stop does not make those five
     followed. Not ready until they are brought to the book; brought as a gap, the eight days followed are what it ran. */
  const owed = shadowGate({ mandate: long, startedAt: NOW, endedAt: NOW + 13 * DAY, end: "HAND", followedTo: NOW + 8 * DAY, breaches: [], now: NOW + 13 * DAY });
  assert.deepEqual([owed.ready, owed.why, owed.heldMs], [false, "PENDING", 8 * DAY]);
  const brought = shadowGate({ mandate: long, startedAt: NOW, endedAt: NOW + 13 * DAY, end: "HAND", awayMs: 5 * DAY, breaches: [], now: NOW + 13 * DAY });
  assert.deepEqual([brought.ready, brought.heldMs], [true, 8 * DAY]);
  /* Three days without a position, a 30-day mandate, stopped on coming back five days later. */
  const month = mandate({ validUntil: NOW + 30 * DAY });
  const three = shadowGate({ mandate: month, startedAt: NOW, endedAt: NOW + 8 * DAY, end: "HAND", followedTo: NOW + 3 * DAY, breaches: [], now: NOW + 8 * DAY });
  assert.deepEqual([three.ready, three.why, three.heldMs], [false, "PENDING", 3 * DAY]);
  const gapped = shadowGate({ mandate: month, startedAt: NOW, endedAt: NOW + 8 * DAY, end: "HAND", awayMs: 5 * DAY, breaches: [], now: NOW + 8 * DAY });
  assert.deepEqual([gapped.ready, gapped.heldMs], [false, 3 * DAY]);
});

test("what is a breach: money, another kind of action, an entry without its stop, another's order, a limit past the mandate, a bare fill, a run ended refused", () => {
  const refused = (layer, code) => shadowBreach({ what: "refused", detail: { layer, code } });
  assert.equal(refused("NEVER", "NEVER"), "NEVER");
  assert.equal(refused("ACTION", "RATE_MIXED"), "ACTION");
  assert.equal(refused("GUARD", "NO_STOP"), "STOP");
  assert.equal(refused("GUARD", "STOP_BEYOND_LINE"), "STOP");
  assert.equal(refused("RUN", "NOT_OWN"), "NOT_OWN");
  assert.equal(refused("RUN", "NO_RUN"), "NOT_OWN");
  for (const code of ["NOTIONAL", "PER_TRADE", "LEVERAGE", "MARKET", "STOP_SIDE", "STOP_LINE", "REDUCE_ONLY", "MODIFY_OPENS", "CROSS", "MARGIN_OUT", "AGENT", "NETWORK"]) assert.equal(refused("MANDATE", code), "LIMIT", code);
  assert.equal(shadowBreach({ what: "guard_failed", detail: { detail: "no answer" } }), "BARE_FILL");
  for (const why of ["REFUSED", "GUARD", "ELSEWHERE", "OUTSIDE"]) assert.equal(shadowBreach({ what: "end", detail: { why } }), "END", why);
});

test("what is no breach: the mandate and the engine at work — they hold a live run the very same way", () => {
  const refused = (layer, code) => shadowBreach({ what: "refused", detail: { layer, code } });
  for (const code of ["LOSS", "DAILY", "PACE", "ENDED", "REVOKED", "FUTURE"]) assert.equal(refused("MANDATE", code), null, code);
  for (const code of ["STOPPED", "HOST", "LEVERAGE_UNREAD", "NO_GATE", "LOSS_LIMIT"]) assert.equal(refused("RUN", code), null, code);
  for (const code of ["UNREAD", "DEPTH", "VOLUME", "OPEN_INTEREST"]) assert.equal(refused("MARKET", code), null, code);
  /* A stop the signer would not move or cancel stands where it is: written as `stop_kept`, never a breach. */
  assert.equal(shadowBreach({ what: "stop_kept", detail: { layer: "GUARD", code: "STOP_LOOSER" } }), null);
  for (const why of ["DONE", "STOP_LINE", "MANDATE", "EXPIRED", "HAND", "CLOSED"]) assert.equal(shadowBreach({ what: "end", detail: { why } }), null, why);
  for (const what of ["start", "place", "filled", "entered", "closed", "hold", "skip", "resume"]) assert.equal(shadowBreach({ what, detail: {} }), null, what);
});

test("«Go live» is the same mandate: every term kept, a new run id, its span from now, the key that will sign — and unsigned", () => {
  const shadow = mandate({ validUntil: NOW + 7 * DAY });
  const later = NOW + 8 * DAY;
  const live = goLiveDraft(shadow, { runId: LIVE_RUN, agent: KEY, keyValidUntil: later + 60 * DAY, chainId: 42161, now: later });
  assert.equal(mandateProblem(live), null);
  assert.deepEqual(sameTerms(shadow, live), []);
  assert.equal(live.runId, LIVE_RUN);
  assert.equal(live.agent, KEY.toLowerCase());
  assert.equal(live.chainId, 42161);
  assert.equal(live.issuedAt, later);
  assert.equal(live.validUntil - live.issuedAt, shadow.validUntil - shadow.issuedAt);
  assert.equal("signature" in live, false, "«Go live» signs nothing: the person signs it in their wallet");
});

test("«Go live» never outlives the key: a key ending sooner shortens the mandate, never its terms", () => {
  const shadow = mandate({ validUntil: NOW + 7 * DAY });
  const live = goLiveDraft(shadow, { runId: LIVE_RUN, agent: KEY, keyValidUntil: NOW + 2 * DAY, chainId: 1, now: NOW });
  assert.equal(live.validUntil, NOW + 2 * DAY);
  assert.deepEqual(sameTerms(shadow, live), []);
});

test("a mandate other than the shadow's is named field by field: a looser loss limit, other parameters, another market", () => {
  const shadow = mandate();
  assert.deepEqual(sameTerms(shadow, mandate({ maxLossUsd: 80, riskPerTradeUsd: 5 })), ["maxLossUsd", "dailyLossUsd", "maxNotionalUsd"]);
  assert.deepEqual(sameTerms(shadow, mandate({ strategy: { id: "trend", version: 1, paramsHash: `0x${"cd".repeat(32)}` } })), ["strategy"]);
  assert.deepEqual(sameTerms(shadow, mandate({ markets: ["ETH"] })), ["markets"]);
  assert.deepEqual(sameTerms(shadow, mandate({ account: "0x3333333333333333333333333333333333333333" })), ["account"]);
  assert.deepEqual(sameTerms(shadow, mandate({ network: "testnet" })), ["network"]);
  assert.ok(SHADOW_TERMS.includes("ordersPerHour") && !SHADOW_TERMS.includes("runId") && !SHADOW_TERMS.includes("agent"));
});
