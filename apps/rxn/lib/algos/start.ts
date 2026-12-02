/**
 * What the ticket calls to start RXN's own TWAP or trailing stop on Hyperliquid: the ticket's request as it stands, the
 * person's parts and limits (`choice.ts`), and Hyperliquid's door registered first. The plan is the engine's, checked whole before
 * anything is sent (`useOwnAlgos.startTwap`).
 *
 * The ticket imports this only behind `RXN_OWN_ALGOS`, by a dynamic import: without the flag none of it is in the build.
 */

import { lotUp } from '../trading/tools/tools.ts';
import type { TrailingRequest, TwapRequest } from '../trading/tools/types.ts';
import { useTrading } from '../trading/store.ts';
import { lossOf, stepOf, useAlgoWhere } from './choice.ts';
import { leverageFirst, registerLiveAlgos } from './live.ts';
import { useOwnAlgos, type StartProblem } from './store.ts';
import { topMid } from './tops.ts';

type Market = Readonly<{ coin: string; szDecimals: number; maxLeverage: number }>;


/**
 * A start with real money holds the page's one order lock from the press until it is written down or refused, as any
 * order of the ticket does: its button greys and a second press, Q or W wait. With another order on its way it does not
 * start.
 */
async function locked(start: () => Promise<StartProblem | null>): Promise<StartProblem | null> {
  if (useTrading.getState().busy !== null) return 'BUSY';
  const mark = useTrading.getState().takeLock('order');
  try {
    return await start();
  } finally {
    useTrading.getState().freeLock(mark);
  }
}

/** The ticket's TWAP on Hyperliquid, run by RXN in this tab: each part an ordinary order with RXN's builder. */
export async function startLiveTwap(request: TwapRequest, market: Market): Promise<StartProblem | null> {
  const problem = await locked(() => liveTwap(request, market)).catch((): StartProblem => 'NO_PRICE');
  useAlgoWhere.setState({ problem: problem ? { kind: 'twap', code: problem } : null });
  return problem;
}

async function liveTwap(request: TwapRequest, market: Market): Promise<StartProblem | null> {
  registerLiveAlgos();
  const { parts, bandBps, lossUsd } = useAlgoWhere.getState();
  const mid = topMid(request.coin);
  if (mid === null) return 'NO_PRICE';
  const coins = 'coins' in request.size ? request.size.coins : Number(lotUp(request.size.usd / mid, market.szDecimals));
  const opens = request.reduceOnly !== true;
  return useOwnAlgos.getState().startTwap(
    { place: 'live', owner: useTrading.getState().owner, coin: request.coin, szDecimals: market.szDecimals, side: request.side, coins, durationMs: request.minutes * 60_000, stepMs: stepOf(request.minutes, parts), bandBps, maxLossUsd: opens ? lossOf(lossUsd) : null, reduceOnly: !opens },
    opens && request.leverage !== undefined ? leverageFirst(request.coin, request.leverage, request.margin ?? 'isolated', market.maxLeverage) : undefined,
  );
}

/** The ticket's trailing stop on the position held, run by RXN in this tab: an ordinary stop with RXN's builder it moves. */
export async function startLiveTrail(request: TrailingRequest, market: Market): Promise<StartProblem | null> {
  registerLiveAlgos();
  return locked(() => useOwnAlgos.getState().startTrail({ place: 'live', owner: useTrading.getState().owner, coin: request.coin, szDecimals: market.szDecimals, pct: request.percent, activation: request.activation ?? null })).catch((): StartProblem => 'NO_PRICE');
}
