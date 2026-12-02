/**
 * A page's own limits over every order it sends that adds risk: the pro desk's risk limits hold at its order
 * books and charts and at the terminal's ticket in its window alike — whatever the ticket sends (an order, a scale, a
 * TWAP, a chase's steps, a spot buy) asks here before it is signed, beside the account's day limit: in the trade tools
 * (`trading/tools/day.ts`) for the live account, and before a draft reaches Demo’s paper account (`practice/engine.ts`).
 *
 * - **Only the page that set a gate holds it**, and only while it stands: with none, nothing changes — every other page
 *   of the site sends as it always did.
 * - **A way out never asks**: a close, a reduce-only order, a cancel, a stop-loss — only what adds risk comes here.
 * - **A gate that cannot answer opens nothing**: an error is a refusal, never a pass.
 * - **Its refusal is a code of its own** (`page:<why>`), worded by the page that set it (`gateWords`): the terminal's
 *   lines say it as they say the day limit's.
 * - **An action is every order it places**: a scale's rungs, a grid's batch, a TWAP with the slices it comes to (`count`)
 *   — weighed whole, never as one order.
 * - **A pass is held, a refusal later lets it go** (`gatePass`): the gate's answer and its hold on the action — on its
 *   way from that moment, so a second order a moment later counts it — are one step, with nothing in between. A check
 *   after the gate that stops the action (the account's day limit, the engine's preflight, the venue's refusal before
 *   signing) lets the hold go: what never went is no order on its way.
 * - **An order already let through, placed again, is not asked again** (`moved`): a limit moved by a cancel and a new
 *   one — the gate weighed it when it first went, as a modify asks nothing.
 * - **An algorithm's step is no new trade, but the day still stops it** (`step`): a TWAP's next slice, a chase's next
 *   order — weighed whole as the algorithm began, so never counted again; yet a day lost or not read stops every step
 *   that adds risk (`gateStep`), as it stops every new order: a run never opens on past the day's loss.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** Which account an order goes to: the live one, or Demo's paper account. */
export type GateMode = 'live' | 'paper';

/**
 * An order that adds risk, as the page's limits weigh it: its kind of market, the coin the venue names, side, coins and
 * price, and how many orders it comes to (`count`, one when not said) — a TWAP its slices.
 */
export type GateOrder = Readonly<{ kind: 'perp' | 'spot'; coin: string; side: 'buy' | 'sell'; size: number; price: number; count?: number }>;

/**
 * What an action carries to the gate beside the day limit's own: its order (`order`) or its orders (`orders`), where it
 * can be weighed — none for one that cannot; `moved` — an order the gate already let through, placed again; `step` — an
 * algorithm's step after its start, asked only what stops the day (`gateStep`).
 */
export type GateCarry = Readonly<{ order?: GateOrder | null; orders?: readonly GateOrder[] | null; moved?: boolean; step?: boolean }>;

/** The orders an action carries: many, one, or none to weigh (null). */
export const gateOrders = (carry: GateCarry): readonly GateOrder[] | null => carry.orders ?? (carry.order ? [carry.order] : null);

export type OrderGate = Readonly<{
  /**
   * Why an action that adds risk may not go to this account now: a code; null — it goes. Asks only: holds nothing.
   * `orders` null — an action the gate cannot weigh by its size (an outcome's share): only what stops every order asks.
   */
  ask: (mode: GateMode, orders: readonly GateOrder[] | null) => string | null;
  /** The action let go is on its way from now, until the returned release — called when it stopped before it was signed. */
  hold?: (mode: GateMode, orders: readonly GateOrder[] | null) => () => void;
  /**
   * What stops an algorithm's step now, weighed whole as its algorithm began: a code (the day's loss reached, the day not
   * read); null — it goes, as a step that only brings the market's position down does (`orders`, as the page holds the
   * position — none to weigh: taken as one that adds). Never counts the step as a new trade. None — nothing stops a step.
   */
  stops?: (mode: GateMode, orders: readonly GateOrder[] | null) => GateStepWord;
  /** A refusal's code in the page's words. */
  words: (code: string) => string;
}>;

/**
 * What stops a step: its code (null — it goes); `exitOnly` — while the day is stopped a step goes only as a way out:
 * reduce-only, at most the room toward nothing — the position less the orders of its side that would open — as the one
 * that places it reads the account fresh (the trade tools, the paper book): never from a page's view of a moment ago.
 */
export type GateStepWord = string | null | Readonly<{ code: string; exitOnly: true }>;

/** A step's answer: its refusal as a tool's problem code (null — it goes); `exitOnly` — it goes only as a way out (`GateStepWord`). */
export type GateStep = Readonly<{ problem: string | null; exitOnly: boolean; code: string | null }>;

/** A gate's answer: its refusal as a tool's problem code (null — it goes), and the hold on the action to let go if it stops after. */
export type GatePass = Readonly<{ problem: string | null; release: () => void }>;

const PREFIX = 'page:';
/** Asked by a gate that threw: nothing opens. */
const BROKEN = 'UNREAD';

let gate: OrderGate | null = null;

/** The page's gate from now on, until the returned release (which lets go only of this gate). */
export function setOrderGate(next: OrderGate): () => void {
  gate = next;
  return () => {
    if (gate === next) gate = null;
  };
}

const NOTHING = (): void => undefined;

/**
 * The gate asked of an action that adds risk, and the action held as on its way when it goes — in one step, nothing in
 * between: its refusal as a tool's problem code (`page:<why>`; null — it goes, or no gate stands), and the release that
 * lets the hold go should a later check stop the action before it is signed. A release is called once at most.
 */
export function gatePass(mode: GateMode, orders: readonly GateOrder[] | null): GatePass {
  const standing = gate;
  if (!standing) return { problem: null, release: NOTHING };
  let code: string | null;
  try {
    code = standing.ask(mode, orders);
  } catch {
    code = BROKEN;
  }
  if (code) return { problem: `${PREFIX}${code}`, release: NOTHING };
  let held: () => void = NOTHING;
  try {
    held = standing.hold?.(mode, orders) ?? NOTHING;
  } catch {
    held = NOTHING;
  }
  let done = false;
  return {
    problem: null,
    release: () => {
      if (done) return;
      done = true;
      try {
        held();
      } catch {
        /* A hold that cannot be let go ends with its own window. */
      }
    },
  };
}

/**
 * An algorithm's step that adds risk, asked of the standing gate after the algorithm was weighed whole as it began: only
 * what stops the day — its refusal as a tool's problem code (`page:<why>`), or null when it goes or no gate stands. Holds
 * nothing: the step was counted with the algorithm.
 */
export function gateStep(mode: GateMode, orders: readonly GateOrder[] | null = null): GateStep {
  const standing = gate;
  if (!standing?.stops) return { problem: null, exitOnly: false, code: null };
  let word: GateStepWord;
  try {
    word = standing.stops(mode, orders);
  } catch {
    word = BROKEN;
  }
  if (word === null) return { problem: null, exitOnly: false, code: null };
  if (typeof word === 'string') return { problem: `${PREFIX}${word}`, exitOnly: false, code: word };
  return { problem: null, exitOnly: true, code: word.code };
}

/** Whether a problem code is a page's gate's. */
export const isGateProblem = (code: string): boolean => code.startsWith(PREFIX);

/** A gate's refusal in the page's words; null when no gate stands to word it any more. */
export function gateWords(code: string): string | null {
  if (!gate || !isGateProblem(code)) return null;
  try {
    return gate.words(code.slice(PREFIX.length));
  } catch {
    return null;
  }
}
