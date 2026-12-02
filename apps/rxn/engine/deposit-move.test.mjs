import assert from "node:assert/strict";
import test from "node:test";

import { firstMoveUnits, routeTotalUsd, sendableUnits, shareUnits, ticketMargin, unitsUsd, usdUnits } from "./deposit-move.ts";

const USDC = 10n ** 6n;
const ETH = 10n ** 18n;

test("a token goes whole; a network's own coin keeps 3 % for the network's fee — the bridge's own «Max»", () => {
  assert.equal(sendableUnits(240n * USDC, false), 240n * USDC);
  assert.equal(sendableUnits(ETH, true), (ETH * 97n) / 100n);
  assert.equal(sendableUnits(0n, true), 0n);
  assert.equal(sendableUnits(-5n, false), 0n, "nothing is never less than nothing");
});

test("25 · 50 · 100 % of what can go, rounded down — 100 % is all of it, never more", () => {
  const all = 240_539_606n;
  assert.equal(shareUnits(all, 25), 60_134_901n);
  assert.equal(shareUnits(all, 50), 120_269_803n);
  assert.equal(shareUnits(all, 100), all);
  assert.equal(shareUnits(all, 140), all);
  assert.equal(shareUnits(all, 0), 0n);
  assert.equal(shareUnits(all, Number.NaN), 0n);
});

test("dollars at a price in a token's units, down; no price — no figure", () => {
  assert.equal(usdUnits(100, 6, 1), 100n * USDC);
  assert.equal(usdUnits(100, 18, 2_000), 50_000_000_000_000_000n, "$100 of ETH at $2 000 is 0.05 ETH");
  assert.equal(usdUnits(100, 9, 125), 800_000_000n, "$100 of SOL at $125 is 0.8 SOL");
  assert.equal(usdUnits(100, 2, 1), 10_000n, "fewer places than six");
  assert.equal(usdUnits(100, 6, null), null);
  assert.equal(usdUnits(100, 6, 0), null);
  assert.equal(unitsUsd(280_539_606n, 6, 1).toFixed(6), "280.539606");
  assert.equal(unitsUsd(354_910_038_853_477_846n, 18, 1763.5).toFixed(2), "625.88");
  assert.equal(unitsUsd(USDC, 6, null), null);
});

test("the first offer: all of it up to $100, $100 when there is more", () => {
  assert.equal(firstMoveUnits(280_539_606n, 6, 1), 100n * USDC, "$240 on Base: move $100");
  assert.equal(firstMoveUnits(42n * USDC, 6, 1), 42n * USDC, "$42: all of it");
  assert.equal(firstMoveUnits(ETH, 18, 2_000), 50_000_000_000_000_000n);
  assert.equal(firstMoveUnits(42n * USDC, 6, null), 42n * USDC, "unpriced: what can go");
});

test("what a route costs: its loss and the network's fee on top; unpriced is unpriced", () => {
  assert.ok(Math.abs(routeTotalUsd(0.019701, 0.000907) - 0.020608) < 1e-12, "Base USDC → Hyperliquid, recorded 18.11");
  assert.ok(Math.abs(routeTotalUsd(0.019001, 0.09028) - 0.109281) < 1e-12, "Ethereum's gas counts");
  assert.equal(routeTotalUsd(0, null), 0);
  assert.equal(routeTotalUsd(null, 0.1), null, "no loss priced: no cost, never a zero");
  assert.equal(routeTotalUsd(-1, 0), 0);
});

test("the ticket after the money: whole dollars with 1 % left for fees; under a dollar nothing", () => {
  assert.equal(ticketMargin(99.962), 98);
  assert.equal(ticketMargin(100), 99);
  assert.equal(ticketMargin(240), 237);
  assert.equal(ticketMargin(5), 4);
  assert.equal(ticketMargin(1.5), 1);
  assert.equal(ticketMargin(0.9), null);
  assert.equal(ticketMargin(Number.NaN), null);
});
