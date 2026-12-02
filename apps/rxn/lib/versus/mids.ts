/**
 * The mids a Versus order fills at: Hyperliquid's mid as RXN's server reads it now. Orders that arrive while a
 * read is on its way share it; an answer serves for `MIDS_MS` after it came and no longer, so no fill is priced at a mid
 * a person could already see had moved. A read that failed is not kept. Pure; relative imports only.
 */

/** How long one answer of the mids serves the orders after it: a moment. */
export const MIDS_MS = 250;

type Mids = Readonly<Record<string, number>>;

/** One read of the mids shared while it is on its way, and its answer for `MIDS_MS` after it came. */
export function midsReader(read: () => Promise<Mids>, clock: () => number = Date.now): () => Promise<Mids> {
  let flying: Promise<Mids> | null = null;
  let last: { at: number; value: Promise<Mids> } | null = null;
  return function midsNow() {
    if (flying) return flying;
    if (last && clock() - last.at <= MIDS_MS) return last.value;
    const value = read();
    flying = value;
    value.then(
      () => {
        last = { at: clock(), value };
        if (flying === value) flying = null;
      },
      () => {
        if (flying === value) flying = null;
      },
    );
    return value;
  };
}
