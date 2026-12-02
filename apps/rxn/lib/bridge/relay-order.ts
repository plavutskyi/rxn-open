/**
 * The withdrawal the page is sending through Relay right now, from its own checked quote: the nonce Relay's mapping ties
 * to the order (the Hyperliquid send carries the same one), the address the person typed, and what goes in. A wallet
 * with no window of its own reads it to show whom a withdrawal pays and how much — Relay's depository is only on the
 * way — and to let one code cover the two signatures of this one withdrawal and no other.
 *
 * Kept for a few minutes at most: a withdrawal's two signatures follow each other at once.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type RelayOrder = Readonly<{
  /** The nonce Relay's mapping and the Hyperliquid send both carry. */
  nonce: number;
  /** The address the person typed: whom the order pays. */
  recipient: string;
  /** What goes in, as the page's quote says it: `25 USDC`. */
  amount: string;
}>;

/** How long a noted withdrawal is read: far longer than its two signatures take. */
export const RELAY_ORDER_MS = 10 * 60_000;

let noted: Readonly<{ order: RelayOrder; at: number }> | null = null;

/** The page starts this withdrawal now — or, with null, is done with it. */
export function noteRelayOrder(order: RelayOrder | null, now: number = Date.now()): void {
  noted = order ? { order: Object.freeze({ ...order }), at: now } : null;
}

/** Whole units as a decimal with the token's name: `25000000`, 6, `USDC` → `25 USDC`. Null when it is not a whole number. */
export function unitsText(units: string, decimals: number, symbol: string): string | null {
  if (!/^\d{1,78}$/.test(units) || !Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  const whole = units.padStart(decimals + 1, '0');
  const int = whole.slice(0, whole.length - decimals).replace(/^0+(?=\d)/, '');
  const frac = decimals > 0 ? whole.slice(whole.length - decimals).replace(/0+$/, '') : '';
  return `${int}${frac ? `.${frac}` : ''} ${symbol}`.trim();
}

/** The withdrawal the page is sending through Relay now, or null. */
export const relayOrder = (now: number = Date.now()): RelayOrder | null => (noted && now - noted.at >= 0 && now - noted.at <= RELAY_ORDER_MS ? noted.order : null);
