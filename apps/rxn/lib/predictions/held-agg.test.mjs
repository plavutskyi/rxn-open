import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { aggFilled, aggModeOf, aggPaper, parseAggHeld, readAggHeld } from "./held-agg.ts";
import { appModeOf } from "./agg-money.ts";

// «Mine» through AGG: RXN's account route answered in its own shape, composed for these tests.
const ACCOUNT = JSON.parse(readFileSync(new URL("./fixtures/held-agg-account.json", import.meta.url), "utf8"));
const WALLET = ACCOUNT.wallet;

test("each outcome held is a row: the event, the side, shares, average and price now, worth and result — a loss as plainly as a gain", () => {
  const read = parseAggHeld(ACCOUNT);
  assert.equal(read.cash, 18.4);
  const [fed, snow, btc] = read.rows;
  assert.equal(fed.question, "Fed cuts rates in December?");
  assert.equal(fed.eventId, "agg:ev_fed_dec", "opens on the tab as the tab names AGG's events");
  assert.deepEqual([fed.side, fed.shares, fed.average, fed.price, fed.value], ["Yes", 40, 0.42, 0.55, 22]);
  assert.ok(Math.abs(fed.cost - 16.8) < 1e-9);
  assert.equal(fed.pnl, 5.2);
  assert.ok(Math.abs(fed.pnlPct - 0.30952) < 1e-9);
  assert.equal(fed.outcomeId, "vmo_fed_yes_poly", "a sale is quoted on the venue holding the most of them");
  assert.deepEqual(fed.venues, ["polymarket", "limitless"]);
  assert.equal(fed.settled, null);
  assert.equal(btc.pnl, -3.25);
  assert.ok(btc.pnlPct < 0);
  assert.equal(btc.settled, null);
  /* Decided by AGG's word: won, its result against the cost, nothing to sell. */
  assert.deepEqual(snow.settled, { won: true, result: 12 - 12 * 0.7 });
});

test("a lost outcome's result is all it cost; one with no figures stays out; any other answer is no account", () => {
  const lost = parseAggHeld({ balance: { cashBalance: 1 }, positions: [{ question: "Q", eventId: "e", marketStatus: "resolved", outcomes: [{ label: "Yes", totalSize: 10, avgEntryPrice: 0.3, currentPrice: 0, totalValue: 0, winner: false, venues: [] }, { label: "No", totalSize: 0 }] }] });
  assert.equal(lost.rows.length, 1);
  assert.deepEqual(lost.rows[0].settled, { won: false, result: -3 });
  assert.equal(lost.rows[0].outcomeId, null);
  assert.equal(parseAggHeld({ positions: [] }), null);
  assert.equal(parseAggHeld(null), null);
});

test("read only for the wallet signed in here, and only that wallet's answer", async () => {
  const asked = [];
  const answer = (status, body) => ({ ok: status === 200, status, json: async () => body });
  const make = (session) => async (url) => {
    asked.push(url);
    if (url.endsWith("/status")) return answer(200, session);
    if (url.includes("/account?wallet=")) return answer(200, ACCOUNT);
    return answer(404, {});
  };
  const read = await readAggHeld(WALLET.toUpperCase().replace("0X", "0x"), make({ account: true, wallet: WALLET, trading: true, selfCustody: false, maxOrderUsd: 50 }));
  assert.equal(read.rows.length, 3);
  assert.deepEqual(read.session, { wallet: WALLET, trading: true, selfCustody: false, maxOrderUsd: 50, mode: "unknown", funds: "unknown" }, "no mode in the status: unknown");
  assert.equal((await readAggHeld(WALLET, make({ account: true, wallet: WALLET, trading: true, appMode: "paper" }))).session.mode, "paper");
  assert.equal((await readAggHeld(WALLET, make({ account: true, wallet: WALLET, trading: true, appMode: "live" }))).session.mode, "live");
  asked.length = 0;
  assert.equal(await readAggHeld(WALLET, make({ account: true, wallet: "0x0000000000000000000000000000000000000002", trading: true })), null);
  assert.equal(asked.length, 1, "another wallet's session: the account is never asked");
  assert.equal(await readAggHeld(WALLET, make({ account: false })), null);
  assert.equal(await readAggHeld(WALLET, async () => { throw new Error("offline"); }), null);
});

test("two «Yes» on two markets of one event are two rows, each keyed by its own market's outcome", () => {
  const twoMarkets = {
    balance: { cashBalance: 0 },
    positions: [
      { eventId: "ev_fed", question: "Fed cuts 25 bps in December?", outcomes: [{ label: "Yes", totalSize: 10, avgEntryPrice: 0.4, currentPrice: 0.5, totalValue: 5, venues: [{ venue: "polymarket", size: 10, outcomeId: "vmo_25_yes" }] }] },
      { eventId: "ev_fed", question: "Fed cuts 50 bps in December?", outcomes: [{ label: "Yes", totalSize: 20, avgEntryPrice: 0.1, currentPrice: 0.12, totalValue: 2.4, venues: [{ venue: "polymarket", size: 20, outcomeId: "vmo_50_yes" }] }] },
      /* No venue named: the market's question tells them apart. */
      { eventId: "ev_fed", question: "Fed holds in December?", outcomes: [{ label: "Yes", totalSize: 5, avgEntryPrice: 0.5, currentPrice: 0.4, totalValue: 2, venues: [] }] },
      { eventId: "ev_fed", question: "Fed hikes in December?", outcomes: [{ label: "Yes", totalSize: 5, avgEntryPrice: 0.05, currentPrice: 0.01, totalValue: 0.05, venues: [] }] },
    ],
  };
  const rows = parseAggHeld(twoMarkets).rows;
  assert.equal(new Set(rows.map((r) => r.id)).size, 4, "no two rows share a key");
  const by25 = rows.find((r) => r.question.includes("25"));
  const by50 = rows.find((r) => r.question.includes("50"));
  assert.notEqual(by25.id, by50.id);
  assert.equal(by50.outcomeId, "vmo_50_yes", "the second's sale is quoted on its own outcome");
  /* The key holds as the venues' sizes change order. */
  const split = (a, b) => parseAggHeld({ balance: { cashBalance: 0 }, positions: [{ eventId: "e", question: "Q", outcomes: [{ label: "Yes", totalSize: 10, totalValue: 5, venues: [{ venue: "polymarket", size: a, outcomeId: "p" }, { venue: "limitless", size: b, outcomeId: "l" }] }] }] }).rows[0].id;
  assert.equal(split(8, 2), split(2, 8));
  /* Split over two venues: a sale is quoted on the venue holding the most, and takes only what that venue holds. */
  const both = parseAggHeld({ balance: { cashBalance: 0 }, positions: [{ eventId: "e", question: "Q", outcomes: [{ label: "Yes", totalSize: 10, totalValue: 5, currentPrice: 0.5, venues: [{ venue: "limitless", size: 2, outcomeId: "l" }, { venue: "polymarket", size: 8, outcomeId: "p" }] }] }] }).rows[0];
  assert.equal(both.outcomeId, "p");
  assert.equal(both.sellable, 8, "Max sells the 8 the quoted venue holds, never all 10 at once");
  assert.equal(parseAggHeld({ balance: { cashBalance: 0 }, positions: [{ eventId: "e", question: "Q", outcomes: [{ label: "Yes", totalSize: 10, totalValue: 5 }] }] }).rows[0].sellable, 10, "no venue named: every share");
});

test("AGG's mode: «live» or «paper» as the status names it, anything else unknown; made-up money unless live", () => {
  assert.equal(aggModeOf({ appMode: "live" }), "live");
  assert.equal(aggModeOf({ appMode: "paper" }), "paper");
  assert.equal(aggModeOf({ appMode: "LIVE" }), "unknown");
  assert.equal(aggModeOf({}), "unknown");
  assert.equal(aggModeOf(null), "unknown");
  assert.equal(aggPaper({ mode: "live" }), false);
  assert.equal(aggPaper({ mode: "paper" }), true);
  assert.equal(aggPaper({ mode: "unknown" }), true);
  assert.equal(aggPaper(null), true);
  /* The rows go by the money they were read in, not by the status alone. */
  assert.equal(aggPaper({ mode: "unknown", funds: "live" }), false, "AGG's mode not read, the positions read live: real");
  assert.equal(aggPaper({ mode: "live", funds: "paper" }), true, "read on paper a moment ago: made up");
});

test("«Mine» marks AGG's positions by the money the account read them in (`balanceMode`), one reader with the money card", async () => {
  const answer = (status, body) => ({ ok: status === 200, status, json: async () => body });
  const read = (statusMode, balanceMode) =>
    readAggHeld(WALLET, async (url) =>
      url.endsWith("/status") ? answer(200, { account: true, wallet: WALLET, trading: true, ...(statusMode ? { appMode: statusMode } : {}) }) : answer(200, { ...ACCOUNT, ...(balanceMode ? { balanceMode } : {}) }),
    );
  const paper = await read("paper", "paper");
  assert.equal(paper.session.funds, "paper");
  assert.equal(aggPaper(paper.session), true, "paper positions say «Paper»");
  const readLive = await read("unknown", "live");
  assert.equal(aggPaper(readLive.session), false, "real positions are not called paper when only the status was not read");
  const switched = await read("live", "paper");
  assert.equal(aggPaper(switched.session), true, "AGG went live after the read: these figures are still the paper ones");
  const older = await read("paper", undefined);
  assert.equal(older.session.funds, "paper", "an answer without balanceMode goes by AGG's mode");
  assert.equal(aggModeOf({ appMode: "paper" }), appModeOf({ appMode: "paper" }));
});

test("what a sale through AGG filled: its orders' own shares and dollars, null where none is stated", () => {
  assert.deepEqual(aggFilled({ orders: [{ actualShares: 12.5, filledUsd: 6.1 }, { actualShares: 2.5, filledUsd: 1.2 }] }), { shares: 15, usd: 7.3 });
  assert.deepEqual(aggFilled({ orders: [{ actualShares: null, filledUsd: null }] }), { shares: null, usd: null });
  assert.deepEqual(aggFilled({ state: "partially_filled" }), { shares: null, usd: null });
  assert.deepEqual(aggFilled(null), { shares: null, usd: null });
});
