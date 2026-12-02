/**
 * The week's board of Versus as rxn.gg shows it, read on the server for everyone — only in a build with Versus
 * (`RXN_VERSUS`). Once an hour the week's markets are read from Hyperliquid's public info (`candleSnapshot` of every frame
 * the agents trade and the hour's, `fundingHistory`), and the engine counts everyone on them to the last hour that closed
 * (`engine/versus.ts`): RXN's agents replayed on the week's mandate from Monday 00:00, each person from the paper fills
 * RXN's server made at live prices since they joined, and just holding the week's markets. No number is written by
 * hand, and every one of them is paper.
 *
 * One board an hour: everyone who reads it within the hour sees the same table, on every server — a person's fills of
 * this hour count from the next close, as everyone's marks do. A week that ended has its last board for good. A read that
 * fails is not asked again on each view: for `REST_MS` the board answers at once — with the last one it read while it
 * is under `STALE_MS` old (it says its own hour), or null; a page then says the board could not be read.
 *
 * The store is read as it changes, never the week whole (`syncLedger`): a server keeps what it read of the week — every
 * entrant and its fills — and each hour asks only for the entrants that joined or traded since, in pages. Nor is every
 * entrant counted again: a record that ended, or holds nothing and has no new fill, is carried to the hour
 * (`engine/versus.ts` `versusCarry`). A board lists the top `TOP_ROWS` and each of RXN's agents; every other entrant keeps
 * its place and row (`everyone`, `rowOf`).
 *
 * The week's best and worst trade get a replay (`lib/replay`) marked as Demo, once each: the replay's id is kept
 * with the trade's one name, so a link stays the same while the trade stays the best — and only while replays are on.
 *
 * Each row also says what the page marks on it: a person who beat RXN's agents (`beatsBots`), a person's wallet
 * age for a week's prize as its entry read it, and of an agent with no order this week, what its rule waits for
 * (`versusWaitOf`). A week's prize is decided on the board of one past hour (`versusReader(...).at`), counted the same way.
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { FRAME_MS, type Bar, type BotFrame, type FundingRow } from '../../engine/backtest.ts';
import { thin, type DemoHistory } from '../../engine/demo-league.ts';
import { parseReplayCandles, replayOf, replaySpan, replayTradesOf, type ReplayNetwork, type ReplayView } from '../../engine/replay.ts';
import { agentWeek, beatsBots, bestAndWorst, nameOf, replayFillsOf, tradeKeyOf, versusAgentOf, versusBook, versusCarry, versusTable, versusWaitOf, weekHold, weekHour, VERSUS, VERSUS_MARKETS, type VersusEntry, type VersusFill, type VersusKind, type VersusPick, type VersusRecord, type VersusRun, type VersusWait, type VersusWeek } from '../../engine/versus.ts';
import type { WalletAge } from '../../engine/versus-prize.ts';
import { candles, funding, type DemoRead } from '../agents/demo.ts';
import { DEMO_AGENTS } from '../agents/demo-agents.ts';
import { demoMakers } from '../agents/demo-grid.ts';
import { LIMITS, TOP_ROWS } from './limits.ts';
import type { Entrant, VersusStore } from './store.ts';
import { KEEP_DAYS } from './store.ts';

export { TOP_ROWS };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** After a read failed, how long the board asks nothing of the venue. */
export const REST_MS = 2 * 60_000;
/** How old a board may be to stand in for one the venue would not give. */
export const STALE_MS = 3 * HOUR;
/** Points of a curve on the board. */
export const CURVE_POINTS = 48;

/**
 * One row: who, its place on the table, and its week. A person's wallet only when they showed it. `beat` — a person who
 * beat RXN's agents; `age` — a person's wallet age for a week's prize, as its entry read it (null — not read, or no
 * wallet); `wait` — of an agent with no order this week, what its rule waits for (null otherwise).
 */
export type VersusRow = Readonly<{ id: string; kind: VersusKind; name: string; signed: boolean; wallet: string | null; place: number; run: VersusRun; beat: boolean; age: WalletAge | null; wait: VersusWait | null }>;

/** The week's best or worst trade as the page says it: who, the market, the side, when, its net — and its replay's id. */
export type VersusShown = Readonly<{ id: string; kind: VersusKind; name: string; coin: string; side: 'long' | 'short'; openedAt: number; closedAt: number; netUsd: number; returnBps: number; replay: string | null }>;

export type VersusHold = Readonly<{ netUsd: number; returnBps: number; drawdownBps: number; score: number | null; curve: readonly (readonly [number, number])[] }>;

export type VersusBoard = Readonly<{
  week: VersusWeek;
  /** The hour it goes to: the last that closed, or the week's end. */
  at: number;
  /** The week has ended: this board is its last. */
  over: boolean;
  /** The rows a page lists, by place: the top `TOP_ROWS`, and each of RXN's agents below them. */
  rows: readonly VersusRow[];
  /** Everyone on the table. */
  ranked: number;
  /** Every row on the table by its id — a curve only on those listed: one's own row, wherever it stands. */
  everyone: ReadonlyMap<string, VersusRow>;
  /** People who joined and have not traded yet. */
  waiting: number;
  /** Everyone who joined. */
  entrants: number;
  hold: VersusHold | null;
  best: VersusShown | null;
  worst: VersusShown | null;
}>;

/** RXN's agents' names, as their listings write them. */
export const AGENT_NAMES: Readonly<Record<string, string>> = { 'trend-rider': 'Trend Rider', 'breakout-scout': 'Breakout Scout', 'steady-stack': 'Steady Stack', 'range-keeper': 'Range Keeper' };

/** A short wallet: «0x5157…ffee». */
export const shortWallet = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** An entrant's name on the board: its wallet when shown, else its anonymous name. */
export const entrantName = (e: Pick<Entrant, 'id' | 'wallet'>): string => (e.wallet ? shortWallet(e.wallet) : nameOf(e.id));

/** The week's markets and the agents' frames, each read once: hourly for every market, and each frame an agent trades. */
export function weekReads(): readonly Readonly<{ coin: string; frame: BotFrame }>[] {
  const seen = new Map<string, Readonly<{ coin: string; frame: BotFrame }>>();
  for (const m of VERSUS_MARKETS) seen.set(`${m.coin}|1h`, { coin: m.coin, frame: '1h' });
  for (const a of DEMO_AGENTS.map(versusAgentOf)) for (const m of a.markets) seen.set(`${m.coin}|${a.bot.frame}`, { coin: m.coin, frame: a.bot.frame });
  return [...seen.values()];
}

/** The week's history as read: candles by market and frame, funding by market. */
export type WeekData = Readonly<{ bars: ReadonlyMap<string, readonly Bar[]>; funding: ReadonlyMap<string, readonly FundingRow[]> }>;

/** The week's markets read to `hour`: every frame from the agents' warm-up before Monday, funding from a day before it. */
export async function readWeek(read: DemoRead, week: VersusWeek, hour: number): Promise<WeekData> {
  const reads = weekReads();
  const coins = [...new Set(reads.map((r) => r.coin))];
  const [bars, rates] = await Promise.all([Promise.all(reads.map(async (r) => [`${r.coin}|${r.frame}`, await candles(read, r.coin, r.frame, week.from, hour)] as const)), Promise.all(coins.map(async (c) => [c, await funding(read, c, week.from, hour)] as const))]);
  return { bars: new Map(bars), funding: new Map(rates) };
}

const bps = (usd: number) => Math.round((usd / VERSUS.budgetUsd) * 10_000);
const thinRun = (run: VersusRun): VersusRun => ({ ...run, curve: thin(run.curve, CURVE_POINTS) });

/** What makes and keeps a replay of a Demo trade: the replays' own store, and whether they are on. */
export type ReplayMaker = Readonly<{
  network: ReplayNetwork;
  /** Keeps a replay and gives its id; null — not kept. */
  keep: (view: ReplayView) => Promise<string | null>;
}>;

/**
 * A replay of one of the week's trades: its fills as the replay reads them (`replayFillsOf`), the market's candles of
 * the finest interval that shows it whole (`replaySpan`), marked as Demo — a person's paper or an agent's replay — with
 * no account. Null when the candles do not reach.
 */
export async function demoReplayOf(read: DemoRead, pick: VersusPick, network: ReplayNetwork, now: number): Promise<ReplayView | null> {
  const { fills, funding: paid } = replayFillsOf(pick.trade);
  const trade = replayTradesOf(fills, pick.trade.coin).find((t) => t.closedAt !== null);
  if (!trade || trade.closedAt === null) return null;
  const span = replaySpan(trade.openedAt, trade.closedAt, now);
  const candles = parseReplayCandles(await read({ type: 'candleSnapshot', req: { coin: pick.trade.coin, interval: span.interval, startTime: span.start, endTime: span.end } }));
  const view = replayOf({ network, trade, funding: paid, levels: [], levelsKnown: true, candles, span }, { address: null, usd: true });
  return view ? { ...view, demo: pick.kind } : null;
}

/** Each person's record as last counted, with the very fills it was counted from: what `countWeek` may carry on. */
export type Counted = Map<string, Readonly<{ fills: readonly VersusFill[]; record: VersusRecord }>>;

const NO_FILLS: readonly VersusFill[] = [];

/**
 * The week counted at `hour` from what was read: every agent on the week's mandate, every person from their fills, just
 * holding, the table, and the best and worst trade (without their replays). `counted` — each person's record as last
 * counted: one counted from the same fills is carried to the hour where nothing can have moved it (`versusCarry`), and
 * every record counted now is kept in it.
 */
export function countWeek(week: VersusWeek, hour: number, data: WeekData, entrants: readonly Entrant[], fills: Readonly<Record<string, readonly VersusFill[]>>, counted?: Counted): Readonly<{ board: Omit<VersusBoard, 'best' | 'worst'>; best: VersusPick | null; worst: VersusPick | null }> {
  const hourly: Record<string, readonly Bar[]> = {};
  const rates: Record<string, readonly FundingRow[]> = {};
  for (const m of VERSUS_MARKETS) {
    hourly[m.coin] = data.bars.get(`${m.coin}|1h`) ?? [];
    rates[m.coin] = data.funding.get(m.coin) ?? [];
  }
  const entries: VersusEntry[] = [];
  const trades: VersusPick[] = [];
  const names = new Map<string, Readonly<{ name: string; signed: boolean; wallet: string | null; age: WalletAge | null; wait: VersusWait | null }>>();
  for (const agent of DEMO_AGENTS) {
    const history: Record<string, DemoHistory> = {};
    for (const m of versusAgentOf(agent).markets) history[m.coin] = { bars: data.bars.get(`${m.coin}|${agent.bot.frame}`) ?? [], funding: rates[m.coin] ?? [] };
    const played = agentWeek(agent, history, hourly, week, hour, demoMakers);
    if (!played) continue;
    entries.push({ id: agent.id, kind: 'agent', run: played.run });
    for (const trade of played.trades) trades.push({ id: agent.id, kind: 'agent', trade });
    // No order this week: what its rule waits for, on the very candles its replay read.
    const wait = played.run.orders === 0 ? versusWaitOf(agent, history, hour) : null;
    names.set(agent.id, { name: AGENT_NAMES[agent.id] ?? agent.id, signed: false, wallet: null, age: null, wait });
  }
  for (const e of entrants) {
    if (e.joinedAt >= week.to) continue;
    const mine = fills[e.id] ?? NO_FILLS;
    const from = Math.max(e.joinedAt, week.from);
    const had = counted?.get(e.id);
    const record = (had && had.fills === mine && had.record.run.from === from ? versusCarry(had.record, mine, hour) : null) ?? versusBook({ fills: mine, bars: hourly, funding: rates, from, hour });
    counted?.set(e.id, { fills: mine, record });
    const { run, trades: own } = record;
    entries.push({ id: e.id, kind: 'person', run });
    for (const trade of own) trades.push({ id: e.id, kind: 'person', trade });
    names.set(e.id, { name: entrantName(e), signed: e.signed, wallet: e.wallet, age: e.signed ? (e.age?.v ?? null) : null, wait: null });
  }
  const { rows: table, waiting } = versusTable(entries);
  const hold = weekHold(hourly, week, hour);
  const agents = table.filter((r) => r.kind === 'agent').map((r) => r.run);
  const everyone = new Map<string, VersusRow>();
  const rows: VersusRow[] = [];
  table.forEach((r, i) => {
    const place = i + 1;
    const listed = place <= TOP_ROWS || r.kind === 'agent';
    const beat = r.kind === 'person' && beatsBots(r.run, agents, hold?.netUsd ?? null);
    const row: VersusRow = { id: r.id, kind: r.kind, ...names.get(r.id)!, place, run: listed ? thinRun(r.run) : { ...r.run, curve: [] }, beat };
    everyone.set(r.id, row);
    if (listed) rows.push(row);
  });
  const { best, worst } = bestAndWorst(trades.filter((p) => p.trade.closedAt < hour));
  return {
    board: {
      week,
      at: hour,
      over: hour >= week.to,
      rows,
      ranked: table.length,
      everyone,
      waiting,
      entrants: entrants.filter((e) => e.joinedAt < week.to).length,
      hold: hold ? { netUsd: hold.netUsd, returnBps: hold.returnBps, drawdownBps: hold.drawdownBps, score: hold.score, curve: thin(hold.curve, CURVE_POINTS) } : null,
    },
    best,
    worst,
  };
}

const shownOf = (pick: VersusPick, name: string, replay: string | null): VersusShown => ({ id: pick.id, kind: pick.kind, name, coin: pick.trade.coin, side: pick.trade.side, openedAt: pick.trade.openedAt, closedAt: pick.trade.closedAt, netUsd: pick.trade.netUsd, returnBps: bps(pick.trade.netUsd), replay });

/** Each pick's replay: the one kept for the very same trade, or a new one — made, kept and remembered with it. */
async function replayIds(store: VersusStore, week: VersusWeek, picks: Readonly<{ best: VersusPick | null; worst: VersusPick | null }>, read: DemoRead, maker: ReplayMaker | null, now: number) {
  const kept = await store.picks(week.key).catch(() => ({}) as Awaited<ReturnType<VersusStore['picks']>>);
  const out: { best: string | null; worst: string | null } = { best: null, worst: null };
  for (const kind of ['best', 'worst'] as const) {
    const pick = picks[kind];
    if (!pick) continue;
    const key = tradeKeyOf(pick);
    const had = kept[kind];
    if (had?.key === key && had.replay) {
      out[kind] = had.replay;
      continue;
    }
    if (!maker) continue;
    try {
      const view = await demoReplayOf(read, pick, maker.network, now);
      const id = view ? await maker.keep(view) : null;
      if (id) await store.setPick(week.key, kind, { key, replay: id }, week.to + KEEP_DAYS * DAY);
      out[kind] = id;
    } catch (error) {
      console.error('[versus] replay', error instanceof Error ? error.message : 'unknown');
    }
  }
  return out;
}

export type BoardDeps = Readonly<{
  read: DemoRead;
  store: () => VersusStore | null;
  /** How a Demo trade's replay is kept — null while replays are off. */
  replays: () => ReplayMaker | null;
}>;

/** What a server has read of a week: every entrant and its fills, as of the week's count `seq` — and each one's record as last counted. */
export type WeekLedger = { seq: number; entrants: Map<string, Entrant>; fills: Map<string, readonly VersusFill[]>; counted: Counted; reading: Promise<void> };

export const weekLedger = (): WeekLedger => ({ seq: 0, entrants: new Map(), fills: new Map(), counted: new Map(), reading: Promise.resolve() });

/**
 * A week's ledger brought up to the store: the entrants that joined or wrote since its count, read in pages — none when
 * none did. One read of a ledger at a time, so an older answer never lands over a newer one.
 */
export function syncLedger(store: VersusStore, week: string, ledger: WeekLedger): Promise<void> {
  const next = ledger.reading.then(async () => {
    const moved = await store.changed(week, ledger.seq);
    if (!moved.length) return;
    for (const r of await store.records(week, moved.map((m) => m.id))) {
      if (r.entrant) ledger.entrants.set(r.id, r.entrant);
      else ledger.entrants.delete(r.id);
      ledger.fills.set(r.id, r.fills);
    }
    ledger.seq = moved.reduce((most, m) => Math.max(most, m.seq), ledger.seq);
  });
  ledger.reading = next.catch(() => undefined);
  return next;
}

/** Weeks whose ledger a server keeps: this one, and the one before while its last board is made. */
const LEDGERS = 2;

/**
 * A board reader with its own memory: each week's board of the hour, shared while it is read; the last good one of
 * each week; what it read of each running week (`WeekLedger`); when a read last failed. A week that ended keeps its last
 * board, and its ledger is let go.
 */
export function versusReader(deps: BoardDeps) {
  const good = new Map<string, VersusBoard>();
  const running = new Map<string, Promise<VersusBoard>>();
  const failedAt = new Map<string, number>();
  const ledgers = new Map<string, WeekLedger>();
  async function build(week: VersusWeek, hour: number, now: number): Promise<VersusBoard> {
    const store = deps.store();
    const ledger = ledgers.get(week.key) ?? ledgers.set(week.key, weekLedger()).get(week.key)!;
    while (ledgers.size > LEDGERS) ledgers.delete([...ledgers.keys()].sort()[0]!);
    const [data] = await Promise.all([readWeek(deps.read, week, hour), store ? syncLedger(store, week.key, ledger) : Promise.resolve()]);
    const counted = countWeek(week, hour, data, [...ledger.entrants.values()], Object.fromEntries(ledger.fills), ledger.counted);
    if (counted.board.over) ledgers.delete(week.key);
    const ids = store ? await replayIds(store, week, counted, deps.read, deps.replays(), now) : { best: null, worst: null };
    const nameOfPick = (p: VersusPick) => counted.board.everyone.get(p.id)?.name ?? (p.kind === 'agent' ? (AGENT_NAMES[p.id] ?? p.id) : p.id);
    return { ...counted.board, best: counted.best ? shownOf(counted.best, nameOfPick(counted.best), ids.best) : null, worst: counted.worst ? shownOf(counted.worst, nameOfPick(counted.worst), ids.worst) : null };
  }
  /**
   * The board of one hour already closed — a week's prize is decided on it — counted as the hour's own board was, from what
   * the store holds of the week now: only the entrants that joined before it, and only their fills before it. Never kept
   * in the hour's memory, and with no replay of its best or worst trade. Throws when the venue or the store did not answer.
   */
  async function at(week: VersusWeek, hour: number): Promise<VersusBoard> {
    const store = deps.store();
    const ledger = ledgers.get(week.key) ?? weekLedger();
    const [data] = await Promise.all([readWeek(deps.read, week, hour), store ? syncLedger(store, week.key, ledger) : Promise.resolve()]);
    const entrants = [...ledger.entrants.values()].filter((e) => e.joinedAt < hour);
    const counted = countWeek(week, hour, data, entrants, Object.fromEntries(ledger.fills));
    return { ...counted.board, best: null, worst: null };
  }
  return Object.assign(versusBoard, { at });
  async function versusBoard(week: VersusWeek, now: number = Date.now()): Promise<VersusBoard | null> {
    // An hour, and the week's final board, is read only once an order that began before it has had its lock's time to land.
    const hour = weekHour(week, now - LIMITS.lockMs);
    const last = good.get(week.key);
    if (last && last.at === hour) return last;
    const standIn = last && hour - last.at <= STALE_MS ? last : null;
    if (now - (failedAt.get(week.key) ?? Number.NEGATIVE_INFINITY) < REST_MS) return standIn;
    const name = `${week.key}|${hour}`;
    let value = running.get(name);
    if (!value) {
      value = build(week, hour, now);
      running.set(name, value);
      value.then(
        (board) => {
          const had = good.get(week.key);
          if (!had || board.at >= had.at) good.set(week.key, board);
          // A few weeks kept: this one and those just before it.
          if (good.size > 10) good.delete([...good.keys()].sort()[0]!);
          running.delete(name);
        },
        (error) => {
          console.error('[versus] board', error instanceof Error ? error.message : 'unknown');
          failedAt.set(week.key, Math.max(failedAt.get(week.key) ?? 0, now));
          running.delete(name);
        },
      );
    }
    try {
      return await value;
    } catch {
      return standIn;
    }
  }
}

/** An entrant's row on a board, wherever it stands, or null: not ranked yet, or not on it. */
export const rowOf = (board: VersusBoard | null, id: string): VersusRow | null => board?.everyone.get(id) ?? null;

/** The place of a row on the board, counted among those still trading and then the rest, as the table shows it. */
export const placeOf = (board: VersusBoard, id: string): number | null => rowOf(board, id)?.place ?? null;
