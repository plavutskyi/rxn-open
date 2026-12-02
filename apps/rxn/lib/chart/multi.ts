import { create } from 'zustand';
import { isCoin } from '../market/hyperliquid.ts';

/**
 * Independent coin selection for extra chart windows (`chart:2`, `chart:3`, `chart:4` — up to 4 charts on the desk).
 * The primary `chart` always follows the header's selected market; each extra chart keeps its own coin so a trader can
 * monitor BTC + ETH + SOL + HYPE (or any 4 HIP-3 stocks/perps) simultaneously in Multi-chart mode.
 */

export const MULTI_CHART_KEY = 'rxn.chart.multi.v1';

export type ExtraChartSlot = 2 | 3 | 4;
export const DEFAULT_EXTRA_COINS: Readonly<Record<ExtraChartSlot, string>> = {
  2: 'ETH',
  3: 'SOL',
  4: 'HYPE',
};

function readStored(): Record<ExtraChartSlot, string> {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(MULTI_CHART_KEY) ?? '{}') as Record<string, unknown>;
    return {
      2: isCoin(raw['2']) ? raw['2'] : DEFAULT_EXTRA_COINS[2],
      3: isCoin(raw['3']) ? raw['3'] : DEFAULT_EXTRA_COINS[3],
      4: isCoin(raw['4']) ? raw['4'] : DEFAULT_EXTRA_COINS[4],
    };
  } catch {
    return { ...DEFAULT_EXTRA_COINS };
  }
}

function writeStored(coins: Readonly<Record<ExtraChartSlot, string>>): void {
  try {
    globalThis.localStorage?.setItem(MULTI_CHART_KEY, JSON.stringify(coins));
  } catch {
    /* private mode */
  }
}

type State = {
  coins: Readonly<Record<ExtraChartSlot, string>>;
  loaded: boolean;
  load: () => void;
  setCoin: (slot: ExtraChartSlot, coin: string) => void;
};

export const useMultiChart = create<State>((set, get) => ({
  coins: { ...DEFAULT_EXTRA_COINS },
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ coins: readStored(), loaded: true });
  },
  setCoin: (slot, coin) => {
    if (!isCoin(coin)) return;
    const coins = { ...get().coins, [slot]: coin };
    set({ coins, loaded: true });
    writeStored(coins);
  },
}));
