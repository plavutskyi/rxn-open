/**
 * Hyperliquid's door for RXN's own TWAP and trailing stop, registered when the ticket shows the choice: the page's trade
 * tools (`useTrading`) under the account's own key, the prices of the page's one socket, the position's terms for a stop.
 *
 * - **«Panic»** stops every run of the account at once — this tab's, and every other tab's of this browser, told on the
 *   runs' channel: Panic itself cancels every order and closes every position. For a while after it none starts.
 * - **RXN's switch** (`isOpen`) is asked before a start and before every child that opens: paused, nothing opens.
 * - **Another account or no key** (trading turned off, another wallet): the runs of the account that was stop and say so;
 *   a trailing run's stop stays on Hyperliquid where it stood.
 */

import { leverageCeiling } from '../../engine/market.ts';
import { accountFor, useTrading } from '../trading/store.ts';
import { heldTerms } from '../trading/tools/quote.ts';
import { loadOwnAlgos, panicHeard, registerPort, sayOwnAlgos, useOwnAlgos, type StartProblem } from './store.ts';
import { toolsPort } from './tools-port.ts';
import { holdTop, topMark, topMid } from './tops.ts';

let registered = false;

export const livePort = toolsPort({
  tools: () => useTrading.getState().tools(),
  owner: () => useTrading.getState().owner,
  isOpen: () => useTrading.getState().isOpen(),
  halted: () => useTrading.getState().busy === 'panic',
  mid: topMid,
  mark: topMark,
  terms: (coin) => heldTerms(accountFor(useTrading.getState().accounts, coin), coin),
});

/** Once the page trades: Hyperliquid's door registered, the panic and the key watched, this tab's runs read. */
export function registerLiveAlgos(): void {
  if (registered || typeof window === 'undefined') return;
  registered = true;
  registerPort(livePort, holdTop);
  let owner = useTrading.getState().owner;
  useTrading.subscribe((st, before) => {
    if (st.busy === 'panic' && before.busy !== 'panic') {
      if (st.owner) sayOwnAlgos({ owner: st.owner, kind: 'panic' });
      panicHeard(st.owner);
    }
    if (st.owner !== owner) {
      owner = st.owner;
      for (const r of useOwnAlgos.getState().runs) if (r.place === 'live' && r.state === 'running' && !r.away && r.owner !== owner) useOwnAlgos.getState().stop(r.id, 'KEY');
    }
  });
  loadOwnAlgos();
}

/**
 * Before a live TWAP that opens sends its first child: the market's leverage and margin set as the ticket quoted them,
 * when no position is held there — as the ticket's own order and Hyperliquid's TWAP do. With a position held, the
 * children add at its terms. A refusal says why; nothing is sent.
 */
export function leverageFirst(coin: string, leverage: number, margin: 'isolated' | 'cross', marketMax: number): () => Promise<StartProblem | null> {
  return async () => {
    const t = useTrading.getState().tools();
    if (!t) return 'NO_KEY';
    const account = await t.reads.account(coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '').catch(() => null);
    if (!account) return 'NO_PRICE';
    if (heldTerms(account, coin)) return null;
    const lev = Math.max(1, Math.min(Math.floor(leverage), leverageCeiling(coin, marketMax)));
    const outcome = await t.setLeverage({ coin, leverage: lev, margin }).catch(() => null);
    return outcome?.ok ? null : 'LEVERAGE';
  };
}
