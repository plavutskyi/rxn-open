/**
 * The skill passport and the agent's memory on recorded answers (`skill-recorded.mjs`) — counted from fills
 * only, within the accounts' signed runs, recounted by anyone from its window and runs alone (a fill changed changes the
 * passport and its hash; a passport whose requests were narrowed, or that names an account outside its runs, parts), a
 * new version from nothing, an old one that cannot be hidden, part of history said when Hyperliquid no longer answers
 * it, open trades valued at the last hour's price, «not enough fills» rather than a number, and the memory's losses
 * first, each with its fills.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { inputOfPassport, NOT_ENOUGH, passportHashOf, passportOf, readPassport, SKILL_PASSPORT, verifyPassport } from "./skill-passport.ts";
import { readRecall, recallTrades, volatilityAt } from "./skill-recall.ts";
import { agentTrades } from "./skill-trades.ts";
import { AGENT, DEMO_A, DEMO_B, flood, FROM, MARK_V1, MARK_V2, recordedFills, recordedFunding, recordedInfo, TO, V1, V2, VISIBLE_FILLS } from "./skill-recorded.mjs";

const DAY = 86_400_000;
const runsOf = (accounts, from = FROM, until = TO) => accounts.map((account) => ({ account, from, until }));
const INPUT = { agent: AGENT, network: "mainnet", to: TO, runs: runsOf([DEMO_B, DEMO_A]), skills: [V1, V2] };
const passport = (input = {}, recorded = recordedInfo()) => readPassport({ ...INPUT, ...input }, recorded.info);
const rowOf = (p, mark) => p.rows.find((r) => r.mark === mark);
/** Hyperliquid's answers to the requests a passport is made from, as they come. */
const answered = async (info, bodies) => Promise.all(bodies.map(async (body) => ({ body, answer: await info(body) })));
const fillsOf = (user, startTime, endTime = TO - 1) => ({ type: "userFillsByTime", user, startTime, endTime, aggregateByTime: false });
const fundingOf = (user, startTime, endTime = TO - 1) => ({ type: "userFunding", user, startTime, endTime });

test("the passport: a row per skill and version, counted from the fills — no score, the limits checked with the fill", async () => {
  const p = await passport();
  assert.equal(p.format, "rxn-passport/1");
  assert.equal(p.agent.tag, "0x72786e6100000002");
  assert.deepEqual(p.accounts, [DEMO_A, DEMO_B], "each account once, in order");
  assert.deepEqual(p.runs.map((r) => r.account), [DEMO_A, DEMO_B], "the runs it was counted for");
  assert.deepEqual(p.history, { whole: true, seenFrom: [] });
  assert.equal(p.hash, passportHashOf(p));
  assert.ok(!/score|rating|stars/i.test(JSON.stringify(p)), "numbers only");
  assert.match(p.says, /promises nothing/);
  assert.match(p.says, /without the agent’s tag are not in it/);

  const v1 = rowOf(p, MARK_V1);
  assert.equal(v1.file, "shown");
  assert.equal(v1.skill.version, 1);
  assert.equal(v1.trades, 14);
  assert.equal(v1.open, 1, "a position still open is a trade not yet closed");
  assert.deepEqual(v1.markets.map((m) => m.coin), ["BTC", "ETH", "SOL"]);
  assert.equal(typeof v1.losingShare, "number");
  // The open one (0.02 BTC at 104 300) at the last hour's close, 104 000: a loss — six of fifteen lost.
  assert.deepEqual(p.prices, { at: new Date(TO).toISOString(), px: { BTC: 104_000 } });
  assert.equal(v1.openPnlUsd, -6);
  assert.equal(v1.losingShare, 0.4);
  assert.equal(v1.worstTrade.exit, "stop");
  assert.ok(v1.worstTrade.netUsd < 0);
  assert.ok(v1.worstTrade.fills.every((f) => f.link?.startsWith("https://app.hyperliquid.xyz/explorer/tx/0x") && f.tid > 0));
  assert.ok(v1.drawdownUsd > 0);
  assert.ok(v1.avgHoldMinutes > 0);
  assert.ok(v1.feesUsd > v1.builderFeesUsd && v1.builderFeesUsd > 0);
  assert.ok(v1.fundingUsd < 0, "longs paid funding");
  assert.equal(v1.outsideLimits, "yes");
  assert.deepEqual(v1.breaches.map((b) => `${b.rule}:${b.coin}`), ["market:SOL"]);
  assert.match(v1.breaches[0].fill.link, /explorer\/tx\/0x/);
  assert.ok(v1.notChecked.some((s) => /leverage/.test(s)), "what fills cannot show is said");
  assert.ok(v1.notChecked.some((s) => /builder’s address/.test(s)), "a fill shows the builder fee, not to whom");
  assert.equal(v1.ageDays, 7);

  const v2 = rowOf(p, MARK_V2);
  assert.equal(v2.trades, 3);
  for (const k of ["losingShare", "worstTrade", "drawdownUsd", "avgHoldMinutes"]) assert.equal(v2[k], NOT_ENOUGH, `${k}: said, not a number`);
  assert.deepEqual(v2.breaches.map((b) => `${b.rule}:${b.coin}`), ["liquidation:ETH"]);
  assert.equal(v2.skill.previousShown, true);

  assert.deepEqual(p.unmarked, { trades: 1, open: 0, fills: 2 }, "a bracket's trade is the agent's, under no skill");
  assert.deepEqual(p.notCounted, { withoutBuilderFee: 1 });
  assert.equal(p.rows.length, 2);
});

test("anyone recounts it: the same requests give the same passport; one fill changed changes the passport and its hash", async () => {
  const p = await passport();
  assert.equal(p.requests.length, 6, "fills and funding of each account (the second's fills in two pages), and BTC's price");
  assert.deepEqual(p.requests.map((r) => r.body.type), ["userFillsByTime", "userFunding", "userFillsByTime", "userFillsByTime", "userFunding", "candleSnapshot"]);
  assert.ok(p.requests.every((r) => r.url === "https://api.hyperliquid.xyz/info" && /^0x[0-9a-f]{64}$/.test(r.answerSha256)));
  const again = await verifyPassport(p, recordedInfo().info);
  assert.equal(again.same, true);
  assert.deepEqual([again.requestsDiffer, again.answersDiffer, again.differs], [[], [], []]);

  // One fill of v1 closed at another price.
  const changed = recordedInfo({
    change: (fills) => {
      const f = fills.get(DEMO_A).find((x) => x.cloid?.startsWith(`0x72786e6101000002${MARK_V1.slice(2)}`) && x.dir === "Close");
      f.px = String(Number(f.px) + 50);
    },
  });
  const verdict = await verifyPassport(p, changed.info);
  assert.equal(verdict.same, false);
  assert.deepEqual(verdict.answersDiffer, [0], "the first account's fills");
  assert.deepEqual(verdict.requestsDiffer, []);
  assert.ok(verdict.differs.includes("rows") && verdict.differs.includes("requests"));
  assert.notEqual(verdict.hash.recounted, p.hash);

  const recounted = await passport({}, recordedInfo({ change: (fills) => {
    const f = fills.get(DEMO_A).find((x) => x.cloid?.startsWith(`0x72786e6101000002${MARK_V1.slice(2)}`) && x.dir === "Close");
    f.px = String(Number(f.px) + 50);
  } }));
  assert.notEqual(recounted.hash, p.hash);
  assert.notEqual(rowOf(recounted, MARK_V1).netUsd, rowOf(p, MARK_V1).netUsd);
  assert.equal(rowOf(recounted, MARK_V2).netUsd, rowOf(p, MARK_V2).netUsd, "another version's row is its own");

  // A passport edited by hand: its own hash gives it away.
  const edited = { ...p, rows: p.rows.map((r) => (r.mark === MARK_V2 ? { ...r, netUsd: 0 } : r)) };
  const caught = await verifyPassport(edited, recordedInfo().info);
  assert.equal(caught.same, false);
  assert.notEqual(caught.hash.ofStated, caught.hash.stated);
});

test("a new version starts its row from nothing; the old one stays as it was", async () => {
  const p = await passport();
  // Without v2's fills at all, v1's row is the same: v2 took nothing from it.
  const withoutV2 = await passport({}, recordedInfo({
    change: (fills) => {
      for (const [user, list] of fills) fills.set(user, list.filter((f) => !String(f.cloid ?? "").includes(MARK_V2.slice(2)) && !(user === DEMO_B && f.time >= Date.UTC(2026, 10, 9) && f.time < Date.UTC(2026, 10, 10, 12))));
    },
  }));
  const before = rowOf(withoutV2, MARK_V1);
  const after = rowOf(p, MARK_V1);
  for (const k of ["trades", "open", "netUsd", "feesUsd", "losingShare", "drawdownUsd", "worstTrade", "breaches"]) assert.deepEqual(after[k], before[k], k);
  assert.equal(rowOf(withoutV2, MARK_V2).trades, 0, "a version shown with no trade yet: a row of nothing");
  assert.equal(rowOf(withoutV2, MARK_V2).losingShare, NOT_ENOUGH);
});

test("a version cannot be hidden: its row stays from the fills' marks; the chain says what is missing", async () => {
  const full = await passport();
  const hidden = await passport({ skills: [V2] });
  const v1 = rowOf(hidden, MARK_V1);
  assert.ok(v1, "v1's row is still there");
  assert.equal(v1.file, "not shown");
  assert.equal(v1.skill, null);
  for (const k of ["trades", "open", "netUsd", "losingShare", "drawdownUsd", "worstTrade"]) assert.deepEqual(v1[k], rowOf(full, MARK_V1)[k], k);
  assert.ok(v1.notChecked.some((s) => /markets/.test(s)), "its markets cannot be checked without its file");
  assert.equal(rowOf(hidden, MARK_V2).skill.previousShown, false, "v2 names a v1 that is not shown");

  const none = await passport({ skills: [] });
  assert.deepEqual(none.rows.map((r) => r.mark).sort(), [MARK_V1, MARK_V2].sort(), "with no file at all, every mark keeps its row");
  assert.ok(none.rows.every((r) => r.file === "not shown"));
});

test("only the agent's own: another agent's tag and the person's own trades are in no row", async () => {
  const other = await passport({ agent: { id: "someone-else", n: 7 } });
  assert.equal(other.rows.length, 2, "the files shown, with nothing in them");
  assert.ok(other.rows.every((r) => r.trades === 0 && r.open === 0 && r.fills === 0));
  assert.deepEqual(other.unmarked, { trades: 0, open: 0, fills: 0 });
  // The person's 2 100 HYPE fills are read, and counted nowhere.
  const p = await passport();
  assert.ok(p.rows.every((r) => r.markets.every((m) => m.coin !== "HYPE")));
});

test("the trades: how each ended, fees in the agent's share, a part closed by hand", () => {
  const fills = recordedFills();
  const { trades, unread } = agentTrades({ n: 2, network: "mainnet", fills, funding: recordedFunding(fills) });
  assert.equal(unread, 0);
  const exits = trades.reduce((m, t) => ({ ...m, [t.exit]: (m[t.exit] ?? 0) + 1 }), {});
  assert.deepEqual(exits, { agent: 11, stop: 5, "take-profit": 1, hand: 1, liquidation: 1, open: 1 });
  const parted = trades.find((t) => t.user === DEMO_B && t.coin === "ETH" && t.sizeMax === 0.4);
  assert.equal(parted.exit, "agent");
  assert.equal(parted.fills.length, 3, "its opening, the hand's part, its own close");
  assert.ok(Math.abs(parted.exitPx - (0.1 * 3_620 + 0.3 * 3_610) / 0.4) < 1e-9);
  const added = trades.find((t) => t.exit === "open");
  assert.equal(added.sizeMax, 0.02);
  assert.equal(added.entryPx, 104_300, "its own average entry");
  for (const t of trades) assert.ok(Math.abs(t.netUsd - (t.pnlUsd - t.feesUsd + t.fundingUsd)) < 1e-5);
});

test("only the signed runs: a trade opened outside its account's runs is not counted; one closed after its run is", async () => {
  const late = await passport({ runs: runsOf([DEMO_A, DEMO_B], Date.UTC(2026, 10, 8)) });
  assert.ok(rowOf(late, MARK_V1).trades < 14);
  assert.equal(late.window.from, new Date(Date.UTC(2026, 10, 8)).toISOString());
  // A run back-dated by nobody: an account counts only from when it signed, whatever its fills before.
  const onlyB = await passport({ runs: [...runsOf([DEMO_B]), { account: DEMO_A, from: TO - DAY, until: TO }] });
  assert.ok(rowOf(onlyB, MARK_V1).trades < rowOf(await passport(), MARK_V1).trades);
  // v2's liquidated ETH trade opened on day 7 at 03:00 on B and closed at 08:00: a run to 04:00 still holds it whole.
  const short = await passport({ runs: [...runsOf([DEMO_A]), { account: DEMO_B, from: Date.UTC(2026, 10, 10, 2), until: Date.UTC(2026, 10, 10, 4) }] });
  const v2 = rowOf(short, MARK_V2);
  assert.equal(v2.trades, 1);
  assert.deepEqual(v2.breaches.map((b) => b.rule), ["liquidation"], "closed after the run: still the run's");
  // An account with no run is not read at all.
  const none = await passport({ runs: [] });
  assert.deepEqual([none.accounts, none.requests.length], [[], 0]);
  assert.ok(none.rows.every((r) => r.trades === 0));
  assert.throws(() => passportOf({ ...INPUT, skills: [{ ...V1, name: "Bad Name" }] }, []), /not one/);
  assert.throws(() => passportOf({ ...INPUT, to: Number.NaN }, []), /window/);
});

test("more accounts than it reads: the earliest runs read, the rest named — «Part of history: not all accounts read»", () => {
  const many = Array.from({ length: SKILL_PASSPORT.maxAccounts + 3 }, (_, i) => ({ account: `0x${(i + 1).toString(16).padStart(40, "0")}`, from: FROM + (SKILL_PASSPORT.maxAccounts + 3 - i) * 3_600_000, until: TO }));
  const wide = passportOf({ ...INPUT, runs: many }, []);
  assert.equal(wide.accounts.length, SKILL_PASSPORT.maxAccounts);
  assert.equal(wide.notRead.length, 3);
  assert.deepEqual(wide.notRead, many.slice(0, 3).map((r) => r.account), "the latest to start are the ones not read");
  assert.equal(wide.runs.length, many.length, "every run named, read or not");
  assert.equal(wide.history.whole, false);
  assert.match(wide.says, /Part of history: not all accounts read \(3 of 15 not\)\./);
  const twelve = passportOf({ ...INPUT, runs: many.slice(3) }, []);
  assert.deepEqual([twelve.history.whole, /Part of history/.test(twelve.says)], [true, false]);
});

test("a passport whose requests were narrowed by hand verifies as another — the recount makes its own", async () => {
  const { info } = recordedInfo();
  // The same window and runs; requests from day 4 and only of account A: v2's liquidation (−54 $ on B) is gone.
  const narrowed = await answered(info, [fillsOf(DEMO_A, FROM + 4 * DAY), fundingOf(DEMO_A, FROM + 4 * DAY), { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: TO - 3_600_000, endTime: TO - 1 } }]);
  const forged = passportOf(INPUT, narrowed);
  assert.equal(forged.hash, passportHashOf(forged), "its own hash holds");
  assert.equal(rowOf(forged, MARK_V2).trades, 0, "v2's row is empty in it");
  const verdict = await verifyPassport(forged, recordedInfo().info);
  assert.equal(verdict.same, false);
  assert.ok(verdict.requestsDiffer.length > 0, "the requests it names are not the ones its window and runs make");
  assert.ok(verdict.differs.includes("rows") && verdict.differs.includes("requests"));
  assert.equal(verdict.requests, 6, "the recount's own requests");
});

test("an account outside the passport's runs is in no row, and a passport that counts one parts", async () => {
  const { info } = recordedInfo();
  const onlyA = { ...INPUT, runs: runsOf([DEMO_A]) };
  const ownReads = await answered(info, [fillsOf(DEMO_A, FROM), fundingOf(DEMO_A, FROM)]);
  const extra = await answered(info, [fillsOf(DEMO_B, FROM), fillsOf(DEMO_B, FROM + 2 * DAY), fundingOf(DEMO_B, FROM)]);
  const plain = passportOf(onlyA, ownReads);
  const padded = passportOf(onlyA, [...ownReads, ...extra]);
  assert.deepEqual(padded.rows.map((r) => [r.mark, r.trades, r.netUsd]), plain.rows.map((r) => [r.mark, r.trades, r.netUsd]), "B's fills count for nobody");
  assert.equal(rowOf(padded, MARK_V2).trades, 0);
  const verdict = await verifyPassport(padded, recordedInfo().info);
  assert.equal(verdict.same, false);
  assert.ok(verdict.requestsDiffer.length > 0);
  // The same passport with a run of B written in after it was counted: the hash gives it away.
  const edited = { ...plain, runs: [...plain.runs, { account: DEMO_B, from: new Date(FROM).toISOString(), until: new Date(TO).toISOString() }] };
  assert.equal((await verifyPassport(edited, recordedInfo().info)).same, false);
  await assert.rejects(verifyPassport({ ...plain, runs: undefined }, info), /no runs/);
});

test("history Hyperliquid no longer answers is said — «Part of history», seen from its oldest fill read", async () => {
  // After the last of B’s own fills (day 7, 14:00), 10 000 small fills of the person's own push B's older fills out of what
  // Hyperliquid answers: the liquidation can no longer be read.
  const recorded = recordedInfo({ change: (fills) => flood(fills, DEMO_B, VISIBLE_FILLS, Date.UTC(2026, 10, 10, 15)) });
  const p = await passport({}, recorded);
  assert.equal(rowOf(p, MARK_V2).breaches.length, 0, "the liquidation is not read: the venue no longer answers it");
  assert.equal(p.history.whole, false);
  assert.equal(p.history.seenFrom.length, 1);
  assert.equal(p.history.seenFrom[0].account, DEMO_B);
  assert.equal(p.history.seenFrom[0].from, new Date(Date.UTC(2026, 10, 10, 15)).toISOString(), "seen from the oldest fill read");
  assert.ok(p.history.seenFrom[0].fills >= SKILL_PASSPORT.visibleFills - SKILL_PASSPORT.fillsPage);
  assert.match(p.says, /Part of history: Hyperliquid answers only an account’s last 10,000 fills: 0x0+de0b2 is seen from 2026-11-10T15:00:00\.000Z\./);
  assert.equal((await verifyPassport(p, recorded.info)).same, true, "a recount sees the same — and says the same");
  // A's history is whole: few fills, nothing said of it.
  assert.ok(!p.history.seenFrom.some((s) => s.account === DEMO_A));

  // The memory says it too, on B; on A, not.
  const onB = await readRecall(recorded.info, { network: "mainnet", account: DEMO_B, n: 2, now: TO, days: 30, conditions: {} });
  assert.equal(onB.history.whole, false);
  assert.equal(onB.history.seenFrom, new Date(Date.UTC(2026, 10, 10, 15)).toISOString());
  assert.match(onB.history.says, /^Part of history: Hyperliquid answers only an account’s last 10,000 fills: 0x0+de0b2 is seen from 2026-11-10T15:00:00\.000Z\.$/);
  const onA = await readRecall(recorded.info, { network: "mainnet", account: DEMO_A, n: 2, now: TO, days: 30, conditions: {} });
  assert.deepEqual([onA.history.whole, onA.history.says], [true, null]);

  // Fewer fills than that: the oldest fill read is later than the window's start, and nothing is said — it is whole.
  const few = await passport({}, recordedInfo({ change: (fills) => flood(fills, DEMO_B, 3_000, Date.UTC(2026, 10, 10, 13)) }));
  assert.equal(few.history.whole, true);
});

test("open trades count: at the last hour's price in the share that lost, the worst trade and the deepest fall — or said unvalued", async () => {
  const at = (px) => {
    const { info } = recordedInfo();
    return { info: async (body) => (body.type === "candleSnapshot" ? (px === null ? [] : [{ t: TO - 3_600_000, T: TO - 1, s: body.req.coin, i: "1h", o: "1", c: String(px), h: "1", l: "1", v: "1", n: 1 }]) : info(body)) };
  };
  const deep = await passport({}, at(90_000));
  const v1 = rowOf(deep, MARK_V1);
  assert.equal(v1.worstTrade.exit, "open", "the open BTC long at 90 000 is the worst");
  assert.equal(v1.worstTrade.closedAt, null);
  assert.equal(v1.worstTrade.px, 90_000);
  assert.ok(v1.worstTrade.netUsd < -280);
  assert.equal(v1.openPnlUsd, -286);
  assert.ok(v1.drawdownUsd >= 286, "the deepest fall holds it");

  const none = await passport({}, at(null));
  const unvalued = rowOf(none, MARK_V1);
  assert.equal(unvalued.openPnlUsd, null);
  assert.equal(unvalued.losingShare, Math.round((5 / 14) * 1e6) / 1e6, "unvalued: only the closed ones");
  assert.ok(unvalued.notChecked.some((s) => /open trades on BTC: no price read, not valued/.test(s)));
});

test("the input a passport states is the one it is recounted from", async () => {
  const p = await passport();
  const input = inputOfPassport(p);
  assert.equal(input.to, TO);
  assert.deepEqual(input.runs, runsOf([DEMO_A, DEMO_B]));
  assert.equal((await readPassport(input, recordedInfo().info)).hash, p.hash);
});

test("the memory: like trades on one account, losses first, each with how it ended and its fills — facts only", async () => {
  const { info, calls } = recordedInfo();
  const now = TO;
  const all = await readRecall(info, { network: "mainnet", account: DEMO_A, n: 2, now, days: 30, conditions: {} });
  assert.ok(all.matched > 5);
  const firstWin = all.trades.findIndex((t) => !(t.closedAt !== null && t.netUsd < 0));
  assert.ok(all.trades.slice(0, firstWin).every((t, i, a) => t.netUsd < 0 && (i === 0 || a[i - 1].netUsd <= t.netUsd)), "the deepest loss first");
  assert.ok(all.trades.slice(firstWin).every((t) => !(t.closedAt !== null && t.netUsd < 0)), "then the rest");
  assert.equal(all.losing, firstWin);
  for (const t of all.trades) {
    assert.ok(t.fills.length >= 1 && t.fills.every((f) => f.hash && f.tid && f.link), "each with its fills' ids");
    assert.ok(["stop", "take-profit", "liquidation", "hand", "agent", "open"].includes(t.exit));
    assert.equal(typeof t.feesUsd, "number");
    assert.equal(typeof t.fundingUsd, "number");
  }
  assert.ok(!/should|recommend|advice|better|suggest/i.test(JSON.stringify(all.trades)), "no conclusion, no advice");
  assert.ok(calls.some((c) => c.type === "candleSnapshot"), "volatility from the market's own candles");
  assert.equal(all.requests.length, calls.length);

  const eth = await readRecall(recordedInfo().info, { network: "mainnet", account: DEMO_A, n: 2, now, days: 30, conditions: { coin: "ETH", side: "long", sizeUsd: 1_000, budgetUsd: 500 } });
  assert.ok(eth.matched >= 2);
  assert.ok(eth.trades.every((t) => t.coin === "ETH" && t.side === "long"));
  assert.ok(eth.trades.every((t) => t.sizeOfBudget === Math.round((t.sizeUsd / 500) * 1000) / 1000));
  assert.equal(eth.trades[0].exit, "stop", "the worst like trade first: a stop");

  const hour = await readRecall(recordedInfo().info, { network: "mainnet", account: DEMO_A, n: 2, now, days: 30, conditions: { hourUtc: 23 } });
  assert.ok(hour.trades.every((t) => [21, 22, 23, 0, 1].includes(t.hourUtc)));
  assert.equal(hour.matched, hour.trades.length);

  const nobody = await readRecall(recordedInfo().info, { network: "mainnet", account: DEMO_A, n: 9, now, days: 30, conditions: {} });
  assert.equal(nobody.matched, 0, "another agent's number: nothing of this one");
  await assert.rejects(readRecall(info, { network: "mainnet", account: "nope", n: 2, now, conditions: {} }), /address/);
});

test("volatility: the mean hourly range before the trade, in basis points — and a trade without candles matches none asked for", () => {
  const candles = Array.from({ length: 30 }, (_, i) => ({ t: i * 3_600_000, o: "100", h: "101", l: "100" }));
  assert.equal(volatilityAt(candles, 30 * 3_600_000), 100);
  assert.equal(volatilityAt([], 0), null);
  const fills = recordedFills();
  const { trades } = agentTrades({ n: 2, network: "mainnet", fills, funding: new Map() });
  const found = recallTrades({ trades, conditions: { volatilityBps: 60 } });
  assert.equal(found.matched, 0, "no candles read: no volatility to match");
});
