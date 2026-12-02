/**
 * The limits a copy of a bot runs under — the person's own, never the bot's: the money in it, the loss it stops at, and
 * its leverage.
 *
 * - **Leverage** (`copyLeverageOf`): the person picks it, from 1× up to the bot's own leverage and never above the
 *   market's maximum (`copyLeverageCap`). A copy never runs at more leverage than the bot whose record the page shows:
 *   its shares are of that leverage, and more would be a riskier bot than the one on the page. Nothing picked — the
 *   bot's own, under the market's maximum.
 * - **Money and loss** (`copyBudgetProblem`): the money in a copy is at most what is free on the account it starts on
 *   (when that is read), and its loss limit at most the money in it — a loss limit past the money it guards stops
 *   nothing before the margin is gone. Dollars to the cent.
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const cents = (v: number): number => Math.round(v * 100);

/** The most leverage a copy may run at: the bot's own, under the market's maximum; 1× at least. */
export function copyLeverageCap(botLeverage: number, marketMax: number): number {
  const bot = finite(botLeverage) && botLeverage >= 1 ? Math.floor(botLeverage) : 1;
  const market = finite(marketMax) && marketMax >= 1 ? Math.floor(marketMax) : 1;
  return Math.max(1, Math.min(bot, market));
}

/** The leverage a copy runs at: the one picked, whole, from 1× to the cap; none or not a number — the cap. */
export function copyLeverageOf(picked: number | null, botLeverage: number, marketMax: number): number {
  const cap = copyLeverageCap(botLeverage, marketMax);
  if (picked === null || !finite(picked)) return cap;
  return Math.max(1, Math.min(cap, Math.floor(picked)));
}

/** The leverages offered for a copy: the steps up to its cap, and the cap itself when the steps stop short of it. */
export function copyLeverages(botLeverage: number, marketMax: number, steps: readonly number[]): readonly number[] {
  const cap = copyLeverageCap(botLeverage, marketMax);
  const under = [...new Set(steps.filter((x) => finite(x) && Number.isInteger(x) && x >= 1 && x < cap))].sort((a, b) => a - b);
  return [...under, cap];
}

export type CopyBudgetProblem = "OVER_FREE" | "LOSS_OVER_MONEY";

/**
 * Why the money and the loss limit a person typed cannot start a copy, or null: more money than is free on the account
 * (`free` null — not read: not checked here, the venue still refuses what it cannot hold), or a loss limit above the
 * money in it. Nothing typed is the new grid's own refusal, not this.
 */
export function copyBudgetProblem(input: Readonly<{ investment: number; maxLoss: number | null; free: number | null }>): CopyBudgetProblem | null {
  const money = finite(input.investment) ? input.investment : 0;
  if (input.free !== null && finite(input.free) && cents(money) > cents(Math.max(0, input.free))) return "OVER_FREE";
  if (input.maxLoss !== null && finite(input.maxLoss) && money > 0 && cents(input.maxLoss) > cents(money)) return "LOSS_OVER_MONEY";
  return null;
}
