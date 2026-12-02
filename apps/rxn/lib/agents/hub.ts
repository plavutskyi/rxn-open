/**
 * What the new agents page says, decided apart from how it is drawn: its tabs and their addresses, each agent
 * card's few figures and its one action, and «Create agent» — the goal, the limits and the setup the person hands their
 * own AI. `components/agents/Hub*.tsx` draw exactly this, so a test of it is a test of the page.
 *
 * - **Only real results, and Demo said as Demo.** A card's figures come from real fills on Hyperliquid (the weekly
 *   statements) when the agent has any; else from its replay in the Demo league, marked «Demo»; else none — the card says
 *   it has no record yet. Never a made-up number.
 * - **A result only past the ranking's floor.** A live record shows its percent as the market's shelf does: over the
 *   ranking's last weeks once it has `AGENT.rankMinTrades` fills in them, else over its whole record once it has that
 *   many in all; with fewer it says «New» and its count — never a percent of a few fills — and with enough fills but no
 *   budget in its statements to count a result against, «New» and that (`newWhyOf`). The curve covers the same span as
 *   the figure.
 * - **Hire** is a run of the agent on one's own account — the agent page's own «Run», where one can start now; with
 *   none, the card opens the agent's page.
 * - **Create agent** signs and starts nothing here — its button says «Continue» — and offers only limits a signed mandate
 *   keeps (`engine/agent-mandate.ts`): the most it may lose, the highest leverage, its markets and its days — and, from
 *   the loss, the most it may hold (`limits.ts` `positionCapOf`). No «budget»: the mandate holds none. Two ways for the
 *   person's AI to trade, each only where it is open: it asks before each trade — every order comes to rxn.gg as a link
 *   the person checks and sends (RXN's hosted MCP), the limits only its instructions — the safer way and the form's
 *   start; or it trades on a key of its own under limits the person signs in their wallet on rxn.gg/agents/connect
 *   («Connect an agent», `connect.ts`), kept by the agent's program on their computer — a gap or an outage can lose more,
 *   and the words say so. The link there carries these very limits (`limits.ts`). The key can trade; it can never
 *   withdraw.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CARD, riskOf, sinceOf, windowOf, windowTrades, weeklyCurve, type Point, type RiskWord } from '../../engine/agent-card.ts';
import { AGENT_CHOICES, AGENT_MANDATE } from '../../engine/agent-mandate.ts';
import { DEMO_LEAGUE, thin, type DemoReplay } from '../../engine/demo-league.ts';
import { AGENTS_PATH } from '../places.ts';
import { CONNECT_PATH } from './connect.ts';
import { limitsQueryOf, lossAllowed, marketsAllowed, positionCapOf, typedUsdOf } from './limits.ts';
import { netOfLine } from './ledger.ts';
import { spanOf, type Span, type StatementWeek } from './passport.ts';
import { AGENT } from './rules.ts';

// ---------- the tabs ----------

export const HUB_TABS = ['top', 'versus', 'mine'] as const;
export type HubTab = (typeof HUB_TABS)[number];

/** The tab an address asks for (`?tab=`): one of the three, else Top agents. */
export function tabOf(raw: unknown): HubTab {
  const word = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return (HUB_TABS as readonly string[]).includes(word) ? (word as HubTab) : 'top';
}

/** A tab's address on the English site: Top agents is the page itself. */
export const tabPathOf = (tab: HubTab): string => (tab === 'top' ? AGENTS_PATH : `${AGENTS_PATH}?tab=${tab}`);

/** Where «Create agent» stands on the page: the form beside Top agents and My agents. */
export const CREATE_ID = 'create';

/** The tabs that carry «Create agent» beside them; the others link to it. */
export const withCreate = (tab: HubTab): boolean => tab === 'top' || tab === 'mine';

/**
 * Where a shelf's example card leads (an address of the English site; `components/agents/ExampleCard.tsx`): «Create
 * agent» — the form on the agents page — where creating is open here, else «Connect your AI» under My agents.
 */
export const exampleOf = (createOpen: boolean): Readonly<{ path: string; action: 'create' | 'connect' }> =>
  createOpen ? { path: `${AGENTS_PATH}#${CREATE_ID}`, action: 'create' } : { path: `${tabPathOf('mine')}#connect`, action: 'connect' };

// ---------- an agent's card ----------

/** What a card's first figure covers: the last `CARD.days`, the record since its start (shorter than that), or weeks of statements. */
export type Period = Readonly<{ kind: 'days'; n: number } | { kind: 'since'; at: number } | { kind: 'weeks'; n: number }>;

export type Figures = Readonly<{
  /**
   * Real fills on Hyperliquid, or the Demo league's replay — said as Demo on the card; or `new` — real fills, but fewer
   * than the ranking's floor: no percent, no curve, only how many.
   */
  source: 'live' | 'demo' | 'new';
  period: Period;
  returnBps: number | null;
  drawdownBps: number | null;
  /** Trades in the same span; null — not known for it. */
  trades: number | null;
  curve: readonly Point[];
  hold: readonly Point[];
}>;

/** A week of a curve: its start and end, ms, and its net in dollars. */
export type CurveWeek = readonly [number, number, number];

/**
 * A live record as the statements give it: its last weeks' span and those weeks for the curve, its whole record's span
 * and all its weeks.
 */
export type LiveRecord = Readonly<{ recent: Span; all: Span; weeks: readonly CurveWeek[]; recentWeeks: readonly CurveWeek[] }>;

const DAY_MS = 86_400_000;
const dayOfMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * An agent's live record from the weekly statements (real fills only), as its passport counts it: the ranking's last
 * weeks, the whole record, and each week's net for the curve — or null when no statement has a fill of it.
 */
export function liveRecordOf(weeks: readonly StatementWeek[], agent: string, publishedAt: number): LiveRecord | null {
  const sorted = [...weeks].sort((a, b) => (a.end < b.end ? -1 : 1));
  const published = dayOfMs(publishedAt);
  const all = spanOf(sorted, agent, published);
  if (all.fills <= 0) return null;
  const last = sorted.slice(-AGENT.rankWeeks);
  const recent = spanOf(last, agent, published);
  const curveOf = (list: readonly StatementWeek[]): CurveWeek[] =>
    list
      .filter((w) => w.end >= published)
      .flatMap((w) => {
        const line = w.lines.find((l) => l.agent === agent);
        return line ? [[Date.parse(`${w.start}T00:00:00Z`), Date.parse(`${w.end}T00:00:00Z`) + DAY_MS, netOfLine(line) / 1_000_000] as const] : [];
      });
  return { recent, all, weeks: curveOf(sorted), recentWeeks: curveOf(last) };
}

/** How a live record stands against the ranking's floor: its last weeks, its whole record, or still «New». */
export function liveStandOf(live: LiveRecord): 'recent' | 'all' | 'new' {
  if (live.recent.fills >= AGENT.rankMinTrades && live.recent.returnBps !== null) return 'recent';
  if (live.all.fills >= AGENT.rankMinTrades && live.all.returnBps !== null) return 'all';
  return 'new';
}

/** A replay that has not started: its first candle has not closed. */
const notStarted = (r: DemoReplay) => r.through <= r.from;

/**
 * A card's figures, each over one span — the figure, its fall, its trades and its curve alike:
 *
 * - live past the ranking's floor — its last weeks (`recent`) once it has `AGENT.rankMinTrades` fills in them, else its
 *   whole record once it has that many in all, with a curve of those weeks' statements;
 * - else its Demo replay once started — the last `CARD.days`, its trades in them when known, just holding beside it;
 * - else live fills under the floor — «New» and how many, no percent;
 * - else none.
 */
export function figuresOf(input: Readonly<{ live: LiveRecord | null; replay: DemoReplay | null }>): Figures | null {
  const { live, replay } = input;
  const stand = live && live.all.fills > 0 ? liveStandOf(live) : null;
  if (live && stand === 'recent') {
    return {
      source: 'live',
      period: { kind: 'weeks', n: live.recent.weeks },
      returnBps: live.recent.returnBps,
      drawdownBps: live.recent.drawdownBps,
      trades: live.recent.fills,
      curve: weeklyCurve(live.recentWeeks),
      hold: [],
    };
  }
  if (live && stand === 'all') {
    const first = live.all.from ? Date.parse(`${live.all.from}T00:00:00Z`) : (live.weeks[0]?.[0] ?? Number.NaN);
    return {
      source: 'live',
      period: Number.isFinite(first) ? { kind: 'since', at: first } : { kind: 'weeks', n: live.all.weeks },
      returnBps: live.all.returnBps,
      drawdownBps: live.all.drawdownBps,
      trades: live.all.fills,
      curve: weeklyCurve(live.weeks),
      hold: [],
    };
  }
  if (replay && !notStarted(replay)) {
    const win = windowOf(replay.curve, replay.budgetUsd);
    if (!win) return null;
    const closes = replay.recent.filter((o) => o.pnlUsd !== null).map((o) => o.at);
    return {
      source: 'demo',
      period: win.full ? { kind: 'days', n: CARD.days } : { kind: 'since', at: replay.from },
      returnBps: win.returnBps,
      drawdownBps: win.drawdownBps,
      trades: windowTrades(win, replay.trades, closes, replay.orders <= replay.recent.length),
      curve: thin(win.points, DEMO_LEAGUE.spark),
      hold: thin(sinceOf(replay.holdCurve, win.from), DEMO_LEAGUE.spark),
    };
  }
  if (live && stand === 'new') {
    return { source: 'new', period: { kind: 'weeks', n: live.all.weeks }, returnBps: null, drawdownBps: null, trades: live.all.fills, curve: [], hold: [] };
  }
  return null;
}

/**
 * Whether an agent stands on the shelf: only with a trade to show — real fills (`live`, or `new` under the ranking's
 * floor), or a Demo replay that placed an order. One with none keeps its own page at its address, but the shelf never
 * shows a card of zeros; a shelf with none says so with one example card.
 */
export const tradedOf = (figures: Figures | null, replay: Readonly<{ orders: number }> | null): boolean =>
  figures !== null && (figures.source !== 'demo' || (replay?.orders ?? 0) > 0);

/**
 * Why a «New» card shows no result: too few real fills yet (`trades`) — or enough of them, but no budget in its
 * statements to count a result against (`budget`); null for a card with a result. Never «a result shows from 10» to an
 * agent that already has 12.
 */
export const newWhyOf = (figures: Figures | null): 'trades' | 'budget' | null =>
  figures?.source !== 'new' ? null : (figures.trades ?? 0) >= AGENT.rankMinTrades ? 'budget' : 'trades';

/** The risk word: the most leverage it may take, and the deepest fall of its whole record — live, or its Demo replay. */
export function riskWordOf(input: Readonly<{ maxLeverage: number; live: LiveRecord | null; replay: DemoReplay | null }>): RiskWord {
  const { live, replay } = input;
  const fall = live && live.all.fills > 0 ? live.all.drawdownBps : replay && !notStarted(replay) ? replay.drawdownBps : null;
  return riskOf({ maxLeverage: input.maxLeverage, drawdownBps: fall });
}

export type HubAction = Readonly<{ kind: 'hire' | 'open'; href: string }>;

/**
 * A card's one action: «Hire» — a run on one's own account, the agent page's own «Run», only where one can start now and
 * only for an agent that takes runs and places orders; otherwise «Open»: its page, at its Demo replay when it has one.
 * «Follow» stays on the agent's page, beside the accounts one may copy: an agent nobody runs has none, and «Hire» never
 * leads where nothing can start. The card never offers what its page does not.
 */
export function hireOf(input: Readonly<{ id: string; runnable: boolean; trades: boolean; canRun: boolean; replay: boolean }>): HubAction {
  const page = `${AGENTS_PATH}/${input.id}`;
  if (input.runnable && input.trades && input.canRun) return { kind: 'hire', href: `${page}#run` };
  return { kind: 'open', href: input.replay ? `${page}#demo` : page };
}

// ---------- Create agent ----------

/** The form's choices: the limits a person's wallet may sign (`engine/agent-mandate.ts`), and how long a goal may be. */
export const CREATE = {
  goalMax: 400,
  minUsd: AGENT_MANDATE.minLossUsd,
  maxUsd: AGENT_MANDATE.maxLossUsd,
  leverage: AGENT_CHOICES.leverage,
  markets: AGENT_CHOICES.markets,
  maxMarkets: AGENT_MANDATE.maxMarkets,
  days: AGENT_CHOICES.days,
  /** What the form starts with: the signing page's own start. */
  start: { lossUsd: AGENT_CHOICES.start.lossUsd, leverage: AGENT_CHOICES.start.leverage, markets: AGENT_CHOICES.start.markets, days: AGENT_CHOICES.start.days },
} as const;

export type CreateDraft = Readonly<{ goal: string; lossUsd: number; leverage: number; markets: readonly string[]; days: number; ask: boolean }>;

export type CreateProblem = 'GOAL' | 'GOAL_LONG' | 'LOSS' | 'LEVERAGE' | 'MARKETS' | 'DAYS';

/** What is wrong with a draft, the first thing only — or null when it can start. */
export function createProblemOf(d: CreateDraft): CreateProblem | null {
  const goal = d.goal.trim();
  if (!goal) return 'GOAL';
  if (goal.length > CREATE.goalMax) return 'GOAL_LONG';
  if (!lossAllowed(d.lossUsd)) return 'LOSS';
  if (!(CREATE.leverage as readonly number[]).includes(d.leverage)) return 'LEVERAGE';
  if (!marketsAllowed(d.markets)) return 'MARKETS';
  if (!(CREATE.days as readonly number[]).includes(d.days)) return 'DAYS';
  return null;
}

/** A sum typed in a field: dollars with at most cents — a decimal comma read as one (`limits.ts` `typedUsdOf`) — or NaN. */
export const usdOf = (text: string): number => typedUsdOf(text) ?? Number.NaN;

/** The most the agent may hold under the draft's loss — what the signed mandate keeps it to; null for a loss it cannot sign. */
export const createCapOf = (lossUsd: number): number | null => (lossAllowed(lossUsd) ? positionCapOf(lossUsd) : null);

/**
 * Which ways are open now: `ask` — RXN's hosted MCP sends every order as a link (the build serves it); `own` — the AI's
 * own key within signed limits («Connect an agent» open). With only one open, the form holds it; with none, it waits.
 */
export type CreateModes = Readonly<{ ask: boolean; own: boolean }>;

/** The switch's place to start: the safer way — asking before each trade — wherever it is open; else its own key. */
export const askStartOf = (modes: CreateModes): boolean => modes.ask;

/** Whether the person may turn «Ask me before each trade» either way: both ways open. */
export const askFreeOf = (modes: CreateModes): boolean => modes.ask && modes.own;

/** Whether the form can start at all. */
export const createOpenOf = (modes: CreateModes): boolean => modes.ask || modes.own;

/** The draft's limits as a mandate names them. */
const limitsOf = (d: CreateDraft) => ({ lossUsd: d.lossUsd, leverage: d.leverage, markets: marketsAllowed(d.markets) ?? d.markets, days: d.days });

/**
 * rxn.gg/agents/connect with the draft's limits (English site; the page localises it): the signing page starts from
 * them, and the person pastes their agent's address there. On a testnet site the link says so, as the agent's own does:
 * the page refuses a link made for the other network.
 */
export const signLinkOf = (d: CreateDraft, network: 'mainnet' | 'testnet' = 'mainnet'): string =>
  `${CONNECT_PATH}?${limitsQueryOf(limitsOf(d))}${network === 'testnet' ? '&network=testnet' : ''}`;

/**
 * The words the person hands their AI: the setup sentence (rxn.gg/agents.md), the goal in their own words, the limits,
 * and how it trades — each order as a link to check, or on its own key within limits they sign, the link to the signing
 * page carrying them. In English, like the setup sentence: they are for the AI. Nothing secret is in them.
 */
export function setupOf(d: CreateDraft, sentence: string): string {
  const limits = limitsOf(d);
  const days = `${d.days} ${d.days === 1 ? 'day' : 'days'}`;
  const cap = createCapOf(d.lossUsd);
  return [
    sentence,
    `Then trade for me toward this goal: ${d.goal.trim().replace(/\s+/g, ' ')}`,
    `Lose at most $${d.lossUsd}. Leverage up to ${d.leverage}x. Markets: ${limits.markets.join(', ')}. For ${days}.${cap === null ? '' : ` Hold at most $${cap} in positions.`}`,
    d.ask
      ? ASK_LINE
      : `Trade on an agent key of your own within these limits: make the key with connect, then send me its link to rxn.gg/agents/connect with these limits added: &${limitsQueryOf(limits)} — I sign them there in my wallet. The key can trade and can never withdraw.`,
  ].join('\n');
}

const ASK_LINE = 'Ask me before each trade: send each order as a link to rxn.gg that I check and send myself. Never sign or send anything for me.';

// ---------- Use this agent (its page) ----------

/** The limits «Use this agent» offers: a loss, the highest leverage up to the agent's own, its days — its markets as they are. */
export type HireLimits = Readonly<{ lossUsd: number; leverage: number; days: number }>;

/** The leverage choices for an agent: the form's, up to its own highest — never more than it may take; at least 1×. */
export const hireLeverageOf = (maxLeverage: number): readonly number[] => {
  const kept = CREATE.leverage.filter((n) => n <= maxLeverage);
  return kept.length ? kept : [1];
};

/** The losses offered: the signing page's first four — one row of chips — and the agent's suggested one beside them when a mandate can hold it. */
export const hireLossesOf = (lossUsd: number): readonly number[] => [...new Set([...AGENT_CHOICES.lossUsd.slice(0, 4), ...(lossAllowed(lossUsd) ? [lossUsd] : [])])].sort((a, b) => a - b);

/** Where «Use this agent» starts: its own suggested loss and days when the form offers them, its highest leverage there. */
export function hireStartOf(listing: Readonly<{ lossUsd: number; maxLeverage: number; days: number }>): HireLimits {
  const lev = hireLeverageOf(listing.maxLeverage);
  const days = CREATE.days.filter((n) => n <= listing.days);
  return { lossUsd: lossAllowed(listing.lossUsd) ? listing.lossUsd : CREATE.start.lossUsd, leverage: lev[lev.length - 1]!, days: days.length ? days[days.length - 1]! : CREATE.days[0] };
}

/**
 * The words one hands one's own AI to use an agent (rxn.gg/agents/<id>): the setup sentence, the agent's own strategy as
 * written — RXN's in English, a creator's in their words — and the person's limits, asking before each trade: every order
 * comes to rxn.gg as a link they check and send (RXN's hosted MCP). Nothing secret, nothing signed.
 */
export function hireSetupOf(agent: Readonly<{ id: string; name: string; strategy: string; markets: readonly string[] | '*' }>, l: HireLimits, sentence: string): string {
  const days = `${l.days} ${l.days === 1 ? 'day' : 'days'}`;
  const markets = agent.markets === '*' ? 'only those its strategy names' : agent.markets.join(', ');
  const strategy = agent.strategy
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
  return [sentence, `Then trade for me by the ${agent.name} strategy (rxn.gg/agents/${agent.id}):`, strategy, `Lose at most $${l.lossUsd}. Leverage up to ${l.leverage}x. Markets: ${markets}. For ${days}.`, ASK_LINE].join('\n');
}
