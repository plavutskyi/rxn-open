/**
 * The money each kind of bot puts up at most, and its result now with what it holds — one count for the bots
 * page, whatever the kind and whether it runs in Demo or with real money.
 *
 * - **In** (`botInUsd`): the margin its rules let it put up at most. A grid's is the margin of the largest position its
 *   orders build (counted by the grid's own preview, handed in); a DCA's every buy it may make, over its leverage; a
 *   Trend's largest position over its leverage; Earnings Guard's the position it guards (it only ever makes it smaller);
 *   two legs' both legs over their leverage; a copy's its budget.
 * - **Its result now** (`heldResult`): what it realised, funding and every fee, and each position it holds at the mark
 *   against its entry. A position whose mark or entry is not known adds nothing — never a guessed price; `marked` says
 *   whether every held position was counted.
 *
 * Pure: `node --test` imports this module directly.
 */

import { dcaBudget, type DcaParams } from "./bots/dca.ts";

export type BotMoneySpec =
  | Readonly<{ kind: "grid"; marginUsd: number }>
  | Readonly<{ kind: "dca"; params: DcaParams; leverage: number }>
  | Readonly<{ kind: "trend"; maxNotionalUsd: number; leverage: number }>
  | Readonly<{ kind: "earnings"; backingUsd: number }>
  | Readonly<{ kind: "legs"; legUsd: number; leverage: number }>
  | Readonly<{ kind: "copy"; budgetUsd: number }>
  /** A market maker: the margin of the most its inventory may be worth, at its leverage. */
  | Readonly<{ kind: "mm"; maxInventoryUsd: number; leverage: number }>;

const finite = (v: number) => (Number.isFinite(v) ? v : 0);
const lever = (v: number) => Math.max(1, finite(v));

/** The margin a bot's rules let it put up at most, dollars, never below zero. */
export function botInUsd(spec: BotMoneySpec): number {
  let usd: number;
  switch (spec.kind) {
    case "grid":
      usd = spec.marginUsd;
      break;
    case "dca":
      usd = dcaBudget(spec.params) / lever(spec.leverage);
      break;
    case "trend":
      usd = spec.maxNotionalUsd / lever(spec.leverage);
      break;
    case "earnings":
      usd = spec.backingUsd;
      break;
    case "legs":
      usd = (2 * spec.legUsd) / lever(spec.leverage);
      break;
    case "copy":
      usd = spec.budgetUsd;
      break;
    case "mm":
      usd = spec.maxInventoryUsd / lever(spec.leverage);
      break;
  }
  return Math.max(0, finite(usd));
}

/** A position a bot holds: coins signed (below zero — short), its entry and the market's mark now. */
export type HeldLeg = Readonly<{ coins: number; entry: number | null; mark: number | null }>;

/**
 * A bot's result now: realised (before fees), funding (above zero — received) and every fee, and each position it holds
 * at the mark. `marked` — false when a position it holds has no mark or entry: it is left out, not guessed.
 */
export function heldResult(input: Readonly<{ realised: number; funding: number; fees: number; held: readonly HeldLeg[] }>): Readonly<{ unrealised: number; net: number; marked: boolean }> {
  let unrealised = 0;
  let marked = true;
  for (const leg of input.held) {
    const coins = finite(leg.coins);
    if (coins === 0) continue;
    if (leg.entry === null || leg.mark === null || !(leg.entry > 0) || !(leg.mark > 0)) {
      marked = false;
      continue;
    }
    unrealised += (leg.mark - leg.entry) * coins;
  }
  return { unrealised, net: finite(input.realised) + finite(input.funding) - finite(input.fees) + unrealised, marked };
}
