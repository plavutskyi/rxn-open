/**
 * A buy from the person's own Polymarket wallet that asks for more than the wallet holds: what that wallet
 * holds, as AGG lists the wallets linked to the account, and the most a buy can ask for and still be paid from it.
 *
 * - **What the Polymarket wallet holds** — AGG's balances of the wallets linked to the account (`custody=self`): the
 *   rows of the person's Polymarket wallet (`DEPOSIT_WALLET`) on Polygon in the dollars a Polymarket buy pays with —
 *   USDC.e, waiting to be wrapped, pUSD, and USDC — each in its own decimals. Spendable where AGG says so, else the
 *   balance. Null when the answer names no such wallet: nothing is then said of it.
 * - **The sum that fits** — what the wallet holds over one, plus RXN's rate and one per cent more for the venue's fees
 *   and rounding, down to ten cents; none under the least buy.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

const POLYGON = 137;
const DOLLARS = new Set(["USDC.E", "USDCE", "PUSD", "USDC"]);
const DIGITS = /^\d{1,40}$/;
const BIPS = 10_000;

/** One more per cent over RXN's rate: the venue's own fees, and AGG's rounding. */
export const FIT_ROOM = 0.01;
/** The step a sum that fits is offered in: ten cents. */
export const FIT_STEP_CENTS = 10;

type Row = Readonly<{ tokenSymbol?: unknown; decimals?: unknown; chains?: unknown }>;
type ChainRow = Readonly<{ chainId?: unknown; tokenSymbol?: unknown; balanceRaw?: unknown; availableRaw?: unknown; decimals?: unknown; custodyKind?: unknown }>;

const dollarsOf = (raw: unknown, decimals: unknown): number | null => {
  if (typeof raw !== "string" || !DIGITS.test(raw)) return null;
  if (typeof decimals !== "number" || !Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  return Number(BigInt(raw)) / 10 ** decimals;
};

/** The dollars in the person's Polymarket wallet on Polygon, from AGG's balances of the linked wallets; null when none is named. */
export function polymarketWalletUsd(answer: unknown): number | null {
  const cash = (answer as { cash?: unknown } | null)?.cash;
  if (!Array.isArray(cash)) return null;
  let total = 0;
  let seen = false;
  for (const r of cash.slice(0, 32)) {
    const row = r as Row | null;
    if (!row || !Array.isArray(row.chains)) continue;
    for (const c of row.chains.slice(0, 64)) {
      const chain = c as ChainRow | null;
      if (!chain || chain.custodyKind !== "DEPOSIT_WALLET" || chain.chainId !== POLYGON) continue;
      const symbol = String(chain.tokenSymbol ?? row.tokenSymbol ?? "").toUpperCase();
      if (!DOLLARS.has(symbol)) continue;
      const decimals = chain.decimals ?? row.decimals;
      const usd = dollarsOf(chain.availableRaw ?? chain.balanceRaw, decimals);
      if (usd === null) continue;
      seen = true;
      total += usd;
    }
  }
  return seen ? Math.floor(total * 1e6 + 1e-6) / 1e6 : null;
}

/** The most a buy can ask for and be paid from `haveUsd`, at RXN's rate of `feeBips`: down to ten cents; null under `least`. */
export function fitSpendUsd(haveUsd: number | null, feeBips: number, least = 1): number | null {
  if (typeof haveUsd !== "number" || !Number.isFinite(haveUsd) || haveUsd <= 0) return null;
  const rate = Number.isFinite(feeBips) && feeBips > 0 ? feeBips / BIPS : 0;
  const most = haveUsd / (1 + rate + FIT_ROOM);
  const cents = Math.floor((most * 100 + 1e-9) / FIT_STEP_CENTS) * FIT_STEP_CENTS;
  const fit = cents / 100;
  return fit >= least ? fit : null;
}

/** A sum in dollars as the wallet holds it, down to the cent: never more than is there. */
export const downToCent = (usd: number): number => Math.floor(usd * 100 + 1e-9) / 100;
