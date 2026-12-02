'use client';

import { useMemo } from 'react';
import { useHref, useT } from '@/i18n/client';
import { boardOf, coinTaken, type BoardLine, type BotResult } from '@/lib/bots/board';
import { leaveHandoff, tabStore } from '@/lib/bots/handoff';
import { liveBoardOf, liveCoinTaken } from '@/lib/bots/live-board';
import { canCloseLine, handles, stopEverything, stopLine, useBotsLive, type StopAllOutcome, type StopOutcome } from '@/lib/bots/live-state';
import { NEW_GRID_PATH } from '@/lib/bots/paths';
import { serverEditPath, type ServerBotView, type ServerDcaView, type ServerMmView } from '@/lib/bots/server';
import { serverAct, useServerBots } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { AUTOPILOT_PATH } from '@/lib/places';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { botTotals } from '@/lib/practice/bots';
import { guardTotals, legsTotals } from '@/lib/practice/bots-next';
import { gridTotals } from '@/lib/practice/grid';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import { practiceFees } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { MineKinds, ORDER_KINDS } from '../phone/bots/parts';
import { BotsLiveDoor } from '../trading/door';
import { BoardView, type RowActs } from './BoardView';
import { enterPractice, useNow } from './runtime';
import { ServerKeyLine, ServerTurnOff } from './ServerBots';
import { useSaid, useServerRead } from './ServerParts';
import s from './page.module.css';

/** No bot of RXN's server read yet. */
const NO_SERVERS: readonly ServerBotView[] = [];
const NO_DCAS: readonly ServerDcaView[] = [];
const NO_MMS: readonly ServerMmView[] = [];

/** Where a copy of «Follow» is set: the Arena's leaders, where it was started. */
const COPY_PATH = '/agents/arena';

/** A grid's settings on the new grid, as they are: its market, side, range, lines, moving range, the money in it and its leverage. */
const gridEditPath = (line: BoardLine, leverage?: number) =>
  line.rule.kind === 'grid' ? `${NEW_GRID_PATH}?coin=${encodeURIComponent(line.coin)}&side=${line.side}&lower=${line.rule.lower}&upper=${line.rule.upper}&lines=${line.rule.lines}&follow=${line.rule.follows ? 1 : 0}&investment=${Math.floor(line.inUsd)}${leverage ? `&leverage=${leverage}` : ''}` : NEW_GRID_PATH;

/** Demo's board: its runners' grids and bots, each result in its three numbers at the mark. */
function DemoBoard() {
  const t = useT('bots');
  const href = useHref();
  const grids = usePracticeGrid((st) => st.grids);
  const bots = usePracticeBots((st) => st.bots);
  const ledger = usePractice((st) => st.ledger);
  const carried = usePractice((st) => st.carried);
  const books = usePractice((st) => st.books);
  const ctx = useMarket((st) => st.ctx);
  const known = useMarket((st) => st.known);
  const now = useNow();
  const board = useMemo(() => {
    const coins = new Set([...Object.keys(grids), ...Object.keys(bots)]);
    const marks: Record<string, number | null> = {};
    const maxLeverage: Record<string, number | undefined> = {};
    for (const coin of coins) {
      marks[coin] = ctx[coin]?.markPx ?? null;
      maxLeverage[coin] = known[coin]?.maxLeverage;
    }
    /* Each bot's result now by its own totals, whole and what it holds at the mark: a grid's, a DCA's or a Trend's paper
       position, Earnings Guard's rehearsal, both legs of a pair. */
    const results: Record<string, BotResult> = {};
    for (const g of Object.values(grids)) if (g.state !== 'stopped') results[`grid:${g.coin}`] = gridTotals(g, marks[g.coin] ?? null);
    for (const b of Object.values(bots)) {
      if (b.status === 'stopped') continue;
      if (b.kind === 'dca' || b.kind === 'trend') results[`bot:${b.coin}`] = botTotals(b, books[b.coin] ?? null, marks[b.coin] ?? null);
      else if (b.kind === 'earnings') results[`bot:${b.coin}`] = guardTotals(b);
      else results[`bot:${b.coin}`] = legsTotals(b);
    }
    return boardOf({ grids, bots, ledger, carried, marks, results, maxLeverage, makerRate: practiceFees().grid, now });
  }, [grids, bots, ledger, carried, books, ctx, known, now]);

  /** Demo's stops act at once on the paper book: the bot over, then — asked — what it holds closed at the market. */
  const stopOne = async (line: BoardLine, close: boolean) => {
    const [g, b, n] = await Promise.all([import('@/lib/practice/grid'), import('@/lib/practice/bots'), import('@/lib/practice/bots-next')]);
    if (line.type === 'grid') g.stopPracticeGrid(line.coin, 'HAND');
    else if (line.type === 'legs') n.stopPracticeLegs(line.coin);
    else b.stopPracticeBot(line.coin);
    /* Two legs close both legs as they stop; Earnings Guard rehearses a position the paper book does not hold. */
    if (!close || line.type === 'legs' || line.type === 'earnings') return { stopped: true, closed: null };
    const eng = await import('@/lib/practice/engine');
    const answer = eng.closePosition(line.coin);
    return { stopped: true, closed: answer.ok || answer.reason === 'no_position' };
  };
  const acts: RowActs = {
    /* Demo's grid pauses by hand; its other bots pause only at their day's loss limit. */
    pause: (line) => void import('@/lib/practice/grid').then((m) => m.pausePracticeGrid(line.coin, line.state !== 'paused')),
    pausable: (line) => line.type === 'grid',
    pauseWhy: t('page.pauseLater'),
    stop: stopOne,
    choice: (line) => (line.type === 'legs' ? 'close' : line.type === 'earnings' ? 'none' : 'both'),
    /* A grid's settings open on the new grid, as they are; another bot's in the terminal's Algo panel of its market. */
    edit: (line) =>
      line.type === 'grid'
        ? { href: href(gridEditPath(line, grids[line.coin]?.leverage)), title: t('page.edit') }
        : {
            href: href(`/trade?market=${encodeURIComponent(line.coin)}&practice`),
            title: t('page.editHere'),
            onClick: () => {
              const store = tabStore();
              if (store && line.type !== 'copy' && line.type !== 'mm') leaveHandoff(store, { algo: line.type, where: 'practice' }, Date.now());
            },
          },
  };
  const stopAll = async (lines: readonly BoardLine[]): Promise<StopAllOutcome | null> => {
    for (const l of lines) await stopOne(l, false);
    return null;
  };
  return <BoardView lines={board.lines} tiles={board.tiles} acts={acts} stopAll={stopAll} taken={(coin) => coinTaken(coin, grids, bots)} />;
}

/** Demo is open in another tab: its bots run there, and one tap takes it here. */
function Elsewhere() {
  const t = useT('bots');
  return (
    <div className={s.elsewhere}>
      <b>{t('page.elsewhere')}</b>
      <button type="button" className={s.quiet} onClick={enterPractice}>
        {t('page.openHere')}
      </button>
    </div>
  );
}

/**
 * With real money: every bot the account runs — the grids this browser drives, the autopilot's DCA and Trend, the copies
 * of «Follow» — on the same board as Demo's, each result in its three numbers at the mark (`lib/bots/live-board.ts`).
 * TWAP and Chase are orders of the ticket, not bots: the ones that run stand over the board, each card with the Stop its
 * panel in the ticket has — a phone's Bots tab opens this page, so they are never out of sight. Demo's kept
 * bots in one line under it.
 */
function LiveBoard() {
  const t = useT('bots');
  const href = useHref();
  const grids = useBotsLive((st) => st.grids);
  const runs = useBotsLive((st) => st.runs);
  const copies = useBotsLive((st) => st.copies);
  const ctx = useMarket((st) => st.ctx);
  const known = useMarket((st) => st.known);
  const makerRate = useBotsLive((st) => st.makerRate);
  const now = useNow();
  const keptGrids = usePracticeGrid((st) => st.grids);
  const keptBots = usePracticeBots((st) => st.bots);
  const kept = Object.values(keptGrids).filter((g) => g.state !== 'stopped').length + Object.values(keptBots).filter((b) => b.status !== 'stopped').length;
  /* The account's bots on RXN's server: read here while the page's mode is not off; each act signed by the wallet. */
  useServerRead();
  const say = useSaid();
  const serverMode = useServerBots((st) => st.mode);
  const servers = useServerBots((st) => st.read?.bots ?? NO_SERVERS);
  const serverDcas = useServerBots((st) => st.read?.dcas ?? NO_DCAS);
  const serverMms = useServerBots((st) => st.read?.mms ?? NO_MMS);
  const serverBusy = useServerBots((st) => st.busy);
  const board = useMemo(() => {
    const coins = new Set([...grids.map((g) => g.coin), ...runs.map((r) => r.coin), ...servers.map((b) => b.coin), ...serverDcas.map((b) => b.coin), ...serverMms.map((b) => b.coin)]);
    const marks: Record<string, number | null> = {};
    const maxLeverage: Record<string, number | undefined> = {};
    for (const coin of coins) {
      marks[coin] = ctx[coin]?.markPx ?? null;
      maxLeverage[coin] = known[coin]?.maxLeverage;
    }
    return liveBoardOf({ grids, runs, copies, servers, serverDcas, serverMms, marks, maxLeverage, makerRate: makerRate ?? 0, now });
  }, [grids, runs, copies, servers, serverDcas, serverMms, ctx, known, makerRate, now]);
  const onServer = (line: BoardLine) => line.where === 'server';
  /** A server bot's stop, signed by the wallet: over once the server says so; a refusal said in the window. */
  const stopServer = async (line: BoardLine, close: boolean): Promise<StopOutcome> => {
    const out = await serverAct(line.ref, 'stop', close);
    if (!out.ok) return { stopped: false, closed: close ? false : null, words: say(out.said) };
    const over = out.value === null || out.value.state === 'stopped';
    /* Its orders still coming off Hyperliquid (or a pass drove it this moment): the server carries the stop on — said so. */
    return over ? { stopped: true, closed: close ? true : null } : { stopped: false, closed: close ? false : null, words: say({ code: 'STOPPING', words: null }) };
  };
  const acts: RowActs = {
    /* A live grid of this tab has no pause by hand: paused, its orders would rest unwatched and its loss limit would not
       run. A bot of RXN's server does: the server takes its lines off and keeps its stop while it holds something. */
    pause: (line) => {
      if (onServer(line)) void serverAct(line.ref, line.state === 'paused' ? 'resume' : 'pause');
    },
    pausable: (line) => onServer(line) && serverBusy !== line.ref && line.state !== 'stopping' && line.state !== 'starting' && (line.state !== 'paused' || serverMode === 'on'),
    pauseWhy: (line) => (!onServer(line) ? t('page.pauseLive') : serverBusy === line.ref ? t('page.server.busy') : t('page.server.pauseWhy')),
    stop: (line, close) => (onServer(line) ? stopServer(line, close) : stopLine(line, close)),
    /* A grid's position is all its own and closes here — a server grid's on the server; a run's or a copy's may sit beside the person's own coins. */
    choice: (line) => (onServer(line) || canCloseLine(line) ? 'both' : 'keep'),
    edit: (line) => {
      /* A DCA on the server changes by a new start: stop this one, then start a new DCA. */
      if (onServer(line) && line.type === 'dca') return { href: '#', title: t('newDca.noEdit'), off: true };
      if (onServer(line) && line.type === 'mm') return { href: '#', title: t('newMm.noEdit'), off: true };
      const server = onServer(line) ? servers.find((b) => b.id === line.ref) : undefined;
      if (server) return serverMode === 'on' ? { href: href(serverEditPath(server, line.inUsd)), title: t('page.server.editWhy') } : { href: '#', title: t('page.server.pauseWhy'), off: true };
      return line.type === 'grid'
        ? { href: href(gridEditPath(line, grids.find((g) => g.coin === line.coin)?.leverage)), title: t('page.edit') }
        : line.type === 'copy'
          ? { href: href(COPY_PATH), title: t('page.editCopy') }
          : { href: href(AUTOPILOT_PATH), title: t('page.editPilot') };
    },
  };
  /**
   * «Stop all»: this browser's bots through their own stores, each bot of RXN's server by its own signed stop, and RXN's
   * own TWAPs and trailing stops of the account — this tab's and every other tab's of this browser (`handles.own`).
   */
  const stopAll = async (lines: readonly BoardLine[]): Promise<StopAllOutcome> => {
    const here = lines.filter((l) => !onServer(l));
    const there = lines.filter(onServer);
    handles.own?.stopAll();
    const left: string[] = [];
    let stopped = 0;
    let detail: string | null = null;
    for (const line of there) {
      const out = await serverAct(line.ref, 'stop', false);
      if (out.ok) stopped += 1;
      else {
        left.push(line.id);
        detail = say(out.said);
      }
    }
    const own = here.length > 0 ? await stopEverything(here) : { stopped: 0, left: [], detail: null };
    return { stopped: stopped + own.stopped, left: [...left, ...own.left], detail: own.detail ?? detail };
  };
  const taken = (coin: string) => liveCoinTaken(coin, { grids, runs, copies, servers, serverDcas, serverMms });
  return (
    <div data-bots-live="">
      {/* The live grids' code comes in through the terminal's one door to its live bots, as it does in the terminal: loaded,
          the grid's store hands its grids here (`lib/trading/algo/grid-bots-page.ts`). Of its cards only the ticket's
          orders that run — TWAP and Chase, each with its own Stop — are drawn (`MineKinds`): this board draws every bot.
          The autopilot's runs come from its executor, wherever the trading code runs. */}
      {BotsLiveDoor && (
        <MineKinds.Provider value={ORDER_KINDS}>
          <BotsLiveDoor part="mine" />
        </MineKinds.Provider>
      )}
      <BoardView
        lines={board.lines}
        tiles={board.tiles}
        acts={acts}
        stopAll={stopAll}
        taken={taken}
        foot={
          <>
            <ServerKeyLine />
            {kept > 0 && (
              <p className={s.kept}>
                {t('page.kept', { count: kept })}
                <button type="button" className={s.quiet} onClick={enterPractice}>
                  {t('page.openDemo')}
                </button>
              </p>
            )}
          </>
        }
      />
      <ServerTurnOff />
    </div>
  );
}

/** The board as the tab stands: Demo's, Demo open elsewhere, or the account's. */
export default function Board() {
  const ready = usePractice((st) => st.ready);
  const on = usePractice((st) => st.on);
  const elsewhere = usePractice((st) => st.elsewhere);
  if (!ready) return <div className={s.boardWait} aria-hidden="true" />;
  if (on && elsewhere) return <Elsewhere />;
  return on ? <DemoBoard /> : <LiveBoard />;
}
