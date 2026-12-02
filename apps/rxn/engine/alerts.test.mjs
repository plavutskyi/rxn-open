import assert from "node:assert/strict";
import test from "node:test";

import {
  ACCOUNT_FRESH_MS,
  BOOK_FRESH_MS,
  FRESH_STATE,
  MARKET_FRESH_MS,
  RULE_LIMIT,
  bookImbalance,
  bookWall,
  firingKey,
  fromFundingAlert,
  happeningsFrom,
  inQuiet,
  liquidationDistance,
  minutesToFunding,
  reading,
  ruleCoin,
  ruleNeeds,
  sanitizeRule,
  sanitizeRules,
  stepRule,
  ticketFrom,
  ticketFromLink,
  ticketLink,
} from "./alerts.ts";
import { alertTitle, conditionWords, ruleWords } from "./alerts-words.ts";

const OWNER = "0x7e570000000000000000000000000000000000a1";
const T0 = Date.UTC(2026, 9, 16, 12, 0, 0);

const rule = (over = {}) =>
  sanitizeRule({
    id: "rule01",
    version: 1,
    groups: [[{ kind: "price", coin: "BTC", source: "mark", op: "above", value: 100 }]],
    holdSeconds: 0,
    hysteresis: 0.01,
    cooldownSeconds: 0,
    repeat: true,
    expiresAt: null,
    quiet: null,
    channels: { browser: true, telegram: false },
    ticket: null,
    account: null,
    locale: "en",
    on: true,
    createdAt: T0,
    ...over,
  });

/** A world with one market's mark, a book and an account, read at `now`. */
function world({ now = T0, mark = 90, oracle = 90, funding = 0.00001, at = now, book = null, account = null, happened = [] } = {}) {
  return {
    now,
    market: (coin) => (coin === "BTC" ? { mark, mid: mark, oracle, funding, at } : null),
    book: (coin) => (coin === "BTC" ? book : null),
    account: (address) => (address === OWNER ? account : null),
    happened: (address) => (address === OWNER ? happened : []),
  };
}

/** Steps a rule through marks, a second apart; returns the moments it fired. */
function run(r, marks, extra = {}) {
  let state = FRESH_STATE;
  const fired = [];
  marks.forEach((mark, i) => {
    const now = T0 + i * 1000;
    const step = stepRule(r, state, world({ now, mark, ...extra }));
    state = step.state;
    if (step.fire) fired.push(i);
  });
  return fired;
}

test("a rule fires when it starts to hold, not when it already holds on first sight", () => {
  assert.deepEqual(run(rule(), [90, 95, 101, 102]), [2]);
  assert.deepEqual(run(rule(), [101, 102, 103]), []);
  /* …and once it has gone back under, it may fire on the next crossing. */
  assert.deepEqual(run(rule(), [101, 90, 101]), [2]);
});

test("hysteresis: a price hovering on the line fires once; it arms again only past the slack", () => {
  /* Line 100, slack 1 %: back to 99.5 is not far enough, 98.9 is. */
  assert.deepEqual(run(rule(), [90, 101, 99.5, 101, 98.9, 101]), [1, 5]);
});

test("a new rule just inside the slack still fires on its first crossing", () => {
  assert.deepEqual(run(rule(), [99.5, 100.5]), [1]);
});

test("min duration: it must hold without a break", () => {
  const r = rule({ holdSeconds: 2 });
  assert.deepEqual(run(r, [90, 101, 101, 101]), [3]);
  assert.deepEqual(run(r, [90, 101, 101, 99, 101, 101]), []);
});

test("cooldown: after firing it is quiet for its pause, then fires again if armed and holding", () => {
  const r = rule({ cooldownSeconds: 3 });
  assert.deepEqual(run(r, [90, 101, 90, 101, 101, 101]), [1, 4]);
});

test("not known: stale data neither fires nor arms, and the hold starts over", () => {
  const r = rule();
  let state = FRESH_STATE;
  state = stepRule(r, state, world({ mark: 90 })).state;
  /* The mark read long ago: not known. */
  const stale = stepRule(r, state, world({ now: T0 + 1000, mark: 150, at: T0 + 1000 - MARKET_FRESH_MS - 1 }));
  assert.equal(stale.fire, false);
  assert.equal(stale.status, "unknown");
  const live = stepRule(r, stale.state, world({ now: T0 + 2000, mark: 150 }));
  assert.equal(live.fire, true);
});

test("off and expired rules do nothing", () => {
  assert.deepEqual(run(rule({ on: false }), [90, 101]), []);
  assert.deepEqual(run(rule({ expiresAt: T0 + 500 }), [90, 101]), []);
});

test("and / or: a group holds only whole; any group fires the rule", () => {
  const r = rule({
    groups: [
      [
        { kind: "price", coin: "BTC", source: "mark", op: "above", value: 100 },
        { kind: "funding", coin: "BTC", op: "above", value: 0.0001, unit: "hour" },
      ],
      [{ kind: "price", coin: "BTC", source: "oracle", op: "below", value: 50 }],
    ],
  });
  assert.deepEqual(run(r, [90, 101], { funding: 0.00001, oracle: 90 }), []);
  assert.deepEqual(run(r, [90, 101], { funding: 0.0002, oracle: 90 }), [1]);
  let state = stepRule(r, FRESH_STATE, world({ mark: 90, oracle: 90 })).state;
  assert.equal(stepRule(r, state, world({ now: T0 + 1000, mark: 90, oracle: 40 })).fire, true);
  /* One group not known and the other false: the rule is not known, not false. */
  const unknownBook = rule({ groups: [[{ kind: "wall", coin: "BTC", side: "bid", value: 1000 }], [{ kind: "price", coin: "BTC", source: "mark", op: "above", value: 100 }]] });
  state = stepRule(unknownBook, FRESH_STATE, world({ mark: 90 })).state;
  assert.equal(stepRule(unknownBook, state, world({ mark: 90 })).status, "unknown");
});

test("order happenings fire on the happening, past the pause, with the conditions beside them", () => {
  const r = rule({ account: OWNER, cooldownSeconds: 10, groups: [[{ kind: "order", coin: "BTC", event: "filled" }]] });
  const filled = [{ id: "7:filled", coin: "BTC", event: "filled", at: T0 }];
  let step = stepRule(r, FRESH_STATE, world({ happened: filled }));
  assert.equal(step.fire, true);
  step = stepRule(r, step.state, world({ now: T0 + 2000, happened: [{ id: "8:filled", coin: "BTC", event: "filled", at: T0 + 2000 }] }));
  assert.equal(step.fire, false, "inside the pause");
  assert.equal(stepRule(r, step.state, world({ now: T0 + 3000, happened: [{ id: "9:canceled", coin: "BTC", event: "canceled", at: T0 }] })).fire, false);
  assert.equal(stepRule(rule({ account: OWNER, groups: [[{ kind: "order", coin: null, event: "rejected" }]] }), FRESH_STATE, world({ happened: [{ id: "1:rejected", coin: "ETH", event: "rejected", at: T0 }] })).fire, true);
});

test("a happening beside a level: the level fires on its crossing only, the happening on itself", () => {
  const r = rule({ account: OWNER, cooldownSeconds: 0, groups: [[{ kind: "order", coin: "BTC", event: "filled" }], [{ kind: "price", coin: "BTC", source: "mark", op: "above", value: 100 }]] });
  /* Holding from the start, with no happening: never fires, however long it holds. */
  assert.deepEqual(run(r, [150, 150, 150, 150, 150]), []);
  /* A crossing fires once; holding after it does not. */
  assert.deepEqual(run(r, [90, 101, 102, 103]), [1]);
  /* The happening fires even while the level only holds. */
  let state = stepRule(r, FRESH_STATE, world({ mark: 150 })).state;
  const step = stepRule(r, state, world({ now: T0 + 1000, mark: 150, happened: [{ id: "5:filled", coin: "BTC", event: "filled", at: T0 + 1000 }] }));
  assert.equal(step.fire, true);
  state = step.state;
  assert.equal(stepRule(r, state, world({ now: T0 + 2000, mark: 150 })).fire, false);
});

test("a rule on an account needs the account; a list keeps at most the limit, ids once", () => {
  assert.equal(rule({ groups: [[{ kind: "margin", metric: "ratio", op: "above", value: 0.5 }]] }), null);
  assert.ok(rule({ account: OWNER, groups: [[{ kind: "margin", metric: "ratio", op: "above", value: 0.5 }]] }));
  assert.equal(rule({ account: "0xNOT" , groups: [[{ kind: "margin", metric: "ratio", op: "above", value: 0.5 }]] }), null);
  const many = Array.from({ length: RULE_LIMIT + 5 }, (_, i) => ({ ...rule(), id: `rule${String(i).padStart(3, "0")}` }));
  assert.equal(sanitizeRules(many).length, RULE_LIMIT);
  assert.equal(sanitizeRules([rule(), rule()]).length, 1);
  assert.deepEqual(sanitizeRules("nope"), []);
});

test("checked: bad conditions, too many, script in a name — refused", () => {
  assert.equal(rule({ groups: [] }), null);
  assert.equal(rule({ groups: [[{ kind: "price", coin: "<b>", source: "mark", op: "above", value: 1 }]] }), null);
  assert.equal(rule({ groups: [[{ kind: "price", coin: "BTC", source: "mark", op: "sideways", value: 1 }]] }), null);
  assert.equal(rule({ groups: [[{ kind: "eval", code: "1" }]] }), null);
  assert.equal(rule({ groups: [[1, 2, 3, 4, 5].map(() => ({ kind: "fundingDue", minutes: 5 }))] }), null);
  assert.equal(rule({ quiet: { from: 60, to: 60, zone: "Europe/Kyiv" } }).quiet, null);
  assert.equal(rule({ quiet: { from: 60, to: 120, zone: "Not/AZone" } }).quiet, null);
  assert.deepEqual(rule({ quiet: { from: 1380, to: 420, zone: "Europe/Kyiv" } }).quiet, { from: 1380, to: 420, zone: "Europe/Kyiv" });
  assert.equal(rule({ ticket: { side: "long", type: "market", size: 100 } }).ticket.size, undefined);
});

test("the book: imbalance and the largest level, over the first levels", () => {
  const book = { bids: [{ price: 100, size: 3, orders: 1 }], asks: [{ price: 101, size: 1, orders: 1 }], at: T0 };
  assert.ok(Math.abs(bookImbalance(book) - 300 / 401) < 1e-12);
  assert.equal(bookWall(book, "bid"), 300);
  assert.equal(bookWall(book, "ask"), 101);
  assert.equal(bookWall(book, "any"), 300);
  assert.equal(bookImbalance({ bids: [], asks: [] }), null);
  const r = rule({ groups: [[{ kind: "imbalance", coin: "BTC", op: "above", value: 0.7 }]] });
  let state = stepRule(r, FRESH_STATE, world({ book: { bids: [{ price: 100, size: 1, orders: 1 }], asks: [{ price: 101, size: 1, orders: 1 }], at: T0 } })).state;
  assert.equal(stepRule(r, state, world({ now: T0 + 1000, book: { ...book, at: T0 + 1000 } })).fire, true);
  /* A book older than its limit is not known. */
  assert.equal(reading(r.groups[0][0], world({ now: T0 + BOOK_FRESH_MS + 1, book }), null), null);
});

test("positions: P&L, return and distance to liquidation; no position is known and false", () => {
  const account = { positions: [{ coin: "BTC", size: 0.1, pnl: -600, roe: -0.3, liquidation: 85 }], accountValue: 1000, maintenance: 600, free: 50, at: T0 };
  const pnl = { kind: "position", coin: "BTC", metric: "pnl", op: "below", value: -500 };
  assert.equal(reading(pnl, world({ account }), OWNER), -600);
  const liq = { kind: "position", coin: null, metric: "liqDistance", op: "below", value: 0.1 };
  assert.ok(Math.abs(reading(liq, world({ account, mark: 90 }), OWNER) - 5 / 90) < 1e-12);
  assert.equal(liquidationDistance({ coin: "BTC", size: 1, pnl: 0, roe: 0, liquidation: null }, 90), Number.POSITIVE_INFINITY);
  const none = { ...account, positions: [] };
  assert.ok(Number.isNaN(reading(pnl, world({ account: none }), OWNER)));
  const r = rule({ account: OWNER, groups: [[pnl]] });
  let state = stepRule(r, FRESH_STATE, world({ account: none })).state;
  assert.equal(state.armed, true);
  assert.equal(stepRule(r, state, world({ now: T0 + 1000, account: { ...account, at: T0 + 1000 } })).fire, true);
  /* Margin: maintenance against the account's value; an account read too long ago is not known. */
  assert.equal(reading({ kind: "margin", metric: "ratio", op: "above", value: 0.5 }, world({ account }), OWNER), 0.6);
  assert.equal(reading({ kind: "margin", metric: "free", op: "below", value: 100 }, world({ now: T0 + ACCOUNT_FRESH_MS + 1, account }), OWNER), null);
});

test("funding due: minutes to the next full hour", () => {
  assert.equal(minutesToFunding(T0 + 50 * 60_000), 10);
  const r = rule({ groups: [[{ kind: "fundingDue", minutes: 10 }]] });
  let state = stepRule(r, FRESH_STATE, world({ now: T0 + 49 * 60_000 })).state;
  assert.equal(stepRule(r, state, world({ now: T0 + 50 * 60_000 })).fire, true);
});

test("quiet hours, through midnight, in the person's zone", () => {
  const quiet = { from: 23 * 60, to: 7 * 60, zone: "Europe/Kyiv" };
  /* 12:00 UTC is 15:00 in Kyiv in October. */
  assert.equal(inQuiet(quiet, T0), false);
  assert.equal(inQuiet(quiet, Date.UTC(2026, 9, 16, 21, 30)), true);
  assert.equal(inQuiet(quiet, Date.UTC(2026, 9, 17, 3, 59)), true);
  assert.equal(inQuiet(quiet, Date.UTC(2026, 9, 17, 4, 0)), false);
  assert.equal(inQuiet(null, T0), false);
});

test("one stream per market, one read per address, whatever the number of rules", () => {
  const rules = [
    rule({ id: "aaaa1" }),
    rule({ id: "aaaa2", groups: [[{ kind: "basis", coin: "BTC", op: "above", value: 0.001 }]] }),
    rule({ id: "aaaa3", groups: [[{ kind: "wall", coin: "ETH", side: "any", value: 1e6 }]] }),
    rule({ id: "aaaa4", account: OWNER, groups: [[{ kind: "position", coin: "SOL", metric: "liqDistance", op: "below", value: 0.05 }]] }),
    rule({ id: "aaaa5", account: OWNER, groups: [[{ kind: "order", coin: null, event: "filled" }]] }),
    rule({ id: "aaaa6", on: false, groups: [[{ kind: "price", coin: "DOGE", source: "mark", op: "above", value: 1 }]] }),
  ];
  const needs = ruleNeeds(rules, T0);
  assert.deepEqual([...needs.markets].sort(), ["BTC", "SOL"]);
  assert.deepEqual([...needs.books], ["ETH"]);
  assert.deepEqual([...needs.accounts], [OWNER]);
  assert.deepEqual([...needs.orders], [OWNER]);
});

test("a fired rule fills the ticket — side, kind, the price it was about — and nothing is sent", () => {
  const r = rule({ ticket: { side: "short", type: "limit" } });
  assert.equal(ruleCoin(r), "BTC");
  assert.deepEqual(ticketFrom(r), { coin: "BTC", side: "short", type: "limit", price: 100 });
  /* Two price lines: which one crossed is not said, so the price is the market's at the press. */
  assert.equal(ticketFrom(rule({ ticket: { side: "long", type: "limit" }, groups: [[{ kind: "price", coin: "BTC", source: "mark", op: "above", value: 100 }], [{ kind: "price", coin: "BTC", source: "mark", op: "below", value: 80 }]] })).price, null);
  /* A limit with no price line of its own: the price is the market's at the press, never one from when it fired. */
  assert.equal(ticketFrom(rule({ ticket: { side: "long", type: "limit" }, groups: [[{ kind: "funding", coin: "ETH", op: "above", value: 0.0001, unit: "hour" }]] })).price, null);
  assert.deepEqual(ticketFrom(rule({ ticket: { side: "long", type: "market" } })), { coin: "BTC", side: "long", type: "market", price: null });
  assert.equal(ticketFrom(rule()), null);
});

test("a link from Telegram opens the market with the ticket filled; nothing else in it counts", () => {
  const fill = { coin: "BTC", side: "short", type: "limit", price: 80123.5 };
  const link = ticketLink("https://rxn.gg", "BTC", fill);
  assert.equal(link, "https://rxn.gg/?market=BTC&side=short&order=limit&price=80123.5");
  assert.deepEqual(ticketFromLink(Object.fromEntries(new URL(link).searchParams)), fill);
  assert.equal(ticketLink("https://rxn.gg", "ETH", null), "https://rxn.gg/?market=ETH");
  assert.equal(ticketFromLink({ market: "BTC", side: "long" }), null);
  assert.equal(ticketFromLink({ market: "<x>", side: "long", order: "market" }), null);
  assert.deepEqual(ticketFromLink({ market: "BTC", side: "long", order: "market", price: "5" }), { coin: "BTC", side: "long", type: "market", price: null });
  assert.equal(ticketFromLink({ market: "BTC", side: "long", order: "limit", price: "1e9" }).price, null);
  /* A tiny price is written out in full and reads back. */
  const tiny = ticketLink("https://rxn.gg", "PEPE", { coin: "PEPE", side: "long", type: "limit", price: 0.0000001234 });
  assert.equal(ticketFromLink(Object.fromEntries(new URL(tiny).searchParams)).price, 0.0000001234);
});

test("keys tell firings apart", () => {
  const r = rule();
  assert.notEqual(firingKey(r, T0), firingKey({ ...r, version: 2 }, T0));
});

test("the funding «tell me when» of before becomes a rule that fires once", () => {
  const legacy = { id: "abcd12", coin: "ETH", metric: "funding", op: "below", value: -0.00001, unit: "8h", createdAt: T0 };
  const r = fromFundingAlert(legacy, "uk");
  assert.equal(r.repeat, false);
  assert.deepEqual(r.groups, [[{ kind: "funding", coin: "ETH", op: "below", value: -0.00001, unit: "8h" }]]);
  assert.equal(r.channels.browser, true);
});

test("order statuses become happenings once each; the past is not news", () => {
  const seen = new Set();
  const left = new Map();
  const row = (oid, status, sz, at, origSz = "1") => ({ order: { coin: "BTC", oid, sz, origSz, timestamp: at - 10 }, status, statusTimestamp: at });
  assert.deepEqual(
    happeningsFrom([row(1, "filled", "0", T0), row(2, "perpMarginRejected", "1", T0), row(3, "reduceOnlyCanceled", "1", T0), row(4, "triggered", "1", T0), row(5, "filled", "0", T0 - 60_000)], T0 - 1000, seen, left).map((h) => h.event),
    ["filled", "rejected", "canceled", "triggered"],
  );
  /* Read again: nothing new. */
  assert.equal(happeningsFrom([row(1, "filled", "0", T0)], T0 - 1000, seen, left).length, 0);
  /* Partly filled: an open order with less left than before, said once per size. */
  assert.equal(happeningsFrom([row(9, "open", "1", T0)], T0 - 1000, seen, left).length, 0);
  assert.deepEqual(happeningsFrom([row(9, "open", "0.4", T0 + 1)], T0 - 1000, seen, left).map((h) => h.id), ["9:partial:0.4"]);
  assert.equal(happeningsFrom([row(9, "open", "0.4", T0 + 2)], T0 - 1000, seen, left).length, 0);
  assert.equal(happeningsFrom("junk", T0, seen, left).length, 0);
});

test("words: the same rule in English and Ukrainian; outside, the person's sums are «your line»", () => {
  const r = rule({
    account: OWNER,
    groups: [
      [
        { kind: "price", coin: "BTC", source: "mark", op: "above", value: 80000 },
        { kind: "funding", coin: "BTC", op: "above", value: 0.0001 / 8, unit: "8h" },
      ],
      [{ kind: "position", coin: "BTC", metric: "pnl", op: "below", value: -500 }],
    ],
  });
  assert.equal(ruleWords(r, "en"), "(BTC mark price above 80,000 and BTC funding above +0.0100% per 8 h) or BTC position P&L below −$500");
  assert.match(ruleWords(r, "uk"), /^\(BTC: марк-ціна вище 80\s000 і BTC: фандинг вище \+0,0100\s?% за 8 год\) або BTC: позиція — PnL нижче −\$500$/);
  assert.match(ruleWords(r, "en", true), /P&L below your line$/);
  assert.equal(conditionWords({ kind: "margin", metric: "free", op: "below", value: 100 }, "uk", true), "вільна маржа нижче вашої межі");
  /* The browser's notification: the market in the title, no sum and no address of the person's. */
  const outside = ruleWords(r, "en", true);
  assert.ok(!outside.includes("500") && !outside.includes(OWNER));
  assert.equal(alertTitle("BTC"), "RXN · BTC");
  assert.equal(alertTitle(null), "RXN");
});

test("a move over minutes: up or down past its size fires once per crossing; marks that do not reach back are not known", () => {
  const up = rule({ groups: [[{ kind: "move", coin: "BTC", minutes: 15, op: "above", value: 0.02 }]], hysteresis: 0.1 });
  assert.ok(up);
  assert.equal(up.groups[0][0].minutes, 15);
  const steps = (moves) => {
    let state = FRESH_STATE;
    const fired = [];
    moves.forEach((move, i) => {
      const w = { ...world({ now: T0 + i * 60_000 }), moved: (coin, minutes) => (coin === "BTC" && minutes === 15 ? move : null) };
      const step = stepRule(up, state, w);
      state = step.state;
      if (step.fire) fired.push(i);
    });
    return fired;
  };
  /* Slack 10 % of 2 %: back under 1.8 % arms it again. */
  assert.deepEqual(steps([0.001, 0.025, 0.019, 0.03, 0.01, 0.021]), [1, 5]);
  /* Not known (the marks do not reach back 15 min): nothing fires, nothing arms. */
  assert.deepEqual(steps([null, 0.03, null, 0.03]), []);
  /* A world that keeps no marks: never known. */
  assert.equal(reading(up.groups[0][0], world(), null), null);

  const down = rule({ groups: [[{ kind: "move", coin: "BTC", minutes: 5, op: "below", value: -0.03 }]] });
  assert.ok(down);
  assert.equal(conditionWords(down.groups[0][0], "en"), "BTC down 3% or more in 5 min");
  assert.equal(conditionWords(up.groups[0][0], "uk"), "BTC: зріс на 2% і більше за 15 хв");
  assert.deepEqual([...ruleNeeds([up], T0).markets], ["BTC"]);
});

test("a move is checked: a rise is «above» a positive size, a fall «below» a negative one, an hour at most", () => {
  const move = (over) => sanitizeRule({ ...rule(), groups: [[{ kind: "move", coin: "BTC", minutes: 15, op: "above", value: 0.02, ...over }]] });
  assert.equal(move({ value: -0.02 }), null, "«up» by a fall");
  assert.equal(move({ op: "below", value: 0.02 }), null, "«down» by a rise");
  assert.equal(move({ minutes: 61 }), null);
  assert.equal(move({ minutes: 2.5 }), null);
  assert.equal(move({ value: 0.9 }), null);
  assert.ok(move({ minutes: 1, value: 0.001 }));
});
