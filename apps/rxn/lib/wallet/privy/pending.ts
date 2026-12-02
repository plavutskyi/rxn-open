/**
 * A card purchase the person went to pay for: whose wallet, what it held then, what was asked for, and when —
 * kept in this browser so the money is picked up whatever happened to the page meanwhile: the provider's window closed,
 * a phone that went to its browser and came back, a page drawn again. Nothing here says the purchase was made: only the
 * wallet's own USDC growing does (`engine/card-deposit.ts` `cardLanded`).
 *
 * Pure but for the storage it is given. Relative imports only: `node --test` imports this module directly.
 */

/** `provider` — whose window it was: MoonPay's unless it says Meld. */
export type PendingCard = Readonly<{ owner: string; before: string; units: string; at: number; provider?: 'moonpay' | 'meld' }>;

const PENDING = 'rxn.card.v1';
/** How long a purchase is waited for: a first payment's identity check can take a while; after it the wallet's own USDC is offered plainly. */
export const PENDING_MS = 3 * 60 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The purchase this browser waits for, for this wallet — or null: none, another wallet's, a broken note, or one grown old. */
export function pendingCard(owner: string, now: number, store: Store): PendingCard | null {
  try {
    const kept = JSON.parse(store.getItem(PENDING) ?? 'null') as Partial<PendingCard> | null;
    if (!kept || typeof kept !== 'object' || typeof kept.owner !== 'string' || kept.owner.toLowerCase() !== owner.toLowerCase()) return null;
    if (typeof kept.before !== 'string' || !/^\d{1,30}$/.test(kept.before) || typeof kept.units !== 'string' || !/^\d{1,30}$/.test(kept.units)) return null;
    if (typeof kept.at !== 'number' || !Number.isFinite(kept.at) || now - kept.at > PENDING_MS || kept.at > now + 60_000) return null;
    return { owner: kept.owner, before: kept.before, units: kept.units, at: kept.at, ...(kept.provider === 'meld' ? { provider: 'meld' as const } : {}) };
  } catch {
    return null;
  }
}

/** Keep, or let go of (`null`), the purchase this browser waits for. */
export function keepPending(pending: PendingCard | null, store: Store): void {
  try {
    if (pending) store.setItem(PENDING, JSON.stringify(pending));
    else store.removeItem(PENDING);
  } catch {
    /* The wallet's USDC is offered plainly when it comes. */
  }
}
