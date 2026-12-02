/**
 * The phone's first visit in three steps: look at the market, Long or Short, try Demo — the last one
 * the way in without a wallet. What a step needs is done by the page where it can be (a market picked is the look taken,
 * Long or Short tapped is the sides seen, Demo turned on is the whole path walked), and a person who has connected a
 * wallet here before never sees the steps. Kept on the device under the settings' own name (`rxn.settings.*`, the Cookie
 * Policy's «Settings and layout»). Pure: tested by `tests/phone.test.mjs`. Relative imports only.
 */

export const FIRST_KEY = 'rxn.settings.start.v1';

export type Step = 'look' | 'sides' | 'practice';

/** The three, in the order the sheet walks them: every build has them — Demo needs no wallet. */
export const STEPS: readonly Step[] = ['look', 'sides', 'practice'];

export type First = Readonly<{ done: readonly Step[]; closed: boolean }>;

export const FRESH: First = { done: [], closed: false };

const STEP_SET: ReadonlySet<string> = new Set<Step>(STEPS);

/**
 * What the device kept, or a first visit: anything broken reads as never seen. A step the sheet no longer has (the
 * wallet's, kept by an earlier build) is dropped.
 */
export function parseFirst(raw: string | null): First {
  if (!raw) return FRESH;
  try {
    const value = JSON.parse(raw) as { done?: unknown; closed?: unknown };
    const done = Array.isArray(value.done) ? value.done.filter((x): x is Step => typeof x === 'string' && STEP_SET.has(x)) : [];
    return { done: [...new Set(done)], closed: value.closed === true };
  } catch {
    return FRESH;
  }
}

export const serializeFirst = (first: First): string => JSON.stringify({ done: first.done, closed: first.closed });

/** The step taken: kept once, in no particular order. */
export const take = (first: First, step: Step): First => (first.done.includes(step) ? first : { ...first, done: [...first.done, step] });

/** Every step up to and with `step` taken: Long or Short tapped is the market looked at too. */
export const takeUpTo = (first: First, step: Step): First => STEPS.slice(0, STEPS.indexOf(step) + 1).reduce(take, first);

/** The person closed the steps: they do not come back. */
export const close = (first: First): First => (first.closed ? first : { ...first, closed: true });

/**
 * What the page knows now: Demo is on; a wallet is (or was) connected on this device; the market open is one its venue
 * delisted (`gone`) — no Long, no Short, no live price on it.
 */
export type Now = Readonly<{ practice: boolean; account: boolean; gone?: boolean }>;

/**
 * The step to show, or null for none: closed, the person already has an account here, Demo is on — or was tried, which
 * is where the path leads: whoever has been in Demo has seen the market and both sides on the way. On a delisted market
 * the step of Long and Short waits: neither stands under it until another market is picked.
 */
export function stepNow(first: First, now: Now): Step | null {
  if (first.closed || now.account || now.practice || first.done.includes('practice')) return null;
  const step = STEPS.find((one) => !first.done.includes(one)) ?? null;
  return step === 'sides' && now.gone ? null : step;
}

/** Where the person stands among the steps, for the row of three: done, now or later. */
export function marksOf(first: First, current: Step | null): readonly (readonly [Step, 'done' | 'now' | 'later'])[] {
  return STEPS.map((step) => [step, step === current ? 'now' : first.done.includes(step) ? 'done' : 'later'] as const);
}
