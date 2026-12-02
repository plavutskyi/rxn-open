import assert from "node:assert/strict";
import test from "node:test";

import { copyBudgetProblem, copyLeverageCap, copyLeverageOf, copyLeverages } from "./copy-limits.ts";

test("a copy's leverage is the person's, never above the bot's own nor the market's", () => {
  assert.equal(copyLeverageCap(5, 50), 5);
  assert.equal(copyLeverageCap(20, 10), 10, "the market's maximum cuts the bot's");
  assert.equal(copyLeverageCap(2.7, 50), 2, "whole leverage only");
  assert.equal(copyLeverageCap(0, 50), 1);
  assert.equal(copyLeverageCap(Number.NaN, Number.NaN), 1);
  assert.equal(copyLeverageOf(null, 5, 50), 5, "nothing picked: the bot's own");
  assert.equal(copyLeverageOf(2, 5, 50), 2, "picked under the bot's: taken as picked");
  assert.equal(copyLeverageOf(10, 5, 50), 5, "picked above the bot's: never more than the bot runs");
  assert.equal(copyLeverageOf(0, 5, 50), 1);
  assert.equal(copyLeverageOf(Number.POSITIVE_INFINITY, 5, 50), 5);
});

test("the leverages a copy offers stop at its cap and always hold it", () => {
  const steps = [1, 2, 3, 5, 10, 20];
  assert.deepEqual(copyLeverages(5, 50, steps), [1, 2, 3, 5]);
  assert.deepEqual(copyLeverages(4, 50, steps), [1, 2, 3, 4]);
  assert.deepEqual(copyLeverages(1, 50, steps), [1]);
  assert.deepEqual(copyLeverages(20, 3, steps), [1, 2, 3]);
});

test("a copy's money is at most what is free, its loss limit at most its money", () => {
  assert.equal(copyBudgetProblem({ investment: 100, maxLoss: 20, free: 400 }), null);
  assert.equal(copyBudgetProblem({ investment: 400, maxLoss: 20, free: 400 }), null, "all that is free");
  assert.equal(copyBudgetProblem({ investment: 400.01, maxLoss: 20, free: 400 }), "OVER_FREE");
  assert.equal(copyBudgetProblem({ investment: 100, maxLoss: 20, free: -5 }), "OVER_FREE", "nothing free");
  assert.equal(copyBudgetProblem({ investment: 100, maxLoss: 100, free: null }), null, "free not read: the venue's word");
  assert.equal(copyBudgetProblem({ investment: 100, maxLoss: 100.01, free: null }), "LOSS_OVER_MONEY");
  assert.equal(copyBudgetProblem({ investment: 0, maxLoss: 5, free: 400 }), null, "no money typed is the grid's own refusal");
  assert.equal(copyBudgetProblem({ investment: 100, maxLoss: null, free: 400 }), null);
});
