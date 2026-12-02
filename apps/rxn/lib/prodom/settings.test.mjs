import assert from "node:assert/strict";
import test from "node:test";

import { COLUMNS, COLUMN_MAX, COLUMN_MIN, DEFAULT_SETTINGS, KEYS, bindKey, effectiveSettings, keyAction, keysOf, ownFields, ownWith, settingsOf, widen } from "./settings.ts";

test("a window with nothing kept opens with the defaults: pro scalper columns, pullStack, 3 clusters, hidden retail sidebar, five working sizes", () => {
  const s = settingsOf(undefined);
  assert.deepEqual(s, DEFAULT_SETTINGS);
  assert.deepEqual(s.columns.map((c) => c.key), [...COLUMNS]);
  assert.deepEqual(s.columns.filter((c) => c.on).map((c) => c.key), ["clusters", "tape", "pullStack", "orders", "book", "price"]);
  assert.deepEqual(s.columns.map((c) => c.key).slice(-3), ["orders", "book", "price"]);
  assert.equal(s.rowHeight, 16);
  assert.equal(s.fontScale, 1);
  assert.equal(s.watchOnly, false);
  assert.deepEqual(s.quick.map((q) => `${q.value} ${q.unit}`), ["20 usd", "50 usd", "100 usd", "250 usd", "500 usd"]);
  assert.equal(s.askFirst, false);
  assert.equal(s.panel, false);
  assert.equal(s.theme, "obsidian");
  assert.equal(s.heatmap, true);
  assert.equal(s.wallMeta, true);
  assert.equal(s.sound, false);
  assert.equal(s.levelSound, true);
  assert.equal(s.soundVolume, 75);
  assert.equal(s.tapeSound, false);
  assert.equal(s.showPoc, true);
  assert.equal(s.imbalanceRatio, 3);
});

test("whatever a layout hands back is checked field by field: the broken take their defaults and legacy themes migrate cleanly", () => {
  const s = settingsOf({
    mode: "live",
    group: 3,
    autoCenter: "yes",
    recentreShare: 0.12,
    rowHeight: 99,
    fontScale: 1.15,
    showGrid: false,
    showSpread: false,
    volumeUnit: "coin",
    fullBookUsd: 500_000,
    tapeMinUsd: 1_500,
    tapeHideSmall: true,
    tapeBigUsd: 50_000,
    tapeMergeMs: 100,
    sound: true,
    levelSound: false,
    tapeSound: true,
    soundVolume: 120,
    watchOnly: true,
    theme: "cobalt",
    customColors: { bg: "#101522", ask: "#ff1122", bid: "bad" },
    autoSlPct: 0.35,
    autoTpPct: 1.5,
    autoBePct: 0.25,
    confirm: false,
    clusterMin: 30,
    imbalanceRatio: 4,
    showPoc: false,
    quickIndex: 9,
    density: { mode: "usd", usd: 250_000 },
    extra: 1,
  });
  assert.equal("mode" in s, false);
  assert.equal(s.group, 1);
  assert.equal(s.autoCenter, true);
  assert.equal(s.recentreShare, 0.12);
  assert.equal(s.rowHeight, 28);
  assert.equal(s.fontScale, 1.15);
  assert.equal(s.showGrid, false);
  assert.equal(s.showSpread, false);
  assert.equal(s.volumeUnit, "coin");
  assert.equal(s.fullBookUsd, 500_000);
  assert.equal(s.tapeMinUsd, 1_500);
  assert.equal(s.tapeHideSmall, true);
  assert.equal(s.tapeBigUsd, 50_000);
  assert.equal(s.tapeMergeMs, 100);
  assert.equal(s.sound, true);
  assert.equal(s.levelSound, false);
  assert.equal(s.tapeSound, true);
  assert.equal(s.soundVolume, 100);
  assert.equal(s.watchOnly, true);
  assert.equal(s.theme, "cobalt");
  assert.equal(settingsOf({ theme: "amber" }).theme, "amber");
  assert.equal(settingsOf({ theme: "rxn" }).theme, "obsidian", "legacy default migrates transparently");
  assert.deepEqual(s.customColors, { bg: "#101522", ask: "#ff1122" });
  assert.equal(s.autoSlPct, 0.35);
  assert.equal(s.autoTpPct, 1.5);
  assert.equal(s.autoBePct, 0.25);
  assert.equal(s.askFirst, false);
  assert.equal("confirm" in s, false);
  assert.equal(settingsOf({ confirm: true }).askFirst, false);
  assert.equal(settingsOf({ askFirst: true }).askFirst, true);
  assert.equal(s.clusterMin, 30);
  assert.equal(s.imbalanceRatio, 4);
  assert.equal(s.showPoc, false);
  assert.equal(s.quickIndex, 4);
  assert.equal(s.clusterCount, 3);
  assert.equal(settingsOf({ clusterCount: 9 }).clusterCount, 6);
  assert.deepEqual(s.density, { mode: "usd", usd: 250_000 });
  assert.equal("extra" in s, false);
  assert.deepEqual(settingsOf({ density: { mode: "avg", times: 0.5 } }).density, DEFAULT_SETTINGS.density);
  assert.deepEqual(settingsOf({ density: { mode: "avg", times: 8 } }).density, { mode: "avg", times: 8 });
});

test("columns keep their order; widths held within bounds; the price column always stands", () => {
  const s = settingsOf({ columns: [{ key: "delta", on: false, width: 5 }, { key: "price", on: false, width: 999 }, { key: "nope", on: true }] });
  assert.deepEqual(s.columns.map((c) => c.key), [...COLUMNS]);
  const delta = s.columns.find((c) => c.key === "delta");
  assert.equal(delta.on, false);
  assert.equal(delta.width, COLUMN_MIN);
  const price = s.columns.find((c) => c.key === "price");
  assert.equal(price.on, true);
  assert.equal(price.width, COLUMN_MAX);
  const wider = widen(s.columns, "book", 30);
  assert.equal(wider.find((c) => c.key === "book").width, 82 + 30);
  assert.equal(widen(s.columns, "book", -500).find((c) => c.key === "book").width, COLUMN_MIN);
  assert.equal(settingsOf({ columns: [{ key: "bid", on: true, width: 80 }] }).columns.some((c) => c.key === "bid"), false);
});

test("quick sizes: five, each in dollars or coins; a broken one takes its place's default", () => {
  const s = settingsOf({ quick: [{ value: 0.01, unit: "coin" }, { value: -1, unit: "usd" }, { value: 2_000, unit: "usd" }] });
  assert.deepEqual(s.quick[0], { value: 0.01, unit: "coin" });
  assert.deepEqual(s.quick[1], DEFAULT_SETTINGS.quick[1]);
  assert.deepEqual(s.quick[2], { value: 2_000, unit: "usd" });
  assert.equal(s.quick.length, 5);
});

test("keys: one action a key, a press with a modifier or a repeat does nothing, binding moves a key", () => {
  assert.equal(keyAction(KEYS, { code: "KeyC", ctrl: false, alt: false, meta: false, repeat: false }), "center");
  assert.equal(keyAction(KEYS, { code: "Space", ctrl: false, alt: false, meta: false, repeat: false }), "centerAll");
  assert.equal(keyAction(KEYS, { code: "KeyB", ctrl: false, alt: false, meta: false, repeat: false }), "breakeven");
  assert.equal(keyAction(KEYS, { code: "KeyZ", ctrl: false, alt: false, meta: false, repeat: false }), "level");
  assert.equal(keyAction(KEYS, { code: "KeyK", ctrl: false, alt: false, meta: false, repeat: false }), "toggleClusters");
  assert.equal(keyAction(KEYS, { code: "KeyL", ctrl: false, alt: false, meta: false, repeat: false }), "toggleWatch");
  assert.equal(keyAction(KEYS, { code: "F4", ctrl: false, alt: false, meta: false, repeat: false }), "openSettings");
  assert.equal(keyAction(KEYS, { code: "KeyC", ctrl: true, alt: false, meta: false, repeat: false }), null);
  assert.equal(keyAction(KEYS, { code: "KeyC", ctrl: false, alt: false, meta: false, repeat: true }), null);
  assert.equal(keyAction(KEYS, { code: "KeyQ", ctrl: false, alt: false, meta: false, repeat: false }), null);
  const moved = bindKey(KEYS, "close", "KeyC");
  assert.equal(moved.close, "KeyC");
  assert.equal(moved.center, undefined, "the key left the action that held it");
  assert.equal(bindKey(KEYS, "close", "ShiftLeft"), KEYS, "a modifier alone is no key");
  assert.equal(bindKey(KEYS, "close", null).close, undefined);
  assert.deepEqual(keysOf({ center: "KeyA", close: "KeyA" }).close, "KeyF");
  assert.equal(settingsOf({ keys: { center: null } }).keys.center, undefined);
});

test("global settings with each window's own on top; «reset to global» takes the window's own back", () => {
  const global = { rowHeight: 20, sound: true, density: { mode: "usd", usd: 50_000 } };
  const own = { rowHeight: 14 };
  const s = effectiveSettings(global, own);
  assert.equal(s.rowHeight, 14);
  assert.equal(s.sound, true);
  assert.deepEqual(s.density, { mode: "usd", usd: 50_000 });
  assert.deepEqual(effectiveSettings(global, {}).rowHeight, 20);
  assert.deepEqual(effectiveSettings(undefined, undefined), DEFAULT_SETTINGS);
  assert.deepEqual(ownFields({ rowHeight: 14, junk: 1 }), ["rowHeight"]);
  assert.deepEqual(ownWith({ rowHeight: 14 }, { sound: false }), { rowHeight: 14, sound: false });
  assert.deepEqual(ownWith({ rowHeight: 14, sound: false }, {}, ["sound"]), { rowHeight: 14 });
  assert.deepEqual(ownWith({ junk: 1 }, {}), {});
});

test("a cluster cell says the volume by default; the signal of a large order is on, its sound off; the deeper book on", () => {
  const s = settingsOf(undefined);
  assert.equal(s.clusterCell, "volume");
  assert.deepEqual(s.signal, { on: true, usd: null, withinPct: 1 });
  assert.equal(s.sound, false);
  assert.equal(s.deep, true);
  const kept = settingsOf({ clusterCell: "delta", signal: { on: false, usd: 250_000.4, withinPct: 0.5 }, deep: false });
  assert.equal(kept.clusterCell, "delta");
  assert.deepEqual(kept.signal, { on: false, usd: 250_000, withinPct: 0.5 });
  assert.equal(kept.deep, false);
  const broken = settingsOf({ clusterCell: "footprint", signal: { on: "yes", usd: -5, withinPct: 3 }, deep: 1 });
  assert.equal(broken.clusterCell, "volume");
  assert.deepEqual(broken.signal, { on: true, usd: null, withinPct: 1 });
  assert.equal(broken.deep, true);
  assert.equal(settingsOf({ signal: { usd: 1e12 } }).signal.usd, 1e9);
});
