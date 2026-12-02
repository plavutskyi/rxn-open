/**
 * The Demo league as rxn.gg shows it, read on the server for everyone — only in a build with the arena
 * (`RXN_ARENA`). Each of the league's markets — Hyperliquid's candles of the agents' frame and its funding — is read once
 * an hour from the league's own history (`league-history.ts`: kept from its start on, since Hyperliquid gives
 * only its last 5 000 candles) and from Hyperliquid's public info for what was not kept yet, and the engine replays every
 * agent on it from the league's start to the last hour that closed (`engine/demo-league.ts`; Range Keeper's grid —
 * `demo-grid.ts`): no number here is written by hand, and none is a fill — the pages say «Demo · replay» and the date it
 * counts from.
 *
 * One league an hour: everyone who reads it within the hour sees the same board, on every server (closed candles only).
 * A read that fails is not asked again on each view: for `REST_MS` the league answers at once — with the last board it
 * read, while that is under `STALE_MS` old (it says its own hour), or null; a page then says the league could not be
 * read, never that nobody traded. An agent whose history no longer reaches back to its warm-up — a candle it needs kept
 * nowhere and no longer given — has no replay on the board (`replayAgent`), and the board says so (`gone`): the past is
 * never counted again from a later start.
 *
 * Each board is kept in the market's store before anyone sees it (`keepBoard`): every one of RXN's agents that
 * withdrew itself, and the hour every other one was seen trading on — so a withdrawal seen by any page or any instance
 * stands everywhere at once, and an instance that cannot read Hyperliquid just then has the latest word. A write the
 * store refused is tried again with each view the board is served to, until the store took all of it. Server only.
 */

import { FRAME_MS, type Bar, type FundingRow } from '../../engine/backtest.ts';
import { demoTable, leagueHour, leagueStart, replayAgent, withdrewItself, type DemoHistory, type DemoReplay } from '../../engine/demo-league.ts';
import { versusWaitOf, type VersusWait } from '../../engine/versus.ts';
import { info } from '../markets/read.ts';
import { AGENT_ARENA } from '../network.ts';
import { DEMO_AGENTS, demoAgentOf } from './demo-agents.ts';
import { demoMakers } from './demo-grid.ts';
import { leagueHistoryReader, longestWarmup, pagedCandles, pagedFunding, type LeagueHistoryRead } from './league-history.ts';
import { leagueStoreOf } from './league-store.ts';
import type { Listing } from './listing.ts';
import { agentStoreOf, type AgentStore } from './store.ts';

/**
 * The league at one hour: `at` — the hour it goes to, `from` — the date it counts from, which the pages say; `gone` — RXN's
 * own agents with no replay because a candle their record needs is no longer to be had (`replayAgent`: kept nowhere, and
 * Hyperliquid no longer gives it), which the pages say plainly; never one the store could not answer for just then.
 */
export type DemoLeague = Readonly<{ at: number; from: number; replays: readonly DemoReplay[]; gone?: readonly string[]; waits?: Readonly<Record<string, VersusWait>> }>;

/** One ask of Hyperliquid's info API (`lib/markets/read.ts` `info`): JSON, or a throw. */
export type DemoRead = (body: unknown) => Promise<unknown>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** After a read failed, how long the league asks nothing of the venue: a failing venue costs one view a while, not each. */
export const REST_MS = 2 * 60_000;
/** How old a board may be to stand in for one the venue would not give. */
export const STALE_MS = 3 * HOUR;

/** A market's candles of a frame from `from` (less the league's longest warm-up of that frame) to `hour`, page by page, from Hyperliquid. */
export async function candles(read: DemoRead, coin: string, frame: keyof typeof FRAME_MS, from: number, hour: number): Promise<Bar[]> {
  const out = await pagedCandles(read, coin, frame, from - longestWarmup(frame) * FRAME_MS[frame], hour);
  if (!out.length) throw new Error(`no candles for ${coin}`);
  return out;
}

/** A market's hourly funding from a day before `from` to `hour`, page by page, from Hyperliquid. */
export const funding = (read: DemoRead, coin: string, from: number, hour: number): Promise<FundingRow[]> => pagedFunding(read, coin, from - DAY, hour);

/**
 * Every agent replayed from the league's start to `hour`, on one read of each of its markets — the league's own history
 * first, Hyperliquid for the rest (`league-history.ts`). An agent with no replay is `gone` only when the store answered:
 * read from Hyperliquid alone because the store did not, it may have one kept, so the league is not read this time.
 */
async function build(read: DemoRead, hour: number, history: LeagueHistoryRead): Promise<DemoLeague> {
  const from = leagueStart(hour);
  const got = await history(read, hour);
  const waits: Record<string, VersusWait> = {};
  const replays = DEMO_AGENTS.map((agent) => {
    const markets: Record<string, DemoHistory> = {};
    for (const m of agent.markets) markets[m.coin] = { bars: got.bars.get(`${m.coin}|${agent.bot.frame}`) ?? [], funding: got.funding.get(m.coin) ?? [] };
    const replay = replayAgent(agent, markets, hour, from, demoMakers);
    // No order yet: what its rule waits for, on the very candles its replay read (`versusWaitOf`) — said, never left blank.
    if (replay && replay.orders === 0) {
      const wait = versusWaitOf(agent, markets, hour);
      if (wait) waits[agent.id] = wait;
    }
    return replay;
  });
  const gone = DEMO_AGENTS.filter((_, i) => replays[i] === null).map((a) => a.id);
  if (gone.length && got.unsure) throw new Error(`the league's own history did not answer: no replay of ${gone.join(', ')}`);
  return { at: hour, from, replays: demoTable(replays), gone, waits };
}

/**
 * A league reader with its own memory: the board of the hour, shared while it is read; the last good one; when a read
 * last failed; the last board kept whole. `read` — Hyperliquid (tests give their own); `keep` — what is done with each
 * board before it answers with it (rxn.gg's own reader keeps what the board says in the market's store, `keepBoard`);
 * `history` — how it reads the league's candles and funding (rxn.gg's: what was kept first, `leagueHistoryReader`; by
 * default Hyperliquid alone).
 * A keep that throws costs the view nothing — the board is shown all the same — and is done again on the next view the
 * board is served to, the hour's own or one standing in, until it goes through; once it has, that board is not kept again.
 */
export function demoLeagueReader(read: DemoRead = info, keep: (league: DemoLeague) => Promise<void> = async () => undefined, history: LeagueHistoryRead = leagueHistoryReader()) {
  let good: DemoLeague | null = null;
  let running: { hour: number; value: Promise<DemoLeague> } | null = null;
  let failedAt = Number.NEGATIVE_INFINITY;
  let kept: DemoLeague | null = null;
  let keeping: { league: DemoLeague; value: Promise<void> } | null = null;
  /** The board kept before it is shown: once, however many views ask for it at the same moment. */
  function keptBefore(league: DemoLeague): Promise<void> {
    if (league === kept) return Promise.resolve();
    if (keeping?.league !== league) {
      const value: Promise<void> = Promise.resolve()
        .then(() => keep(league))
        .then(
          () => {
            if (!kept || league.at >= kept.at) kept = league;
          },
          () => undefined,
        )
        .then(() => {
          if (keeping?.value === value) keeping = null;
        });
      keeping = { league, value };
    }
    return keeping.value;
  }
  async function boardAt(now: number): Promise<DemoLeague | null> {
    const hour = leagueHour(now);
    if (good && good.at === hour) return good;
    const standIn = good && hour - good.at <= STALE_MS ? good : null;
    if (now - failedAt < REST_MS) return standIn;
    if (!running || running.hour !== hour) {
      const value = build(read, hour, history);
      running = { hour, value };
      const done = () => {
        if (running?.value === value) running = null;
      };
      value.then(
        (league) => {
          if (!good || league.at >= good.at) good = league;
          done();
        },
        () => {
          failedAt = Math.max(failedAt, now);
          done();
        },
      );
    }
    try {
      return await running.value;
    } catch {
      return standIn;
    }
  }
  return async function demoLeague(now: number = Date.now(), arena: boolean = AGENT_ARENA): Promise<DemoLeague | null> {
    if (!arena) return null;
    const league = await boardAt(now);
    if (league) await keptBefore(league);
    return league;
  };
}

/**
 * What one board says of RXN's own agents, kept in the market's store: when each that withdrew itself did —
 * the first moment stays — and, of each that trades on, the board's hour. Every agent's word is tried; when the store
 * refused any, it throws once all were tried, and the reader keeps the board again with its next view
 * (`demoLeagueReader`) — what the store took already costs it nothing then (`redisAgentStore` remembers it).
 */
export async function keepBoard(store: AgentStore | null, league: DemoLeague): Promise<void> {
  if (!store) return;
  const kept = await Promise.allSettled(
    league.replays
      .filter((r) => demoAgentOf(r.agent))
      .map(async (r) => {
        if (withdrewItself(r)) await store.keepSelfWithdrawn(r.agent, r.endedAt ?? r.through);
        else await store.keepSelfChecked(r.agent, league.at);
      }),
  );
  const refused = kept.filter((k) => k.status === 'rejected').length;
  if (refused) throw new Error(`the market's store did not keep ${refused} of the board's words`);
}

/**
 * The league now, for rxn.gg's pages and its market: the board of the last hour that closed, on the league's own history
 * and Hyperliquid for what it has not kept yet; null when the league could not be read.
 */
export const demoLeague = demoLeagueReader(
  info,
  (league) => keepBoard(agentStoreOf(), league),
  leagueHistoryReader(() => leagueStoreOf()),
);

/** One agent's replay in the league, or null (not in it, or the league not read). */
export const replayOf = (league: DemoLeague | null, id: string): DemoReplay | null => league?.replays.find((r) => r.agent === id) ?? null;

/** What the league says of one of RXN's own agents at a board's hour (`at`): when it withdrew itself, or null — it trades on. */
export type LeagueWord = Readonly<{ at: number; withdrawnAt: number | null }>;

/** What an agent of the league with no order yet waits for (its rule and its markets' trend), or null. */
export const waitOf = (league: DemoLeague | null, id: string): VersusWait | null => league?.waits?.[id] ?? null;

/** Whether a board has no replay of the agent because a candle its record needs is no longer to be had. */
export const goneOf = (league: DemoLeague | null, id: string): boolean => Boolean(league?.gone?.includes(id));

/** The league read, and no replay of the agent there because a candle its record needs is no longer to be had. */
export class HistoryGone extends Error {
  constructor(id: string) {
    super(`the Demo league no longer has every candle ${id} needs`);
    this.name = 'HistoryGone';
  }
}

/**
 * What the league says now of one of RXN's own agents (for the market's `selfWithdrawal`): when it withdrew
 * itself — it fell its drawdown ceiling, or lost its budget — or that it trades on, each with the hour of the board that
 * says it (a board standing in for one Hyperliquid would not give is older). Null: not in the league, or the build has
 * none. A league not read, or one with no replay of it, throws: it cannot tell, and the market takes the latest word
 * kept, while it is fresh (`lib/agents/http.ts` `selfWithdrawnAt`) — `HistoryGone` when the board read has no replay
 * because a candle the agent's record needs is no longer to be had: no read later will tell either.
 */
export async function selfWithdrawal(id: string, league: () => Promise<DemoLeague | null> = () => demoLeague(), arena: boolean = AGENT_ARENA): Promise<LeagueWord | null> {
  if (!arena || !demoAgentOf(id)) return null;
  const board = await league();
  const replay = replayOf(board, id);
  if (board && !replay && goneOf(board, id)) throw new HistoryGone(id);
  if (!board || !replay) throw new Error(`the Demo league cannot tell whether ${id} withdrew itself`);
  return { at: board.at, withdrawnAt: withdrewItself(replay) ? (replay.endedAt ?? replay.through) : null };
}

/**
 * When one of RXN's own agents withdrew itself, as a page says it: the moment the market's store keeps
 * (`selfWithdrawnAt`, from any read anywhere), else its replay's on this board; null — a creator's agent, or neither says.
 */
export function selfWithdrawnOf(card: Readonly<{ listing: Pick<Listing, 'creator'>; selfWithdrawnAt?: number }>, replay: DemoReplay | null): number | null {
  if (card.listing.creator !== null) return null;
  if (card.selfWithdrawnAt !== undefined) return card.selfWithdrawnAt;
  return replay && withdrewItself(replay) ? (replay.endedAt ?? replay.through) : null;
}
