/**
 * RXN's own agents: the market's first shelf, written by RXN in the words a person's AI agent follows with
 * RXN's MCP tools (`apps/rxn-mcp`). They run as any agent runs — the person's budget, the person's mandate, the
 * person's key — and earn nobody a share: their creator is RXN. Their numbers are 1 to 99; the store gives creators'
 * agents 100 and up, so a house agent's tag is never a creator's.
 *
 * Their results are the same as everyone's: real fills of real runs only. Until they have some, they are «New».
 *
 * **To the house plan** (`housePlanned`) — only in a build with the arena (`RXN_ARENA`), so
 * rxn.gg without it shows the shelf above as it was: a house agent does only what the plan's bots do. Trend
 * Rider trades the plan's Trend — at most 3×, a stop on the exchange with every entry, 1 % of the budget at risk a trade,
 * only the market regime's way (`demo-agents.ts`). The other three are withdrawn as any creator withdraws
 * (`withdrawnAt` — the moment the arena's build first showed them, kept by the store): no new run, their pages and records stay. Funding Harvest held one side of the
 * funding (a bet against the trend: the plan's carry is two legs); Weekend Index faded the weekend's move
 * (the plan keeps it a Monitor's alert); Earnings Guard traded stock perps through the session (the plan's only cuts or
 * hedges a person's own position before a report, and its fills would be that person's result, not an agent's).
 *
 * Pure. Relative imports only.
 */

import agents from '../../i18n/messages/en/agents.ts';
import arena from '../../i18n/messages/en/arena.ts';
import { AGENT_ARENA } from '../network.ts';
import { DEMO_LISTINGS } from './demo-agents.ts';
import { modeOf, type Listing } from './listing.ts';

/** Their words are the dictionary's: English is RXN's own, and what RXN's MCP hands the person's AI. */
const WORDS = agents.house;

/** The first number the store gives a creator's agent. */
export const FIRST_CREATOR_N = 100;

const LAUNCH = Date.UTC(2026, 10, 3);

export const HOUSE: readonly Listing[] = [
  {
    id: 'funding-harvest',
    n: 1,
    name: 'Funding Harvest',
    pitch: WORDS['funding-harvest'].pitch,
    strategy: WORDS['funding-harvest'].strategy,
    markets: '*',
    maxLeverage: 3,
    lossUsd: 50,
    days: 7,
    creator: null,
    at: LAUNCH,
  },
  {
    id: 'trend-rider',
    n: 2,
    name: 'Trend Rider',
    pitch: WORDS['trend-rider'].pitch,
    strategy: WORDS['trend-rider'].strategy,
    markets: ['BTC', 'ETH'],
    maxLeverage: 5,
    lossUsd: 100,
    days: 14,
    creator: null,
    at: LAUNCH,
  },
  {
    id: 'earnings-guard',
    n: 3,
    name: 'Earnings Guard',
    pitch: WORDS['earnings-guard'].pitch,
    strategy: WORDS['earnings-guard'].strategy,
    markets: ['xyz:NVDA', 'xyz:TSLA', 'xyz:AAPL', 'xyz:MSFT'],
    maxLeverage: 3,
    lossUsd: 50,
    days: 7,
    creator: null,
    at: LAUNCH,
  },
  {
    id: 'weekend-index',
    n: 4,
    name: 'Weekend Index',
    pitch: WORDS['weekend-index'].pitch,
    strategy: WORDS['weekend-index'].strategy,
    markets: ['xyz:SP500'],
    maxLeverage: 4,
    lossUsd: 50,
    days: 30,
    creator: null,
    at: LAUNCH,
  },
];

export const houseById = (id: string): Listing | null => HOUSE.find((l) => l.id === id) ?? null;

/** House agents whose words the plan rewrote: theirs are the arena's dictionary's (`arena.house`). */
export const PLAN_WORDS = arena.house;
/** The house agents off the plan, withdrawn. */
export const OFF_PLAN: readonly string[] = ['funding-harvest', 'earnings-guard', 'weekend-index'];

/**
 * The house shelf to the house plan, the three off it withdrawn at `at` (never before their launch) — and, after
 * them, RXN's agents of the Demo league that place no orders (`demo-agents.ts`).
 */
export function housePlanned(at: number): readonly Listing[] {
  const planned = HOUSE.map((l) => {
    if (OFF_PLAN.includes(l.id)) return { ...l, withdrawnAt: Math.max(at, l.at) };
    if (l.id === 'trend-rider') return { ...l, maxLeverage: 3, pitch: PLAN_WORDS['trend-rider'].pitch, strategy: PLAN_WORDS['trend-rider'].strategy, plan: true };
    return l;
  });
  return [...planned, ...DEMO_LISTINGS];
}

/** The house shelf this build shows: as it was, or — with the arena — the plan's, from the moment the store keeps (`at`). */
export const houseOf = (arenaOn: boolean, at: number): readonly Listing[] => (arenaOn ? housePlanned(at) : HOUSE);

/** The house agents as the front page's board shows them: name, and the most times its value a position may be — with the arena, those that take runs. */
export const HOUSE_BOARD: readonly Readonly<{ id: string; name: string; times: number }>[] = (AGENT_ARENA ? housePlanned(Date.UTC(2026, 10, 3)).filter((l) => l.withdrawnAt === undefined && modeOf(l) === 'trade') : HOUSE).map((l) => ({ id: l.id, name: l.name, times: l.maxLeverage }));
