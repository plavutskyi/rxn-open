import type { SentenceField, SentencePart, SentenceRefusal, SentenceRefusalCode } from '../../engine/sentence.ts';

/**
 * How a refusal's numbers are written for a person: which of them are dollars and which are prices — the page
 * writes each in its own format and hands them to the words of its language (`i18n/messages/<lang>/sentence.ts`,
 * `refusal`). Pure. Relative imports only: `node --test` imports this module directly.
 */

const DOLLARS: Partial<Record<SentenceRefusalCode, readonly string[]>> = {
  BELOW_MINIMUM: ['asked', 'min'],
  TOTAL: ['total', 'amount'],
  PER_TRADE: ['risk', 'limit'],
  LOSS_SMALL: ['limit', 'min'],
  WORST_CASE: ['worst', 'limit'],
  HOLDS: ['holds', 'limit', 'need'],
  ACCOUNT: ['limit', 'account'],
};
const PRICES: Partial<Record<SentenceRefusalCode, readonly string[]>> = { STOP_LINE: ['stop', 'price'], OUTSIDE: ['price', 'lower', 'upper'] };

/** A refusal's values as its sentence takes them: dollars and prices written, counts as they are, the code itself. */
export function refusalValues(refusal: SentenceRefusal, write: Readonly<{ money(usd: number): string; price(value: number): string }>): Record<string, string | number> {
  const out: Record<string, string | number> = { code: refusal.code };
  for (const [name, value] of Object.entries(refusal.values ?? {})) {
    if (typeof value === 'number' && DOLLARS[refusal.code]?.includes(name)) out[name] = write.money(value);
    else if (typeof value === 'number' && PRICES[refusal.code]?.includes(name)) out[name] = write.price(value);
    else out[name] = value;
  }
  return out;
}

/** The card's name for a part of a draft: a number it carried in words, not digits — or one that did not arrive in the terminal. */
export const FIELD_OF: Readonly<Record<SentencePart, SentenceField>> = {
  amountUsd: 'amount',
  buys: 'buys',
  totalUsd: 'buys',
  stopPrice: 'stop',
  stopDropPct: 'stop',
  capPrice: 'cap',
  lower: 'range',
  upper: 'range',
  lines: 'lines',
  leverage: 'leverage',
  riskPerTradeUsd: 'perTrade',
  maxLossUsd: 'maxLoss',
  every: 'every',
  side: 'side',
  frame: 'frame',
  signal: 'signal',
};
