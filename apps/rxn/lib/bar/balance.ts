/**
 * The account's value at the head of the wallet's menu: the engine's reading of Hyperliquid's `portfolio` for
 * the address — the same figure rxn.gg/portfolio heads its page with (`engine/account-history.ts` `summaryOf`). One read
 * when the menu first opens, kept a minute; a refusal or an answer of another shape is no figure, never a zero.
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseHistory, summaryOf } from '../../engine/account-history.ts';
import { HL } from '../network.ts';

export type Fetch = typeof fetch;

const KEEP_MS = 60_000;
const kept = new Map<string, Readonly<{ at: number; value: Promise<number | null> }>>();

/** The account's value in dollars, or null where Hyperliquid did not say it. */
export async function readValue(address: string, fetchImpl: Fetch = fetch): Promise<number | null> {
  try {
    const res = await fetchImpl(HL.info, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'portfolio', user: address.toLowerCase() }) });
    if (!res.ok) return null;
    const history = parseHistory(await res.json());
    return history ? summaryOf(history, 'day').value : null;
  } catch {
    return null;
  }
}

/** The value, read once a minute at most for one address. */
export function valueOf(address: string, now: number = Date.now(), fetchImpl: Fetch = fetch): Promise<number | null> {
  const key = address.toLowerCase();
  const was = kept.get(key);
  if (was && now - was.at < KEEP_MS) return was.value;
  const value = readValue(key, fetchImpl);
  kept.set(key, { at: now, value });
  return value;
}

/** Dollars as RXN writes them: `$1,240.50`. */
export const dollars = (value: number): string => `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
