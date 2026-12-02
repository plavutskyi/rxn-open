// The cost guard , copied for the same cases as the original tests, on the
// same figures — the copy counts as the original did — and the one RXN adds: a quote missing its book is refused.
import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_HOLD_HOURS, DEFAULT_MAX_COST_SHARE, guardTicket, MAX_COST_SHARE_ENV, maxCostShareOf, roundTripCostShareOfMargin, roundTripOfQuote } from './cost-guard.ts';

const quote = (fees, collateralUsd = 10) => ({ collateralUsd, fees: { openUsd: 0.5, closeUsd: 0.5, priceImpactOpenUsd: 0.1, priceImpactCloseUsd: 0.1, hourlyUsd: 0.01, hourly: { kind: 'borrow', perHourPercent: 0.001, payer: 'long' }, ...fees } });

test("the round trip's share of the margin: both fees, the impact both ways and the hours held, over the margin", () => {
  const share = roundTripCostShareOfMargin({ openFeeUsd: 0.5, closeFeeUsd: 0.5, priceImpactOpenUsd: 0.1, priceImpactCloseUsd: 0.1, hourlyUsd: 0.01, holdHours: 24, marginUsd: 10 });
  assert.equal(Math.round(share * 1e9), 144_000_000, "1.2 of fees and impact, 0.24 of a day's borrow, over 10");
  assert.equal(roundTripCostShareOfMargin({ openFeeUsd: null, closeFeeUsd: 0.5, priceImpactOpenUsd: 0, priceImpactCloseUsd: 0, hourlyUsd: 0, holdHours: 24, marginUsd: 10 }), null, 'a fee not known is not zero');
  assert.equal(roundTripCostShareOfMargin({ openFeeUsd: 0, closeFeeUsd: 0, priceImpactOpenUsd: 0, priceImpactCloseUsd: 0, hourlyUsd: 0, holdHours: 24, marginUsd: 0 }), null);
  assert.equal(guardTicket(quote({})).ok, false, '14.4 % is over the default tenth');
  assert.equal(guardTicket(quote({})).code, 'COST_TOO_HIGH');
  assert.equal(guardTicket(quote({}), { maxShare: 0.15 }).ok, true);
  assert.equal(guardTicket(quote({}), { holdHours: 0, maxShare: 0.125 }).ok, true, 'held for no hours, only the fees count');
  assert.equal(guardTicket(quote({ hourlyUsd: null })).code, 'COST_UNKNOWN');
  assert.equal(maxCostShareOf({ [MAX_COST_SHARE_ENV]: '0.05' }), 0.05);
  for (const bad of ['', '0', '2', 'ten', undefined]) assert.equal(maxCostShareOf({ [MAX_COST_SHARE_ENV]: bad }), DEFAULT_MAX_COST_SHARE);
});

test('the defaults of the copy are the original’s: a tenth of the margin, a day held', () => {
  assert.equal(DEFAULT_MAX_COST_SHARE, 0.1);
  assert.equal(DEFAULT_HOLD_HOURS, 24);
  assert.equal(MAX_COST_SHARE_ENV, 'RYNTRA_PERPS_MAX_COST_SHARE');
  assert.deepEqual(roundTripOfQuote(quote({}), 3), { openFeeUsd: 0.5, closeFeeUsd: 0.5, priceImpactOpenUsd: 0.1, priceImpactCloseUsd: 0.1, hourlyUsd: 0.01, holdHours: 3, marginUsd: 10 });
});

test('an impact the book could not price is unknown, and the ticket is refused — never passed as free', () => {
  for (const missing of ['priceImpactOpenUsd', 'priceImpactCloseUsd', 'openUsd', 'closeUsd']) {
    const verdict = guardTicket(quote({ [missing]: null }));
    assert.deepEqual([verdict.ok, verdict.code, verdict.share], [false, 'COST_UNKNOWN', null], missing);
  }
  assert.equal(guardTicket(quote({}, 0)).code, 'COST_UNKNOWN', 'no margin, no share');
  assert.equal(guardTicket(quote({ priceImpactOpenUsd: -1 })).code, 'COST_UNKNOWN', 'a negative cost is not a cost');
});
