/**
 * The chart core's English tables, one per part of a pack (`./pack.ts`): the objects a pack is written over. Its own
 * chunk, loaded with a pack (`./load.ts`): the core's scalper and replay entries ride with the words that need them, not
 * in every page that only asks for a pack.
 */
import { CHART_WORDS, DRAWING_WORDS, INDICATOR_WORDS, perpWords, TRADING_WORDS } from '@ryntra/core/chart';
import { SCALP_WORDS } from '@ryntra/core/chart/scalp';
import { PRACTICE_WORDS, REPLAY_WORDS } from '@ryntra/core/chart/replay';
import type { ChartTables } from './pack';

export const CORE_TABLES: ChartTables = {
  chart: CHART_WORDS.en,
  trading: TRADING_WORDS.en,
  scalp: SCALP_WORDS.en,
  drawings: DRAWING_WORDS.en,
  indicators: INDICATOR_WORDS.en,
  replay: REPLAY_WORDS.en,
  practice: PRACTICE_WORDS.en,
  // The perpetual panels' words have no table: the core hands every language but Ukrainian the one English object.
  perps: perpWords('en'),
};
