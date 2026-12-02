import { test } from "node:test";
import assert from "node:assert/strict";

import { DEMO_LEAGUE, withdrewItself } from "../../engine/demo-league.ts";
import { demoLeagueReader, keepBoard, selfWithdrawal, selfWithdrawnOf, REST_MS, STALE_MS } from "./demo.ts";
import { memoryAgentStore } from "./store.ts";

/**
 * The Demo league on rxn.gg's server: one board an hour, the same for every visitor; a Hyperliquid that fails
 * costs one view a while, never ~11 asks and 8 seconds on each.
 */

const H = 3_600_000;
// Nineteen days into the league that restarted on 13 Nov.
const NOW = Date.UTC(2026, 11, 2, 14, 25);

/** Hyperliquid's info API on made-up candles: a slow wave, every hour of every market, and no funding. */
function venue() {
  const asks = [];
  const read = async (body) => {
    asks.push(body);
    if (body.type === "fundingHistory") return [];
    const step = body.req.interval === "4h" ? 4 * H : H;
    const rows = [];
    for (let t = Math.ceil(body.req.startTime / step) * step; t <= body.req.endTime; t += step) {
      const i = t / H;
      const o = 100 + 5 * Math.sin(i / 40);
      const c = 100 + 5 * Math.sin((i + step / H) / 40);
      rows.push({ t, T: t + step - 1, s: body.req.coin, i: body.req.interval, o: String(o), c: String(c), h: String(Math.max(o, c) * 1.002), l: String(Math.min(o, c) * 0.998), v: "1", n: 1 });
    }
    return rows;
  };
  return { asks, read };
}

/** A venue that refuses every ask, as a 429 or an outage would. */
function down() {
  const asks = [];
  return { asks, read: async (body) => (asks.push(body), Promise.reject(new Error("Hyperliquid answered 429"))) };
}

test("one board an hour: the same for every visitor within it, read once; it counts from the league's start", async () => {
  const hl = venue();
  const demoLeague = demoLeagueReader(hl.read);
  const a = await demoLeague(NOW, true);
  const asked = hl.asks.length;
  assert.ok(asked > 0);
  const b = await demoLeague(NOW + 30 * 60_000, true);
  assert.equal(b, a, "the same board within the hour");
  assert.equal(hl.asks.length, asked, "and not read again");
  assert.equal(a.at, Date.UTC(2026, 11, 2, 14), "to the last hour that closed");
  assert.equal(a.from, DEMO_LEAGUE.start, "from the league's start, which the pages say");
  assert.equal(a.replays.length, 4);
  for (const r of a.replays) assert.ok(r.through <= a.at, `${r.agent}: no candle still open`);
  // The same hour on another server: the same numbers.
  const other = await demoLeagueReader(venue().read)(NOW + 34 * 60_000, true);
  assert.deepEqual(other, a);
  assert.equal(await demoLeagueReader(hl.read)(NOW, false), null, "nothing without the arena");
});

test("a failing Hyperliquid is asked once a while, not on every view: the views between answer at once", async () => {
  const hl = down();
  const demoLeague = demoLeagueReader(hl.read);
  assert.equal(await demoLeague(NOW, true), null, "could not be read — never «nobody traded»");
  const first = hl.asks.length;
  assert.ok(first > 0 && first <= 11, `${first} asks`);
  for (let i = 1; i <= 20; i += 1) assert.equal(await demoLeague(NOW + i * 5_000, true), null);
  assert.equal(hl.asks.length, first, "twenty views in the rest: not one more ask");
  await demoLeague(NOW + REST_MS + 1, true);
  assert.ok(hl.asks.length > first, "after the rest it tries again");
});

test("while Hyperliquid fails, the last board stands in for a while — its own hour said — then none", async () => {
  let fail = false;
  const hl = venue();
  const demoLeague = demoLeagueReader((body) => (fail ? Promise.reject(new Error("down")) : hl.read(body)));
  const good = await demoLeague(NOW, true);
  fail = true;
  const next = await demoLeague(NOW + H, true);
  assert.equal(next, good, "an hour later, the venue down: the last board, which says it goes to 14:00");
  assert.equal(await demoLeague(NOW + H + 1_000, true), good, "and without asking again");
  assert.equal(await demoLeague(NOW + STALE_MS + H, true), null, "too old to stand in");
});

test("what the league says of one of RXN's agents — when it withdrew itself, at its board's hour; a league that cannot tell throws, never «it trades on»", async () => {
  const league = (replays, at = NOW) => async () => ({ at, from: DEMO_LEAGUE.start, replays });
  const AT = Date.UTC(2026, 10, 25, 4);
  assert.deepEqual(await selfWithdrawal("trend-rider", league([{ agent: "trend-rider", ended: "CEILING", endedAt: AT, through: AT }]), true), { at: NOW, withdrawnAt: AT });
  assert.deepEqual(await selfWithdrawal("trend-rider", league([{ agent: "trend-rider", ended: "LOSS_LIMIT", endedAt: AT, through: AT }]), true), { at: NOW, withdrawnAt: AT });
  assert.deepEqual(await selfWithdrawal("trend-rider", league([{ agent: "trend-rider", ended: null, endedAt: null, through: NOW }]), true), { at: NOW, withdrawnAt: null });
  // A board standing in for one Hyperliquid would not give says its own, older hour.
  assert.deepEqual(await selfWithdrawal("trend-rider", league([{ agent: "trend-rider", ended: null, endedAt: null, through: NOW - 2 * H }], NOW - 2 * H), true), { at: NOW - 2 * H, withdrawnAt: null });
  await assert.rejects(selfWithdrawal("trend-rider", async () => null, true), "a league not read");
  await assert.rejects(selfWithdrawal("trend-rider", league([]), true), "no replay of it: its history no longer reaches back to its warm-up");
  const venueDown = demoLeagueReader(down().read);
  await assert.rejects(selfWithdrawal("trend-rider", () => venueDown(NOW, true), true), "Hyperliquid down, no board to stand in");
  // Not in the league, or no league in this build: nothing withdraws itself, and nothing is read.
  let asked = 0;
  const counting = async () => ((asked += 1), null);
  assert.equal(await selfWithdrawal("funding-harvest", counting, true), null);
  assert.equal(await selfWithdrawal("trend-rider", counting, false), null);
  assert.equal(asked, 0);
});

test("every board read is kept in the market's store before it is shown — a withdrawal at once, «trades on» with its hour", async () => {
  const store = memoryAgentStore();
  const hl = venue();
  const reader = demoLeagueReader(hl.read, (league) => keepBoard(store, league));
  const board = await reader(NOW, true);
  for (const r of board.replays) {
    if (withdrewItself(r)) assert.equal(await store.selfWithdrawn(r.agent), r.endedAt ?? r.through, `${r.agent}: its withdrawal`);
    else assert.deepEqual([await store.selfChecked(r.agent), await store.selfWithdrawn(r.agent)], [board.at, null], `${r.agent}: trades on at the board's hour`);
  }
  // A board that shows a withdrawal: kept the first time; a later one never moves it, and a creator's agent is not kept.
  const AT = Date.UTC(2026, 10, 25, 4);
  await keepBoard(store, { at: NOW, from: DEMO_LEAGUE.start, replays: [{ agent: "breakout-scout", ended: "CEILING", endedAt: AT, through: AT }, { agent: "basis-sniper", ended: "CEILING", endedAt: AT, through: AT }] });
  await keepBoard(store, { at: NOW + H, from: DEMO_LEAGUE.start, replays: [{ agent: "breakout-scout", ended: "CEILING", endedAt: AT + H, through: AT + H }] });
  assert.equal(await store.selfWithdrawn("breakout-scout"), AT);
  assert.equal(await store.selfWithdrawn("basis-sniper"), null, "only RXN's own agents");
  // A store that fails costs the reader nothing: the board is still shown.
  const failing = { keepSelfWithdrawn: async () => Promise.reject(new Error("store down")), keepSelfChecked: async () => Promise.reject(new Error("store down")) };
  const shown = await demoLeagueReader(venue().read, (league) => keepBoard(failing, league))(NOW, true);
  assert.equal(shown.replays.length, 4);
  // And a keep that throws outright does not either.
  assert.ok(await demoLeagueReader(venue().read, async () => Promise.reject(new Error("no")))(NOW, true));
});

test("a page says one of RXN's agents withdrew itself from the store's word as much as from its replay", () => {
  const AT = Date.UTC(2026, 10, 25, 4);
  const house = { listing: { creator: null } };
  const trading = { agent: "trend-rider", ended: null, endedAt: null, through: NOW };
  assert.equal(selfWithdrawnOf({ ...house, selfWithdrawnAt: AT }, null), AT, "the league not read: the store says it");
  assert.equal(selfWithdrawnOf({ ...house, selfWithdrawnAt: AT }, trading), AT, "the store's word stands over a board that says otherwise");
  assert.equal(selfWithdrawnOf(house, { ...trading, ended: "CEILING", endedAt: AT }), AT, "the board says it");
  assert.equal(selfWithdrawnOf(house, trading), null);
  assert.equal(selfWithdrawnOf(house, { ...trading, ended: "STOP_LINE", endedAt: AT }), null, "a stop line ends a DCA, it is no withdrawal");
  assert.equal(selfWithdrawnOf({ listing: { creator: "0x" + "c".repeat(40) }, selfWithdrawnAt: AT }, null), null, "a creator's agent never withdraws itself");
});
