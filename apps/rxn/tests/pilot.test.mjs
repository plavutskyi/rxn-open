import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { sourceFiles, specifiersOf } from "./guard.mjs";

/**
 * The autopilot comes with its own build flag only: rxn.gg/autopilot reaches its body through the door, behind
 * a build that trades and names `RXN_PILOT`; the terminal reaches its executor through one condition written out in
 * `Root.tsx`. A build without the flag — rxn.gg's — carries none of the autopilot's code, and its signer (the engine's
 * gate) is reached from the autopilot alone. The live grid's store is not the autopilot's: «Stop all» cancels the grid's
 * lines by their tag from Hyperliquid's list, and the grid's tab stops on its own.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");

function target(file, spec) {
  if (spec.startsWith("@/")) return rel(resolve(ROOT, spec.slice(2))).replace(/\.tsx?$/, "");
  if (spec.startsWith(".")) return rel(resolve(dirname(join(ROOT, file)), spec)).replace(/\.tsx?$/, "");
  return null;
}

test("the autopilot's one way in is RXN_PILOT or RXN_SHADOW on, written out as a constant, and a chunk loaded only behind it", () => {
  assert.match(read("components/trading/door.tsx"), /^export const PilotDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' && \(process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' \|\| process\.env\.NEXT_PUBLIC_RXN_SHADOW === 'on'\) \? dynamic\(\(\) => import\('\.\/Autopilot'\), \{ ssr: false \}\) : null;$/m);
  assert.match(read("components/trading/Root.tsx"), /^const PilotRunner = process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' \|\| process\.env\.NEXT_PUBLIC_RXN_SHADOW === 'on' \? dynamic\(\(\) => import\('\.\.\/pilot\/Runner'\), \{ ssr: false \}\) : null;$/m);
  const reach = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (file.startsWith("components/pilot/") || file.startsWith("lib/pilot/")) continue;
    for (const spec of specifiersOf(readFileSync(path, "utf8"))) {
      const to = target(file, spec);
      if (to && (to.startsWith("components/pilot/") || to.startsWith("lib/pilot/"))) reach.push(`${file} → ${spec}`);
    }
  }
  /* «Follow»: its two doors, behind the autopilot's own switch too (`tests/door.test.mjs`). */
  assert.match(read("components/trading/door.tsx"), /^export const FollowSignDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' && process\.env\.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' \? dynamic\(\(\) => import\('\.\/FollowSign'\), \{ ssr: false \}\) : null;$/m);
  assert.match(read("components/trading/door.tsx"), /^export const FollowRunsDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' && process\.env\.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' \? dynamic\(\(\) => import\('\.\/FollowRuns'\), \{ ssr: false \}\) : null;$/m);
  /* A live DCA started from /bots: its start window is a chunk loaded only behind the autopilot's switch. */
  assert.match(read("components/trading/BotsLive.tsx"), /^const DcaLiveStart = process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' \? dynamic\(\(\) => import\('\.\/DcaLiveStart'\)/m);
  assert.deepEqual(reach.sort(), ["components/trading/Autopilot.tsx → ../pilot/Pilot", "components/trading/DcaLiveStart.tsx → @/lib/pilot/sign", "components/trading/DcaLiveStart.tsx → @/lib/pilot/store", "components/trading/FollowRuns.tsx → ../pilot/FollowRuns", "components/trading/FollowSign.tsx → ../pilot/FollowSign", "components/trading/Root.tsx → ../pilot/Runner"]);
});

test("the autopilot's signer — the engine's gate — is reached from the autopilot alone; the live grid's store never", () => {
  const reach = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    for (const spec of specifiersOf(readFileSync(path, "utf8"))) {
      const to = target(file, spec);
      if (to === "engine/pilot-sign" && !file.startsWith("lib/pilot/") && !file.startsWith("engine/")) reach.push(`${file} → ${spec}`);
      if (to === "lib/trading/algo/grid-store" && (file.startsWith("lib/pilot/") || file.startsWith("components/pilot/"))) reach.push(`${file} → ${spec}`);
    }
  }
  assert.deepEqual(reach, []);
});

test("every order of a run goes through the gated signer: the store's engine signs with gatedSign, and checks each send with the same gate first", () => {
  const store = read("lib/pilot/store.ts");
  /* The engine is the bots' own (`bot-engine.ts`: `gatedSign` at every signature — its behaviour in `bot-engine.test.mjs`). */
  /* Hyperliquid's own rules read through the page's tick reader: never out of the reserve kept for the way out. */
  assert.match(store, /const made = botEngine\(io, gateNow, VENUE_RULES, \(body, signal\) => info\(body, signal, hlFetchTick\)\);/);
  assert.equal((store.match(/new IntentEngine\(|botEngine\(io/g) ?? []).length, 1, "one engine, gated");
  assert.match(read("lib/pilot/bot-engine.ts"), /const gated = \{ \.\.\.io, sign: gatedSign\(io\.sign, gate\) \};/);
  /* The gate at the signature: the run the action names, what was read last, the action's own cloids left out of what rests. */
  /* A copy's action («Follow») under the copy's own gate, set by its store alone — and only in a build with RXN_FOLLOW; any other, a bot's. */
  assert.match(store, /const gateNow = \(action: unknown\): PilotGate \| null => \{\n    const copy = copyHooks\?\.gate\(action\);\n    return copy !== undefined \? copy : runGate\(runOfAction\(action\), gateRead\(\), actionCloids\(action\)\);\n  \};/);
  assert.equal((store.match(/copyHooks = hooks;/g) ?? []).length, 1, "the copies' hooks are set in one place");
  const follow = read("lib/pilot/follow-store.ts");
  assert.equal((follow.match(/setCopyHooks\(/g) ?? []).length, 1);
  assert.match(follow, /^  if \(FOLLOW && PILOT\) setCopyHooks\(\{ gate: gateOf, closeAll, ownsBook \}\);$/m, "registered only with RXN_FOLLOW and RXN_PILOT");
  /* The copies' store is loaded only behind the flag: no static import of it on the autopilot's page. */
  assert.match(read("components/pilot/Pilot.tsx"), /^const FollowRuns = process\.env\.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' \? dynamic\(\(\) => import\('\.\/FollowRuns'\), \{ ssr: false \}\) : null;$/m);
  assert.doesNotMatch(read("components/pilot/Pilot.tsx"), /^import FollowRuns/m);
  /* «Stop all and close» closes a copy's own coins, never a whole market by a copy's stop. */
  assert.doesNotMatch(store, /taggedWith\(o\.cloid, \[PILOT_TAG, COPY_TAG\]\)\) (botCoins|stopCoins)/);
  assert.match(store, /const copies = await copyHooks\?\.closeAll\(\);/);
  const check = store.indexOf("const refusal: PilotRefusal | null = gate ? pilotSignProblem(action, gate)");
  const written = store.indexOf("run = sentRun(run, what, Date.now());");
  assert.ok(check > 0 && written > check, "checked before it is written down and sent");
  assert.ok(store.indexOf("const gate = runGate(run, gateRead(), actionCloids(action));") > 0 && store.indexOf("const gate = runGate(run, gateRead(), actionCloids(action));") < check);
  /* Every run written back goes through mergeRun: a stopped run is never brought back by a step that awaited. */
  assert.match(store, /const merged = mergeRun\(find\(run\.runId\), run\);/);
  assert.doesNotMatch(store, /set\(\{ runs: get\(\)\.runs\.map\(\(r\) => \(r\.runId === run\.runId \? run : r\)\) \}\)/, "no write past mergeRun");
  /* Two lanes: a way out never waits behind an entry; «Stop all» holds the steps. */
  assert.match(store, /const entryLane = lane\(\);\s+const exitLane = lane\(\);/);
  assert.match(store, /return \(opens \? entryLane : exitLane\)\(/);
  assert.match(store, /if \(ticking \|\| !owner \|\| !executor \|\| !get\(\)\.driving \|\| get\(\)\.stopping\) return;/);
  assert.doesNotMatch(store, /useTrading\.getState\(\)\.tools\(\)\??\.(place|cancel|modify|close|panic|algoOrder|placeGridOrders)/, "nothing of the autopilot is sent through the ticket's own tools");
});

test("the store: a refused send lets go of what it wrote, the pace follows runBusy, and no stop is left behind", () => {
  const store = read("lib/pilot/store.ts");
  /* Refused before it went, or in the signing call: the run is told which send, so its buy is not left resting. */
  assert.match(store, /if \(refusal\) return put\(refusedRun\(run, refusal, Date\.now\(\), what\)\);/);
  assert.match(store, /error instanceof PilotRefused \? refusedRun\(now, error\.refusal, Date\.now\(\), what\)/);
  /* The account read often only while something is on its way — a run on hold or paused is not. */
  assert.match(store, /const busy = live\.some\(\(r\) => runBusy\(r, Date\.now\(\), stale\.has\(r\.runId\)\)\);/);
  assert.match(store, /runBusy\(run, Date\.now\(\), stale\.has\(runId\)\) \? MONEY_BUSY_MS : MONEY_CALM_MS/);
  /* The bots' stops left on a flat market go: each tick, «Stop», «Stop all» (after its close) and a new run's start. */
  assert.ok((store.match(/await clearLeft\(/g) ?? []).length >= 2, "the tick and the start");
  assert.ok((store.match(/await sweepLeft\(owner\)/g) ?? []).length >= 2, "«Stop» and «Stop all»");
  assert.ok(store.indexOf("const swept = await sweepLeft(owner);") > store.indexOf("if (close) {"), "after «…and close»");
  assert.match(store, /stopsLeft\(run, lite, positions\.get\(run\.coin\) \?\? 0, liveCoins\.has\(run\.coin\)\)/);
  /* «Stop all» ends only on two empty reads a moment apart — the page's own step, `cancel-until-gone.ts`. */
  assert.match(read("lib/pilot/cancel-until-gone.ts"), /if \(empty >= 2\) return \{ cancelled, rounds: round, left: 0, read \};/);
  assert.match(store, /cancelsUntilGone\(\{ read: \(\) => readOpenOrders\(owner, '', undefined, 'trade'\)/);
});

test("the page's notes of the first live run: ended runs' money is read to the end, «Stop all» counts what the last list holds, the list's refusal has its own words", () => {
  const store = read("lib/pilot/store.ts");
  /* A run that ended is not let go with its last fills unread: the tick goes on while one is unsettled, and reads its fills. */
  assert.match(store, /const unsettled = get\(\)\.runs\.filter\(\(r\) => r\.status === 'stopped' && !r\.settledAt\);/);
  assert.match(store, /ids\.length === 0 && watched\.length === 0 && unsettled\.length === 0/);
  assert.match(store, /put\(moneyRead\(ended, /);
  assert.match(store, /unsettled\.some\(\(r\) => runSettling\(r, Date\.now\(\)\) \|\| flatFresh\(r\.runId\)\)/, "read often for a moment after an end — and after its market went flat later");
  /* «Stop all»: the stops it names as kept are those of the list read after its close and its sweep. */
  assert.match(store, /kept: stopAllKept\(kept, swept\.orders, swept\.off, \[PILOT_TAG, GRID_TAG, COPY_TAG\]\)/);
  assert.doesNotMatch(store, /kept: Math\.max\(0, kept - off\)/);
  const launch = read("components/pilot/Launch.tsx");
  assert.doesNotMatch(launch, /tb\('limits', \{ code: offList \}\)/, "a market off the list is not «the limits refuse it»");
  assert.match(launch, /t\('offList', /);
  assert.match(launch, /marketDayRefusal\(/, "the picker lists the markets whose day passes the list");
  assert.match(launch, /runStillOn\(/, "«Started» goes with the run");
  const page = read("components/pilot/Pilot.tsx");
  assert.match(page, /heldAfterEnd\(\{ settled: Boolean\(run\.settledAt\), own: held\.coins, venue \}\)/, "a settled run holds nothing: its result is what it realised");
  assert.match(page, /<Stats loss=\{loss\} limit=\{run\.mandate\.maxLossUsd\} fees=\{run\.fees\} funding=\{fundingNet\} \/>/, "what is lost and what stands at risk — two figures under the meter");
});

test("after a live run: «Stop all and close» says what it could not close and why, a stopped run that still holds says so, and the money is read on from the last row", () => {
  const store = read("lib/pilot/store.ts");
  /* The answer carries what was asked to close and what was not, each with the reason from Hyperliquid's own answer. */
  assert.match(store, /export type StopAllAnswer = Readonly<\{[^}]*asked: number;[^}]*unclosed: readonly Unclosed\[\];/);
  assert.match(store, /closeOutcome\(\{ asked: Number\(o\.size\), lot: [^,]+, said \}\)/);
  assert.match(store, /closeAsked\(/);
  assert.doesNotMatch(store, /await wayOut\(\{ kind: 'place', orders: \[order\], grouping: 'na'[^)]*\)\)\) closed \+= 1/, "a close is not «closed» because the action was taken");
  /* What Hyperliquid holds on each market, as the page last read it: the card's word on an ended run's position. */
  assert.match(store, /holds: Readonly<Record<string, number>> \| null;/);
  /* The money: from the last row seen, both for a live run and an ended one — never `fillsSince(run.startedAt)`. */
  assert.doesNotMatch(store, /fillsSince\(run\.startedAt\)|fundingSince\(run\.startedAt\)/);
  assert.equal((store.match(/tools!?\.fillsSince\(from\.fills\), tools!?\.fundingSince\(from\.funding\)/g) ?? []).length, 2, "the live run's read and the ended run's");
  assert.equal((store.match(/moneyRead\(/g) ?? []).length, 2);
  const page = read("components/pilot/Pilot.tsx");
  assert.match(page, /t\('stopUnclosed', /);
  assert.match(page, /const coins = stopped \? heldAfterEnd\(\{ settled: Boolean\(run\.settledAt\), own: held\.coins, venue \}\) : held\.coins;/);
  assert.match(page, /open: \{ coins, mark, stop: held\.stop/, "what it still holds stands at risk to its stop, stopped or not");
  assert.match(page, /t\('stillOpen', /);
});

test("no technical text on the autopilot's page: a card is figures and a journal in words — the executor's record one press deeper", () => {
  const parts = read("components/pilot/parts.tsx");
  const page = read("components/pilot/Pilot.tsx");
  const shadow = read("components/pilot/Shadow.tsx");
  /* The card's journal is the lines' words; the codes are only inside the second disclosure. */
  assert.match(parts, /lineWords\(line, \{ bot: run\.bot, stopLine \}\)/);
  const raw = parts.indexOf('data-testid="pilot-journal-raw"');
  assert.ok(raw > 0 && parts.search(/<span>\s*\{line\.what\}/) > raw, "a line's code is shown only as recorded, one press deeper");
  for (const [name, source] of [["Pilot.tsx", page], ["Shadow.tsx", shadow]]) {
    assert.doesNotMatch(source, /\{line\.what\}/, `${name} writes a journal line's code on the card`);
    assert.match(source, /<Journal run=\{run\}/, name);
    assert.match(source, /<Stats loss=\{loss\}/, name);
  }
  /* The signer's own English is never the card's text. */
  assert.doesNotMatch(page, /\{run\.words\}/);
  /* What is rarely needed waits behind its own question. */
  assert.match(page, /<details className=\{p\.other\} data-testid="pilot-other-devices"/);
  const launch = read("components/pilot/Launch.tsx");
  assert.match(launch, /<dl className=\{g\.rows\} data-testid="pilot-mandate-words">/, "the limits as rows");
  assert.match(launch, /<details className=\{p\.more\} data-testid="pilot-more">/, "what explains them behind «How it works»");
  assert.doesNotMatch(launch, /stepOf/);
});

test("in a tab: shadow runs DCA and Trend from a browser tab on paper; live stays the desktop app's — the stores, the launch and the card say so", () => {
  const live = read("lib/pilot/store.ts");
  const shadow = read("lib/pilot/shadow-store.ts");
  const launch = read("components/pilot/Launch.tsx");
  const card = read("components/pilot/Shadow.tsx");
  /* The live start asks the host as live; the shadow's start asks it on paper. */
  assert.match(live, /if \(hostProblem\(launch\.bot, get\(\)\.host, \[launch\.coin\]\)\) return no\('HOST'/);
  assert.match(shadow, /if \(hostProblem\(launch\.bot, get\(\)\.host, \[launch\.coin\], 'paper'\)\) return no\('HOST'/);
  /* The live executor's gate is never paper; only the shadow's says it. */
  assert.doesNotMatch(live, /paper: true/);
  assert.match(read("lib/pilot/shadow.ts"), /paper: true,/);
  /* The launch: a bot is offered where shadow or live can run it; the signature only where live can. */
  assert.match(launch, /hostProblem\(id, host, \[coin\], 'paper'\)/);
  assert.match(launch, /const liveHere = /);
  /* The card of a shadow in a tab says, once, that it runs while the tab is open. */
  assert.match(card, /run\.host === 'tab'/);
  assert.match(card, /t\('tabNote'\)/);
});

test("in a tab: «Go live» asks the host before the wallet signs; the tab's own words for real money; no live limit where live cannot run; a paper gate's code apart from the shadow's", () => {
  const golive = read("components/pilot/GoLive.tsx");
  const launch = read("components/pilot/Launch.tsx");
  const card = read("components/pilot/Shadow.tsx");
  /* 1. «Go live» from a tab: not ready before any signature — the wallet never signs a mandate the start would refuse. */
  assert.match(golive, /const liveHere = hostProblem\(run\.bot, host, \[run\.coin\]\) === null;/);
  assert.match(golive, /const ready = PILOT && keyed && liveHere && !limit && shadow\.gate\.ready;/);
  assert.match(golive, /t\('liveDesktop'\)|tp\('liveDesktop'\)/);
  /* 2. Real money from a tab has its own words; «Runs in the RXN desktop app» stays the bot choice's alone. */
  assert.match(card, /tp\('liveDesktop'\)/);
  assert.doesNotMatch(card, /hostDesktop/);
  assert.match(launch, /data-testid="pilot-live-desktop">\s*\{t\('liveDesktop'\)\}/);
  assert.equal((launch.match(/hostDesktop/g) ?? []).length, 1, "the bot choice alone");
  /* 3. The live limits only where live may run: a tab never shows real money's refusal on the mandate step. */
  assert.match(launch, /const limit = mandate && keyed && bot !== null && liveHere\(bot\) \? launchProblem\(/);
  /* 4. A paper gate refuses as PAPER_GATE: the shadow's own PAPER is its paper book not opening. */
  const sign = read("engine/pilot-sign.ts");
  assert.match(sign, /no\("RUN", "PAPER_GATE",/);
  assert.doesNotMatch(sign, /no\("RUN", "PAPER",/);
});
