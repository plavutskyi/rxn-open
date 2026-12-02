import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { accountRisk, watchTwapOrders } from "./reduce-only.ts";
import { TWAP_END_WORDS, TWAP_HISTORY_ROWS, TWAP_KEPT_MS, parseTwapHistory, parseTwapStates, twapHeld, twapHistoryCut, twapLeft, twapPhase, twapsRead, twapsStanding } from "./twap-state.ts";
import { mayOpen } from "./watch-count.ts";

/* Hyperliquid's own answers of 13.11.2026 (`fixtures/hl-rules-2026-11-13/`), addresses made up. No test reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/hl-rules-2026-11-13/${name}`, import.meta.url), "utf8"));
const RUNNING = fixture("twap-history-running.json");
const STATES = fixture("twap-states.json");
const BOUNDED = fixture("twap-history-bounded.json");

test("the words: «activated» runs, «waitingForTrigger» waits, four words end, any other is no end", () => {
  assert.equal(twapPhase("activated"), "running");
  assert.equal(twapPhase("waitingForTrigger"), "waiting");
  for (const word of ["finished", "terminated", "error", "stopped"]) assert.equal(twapPhase(word), "ended", word);
  assert.deepEqual([...TWAP_END_WORDS].sort(), ["error", "finished", "stopped", "terminated"]);
  for (const word of ["paused", "", "unknown", "Activated"]) assert.equal(twapPhase(word), "unknown", word);
});

test("the history of a running TWAP says nothing was sent; the stream of the same second says what was — the recorded pair", () => {
  const history = parseTwapHistory(RUNNING);
  const live = history.filter((w) => twapPhase(w.status) !== "ended");
  /* Two TWAPs buying 3 500 HYPE each, hours into their run — and the history's word on each is its start: 0 sent. */
  assert.deepEqual(live.map((w) => [w.twapId, w.coin, w.isBuy, w.size, w.executed, w.status]), [[2653855, "HYPE", true, 3500, 0, "activated"], [2646617, "HYPE", true, 3500, 0, "activated"]]);
  const stream = parseTwapStates(STATES);
  assert.equal(stream.dex, "");
  assert.deepEqual(stream.twaps.map((s) => [s.twapId, s.size, s.executed, s.executedUsd]), [[2646617, 3500, 1055.3, 76255.64098], [2653855, 3500, 761.07, 55240.04062]]);
  /* Together: each once, what is left of it the stream's — 2 444.7 and 2 738.93, never the whole 3 500. */
  const standing = twapsStanding({ history, states: stream.twaps });
  assert.deepEqual(standing.map((t) => [t.twapId, t.left, t.sentKnown, t.from, t.phase]), [[2653855, 2738.93, true, "both", "running"], [2646617, 2444.7, true, "both", "running"]]);
  /* The stream unread: the same two, each counted whole and said so. */
  const alone = twapsStanding({ history, states: null });
  assert.deepEqual(alone.map((t) => [t.twapId, t.left, t.sentKnown, t.from]), [[2653855, 3500, false, "history"], [2646617, 3500, false, "history"]]);
  /* The frame, its `data` and the bare list of pairs read the same. */
  assert.deepEqual(parseTwapStates(STATES.data).twaps, stream.twaps);
  assert.deepEqual(parseTwapStates(STATES.data.states).twaps, stream.twaps);
  assert.equal(parseTwapStates(STATES.data.states).dex, null);
  assert.equal(parseTwapStates("nothing"), null);
  assert.equal(parseTwapHistory({ not: "a list" }), null);
});

test("a history cut at Hyperliquid's 2 000 entries loses a long TWAP's start; the stream still names it", () => {
  const history = parseTwapHistory(RUNNING);
  const stream = parseTwapStates(STATES).twaps;
  /* The account went on trading: the older TWAP's «activated» fell off the end of the list. */
  const cut = history.filter((w) => w.twapId !== 2646617);
  assert.deepEqual(twapsStanding({ history: cut, states: null }).map((t) => t.twapId), [2653855], "the history alone no longer knows it");
  const standing = twapsStanding({ history: cut, states: stream });
  assert.deepEqual(standing.map((t) => [t.twapId, t.from, t.left, t.phase]), [[2653855, "both", 2738.93, "running"], [2646617, "stream", 2444.7, "running"]]);
  assert.equal(TWAP_HISTORY_ROWS, 2_000);
  assert.equal(twapHistoryCut(RUNNING), false);
  assert.equal(twapHistoryCut(Array.from({ length: 2_000 }, () => RUNNING[0])), true);
  assert.equal(twapHistoryCut(null), false);
  /* An entry without an id is the same TWAP by its market, side, size, minutes and start. */
  const [first] = history.filter((w) => w.twapId === 2653855);
  const noId = twapsStanding({ history: [{ ...first, twapId: null }], states: stream.filter((s) => s.twapId === 2653855) });
  assert.deepEqual(noId.map((t) => [t.twapId, t.from]), [[2653855, "both"]]);
});

test("a TWAP the history ends and the stream still lists counts: the reads are a moment apart", () => {
  const history = parseTwapHistory(RUNNING).map((w) => (w.twapId === 2646617 ? { ...w, status: "finished" } : w));
  const standing = twapsStanding({ history, states: parseTwapStates(STATES).twaps });
  assert.deepEqual(standing.map((t) => [t.twapId, t.from]), [[2653855, "both"], [2646617, "stream"]]);
  assert.deepEqual(twapsStanding({ history, states: [] }).map((t) => [t.twapId, t.from]), [[2653855, "history"]]);
});

test("recorded: a price bound and a trigger in the history — waiting, held, finished short, and «stopped» before 31.10.2026", () => {
  const words = parseTwapHistory(BOUNDED);
  const by = (coin) => words.find((w) => w.coin === coin);
  /* ZEC: placed with a trigger at 930 and a max price of 940; ten seconds later the trigger was reached and it runs. */
  const zec = by("ZEC");
  assert.deepEqual([zec.status, zec.twapId, zec.stopPx, zec.trigger, zec.executed], ["activated", 2660718, 940, null, 0]);
  const waiting = parseTwapHistory(BOUNDED.filter((e) => e.twapId !== 2660718 || e.status.status === "waitingForTrigger")).find((w) => w.coin === "ZEC");
  assert.deepEqual([waiting.status, waiting.trigger, waiting.stopPx], ["waitingForTrigger", { px: 930, above: false }, 940]);
  assert.equal(twapPhase(waiting.status), "waiting");
  /* GRASS, after the bound became a limit: a buy of 168 459.8 with a max price of 0.455 was never «stopped» — it ran its
     210 minutes and ended «finished» with 129 622.3 sent: 38 837.5 short. */
  const grass = by("GRASS");
  assert.deepEqual([grass.status, grass.size, grass.executed, grass.stopPx, grass.minutes], ["finished", 168459.8, 129622.3, 0.455, 210]);
  assert.equal(twapLeft(grass.size, grass.executed), 38837.5);
  assert.equal(grass.at - grass.startedAt > 209 * 60_000 && grass.at - grass.startedAt < 211 * 60_000, true, "it ended when its time ran out, not at its bound");
  /* ZRO, 29.10.2026, the rule before: the same kind of bound ended the TWAP with the word «stopped». */
  const zro = by("ZRO");
  assert.deepEqual([zro.status, zro.stopPx, zro.executed < zro.size, zro.at < Date.UTC(2026, 9, 31)], ["stopped", 1.65, true, true]);
  /* What may still send, of all of it: only the ZEC that runs. A «waitingForTrigger» that was terminated, an error — none. */
  assert.deepEqual(twapsStanding({ history: words, states: null }).map((t) => [t.coin, t.phase, t.left]), [["ZEC", "running", 50]]);
  assert.deepEqual(words.find((w) => w.status === "error").description, "Insufficient spot balance");
  /* While it waits for its trigger it is in no list of open orders, yet it is a TWAP that may still send. */
  assert.deepEqual(twapsStanding({ history: [waiting], states: null }).map((t) => [t.coin, t.phase, t.left, t.trigger]), [["ZEC", "waiting", 50, { px: 930, above: false }]]);
  /* A word Hyperliquid has not said before is no end. */
  assert.deepEqual(twapsStanding({ history: [{ ...zec, status: "paused" }], states: null }).map((t) => t.phase), ["unknown"]);
});

test("held at its bound is not ended: past the max price a buy does not fill — and what is left of it may still open", () => {
  const grass = parseTwapHistory(BOUNDED.filter((e) => e.state.coin !== "GRASS" || e.status.status === "activated")).find((w) => w.coin === "GRASS");
  assert.equal(grass.status, "activated");
  /* A buy: held above its max price, running at it and under it. A sell is the mirror. */
  assert.equal(twapHeld(grass, 0.46), true);
  assert.equal(twapHeld(grass, 0.455), false);
  assert.equal(twapHeld(grass, 0.45), false);
  assert.equal(twapHeld({ isBuy: false, stopPx: 1150 }, 1140), true);
  assert.equal(twapHeld({ isBuy: false, stopPx: 1150 }, 1160), false);
  /* No bound, or no mark read: not held, as far as anyone can say. */
  assert.equal(twapHeld({ isBuy: true, stopPx: null }, 0.46), false);
  assert.equal(twapHeld(grass, null), false);
  /* The night watch's rule reads it as any order of the person's: a short of GRASS and this buy, not reduce-only, held at
     its bound — it could still buy the short out and open a long. Sent in part by the stream's count, it is the rest. */
  const [standing] = twapsStanding({ history: [grass], states: [{ ...grass, executed: 129622.3 }] });
  assert.deepEqual([standing.left, standing.sentKnown, twapHeld(standing, 0.46)], [38837.5, true, true]);
  const orders = watchTwapOrders([{ twapId: standing.twapId, coin: standing.coin, isBuy: standing.isBuy, size: standing.size, executed: standing.size - standing.left, reduceOnly: standing.reduceOnly, running: true }], () => 0.46);
  const view = { positions: [{ coin: "GRASS", coins: -10_000, mark: 0.46 }], orders };
  assert.equal(mayOpen(view, "GRASS", false), true);
  assert.equal(Math.round(orders[0].size * 10) / 10, 38837.5);
  /* Counted whole when the stream is unread: more is left, never less — the risk sum is the higher one. */
  const whole = watchTwapOrders([{ twapId: 1, coin: "GRASS", isBuy: true, size: grass.size, executed: 0, reduceOnly: false, running: true }], () => 0.46);
  assert.ok(accountRisk({ positions: view.positions, orders: whole }) > accountRisk(view));
});

test("what is left: never under zero, no dust of the subtraction", () => {
  assert.equal(twapLeft(3500, 1055.3), 2444.7);
  assert.equal(twapLeft(0.3, 0.1), 0.2);
  assert.equal(twapLeft(1, 1), 0);
  assert.equal(twapLeft(1, 1.5), 0);
});

test("a kept stream list: what it says is left stands until the history ends the TWAP after it was read", () => {
  const stream = parseTwapStates(STATES).twaps;
  const history = parseTwapHistory(RUNNING);
  const [a, b] = history.filter((w) => twapPhase(w.status) !== "ended");
  const keptAt = Math.max(a.at, b.at) + 60_000;
  /* Nothing ended since: the kept list says what is left of each, as a fresh one would. */
  const same = twapsStanding({ history, states: stream, statesAt: keptAt });
  assert.deepEqual(same.map((t) => [t.twapId, t.left, t.from]), [[2653855, 2738.93, "both"], [2646617, 2444.7, "both"]]);
  /* One ended after the list was read: over, whatever the older list says. */
  const ended = { ...a, status: "finished", at: keptAt + 1_000, executed: a.size };
  const after = parseTwapHistory([...RUNNING, { time: ended.at / 1_000, twapId: ended.twapId, state: { coin: a.coin, side: "B", sz: String(a.size), executedSz: String(a.size), executedNtl: "0", minutes: a.minutes, reduceOnly: false, randomize: false, timestamp: a.startedAt, user: "0x1111111111111111111111111111111111111111" }, status: { status: "finished" } }]);
  assert.deepEqual(twapsStanding({ history: after, states: stream, statesAt: keptAt }).map((t) => t.twapId), [2646617]);
  /* Read fresh (no time given), the same pair still counts it: the two reads are a moment apart, one more is the safe side. */
  assert.deepEqual(twapsStanding({ history: after, states: stream }).map((t) => t.twapId).sort(), [2646617, 2653855]);
  /* Ended before the list was read and the list still names it: counted, as with a fresh read. */
  assert.deepEqual(twapsStanding({ history: after, states: stream, statesAt: ended.at + 1 }).map((t) => t.twapId).sort(), [2646617, 2653855]);
});

test("twapsRead: complete when the stream was read or the history is whole — a cut history with no stream is not", () => {
  assert.deepEqual(twapsRead({ historyCut: false, stream: "live" }), { complete: true, sent: "live", historyCut: false, ageMs: 0, history: true });
  assert.deepEqual(twapsRead({ historyCut: true, stream: "kept", ageMs: 42_000 }), { complete: true, sent: "kept", historyCut: true, ageMs: 42_000, history: true });
  assert.deepEqual(twapsRead({ historyCut: false, stream: "unread" }), { complete: true, sent: "unread", historyCut: false, ageMs: null, history: true });
  assert.deepEqual(twapsRead({ historyCut: true, stream: "unread" }), { complete: false, sent: "unread", historyCut: true, ageMs: null, history: true });
  /* The history itself unread: never complete — only the stream names a TWAP, and one that began since its list could be missing. */
  for (const stream of ["live", "kept", "unread"]) assert.equal(twapsRead({ historyCut: false, stream, history: false }).complete, false, stream);
  assert.equal(TWAP_KEPT_MS, 300_000);
});
