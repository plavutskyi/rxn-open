import { test } from "node:test";
import assert from "node:assert/strict";

import { accountWorth, spotPrices } from "./account-worth.ts";

/**
 * The account's worth: a standard account's perps and spot, a unified account's spot once — the figure the
 * account's window, the desk's ticket foot and a phone's first screen say as «Account value».
 */

const USDC = 0;
const USOL = 254;
const USDH = 360;
const prices = new Map([
  [USDC, 1],
  [USOL, 135.8],
]);

test("a standard account that sold its SOL: 16.29 USDC on spot and the perps empty is $16.29 and the dust's cents — not $0.00", () => {
  const worth = accountWorth({
    dexes: [{ accountValue: 0 }],
    spot: [
      { token: USDC, total: 16.28610375 },
      { token: USOL, total: 0.00046651 },
    ],
    dollars: [USDC],
    prices,
  });
  assert.equal(worth.perps, 0);
  assert.ok(Math.abs(worth.value - (16.28610375 + 0.00046651 * 135.8)) < 1e-9, String(worth.value));
  assert.ok(worth.value > 16.29 && worth.value < 16.36);
  assert.deepEqual(worth.unpriced, []);
});

test("a standard account: every dex's perps beside spot — $500 and $300 of perps, 40 USDC and 2 USOL on spot", () => {
  const worth = accountWorth({ dexes: [{ accountValue: 500 }, { accountValue: 300 }], spot: [{ token: USDC, total: 40 }, { token: USOL, total: 2 }], dollars: [USDC], prices });
  assert.equal(worth.perps, 800);
  assert.ok(Math.abs(worth.spot - (40 + 2 * 135.8)) < 1e-9);
  assert.ok(Math.abs(worth.value - (800 + 40 + 271.6)) < 1e-9);
});

test("a unified account: its dexes' margin is spot's, counted once — 800 USDC for two dexes, 50 USDH, 1 USOL", () => {
  const worth = accountWorth({
    // A unified dex carries its token's total as its value: never added again beside the spot.
    dexes: [
      { accountValue: 800, unified: { token: USDC } },
      { accountValue: 800, unified: { token: USDC } },
      { accountValue: 50, unified: { token: USDH } },
    ],
    spot: [
      { token: USDC, total: 800 },
      { token: USDH, total: 50 },
      { token: USOL, total: 1 },
    ],
    // USDH is a dex's collateral: a dollar, as its margin.
    dollars: [USDC, USDH],
    prices,
  });
  assert.equal(worth.perps, 0);
  assert.ok(Math.abs(worth.value - (850 + 135.8)) < 1e-9, String(worth.value));
});

test("spot unread: the dexes as before — a standard account's perps, a unified account's tokens once — never zero", () => {
  assert.deepEqual(accountWorth({ dexes: [{ accountValue: 500 }, { accountValue: 300 }], spot: null, dollars: [USDC], prices: null }), { value: 800, perps: 800, spot: 0, unpriced: [] });
  const unified = accountWorth({ dexes: [{ accountValue: 800, unified: { token: USDC } }, { accountValue: 800, unified: { token: USDC } }, { accountValue: 50, unified: { token: USDH } }], spot: null, dollars: [USDC, USDH], prices: null });
  assert.equal(unified.value, 850, "each token once, as the merged account says it");
});

test("a token with no price is left out and named; prices not read yet leave out every token but the dollars", () => {
  const before = accountWorth({ dexes: [{ accountValue: 0 }], spot: [{ token: USDC, total: 10 }, { token: USOL, total: 1 }, { token: 999, total: 3 }], dollars: [USDC], prices: null });
  assert.equal(before.value, 10);
  assert.deepEqual(before.unpriced, [USOL, 999]);
  const after = accountWorth({ dexes: [{ accountValue: 0 }], spot: [{ token: USDC, total: 10 }, { token: USOL, total: 1 }, { token: 999, total: 3 }], dollars: [USDC], prices });
  assert.ok(Math.abs(after.value - 145.8) < 1e-9);
  assert.deepEqual(after.unpriced, [999]);
  // A balance of nothing is not a token held.
  assert.deepEqual(accountWorth({ dexes: [], spot: [{ token: 999, total: 0 }], dollars: [USDC], prices: null }).unpriced, []);
});

test("a figure that is not a number counts as nothing, never NaN on the screen", () => {
  const worth = accountWorth({ dexes: [{ accountValue: Number.NaN }], spot: [{ token: USDC, total: Number.POSITIVE_INFINITY }, { token: USOL, total: 1 }], dollars: [USDC], prices: new Map([[USOL, Number.NaN]]) });
  assert.equal(worth.value, 0);
  assert.deepEqual(worth.unpriced, [USOL]);
});

test("a spot token's price: its USDC pair's middle — of several, the one that trades the most — else its mark; USDC is one", () => {
  const market = (over) => ({ asset: 10_000, index: 0, coin: "@0", base: "X", quote: "USDC", pair: "X/USDC", baseToken: 1, quoteToken: USDC, szDecimals: 2, canonical: false, mark: null, mid: null, change24h: null, volume24h: null, circulatingSupply: null, ...over });
  const read = {
    tokens: [],
    markets: [
      market({ coin: "@156", baseToken: USOL, mid: 135.8, mark: 135.7, volume24h: 1e6 }),
      // A look-alike pair of the same token that hardly trades: not its price.
      market({ coin: "@900", baseToken: USOL, mid: 99, volume24h: 10 }),
      // Against another quote: not a USDC price.
      market({ coin: "@901", baseToken: 7, quoteToken: USOL, mid: 0.5, volume24h: 1e9 }),
      // No middle: its mark.
      market({ coin: "@902", baseToken: 8, mark: 2.5, volume24h: 5 }),
      // No price at all: none.
      market({ coin: "@903", baseToken: 9 }),
    ],
  };
  const out = spotPrices(read);
  assert.equal(out.get(USDC), 1);
  assert.equal(out.get(USOL), 135.8);
  assert.equal(out.get(7), undefined);
  assert.equal(out.get(8), 2.5);
  assert.equal(out.has(9), false);
});
