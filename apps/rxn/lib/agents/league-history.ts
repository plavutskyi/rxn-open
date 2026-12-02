/**
 * The Demo league's own history on rxn.gg. Hyperliquid gives only the last 5 000 candles of a market and frame
 * (`candleSnapshot`), and the league replays from a start that never moves (`engine/demo-league.ts`), so every candle and
 * funding row it reads is kept from its start on, in the agent market's Redis (`league-store.ts`). Two halves:
 *
 * - **Kept** — `recordLeague`, the hourly job (`/api/cron/league`): each series — a market and frame the league
 *   replays, and each market's funding — asks Hyperliquid only for what is not kept (`engine/league-history.ts`): the
 *   whole window the first time (from the league's start less its longest warm-up of that frame, funding from a day
 *   before, as the league reads them), then each hour's closed candles; after hours or days it did not run, everything
 *   it missed, while Hyperliquid still gives it. Only closed rows; a row kept never moves, so a run again changes
 *   nothing. A stretch Hyperliquid no longer gives is marked lost, never skipped.
 * - **Read** — `leagueHistoryReader`, for the league's board (`demo.ts`): what was kept first, then Hyperliquid for the
 *   rows after it — none at all once the job kept the hour. Rows kept are the very rows Hyperliquid gave, so the board
 *   is the one a read of Hyperliquid alone would make. With nothing kept that reaches back to the window's start, or a
 *   store that does not answer, Hyperliquid alone, as before anything was kept; an instance remembers the rows it read,
 *   so the next hour reads only the new ones.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { candlesOf, fundingOf, FRAME_MS, type Bar, type BotFrame, type FundingRow } from '../../engine/backtest.ts';
import { DEMO_LEAGUE, warmupBars, type DemoAgent } from '../../engine/demo-league.ts';
import { afterLost, asksOf, closedBefore, coveredOf, LEAGUE_HISTORY, lostOf, mergeRows, readOf, rowsIn, widened, type Row, type Span, type Stretch } from '../../engine/league-history.ts';
import { DEMO_AGENTS, demoReads } from './demo-agents.ts';
import type { LeagueStore, SeriesKind } from './league-store.ts';

/** One ask of Hyperliquid's info API (`lib/markets/read.ts` `info`): JSON, or a throw. */
export type HistoryRead = (body: unknown) => Promise<unknown>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Hyperliquid answers funding history 500 rows at a time, and candles 5 000 at a time. */
const FUNDING_ROWS = 500;
const CANDLE_ROWS = 5_000;
/** The most pages one read asks for: funding for well over a year, candles for the warm-up and as long. */
const MOST_PAGES = 24;

/** The longest warm-up of the agents on a frame, in its candles: what the league reads before its start. */
export const longestWarmup = (frame: BotFrame, agents: readonly DemoAgent[] = DEMO_AGENTS): number => Math.max(...agents.filter((a) => a.bot.frame === frame).map((a) => warmupBars(a.bot)), 2);

/** A market's candles of a frame from `start` to `end`, page by page, as Hyperliquid gives them. */
export async function pagedCandles(read: HistoryRead, coin: string, frame: BotFrame, start: number, end: number): Promise<Bar[]> {
  const out: Bar[] = [];
  let from = start;
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const got = candlesOf(await read({ type: 'candleSnapshot', req: { coin, interval: frame, startTime: from, endTime: end } }));
    if (!got) throw new Error(`no candles for ${coin}`);
    out.push(...got.filter((b) => !out.length || b.t > out.at(-1)!.t));
    if (got.length < CANDLE_ROWS) break;
    from = got.at(-1)!.t + 1;
  }
  return out;
}

/** A market's hourly funding from `start` to `end`, page by page. */
export async function pagedFunding(read: HistoryRead, coin: string, start: number, end: number): Promise<FundingRow[]> {
  const rows: FundingRow[] = [];
  let from = start;
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const got = fundingOf(await read({ type: 'fundingHistory', coin, startTime: from, endTime: end }));
    if (!got) throw new Error(`no funding for ${coin}`);
    rows.push(...got);
    if (got.length < FUNDING_ROWS) break;
    from = got.at(-1)!.t + 1;
  }
  return rows;
}

/**
 * A series the league reads: `name` — its key (`BTC:1h`, `BTC:funding`); `step` — its frame (an hour for funding);
 * `from` — the first time the league reads of it; `horizon` — how many rows back Hyperliquid gives (none for funding).
 */
export type Series = Readonly<{ name: string; kind: SeriesKind; coin: string; frame: BotFrame | null; step: number; from: number; horizon: number | null }>;

/** Every series the league replays on, from its start: each market and frame its agents trade, and each market's funding. */
export function leagueSeries(start: number = DEMO_LEAGUE.start, agents: readonly DemoAgent[] = DEMO_AGENTS): readonly Series[] {
  const reads = demoReads(agents);
  const candles: Series[] = reads.map((r) => ({ name: `${r.coin}:${r.frame}`, kind: 'candles', coin: r.coin, frame: r.frame, step: FRAME_MS[r.frame], from: start - longestWarmup(r.frame, agents) * FRAME_MS[r.frame], horizon: LEAGUE_HISTORY.horizon }));
  const funding: Series[] = [...new Set(reads.map((r) => r.coin))].map((coin) => ({ name: `${coin}:funding`, kind: 'funding', coin, frame: null, step: HOUR, from: start - DAY, horizon: null }));
  return [...candles, ...funding];
}

/** A series' rows from Hyperliquid, from `start` to `end` (as it reads `endTime`). */
const askOf = (read: HistoryRead, s: Series, start: number, end: number): Promise<readonly (Bar | FundingRow)[]> => (s.kind === 'candles' ? pagedCandles(read, s.coin, s.frame!, start, end) : pagedFunding(read, s.coin, start, end));

/** What one run did to a series: its asks of Hyperliquid, the rows it added, the span after it; `error` — why it stopped. */
export type SeriesRun = Readonly<{ series: string; asked: number; added: number; span: Span | null; error?: string }>;

/**
 * One run of the job at `now`: every series asked only for what is not kept, and what closed of the answer kept — the
 * rows first, then the span over them. Series one after another, so a run spends little of Hyperliquid's weight at once;
 * one that fails is said and the rest go on, and the next run asks it again from where its span ends.
 */
export async function recordLeague(read: HistoryRead, store: LeagueStore, now: number, series: readonly Series[] = leagueSeries()): Promise<readonly SeriesRun[]> {
  const spans = await store.spans();
  const out: SeriesRun[] = [];
  for (const s of series) {
    let span = spans.get(s.name) ?? null;
    let asked = 0;
    let added = 0;
    try {
      for (const ask of asksOf({ from: s.from, to: closedBefore(now, s.step) }, span)) {
        asked += 1;
        const got = rowsIn(await askOf(read, s, ask.from, ask.to - 1), ask);
        const lost = lostOf(ask, got, now, s.step, s.horizon);
        if (got.length) added += await store.keep(s.name, s.kind, got);
        const covered = coveredOf(ask, got, s.step, lost);
        const next = covered ? widened(span, covered, lost) : span;
        if (next && next !== span) {
          await store.widen(s.name, next);
          span = next;
        }
      }
      out.push({ series: s.name, asked, added, span });
    } catch (error) {
      out.push({ series: s.name, asked, added, span, error: error instanceof Error ? error.message.slice(0, 200) : 'failed' });
    }
  }
  return out;
}

/**
 * What the league reads at an hour: candles by `<coin>|<frame>`, funding by market; `unsure` — the store did not answer
 * for some series, and Hyperliquid alone was read for it (an agent with no replay then may have one kept).
 */
export type LeagueHistory = Readonly<{ bars: ReadonlyMap<string, readonly Bar[]>; funding: ReadonlyMap<string, readonly FundingRow[]>; unsure: boolean }>;

export type LeagueHistoryRead = (read: HistoryRead, hour: number) => Promise<LeagueHistory>;

/**
 * The league's reader of its history: `store` — where it was kept (rxn.gg's: `leagueStoreOf`; none — Hyperliquid alone).
 * The rows a replay uses at `hour`: candles that closed by it, funding settled before it.
 */
export function leagueHistoryReader(store: () => LeagueStore | null = () => null, series: () => readonly Series[] = () => leagueSeries()): LeagueHistoryRead {
  /* Rows read from the store, by series: kept rows never move, so the next hour asks only for those after them. */
  const known = new Map<string, Readonly<{ from: number; to: number; rows: readonly Row[] }>>();
  async function keptRows(kept: LeagueStore, s: Series, stretch: Stretch): Promise<readonly Row[]> {
    const had = known.get(s.name);
    let have = had && had.from === stretch.from ? had : { from: stretch.from, to: stretch.from, rows: [] as readonly Row[] };
    if (have.to < stretch.to) {
      const more = await kept.rows(s.name, s.kind, have.to, stretch.to);
      have = { from: have.from, to: stretch.to, rows: [...have.rows, ...more] };
      known.set(s.name, have);
    }
    return have.to === stretch.to ? have.rows : have.rows.filter((r) => r.t < stretch.to);
  }
  return async function history(read, hour) {
    const kept = store();
    let unsure = false;
    const spans = kept
      ? await Promise.resolve()
          .then(() => kept.spans())
          .catch(() => {
            unsure = true;
            return null;
          })
      : null;
    const alone = async (s: Series) => {
      const rows = await askOf(read, s, s.from, hour);
      if (s.kind === 'candles' && !rows.length) throw new Error(`no candles for ${s.coin}`);
      return rows;
    };
    const one = async (s: Series): Promise<readonly Row[]> => {
      const span = spans?.get(s.name) ?? null;
      const plan = readOf({ from: s.from, to: s.kind === 'candles' ? hour - s.step + 1 : hour }, span);
      if (!kept || !span || !plan.kept) return alone(s);
      let rows: readonly Row[];
      try {
        rows = await keptRows(kept, s, plan.kept);
      } catch {
        unsure = true;
        return alone(s);
      }
      let lost = span.lost;
      if (plan.ask) {
        const got = rowsIn(await askOf(read, s, plan.ask.from, hour), { from: plan.ask.from, to: Number.POSITIVE_INFINITY });
        const gone = lostOf(plan.ask, got, hour, s.step, s.horizon);
        lost = lost === null ? gone : gone === null ? lost : Math.max(lost, gone);
        rows = mergeRows(rows, got);
      }
      return afterLost(rows, lost);
    };
    const list = series();
    const answers = await Promise.all(list.map(async (s) => [s, await one(s)] as const));
    const bars = new Map<string, readonly Bar[]>();
    const funding = new Map<string, readonly FundingRow[]>();
    for (const [s, rows] of answers) {
      if (s.kind === 'candles') bars.set(`${s.coin}|${s.frame}`, rows as readonly Bar[]);
      else funding.set(s.coin, rows as readonly FundingRow[]);
    }
    return { bars, funding, unsure };
  };
}
