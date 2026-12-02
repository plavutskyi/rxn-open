import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { draftMandate, paramsHash } from "../../engine/mandate.ts";
import { COPY_TAG } from "../../engine/follow.ts";
import { PILOT_TAG } from "../../engine/pilot.ts";
import { CHASE_TAG } from "../algo-tags.ts";
import { GRID_TAG } from "../trading/algo/grid.ts";
import { botKindOf, botWhere, chaseLive, DESK_JOURNAL_KEPT, DESK_WHATS, deskLine, deskWhole, emptyDesk, gridLive, keptChases, liveBots, parseDesk, reconcile, stopLeftOf, trayWords, twapsToStop, writtenCloids } from "./desktop.ts";
import { stopLeftWords } from "./desk-state.ts";
import { format } from "../../i18n/icu.ts";
import { LOCALE_INFO } from "../../i18n/config.ts";
import { journalWhole, withLine } from "./journal.ts";
import { claimExecutor, desktopLiveOf, desktopPilotOf } from "./lease.ts";
import { appKeepsBots, CHASES_CHANNEL, CHASES_KEPT, gridHandle, onGridHandle, setGridHandle, whereHostOf } from "../bots-where.ts";
import { answeredRun, newRun, parseRun, pilotTick, sendCloids, sentRun } from "./runner.ts";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const AGENT = "0x2222222222222222222222222222222222222222";
const NOW = Date.parse("2026-11-12T12:00:00Z");
const DAY = 86_400_000;
const SIG = `0x${"00".repeat(65)}`;
const cloid = (tag, n = 1) => `0x${tag}${String(n).padStart(32 - tag.length, "0")}`;

// ---------- Where a bot runs ----------

test("where a bot runs, one line: the app with the tray keeps it with the window closed; a tab, while it is open", () => {
  assert.equal(botWhere({ host: "desktop", driving: true, offScreen: true }), "app");
  assert.equal(botWhere({ host: "desktop", driving: false, offScreen: true }), "app", "another window of the same app drives: still the app on this computer");
  assert.equal(botWhere({ host: "desktop", driving: true, offScreen: false }), "window", "an app without the tray: the bot stops with its window");
  assert.equal(botWhere({ host: "desktop", driving: false, offScreen: false }), "elsewhere");
  assert.equal(botWhere({ host: "tab", driving: true, offScreen: false }), "tab");
  assert.equal(botWhere({ host: "tab", driving: false, offScreen: false }), "elsewhere");
  assert.equal(botWhere({ host: "tab", driving: true, offScreen: true }), "tab", "a browser never keeps a tab off the screen");
});

test("the line and the tray speak every language of the site: the same keys, the count in its plural", async () => {
  const en = (await import("../../i18n/messages/en/botsWhere.ts")).default;
  const keys = Object.keys(en).sort();
  assert.deepEqual(keys, ["app", "awayBody", "awayTitle", "details", "elsewhere", "leftChase", "leftGrid", "leftTwaps", "leftTwapsUnread", "stopAllLine", "stopAllLineShadow", "stopAllNote", "stopAllNoteShadow", "stopLeft", "tab", "trayOpen", "trayQuit", "trayRunning", "trayStopAll", "window"]);
  for (const locale of ["uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) {
    const words = (await import(`../../i18n/messages/${locale}/botsWhere.ts`)).default;
    assert.deepEqual(Object.keys(words).sort(), keys, locale);
    for (const key of keys) assert.ok(words[key].trim().length > 0, `${locale}.${key}`);
    assert.match(words.trayRunning, /\{n, plural,/, `${locale}: the count in its own plural`);
    for (const key of ["app", "tab", "window", "elsewhere"]) assert.doesNotMatch(words[key], /lease|executor|cloid|webview|IPC|tauri/i, `${locale}.${key}: no technical words`);
    assert.notEqual(words.app, en.app, `${locale}: written, not copied`);
    /* «Stop all» said exactly: RXN's TWAPs only, and the shadows' words beside it. */
    assert.ok(words.stopAllNote.includes("TWAP") && words.stopAllNote.includes("RXN"), `${locale}: the TWAPs it cancels are RXN's`);
    assert.ok(words.stopAllNoteShadow.includes("TWAP") && words.stopAllNoteShadow.length > words.stopAllNote.length, `${locale}: the shadows' note says the same, and that the shadows go on`);
  }
  for (const locale of ["en", "uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) {
    const index = readFileSync(new URL(`../../i18n/messages/${locale}/index.ts`, import.meta.url), "utf8");
    const at = ["import botsNext ", "import botsWhere ", "import bridge "].map((line) => index.indexOf(line));
    assert.ok(at[0] >= 0 && at[0] < at[1] && at[1] < at[2], `${locale}: in its alphabetical place`);
    assert.equal(index.match(/^ {2}botsWhere,$/gm)?.length, 1, `${locale}: registered once`);
  }
  /* «Also with its window closed» said honestly: the bots run on only while RXN stays on a trading page. */
  assert.match(en.app, /also with its window closed, while RXN stays on a trading page/);
  assert.match((await import("../../i18n/messages/uk/botsWhere.ts")).default.app, /поки RXN лишається на торговій сторінці/);
  assert.match((await import("../../i18n/messages/ru/botsWhere.ts")).default.app, /пока RXN остаётся на торговой странице/);
  const said = trayWords((key, vars) => (vars ? `${key}:${vars.n}` : key), 3);
  assert.deepEqual(said, { open: "trayOpen", stopAll: "trayStopAll", quit: "trayQuit", running: "trayRunning:3", awayTitle: "awayTitle", awayBody: "awayBody" });
});

test("what «Stop all» could not stop, one line in every language: each grid and chase by its market, the TWAPs counted in their plural", async () => {
  const left = { grids: ["BTC"], chases: ["xyz:TSLA"], twaps: 2, twapsUnread: true };
  for (const [locale, info] of Object.entries(LOCALE_INFO)) {
    const words = (await import(`../../i18n/messages/${locale}/botsWhere.ts`)).default;
    const line = stopLeftWords(left, (key, vars) => format(words[key], vars, info.intl));
    assert.ok(line.includes("BTC") && line.includes("TSLA") && !line.includes("xyz:"), `${locale}: each market by its own symbol — ${line}`);
    assert.ok(line.includes("TWAP") && /2/.test(line), `${locale}: the TWAPs not cancelled, counted`);
    assert.doesNotMatch(line, /[{}]/, `${locale}: every placeholder said`);
    assert.match(words.leftTwaps, /\{n, plural,/, `${locale}: the TWAPs in their own plural`);
    const one = stopLeftWords({ grids: [], chases: ["ETH"], twaps: 0, twapsUnread: false }, (key, vars) => format(words[key], vars, info.intl));
    assert.ok(one.includes("ETH") && !one.includes("TWAP"), `${locale}: only what was left is named — ${one}`);
  }
});

test("what «Stop all» could not stop: of the bots it asked to stop, those still running — a chase another tab drives too", () => {
  const grids = [{ coin: "BTC", state: "running" }, { coin: "ETH", state: "stopped" }, { coin: "SOL", state: "stopping" }, { coin: "DOGE", state: "running" }];
  const chases = [
    { id: "a", state: "paused", plan: { coin: "ETH" } },
    { id: "b", state: "running", away: true, plan: { coin: "xyz:TSLA" } },
    { id: "c", state: "stopped", plan: { coin: "BTC" } },
    { id: "d", state: "running", plan: { coin: "AVAX" } },
  ];
  const left = stopLeftOf({ grids, chases, gridCoins: new Set(["BTC", "ETH", "SOL"]), chaseIds: new Set(["a", "b", "c"]), twapsLeft: 0, twapsUnread: false });
  assert.deepEqual(left, { grids: ["BTC", "SOL"], chases: ["ETH", "xyz:TSLA"], twaps: 0, twapsUnread: false }, "a grid still stopping is not stopped yet; a bot started after the press is not counted");
  assert.equal(stopLeftOf({ grids, chases, gridCoins: new Set(["ETH"]), chaseIds: new Set(["c"]), twapsLeft: 0, twapsUnread: false }), null, "everything asked stopped: nothing to say");
  assert.deepEqual(stopLeftOf({ grids: [], chases: [], gridCoins: new Set(), chaseIds: new Set(), twapsLeft: 1, twapsUnread: false }), { grids: [], chases: [], twaps: 1, twapsUnread: false }, "a TWAP whose cancel was refused");
  assert.deepEqual(stopLeftOf({ grids: [], chases: [], gridCoins: new Set(), chaseIds: new Set(), twapsLeft: 0, twapsUnread: true }), { grids: [], chases: [], twaps: 0, twapsUnread: true }, "the TWAPs not read: none was cancelled");
  assert.equal(gridLive({ state: "paused" }), true);
  assert.equal(chaseLive({ state: "paused" }), true, "a chase waiting for its «Resume» is stopped too");
  assert.equal(chaseLive({ state: "done" }), false);
});

test("the chases another tab wrote down, read for a page without the chases' store: the account's, each another tab's", () => {
  const chase = (id, state, coin = "BTC") => ({ id, owner: ACCOUNT, plan: { coin, isBuy: true, total: 1, cap: 1, takeAfterMs: null }, filled: 0, resting: 0, cloid: "0x00000000000000000000000000000001", price: 1, sending: null, placedAt: 1, moves: 0, refusals: 0, lastMoveAt: 1, startedAt: 1, state, words: null });
  const record = { [ACCOUNT]: { a: chase("a", "running"), b: chase("b", "paused", "xyz:TSLA"), bad: { id: "bad" }, nul: null }, [AGENT]: { z: chase("z", "running") } };
  const mine = keptChases(record, ACCOUNT);
  assert.deepEqual(mine, [
    { id: "a", state: "running", away: true, plan: { coin: "BTC" }, cloid: "0x00000000000000000000000000000001", sending: null },
    { id: "b", state: "paused", away: true, plan: { coin: "xyz:TSLA" }, cloid: "0x00000000000000000000000000000001", sending: null },
  ], "a record without its market or state is no chase");
  assert.deepEqual(stopLeftOf({ grids: [], chases: mine, gridCoins: new Set(), chaseIds: new Set(["a", "b"]), twapsLeft: 0, twapsUnread: false }), { grids: [], chases: ["BTC", "xyz:TSLA"], twaps: 0, twapsUnread: false });
  assert.equal(liveBots({ pilot: { driving: true, runs: [] }, copies: [], grids: [], chases: mine }), 0, "another tab's chases are not this page's bots");
  assert.deepEqual(keptChases({}, ACCOUNT), [], "every chase over: the account's record taken off");
  for (const raw of [null, undefined, "x", 1, [], { [ACCOUNT]: "x" }]) assert.deepEqual(keptChases(raw, ACCOUNT), []);
  assert.equal(CHASES_KEPT, "rxn.chases.v3", "the record the chases' store has kept since its third version");
  assert.equal(CHASES_CHANNEL, "rxn.chases");
});

// ---------- How many bots the page drives ----------

test("the bots the app keeps running with its window closed: those this page drives and that still have work", () => {
  const input = {
    pilot: { driving: true, runs: [{ status: "running" }, { status: "paused" }, { status: "stopping" }, { status: "stopped" }] },
    copies: [{ status: "running" }, { status: "stopped" }],
    grids: [{ state: "running" }, { state: "paused" }, { state: "stopped" }, { state: "running", away: true }],
    chases: [{ state: "running" }, { state: "paused" }, { state: "done" }, { state: "running", away: true }],
  };
  assert.equal(liveBots(input), 3 + 1 + 2 + 1);
  assert.equal(liveBots({ ...input, pilot: { ...input.pilot, driving: false } }), 2 + 1, "runs and copies another window drives are not this page's");
  assert.equal(liveBots({ pilot: { driving: true, runs: [] }, copies: [], grids: [], chases: [{ state: "paused" }] }), 0, "a paused chase waits for the person: it keeps nothing open");
});

test("a «Stop all» on its way is one bot at least: its runs read «stopped» while it still cancels, and the app must not close then", () => {
  const ended = { pilot: { driving: true, runs: [{ status: "stopped" }] }, copies: [], grids: [{ state: "stopped" }], chases: [] };
  assert.equal(liveBots(ended), 0, "nothing on its way: nothing keeps the app");
  assert.equal(liveBots({ ...ended, stopping: true }), 1, "the stop on its way keeps it");
  assert.equal(liveBots({ ...ended, pilot: { driving: false, runs: [] }, stopping: true }), 1, "a page that does not drive the runs still stops its grids and chases");
  assert.equal(liveBots({ ...ended, grids: [{ state: "running" }, { state: "stopping" }], stopping: true }), 2, "never fewer than the bots themselves");
});

// ---------- Found again after a restart ----------

test("after a restart the bots' orders are found by their cloid tags: this page's own, another executor's, and the person's not counted", () => {
  const mine = [cloid(PILOT_TAG, 1), cloid(GRID_TAG, 2), cloid(CHASE_TAG, 3), cloid(COPY_TAG, 4)];
  assert.deepEqual(mine.map(botKindOf), ["pilot", "grid", "chase", "copy"]);
  assert.equal(botKindOf(`0x${"ab".repeat(16)}`), null, "the person's own order");
  assert.equal(botKindOf(null), null);
  assert.equal(botKindOf("0x72786e70"), null, "a tag alone is no cloid");
  const written = writtenCloids({
    runs: [{ written: [mine[0].toUpperCase()] }],
    copies: [{ written: [mine[3]] }],
    grids: [{ orders: { [mine[1]]: {} } }],
    chases: [{ cloid: mine[2], sending: null }],
  });
  assert.ok(written.has(mine[0]), "lower case");
  const orders = [...mine.map((c, i) => ({ coin: i % 2 ? "ETH" : "BTC", cloid: c })), { coin: "SOL", cloid: cloid(PILOT_TAG, 9) }, { coin: "BTC", cloid: null }, { coin: "BTC", cloid: `0x${"cd".repeat(16)}` }];
  const found = reconcile(orders, written);
  assert.deepEqual(found.found, { pilot: 2, copy: 1, grid: 1, chase: 1 });
  assert.equal(found.ours, 4);
  assert.equal(found.foreign, 1);
  assert.deepEqual(found.foreignCoins, ["SOL"], "another executor's bot: its market is not this page's to drive");
});

// ---------- The executor's own journal ----------

test("the executor's journal is a chain of its own: every step a line, a line changed or taken out shows, never a run's line", () => {
  let desk = emptyDesk();
  assert.ok(deskWhole(desk));
  for (const [i, what] of DESK_WHATS.entries()) desk = deskLine(desk, NOW + i, what, { n: i });
  assert.ok(deskWhole(desk));
  assert.equal(deskWhole({ ...desk, journal: desk.journal.filter((_, i) => i !== 1) }), false, "a line taken out");
  assert.equal(deskWhole({ ...desk, journal: desk.journal.map((l, i) => (i === 2 ? { ...l, detail: { n: 9 } } : l)) }), false, "a line changed");
  assert.deepEqual(parseDesk(JSON.parse(JSON.stringify(desk))), desk, "kept and read back whole");
  assert.deepEqual(parseDesk({ ...desk, head: "0x00" }), emptyDesk(), "changed by hand: not continued");
  assert.deepEqual(parseDesk("nonsense"), emptyDesk());
  /* The same words under the run's domain are another chain: an executor's line never passes as a run's. */
  const run = withLine({ journal: [], head: "" }, NOW, "drive", { n: 0 });
  assert.notEqual(run.head, deskLine(emptyDesk(), NOW, "drive", { n: 0 }).head);
  assert.equal(journalWhole({ journal: desk.journal, head: desk.head }), false);
  for (let i = 0; i < DESK_JOURNAL_KEPT + 20; i++) desk = deskLine(desk, NOW + i, "found", { i });
  assert.equal(desk.journal.length, DESK_JOURNAL_KEPT, "the newest kept");
  assert.equal(desk.journal.at(-1).hash, desk.head);
});

test("«Stop all» cancels only the TWAPs RXN started on this device: one started on Hyperliquid's site or anywhere else runs on", () => {
  const twaps = [
    { coin: "BTC", twapId: 7, running: true },
    { coin: "ETH", twapId: 8, running: true },
    { coin: "ETH", twapId: null, running: true },
    { coin: "SOL", twapId: 9, running: false },
  ];
  /* RXN kept 7 and 9 when Hyperliquid answered its ticket (`rxn.twaps.v1`); 8 is the person's on app.hyperliquid.xyz. */
  const rxn = new Set([7, 9]);
  assert.deepEqual(twapsToStop(twaps, rxn).stop.map((t) => t.twapId), [7], "RXN's, still running");
  assert.deepEqual(twapsToStop(twaps, new Set()).stop, [], "none RXN's: none cancelled — not every TWAP of the account");
  assert.deepEqual(Object.keys(twapsToStop(twaps, rxn)), ["stop"], "a TWAP that is not RXN's is not counted as left");
  const wire = readFileSync(new URL("./desktop-wire.ts", import.meta.url), "utf8");
  assert.match(wire, /twapsToStop\(all, ours\)/, "the wire hands over the ids RXN kept");
  assert.match(wire, /const ours = rxnTwapIds\(trading\.owner\)/);
});

test("the app's tray reaches a page only through a bridge that has it: an app before it keeps the old way", () => {
  const live = { lease() {}, release() {}, live() {}, onStopAll() {} };
  const old = { lease() {}, release() {} };
  const win = (pilot, role = "desk") => ({ __RXN_DESKTOP__: { v: 1, role, pilot } });
  assert.equal(desktopLiveOf(win(live)), live);
  assert.equal(desktopLiveOf(win(old)), null, "an app without the tray: closing the window closes it, and the bots with it");
  assert.equal(desktopPilotOf(win(old)), old, "its lease as before");
  assert.equal(desktopLiveOf(win(live, "block")), null, "a block's window drives nothing");
  assert.equal(desktopLiveOf({}), null, "a browser");
});

test("a bot's page knows where it is without the autopilot's code: the app with the tray, an older app, a browser", () => {
  const win = (pilot, role = "desk", v = 1) => ({ __RXN_DESKTOP__: { v, role, pilot } });
  assert.equal(whereHostOf(win(undefined)), "desktop");
  assert.equal(whereHostOf(win(undefined, "block")), "tab");
  assert.equal(whereHostOf(win(undefined, "desk", 2)), "tab", "a bridge it does not know");
  assert.equal(whereHostOf({}), "tab");
  assert.equal(whereHostOf(null), "tab");
  assert.equal(appKeepsBots(win({ live() {}, onStopAll() {}, first: true })), true, "the first desk: closing it leaves the bots running");
  assert.equal(appKeepsBots(win({ lease() {}, release() {} })), false, "an app before the tray");
  assert.equal(appKeepsBots(win({ live() {}, onStopAll() {}, first: true }, "block")), false);
  assert.equal(appKeepsBots({}), false);
});

test("only the window that really stays says «also with its window closed»: another desk window closes for real", () => {
  const win = (first) => ({ __RXN_DESKTOP__: { v: 1, role: "desk", pilot: { live() {}, onStopAll() {}, first } } });
  /* The first desk closed with a bot driven: every window goes off the screen, its page and the others' go on. */
  assert.equal(botWhere({ host: whereHostOf(win(true)), driving: true, offScreen: appKeepsBots(win(true)) }), "app");
  /* A second desk closed: destroyed (`lib.rs` knows only the first desk's close) — the grids and chases it drives stop there. */
  assert.equal(appKeepsBots(win(false)), false, "desk-2: its bots stop with its window");
  assert.equal(appKeepsBots(win(undefined)), false, "a bridge that does not say which window it is: never promised");
  assert.equal(botWhere({ host: whereHostOf(win(false)), driving: true, offScreen: appKeepsBots(win(false)) }), "window", "desk-2 that drives: while this window is open");
  assert.equal(botWhere({ host: whereHostOf(win(false)), driving: false, offScreen: appKeepsBots(win(false)) }), "elsewhere", "desk-2 beside the first desk that drives");
});

test("the live grid's handle reaches the executor from its panel alone, and says when it comes", () => {
  let told = 0;
  const off = onGridHandle(() => (told += 1));
  const handle = { grids: () => [{ coin: "BTC", state: "running", orders: {} }], stop: async () => {}, subscribe: () => () => {} };
  setGridHandle(handle);
  assert.equal(gridHandle(), handle);
  setGridHandle(null);
  off();
  setGridHandle(handle);
  assert.equal(told, 2, "told twice, then let go");
  setGridHandle(null);
  const grid = readFileSync(new URL("../../components/trading/LiveGrid.tsx", import.meta.url), "utf8");
  assert.match(grid, /^if \(BOTS_AWAY\) \{\n  setGridHandle\(\{$/m, "the panel hands it as its chunk loads — only with the bots with the terminal closed");
  assert.match(grid, /\{BOTS_AWAY && grid && grid\.state !== 'stopped' && <BotWhereLine driving=\{!grid\.away\} \/>\}/, "the line under the grid: only with the flag");
  const wire = readFileSync(new URL("./desktop-wire.ts", import.meta.url), "utf8");
  assert.doesNotMatch(wire, /grid-store/, "the executor never reaches the grid's store");
});

// ---------- Tab closed → the app drives → tab opened: no order twice ----------

/** Web Locks as the app's windows share them (one webview environment): one holder a name. */
function fakeLocks() {
  const held = new Set();
  return {
    held,
    request(name, options, callback) {
      if (held.has(name)) return Promise.resolve(callback(null));
      held.add(name);
      return Promise.resolve(callback({ name })).then(() => held.delete(name));
    },
  };
}

/** The RXN app's shell as `src-tauri/src/pilot.rs` and `tray.rs` keep it: one window an account, what each drives, what closing does. */
function fakeApp() {
  const leases = new Map();
  const live = new Map();
  const windows = new Set();
  let token = 0;
  let away = false;
  return {
    windows,
    get away() {
      return away;
    },
    open(label) {
      windows.add(label);
      return {
        lease: async (account) => {
          const holder = leases.get(account);
          if (holder && holder !== label) return { held: false, token: 0 };
          leases.set(account, label);
          return { held: true, token: (token += 1) };
        },
        release: async (account) => {
          if (leases.get(account) === label) leases.delete(account);
        },
        live: async (count) => void live.set(label, count),
        onStopAll: () => () => {},
      };
    },
    total: () => [...live.values()].reduce((a, b) => a + b, 0),
    /** The person closes the first desk: away while a bot is driven (`on_close`), otherwise the app quits and every window goes. */
    closeMain() {
      if (this.total() > 0) {
        away = true;
        return "away";
      }
      this.quit();
      return "quit";
    },
    back() {
      away = false;
    },
    quit() {
      for (const label of windows) {
        for (const [account, holder] of leases) if (holder === label) leases.delete(account);
        live.delete(label);
      }
      windows.clear();
      away = false;
    },
    holder: (account) => leases.get(account) ?? null,
  };
}

/** Hyperliquid as the runs see it: the account's open orders, and every cloid ever placed. */
function fakeVenue() {
  const placed = [];
  const orders = [];
  let oid = 100;
  return {
    placed,
    orders,
    place(send) {
      const legs = sendCloids(send);
      placed.push(...legs);
      /* The entry rests; its stop waits on Hyperliquid for the fill (normalTpsl). */
      const entry = send.place.orders[0];
      orders.push({ coin: "BTC", oid: (oid += 1), cloid: legs[0], side: entry.isBuy ? "buy" : "sell", size: entry.size, filled: 0, reduceOnly: false, trigger: false });
      return [{ kind: "resting", oid }, { kind: "waiting" }];
    },
  };
}

const DCA_P = { coin: "BTC", szDecimals: 5, amountUsd: 20, everyHours: 4, buys: 6, dipSteps: 0, dipShare: 0.02, dipMultiplier: 1, priceCap: 105_000, stopLine: 80_000 };
const mandate = () => ({
  ...draftMandate({ account: ACCOUNT, agent: AGENT, network: "testnet", chainId: 421614, runId: "0x0123456789abcdef", strategy: { id: "dca", version: 1, paramsHash: paramsHash(DCA_P) }, maxLossUsd: 100, stopLine: 80_000, markets: ["BTC"], now: NOW, keyValidUntil: NOW + 7 * DAY }),
  signature: SIG,
});

/**
 * A desk window's page as `store.ts` drives: it claims the account, reads its runs from the app's web storage, and — only
 * while it holds them — steps each run on Hyperliquid's list and sends what the step asks. The same runner, the same
 * leases; the signer is the engine's and is tested apart (`pilot.test.mjs`).
 */
async function page(app, label, storage, locks, venue) {
  const desk = app.open(label);
  const executor = await claimExecutor(ACCOUNT, { locks, desktop: desk, host: "desktop" });
  const runs = () => JSON.parse(storage.get("rxn.pilot.v1") ?? "[]").map(parseRun);
  const keep = (list) => storage.set("rxn.pilot.v1", JSON.stringify(list));
  const self = {
    executor,
    sent: 0,
    where: () => botWhere({ host: "desktop", driving: executor !== null, offScreen: true }),
    start(run) {
      if (!executor) return false;
      keep([...runs(), run]);
      return true;
    },
    async tick(now) {
      if (!executor) return;
      const next = [];
      for (const run of runs()) {
        const step = pilotTick(run, { now, mark: 100_000, bid: 100_000, ask: 100_001, position: 0, orders: venue.orders.filter((o) => o.coin === run.coin), bars: null, equity: 1000 });
        let r = step.run;
        for (const send of step.sends) {
          if (send.kind !== "place") continue;
          r = sentRun(r, send, now);
          r = answeredRun(r, send, venue.place(send), null, now + 50);
          self.sent += 1;
        }
        next.push(r);
      }
      keep(next);
      await desk.live(liveBots({ pilot: { driving: true, runs: next }, copies: [], grids: [], chases: [] }));
    },
    close() {
      executor?.release();
    },
  };
  return self;
}

test("the terminal closed → the app drives → the terminal opened again: one executor, no order sent twice", async () => {
  const app = fakeApp();
  const storage = new Map();
  const locks = fakeLocks();
  const venue = fakeVenue();

  /* The person starts a DCA in the app's terminal: its page drives, its first buy rests on Hyperliquid with its stop. */
  const main = await page(app, "main", storage, locks, venue);
  assert.ok(main.executor);
  assert.ok(main.start(newRun({ bot: "dca", coin: "BTC", asset: 0, szDecimals: 5, host: "desktop", params: DCA_P, mandate: mandate(), leverage: 1, now: NOW })));
  await main.tick(NOW + 1_000);
  assert.equal(venue.orders.length, 1);
  assert.equal(main.where(), "app");

  /* The terminal closed: a bot is driven, so the app goes off the screen and its page goes on — the lease stays where it was. */
  assert.equal(app.closeMain(), "away");
  assert.equal(app.holder(ACCOUNT), "main");
  await main.tick(NOW + 60_000);
  await main.tick(NOW + 120_000);
  assert.equal(venue.orders.length, 1, "the app drives: its buy rests, nothing placed again");

  /* The terminal opened again — another desk window of the app: it shows the bot and can stop it, never drives it. */
  const again = await page(app, "desk-2", storage, locks, venue);
  assert.equal(again.executor, null, "the window off the screen holds the account");
  assert.equal(again.where(), "app", "it says the bot runs in the app on this computer");
  await again.tick(NOW + 130_000);
  assert.equal(again.sent, 0);
  /* From the tray, «Open RXN»: the same page comes back — the same executor, nothing handed over. */
  app.back();
  await main.tick(NOW + 140_000);
  assert.equal(venue.orders.length, 1);

  /* Quit from the tray, then RXN starts again: the next page takes the account and finds the buy it wrote by its cloid. */
  app.quit();
  again.close();
  main.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const restarted = await page(app, "main", storage, locks, venue);
  assert.ok(restarted.executor, "taken again after the restart");
  const [run] = JSON.parse(storage.get("rxn.pilot.v1")).map(parseRun);
  const found = reconcile(venue.orders, writtenCloids({ runs: [run], copies: [], grids: [], chases: [] }));
  assert.deepEqual([found.ours, found.foreign], [1, 0], "its own order, found by its cloid");
  await restarted.tick(NOW + 200_000);
  assert.equal(venue.orders.length, 1, "it goes on from the order it wrote: not placed again");

  assert.equal(new Set(venue.placed).size, venue.placed.length, "no cloid ever placed twice");
  assert.equal(venue.placed.length, 2, "one buy and its stop, once");
  assert.equal(main.sent + again.sent + restarted.sent, 1, "one send in all");
});

test("a browser tab of the same account keeps its own storage and key: the app's orders read as another executor's, never as its own", () => {
  const venue = { orders: [{ coin: "BTC", oid: 1, cloid: cloid(PILOT_TAG, 5) }] };
  const tab = reconcile(venue.orders, writtenCloids({ runs: [], copies: [], grids: [], chases: [] }));
  assert.equal(tab.foreign, 1);
  assert.deepEqual(tab.foreignCoins, ["BTC"]);
  assert.equal(botWhere({ host: "tab", driving: false, offScreen: false }), "elsewhere");
});

test("closing the terminal with no bot driven closes the app, as before", async () => {
  const app = fakeApp();
  const desk = app.open("main");
  await desk.live(0);
  assert.equal(app.closeMain(), "quit");
  assert.equal(app.windows.size, 0);
});
