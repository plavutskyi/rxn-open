import { create } from 'zustand';
import { HOLD_VERSION, holdMatches, type HoldBooks, type HoldParams, type HoldState, type HoldWait } from '../../engine/hold.ts';
import { mandateProblem, type MandateV2 } from '../../engine/mandate.ts';
import { sanitizePlanEntry, type Plan } from '../../engine/plan.ts';

/**
 * «Hold this plan for me» in Demo: the plans held on paper, one a market, kept in this browser under Demo's own
 * name (`rxn.practice.holds.v1`, the Cookie Policy's «Demo») — the plan as the person made it, the bot's parameters and the
 * mandate a live run would sign (unsigned here: Demo has no wallet), where it stands, and what it made. Written by the tab
 * that practises (`hold-run.ts`); read by the card (`components/plan/HoldPlan.tsx`).
 *
 * A kept hold is read back whole or not at all (`parseHold`): its mandate the engine's own rules, its parameters the ones
 * the mandate names by their hash, its market the one both name.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const HOLDS_KEY = 'rxn.practice.holds.v1';

/** What the bot did last, said once on the card: a code and its moment. */
export type HoldSaid = Readonly<{ what: 'start' | 'enter' | 'exits' | 'exit' | 'refused'; code: string | null; at: number }>;

export type DemoHold = Readonly<{
  id: string;
  coin: string;
  /** The plan it holds, as the person made it. */
  plan: Plan;
  params: HoldParams;
  mandate: MandateV2;
  /** Whose rules it holds to: a wallet's, or Demo's own (`DEMO_RULES`). */
  rulesOf: string;
  state: HoldState;
  startedAt: number;
  books: HoldBooks;
  /** Its own order on its way. */
  pending: Readonly<{ kind: 'enter' | 'exit'; why?: 'WRONG' | 'DONE'; at: number }> | null;
  /** The trades of its market already read. */
  seen: readonly string[];
  /** Why it waits for its entry; null — it does not wait. */
  wait: HoldWait | null;
  said: HoldSaid | null;
  /** Where the Guard stood for its position, as last seen: a close there is the Guard's. */
  guardAt: number | null;
}>;

/** Demo's own rules, kept beside a wallet's under this name, for a browser that has never connected one. */
export const DEMO_RULES = 'demo';

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const PHASES: readonly string[] = ['waiting', 'holding', 'over'];

/** A kept hold, or null when it is not one whole. */
export function parseHold(raw: unknown): DemoHold | null {
  const h = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!h || typeof h.id !== 'string' || typeof h.coin !== 'string' || typeof h.rulesOf !== 'string' || !finite(h.startedAt)) return null;
  const params = h.params as HoldParams | undefined;
  const mandate = h.mandate as MandateV2 | undefined;
  if (!params || typeof params !== 'object' || params.version !== HOLD_VERSION || !mandate || typeof mandate !== 'object') return null;
  if (mandateProblem(mandate) || !holdMatches(params, mandate) || params.coin !== h.coin) return null;
  /* The plan read through the engine's own reading of a journal entry's plan: half a plan is none. */
  const plan = sanitizePlanEntry({ version: 1, coin: h.coin, side: params.side, at: 0, price: 1, plan: h.plan, trend: {}, news: [], checks: [] })?.plan ?? null;
  if (!plan || plan.coin !== h.coin || plan.side !== params.side) return null;
  const s = h.state as HoldState | undefined;
  if (!s || typeof s !== 'object' || !PHASES.includes(s.phase)) return null;
  const b = h.books as HoldBooks | undefined;
  if (!b || ![b.realised, b.fees, b.funding].every(finite)) return null;
  if (!Array.isArray(h.seen)) return null;
  return { ...(raw as DemoHold), plan };
}

type State = Readonly<{ holds: Readonly<Record<string, DemoHold>> }>;

function readHolds(): Record<string, DemoHold> {
  try {
    const kept = typeof localStorage === 'undefined' ? null : (JSON.parse(localStorage.getItem(HOLDS_KEY) ?? 'null') as unknown);
    if (!kept || typeof kept !== 'object') return {};
    const out: Record<string, DemoHold> = {};
    for (const raw of Object.values(kept as Record<string, unknown>)) {
      const h = parseHold(raw);
      if (h && !Object.hasOwn(out, h.coin)) out[h.coin] = h;
    }
    return out;
  } catch {
    return {};
  }
}

export const usePlanHolds = create<State>(() => ({ holds: readHolds() }));

let writes: () => boolean = () => false;
/** Whether this tab writes what the browser keeps: the runner says so (the tab that practises). */
export function holdWriter(may: () => boolean): void {
  writes = may;
}

function keep(): void {
  if (!writes()) return;
  try {
    localStorage.setItem(HOLDS_KEY, JSON.stringify(usePlanHolds.getState().holds));
  } catch {
    /* A full or closed storage: the hold lives on in the page. */
  }
}

/** The plan held on a market and not over — waiting or holding — or null. */
export function holdOn(coin: string): DemoHold | null {
  const holds = usePlanHolds.getState().holds;
  const h = Object.hasOwn(holds, coin) ? holds[coin] : undefined;
  return h && h.state.phase !== 'over' ? h : null;
}

export function putHold(hold: DemoHold): void {
  usePlanHolds.setState((st) => ({ holds: { ...st.holds, [hold.coin]: hold } }));
  keep();
}

/** An ended hold's line put away. */
export function dropHold(coin: string): void {
  const h = usePlanHolds.getState().holds[coin];
  if (!h || h.state.phase !== 'over') return;
  usePlanHolds.setState((st) => {
    const holds = { ...st.holds };
    delete holds[coin];
    return { holds };
  });
  keep();
}

export function rereadHolds(): void {
  usePlanHolds.setState({ holds: readHolds() });
}

export function resetHolds(): void {
  usePlanHolds.setState({ holds: {} });
  keep();
}
