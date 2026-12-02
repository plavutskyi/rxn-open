/**
 * What Demo's ticket calls to start RXN's own TWAP on paper: the same plan as on Hyperliquid, each part an order of the
 * paper account at RXN's rate — Demo's door registered first. Kept apart from the live start, so Demo's code reaches
 * nothing of the trading key's.
 */

import { lossOf, stepOf, useAlgoWhere } from './choice.ts';
import { registerPracticeAlgos } from './practice.ts';
import { practiceStartProblem } from './practice-port.ts';
import { useOwnAlgos, type StartProblem } from './store.ts';
import { topMid } from './tops.ts';


/** Demo's TWAP on paper, run by RXN in this tab: the same plan, each part an order of the paper account at RXN's rate. */
export async function startPracticeTwap(input: PracticeTwap): Promise<StartProblem | null> {
  const problem = await practiceTwap(input).catch((): StartProblem => 'NO_PRICE');
  useAlgoWhere.setState({ problem: problem ? { kind: 'twap', code: problem } : null });
  return problem;
}

type PracticeTwap = Readonly<{ coin: string; side: 'long' | 'short'; usd: number; minutes: number; szDecimals: number }>;

async function practiceTwap(input: PracticeTwap): Promise<StartProblem | null> {
  registerPracticeAlgos();
  const problem = practiceStartProblem(input.coin);
  if (problem) return problem;
  const { parts, bandBps, lossUsd } = useAlgoWhere.getState();
  const mid = topMid(input.coin);
  if (mid === null) return 'NO_PRICE';
  return useOwnAlgos.getState().startTwap({ place: 'practice', owner: null, coin: input.coin, szDecimals: input.szDecimals, side: input.side, coins: input.usd / mid, durationMs: input.minutes * 60_000, stepMs: stepOf(input.minutes, parts), bandBps, maxLossUsd: lossOf(lossUsd), reduceOnly: false });
}
