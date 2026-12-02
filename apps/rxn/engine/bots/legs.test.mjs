import assert from "node:assert/strict";
import test from "node:test";

import { LEGS, fundingCovers, legsHeld, fundingSide, legActions, legBound, legMarginLost, legsAnswered, legsBacktest, legsFill, legsOpenRisk, legsProblem, legsRisk, legsStart, legsStep, legsStop, legTenths, netFundingRate, roundTrip, spreadMove } from "./legs.ts";
import { draftMandate, orderProblem, orderRiskUsd } from "../mandate.ts";

const H = 3_600_000;
const RATES = { a: { maker: 0.00025, taker: 0.00065 }, b: { maker: 0.00025, taker: 0.00065 } };
const pair = (over = {}) => ({ mode: "pair", a: { coin: "BTC", szDecimals: 5, growth: false }, b: { coin: "ETH", szDecimals: 4, growth: false }, sideA: "long", usd: 500, leverage: 2, thin: "b", slipBps: 10, spreadStopBps: 300, horizonHours: 72, ...over });
const carry = (over = {}) => pair({ mode: "funding", a: { coin: "xyz:TSLA", szDecimals: 3, growth: true }, b: { coin: "flx:TSLA", szDecimals: 3, growth: false }, thin: "b", ...over });
const leg = (mark, depthUsd = 1e9) => ({ bid: mark * 0.9999, ask: mark * 1.0001, mark, depthUsd });
const quote = (now, over = {}) => ({ now, a: leg(100_000), b: leg(4_000), funding: { a: 0.00001, b: 0.00001 }, margin: { a: null, b: null }, blackout: false, event: false, trip: 2, ...over });
let n = 0;
const key = () => `k${(n += 1)}`;

test("what two legs take: two markets; funding — one asset on two dexes; ≤ 2× a leg; a slippage cap and a spread stop", () => {
  assert.equal(legsProblem(pair()), null);
  assert.equal(legsProblem(carry()), null);
  assert.equal(legsProblem(pair({ b: pair().a })), "SAME");
  assert.equal(legsProblem(carry({ b: { coin: "flx:NVDA", szDecimals: 3, growth: false } })), "FUNDING_ASSET", "funding is one asset");
  assert.equal(legsProblem(carry({ b: { coin: "xyz:TSLA2", szDecimals: 3, growth: false } })), "FUNDING_ASSET");
  assert.equal(legsProblem(pair({ leverage: 3 })), "LEVERAGE");
  assert.equal(legsProblem(pair({ usd: 9 })), "AMOUNT");
  assert.equal(legsProblem(pair({ slipBps: 80 })), "SLIPPAGE");
  assert.equal(legsProblem(pair({ spreadStopBps: 5 })), "SPREAD_STOP");
  assert.equal(legsProblem(pair({ horizonHours: 24 * 31 })), "HORIZON");
  assert.equal(LEGS.leverageMax, 2);
});

test("funding: short where it is higher; it pays for the unit only at twice the round trip", () => {
  assert.equal(fundingSide(0.00003, 0.00001), "short");
  assert.equal(fundingSide(0.00001, 0.00003), "long");
  assert.equal(fundingSide(null, 0.00001), null);
  const p = carry({ sideA: "short" });
  assert.ok(Math.abs(netFundingRate(p, 0.00003, 0.00001) - 0.00002) < 1e-12, "short a receives 3, long b pays 1");
  const trip = roundTrip(p, RATES);
  /* Thin b in as a maker and out as a taker, a in and out as a taker, both slippage caps. */
  assert.ok(Math.abs(trip - (500 * (0.00025 + 0.00065) + 500 * 2 * 0.00065 + 500 * 0.002)) < 1e-9);
  assert.equal(fundingCovers(p, 0.00003, 0.00001, trip).ok, 0.00002 * 72 * 500 >= 2 * trip);
  assert.equal(fundingCovers(p, 0.000011, 0.00001, trip).ok, false, "a thin gap does not pay for two legs");
});

test("one action, one dex, one builder rate: legs on two dexes or on two rates never share an action", () => {
  assert.equal(legTenths("ioc", true), 5, "0.5 bps in growth mode");
  assert.equal(legTenths("alo", false), 10, "1 bp post-only");
  assert.equal(legTenths("ioc", false), 20, "2 bps taking");
  const o = (leg, kind = "ioc") => ({ key: `${leg}${kind}`, leg, side: "buy", kind, price: "1", size: "1", reduce: true, at: 0 });
  /* Two dexes: two actions. */
  assert.deepEqual(legActions(carry(), [o("a"), o("b")]).map((x) => [x.dex, x.tenths, x.orders.length]), [["xyz", 5, 1], ["flx", 20, 1]]);
  /* One dex, two rates — one leg in growth mode: two actions. */
  const twoRates = { a: { coin: "xyz:NVDA", szDecimals: 3, growth: true }, b: { coin: "xyz:AMD", szDecimals: 3, growth: false } };
  assert.equal(legActions(twoRates, [o("a"), o("b")]).length, 2);
  /* One dex, one rate: one action. */
  assert.deepEqual(legActions(pair(), [o("a"), o("b")]).map((x) => [x.dex, x.tenths, x.orders.length]), [["", 20, 2]]);
  /* A post-only and an IOC on the same market: two rates, two actions. */
  assert.equal(legActions(pair(), [o("a", "alo"), o("a", "ioc")]).length, 2);
});

test("the thin leg first: post-only at its side, the IOC of the liquid leg once it filled — and a unit open", () => {
  const p = pair({ sideA: "short" });
  let s = legsStart(0);
  let out = legsStep(p, s, quote(0), key);
  const first = out.actions[0].order;
  /* Short a, long b: the thin leg b buys at its bid, post-only. */
  assert.deepEqual([first.leg, first.side, first.kind, first.reduce, Number(first.price)], ["b", "buy", "alo", false, 3999.6]);
  assert.ok(Number(first.size) * 3999.6 >= 500);
  s = out.state;
  assert.deepEqual(legsStep(p, s, quote(30_000), key).actions, [], "it rests");
  s = legsFill(p, s, { key: first.key, size: Number(first.size), price: 3999.6 });
  out = legsStep(p, s, quote(31_000), key);
  const second = out.actions[0].order;
  assert.deepEqual([second.leg, second.side, second.kind, second.reduce], ["a", "sell", "ioc", false]);
  assert.ok(Math.abs(Number(second.price) - 99990 * (1 - 0.001)) <= 1, "its cap: 10 bps under the bid");
  s = legsFill(p, out.state, { key: second.key, size: Number(second.size), price: 99_990 });
  out = legsAnswered(p, s, quote(31_500), key);
  assert.equal(out.state.phase, "open");
  assert.equal(out.state.units, 1);
});

test("the second leg not filled: both legs unwound at once, reduce-only; two unwinds end it — never one leg alone", () => {
  const p = pair({ sideA: "short" });
  let s = legsStart(0);
  for (let round = 1; round <= 2; round += 1) {
    let out = legsStep(p, s, quote(round * H), key);
    const first = out.actions[0].order;
    s = legsFill(p, out.state, { key: first.key, size: Number(first.size), price: Number(first.price) });
    out = legsStep(p, s, quote(round * H + 1), key);
    assert.equal(out.state.phase, "second");
    /* The IOC came back with nothing: the price ran past its cap. */
    out = legsAnswered(p, out.state, quote(round * H + 2), key);
    assert.equal(out.state.phase, "unwinding");
    assert.equal(out.actions[0].kind, "unwind");
    const unwind = out.actions.filter((a) => a.kind === "place").map((a) => a.order);
    assert.deepEqual(unwind.map((o) => [o.leg, o.side, o.kind, o.reduce]), [["b", "sell", "ioc", true]], "only the leg it holds, back out");
    assert.equal(unwind[0].size, first.size);
    s = legsFill(p, out.state, { key: unwind[0].key, size: Number(unwind[0].size), price: 3999 });
    s = legsAnswered(p, s, quote(round * H + 3), key).state;
    out = legsStep(p, s, quote(round * H + 4), key);
    s = out.state;
    if (round === 1) assert.equal(s.phase, "idle", "one unwind: it tries again later");
    else assert.deepEqual([s.phase, s.ended, out.actions.at(-1)], ["done", "UNWOUND", { kind: "end", why: "UNWOUND" }]);
  }
  assert.equal(s.held.a + s.held.b, 0);
});

test("a rest that does not fill is cancelled after two minutes; a part filled goes on with the liquid leg for what did", () => {
  const p = pair();
  let out = legsStep(p, legsStart(0), quote(0), key);
  const first = out.actions[0].order;
  out = legsStep(p, out.state, quote(LEGS.restMs), key);
  assert.deepEqual(out.actions, [{ kind: "cancel", key: first.key, leg: "b" }]);
  assert.equal(out.state.phase, "idle");
  out = legsStep(p, out.state, quote(LEGS.restMs + 1), key);
  const again = out.actions[0].order;
  const s = legsFill(p, out.state, { key: again.key, size: Number(again.size) / 2, price: Number(again.price) });
  out = legsStep(p, s, quote(LEGS.restMs * 3), key);
  assert.deepEqual(out.actions.map((a) => a.kind), ["cancel", "place"]);
  const second = out.actions[1].order;
  assert.ok(Math.abs(Number(second.size) * 100_000 - (Number(again.size) / 2) * Number(again.price)) < 10, "dollar for dollar with what filled");
});

test("nothing new: no prices, the exchange closing, a book too thin, funding that does not pay — said once each", () => {
  const p = carry({ sideA: "short" });
  assert.deepEqual(legsStep(p, legsStart(0), quote(0, { blackout: true }), key).actions, [{ kind: "wait", why: "BLACKOUT" }]);
  assert.deepEqual(legsStep(p, legsStart(0), quote(0, { a: leg(100, 4_000) }), key).actions, [{ kind: "wait", why: "DEPTH" }], "$500 over a tenth of $4 000");
  assert.deepEqual(legsStep(p, legsStart(0), quote(0, { a: leg(100), b: leg(100), funding: { a: 0.00001, b: 0.00001 } }), key).actions, [{ kind: "wait", why: "FUNDING" }]);
  const waited = legsStep(p, legsStart(0), quote(0, { blackout: true }), key).state;
  assert.deepEqual(legsStep(p, waited, quote(1, { blackout: true }), key).actions, [], "said once");
  assert.equal(legsStep(p, legsStart(0), quote(0, { a: leg(100), b: leg(100), funding: { a: 0.0003, b: 0.00001 } }), key).actions[0].kind, "place", "a gap that pays: it opens");
});

test("both legs close together: the spread stop, the margin, a report ahead, the horizon, the funding turned; an exit sent again", () => {
  const p = pair({ sideA: "long", spreadStopBps: 300 });
  const open = { ...legsStart(0), phase: "open", held: { a: 0.005, b: 0.125 }, entry: { a: 100_000, b: 4_000 }, openedAt: 0, units: 1 };
  assert.ok(Math.abs(spreadMove(p, open.entry, { a: 97_000, b: 4_000 }) + 0.03) < 1e-12);
  const cases = [
    [quote(H, { a: leg(97_000) }), "SPREAD"],
    [quote(H, { margin: { a: 0.6, b: null } }), "MARGIN"],
    [quote(H, { event: true }), "EVENT"],
    [quote(72 * H), "HORIZON"],
  ];
  for (const [q, why] of cases) {
    const out = legsStep(p, open, q, key);
    assert.equal(out.actions[0].kind, "close", why);
    assert.equal(out.actions[0].why, why);
    const orders = out.actions.filter((a) => a.kind === "place").map((a) => a.order);
    assert.deepEqual(orders.map((o) => [o.leg, o.side, o.reduce]), [["a", "sell", true], ["b", "buy", true]], why);
  }
  assert.deepEqual(legsStep(p, open, quote(H, { a: leg(98_000) }), key).actions, [], "inside its stop: it holds");
  const turned = legsStep(carry({ sideA: "short" }), { ...open }, quote(H, { funding: { a: 0.00001, b: 0.00003 } }), key);
  assert.equal(turned.actions[0].why, "FUNDING");
  /* An exit that did not fill: sent again, for what is still held. */
  let s = legsAnswered(p, legsStep(p, open, quote(H, { event: true }), key).state, quote(H), key).state;
  const again = legsStep(p, s, quote(H + 1), key);
  assert.equal(again.actions.filter((a) => a.kind === "place").length, 2);
  s = legsFill(p, again.state, { key: again.actions[0].order.key, size: 0.005, price: 99_000 });
  s = legsFill(p, s, { key: again.actions[1].order.key, size: 0.125, price: 4_000 });
  s = legsAnswered(p, s, quote(H + 2), key).state;
  const end = legsStep(p, s, quote(H + 3), key);
  assert.deepEqual([end.state.phase, end.state.ended], ["done", "EVENT"]);
  const stop = legsStop(p, open, quote(H), key);
  assert.equal(stop.state.closing, "HAND");
});

test("its worst case: the spread to its stop, a gap of one leg, every fee in and out with its unwinds, the funding turned", () => {
  const p = pair();
  const r = legsRisk(p, RATES, 0.00001);
  const trip = roundTrip(p, RATES);
  assert.ok(Math.abs(r.usd - (500 * 0.03 + trip * 3 + 500 * 0.02 + 0.00001 * 72 * 500 * 1.5)) < 1e-9);
  assert.equal(r.notional, 1000, "both legs' dollars");
});

/** Two seeded walks, the second following the first with noise of its own. */
function walks(seed, n, drift = 0) {
  let x = seed >>> 0;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const a = [];
  const b = [];
  let pa = 100_000;
  let pb = 4_000;
  for (let i = 0; i < n; i += 1) {
    const common = (rnd() - 0.5) * 0.01 + drift;
    const oa = pa;
    const ob = pb;
    const ca = oa * (1 + common + (rnd() - 0.5) * 0.004);
    const cb = ob * (1 + common + (rnd() - 0.5) * 0.004);
    a.push({ t: i * H, o: oa, h: Math.max(oa, ca) * (1 + rnd() * 0.003), l: Math.min(oa, ca) * (1 - rnd() * 0.003), c: ca });
    b.push({ t: i * H, o: ob, h: Math.max(ob, cb) * (1 + rnd() * 0.003), l: Math.min(ob, cb) * (1 - rnd() * 0.003), c: cb });
    pa = ca;
    pb = cb;
  }
  return { a, b };
}

test("on history two legs never lose more than their worst case: forty walks, pairs and funding", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const { a, b } = walks(seed, 24 * 20, seed % 2 ? -0.0004 : 0.0003);
    const p = seed % 2 ? pair({ spreadStopBps: 150, horizonHours: 96 }) : pair({ mode: "funding", a: { coin: "xyz:X", szDecimals: 5, growth: true }, b: { coin: "flx:X", szDecimals: 4, growth: false }, sideA: "short", spreadStopBps: 150, horizonHours: 240 });
    /* 4.5 bps an hour of gap: over 240 hours more than twice the round trip, so the unit opens. */
    const fundingA = a.map((bar) => ({ t: bar.t + 5, rate: 0.00005 }));
    const fundingB = b.map((bar) => ({ t: bar.t + 5, rate: 0.000005 }));
    const r = legsBacktest({ p, a, b, fundingA, fundingB, rates: RATES });
    const worst = legsRisk(p, RATES, 0);
    assert.ok(-r.net <= worst.usd + 1e-6, `seed ${seed}: lost ${-r.net} > worst ${worst.usd}`);
    assert.ok(r.units + r.unwinds >= 1, `seed ${seed}: it tried`);
    assert.ok(r.makerFills >= 1, `seed ${seed}: the thin leg goes as a maker`);
    if (p.mode === "funding") assert.ok(r.funding > 0, `seed ${seed}: the gap was received`);
  }
});

test("what a unit may hold: both legs raised to their lots and $10 more each — a second leg rounded up still fits", () => {
  assert.equal(legsHeld({ usd: 200 }), Math.ceil(2 * (200 * 1.02 + 10)));
  const p = pair({ usd: 200 });
  let s = legsStart(0);
  let out = legsStep(p, s, quote(0), key);
  const first = out.actions[0].order;
  s = legsFill(p, out.state, { key: first.key, size: Number(first.size), price: Number(first.price) });
  out = legsStep(p, s, quote(1), key);
  const second = out.actions[0].order;
  const held = Number(first.size) * Number(first.price) + Number(second.size) * Number(second.price);
  assert.ok(held > 400 && held <= legsHeld(p), `${held}`);
});

test("what a unit stands to lose now is the mandate's own count of each leg to its bound — the same number its order was held to", () => {
  const p = pair({ spreadStopBps: 300 });
  const held = { held: { a: 0.005, b: 0.125 }, entry: { a: 100_000, b: 4_000 } };
  const exitRate = 0.00065;
  const r = legsOpenRisk(p, held, { a: 101_000, b: 3_900 }, exitRate);
  const a = orderRiskUsd(101_000, legBound("buy", 101_000, 300), 0.005, exitRate);
  const b = orderRiskUsd(3_900, legBound("sell", 3_900, 300), 0.125, exitRate);
  assert.ok(Math.abs(r.riskUsd - (a + b)) < 1e-9, "a long's bound below, a short's above");
  assert.ok(Math.abs(r.notionalUsd - (0.005 * 101_000 + 0.125 * 3_900)) < 1e-9);
  /* Its leg's order was held to just this: the mandate's own risk of it at its bound. */
  const m = draftMandate({ account: `0x${"1".repeat(40)}`, agent: `0x${"2".repeat(40)}`, network: "testnet", chainId: 421614, runId: "0x0123456789abcdef", strategy: { id: "legs", version: 1, paramsHash: `0x${"ab".repeat(32)}` }, maxLossUsd: a + 1e-6, stopLine: null, markets: ["BTC", "ETH"], now: 0, keyValidUntil: 7 * 86_400_000, maxLeverage: 2, maxNotionalUsd: 10_000 });
  const usage = { lostUsd: 0, dayLostUsd: 0, openRiskUsd: 0, heldNotionalUsd: 0, opensLastHour: 0 };
  const order = (lossLeft) => orderProblem({ ...m, maxLossUsd: lossLeft }, { coin: "BTC", side: "buy", price: 101_000, size: 0.005, leverage: 2, reduces: false, stop: legBound("buy", 101_000, 300), exitRate }, usage, 1, new Set());
  assert.equal(order(a + 1e-6), null, "the order fits a limit of its own risk");
  assert.equal(order(a - 1e-3)?.code, "LOSS", "and not a cent under it");
  /* No mark read: at its entry; nothing held: nothing. */
  const atEntry = legsOpenRisk(p, held, null, exitRate);
  assert.ok(Math.abs(atEntry.riskUsd - (orderRiskUsd(100_000, legBound("buy", 100_000, 300), 0.005, exitRate) + orderRiskUsd(4_000, legBound("sell", 4_000, 300), 0.125, exitRate))) < 1e-9);
  assert.deepEqual(legsOpenRisk(p, legsStart(0), { a: 100_000, b: 4_000 }, exitRate), { riskUsd: 0, notionalUsd: 0 });
  assert.deepEqual(legsOpenRisk(p, { held: { a: 0.005, b: 0 }, entry: { a: null, b: null } }, null, exitRate), { riskUsd: 0, notionalUsd: 0 }, "no price at all: nothing to count it at");
});

test("a leg's margin lost of its way to liquidation — the share rule 4 closes both legs at", () => {
  assert.equal(legMarginLost({ long: true, entry: 100, liquidation: 50, mark: 75 }), 0.5);
  assert.equal(legMarginLost({ long: true, entry: 100, liquidation: 50, mark: 110 }), 0, "a gain loses none of it");
  assert.equal(legMarginLost({ long: false, entry: 100, liquidation: 150, mark: 130 }), 0.6);
  assert.equal(legMarginLost({ long: false, entry: 100, liquidation: 150, mark: 90 }), 0);
  assert.equal(legMarginLost({ long: true, entry: 100, liquidation: null, mark: 75 }), null, "no liquidation known");
  assert.equal(legMarginLost({ long: true, entry: 100, liquidation: 50, mark: null }), null, "no mark");
  assert.equal(legMarginLost({ long: true, entry: 100, liquidation: 100, mark: 90 }), null, "no way between");
  assert.ok(legMarginLost({ long: true, entry: 100, liquidation: 50, mark: 74 }) >= LEGS.marginExit);
});
