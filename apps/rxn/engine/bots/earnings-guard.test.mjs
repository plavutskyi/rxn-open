import assert from "node:assert/strict";
import test from "node:test";

import { EARNINGS_GUARD, guardFilled, guardLimit, guardLimitHeld, guardProblem, guardRisk, guardStart, guardStep, guardStopAt, guardTest, guardWindow, reportKey, reportProblem } from "./earnings-guard.ts";
import { reduceTo } from "../playbook.ts";

const H = 3_600_000;
const DAY = 24 * H;
/* NVDA reports after the close on 17 Nov 2026: the close at 21:00 UTC is when its risk starts, the open after it the jump. */
const START = Date.UTC(2026, 10, 17, 21);
const REPORT = { symbol: "NVDA", at: START, start: START, moments: [Date.UTC(2026, 10, 18, 14, 30)], source: "nasdaq", readAt: START - 10 * DAY };
const guard = (over = {}) => ({ coin: "xyz:NVDA", szDecimals: 3, action: "reduce", cap: 2, stopShare: 0.03, leadHours: 6, ...over });
const long = (over = {}) => ({ side: "long", size: 10, entry: 190, backing: 400, liquidation: 120, stop: null, ...over });
const quote = (now, over = {}) => ({ now, mark: 200, report: REPORT, position: long(), exitRate: 0.0003, ...over });

test("a date it acts on: fresh, with its source, its risk not begun — anything else is no date", () => {
  assert.equal(reportProblem(REPORT, START - DAY), null);
  assert.equal(reportProblem(null, START - DAY), "NO_DATE");
  assert.equal(reportProblem({ ...REPORT, moments: [] }, START - DAY), "NO_DATE");
  assert.equal(reportProblem({ ...REPORT, source: "" }, START - DAY), "NO_SOURCE");
  assert.equal(reportProblem({ ...REPORT, readAt: START - DAY - 31 * DAY }, START - DAY), "STALE", "a calendar read 31 days ago has no dates");
  assert.equal(reportProblem({ ...REPORT, readAt: START + 5 * DAY }, START - DAY), "STALE", "a read from the future is none");
  assert.equal(reportProblem(REPORT, START), "UNDER_WAY");
  assert.deepEqual(guardWindow(guard(), REPORT), { from: START - 6 * H, until: START });
});

test("what it takes: a HIP-3 stock's perp, one of three actions, 1× to 3×, a stop 0.5–10 % away, a lead of 24, 6 or 2 hours", () => {
  assert.equal(guardProblem(guard()), null);
  assert.equal(guardProblem(guard({ coin: "BTC" })), "MARKET", "crypto has no report");
  assert.equal(guardProblem(guard({ action: "hedge" })), "ACTION");
  assert.equal(guardProblem(guard({ cap: 4 })), "CAP");
  assert.equal(guardProblem(guard({ action: "close", cap: 4 })), null, "a cap is reduce's alone");
  assert.equal(guardProblem(guard({ action: "protect", stopShare: 0.2 })), "STOP_SHARE");
  assert.equal(guardProblem(guard({ leadHours: 12 })), "LEAD");
  assert.deepEqual(EARNINGS_GUARD.leadHours, [24, 6, 2]);
});

test("no fresh date — nothing done: it says why once, and never sends an order", () => {
  let s = guardStart();
  for (const report of [null, { ...REPORT, source: "" }, { ...REPORT, readAt: START - 40 * DAY }]) {
    for (let i = 0; i < 5; i += 1) {
      const out = guardStep(guard({ action: "close" }), s, quote(START - H, { report }));
      assert.ok(out.actions.every((a) => a.kind === "idle"), JSON.stringify(out.actions));
      s = out.state;
    }
  }
  assert.equal(s.closed, 0);
  assert.equal(s.stop, null);
});

test("before its window it waits; in it — one IOC close, reduce-only, the cut the playbook counts, within 0.5 % of the mark", () => {
  const p = guard();
  let out = guardStep(p, guardStart(), quote(START - DAY));
  assert.deepEqual(out.actions, [{ kind: "wait", key: reportKey(REPORT), from: START - 6 * H, until: START }]);
  assert.deepEqual(guardStep(p, out.state, quote(START - DAY + H)).actions, [], "said once");
  out = guardStep(p, out.state, quote(START - 5 * H));
  const cut = reduceTo({ size: 10, mark: 200, backing: 400, cap: 2, szDecimals: 3 });
  assert.equal(out.actions.length, 1);
  const a = out.actions[0];
  assert.equal(a.kind, "close");
  assert.equal(a.side, "sell", "a long's way out is a sell");
  assert.equal(a.size, cut.closeSize);
  assert.equal(Number(a.limit), 199, "the band: 0.5 % under the mark");
  assert.equal(out.state.status, "acting");
  /* Filled to what the cut was to leave: done; nothing more for this report. */
  const done = guardFilled(out.state, { size: Number(a.size) }, 10 - Number(a.size), cut.leftSize);
  assert.equal(done.status, "done");
  assert.deepEqual(guardStep(p, done, quote(START - 4 * H, { position: long({ size: 10 - Number(a.size) }) })).actions, []);
});

test("close — all of it; protect — a stop only nearer than the one it has; within already — nothing", () => {
  let out = guardStep(guard({ action: "close" }), guardStart(), quote(START - H));
  assert.equal(out.actions[0].kind, "close");
  assert.equal(out.actions[0].size, "10");
  assert.equal(out.actions[0].whole, true);
  out = guardStep(guard({ action: "protect", stopShare: 0.03 }), guardStart(), quote(START - H));
  assert.deepEqual(out.actions, [{ kind: "stop", side: "sell", size: "10", trigger: "194" }]);
  out = guardStep(guard({ action: "protect", stopShare: 0.03 }), guardStart(), quote(START - H, { position: long({ stop: 197 }) }));
  assert.deepEqual(out.actions, [{ kind: "within", why: "STOP" }], "a nearer stop of the person's stays");
  out = guardStep(guard({ cap: 3 }), guardStart(), quote(START - H, { position: long({ backing: 1000 }) }));
  assert.deepEqual(out.actions, [{ kind: "within", why: "CAP" }], "2× already: no cut to 3×");
  out = guardStep(guard(), guardStart(), quote(START - H, { position: long({ backing: null }) }));
  assert.deepEqual(out.actions, [], "the margin not known: no guessed cut");
  const short = guardStep(guard({ action: "protect" }), guardStart(), quote(START - H, { position: { ...long(), side: "short", liquidation: 300 } }));
  assert.deepEqual(short.actions, [{ kind: "stop", side: "buy", size: "10", trigger: "206" }]);
});

test("it never opens, adds or turns: every close on the other side, never above what is held — two hundred positions", () => {
  let x = 7;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 200; i += 1) {
    const side = rnd() < 0.5 ? "long" : "short";
    const size = Math.round((0.05 + rnd() * 40) * 1000) / 1000;
    const mark = 50 + rnd() * 400;
    const backing = (size * mark) / (1 + rnd() * 9);
    const p = guard({ action: ["reduce", "close", "protect"][i % 3], cap: 1 + (i % 3) });
    const out = guardStep(p, guardStart(), quote(START - H, { mark, position: { side, size, entry: mark, backing, liquidation: null, stop: null } }));
    for (const a of out.actions) {
      if (a.kind === "close" || a.kind === "stop") {
        assert.equal(a.side, side === "long" ? "sell" : "buy", `${i}`);
        assert.ok(Number(a.size) <= size + 1e-9, `${i}: ${a.size} > ${size}`);
      }
    }
  }
});

test("an IOC that did not fill is tried again a minute later, three times; past its window it does nothing and says so", () => {
  const p = guard({ action: "close" });
  let s = guardStart();
  let sent = 0;
  for (let t = START - 2 * H; t < START - 2 * H + 10 * 60_000; t += 10_000) {
    const out = guardStep(p, s, quote(t));
    sent += out.actions.filter((a) => a.kind === "close").length;
    s = out.state;
  }
  assert.equal(sent, EARNINGS_GUARD.tries);
  assert.equal(s.status, "passed");
  /* Launched with its window gone: nothing, ever, for that report. */
  let late = guardStep(p, guardStart(), quote(START - DAY));
  late = guardStep(p, late.state, quote(START + 60_000));
  assert.deepEqual(late.actions, [{ kind: "passed" }]);
  assert.deepEqual(guardStep(p, late.state, quote(START + H)).actions, []);
});

test("a date that moves is another report: the wait starts again; the position gone — the guard is over", () => {
  const p = guard({ action: "close" });
  let out = guardStep(p, guardStart(), quote(START - DAY));
  const moved = { ...REPORT, at: START + DAY, start: START + DAY, moments: [START + DAY + 17 * H] };
  out = guardStep(p, out.state, quote(START - 5 * H, { report: moved }));
  assert.equal(out.actions[0].kind, "wait");
  assert.equal(out.state.key, reportKey(moved));
  out = guardStep(p, out.state, quote(START - 4 * H, { report: moved, position: null }));
  assert.deepEqual(out.actions, [{ kind: "gone" }]);
  assert.equal(out.state.status, "gone");
});

test("its worst case is its own close: the whole position at the band's edge with the taker's fee — nothing it opens", () => {
  const r = guardRisk({ size: 10 }, 200, 0.0003);
  assert.ok(Math.abs(r.usd - (2000 * 0.0003 + 2000 * 0.005)) < 1e-9);
  assert.equal(r.notional, 0);
});

test("on history: every close a stand-in report — closing takes the night away for its fee; a stop caps the worst night", () => {
  let x = 3;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const bars = [];
  let price = 200;
  const from = Date.UTC(2026, 9, 1);
  const nights = [];
  for (let i = 0; i < 30 * 24; i += 1) {
    const t = from + i * H;
    const hourUtc = new Date(t).getUTCHours();
    /* A jump at 14:00 UTC each weekday: the open after a night. */
    const jump = hourUtc === 14 ? (rnd() - 0.5) * 0.12 : (rnd() - 0.5) * 0.004;
    const o = price;
    const c = o * (1 + jump);
    bars.push({ t, o, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * 0.999, c });
    price = c;
    if (hourUtc === 21) nights.push({ close: t, open: t + 17 * H });
  }
  const base = { bars, nights, side: "long", usd: 2000, leverage: 5, takerRate: 0.0005, slippageBps: 3 };
  const held = guardTest({ ...base, p: guard({ action: "close", leadHours: 2 }) });
  assert.ok(held.nights.length >= 25);
  for (const n of held.nights) assert.ok(n.guarded <= 0 && n.guarded > -5, `a closed night costs its fee: ${n.guarded}`);
  assert.ok(held.guardedWorst > held.heldWorst, "the worst night is the held one");
  const protect = guardTest({ ...base, p: guard({ action: "protect", stopShare: 0.02, leadHours: 2 }) });
  /* A night the stop was not reached is the held night; one it was — at most the stop's way, the jump past it (≤ 6 %) and its fee. */
  for (const n of protect.nights) assert.ok(n.guarded === n.held || n.guarded >= -2000 * (0.02 + 0.06) - 3, `a stop's night: ${n.guarded} vs ${n.held}`);
  assert.ok(protect.nights.some((n) => n.guarded !== n.held), "some nights reached the stop");
  const reduce = guardTest({ ...base, p: guard({ action: "reduce", cap: 1, leadHours: 2 }) });
  for (const n of reduce.nights) assert.ok(Math.abs(n.guarded) <= Math.abs(n.held) + 2, "a fifth of the position left at 1× of a 5× margin");
});

test("the stop's trigger and the close's limit are the engine's — what the page shows is what the guard places, and what its signer holds it to", () => {
  const protect = guardStep(guard({ action: "protect", stopShare: 0.03 }), guardStart(), quote(START - H));
  const stop = protect.actions.find((a) => a.kind === "stop");
  assert.equal(Number(stop.trigger), guardStopAt("long", 200, 0.03, 3), "the page's «stop at» is the guard's own trigger");
  assert.equal(guardStopAt("long", 200, 0.03, 3), 194);
  assert.equal(guardStopAt("short", 200, 0.03, 3), 206);
  assert.equal(guardStopAt("long", 123.4567, 0.03, 3), 119.75, "rounded as Hyperliquid takes a price");
  const close = guardStep(guard({ action: "close" }), guardStart(), quote(START - H)).actions.find((a) => a.kind === "close");
  assert.equal(close.limit, guardLimit("sell", 200, 3));
  assert.equal(guardLimit("sell", 200, 3), "199");
  assert.equal(guardLimit("buy", 200, 3), "201");
  /* The band its signer holds: its own limit goes, nearer goes, further never. */
  assert.ok(guardLimitHeld({ isBuy: false, price: 199, mark: 200, szDecimals: 3 }));
  assert.ok(guardLimitHeld({ isBuy: false, price: 200.5, mark: 200, szDecimals: 3 }), "a sell above the mark is only less eager");
  assert.ok(!guardLimitHeld({ isBuy: false, price: 198.99, mark: 200, szDecimals: 3 }));
  assert.ok(guardLimitHeld({ isBuy: true, price: 201, mark: 200, szDecimals: 3 }));
  assert.ok(!guardLimitHeld({ isBuy: true, price: 201.01, mark: 200, szDecimals: 3 }));
  /* A price rounded to five figures may stand half a tick past the band's edge: the guard's own limit still goes. */
  const mark = 123.4567;
  const own = Number(guardLimit("sell", mark, 3));
  assert.ok(own < mark * (1 - EARNINGS_GUARD.band) || own >= mark * (1 - EARNINGS_GUARD.band));
  assert.ok(guardLimitHeld({ isBuy: false, price: own, mark, szDecimals: 3 }), "its own rounded limit");
  assert.ok(!guardLimitHeld({ isBuy: false, price: own - 0.01, mark, szDecimals: 3 }), "a tick past it");
  assert.ok(!guardLimitHeld({ isBuy: false, price: 199, mark: 0, szDecimals: 3 }), "no mark, no band");
});
