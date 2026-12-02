import { test } from "node:test";
import assert from "node:assert/strict";

import { childrenFilled, parseRunFills, runFills } from "./run-fills.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const A = "0x72786e736c69636501020304050607" + "00";
const B = "0x72786e736c69636508090a0b0c0d0e" + "00";
const fill = (over) => ({ coin: "ETH", px: "2000", sz: "0.01", side: "B", time: 1, fee: "0.013", builderFee: "0.004", tid: 1, oid: 1, feeToken: "USDC", cloid: A, ...over });

test("a run's fills by its orders' ids: Hyperliquid's own perps and a HIP-3 dex both count; spot and others' orders do not", () => {
  const fills = parseRunFills(
    [
      fill({}),
      fill({ coin: "xyz:TSLA", px: "250", sz: "0.4", cloid: B.toUpperCase().replace("0X", "0x"), fee: "0.05", builderFee: "0.02" }),
      fill({ cloid: "0x" + "ab".repeat(16) }),
      fill({ coin: "@107" }),
      fill({ coin: "PURR/USDC" }),
      fill({ cloid: null }),
      fill({ px: "nope" }),
    ],
    [A, B],
  );
  assert.deepEqual(
    fills.map((f) => [f.key, f.size, f.price]),
    [
      [A, 0.01, 2000],
      [B, 0.4, 250],
    ],
  );
  assert.equal(parseRunFills({}, [A]), null);
});

test("a fee in another token than USDC: the coins count, the fees are said as not whole", () => {
  const sum = runFills(parseRunFills([fill({}), fill({ coin: "abc:XYZ", feeToken: "USDH", cloid: B, px: "10", sz: "2" })], [A, B]));
  close(sum.coins, 2.01);
  assert.equal(sum.feesWhole, false);
  close(sum.feesUsd, 0.013);
  close(sum.builderUsd, 0.004);
  close(sum.byKey[B].coins, 2);
  close(sum.averagePrice, (20 + 20) / 2.01);
});

test("the run's count beside the venue's: a lost answer's coins count before any price; the fills give the price once read", () => {
  const children = [
    { key: A, filled: 0.01, price: 2000, limit: 2006 },
    /* The answer lost; Hyperliquid's status said 0.01 filled, with no average. */
    { key: B, filled: 0.01, price: null, limit: 2006 },
    { key: null, filled: 0, price: null, limit: null },
  ];
  const before = childrenFilled(children, null, 4);
  close(before.coins, 0.02, 1e-12);
  close(before.unpriced, 0.01, 1e-12);
  close(before.averagePrice, (20 + 20.06) / 0.02);
  /* The fills read: B filled at 2,001; and they show A's whole too. */
  const after = childrenFilled(children, { [A]: { coins: 0.01, cost: 20 }, [B]: { coins: 0.01, cost: 20.01 } }, 4);
  assert.equal(after.unpriced, 0);
  close(after.averagePrice, (20 + 20.01) / 0.02);
  assert.deepEqual(after.children[2], { filled: 0, price: null });
  /* Answer said nothing at all, the fills show 0.01: the fills count, never zero. */
  const silent = childrenFilled([{ key: B, filled: 0, price: null, limit: 2006 }], { [B]: { coins: 0.01, cost: 20.01 } }, 4);
  close(silent.coins, 0.01, 1e-12);
  /* Fills not yet showing all the answer said (read a moment early): the answer's coins stand, never fewer. */
  const early = childrenFilled([{ key: B, filled: 0.02, price: 2001, limit: 2006 }], { [B]: { coins: 0.01, cost: 20.01 } }, 4);
  close(early.coins, 0.02, 1e-12);
  close(early.averagePrice, 2001);
});
