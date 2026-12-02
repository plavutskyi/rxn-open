import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { aggFillAnswer, CODE_OF_REASON, isNotSentReason, nextAfter, NOT_SENT_REASONS, reasonOfCode, WORDS_OF_REASON } from "./not-sent.ts";
import { fillOf } from "./bots/live-loop.ts";
import { endOf } from "./agg-order.ts";

/**
 * Every end a buy on AGG's managed balance can come to, in one of three groups: sent, not sent (the money free again, a
 * reason the page words), unknown (never bought again, asked after). Each answer has its row here.
 */

/** Every code AGG names on a quote it will not fill (`@agg-build/sdk`, `QuoteErrorCode`), and the group it falls in. */
const AGG_CODES = {
  quote_not_found: ["notSent", "price"],
  quote_expired: ["notSent", "price"],
  quote_already_executed: ["sent", null],
  quote_cancelled: ["notSent", "price"],
  quote_user_mismatch: ["notSent", "session"],
  quote_app_blocked: ["notSent", "closed"],
  quote_unfillable: ["notSent", "market"],
  quote_min_order_size: ["notSent", "unfit"],
  quote_stale_status: ["notSent", "price"],
  quote_stale_price: ["notSent", "price"],
  quote_insufficient_balance: ["notSent", "balance"],
  quote_market_inactive: ["notSent", "market"],
  quote_self_custody_unsupported_venue: ["notSent", "refused"],
  quote_self_custody_app_fee: ["notSent", "refused"],
  quote_self_custody_redeem_unsupported: ["notSent", "refused"],
  quote_self_custody_limitless_foreign_profile: ["notSent", "refused"],
  quote_self_custody_limitless_smart_wallet: ["notSent", "refused"],
  quote_self_custody_tiprun_ambiguous_account: ["notSent", "refused"],
  venue_not_executable: ["notSent", "unfit"],
  outcome_ambiguous: ["notSent", "refused"],
  paper_mode_unsupported: ["notSent", "closed"],
};

const group = (a) => [a.group, a.group === "notSent" ? a.reason : null];

test("every code AGG names on a fill it refuses (400) has its group; the list is AGG's own", () => {
  for (const [code, want] of Object.entries(AGG_CODES)) assert.deepEqual(group(aggFillAnswer(400, code)), want, code);
  /* The codes are the SDK's own, where this tree has it installed: none is missing from the table, none made up. */
  const types = new URL("../../node_modules/@agg-build/sdk/dist/", import.meta.url);
  if (existsSync(types)) {
    const file = ["agg-websocket-Cb5gCVnX.d.ts"].map((f) => new URL(f, types)).find((u) => existsSync(u));
    if (file) {
      const line = readFileSync(file, "utf8").split("\n").find((l) => l.includes("declare const QuoteErrorCodeTB"));
      const said = [...(line ?? "").matchAll(/TLiteral<"([a-z_]+)">/g)].map((m) => m[1]);
      if (said.length > 0) assert.deepEqual([...said].sort(), Object.keys(AGG_CODES).sort());
    }
  }
});

test("AGG's answer by its status: a timeout, a conflict, any 5xx or none at all is unknown; a plain refusal sent nothing", () => {
  for (const status of [null, 200, 302, 408, 409, 500, 502, 503, 504]) assert.deepEqual(group(aggFillAnswer(status, undefined)), ["unknown", null], String(status));
  assert.deepEqual(group(aggFillAnswer(401, undefined)), ["notSent", "session"]);
  assert.deepEqual(group(aggFillAnswer(403, undefined)), ["notSent", "closed"]);
  assert.deepEqual(group(aggFillAnswer(404, undefined)), ["notSent", "price"]);
  assert.deepEqual(group(aggFillAnswer(429, undefined)), ["notSent", "busy"]);
  assert.deepEqual(group(aggFillAnswer(400, undefined)), ["notSent", "refused"]);
  assert.deepEqual(group(aggFillAnswer(422, "something_new")), ["notSent", "refused"], "a code not known, on a plain refusal: refused");
  /* A quote filled already is taken, whatever the status it comes with. */
  assert.deepEqual(group(aggFillAnswer(409, "quote_already_executed")), ["sent", null]);
  /* A conflict or a timeout with a code of a refusal still says nothing about whether it ran. */
  assert.deepEqual(group(aggFillAnswer(409, "quote_expired")), ["unknown", null]);
  assert.deepEqual(group(aggFillAnswer(503, "quote_insufficient_balance")), ["unknown", null]);
});

test("every RXN failure code has a reason; every reason has what comes next, a code and RXN's own words", () => {
  const failure = new URL("./agg/vendor/lib/predictions/failure.ts", import.meta.url);
  const codes = existsSync(failure) ? [...readFileSync(failure, "utf8").matchAll(/^  "([A-Z_]+)",$/gm)].map((m) => m[1]) : [];
  const want = {
    QUOTE_EXPIRED: "price", QUOTE_UNAVAILABLE: "price", NOT_FOUND: "price",
    RATE_LIMITED: "busy", PROVIDER_UNAVAILABLE: "busy", UNAVAILABLE: "busy",
    UNAUTHORIZED: "session", SESSION_EXPIRED: "session", WALLET_MISMATCH: "session", SIGNATURE_INVALID: "session", NOT_LINKED: "session",
    ORDER_REFUSED: "limit",
    FUNDING_OFF: "closed", FORBIDDEN: "closed", LINK_UNAVAILABLE: "closed",
  };
  for (const code of codes) assert.equal(reasonOfCode(code), want[code] ?? "refused", code);
  for (const [code, reason] of Object.entries(want)) assert.equal(reasonOfCode(code), reason, code);
  assert.equal(reasonOfCode(undefined), "refused");
  const next = { price: "again", busy: "again", market: "again", unfit: "stop", balance: "short", session: "stop", limit: "stop", closed: "stop", refused: "stop" };
  assert.deepEqual(Object.fromEntries(NOT_SENT_REASONS.map((r) => [r, nextAfter(r)])), next);
  for (const reason of NOT_SENT_REASONS) {
    assert.ok(isNotSentReason(reason));
    assert.ok(CODE_OF_REASON[reason], reason);
    assert.match(WORDS_OF_REASON[reason], /Nothing was sent/, reason);
    /* The route's code says the same reason back to a page that reads only the code. */
    if (!["balance", "market", "unfit", "refused"].includes(reason)) assert.equal(reasonOfCode(CODE_OF_REASON[reason]), reason, reason);
  }
  assert.equal(isNotSentReason("nonsense"), false);
});

test("every state AGG ends a fill on, as the bot and the ticket count it: filled, in part, nothing — any other word unknown", () => {
  const ended = (state, orders = [], terminal = true) => ({ execution: { state, terminal, error: null, orders } });
  const exec = (state, orders = [], terminal = true) => ({ terminal, state, error: null, someFilled: orders.some((o) => o.filledUsd > 0), partial: orders.some((o) => o.event === "partial_fill"), shares: null, filledUsd: null });
  /* AGG's own words (`ExecutionOverallState`); the first five are never an end. */
  const rows = [
    ["created", false, "unknown"],
    ["routing", false, "unknown"],
    ["quoting", false, "unknown"],
    ["placing", false, "unknown"],
    ["confirming", false, "unknown"],
    ["filled", true, "filled"],
    ["partially_filled", true, "partly"],
    ["failed", true, "notFilled"],
    ["cancelled", true, "notFilled"],
    ["expired", true, "notFilled"],
    ["refunded", true, "unknown"],
  ];
  for (const [state, terminal, want] of rows) {
    assert.equal(fillOf(exec(state, [], terminal)), want, `bot: ${state}`);
    assert.equal(endOf(ended(state, [], terminal)), terminal ? (want === "partly" ? "partly" : want) : null, `ticket: ${state}`);
  }
  /* A run that «failed» after one venue filled took that money: in part, never «nothing». */
  const leg = [{ status: "filled", event: "filled", filledUsd: 4, actualShares: 7 }];
  assert.equal(fillOf({ ...exec("failed"), someFilled: true }), "partly");
  assert.equal(endOf(ended("failed", leg)), "partly");
  assert.equal(fillOf(null), "unknown", "no answer: unknown");
  assert.equal(endOf(null), null);
});
