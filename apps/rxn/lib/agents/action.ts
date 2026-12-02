/**
 * An agent's one action, the same on its card on the shelf and at the top of its own page: a card
 * never offers what its page does not. «Run» only while a run can really start; else its replay in the Demo league;
 * one that places no orders is «used»; with nothing else to offer, Demo itself; a withdrawn one shows its passport.
 * And which agents have no trade to show yet: the shelf leaves them out. Pure: tested by `action.test.mjs`. Relative
 * imports only.
 */

import { TERMINAL } from '../places.ts';

export type AgentActionKind = 'run' | 'watch' | 'use' | 'demo' | 'passport';

/** `hash` — the part of the agent's page it leads to; null — the terminal in Demo. */
export type AgentAction = Readonly<{ kind: AgentActionKind; hash: '#run' | '#demo' | '#passport' | null }>;

/**
 * `runnable` — it takes runs (not withdrawn, not removed); `trades` — it places orders; `canRun` — a run can start now
 * (the market open, RXN's agent package published); `replay` — it has a replay in the Demo league.
 */
export type AgentState = Readonly<{ runnable: boolean; trades: boolean; canRun: boolean; replay: boolean }>;

export function actionOf({ runnable, trades, canRun, replay }: AgentState): AgentAction {
  if (runnable && trades && canRun) return { kind: 'run', hash: '#run' };
  if (replay) return { kind: 'watch', hash: '#demo' };
  if (runnable && !trades) return { kind: 'use', hash: '#run' };
  if (runnable) return { kind: 'demo', hash: null };
  return { kind: 'passport', hash: '#passport' };
}

/** The action's words: keys of the `agents` dictionary, the page's own. */
export const ACTION_WORDS = { run: 'agent.run', watch: 'agent.watch', use: 'run.noOrders', demo: 'run.openPractice', passport: 'passport.title' } as const satisfies Record<AgentActionKind, string>;

/** Where it leads from the shelf (an address of the English site): the agent's page at its part, or the terminal in Demo. */
export const actionHref = (action: AgentAction, page: string): string => (action.hash === null ? `${TERMINAL}?practice=1` : `${page}${action.hash}`);

/**
 * Whether an agent has no trade to show yet: its record from real fills shows no number, and — one with a replay in the
 * Demo league — its replay has placed no order; one without a replay, if it places orders at all (an agent that only
 * reads the market has no trade to wait for). Such agents are not on the shelf.
 */
export function idleOf(agent: Readonly<{ trades: boolean; number: boolean; replay: Readonly<{ lastOrderAt: number | null }> | null }>): boolean {
  if (agent.number) return false;
  return agent.replay ? agent.replay.lastOrderAt === null : agent.trades;
}
