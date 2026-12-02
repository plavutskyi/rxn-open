/**
 * The check of an action a bot's signer is asked to sign: one of the bot's trading actions (`allow.ts`) and of
 * the shape the engine's trading key takes (`signing.ts`). Apart from `allow.ts` so that what Practice reaches — the
 * mandate, the market list — carries nothing of signing.
 *
 * The night watch signs here too, under its own mandate (`reduce-only.ts`): `watchSignProblem` lets go only its
 * moves — cancel an entry, place a stop, tighten a stop, close reduce-only, and cancel a stop of its own against the
 * position held while the person's order could open the other way — each order with the watch's own cloid tag («rxnw»), so every fill and
 * journal line of it says it was the watch. Off unless the signer's switch says so.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { BOT_ACTIONS } from "./allow.ts";
import { watchCheck, type ReduceOnlyProblem, type WatchCheck, type WatchGate } from "./reduce-only.ts";
import { agentActionProblem, type AgentSignOptions, type HlSignature, type L1Action } from "./signing.ts";

/**
 * Why a bot's signer would not sign this action — or null when it is one of its trading actions, of the right shape. An
 * order's sub-builders pass only under the deployment's ceiling (`options`), as the trading key's own check says.
 */
export function botActionProblem(action: L1Action, options: AgentSignOptions = {}): string | null {
  const type = action?.type;
  if (typeof type !== "string" || !(BOT_ACTIONS as readonly string[]).includes(type)) return `A bot never signs «${String(type)}».`;
  const shape = agentActionProblem(action, options);
  if (shape) return shape;
  if (type === "order") {
    const orders = (action as Readonly<Record<string, unknown>>).orders;
    if (!Array.isArray(orders) || orders.length === 0) return "«order» carries no orders.";
  }
  return null;
}

/**
 * What the night watch's signer makes of an action: its moves, or why it refuses — the watch's own rules first (a code and
 * a sentence for everything it never does), then the bots' list and the key's shape.
 */
export function watchSign(action: L1Action, gate: WatchGate): WatchCheck {
  const check = watchCheck(action, gate);
  if (!check.ok) return check;
  const shape = botActionProblem(action);
  return shape ? { ok: false, code: "SHAPE", words: shape } : check;
}

/** Why the night watch's signer will not sign this action — or null when it is one of its moves. */
export function watchSignProblem(action: L1Action, gate: WatchGate): ReduceOnlyProblem | null {
  const check = watchSign(action, gate);
  return check.ok ? null : { code: check.code, words: check.words };
}

/** A signature the night watch's signer refused: nothing was signed. */
export class WatchRefused extends Error {
  readonly refusal: ReduceOnlyProblem;
  constructor(refusal: ReduceOnlyProblem) {
    super(refusal.words);
    this.name = "WatchRefused";
    this.refusal = refusal;
  }
}

export type BotSign = (action: L1Action, expiresAfter: number | null) => Promise<Readonly<{ nonce: number; signature: HlSignature }>>;

/**
 * The night watch's signing call: the gate is read fresh at each signature — the account as Hyperliquid shows it now, the
 * switch, the mandate — and checked before the key is touched. A refusal throws and is told to `refused`; no gate — nothing
 * signs. `told` hears what was signed, move by move, for the watch's journal.
 */
export function watchedSign(sign: BotSign, gate: (action: L1Action) => WatchGate | null | Promise<WatchGate | null>, hooks: Readonly<{ refused?: (refusal: ReduceOnlyProblem, action: L1Action) => void; told?: (check: WatchCheck, action: L1Action) => void }> = {}): BotSign {
  return async (action, expiresAfter) => {
    const now = await gate(action);
    const check: WatchCheck = now ? watchSign(action, now) : { ok: false, code: "OFF", words: "Nothing signs without the night watch’s mandate and switch." };
    if (!check.ok) {
      const refusal = { code: check.code, words: check.words };
      hooks.refused?.(refusal, action);
      throw new WatchRefused(refusal);
    }
    hooks.told?.(check, action);
    return sign(action, expiresAfter);
  };
}
