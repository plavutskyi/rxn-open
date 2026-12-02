import { create } from 'zustand';
import type { PerpFill } from '../../engine/info.ts';
import { SAFETY } from '@/lib/network';
import { useTrading } from '@/lib/trading/store';
import { forgetSent, warmSafetyBook, type HeldEverywhere } from './safety-read';

/**
 * The safety catch's trades counted ahead of any press: each new list of fills the trading store reads is
 * counted once the page is idle (`warmSafetyBook`), so a press — the ticket's, a book's, a key's, the desk's — takes trades
 * already counted and does no counting of its own. The list counted is said here, for a card that shows what the safety
 * catch finds to count again once it lands. A build without the safety catch starts nothing.
 */

export const useSafetyCounted = create<Readonly<{ fills: readonly PerpFill[] | null }>>(() => ({ fills: null }));

type Idle = (run: () => void) => void;

const idle: Idle = (run) => {
  const w = globalThis as typeof globalThis & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: 300 });
  else setTimeout(run, 0);
};

let started = false;

/** Starts counting the account's trades as its fills change: once a page, idempotent. */
export function warmSafety(): void {
  if (!SAFETY || started || typeof window === 'undefined') return;
  started = true;
  let due = 0;
  const count = () => {
    const n = (due += 1);
    idle(() => {
      if (n !== due) return;
      const { fills, owner } = useTrading.getState();
      warmSafetyBook(fills, owner);
      useSafetyCounted.setState({ fills });
    });
  };
  count();
  useTrading.subscribe((now, before) => {
    if (now.owner !== before.owner) forgetSent();
    if (now.fills !== before.fills) count();
  });
}

/** What the account holds on every dex read now, as the trading store last read it, and which dexes; null — not read. */
export function positionsNow(): HeldEverywhere {
  const accounts = useTrading.getState().accounts;
  return accounts ? { positions: Object.values(accounts).flatMap((a) => a.positions.map((p) => ({ coin: p.coin, size: p.size }))), dexes: Object.keys(accounts) } : null;
}
