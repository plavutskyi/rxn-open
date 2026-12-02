/**
 * The bots page's ready grids: on the coins most people start with, the same ready grid the new grid opens on
 * (`grid-new.ts`, `engine/grid-presets.ts`) — a month's swing laid around the price now, its side the one that did better
 * against its worst drop on the last 30 days of Hyperliquid, every fee and the funding in it — and the address of the new
 * grid that opens on it, its side and leverage as the card says them. Nothing here is counted twice: the card is the new
 * grid's own (`presetCard`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { FRAME_MS } from '../../engine/backtest.ts';
import { GRID_PRESETS, gridPresets } from '../../engine/grid-presets.ts';
import { NEW_GRID, presetCard, type GridHistory, type PresetCard } from './grid-new.ts';
import { NEW_GRID_PATH } from './paths.ts';

/** The coins the page offers a ready grid on, in its order. */
export const HOME_COINS = ['BTC', 'ETH', 'SOL'] as const;

/** The ready grid offered: a month of swings, the new grid's own first. */
export const HOME_PRESET = 'month' as const;

/** The history the page reads for it: its period, and no more. */
export const HOME_DAYS = GRID_PRESETS[HOME_PRESET].days;

/** A market as the page knows it: the price now, its lot and its own maximum leverage. */
export type HomeMarket = Readonly<{ price: number | null; szDecimals: number; maxLeverage: number }>;

/** How the grid would run: its range moving with the price or not, and the fees of its fills. */
export type HomeRun = Readonly<{ follows: boolean; makerRate: number; takerRate: number }>;

/**
 * A coin's ready grid: its range and lines around the price, on the side that did better on its own period against its
 * worst drop, at the new grid's leverage (the market's maximum, if that is less), tested as it would run. Null without a
 * price or where the history does not cover the period.
 */
export function homeReady(history: GridHistory, market: HomeMarket, run: HomeRun): PresetCard | null {
  const price = market.price;
  if (!price || !(price > 0)) return null;
  const maxLeverage = Math.max(1, Math.floor(market.maxLeverage));
  const presets = gridPresets({ bars: history.bars, step: FRAME_MS['1h'], price, makerRate: run.makerRate });
  const terms = { price, szDecimals: market.szDecimals, maxLeverage, makerRate: run.makerRate, presets };
  const fields = { ...NEW_GRID, leverage: Math.min(NEW_GRID.leverage, maxLeverage), follow: run.follows };
  return presetCard(HOME_PRESET, fields, terms, history, { follows: run.follows, makerRate: run.makerRate, takerRate: run.takerRate, maxLeverage }, 'auto');
}

/** The new grid opened on a ready grid: its market, the ready grid, its side and its leverage. */
export function readyHref(coin: string, card: PresetCard): string {
  return `${NEW_GRID_PATH}?coin=${encodeURIComponent(coin)}&preset=${card.preset.id}&side=${card.side}&leverage=${card.grid.leverage}`;
}
