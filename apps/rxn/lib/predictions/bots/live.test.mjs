import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { claimLive, emptyLive, LIVE_FEE_BIPS_DEFAULT, LIVE_STORE_KEY, liveCents, liveCommitted, liveView, lookLive, orderedLive, quotedLive, readLive, recoverLive, startLive, stopLive } from "./live.ts";
import { fillOf, LIVE_GATE_MISSES, liveLoop } from "./live-loop.ts";
import { holdEvent, liveForm } from "./form.ts";
import { accountOf, appModeOf, balanceOf, executionOf, lookOf, orderAnswerOf, quoteOf, timedCall, wordsOf } from "./wire.ts";
import { predictBotsLiveOn, predictBotsSwitchOf } from "./switch.ts";

/**
 * The live ladder on recorded answers of RXN's AGG routes (`fixtures/agg-answers.json`, in the routes' own
 * shapes): every guard — the highest price, the sum, the time, the market's end, a price not read — and two tabs that
 * never send one rung twice.
 */

const A = JSON.parse(readFileSync(new URL("./fixtures/agg-answers.json", import.meta.url), "utf8"));
const T0 = Date.parse("2026-11-20T12:00:00.000Z");
const WALLET = "0x00000000000000000000000000000000000000aa";
const FED = { label: "Fed cuts rates in December?", yes: { label: "Yes", outcome: "oc-fed-yes" }, no: { label: "No", outcome: "oc-fed-no" } };
const START = { id: "run-1", event: "agg:ev-fed-dec", title: "Fed cuts rates in December?", market: FED, pick: "yes", closesAt: Date.parse("2026-12-10T19:00:00.000Z"), limits: { budgetUsd: 50, maxPrice: 0.6, endsAt: T0 + 60 * 60_000 }, maxOrderUsd: 25, feeBips: 50, wallet: WALLET, now: T0 };
const started = () => startLive(START).run;
const clone = (v) => JSON.parse(JSON.stringify(v));
/** The event read with the outcome's ask, its market's state and the time it was read. */
const eventAt = (ask, now, status = "open", winner = null) => {
  const body = clone(A.event);
  const m = body.item.event.markets[0];
  m.status = status;
  m.outcomes[0].price.buy = ask;
  if (winner) m.outcomes[winner === "yes" ? 0 : 1].winner = true;
  body.readAt = new Date(now).toISOString();
  return body;
};
const read = (ask, now, status, winner) => lookOf(eventAt(ask, now, status, winner), "oc-fed-yes", "yes");
/** A live quote as the route answers it, read as the run reads it. */
const q = (body) => {
  const a = quoteOf(body);
  assert.equal(a.kind, "quote");
  return a.quote;
};
/** The order route's answer while AGG's mode could not be read, as it sends it (`agg/routes.ts` `order`): a 503 that sent nothing. */
const UNSENT = { status: 503, body: { error: { code: "PROVIDER_UNAVAILABLE", message: "Could not read whether AGG runs on real money or on paper. Nothing was sent; try again in a moment.", nothingSent: true, reason: "busy", why: "mode-unknown" } } };
/** The order route's answer to AGG's own plain refusal of the fill (`agg/routes.ts` `order`): sent nothing, by its reason. */
const AGG_SAID = (reason, code, status) => ({ status, body: { error: { code, message: "Nothing was sent.", nothingSent: true, reason } } });
const QUOTE = (over = {}) => ({ quoteId: "q-x", outcomeId: "oc-fed-yes", price: 0.5, totalUsd: 10, shares: 20, feesUsd: 0.05, ...over });

test("the record's key is under a prefix the Cookie Policy names; the fee default is the routes' own", async () => {
  assert.match(LIVE_STORE_KEY, /^rxn\.predictions\./);
  /* The routes' own default, where this tree holds AGG's server code (the open copy does not). */
  const ticket = new URL("../agg/ticket.ts", import.meta.url);
  if (existsSync(ticket)) assert.equal(LIVE_FEE_BIPS_DEFAULT, (await import(ticket.href)).FEE_BIPS_DEFAULT);
  else assert.equal(LIVE_FEE_BIPS_DEFAULT, 50);
});

test("the switch: on only when its word says on", () => {
  assert.equal(predictBotsLiveOn({}), false);
  assert.equal(predictBotsLiveOn({ RXN_PREDICT_BOTS_LIVE: "on" }), true);
  assert.equal(predictBotsLiveOn({ RXN_PREDICT_BOTS_LIVE: " TRUE " }), true);
  assert.equal(predictBotsSwitchOf("maybe"), null);
  assert.equal(predictBotsLiveOn({ RXN_PREDICT_BOTS_LIVE: "maybe" }), false, "a word that is neither reads as off");
});

test("the routes' answers, read defensively: only a live quote for the outcome, with no error and balance enough, can become an order", () => {
  const look = lookOf(A.event, "oc-fed-yes", "yes");
  assert.equal(look.kind, "read");
  assert.equal(look.ask, 0.62);
  assert.equal(look.status, "open");
  assert.equal(lookOf(A.event, "oc-fed-no", "no").ask, 0.4);
  assert.equal(lookOf(A.event, "nope", "yes").kind, "error", "the outcome not in the answer: no look");
  assert.equal(lookOf(A.event, "oc-fed-no", "yes").kind, "error", "the outcome is not on the side picked: no look");
  assert.equal(lookOf({}, "oc-fed-yes", "yes").kind, "error");
  assert.deepEqual(quoteOf(A.quote), { kind: "quote", quote: { quoteId: "q-0001", outcomeId: "oc-fed-yes", price: 0.57, totalUsd: 10, shares: 17.36, feesUsd: 0.05 } });
  assert.deepEqual(quoteOf(A.quoteShort), { kind: "short", words: null }, "short of balance: said, not sent");
  assert.deepEqual(quoteOf(A.quotePaper), { kind: "none", words: null, reason: "session" }, "a paper quote before sign-in: not sent");
  assert.deepEqual(quoteOf(A.quoteNoRoute), { kind: "none", words: "No venue fills this outcome right now.", reason: "market" }, "the route's own words, and the reason the page says");
  assert.equal(quoteOf(null).reason, "busy", "no answer at all");
  assert.equal(quoteOf({ error: { code: "RATE_LIMITED", message: "x" } }).reason, "busy");
  assert.equal(quoteOf({ error: { code: "SESSION_EXPIRED", message: "x" } }).reason, "session");
  assert.equal(quoteOf({ ...A.quote, ticket: { ...A.quote.ticket, error: "No liquidity" } }).reason, "market", "AGG's error on the ticket: the market");
  assert.equal(wordsOf(A.refused), "One order spends at most $25 here for now.");
  assert.deepEqual(executionOf(A.filled), { terminal: true, state: "filled", error: null, shares: 17.36, filledUsd: 9.95, someFilled: true, partial: false });
  assert.equal(executionOf(A.pending).terminal, false);
});

test("AGG's mode from status: live is real money; paper, or no word, is not — and the balance from the account", () => {
  assert.equal(appModeOf(A.statusLive), "live");
  assert.equal(appModeOf(A.statusPaper), "paper");
  assert.equal(appModeOf(A.statusNoMode), "unknown", "no field: unknown");
  assert.equal(appModeOf({ appMode: "LIVE" }), "unknown", "only the word itself");
  assert.deepEqual(accountOf(A.statusLive), { wallet: WALLET, mode: "live" });
  assert.deepEqual(accountOf({ ...A.statusLive, trading: false }), { wallet: null, mode: "live" }, "trading closed: no wallet to buy for");
  assert.equal(balanceOf(A.account), 120);
  assert.equal(balanceOf(A.accountEmpty), 0);
  assert.equal(balanceOf({}), null);
});

test("an answer to an order, in three groups: taken; sent nothing — with its reason and what comes next; unknown — everything else", () => {
  assert.deepEqual(orderAnswerOf(200, A.accepted), { kind: "accepted" });
  assert.deepEqual(orderAnswerOf(A.refusedStatus, A.refused), { kind: "notSent", code: "ORDER_REFUSED", reason: "limit", next: "stop", words: "One order spends at most $25 here for now." });
  const expired = orderAnswerOf(A.expired.status, A.expired.body);
  assert.deepEqual([expired.kind, expired.code, expired.reason, expired.next], ["notSent", "QUOTE_EXPIRED", "price", "again"]);
  /* The route marks a refusal that sent nothing: «not bought», whatever the status — a 503 included. */
  assert.deepEqual(orderAnswerOf(UNSENT.status, UNSENT.body), { kind: "notSent", code: "PROVIDER_UNAVAILABLE", reason: "busy", next: "again", words: UNSENT.body.error.message });
  const short = AGG_SAID("balance", "ORDER_REFUSED", 422);
  assert.equal(orderAnswerOf(short.status, short.body).next, "short", "a balance short: waits for money");
  const ended = AGG_SAID("session", "SESSION_EXPIRED", 401);
  assert.equal(orderAnswerOf(ended.status, ended.body).next, "stop");
  /* An older route says no reason: the code says it. */
  const old = orderAnswerOf(409, { error: { code: "QUOTE_EXPIRED", message: "x", nothingSent: true } });
  assert.deepEqual([old.reason, old.next], ["price", "again"], "a price that ran out: asked again");
  assert.equal(orderAnswerOf(403, { error: { code: "FUNDING_OFF", message: "x", nothingSent: true, reason: "nonsense" } }).reason, "closed", "a reason it does not know: by the code");
  /* Unknown: the order may be in. */
  assert.deepEqual(orderAnswerOf(A.unavailable.status, A.unavailable.body), { kind: "unknown", words: "AGG did not answer in time." });
  assert.equal(orderAnswerOf(504, null).kind, "unknown", "a gateway timeout");
  assert.equal(orderAnswerOf(500, "<html>").kind, "unknown", "a page of the host's own");
  assert.equal(orderAnswerOf(200, null).kind, "unknown", "a body it cannot read");
  assert.equal(orderAnswerOf(422, { error: { code: "SOMETHING_NEW" } }).kind, "unknown", "a code it does not know");
  assert.equal(orderAnswerOf(422, { error: { code: "ORDER_REFUSED", message: "x" } }).kind, "unknown", "a refusal not marked as sent nothing");
  assert.equal(orderAnswerOf(503, { error: { code: "PROVIDER_UNAVAILABLE", message: "x", nothingSent: false } }).kind, "unknown", "only the word itself");
  assert.equal(orderAnswerOf(200, { error: { code: "PROVIDER_UNAVAILABLE", nothingSent: true } }).kind, "unknown", "a success status with no order taken is not a refusal");
  assert.equal(orderAnswerOf(503, { error: { nothingSent: true } }).kind, "unknown", "no code: not a refusal it can read");
});

test("the start: the limits make the rungs; the end is never after the event's; refused where they cannot", () => {
  const run = started();
  assert.deepEqual(run.rungs.map((r) => [r.price, r.usd]), [[0.58, 10], [0.56, 10], [0.54, 10], [0.52, 10], [0.5, 10]]);
  assert.deepEqual([run.market, run.pick, run.outcome, run.side], ["Fed cuts rates in December?", "yes", "oc-fed-yes", "Yes"]);
  assert.equal(startLive({ ...START, limits: { ...START.limits, budgetUsd: 10.559 } }).run.limits.budgetUsd, 10.55, "a third place is never a limit");
  assert.equal(liveCents(10.555), 10.55);
  assert.equal(startLive({ ...START, limits: { ...START.limits, budgetUsd: 0.5 } }).problem, "BUDGET");
  assert.equal(startLive({ ...START, limits: { ...START.limits, maxPrice: 1 } }).problem, "PRICE");
  assert.equal(startLive({ ...START, limits: { ...START.limits, endsAt: T0 + 60_000 } }).problem, "ENDS", "under five minutes");
  assert.equal(startLive({ ...START, closesAt: T0 + 2 * 60_000 }).problem, "ENDS", "the event is due before the end asked for");
  assert.equal(startLive({ ...START, event: "o123" }).problem, "NO_EVENT", "live runs only on AGG events");
  assert.equal(startLive({ ...START, closesAt: T0 + 30 * 60_000 }).run.limits.endsAt, T0 + 30 * 60_000);
});

test("guard: never dearer than the highest price — a rung waits for the ask; a quote over the limit is not sent", () => {
  let run = started();
  let step = lookLive(run, read(0.62, T0), T0);
  assert.equal(step.next, null, "62¢ is over every rung");
  step = lookLive(run, read(0.58, T0), T0);
  assert.deepEqual(step.next, { i: 0, spendUsd: 10 });
  run = claimLive(step.run, 0, "tab-a", T0, 10);
  /* The book was thin: the route prices the $10 at 59¢ — with its 2% slip cap, over 60¢. */
  const over = quotedLive(run, 0, QUOTE({ price: 0.59, shares: 16.9 }), T0);
  assert.equal(over.send, false);
  assert.equal(over.run.rungs[0].state, "waiting", "the rung waits for the market again");
  assert.equal(over.run.refused.why, "PRICE");
  assert.equal(lookLive(over.run, read(0.58, T0 + 5_000), T0 + 5_000).next, null, "the route is not asked again at once");
  assert.deepEqual(lookLive(over.run, read(0.58, T0 + 30_000), T0 + 30_000).next, { i: 0, spendUsd: 10 }, "30 s later it is");
  const fine = quotedLive(run, 0, q(A.quote), T0);
  assert.equal(fine.send, true);
  assert.equal(fine.run.rungs[0].quoteId, "q-0001", "the quote's id is kept before the order goes");
});

test("guard: never over the sum — what is out and spent counts; a quote for more than is left is passed over", () => {
  let run = started();
  for (const i of [0, 1, 2, 3]) {
    run = claimLive(run, i, "tab-a", T0, 10);
    run = quotedLive(run, i, QUOTE({ quoteId: `q-${i}` }), T0).run;
    run = orderedLive(run, i, "filled");
  }
  assert.equal(liveCommitted(run), 40);
  run = claimLive(run, 4, "tab-a", T0, 10);
  const greedy = quotedLive(run, 4, QUOTE({ quoteId: "q-4", totalUsd: 10.01 }), T0);
  assert.equal(greedy.send, false);
  assert.equal(greedy.run.rungs[4].state, "failed");
  assert.equal(greedy.run.refused.why, "BUDGET");
  const after = lookLive(greedy.run, read(0.4, T0), T0);
  assert.equal(after.run.stopped.why, "budget", "nothing left to buy: the run stops and says so");
  assert.ok(liveCommitted(after.run) <= 50);
});

test("guard: stops at its end, at the market's end, and when the price cannot be read — or was read too long ago", () => {
  const run = started();
  assert.equal(lookLive(run, read(0.5, T0 + 60 * 60_000), T0 + 60 * 60_000).run.stopped.why, "deadline");
  assert.equal(lookLive(run, read(0.5, T0, "resolved"), T0).run.stopped.why, "settled");
  assert.equal(lookLive(run, read(0.5, T0, "closed"), T0).run.stopped.why, "settled");
  assert.equal(lookLive(run, read(0.5, T0, "open", "no"), T0).run.stopped.why, "settled", "a named winner is an end, whatever the state");
  assert.equal(lookLive(run, { kind: "error" }, T0).run.stopped.why, "price");
  assert.equal(lookLive(run, read(0.5, T0 - 61_000), T0).run.stopped.why, "price", "a price older than a minute");
  const stopped = lookLive(run, { kind: "error" }, T0).run;
  assert.ok(stopped.rungs.every((r) => r.state === "off"), "every rung off");
  assert.equal(lookLive(stopped, read(0.5, T0), T0).next, null, "a stopped run buys nothing again");
});

test("Stop: every rung not bought comes off; what was bought is said; an order out stays out", () => {
  let run = started();
  run = orderedLive(quotedLive(claimLive(run, 0, "t", T0, 10), 0, q(A.quote), T0).run, 0, "filled", { shares: 17.36 });
  run = quotedLive(claimLive(run, 1, "t", T0, 10), 1, { ...q(A.quote), quoteId: "q-2" }, T0).run;
  const stopped = stopLive(run, T0 + 1, "person");
  assert.deepEqual(stopped.rungs.map((r) => r.state), ["bought", "sending", "off", "off", "off"]);
  const view = liveView(stopped);
  assert.equal(view.shares, 17.36);
  assert.equal(view.spentUsd, 10);
  assert.equal(view.out, 1, "the order out is said, not hidden");
  assert.equal(view.off, 3);
  const done = liveView(orderedLive(stopped, 1, "partly", { shares: 8.9 }));
  assert.equal(done.shares, 26.26);
  assert.equal(done.sharesUpTo, true);
  assert.equal(done.phase, "stopped");
});

test("this browser's record: read back defensively — a damaged one, or one that spent more than its sum, is dropped", () => {
  const run = started();
  const kept = readLive(JSON.stringify({ v: 2, run, lease: null }));
  assert.deepEqual(kept.run, run);
  assert.deepEqual(readLive("{oops"), emptyLive());
  assert.equal(readLive(JSON.stringify({ v: 2, run: { ...run, limits: { ...run.limits, budgetUsd: 500 } } })).run, null, "rungs that are not its sum's");
  const greedy = { ...run, rungs: run.rungs.map((r) => ({ ...r, state: "bought", spentUsd: 20 })) };
  assert.equal(readLive(JSON.stringify({ v: 2, run: greedy })).run, null, "more spent than the sum");
  assert.equal(readLive(JSON.stringify({ v: 2, run: { ...run, event: "o12" } })).run, null);
  assert.equal(readLive(JSON.stringify({ v: 2, run: { ...run, market: "" } })).run, null, "a run with no market named is not one");
  assert.equal(readLive(JSON.stringify({ v: 1, run: { ...run, v: 1 } })).run, null, "a record of the first shape, which named no market, is dropped");
});

test("a page left mid-order: a rung with no quote waits again; one with a quote is asked after, never sent again", () => {
  let run = started();
  run = claimLive(run, 0, "gone", T0, 10);
  const a = recoverLive(run, T0 + 1_000, new Set(), true);
  assert.equal(a.run.rungs[0].state, "waiting");
  run = quotedLive(run, 0, q(A.quote), T0).run;
  const b = recoverLive(run, T0 + 1_000, new Set(), true);
  assert.deepEqual(b.ask, [{ i: 0, quoteId: "q-0001" }]);
  assert.equal(b.run.rungs[0].state, "sending");
  assert.deepEqual(recoverLive(run, T0 + 1_000, new Set(), false).ask, [], "without the lock: another page may still be on it");
  assert.equal(recoverLive(run, T0 + 91_000, new Set(), false).ask.length, 1, "out too long: left over");
});

/* ------------------------------------------------------------------ the loop on recorded answers */

/** A browser: one storage, one lock — shared by the tabs in it. */
function browser({ locks = true } = {}) {
  let stored = JSON.stringify(emptyLive());
  let queue = Promise.resolve();
  return {
    read: () => readLive(stored),
    write: (record) => (stored = JSON.stringify(record)),
    locks: locks
      ? {
          request(_name, hold) {
            const turn = queue.then(() => hold());
            queue = turn.then(
              () => undefined,
              () => undefined,
            );
            return turn;
          },
        }
      : undefined,
  };
}

/**
 * AGG as the routes answer it, for a market whose ask the test moves: every answer goes through the same readers the
 * page uses (`wire.ts`), from the recorded bodies — a 503 is a 503 with its body, a paper status is a status.
 */
function agg(market) {
  const log = { quotes: [], orders: [], status: [] };
  let n = 0;
  return {
    log,
    look: async (run) => {
      if (market.fail) return { kind: "error" };
      const body = market.event ? market.event() : eventAt(market.ask, market.readAt ?? market.now(), market.status ?? "open", market.winner ?? null);
      const look = lookOf(body, run.outcome, run.pick);
      return market.serverNow && look.kind === "read" ? { ...look, serverNow: market.serverNow() } : look;
    },
    quote: async (outcome, spendUsd) => {
      n += 1;
      if (market.short) return (log.quotes.push({ outcome, spendUsd, short: true }), quoteOf(A.quoteShort));
      if (market.noRoute) return (log.quotes.push({ outcome, spendUsd, none: true }), quoteOf(A.quoteNoRoute));
      const body = clone(A.quote);
      body.ticket.quoteId = `q-${n}`;
      body.ticket.outcomeId = market.quoteOutcome ?? outcome;
      body.ticket.price = market.quotePrice ?? market.ask;
      body.ticket.totalUsd = spendUsd;
      body.ticket.shares = Math.round(((spendUsd * 0.995) / body.ticket.price) * 100) / 100;
      body.ticket.details = [{ id: "contracts", label: "Shares", usd: Math.round(spendUsd * 0.995 * 100) / 100 }, { id: "rxn", label: "RXN fee 0.5%", usd: Math.round(spendUsd * 0.005 * 100) / 100 }];
      log.quotes.push({ quoteId: body.ticket.quoteId, outcome, spendUsd, price: body.ticket.price, shares: body.ticket.shares, allIn: spendUsd / body.ticket.shares });
      return quoteOf(body);
    },
    order: async (quoteId) => {
      log.orders.push(quoteId);
      if (market.beforeOrder) market.beforeOrder();
      if (market.answer) return orderAnswerOf(market.answer.status, market.answer.body);
      if (market.refuse) return orderAnswerOf(A.refusedStatus, A.refused);
      if (market.unavailable) return orderAnswerOf(A.unavailable.status, A.unavailable.body);
      if (market.unsent) return orderAnswerOf(UNSENT.status, UNSENT.body);
      if (market.expire) return orderAnswerOf(A.expired.status, A.expired.body);
      return orderAnswerOf(200, A.accepted);
    },
    status: async (quoteId) => {
      log.status.push(quoteId);
      if (market.pending) return executionOf(A.pending);
      if (market.fillOf) return executionOf(market.fillOf(log.quotes.find((x) => x.quoteId === quoteId)));
      return executionOf(market.fill ?? (market.partly ? A.partly : A.filled));
    },
  };
}

/** A tab of the page: its own loop over the shared browser, the switch and AGG's status as the test sets them. */
function page(b, venue, clock, tab, signed = { wallet: WALLET }, gate = { on: true, mode: "live" }) {
  const ticks = [];
  let held = b.read();
  const loop = liveLoop({
    get: () => held,
    stored: () => b.read(),
    put: (record, keep) => {
      held = record;
      if (keep) b.write(record);
    },
    look: venue.look,
    quote: venue.quote,
    order: venue.order,
    status: venue.status,
    account: async () => {
      if (gate.unread > 0) {
        gate.unread -= 1;
        return null;
      }
      return accountOf(gate.mode === "paper" ? { ...A.statusPaper, wallet: signed.wallet } : gate.mode === "unknown" ? { ...A.statusNoMode, wallet: signed.wallet } : { ...A.statusLive, wallet: signed.wallet });
    },
    switchOn: async () => gate.on,
    now: () => clock.t,
    every: (_ms, fn) => {
      ticks.push(fn);
      return () => ticks.splice(ticks.indexOf(fn), 1);
    },
    wait: async () => undefined,
    locks: () => b.locks,
    tab,
  });
  return { loop, tick: () => ticks.forEach((fn) => fn()), refresh: () => (held = b.read()) };
}

const flush = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((r) => setImmediate(r));
};

async function startOn(b, run = started()) {
  b.write({ v: 2, run });
}

test("a run on recorded answers: the ask comes down through the rungs, each bought once, never dearer than 60¢, never over $50", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.62, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  assert.equal(venue.log.orders.length, 0, "62¢: nothing bought");
  for (const ask of [0.58, 0.57, 0.55, 0.53, 0.52, 0.5, 0.49, 0.45]) {
    market.ask = ask;
    clock.t += 5_000;
    p.tick();
    await flush();
  }
  const run = b.read().run;
  assert.equal(venue.log.orders.length, 5, "five rungs, five orders");
  assert.ok(venue.log.quotes.every((x) => x.allIn * 1.02 <= 0.6 + 1e-9), "every quote within 60¢, fees in, with the slip cap");
  /* What the fills took: the venues' $9.95 and the quote's $0.05 a rung. */
  assert.equal(liveCommitted(run), 50);
  assert.equal(run.stopped.why, "budget");
  assert.equal(liveView(run).phase, "done");
});

test("the loop's guards: a quote over the limit is never ordered; a price not read, the end, the market's end, a sign-out, a refusal stop it", async () => {
  const cases = [
    ["price", (m) => (m.fail = true)],
    ["deadline", (m, c) => (c.t = T0 + 60 * 60_000)],
    ["settled", (m) => (m.status = "resolved")],
    ["price", (m, c) => (m.readAt = c.t - 120_000)],
  ];
  for (const [why, turn] of cases) {
    const clock = { t: T0 };
    const market = { ask: 0.62, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const p = page(b, venue, clock, "tab-a");
    p.loop.ensure();
    await flush();
    turn(market, clock);
    market.ask = 0.5;
    clock.t += 5_000;
    p.tick();
    await flush();
    assert.equal(b.read().run.stopped.why, why, why);
    assert.equal(venue.log.orders.length, 0, `${why}: nothing bought`);
  }
  {
    const clock = { t: T0 };
    const market = { ask: 0.55, quotePrice: 0.61, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const p = page(b, venue, clock, "tab-a");
    p.loop.ensure();
    await flush();
    assert.ok(venue.log.quotes.length >= 1);
    assert.equal(venue.log.orders.length, 0, "the route priced 61¢: no order");
    assert.equal(b.read().run.refused.why, "PRICE");
  }
  {
    const clock = { t: T0 };
    const market = { ask: 0.55, refuse: true, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const p = page(b, venue, clock, "tab-a");
    p.loop.ensure();
    await flush();
    const run = b.read().run;
    assert.equal(run.stopped.why, "refused");
    assert.equal(run.stopped.reason, "limit", "said by its reason, in the page's language");
    assert.equal(run.stopped.words, "One order spends at most $25 here for now.");
    assert.equal(run.rungs[0].state, "failed");
    assert.equal(liveCommitted(run), 0, "nothing counted spent");
  }
  {
    const clock = { t: T0 };
    const market = { ask: 0.55, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const p = page(b, venue, clock, "tab-a", { wallet: null });
    p.loop.ensure();
    await flush();
    assert.equal(b.read().run.stopped.why, "signedOut");
    assert.equal(venue.log.quotes.length, 0);
  }
});

test("two tabs, one lock: the second never looks while the first moves the run; closed, the first hands over and nothing is sent twice", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.62, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  const looks = { "tab-a": 0, "tab-b": 0 };
  const counted = (tab) => ({ ...venue, look: async (...args) => ((looks[tab] += 1), venue.look(...args)) });
  await startOn(b);
  const one = page(b, counted("tab-a"), clock, "tab-a");
  const two = page(b, counted("tab-b"), clock, "tab-b");
  assert.equal(one.loop.ensure(), true);
  assert.equal(two.loop.ensure(), true);
  await flush();
  for (const ask of [0.57, 0.55, 0.53]) {
    market.ask = ask;
    clock.t += 5_000;
    one.tick();
    two.tick();
    await flush();
  }
  assert.equal(looks["tab-b"], 0, "the second tab waits for the lock");
  assert.equal(venue.log.orders.length, 3, "58¢, 56¢ and 54¢ bought");
  /* The first tab is shut: its lock goes, the second takes the run where it stands. */
  one.loop.stop();
  await flush();
  for (const ask of [0.51, 0.49, 0.45]) {
    market.ask = ask;
    clock.t += 5_000;
    two.tick();
    await flush();
  }
  assert.ok(looks["tab-b"] > 0);
  assert.equal(venue.log.orders.length, 5);
  assert.equal(new Set(venue.log.orders).size, 5, "every order its own quote");
  assert.equal(b.read().run.rungs.filter((r) => r.state === "bought").length, 5);
});

test("a browser without locks cannot keep two tabs apart: the live run does not move there at all", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.5, now: () => clock.t };
  const b = browser({ locks: false });
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  assert.equal(p.loop.ensure(), false);
  await flush();
  assert.equal(venue.log.quotes.length + venue.log.orders.length, 0);
});

test("Stop pressed while a quote is asked for: that order is never sent", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.62, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  const slow = { ...venue, quote: async (...args) => {
    /* The person presses Stop while the route prices the rung. */
    const kept = b.read();
    b.write({ ...kept, run: stopLive(kept.run, clock.t, "person") });
    return venue.quote(...args);
  } };
  await startOn(b);
  const p = page(b, slow, clock, "tab-a");
  p.loop.ensure();
  market.ask = 0.55;
  clock.t += 5_000;
  p.tick();
  await flush();
  const run = b.read().run;
  assert.equal(venue.log.quotes.length, 1);
  assert.equal(venue.log.orders.length, 0);
  assert.equal(run.stopped.why, "person");
  assert.ok(run.rungs.every((r) => r.state === "off"));
});

test("a reload mid-order: the rung out is asked after, not sent again", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.62, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  let run = started();
  run = quotedLive(claimLive(run, 0, "old-page", T0, 10), 0, q(A.quote), T0).run;
  b.write({ v: 2, run });
  const p = page(b, venue, clock, "new-page");
  p.loop.ensure();
  await flush();
  assert.deepEqual(venue.log.orders, [], "never sent again");
  assert.deepEqual(venue.log.status.slice(0, 1), ["q-0001"], "asked after");
  assert.equal(b.read().run.rungs[0].state, "bought");
});

/* ------------------------------------------------------------------ what the person picked, the switch, AGG's mode, no quote, an unknown order */

/** The nomination: three markets, each a name with its own Yes and No. */
const NOM = A.eventMulti.item.event;
const marketOf = (slug) => {
  const m = NOM.markets.find((x) => x.id === `agg:mk-nom-${slug}`);
  return { label: m.title.replace(/^Will (.+) win the 2028 Democratic nomination\?$/, "$1"), yes: { label: m.outcomes[0].label, outcome: m.outcomes[0].id }, no: { label: m.outcomes[1].label, outcome: m.outcomes[1].id } };
};
const NOM_START = { ...START, id: "run-nom", event: NOM.id, title: NOM.title, market: marketOf("shapiro"), pick: "no", closesAt: Date.parse(NOM.closesAt), limits: { budgetUsd: 50, maxPrice: 0.9, endsAt: T0 + 60 * 60_000 } };
/** The nomination read at `now`, with one outcome's ask moved. */
const nomAt = (now, asks = {}) => {
  const body = clone(A.eventMulti);
  for (const m of body.item.event.markets) for (const o of m.outcomes) if (o.id in asks) o.price.buy = asks[o.id];
  body.readAt = new Date(now).toISOString();
  return body;
};

test("an event of many markets: no run starts without a market and a side picked; the run buys exactly the side of the market picked", () => {
  assert.equal(startLive({ ...NOM_START, market: null }).problem, "NO_MARKET", "no default market: the first name is never taken for the person");
  assert.equal(startLive({ ...NOM_START, pick: null }).problem, "NO_SIDE", "no default side");
  const run = startLive(NOM_START).run;
  assert.deepEqual([run.market, run.pick, run.side, run.outcome], ["Josh Shapiro", "no", "No", "oc-nom-shapiro-no"], "the name and the side are in what is signed; the outcome is taken from them");
  /* The look reads that side of that market — not the first market's Yes. */
  const look = lookOf(nomAt(T0), run.outcome, run.pick);
  assert.equal(look.ask, 0.83, "Shapiro No at 83¢; Newsom Yes is 32¢");
  assert.equal(lookOf(nomAt(T0), "oc-nom-shapiro-no", "yes").kind, "error", "the same outcome read as Yes: no look");
  /* A quote for any other outcome is never sent, and the run stops. */
  const claimed = claimLive(run, 0, "t", T0, 10);
  for (const other of ["oc-nom-newsom-yes", "oc-nom-shapiro-yes", "oc-nom-buttigieg-no"]) {
    const out = quotedLive(claimed, 0, QUOTE({ outcomeId: other, price: 0.8, shares: 12.4 }), T0);
    assert.equal(out.send, false, other);
    assert.equal(out.run.stopped.why, "mismatch", other);
  }
  assert.equal(quotedLive(claimed, 0, QUOTE({ outcomeId: "oc-nom-shapiro-no", price: 0.8, shares: 12.4 }), T0).send, true);
});

test("a run on the nomination, on recorded answers: every quote and every order is Shapiro No, never the first name's Yes", async () => {
  const clock = { t: T0 };
  const market = { now: () => clock.t, asks: { "oc-nom-shapiro-no": 0.9 } };
  market.event = () => nomAt(clock.t, market.asks);
  const b = browser();
  const venue = agg(market);
  await startOn(b, startLive(NOM_START).run);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  for (const ask of [0.88, 0.86, 0.84, 0.82, 0.8, 0.78, 0.76]) {
    market.asks["oc-nom-shapiro-no"] = ask;
    market.ask = ask;
    clock.t += 5_000;
    p.tick();
    await flush();
  }
  const run = b.read().run;
  assert.ok(venue.log.quotes.length >= 5);
  assert.deepEqual([...new Set(venue.log.quotes.map((x) => x.outcome))], ["oc-nom-shapiro-no"], "one outcome quoted, the one picked");
  assert.equal(venue.log.orders.length, 5);
  assert.equal(run.stopped.why, "budget");
  /* A route that answers for another outcome: nothing is ordered, the run stops and says so. */
  const clock2 = { t: T0 };
  const m2 = { now: () => clock2.t, ask: 0.8, quoteOutcome: "oc-nom-newsom-yes" };
  m2.event = () => nomAt(clock2.t, { "oc-nom-shapiro-no": 0.8 });
  const b2 = browser();
  const v2 = agg(m2);
  await startOn(b2, startLive(NOM_START).run);
  page(b2, v2, clock2, "tab-a").loop.ensure();
  await flush();
  assert.equal(v2.log.orders.length, 0);
  assert.equal(b2.read().run.stopped.why, "mismatch");
});

test("the switch turned off mid-run: the next look stops the run; off between the quote and the order, the order is never sent", async () => {
  {
    const clock = { t: T0 };
    const market = { ask: 0.58, now: () => clock.t };
    const gate = { on: true, mode: "live" };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const p = page(b, venue, clock, "tab-a", { wallet: WALLET }, gate);
    p.loop.ensure();
    await flush();
    assert.equal(venue.log.orders.length, 1, "58¢ bought");
    gate.on = false;
    for (const ask of [0.55, 0.5, 0.45]) {
      market.ask = ask;
      clock.t += 5_000;
      p.tick();
      await flush();
    }
    const run = b.read().run;
    assert.equal(venue.log.orders.length, 1, "nothing more after the switch went off");
    assert.equal(run.stopped.why, "switchOff");
    assert.deepEqual(run.rungs.map((r) => r.state), ["bought", "off", "off", "off", "off"], "what was bought stays, said");
    assert.equal(liveView(run).spentUsd, 10);
  }
  {
    const clock = { t: T0 };
    const gate = { on: true, mode: "live" };
    const market = { ask: 0.58, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    /* The switch goes off while the route prices the rung: the gate right before the order sees it. */
    const quoting = { ...venue, quote: async (...args) => ((gate.on = false), venue.quote(...args)) };
    await startOn(b);
    page(b, quoting, clock, "tab-a", { wallet: WALLET }, gate).loop.ensure();
    await flush();
    const run = b.read().run;
    assert.equal(venue.log.quotes.length, 1);
    assert.equal(venue.log.orders.length, 0, "never sent");
    assert.equal(run.stopped.why, "switchOff");
    assert.equal(run.rungs[0].state, "off");
  }
  {
    /* The switch could not be asked: nothing is bought this time, and nothing stops. */
    const clock = { t: T0 };
    const market = { ask: 0.58, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    page(b, venue, clock, "tab-a", { wallet: WALLET }, { on: null, mode: "live" }).loop.ensure();
    await flush();
    assert.equal(venue.log.quotes.length + venue.log.orders.length, 0);
    assert.equal(b.read().run.stopped, null);
  }
});

test("AGG in paper trading, or not saying: the run stops before any quote and says which", async () => {
  for (const [mode, why] of [["paper", "paper"], ["unknown", "modeUnknown"]]) {
    const clock = { t: T0 };
    const market = { ask: 0.55, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const p = page(b, venue, clock, "tab-a", { wallet: WALLET }, { on: true, mode });
    p.loop.ensure();
    await flush();
    /* Paper is a plain answer: at once. A mode not said may be AGG slow to answer: waited out a few looks, never bought through. */
    for (let n = 1; n < (mode === "unknown" ? LIVE_GATE_MISSES : 1); n += 1) {
      assert.equal(b.read().run.stopped, null, `${mode}: look ${n} waits`);
      clock.t += 5_000;
      p.tick();
      await flush();
    }
    assert.equal(b.read().run.stopped.why, why, mode);
    assert.equal(venue.log.quotes.length + venue.log.orders.length, 0, `${mode}: nothing quoted, nothing sent`);
  }
});

test("no balance: the rung waits with the reason kept, and the route is asked again after a pause that grows", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.55, short: true, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  let run = b.read().run;
  assert.equal(run.rungs[0].state, "waiting");
  assert.deepEqual([run.hold.why, run.hold.tries, run.hold.until - run.hold.at], ["short", 1, 10_000]);
  const asked = [];
  for (let s = 5; s <= 120; s += 5) {
    clock.t = T0 + s * 1000;
    p.tick();
    await flush();
    asked.push(venue.log.quotes.length);
  }
  run = b.read().run;
  assert.equal(venue.log.orders.length, 0, "nothing sent");
  /* Asked at 0 s, 10 s, 30 s, 70 s: 10, 20, 40 s apart — not every five seconds. */
  assert.equal(venue.log.quotes.length, 4);
  assert.equal(run.hold.tries, 4);
  assert.equal(run.hold.until - run.hold.at, 80_000);
  assert.equal(liveCommitted(run), 0, "a rung that was never quoted holds nothing");
  /* The balance comes in: the next ask after the pause buys. */
  market.short = false;
  clock.t = run.hold.until;
  p.tick();
  await flush();
  assert.equal(venue.log.orders.length, 1);
  assert.equal(b.read().run.hold, null);
  /* The route cannot price it: its own words are kept. */
  const clock2 = { t: T0 };
  const b2 = browser();
  const v2 = agg({ ask: 0.55, noRoute: true, now: () => clock2.t });
  await startOn(b2);
  page(b2, v2, clock2, "tab-a").loop.ensure();
  await flush();
  assert.deepEqual([b2.read().run.hold.why, b2.read().run.hold.words], ["route", "No venue fills this outcome right now."]);
});

test("a 503 that sent nothing (AGG's mode not read at the order): not bought — nothing counted spent, nothing asked after, no day «Unknown»; the rung is bought on a later look", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.58, unsent: true, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  let run = b.read().run;
  assert.equal(venue.log.orders.length, 1);
  assert.equal(venue.log.status.length, 0, "no status asked: the route said nothing was sent");
  assert.equal(run.rungs[0].state, "waiting", "not «unknown», not «failed»: the rung waits");
  assert.equal(run.rungs[0].quoteId, null);
  assert.equal(liveCommitted(run), 0, "nothing counted spent");
  assert.equal(liveView(run, clock.t).spentUsd, 0);
  assert.equal(liveView(run, clock.t).unknown, 0, "no order to ask after for a day");
  assert.equal(run.stopped, null, "the run goes on");
  assert.deepEqual([run.hold.why, run.hold.reason, run.hold.words], ["route", "busy", UNSENT.body.error.message]);
  /* Before the pause is over the route is not asked again. */
  p.tick();
  await flush();
  assert.equal(venue.log.orders.length, 1);
  /* AGG's mode reads again: on the next due look the rung is bought once, on a new quote. */
  market.unsent = false;
  clock.t = b.read().run.hold.until;
  p.tick();
  await flush();
  run = b.read().run;
  assert.equal(venue.log.orders.length, 2);
  assert.notEqual(venue.log.orders[0], venue.log.orders[1], "a new quote, never the old one again");
  assert.equal(run.rungs[0].state, "bought");
  assert.equal(liveView(run, clock.t).unknown, 0);
});

test("a 503 on the order: asked after by its quote id, counted whole as spent until known — never «not filled», never sent again", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.58, unavailable: true, pending: true, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  let run = b.read().run;
  assert.equal(venue.log.orders.length, 1);
  assert.ok(venue.log.status.length >= 1 && venue.log.status.every((id) => id === venue.log.orders[0]), "asked after by its quote's id");
  assert.equal(run.rungs[0].state, "unknown", "not «Not filled»");
  assert.equal(liveCommitted(run), 10.2, "counted whole, at its worst fill: the sum holds it with the route's slip");
  assert.equal(liveView(run, clock.t).spentUsd, 10, "said as what was asked");
  assert.equal(liveView(run, clock.t).unknown, 1);
  /* Stopped meanwhile: the board says it is still checking. */
  b.write({ v: 2, run: stopLive(run, clock.t, "person") });
  assert.equal(liveView(b.read().run, clock.t).phase, "checking");
  /* AGG answers later: it filled. The rung is bought with the fill's figures; the order was never sent again. */
  market.pending = false;
  market.fill = A.filledCheaper;
  clock.t = b.read().run.rungs[0].nextCheck;
  p.tick();
  await flush();
  run = b.read().run;
  assert.equal(venue.log.orders.length, 1, "sent once");
  assert.equal(run.rungs[0].state, "bought");
  assert.equal(run.rungs[0].spentUsd, 9.85, "the venues' $9.80 and the quote's $0.05 — from the fill, not the quote's $10");
  assert.equal(liveView(run, clock.t).phase, "stopped");
});

test("a refusal that is the route's own stops the run; a quote that ran out waits for a new one", async () => {
  const clock = { t: T0 };
  const market = { ask: 0.58, expire: true, now: () => clock.t };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  page(b, venue, clock, "tab-a").loop.ensure();
  await flush();
  const run = b.read().run;
  assert.equal(run.stopped, null);
  assert.equal(run.rungs[0].state, "waiting");
  assert.equal(run.hold.words, "The price moved on; quote again.");
  assert.equal(run.hold.reason, "price");
  assert.equal(liveCommitted(run), 0);
});

test("AGG's own refusals of the fill, as the route words them: the money is free again; waiting, or stopping, by the reason", async () => {
  const go = async (answer) => {
    const clock = { t: T0 };
    const market = { ask: 0.58, answer, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    page(b, venue, clock, "tab-a").loop.ensure();
    await flush();
    return { run: b.read().run, venue };
  };
  /* The balance short at the fill: the rung waits for money, as a quote short of it does. */
  let { run, venue } = await go(AGG_SAID("balance", "ORDER_REFUSED", 422));
  assert.equal(venue.log.status.length, 0, "nothing to ask after");
  assert.deepEqual([run.stopped, run.rungs[0].state, run.hold.why, run.hold.reason], [null, "waiting", "short", "balance"]);
  assert.equal(liveCommitted(run), 0);
  /* The market would not take it this moment: waits, and asks again after the pause. */
  ({ run } = await go(AGG_SAID("market", "QUOTE_UNAVAILABLE", 422)));
  assert.deepEqual([run.stopped, run.hold.why, run.hold.reason, liveCommitted(run)], [null, "route", "market", 0]);
  /* AGG busy (429): waits. */
  ({ run } = await go(AGG_SAID("busy", "RATE_LIMITED", 429)));
  assert.deepEqual([run.stopped, run.hold.reason, liveCommitted(run)], [null, "busy", 0]);
  /* The session ended: stops as signed out — nothing was taken. */
  ({ run } = await go(AGG_SAID("session", "SESSION_EXPIRED", 401)));
  assert.deepEqual([run.stopped.why, run.stopped.reason, run.rungs[0].state, liveCommitted(run)], ["signedOut", "session", "failed", 0]);
  /* Below the market's least order, or a venue not open to it: no new quote of the same sum mends it — stops. */
  ({ run } = await go(AGG_SAID("unfit", "QUOTE_UNAVAILABLE", 422)));
  assert.deepEqual([run.stopped.why, run.stopped.reason, run.rungs[0].state, liveCommitted(run)], ["refused", "unfit", "failed", 0]);
  /* Closed for this account: stops, said by its reason. */
  ({ run } = await go(AGG_SAID("closed", "FORBIDDEN", 403)));
  assert.deepEqual([run.stopped.why, run.stopped.reason, liveCommitted(run)], ["refused", "closed", 0]);
  /* A quote AGG says it filled already: taken — asked after, never «not bought». */
  ({ run, venue } = await go({ status: 200, body: { accepted: { quoteId: "q-1", orderIds: [], status: "pending", alreadyAccepted: true }, appMode: "live" } }));
  assert.ok(venue.log.status.length >= 1);
  assert.equal(run.rungs[0].state, "bought");
});

test("the reason travels in the record: kept, read back; an older record without one reads as none", () => {
  const run = claimLive(started(), 0, "t", T0, 10);
  const held = { ...run, hold: { i: 0, why: "route", words: "x", reason: "price", at: T0, until: T0 + 10_000, tries: 1 } };
  assert.equal(readLive(JSON.stringify({ v: 2, run: held })).run.hold.reason, "price");
  const legacy = { ...held, hold: { i: 0, why: "route", words: "x", at: T0, until: T0 + 10_000, tries: 1 } };
  assert.equal(readLive(JSON.stringify({ v: 2, run: legacy })).run.hold.reason, null);
  const stopped = stopLive(started(), T0, "refused", "words", "limit");
  assert.equal(readLive(JSON.stringify({ v: 2, run: stopped })).run.stopped.reason, "limit");
  const odd = { ...stopped, stopped: { ...stopped.stopped, reason: "whatever" } };
  assert.equal(readLive(JSON.stringify({ v: 2, run: odd })).run.stopped.reason, null, "a reason not known is dropped");
});

test("what a fill took, from the fill: the venues' sum and shares with the quote's fees; a share dearer than the limit after all stops the run", () => {
  let run = started();
  run = quotedLive(claimLive(run, 0, "t", T0, 10), 0, q(A.quote), T0).run;
  const cheaper = orderedLive(run, 0, "filled", executionOf(A.filledCheaper), T0);
  assert.equal(cheaper.rungs[0].spentUsd, 9.85);
  assert.ok(Math.abs(cheaper.rungs[0].avg - 9.8 / 17.36) < 1e-9);
  assert.equal(cheaper.stopped, null);
  /* The venues filled 16.2 shares for $9.95: $10.00 with fees, 61.7¢ a share — over 60¢. */
  const dearer = orderedLive(run, 0, "filled", executionOf(A.filledDearer), T0);
  assert.equal(dearer.rungs[0].state, "bought", "what was bought is said");
  assert.equal(dearer.stopped.why, "overPrice");
  assert.ok(dearer.rungs.slice(1).every((r) => r.state === "off"));
});

test("an event that states no price for the side: the run stops, as promised, rather than wait on nothing", () => {
  const run = started();
  const out = lookLive(run, read(null, T0), T0);
  assert.equal(out.run.stopped.why, "noPrice");
  assert.equal(out.next, null);
});

/* ------------------------------------------------------------------ the event held, an unknown end, a hard ceiling */

/** Events as the list holds them: ids and ends, best first. */
const EV = (id, closesAt = T0 + 24 * 60 * 60_000) => ({ id, closesAt, markets: [{}] });
const form = (events, picked, now = T0, most = 3) => liveForm({ events, fits: (e) => e.markets.length > 0, picked, now, most });

test("the event picked drops out of the list: the form stands on nothing and the start is blocked — never on the event first now", () => {
  const a = EV("agg:a");
  const b = EV("agg:b");
  const c = EV("agg:c");
  /* Nothing picked yet: the first is shown, nothing is held. */
  assert.deepEqual([form([a, b, c], null).event.id, form([a, b, c], null).gone], ["agg:a", false]);
  /* A side picked on the event shown holds it: the list re-sorts, the form stays on it. */
  const held = holdEvent(null, form([a, b, c], null).event);
  assert.equal(held, "agg:a");
  assert.equal(holdEvent("agg:b", a), "agg:b", "a pick already made is kept");
  assert.equal(form([b, c, a], held).event.id, "agg:a", "re-sorted: still on the event picked");
  /* Past the first few after a re-sort, while it may still be bought on: kept in the list, the form on it. */
  const more = form([b, c, EV("agg:d"), a], held);
  assert.equal(more.event.id, "agg:a");
  assert.deepEqual(more.listed.map((e) => e.id), ["agg:b", "agg:c", "agg:d", "agg:a"]);
  /* Gone from the list: nothing — not agg:b, which is first now. */
  const gone = form([b, c], held);
  assert.deepEqual([gone.event, gone.gone], [null, true]);
  /* In its last five minutes: a run may not start on it — gone too. */
  const late = form([EV("agg:a", T0 + 4 * 60_000), b], held);
  assert.deepEqual([late.event, late.gone, late.listed.map((e) => e.id)], [null, true, ["agg:b"]]);
  /* Nothing listed at all, nothing picked: no event, nothing gone. */
  assert.deepEqual([form([], null).event, form([], null).gone], [null, false]);
  /* The start itself refuses an event it was not given. */
  assert.equal(startLive({ ...START, event: "" }).problem, "NO_EVENT");
});

test("the line above Start names the event: «Buys Yes · Fed cuts rates in December?» in every language", async () => {
  for (const lang of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const words = (await import(`../../../i18n/messages/${lang}/predictBots.ts`)).default;
    assert.match(words.setup.confirm, /\{pick\}/, lang);
    assert.match(words.setup.confirm, /\{event\}/, lang);
    assert.ok(words.setup.gone.length > 0 && words.why.unread.length > 0, lang);
  }
});

test("an order that ended on any word but «filled»: what a venue filled is counted from the answer, as the ticket counts it", () => {
  const ended = (state, orders) => executionOf({ execution: { quoteId: "q-1", state, terminal: true, error: null, orders } });
  const filledLeg = { orderId: "o-1", venue: "polymarket", status: "filled", event: "filled", filledUsd: 4.2, actualShares: 7.5 };
  const deadLeg = { orderId: "o-2", venue: "limitless", status: "failed", event: "failed", filledUsd: 0, actualShares: 0 };
  assert.equal(fillOf(ended("failed", [filledLeg, deadLeg])), "partly", "failed after one venue filled: that money was taken");
  assert.equal(fillOf(ended("cancelled", [{ ...filledLeg, event: null, status: "partial_fill" }])), "partly");
  assert.equal(fillOf(ended("settling", [filledLeg])), "partly", "a word not known, with a fill: the fill");
  assert.equal(fillOf(ended("failed", [deadLeg])), "notFilled", "AGG's own word for nothing filled, nothing filled");
  assert.equal(fillOf(ended("expired", [])), "notFilled");
  assert.equal(fillOf(ended("settling", [])), "unknown", "a word not known, nothing said of the venues: not known — counted whole");
  assert.equal(fillOf(ended("filled", [{ ...filledLeg, event: "partial_fill" }])), "partly", "filled, a leg in part: a part fill");
  assert.equal(fillOf(ended("filled", [filledLeg])), "filled");
  /* The run counts it: $4.20 filled and the quote's fees — not $0, not «Not filled». */
  let run = started();
  run = claimLive(run, 0, "tab", T0, 10);
  run = quotedLive(run, 0, QUOTE({ quoteId: "q-1" }), T0).run;
  const e = ended("failed", [filledLeg, deadLeg]);
  run = orderedLive(run, 0, fillOf(e), e, T0);
  assert.deepEqual([run.rungs[0].state, run.rungs[0].spentUsd, run.rungs[0].shares], ["partly", 4.25, 7.5]);
  assert.equal(liveCommitted(run), 4.25);
  /* Not known: held whole at its worst until AGG says. */
  let run2 = started();
  run2 = claimLive(run2, 0, "tab", T0, 10);
  run2 = quotedLive(run2, 0, QUOTE({ quoteId: "q-2" }), T0).run;
  const e2 = ended("settling", []);
  run2 = orderedLive(run2, 0, fillOf(e2), e2, T0);
  assert.equal(run2.rungs[0].state, "unknown");
  assert.equal(liveCommitted(run2), 10.2);
});

test("a run on recorded answers whose every order ends «failed» after a venue filled: the fills count, and the sum still holds", async () => {
  const clock = { t: T0 };
  /* Each order fills $9 at a venue and the run ends «failed». */
  const market = { ask: 0.5, now: () => clock.t, fillOf: (x) => ({ execution: { quoteId: x.quoteId, state: "failed", terminal: true, error: "leg failed", orders: [{ orderId: "o", venue: "polymarket", status: "partial_fill", event: "partial_fill", filledUsd: 9, actualShares: 17 }] } }) };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  for (let n = 0; n < 8; n += 1) {
    clock.t += 5_000;
    p.tick();
    await flush();
  }
  const run = b.read().run;
  assert.ok(run.rungs.every((r) => r.state === "partly"), "every rung counted as filled in part, none as nothing");
  assert.ok(liveCommitted(run) > 45 && liveCommitted(run) <= 50, `spent ${liveCommitted(run)}: counted, within $50`);
  assert.ok(venue.log.orders.length <= run.rungs.length, "never more orders than rungs");
});

test("the sum is a hard ceiling: every fill taking the route's whole 2% slip, the run still spends no more than $50", async () => {
  const clock = { t: T0 };
  /* Each fill: the quote's total and 2% on top, the quote's fees counted on that by the run. */
  const market = { ask: 0.5, now: () => clock.t, fillOf: (x) => ({ execution: { quoteId: x.quoteId, state: "filled", terminal: true, error: null, orders: [{ orderId: "o", venue: "polymarket", status: "filled", event: "filled", filledUsd: Math.round((x.spendUsd * 1.02 - x.spendUsd * 0.005) * 100) / 100, actualShares: x.shares }] } }) };
  const b = browser();
  const venue = agg(market);
  await startOn(b);
  const p = page(b, venue, clock, "tab-a");
  p.loop.ensure();
  await flush();
  for (let n = 0; n < 10; n += 1) {
    clock.t += 5_000;
    p.tick();
    await flush();
  }
  const run = b.read().run;
  assert.equal(venue.log.orders.length, 5);
  assert.ok(liveCommitted(run) <= 50, `spent ${liveCommitted(run)}: never over the $50 the screen calls the worst case`);
  assert.ok(venue.log.quotes.at(-1).spendUsd < 10, "the last rung is asked for less, so its worst fill fits what is left");
  assert.equal(run.stopped.why, "budget");
});

test("one status that did not answer, or a mode not said once, is waited out — the run goes on; several in a row stop it and say so", async () => {
  {
    const clock = { t: T0 };
    const market = { ask: 0.62, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const gate = { on: true, mode: "live", unread: 1 };
    const p = page(b, venue, clock, "tab-a", { wallet: WALLET }, gate);
    p.loop.ensure();
    await flush();
    assert.equal(b.read().run.stopped, null, "one miss: no stop");
    market.ask = 0.58;
    clock.t += 5_000;
    p.tick();
    await flush();
    assert.equal(venue.log.orders.length, 1, "the next look buys");
  }
  {
    const clock = { t: T0 };
    const market = { ask: 0.58, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const gate = { on: true, mode: "live", unread: LIVE_GATE_MISSES };
    const p = page(b, venue, clock, "tab-a", { wallet: WALLET }, gate);
    p.loop.ensure();
    await flush();
    for (let n = 1; n < LIVE_GATE_MISSES; n += 1) {
      clock.t += 5_000;
      p.tick();
      await flush();
    }
    assert.equal(b.read().run.stopped.why, "unread");
    assert.equal(venue.log.quotes.length + venue.log.orders.length, 0, "nothing quoted, nothing sent while it could not check");
  }
  {
    /* A miss right before the order: that order is not sent, the rung waits again. */
    const clock = { t: T0 };
    const market = { ask: 0.58, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const gate = { on: true, mode: "live", unread: 0 };
    const quote = venue.quote;
    venue.quote = async (...args) => {
      gate.unread = 1;
      return quote(...args);
    };
    page(b, venue, clock, "tab-a", { wallet: WALLET }, gate).loop.ensure();
    await flush();
    assert.equal(venue.log.orders.length, 0, "no order on a status that did not answer");
    assert.equal(b.read().run.rungs[0].state, "waiting");
    assert.equal(b.read().run.stopped, null);
  }
  {
    /* A run waiting out unread status still ends at its end. */
    const clock = { t: T0 };
    const market = { ask: 0.62, now: () => clock.t };
    const b = browser();
    const venue = agg(market);
    await startOn(b);
    const gate = { on: true, mode: "live", unread: 1 };
    const p = page(b, venue, clock, "tab-a", { wallet: WALLET }, gate);
    clock.t = T0 + 60 * 60_000;
    p.loop.ensure();
    await flush();
    assert.equal(b.read().run.stopped.why, "deadline");
  }
});

test("a device clock three minutes ahead: the price's age is judged by the server's clock, and the run buys on a fresh price", async () => {
  const AHEAD = 180_000;
  /* The look straight: by this device's clock the price looks three minutes old; by the server's it is fresh. */
  const look = { kind: "read", ask: 0.5, status: "open", readAt: T0 - 2_000 };
  assert.equal(lookLive(started(), look, T0 + AHEAD).run.stopped.why, "price", "without the server's clock: stopped, as before");
  assert.equal(lookLive(started(), { ...look, serverNow: T0 }, T0 + AHEAD).run.stopped, null, "with it: fresh");
  assert.equal(lookLive(started(), { ...look, readAt: T0 - 120_000, serverNow: T0 }, T0 + AHEAD).run.stopped.why, "price", "a price two minutes old by the server's clock still stops it");
  /* The loop: the device runs ahead; AGG's answers carry the server's time. */
  const clock = { t: T0 + AHEAD };
  const market = { ask: 0.58, now: () => clock.t - AHEAD, serverNow: () => clock.t - AHEAD };
  const b = browser();
  const venue = agg(market);
  await startOn(b, startLive({ ...START, now: clock.t, limits: { ...START.limits, endsAt: clock.t + 60 * 60_000 } }).run);
  page(b, venue, clock, "tab-a").loop.ensure();
  await flush();
  assert.equal(b.read().run.stopped, null);
  assert.equal(venue.log.orders.length, 1, "bought");
});

test("a call to the routes gives up after its time: an answer that never comes is no answer", async () => {
  let aborted = false;
  const never = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        aborted = true;
        reject(new Error("aborted"));
      });
    });
  const t0 = Date.now();
  await assert.rejects(timedCall("/api/predictions/agg/orders", { method: "POST" }, 50, never));
  assert.ok(Date.now() - t0 < 1_000, "within its time");
  assert.equal(aborted, true, "the request itself is aborted");
  const answered = async () => new Response(JSON.stringify({ accepted: { quoteId: "q-1" } }), { status: 200, headers: { date: "Fri, 20 Nov 2026 12:00:00 GMT", age: "3" } });
  const r = await timedCall("/x", {}, 1_000, answered);
  assert.deepEqual([r.status, r.body, r.date, r.age], [200, { accepted: { quoteId: "q-1" } }, "Fri, 20 Nov 2026 12:00:00 GMT", "3"]);
  /* The order's caller reads a timeout as unknown: asked after, never «not filled». */
  const sent = await timedCall("/x", {}, 20, never).then((x) => orderAnswerOf(x.status, x.body)).catch(() => ({ kind: "unknown", words: null }));
  assert.equal(sent.kind, "unknown");
});

test("Stop pressed with an order out: the board says Stopped at once, and that the order is out", () => {
  let run = started();
  run = claimLive(run, 0, "tab", T0, 10);
  run = quotedLive(run, 0, QUOTE(), T0).run;
  assert.equal(liveView(run, T0).phase, "buying");
  run = stopLive(run, T0 + 1_000, "person");
  const view = liveView(run, T0 + 1_000);
  assert.deepEqual([view.phase, view.out], ["stopped", 1], "not «Buying»: stopped, the order out said beside it");
  /* Its result comes: still stopped, not done. */
  run = orderedLive(run, 0, "filled", { filledUsd: 9.95, shares: 17.36 }, T0 + 2_000);
  assert.equal(liveView(run, T0 + 2_000).phase, "stopped");
});
