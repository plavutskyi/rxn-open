/**
 * A trade's result in R: its dollars over the risk it was opened with, to two places. Its own small module so a page
 * that only needs R (the screener's strategies) does not load the journal's book and the plan behind it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const EPS = 1e-9;

const round2 = (n: number): number => {
  const r = Number(n.toFixed(2));
  return Object.is(r, -0) ? 0 : r;
};

/** Dollars over the risk, to two places; null — no risk to measure against, or no figure. */
export const rOf = (usd: number, riskUsd: number | null | undefined): number | null =>
  typeof riskUsd === 'number' && riskUsd > EPS && Number.isFinite(usd) ? round2(usd / riskUsd) : null;
