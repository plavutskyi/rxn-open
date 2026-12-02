import { test } from "node:test";
import assert from "node:assert/strict";

import { radarFlags, radarUnchecked, riskCount } from "./elysium-radar.ts";
import { codeFacts, EIP1967_BEACON_SLOT, EIP1967_IMPLEMENTATION_SLOT, minimalProxyTarget, MINT_SELECTORS, pushedSelectors, readCode, slotAddress, walkCode } from "./token-code.ts";
import { roundTrip, traderBoard, windowFrom } from "./elysium-board.ts";

const NOW = Date.UTC(2026, 10, 17, 12, 0, 0);
const USDC = "0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65";
const CANONICAL = [{ symbol: "USDC", address: USDC }];
const TOKEN = "0x1111111111111111111111111111111111111111";
const IMPL = "0x2222222222222222222222222222222222222222";

/* A dispatcher as solc writes it: PUSH1 0xe0 SHR, then DUP1 PUSH4 <selector> EQ PUSH2 <dest> JUMPI for each function. */
const dispatch = (...selectors) => `0x608060405260043610${selectors.map((s, i) => `8063${s}146100${(0x10 + i).toString(16).padStart(2, "0")}57`).join("")}00`;

test("a function is found by its PUSH4 in the dispatcher, never inside another push's bytes", () => {
  const code = dispatch("40c10f19", "a9059cbb");
  assert.deepEqual([...pushedSelectors(code)].sort(), ["40c10f19", "a9059cbb"]);
  /* The same four bytes inside a PUSH32 are data, not a function. */
  const hidden = `0x7f${"00".repeat(27)}6340c10f1900`;
  assert.equal(pushedSelectors(hidden).has("40c10f19"), false);
  assert.equal(MINT_SELECTORS["40c10f19"], "mint(address,uint256)");
});

/* DELEGATECALL (0xf4) somewhere in the code: a proxy whose functions are another contract's. */
const delegating = (...selectors) => `${dispatch(...selectors)}5af4`;
const ZERO_WORD = `0x${"0".repeat(64)}`;
const word = (address) => `0x${"0".repeat(24)}${address.slice(2)}`;

test("code facts — mint found, none found in a readable dispatcher, and never «none» where the code was not read", () => {
  /* No DELEGATECALL: its own functions, and its code cannot be replaced. */
  assert.deepEqual(codeFacts({ code: dispatch("40c10f19", "a9059cbb") }), { hasCode: true, mint: "found", mintNames: ["mint(address,uint256)"], upgradeable: false, proxy: null, implementation: null });
  assert.deepEqual(codeFacts({ code: dispatch("a9059cbb") }).mint, "none", "a readable ERC-20 dispatcher without one");
  assert.equal(codeFacts({ code: dispatch("12345678") }).mint, null, "no transfer in the dispatcher: not readable, not «none»");
  /* Names beyond the two first: mintTo, mint with data, crosschainMint. */
  assert.deepEqual(codeFacts({ code: dispatch("449a52f8", "94d008ef", "18bf5077", "a9059cbb") }).mintNames, ["mintTo(address,uint256)", "mint(address,uint256,bytes)", "crosschainMint(address,uint256)"]);
  assert.deepEqual(codeFacts({ code: "0x" }), { hasCode: false, mint: null, mintNames: [], upgradeable: null, proxy: null, implementation: null }, "no code: not a token, nothing said");
  assert.equal(codeFacts({ code: null }).mint, null);
  assert.equal(walkCode(dispatch("a9059cbb")).delegates, false);
  assert.equal(walkCode(`0x7f${"f4".repeat(32)}00`).delegates, false, "0xf4 inside a push's bytes is data");
});

test("proxies — EIP-1167, EIP-1967, a beacon, a diamond; an unread slot or implementation is not known, never «no»", () => {
  /* EIP-1167: the implementation is in the code; its code says the functions; it cannot be replaced. */
  const clone = `0x363d3d373d3d3d363d73${IMPL.slice(2)}5af43d82803e903d91602b57fd5bf3`;
  assert.equal(minimalProxyTarget(clone), IMPL);
  assert.deepEqual(readCode({ code: clone }).need, { kind: "implementation", address: IMPL });
  assert.deepEqual(codeFacts({ code: clone, implementationCode: dispatch("a0712d68", "a9059cbb") }), { hasCode: true, mint: "found", mintNames: ["mint(uint256)"], upgradeable: false, proxy: "eip1167", implementation: IMPL });
  assert.equal(codeFacts({ code: clone }).mint, null, "the implementation unread: not known");
  assert.equal(codeFacts({ code: clone, implementationCode: null }).mint, null, "the implementation's read failed: not known");
  /* A proxy with DELEGATECALL asks for its slots first; unread, nothing is said of minting or upgrading. */
  const proxy = delegating("5c60da1b");
  assert.deepEqual(readCode({ code: proxy }).need, { kind: "slots" });
  assert.deepEqual(codeFacts({ code: proxy }), { hasCode: true, mint: null, mintNames: [], upgradeable: null, proxy: "unknown", implementation: null });
  /* EIP-1967: the implementation slot names it, and its code can be replaced. */
  assert.equal(slotAddress(word(IMPL)), IMPL);
  const upgradeable = codeFacts({ code: proxy, slots: { implementation: word(IMPL), beacon: ZERO_WORD }, implementationCode: dispatch("a9059cbb") });
  assert.deepEqual(upgradeable, { hasCode: true, mint: "none", mintNames: [], upgradeable: true, proxy: "eip1967", implementation: IMPL });
  /* A beacon: its implementation() names the code. */
  const BEACON = "0x3333333333333333333333333333333333333333";
  assert.deepEqual(readCode({ code: proxy, slots: { implementation: ZERO_WORD, beacon: word(BEACON) } }).need, { kind: "beacon", beacon: BEACON });
  assert.deepEqual(codeFacts({ code: proxy, slots: { implementation: ZERO_WORD, beacon: word(BEACON) }, beaconAnswer: word(IMPL), implementationCode: dispatch("40c10f19", "a9059cbb") }), { hasCode: true, mint: "found", mintNames: ["mint(address,uint256)"], upgradeable: true, proxy: "beacon", implementation: IMPL });
  /* A diamond: its facets are not read — minting not known; with diamondCut, its code can be replaced. */
  assert.deepEqual(codeFacts({ code: delegating("7a0ed627", "1f931c1c") }), { hasCode: true, mint: null, mintNames: [], upgradeable: true, proxy: "diamond", implementation: null });
  /* DELEGATECALL with both slots empty: whose functions run is not known. */
  assert.deepEqual(codeFacts({ code: delegating("a9059cbb"), slots: { implementation: ZERO_WORD, beacon: ZERO_WORD } }), { hasCode: true, mint: null, mintNames: [], upgradeable: null, proxy: "unknown", implementation: null });
  assert.equal(codeFacts({ code: delegating("40c10f19", "a9059cbb"), slots: { implementation: ZERO_WORD, beacon: ZERO_WORD } }).mint, "found", "a mint in its own dispatcher is still a fact");
  assert.equal(codeFacts({ code: delegating("40c10f19"), slots: { implementation: null, beacon: null } }).mint, null, "slots not read: nothing said");
  assert.equal(EIP1967_IMPLEMENTATION_SLOT.length, 66);
  assert.equal(EIP1967_BEACON_SLOT.length, 66);
});

test("radar flags — tones, mint only when found, Top 10 never red, locked neutral; what was not read is listed apart", () => {
  const flags = radarFlags({ address: TOKEN, symbol: "FROG", liquidityUsd: 640.12, createdAt: NOW - 23 * 60_000, top10Pct: 71.24, now: NOW, canonical: CANONICAL, mint: "found", mintNames: ["mint(address,uint256)"], upgradeable: true, lockedPct: 100 });
  assert.deepEqual(
    flags.map((f) => [f.code, f.value, f.tone]),
    [
      ["can-mint", "mint(address,uint256)", "risk"],
      ["upgradeable", "EIP-1967", "warn"],
      ["top10-holders", 71.2, "info"],
      ["liquidity-under-1k", 640.12, "warn"],
      ["created-under-1h", 23, "warn"],
      ["liquidity-locked", 100, "info"],
    ],
  );
  assert.equal(flags[0].fact, "Its contract has mint(address,uint256): more of it can be made.");
  assert.match(flags[2].fact, /counts its pools and the burn address/);
  assert.match(flags.at(-1).fact, /for how long is not read/);
  assert.equal(riskCount(flags), 1, "only the mint function is red: 71 % in ten wallets may be the pool");
  /* Nothing read beyond the pool: no flag — and the unread listed, so it is not «no flags». */
  const bare = radarFlags({ address: TOKEN, symbol: "FROG", liquidityUsd: 50_000, createdAt: NOW - 5 * 3_600_000, top10Pct: null, now: NOW, canonical: CANONICAL, mint: null, upgradeable: null, lockedPct: null });
  assert.deepEqual(bare, []);
  assert.deepEqual(radarUnchecked({ mint: null, upgradeable: null, holdersRead: false }), ["mint", "upgradeable", "holders"]);
  assert.deepEqual(radarUnchecked({ mint: "none", upgradeable: false, holdersRead: true }), []);
  /* «none» is not a flag either: no mint function under a known name is not shown as one. */
  assert.deepEqual(radarFlags({ address: TOKEN, symbol: "USDC", liquidityUsd: 50_000, createdAt: null, top10Pct: 49.9, now: NOW, canonical: CANONICAL, mint: "none", upgradeable: false, lockedPct: 0 }).map((f) => [f.code, f.tone]), [["symbol-of-canonical", "risk"], ["top10-holders", "info"]]);
});

const trade = (id, trader, kind, tokenAmount, usd, at = NOW, token = TOKEN, tx = null, pool = "0xpool") => ({ id, tx, trader, pool, token, kind, tokenAmount, usd, at });

test("the board — volume, trades, realized on round trips only; a trade counted once", () => {
  const A = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const B = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
  const trades = [
    trade("1", A, "buy", 1_000, 100, NOW - 3_600_000),
    trade("2", A, "sell", 500, 80, NOW - 1_800_000),
    trade("2", A, "sell", 500, 80, NOW - 1_800_000),
    trade("3", B, "buy", 10, 300, NOW - 600_000),
    trade("4", B, "buy", 10, 0, NOW),
  ];
  const board = traderBoard(trades);
  assert.equal(board.trades, 3, "the duplicate and the swap of no dollars are not counted");
  assert.equal(board.traders, 2);
  assert.equal(board.volumeUsd, 480);
  assert.deepEqual([board.from, board.to], [NOW - 3_600_000, NOW - 600_000]);
  assert.deepEqual(board.rows.map((r) => [r.trader, r.volumeUsd, r.trades, r.realizedUsd]), [[B, 300, 1, null], [A, 180, 2, 30]], "A sold half at 0.16 bought at 0.10: +30");
  const realized = traderBoard(trades, { by: "realized" });
  assert.deepEqual(realized.rows.map((r) => r.trader), [A, B], "a figure first, none last");
  assert.equal(traderBoard(trades, { limit: 1 }).rows.length, 1);
  assert.equal(roundTrip({ boughtQty: 10, boughtUsd: 100, soldQty: 20, soldUsd: 150 }), -25, "sold more than bought here: only what was bought counts");
  assert.equal(roundTrip({ boughtQty: 0, boughtUsd: 0, soldQty: 5, soldUsd: 10 }), null);
  assert.deepEqual(traderBoard([]), { rows: [], traders: 0, trades: 0, volumeUsd: 0, pools: 0, from: null, to: null });
});

test("the board — a routed swap once, Relay's solver left out, one window for every pool", () => {
  const A = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const SOLVER = "0xf70da97812cb96acdf810712aa562db8dfa3dbef";
  const TX = `0x${"ab".repeat(32)}`;
  const OTHER = "0x4444444444444444444444444444444444444444";
  const trades = [
    /* One transaction through two pools: sold FROG, bought OTHER — $100 and $99 legs. */
    trade("1", A, "sell", 1_000, 100, NOW - 600_000, TOKEN, TX, "0xp1"),
    trade("2", A, "buy", 50, 99, NOW - 600_000, OTHER, TX, "0xp2"),
    trade("3", A, "buy", 2_000, 150, NOW - 7_200_000, TOKEN, null, "0xp1"),
    trade("4", SOLVER, "buy", 10, 5_000, NOW - 300_000),
  ];
  const board = traderBoard(trades, { exclude: [SOLVER] });
  assert.equal(board.traders, 1, "the solver is not a trader");
  assert.equal(board.trades, 2, "the routed swap is one trade");
  assert.equal(board.volumeUsd, 250, "its dollars once: the larger leg, 100");
  assert.deepEqual(board.rows.map((r) => [r.trades, r.buys, r.sells, r.volumeUsd]), [[2, 2, 1, 250]]);
  /* A busy pool's cut list: the window starts at its oldest, in every pool. */
  assert.equal(windowFrom([{ read: 300, oldest: NOW - 3_600_000 }, { read: 40, oldest: NOW - 86_000_000 }, { read: 300, oldest: NOW - 1_800_000 }], 300), NOW - 1_800_000);
  assert.equal(windowFrom([{ read: 40, oldest: NOW - 86_000_000 }], 300), null, "no list was cut");
  const cut = traderBoard(trades, { exclude: [SOLVER], from: NOW - 3_600_000 });
  assert.equal(cut.trades, 1, "the swap before the window is left out");
  assert.equal(cut.from, NOW - 600_000);
});
