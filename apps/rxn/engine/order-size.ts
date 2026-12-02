/**
 * The size an order wants, three ways — the ticket's «Margin · Size · Risk»: the dollars it may take (its margin and both
 * fees), coins as typed, or the dollars it may lose at its stop (the move to the stop, the fee to open and the fee to
 * leave there). One rule for the live ticket (`ticket.ts` `buildOrderTicket`) and Demo's (`lib/practice/form.ts`).
 *
 * Pure: relative imports only, so `node --test` imports this module directly.
 */

export type SizeWay = "margin" | "size" | "risk";

export type SizeWanted = Readonly<{ coins: number; problem: null } | { coins: 0; problem: "RISK_NEEDS_STOP" }>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

export function orderSizeWanted(input: Readonly<{
  way: SizeWay;
  /** What is typed: dollars (margin, risk) or coins (size); not positive — nothing. */
  amount: number | null;
  /** The price the order is worked out at. */
  entry: number;
  leverage: number;
  /** The fee to open, a fraction (Hyperliquid's and RXN's). */
  openRate: number;
  /** The fee to leave at the stop, a fraction. */
  exitRate: number;
  /** The stop: the risk is the loss there. */
  sl: number | null;
}>): SizeWanted {
  const { way, amount, entry, leverage, openRate } = input;
  if (way === "size") return { coins: positive(amount) ? amount : 0, problem: null };
  if (way === "margin") {
    /* The dollars typed are everything the order may take: its margin and both fees. */
    const margin = positive(amount) ? amount / (1 + leverage * openRate) : 0;
    return { coins: positive(entry) ? (margin * leverage) / entry : 0, problem: null };
  }
  if (!positive(input.sl)) return { coins: 0, problem: "RISK_NEEDS_STOP" };
  const perCoin = Math.abs(entry - input.sl) + entry * openRate + input.sl * input.exitRate;
  return { coins: positive(amount) && perCoin > 0 ? amount / perCoin : 0, problem: null };
}
