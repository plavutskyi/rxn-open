// The bots' pages and RXN's server, pure: what the new grid offers for 24/7 and why it refuses, the steps of a
// start and of the way out, the words a wallet signs, a server bot on the board, and the pages' mode. No network.
import assert from "node:assert/strict";
import test from "node:test";

import { gapReserveUsd, serverBotRefusal, serverRequestProblem, serverRequestTerms, SERVER_AGENT_END_MARGIN_MS, SERVER_REQUEST_TTL_MS } from "../../engine/server-bots.ts";
import { gridPlan, gridPreview, gridStart } from "../trading/algo/grid.ts";
import { liveBoardOf, liveCoinTaken } from "./live-board.ts";
import {
  approvalEnd,
  approvalSaid,
  finishSteps,
  keyReady,
  LOSS_ROOM,
  nextStep,
  OFF_STEPS,
  offSteps,
  retrySteps,
  saidOf,
  serverBodyOf,
  serverBotPart,
  serverEditOf,
  serverEditPath,
  serverGridOf,
  serverLeverageOk,
  serverOffered,
  serverLive,
  serverReadOf,
  serverRequestOf,
  START_STEPS,
  startSteps,
  stepsDone,
  stepTo,
} from "./server.ts";
import { serverModeOf } from "./server-mode.ts";

const NOW = 1_763_500_000_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const AGENT = "0x1111111111111111111111111111111111111111";
const ACCOUNT = "0x2222222222222222222222222222222222222222";

/** A small BTC grid around 90 000: 5 lines, $12 an order, 2×. */
const plan = gridPlan({ side: "long", lower: 89_000, upper: 91_000, lines: 5, spacing: "arithmetic", perOrderUsd: 12, cap: null, szDecimals: 5 }, 90_000).plan;
const preview = gridPreview(plan, { makerRate: 0.00015, leverage: 2, maxLeverage: 40, price: 90_000 });

const input = (patch = {}) => ({ coin: "BTC", side: "long", spacing: "arithmetic", plan, perOrderUsd: 12, leverage: 2, worstUsd: preview.worst, notionalUsd: preview.maxValue, ownLossUsd: null, accountBots: 0, totalCapUsd: 25_000, ...patch });

/** A bot as `GET /api/bots` answers it (`lib/bots-server/model.ts` `botView`). */
const view = (patch = {}) => ({
  id: "a1b2c3",
  coin: "BTC",
  side: "long",
  state: "running",
  paused: null,
  end: null,
  words: null,
  terms: { coin: "BTC", side: "long", lower: 89_000, upper: 91_000, lines: 5, spacing: "arithmetic", perOrderUsd: 12, leverage: 2, maxLossUsd: 5 },
  lines: plan.lines,
  stopLine: plan.stopBelow,
  maxLossUsd: 5,
  plan,
  slots: gridStart(plan),
  leverage: 2,
  notionalUsd: preview.maxValue,
  worstUsd: preview.worst,
  startedAt: NOW - 2 * HOUR,
  endedAt: null,
  stepAt: NOW - 30_000,
  resting: 4,
  stopResting: true,
  pairs: 1,
  fills: 2,
  realised: 0.06,
  fees: 0.01,
  funding: 0,
  ...patch,
});

const body = (patch = {}) => ({ open: true, beta: true, network: "testnet", key: { agent: AGENT, name: "RXN 24/7", validUntil: NOW + 7 * DAY }, bots: [view()], limits: { totalNotionalUsd: 5_000, markets: ["BTC", "ETH", "SOL", "HYPE"] }, ...patch });

test("the server's answer read field by field: its key, its bots, the beta — anything else is no answer", () => {
  const read = serverReadOf(body());
  assert.equal(read.open, true);
  assert.equal(read.beta, true);
  assert.deepEqual(read.key, { agent: AGENT, validUntil: NOW + 7 * DAY });
  assert.equal(read.bots.length, 1);
  assert.equal(read.bots[0].plan.lines.length, 5);
  assert.equal(read.totalCapUsd, 5_000);
  assert.equal(serverReadOf(body({ beta: undefined })).beta, false, "no word of the beta — not in it");
  assert.equal(serverReadOf(body({ beta: null })).beta, null, "the beta by name is not said to an unsigned read");
  assert.equal(serverReadOf(body({ key: { agent: "nope" } })).key, null);
  assert.equal(serverReadOf(body({ bots: [view({ slots: [] }), view({ id: "XYZ" })] })).bots.length, 0, "a bot whose slots or id do not stand is left out");
  assert.equal(serverReadOf(body({ limits: { totalNotionalUsd: 1e9 } })).totalCapUsd, 25_000, "never above the code's total");
  assert.equal(serverReadOf({ error: "closed", code: "CLOSED" }), null);
  assert.equal(serverReadOf(null), null);
});

test("24/7 is offered only where the server takes starts, to the beta, with real money", () => {
  const read = serverReadOf(body());
  assert.equal(serverOffered("on", read, false), true);
  assert.equal(serverOffered("on", read, true), false, "not in Demo");
  assert.equal(serverOffered("out", read, false), false, "the server switched off: ways out only");
  assert.equal(serverOffered("off", read, false), false);
  assert.equal(serverOffered("on", null, false), false, "not read yet");
  assert.equal(serverOffered("on", serverReadOf(body({ beta: false })), false), false);
  assert.equal(serverOffered("on", serverReadOf(body({ beta: null })), false), true, "not said: offered, the signed request decides");
  assert.equal(serverOffered("on", serverReadOf(body({ open: false })), false), false);
});

test("the pages' mode: on with the switch, its secret and store in a build that trades; out — keys held, switch off; off — nothing", () => {
  const secret = Buffer.alloc(32, 7).toString("base64");
  // Mainnet's trading switch opens only when the deployment says so (`lib/network.ts` `switchOf`).
  const env = { RXN_PAUSED: "false", RXN_BOTS_SERVER: "on", RXN_BOTS_KEY_SECRET: secret, KV_REST_API_URL: "https://x.upstash.io", KV_REST_API_TOKEN: "t" };
  assert.equal(serverModeOf(env, true), "on");
  assert.equal(serverModeOf({ ...env, RXN_BOTS_SERVER: "off" }, true), "out", "the operator's switch off: the bots stay listed with their ways out");
  assert.equal(serverModeOf({ ...env, RXN_PAUSED: "true" }, true), "out", "the trading switch above it");
  assert.equal(serverModeOf({}, true), "off", "no flags — nothing changes");
  assert.equal(serverModeOf({ RXN_BOTS_SERVER: "on" }, true), "off", "no secret, no store — nothing");
  assert.equal(serverModeOf(env, false), "off", "a build that does not trade");
});

test("the key is ready to start an hour past the server's margin before its end — as the server asks", () => {
  assert.equal(keyReady(null, NOW), false);
  assert.equal(keyReady({ agent: AGENT, validUntil: null }, NOW), false, "never read back from Hyperliquid");
  assert.equal(keyReady({ agent: AGENT, validUntil: NOW + SERVER_AGENT_END_MARGIN_MS + HOUR }, NOW), true);
  assert.equal(keyReady({ agent: AGENT, validUntil: NOW + SERVER_AGENT_END_MARGIN_MS + HOUR - 1 }, NOW), false);
  assert.equal(approvalEnd(NOW, 30), NOW + 30 * DAY);
  assert.equal(approvalEnd(NOW, 9), NOW + 7 * DAY, "a choice the page does not offer — the week");
});

test("a grid for 24/7: stage 1's limits, each refused with its reason; a good one carries the terms the server builds from", () => {
  const good = serverGridOf(input());
  assert.equal(good.problem, null);
  const worst = good.worstUsd;
  assert.ok(worst >= preview.worst + gapReserveUsd(preview.maxValue) - 0.01, "its worst case with the gap's reserve");
  assert.ok(good.lossUsd >= worst && good.lossUsd >= preview.maxValue / 20 - 1e-9, "the loss limit over its worst case, and at least a twentieth of its largest position");
  assert.ok(good.lossUsd <= Math.max(worst * (1 + LOSS_ROOM), preview.maxValue / 20) + 0.01);
  assert.deepEqual(good.terms, { coin: "BTC", side: "long", lower: plan.lines[0], upper: plan.lines[4], lines: 5, spacing: "arithmetic", perOrderUsd: 12, leverage: 2, maxLossUsd: good.lossUsd });
  // The same rules the server holds it to.
  assert.equal(serverBotRefusal({ coin: "BTC", network: "testnet", facts: null, leverage: 2, maxLossUsd: good.lossUsd, worstUsd: preview.worst, notionalUsd: preview.maxValue, othersNotionalUsd: 0, totalCapUsd: 25_000, accountBots: 0, serverBots: 0 }), null);

  assert.equal(serverGridOf(input({ coin: "DOGE" })).problem, "MARKET");
  assert.equal(serverGridOf(input({ coin: "xyz:NVDA" })).problem, "MARKET", "HIP-3 never");
  assert.equal(serverGridOf(input({ leverage: 3 })).problem, "LEVERAGE");
  assert.equal(serverGridOf(input({ plan: null })).problem, "GRID");
  assert.equal(serverGridOf(input({ ownLossUsd: 150 })).problem, "LOSS", "a stop of one's own over $100");
  assert.equal(serverGridOf(input({ ownLossUsd: worst / 2 })).problem, "WORST", "a stop of one's own under its worst case");
  assert.equal(serverGridOf(input({ ownLossUsd: 50 })).terms.maxLossUsd, 50, "a stop of one's own over its worst case stands");
  assert.equal(serverGridOf(input({ worstUsd: 140 })).problem, "WORST", "over $100 at worst");
  assert.equal(serverGridOf(input({ worstUsd: 140 })).lossUsd, 100);
  assert.equal(serverGridOf(input({ accountBots: 2 })).problem, "ACCOUNT_BOTS");
  assert.equal(serverGridOf(input({ totalCapUsd: 10 })).problem, "TOTAL");
  assert.equal(serverLeverageOk(2), true);
  assert.equal(serverLeverageOk(3), false);
});

test("a start's steps: the key, its approval, the start — each skipped when it is not needed; a change alone", () => {
  assert.deepEqual(startSteps(null, NOW), { key: "todo", approve: "todo", start: "todo" });
  assert.deepEqual(startSteps({ agent: AGENT, validUntil: null }, NOW), { key: "skip", approve: "todo", start: "todo" }, "a key made, never approved");
  assert.deepEqual(startSteps({ agent: AGENT, validUntil: NOW + 20 * 60_000 }, NOW), { key: "skip", approve: "todo", start: "todo" }, "ending within the margin and an hour: approved again");
  assert.deepEqual(startSteps({ agent: AGENT, validUntil: NOW + 7 * DAY }, NOW), { key: "skip", approve: "skip", start: "todo" });
  assert.deepEqual(startSteps(null, NOW, "change"), { key: "skip", approve: "skip", start: "todo" });

  let steps = startSteps(null, NOW);
  assert.equal(nextStep(steps, START_STEPS), "key");
  steps = stepTo(steps, "key", "doing");
  steps = stepTo(steps, "key", "done");
  steps = stepTo(steps, "approve", "doing");
  steps = stepTo(steps, "approve", "failed");
  assert.equal(nextStep(steps, START_STEPS), "approve");
  assert.equal(stepsDone(steps, START_STEPS), false);
  steps = retrySteps(steps);
  assert.deepEqual(steps, { key: "done", approve: "todo", start: "todo" }, "a try again starts where it ended");
  steps = stepTo(stepTo(steps, "approve", "done"), "start", "done");
  assert.equal(stepsDone(steps, START_STEPS), true);
  assert.equal(nextStep(steps, START_STEPS), null);
  // The run's own word stands over the page's guess: a key deleted meanwhile is made again, and said so.
  const skipped = startSteps({ agent: AGENT, validUntil: NOW + 7 * DAY }, NOW);
  assert.equal(stepTo(skipped, "key", "doing").key, "doing");
  // A run that went through: what it did not ask is skipped — the server's read was newer than the page's.
  assert.deepEqual(finishSteps({ key: "todo", approve: "todo", start: "done" }), { key: "skip", approve: "skip", start: "done" });
});

test("the way out: stop the live bots first, then delete the key on the server, then turn it off on Hyperliquid", () => {
  assert.deepEqual(OFF_STEPS, ["stop", "revoke", "hl"]);
  assert.deepEqual(offSteps(2, true), { stop: "todo", revoke: "todo", hl: "todo" });
  assert.deepEqual(offSteps(0, true), { stop: "skip", revoke: "todo", hl: "todo" });
  assert.deepEqual(offSteps(0, false), { stop: "skip", revoke: "skip", hl: "todo" }, "no key on the server: Hyperliquid's alone");
});

test("the words a wallet signs: the engine's terms, four and a half minutes, this site and network — the server takes them", () => {
  const grid = serverGridOf(input()).terms;
  const r = serverRequestOf({ account: ACCOUNT.toUpperCase().replace("0X", "0x"), network: "testnet", host: "rxn.gg", op: "start", grid, nonce: `0x${"AB".repeat(32)}`, now: NOW, chainId: 421_614 });
  assert.equal(r.account, ACCOUNT);
  assert.equal(r.nonce, `0x${"ab".repeat(32)}`);
  assert.equal(r.terms, serverRequestTerms("start", { grid }));
  assert.equal(r.bot, "");
  assert.ok(r.expiresAt - r.issuedAt < SERVER_REQUEST_TTL_MS);
  assert.equal(serverRequestProblem(r, NOW + 1_000, { network: "testnet", host: "rxn.gg" }), null);
  assert.equal(serverRequestProblem(r, NOW, { network: "mainnet", host: "rxn.gg" }), "NETWORK");
  const stop = serverRequestOf({ account: ACCOUNT, network: "testnet", host: "rxn.gg", op: "stop", bot: "a1b2c3", close: true, nonce: `0x${"cd".repeat(32)}`, now: NOW, chainId: 1 });
  assert.equal(stop.terms, "Stop this bot and close what it holds.");
  assert.deepEqual(serverBodyOf(stop, "0xsig", { close: true }), { request: stop, signature: "0xsig", close: true });
  assert.deepEqual(Object.keys(serverBodyOf(r, "0xsig", { grid })), ["request", "signature", "grid"]);
});

test("refusals said in the page's words: Hyperliquid's approval, the server's codes, anything else", () => {
  assert.equal(approvalSaid("Too many extra agents for cumulative volume traded. Current limit is 3"), "FULL");
  assert.equal(approvalSaid("User has pending agent removal"), "SETTLING");
  assert.equal(approvalSaid("Something else"), "REFUSED");
  assert.equal(saidOf("BETA"), "BETA");
  assert.equal(saidOf("NOT_A_CODE"), "OTHER");
  assert.equal(saidOf(undefined), "OTHER");
});

test("a server bot on the board: a grid by its own arithmetic, 24/7 on the server, on the same board as this browser's", () => {
  const marks = { BTC: 90_100 };
  const part = serverBotPart(view(), { marks, maxLeverage: { BTC: 40 }, makerRate: 0.00015 });
  assert.equal(part.line.id, "server:a1b2c3");
  assert.equal(part.line.where, "server");
  assert.equal(part.line.type, "grid");
  assert.equal(part.line.ref, "a1b2c3");
  assert.equal(part.line.state, "running");
  assert.equal(part.line.rule.follows, false, "its range does not move in stage 1");
  assert.ok(Math.abs(part.line.net - (0.06 - 0.01)) < 1e-9, "nothing held: what it closed less its fees");
  assert.equal(serverBotPart(view({ state: "paused" }), { marks, maxLeverage: {}, makerRate: 0 }).line.state, "paused");
  /* Its end written down and its orders still coming off Hyperliquid: read, kept on the board, said «stopping». */
  const ending = serverReadOf(body({ bots: [view({ state: "stopping", end: "HAND" })] })).bots[0];
  assert.equal(ending.state, "stopping");
  assert.equal(serverLive(ending), true);
  assert.equal(serverBotPart(ending, { marks, maxLeverage: {}, makerRate: 0 }).line.state, "stopping");
  assert.equal(serverBotPart(view(), { marks: { BTC: 95_000 }, maxLeverage: {}, makerRate: 0 }).line.outside, true);

  const board = liveBoardOf({ grids: [], runs: [], copies: [], servers: [view(), view({ id: "d4e5f6", state: "stopped" })], marks, maxLeverage: {}, makerRate: 0.00015, now: NOW });
  assert.deepEqual(board.lines.map((l) => l.id), ["server:a1b2c3"], "a stopped one is history");
  assert.equal(board.tiles.running, 1);
  assert.equal(liveCoinTaken("BTC", { grids: [], runs: [], copies: [], servers: [view()] }), true, "one position a coin: the server's bot takes it");
  assert.equal(liveCoinTaken("BTC", { grids: [], runs: [], copies: [], servers: [view({ state: "stopped" })] }), false);
  assert.equal(liveCoinTaken("BTC", { grids: [], runs: [], copies: [] }), false, "no server read: as before");
});

test("«Edit» of a server bot: the new grid on 24/7 with its own terms; only a bot's own id is taken", () => {
  const path = serverEditPath(view(), 6.4);
  assert.match(path, /^\/bots\/new\/grid\?server=a1b2c3&coin=BTC&side=long&lower=89000&upper=91000&lines=5&follow=0&investment=6&leverage=2$/);
  assert.equal(serverEditOf("a1b2c3"), "a1b2c3");
  assert.equal(serverEditOf("a1b2c3&x"), null);
  assert.equal(serverEditOf(null), null);
});
