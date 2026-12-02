import { create } from 'zustand';
import { SLICE_BAND_BPS } from '../../engine/slices.ts';

/**
 * Who runs the ticket's TWAP and trailing stop — RXN in this tab, or the exchange itself — and the TWAP's parts and
 * limits, as the person last chose them on this device. RXN is the first choice: its orders carry RXN's fee and count in
 * its volume. Read by the ticket only where the build has RXN's own TWAP and trailing stop (`RXN_OWN_ALGOS`).
 *
 * No other import than the engine's default: the ticket reads this without the executor's code.
 */

export type AlgoWhere = 'rxn' | 'exchange';

/** The parts a TWAP may be cut into on the ticket, and the price limits it offers, in basis points. */
export const PART_STEPS = [5, 10, 20, 40] as const;
export const BAND_STEPS = [10, SLICE_BAND_BPS, 100] as const;

/** A TWAP's time in parts: the step between them, from its minutes and the parts chosen. */
export const stepOf = (minutes: number, parts: number): number => Math.floor((minutes * 60_000) / Math.max(1, parts));

/** The loss limit as typed: dollars above zero, or none. */
export const lossOf = (text: string): number | null => {
  const n = Number(text.replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
};

/** Why the last start was refused, said under the choice until the next one: a code of the start's (`StartProblem`). */
export type AlgoProblem = Readonly<{ kind: 'twap' | 'trail'; code: 'NO_AMOUNT' | 'NO_PRICE' | 'DURATION' | 'STEP' | 'PARTS' | 'BAND' | 'LOSS' | 'BELOW_MINIMUM' | 'PCT' | 'NO_KEY' | 'RUNNING' | 'NO_POSITION' | 'MARKET' | 'NO_BOOK' | 'SETTLING' | 'LEVERAGE' | 'PAUSED' | 'PANIC' | 'BUSY' | 'LIMIT' }>;

type Choice = Readonly<{ twap: AlgoWhere; trailing: AlgoWhere; parts: number; bandBps: number; lossUsd: string }>;

const KEPT = 'rxn.algos.where.v1';
const START: Choice = { twap: 'rxn', trailing: 'rxn', parts: 10, bandBps: SLICE_BAND_BPS, lossUsd: '' };

function readKept(): Choice {
  try {
    if (typeof window === 'undefined') return START;
    const raw = JSON.parse(window.localStorage.getItem(KEPT) ?? 'null') as Partial<Choice> | null;
    if (!raw || typeof raw !== 'object') return START;
    const where = (v: unknown): AlgoWhere => (v === 'exchange' ? 'exchange' : 'rxn');
    return {
      twap: where(raw.twap),
      trailing: where(raw.trailing),
      parts: (PART_STEPS as readonly number[]).includes(Number(raw.parts)) ? Number(raw.parts) : START.parts,
      bandBps: (BAND_STEPS as readonly number[]).includes(Number(raw.bandBps)) ? Number(raw.bandBps) : START.bandBps,
      lossUsd: typeof raw.lossUsd === 'string' ? raw.lossUsd.slice(0, 12) : '',
    };
  } catch {
    return START;
  }
}

type State = Choice & { problem: AlgoProblem | null; set(patch: Partial<Choice> & Readonly<{ problem?: AlgoProblem | null }>): void };

export const useAlgoWhere = create<State>((set, get) => ({
  ...readKept(),
  problem: null,
  set(patch) {
    set(patch);
    try {
      const { twap, trailing, parts, bandBps, lossUsd } = get();
      window.localStorage.setItem(KEPT, JSON.stringify({ twap, trailing, parts, bandBps, lossUsd }));
    } catch {
      /* Remembered for this visit only. */
    }
  },
}));
