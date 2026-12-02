'use client';

import { localHourBlockOf, type DeviceFocusSnapshot } from '@/engine/trader-memory';
import { journalFocusOf, type JournalFocusSummary, type JournalTradeSample } from '@/engine/workspace-day';
import { readDeviceFocusSnapshot } from '@/lib/portfolio/journal-memory';
import { parseStored, PRACTICE_STORE_KEY } from '@/lib/practice/ledger';

export type EnrichedJournalFocus = JournalFocusSummary &
  Readonly<{
    source: 'live' | 'demo';
    topStrategy: DeviceFocusSnapshot['topStrategy'];
    onStrategyNetUsd: number | null;
    offStrategyNetUsd: number | null;
    currentBlockTone: 'strong' | 'weak' | 'neutral';
  }>;

/**
 * Reads the trader's personal focus signals locally (100% on-device, zero network calls):
 * 1. Prefers the latest full Journal Memory snapshot (`rxn.journal.memory.v1`, Live or Demo)
 *    which carries strategy edge, best/weak coins, and best/weak 4-hour local windows.
 * 2. Falls back to the browser's Demo practice ledger (`rxn.practice.v1`) so new traders
 *    still see instant personal focus before opening `/journal`.
 */
export function readLocalJournalFocus(): EnrichedJournalFocus | null {
  if (typeof window === 'undefined') return null;
  const nowBlock = localHourBlockOf(Date.now(), new Date().getTimezoneOffset());

  const snap = readDeviceFocusSnapshot();
  if (snap) {
    const byCoin: Record<string, { coin: string; trades: number; wins: number; winRatePct: number; netUsd: number }> = {};
    if (snap.bestCoin) {
      byCoin[snap.bestCoin.coin] = {
        ...snap.bestCoin,
        wins: Math.round((snap.bestCoin.winRatePct / 100) * snap.bestCoin.trades),
      };
    }
    if (snap.weakCoin) {
      byCoin[snap.weakCoin.coin] = {
        ...snap.weakCoin,
        wins: Math.round((snap.weakCoin.winRatePct / 100) * snap.weakCoin.trades),
      };
    }
    const currentBlockTone: 'strong' | 'weak' | 'neutral' =
      snap.weakBlock?.block === nowBlock ? 'weak' : snap.bestBlock?.block === nowBlock ? 'strong' : 'neutral';
    return {
      totalTrades: snap.totalTrades,
      winRatePct: snap.winRatePct,
      netUsd: snap.netUsd,
      bestCoin: snap.bestCoin ? byCoin[snap.bestCoin.coin]! : null,
      weakCoin: snap.weakCoin ? byCoin[snap.weakCoin.coin]! : null,
      bestBlock: snap.bestBlock,
      weakBlock: snap.weakBlock,
      byCoin,
      source: snap.source,
      topStrategy: snap.topStrategy,
      onStrategyNetUsd: snap.onStrategyNetUsd,
      offStrategyNetUsd: snap.offStrategyNetUsd,
      currentBlockTone,
    };
  }

  try {
    const raw = window.localStorage.getItem(PRACTICE_STORE_KEY);
    if (!raw) return null;
    const stored = parseStored(raw, Date.now());
    if (!stored || stored.ledger.length === 0) return null;
    const samples: JournalTradeSample[] = [];
    for (const line of stored.ledger) {
      if (line.what === 'funding' || line.what === 'rejected') continue;
      const realised = Number(line.realised);
      const fee = Number(line.fee);
      if (!Number.isFinite(realised) || !Number.isFinite(fee)) continue;
      if (realised === 0 && line.what !== 'close' && line.what !== 'stop_loss' && line.what !== 'take_profit' && line.what !== 'liquidation') {
        continue;
      }
      samples.push({ coin: line.coin, at: line.t, netUsd: realised - fee });
    }
    const base = journalFocusOf(samples, new Date().getTimezoneOffset());
    if (!base) return null;
    const currentBlockTone: 'strong' | 'weak' | 'neutral' =
      base.weakBlock?.block === nowBlock ? 'weak' : base.bestBlock?.block === nowBlock ? 'strong' : 'neutral';
    return {
      ...base,
      source: 'demo',
      topStrategy: null,
      onStrategyNetUsd: null,
      offStrategyNetUsd: null,
      currentBlockTone,
    };
  } catch {
    return null;
  }
}
