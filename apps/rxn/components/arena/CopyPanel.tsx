'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { coinTaken } from '@/lib/bots/board';
import { leaveHandoff, tabStore } from '@/lib/bots/handoff';
import { liveBoardOf, liveCoinTaken } from '@/lib/bots/live-board';
import { handles, useBotsLive } from '@/lib/bots/live-state';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { leveragesOn, newGridOf, type NewGridProblem } from '@/lib/bots/grid-new';
import { copyBudgetProblem, copyLeverageCap, copyLeverages } from '@/engine/copy-limits';
import type { BotRule } from '@/lib/follow/bots';
import { bindLive, copyState, demoBooks, endCopy, liveGridOf, putCopy, useCopies, type GridSeen, type KeptCopy } from '@/lib/follow/copies';
import { copyFields, copyLossWords, copyStart, practicePairs, type CopyInputs } from '@/lib/follow/copy-grid';
import { COPY_STOP, endedHands, stopCopy, type CopyStopped, type StopHands } from '@/lib/follow/copy-stop';
import type { ServerMode } from '@/lib/bots/server';
import { useServerBots } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { GRID, GRID_FOLLOW, TRADING } from '@/lib/network';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { gridTotals } from '@/lib/practice/grid';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import { gridInventory } from '@/lib/trading/algo/grid';
import { practiceFees, practiceOpens } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { defaultFloor, gridLossLimit } from '@/lib/trading/algo/grid';
import { Info } from '../Info';
import { BotsRuntime, enterPractice, useNow, usePhoneWidth } from '../bots/runtime';
import { useServerMode, useServerRead } from '../bots/ServerParts';
import { MineKinds } from '../phone/bots/parts';
import { BotsLiveDoor } from '../trading/door';
import { priceOf, signedShare, signedUsd } from '../bots/fmt';
import { useArena } from './words';
import s from './arena.module.css';

/** What the page hands its copy: the bot, its rule, its fees a month on $1 000, and the author's share a copy starts with. */
export type CopyBot = Readonly<{
  id: string;
  author: string | null;
  coin: string;
  rule: BotRule;
  /** Fees on $1 000 a month at the bot's pace; null — not known. */
  monthFees: number | null;
  /** The author's share of RXN's fee on a copy, whole bps of it. */
  shareBps: number;
}>;

/** How long a Demo copy waits for Demo's book of its market before it says so. */
const BOOK_WAIT_MS = 25_000;
/** Demo's paper is in the page: its grid is over at once, its close fills on the market's next price — looked at twice a second. */
const DEMO_STOP = { ...COPY_STOP, overMs: 10_000, everyMs: 500 } as const;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** No live kinds drawn here: the live grids' store is loaded for the copy's figures and its Stop, nothing of it is shown. */
const NO_KINDS: readonly never[] = [];

const NO_SERVER_BOTS: readonly never[] = [];
/** How often a copy whose grid ended on its own reads again what of it is still open. */
const ENDED_READ_MS = 15_000;

const usd = (f: ReturnType<typeof useFormat>, v: number) => f.usd(v, { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 });

/**
 * «Start a copy» beside a bot's record — and, once a copy of it runs in this browser, that copy: its result now and its
 * one Stop. One button first; the person's own money and loss limit after it, the rest of the rule the bot's. In Demo it
 * starts on Demo's paper book; with real money it is handed to the terminal's own grid panel, where the person confirms
 * and signs it as any grid. A copy is held to the new grid's own limits (`lib/follow/copy-grid.ts`).
 */
export function CopyPanel({ bot, server = 'off' }: { bot: CopyBot; server?: ServerMode }) {
  const t = useArena();
  const tg = useT('grid');
  const f = useFormat();
  const href = useHref();
  const now = useNow(5_000);
  const phone = usePhoneWidth();

  /* The market of the bot: its price, its lot and its maximum leverage come with it. */
  useEffect(() => {
    if (useMarket.getState().coin !== bot.coin) useMarket.getState().select(bot.coin);
  }, [bot.coin]);
  const price = useMarket((st) => st.ctx[bot.coin]?.markPx ?? null);
  const known = useMarket((st) => st.known[bot.coin]);

  const ready = usePractice((st) => st.ready);
  const demo = usePractice((st) => st.on && !st.elsewhere);
  const elsewhere = usePractice((st) => st.on && st.elsewhere);
  const demoFree = usePractice((st) => (st.on && !st.elsewhere ? st.account.free : null));
  const books = usePractice((st) => st.books);
  const demoGrids = usePracticeGrid((st) => st.grids);
  const demoBots = usePracticeBots((st) => st.bots);
  const liveGrids = useBotsLive((st) => st.grids);
  const liveRuns = useBotsLive((st) => st.runs);
  const liveCopies = useBotsLive((st) => st.copies);
  const liveFree = useBotsLive((st) => st.free);
  const liveMaker = useBotsLive((st) => st.makerRate);
  const liveOwner = useBotsLive((st) => st.owner);
  const copies = useCopies((st) => st.copies);
  /* The account's bots on RXN's server: a copy is a grid of this browser, and never shares its coin with one of them. */
  useServerMode(server);
  useServerRead();
  const serverBots = useServerBots((st) => st.read?.bots ?? NO_SERVER_BOTS);
  const serverDcas = useServerBots((st) => st.read?.dcas ?? NO_SERVER_BOTS);
  const serverMms = useServerBots((st) => st.read?.mms ?? NO_SERVER_BOTS);

  /* With real money a grid starts only on a computer, in a build whose grid trades. */
  const liveOk = TRADING && GRID && !phone;
  const free = demo ? demoFree : liveFree;
  const makerRate = demo || liveMaker === null ? practiceFees().grid : liveMaker;

  /* A copy asked with real money is bound to the grid that started for it in the terminal — read as the store hands it. */
  useEffect(() => {
    for (const c of copies) {
      if (c.bot !== bot.id || c.where !== 'live') continue;
      const bound = bindLive(c, liveGrids);
      if (bound !== c) putCopy(bound);
    }
  }, [copies, liveGrids, bot.id]);

  const demoSeen: readonly GridSeen[] = useMemo(() => Object.values(demoGrids).map((g) => ({ id: g.id, coin: g.coin, startedAt: g.startedAt, state: g.state })), [demoGrids]);
  const copy = copies.find((c) => c.bot === bot.id && c.where === (demo ? 'demo' : 'live')) ?? null;
  const state = copy ? copyState(copy, copy.where === 'demo' ? demoSeen : liveGrids, now) : null;

  const [open, setOpen] = useState(false);
  const [inputs, setInputs] = useState<CopyInputs>({ investment: '', maxLoss: '', leverage: null });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  /* What its Stop came to: what is left on its market stays in view, with the way to close it. */
  const [stopOut, setStopOut] = useState<(CopyStopped & Readonly<{ coin: string }>) | null>(null);

  /* On a phone the window opens under the record: it is brought into view, its fields first. */
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open && phone) box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [open, phone]);

  /* The window opens on a quarter of what is free and a fifth of that as the loss limit — once each time it opens: a
     field the person cleared stays clear. */
  const seeded = useRef(false);
  useEffect(() => {
    if (!open) {
      seeded.current = false;
      return;
    }
    if (seeded.current) return;
    seeded.current = true;
    const start = copyStart(free);
    setInputs({ investment: String(start.investment), maxLoss: String(start.maxLoss), leverage: null });
  }, [open, free]);

  /* The market's lot and maximum leverage come with its meta: until it is read the copy shows the bot's own leverage and
     does not start — a copy is never counted on a maximum it does not know. */
  const marketKnown = typeof known?.maxLeverage === 'number' && known.maxLeverage >= 1;
  const market = { price: price ?? 0, szDecimals: known?.szDecimals ?? 0, maxLeverage: marketKnown && known ? known.maxLeverage : bot.rule.leverage };
  const canFollow = demo || GRID_FOLLOW;
  /* What its loss limit does with what the copy holds: closes it where the copy's grid leads its range, else leaves it with its stops. */
  const lossKey = copyLossWords(bot.rule, demo || !liveOk ? true : GRID_FOLLOW);
  const grid = useMemo(
    () => newGridOf(copyFields(bot.rule, market, inputs, canFollow), { price, szDecimals: market.szDecimals, maxLeverage: market.maxLeverage, makerRate, presets: null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bot.rule, price, market.szDecimals, market.maxLeverage, inputs, canFollow, makerRate],
  );
  /* The person's own limits: leverage from 1× to the bot's own, money within what is free, a loss limit within the money. */
  const leverCap = copyLeverageCap(bot.rule.leverage, market.maxLeverage);
  const levers = copyLeverages(bot.rule.leverage, market.maxLeverage, leveragesOn(market.maxLeverage));
  /* Against the account it starts on: Demo's paper, the live account — or, where it goes to Demo from here, Demo's at its start. */
  const budget = copyBudgetProblem({ investment: grid.investment, maxLoss: grid.maxLoss, free: demo || liveOk ? free : null });
  const taken = demo ? coinTaken(bot.coin, demoGrids, demoBots) : liveCoinTaken(bot.coin, { grids: liveGrids, runs: liveRuns, copies: liveCopies, servers: serverBots, serverDcas, serverMms });
  const refusedWords = (code: string) => t('refused', { code, coin: bot.coin });
  /** A grid's refusal in the new grid's own words: a copy is held to the same limits. */
  const problemWords = (problem: NewGridProblem) => tg(`new.problem.${problem}`);

  /** Starts the copy on Demo's paper book: Demo on in this tab, its market's book standing, then the grid's own start. */
  const startDemo = async () => {
    setBusy(true);
    setSaid(null);
    const refuse = (words: string) => {
      setBusy(false);
      setSaid(words);
    };
    if (!practiceOpens(bot.coin)) return refuse(tg('new.refused', { code: 'OTHER_DEX', coin: bot.coin }));
    if (!usePractice.getState().on || usePractice.getState().elsewhere) enterPractice();
    const [eng, g] = await Promise.all([import('@/lib/practice/engine'), import('@/lib/practice/grid')]);
    g.runGrids();
    const began = Date.now();
    for (;;) {
      const p = usePractice.getState();
      if (p.on && !p.elsewhere) {
        void eng.ensureBook(bot.coin);
        if (eng.liveBook(bot.coin) && !eng.bookSettling(bot.coin)) break;
      }
      if (Date.now() - began > BOOK_WAIT_MS) return refuse(refusedWords(p.on && p.elsewhere ? 'ELSEWHERE' : 'TIMEOUT'));
      await new Promise((done) => setTimeout(done, 300));
    }
    /* Counted again on Demo's own terms: its fees, its moving range, its free money. */
    const st = useMarket.getState();
    const terms = { price: st.ctx[bot.coin]?.markPx ?? null, szDecimals: st.known[bot.coin]?.szDecimals ?? market.szDecimals, maxLeverage: st.known[bot.coin]?.maxLeverage ?? market.maxLeverage };
    const paper = newGridOf(copyFields(bot.rule, { ...terms, price: terms.price ?? 0 }, inputs, true), { ...terms, makerRate: practiceFees().grid, presets: null });
    if (paper.problem || !paper.plan || paper.maxLoss === null) return refuse(problemWords(paper.problem ?? 'RANGE'));
    const paperBudget = copyBudgetProblem({ investment: paper.investment, maxLoss: paper.maxLoss, free: usePractice.getState().account.free });
    if (paperBudget) return refuse(t('budget', { code: paperBudget }));
    if (coinTaken(bot.coin, usePracticeGrid.getState().grids, usePracticeBots.getState().bots)) return refuse(refusedWords('RUNNING'));
    const account = usePractice.getState().account;
    const problem = g.startPracticeGrid({ coin: bot.coin, plan: paper.plan, leverage: paper.leverage, maxLoss: paper.maxLoss, floor: defaultFloor(account.free), spacing: bot.rule.spacing, perOrderUsd: paper.perOrderUsd, maxLeverage: terms.maxLeverage, follow: bot.rule.follows });
    if (problem) return refuse(refusedWords(problem));
    const started = usePracticeGrid.getState().grids[bot.coin];
    if (!started) return refuse(refusedWords('TIMEOUT'));
    const at = Date.now();
    putCopy({ version: 2, bot: bot.id, author: bot.author, coin: bot.coin, where: 'demo', account: null, startedAt: started.startedAt, stoppedAt: null, shareBps: bot.shareBps, key: null, gridId: started.id, askedAt: at, boundAt: null, asked: null });
    setBusy(false);
    setOpen(false);
  };

  /**
   * With real money: the copy's grid handed to the terminal's own grid panel, where the person confirms and signs it —
   * its side, range, lines, dollars an order, leverage, loss limit to the cent, whether its range moves. The copy waits
   * here for that grid to start.
   */
  const startLive = () => {
    const maxLoss = gridLossLimit(grid.maxLoss);
    if (!grid.plan || maxLoss === null || budget) return;
    /* A copy with real money is bound to the account it was asked with: without one connected, nothing is asked. */
    const account = liveOwner?.toLowerCase() ?? null;
    if (!account || !/^0x[0-9a-f]{40}$/.test(account)) return setSaid(refusedWords('NO_WALLET'));
    const store = tabStore();
    if (!store) return setSaid(refusedWords('STORAGE'));
    const lines = grid.plan.lines;
    leaveHandoff(store, { algo: 'grid', where: 'live', grid: { coin: bot.coin, side: bot.rule.side, lower: String(lines[0]), upper: String(lines[lines.length - 1]), lines: lines.length, spacing: bot.rule.spacing, perOrder: String(grid.perOrderUsd), leverage: grid.leverage, maxLoss: String(maxLoss), stops: true, follow: bot.rule.follows && GRID_FOLLOW } }, Date.now());
    const at = Date.now();
    putCopy({ version: 2, bot: bot.id, author: bot.author, coin: bot.coin, where: 'live', account, startedAt: at, stoppedAt: null, shareBps: bot.shareBps, key: null, gridId: null, askedAt: at, boundAt: null, asked: { side: bot.rule.side, lines: lines.length, leverage: grid.leverage, maxLoss } });
    location.assign(href(`/trade?market=${encodeURIComponent(bot.coin)}`));
  };

  const mark = price;
  const demoGrid = copy?.where === 'demo' ? (Object.values(demoGrids).find((g) => g.id === copy.gridId) ?? null) : null;
  const liveLine = useMemo(() => {
    if (copy?.where !== 'live' || copy.boundAt === null) return null;
    const g = liveGridOf(copy, liveGrids);
    if (!g) return null;
    return liveBoardOf({ grids: [g], runs: [], copies: [], servers: [], marks: { [g.coin]: mark }, maxLeverage: { [g.coin]: known?.maxLeverage }, makerRate: liveMaker ?? 0, now }).lines[0] ?? null;
  }, [copy, liveGrids, mark, known, liveMaker, now]);

  /** Demo's hands on a copy's paper grid: its store's stop, its book's position, its own coins from its slots. */
  const demoHands = async (c: KeptCopy): Promise<StopHands> => {
    const coin = c.coin;
    const [g, eng] = await Promise.all([import('@/lib/practice/grid'), import('@/lib/practice/engine')]);
    const gridNow = () => Object.values(usePracticeGrid.getState().grids).find((x) => x.id === c.gridId) ?? null;
    return {
      stop: () => g.stopPracticeGrid(coin, 'HAND'),
      over: () => (gridNow()?.state ?? 'stopped') === 'stopped',
      reread: async () => undefined,
      held: () => {
        const book = eng.liveBook(coin);
        if (!book) return null;
        const size = Number(book.state().position?.size ?? 0);
        return Number.isFinite(size) ? size : null;
      },
      own: () => {
        const grid = gridNow();
        return grid && grid.state === 'stopped' ? gridInventory(grid.plan, grid.slots) : null;
      },
      close: (coins, side) => eng.botClose(coin, coins, side),
      pause,
      now: Date.now,
    };
  };

  /**
   * With real money, this page's hands on a copy's market: its account and orders read again, what it holds, and the
   * copy's own coins — from its grid when this page holds it, else from Hyperliquid's fills of the orders sent under the
   * copy's key (after a reload, from another tab, once its grid has ended). Only on the account the copy runs on: with
   * another connected, nothing of it is read or closed.
   */
  const liveHands = (c: KeptCopy): Omit<StopHands, 'stop' | 'over'> | null => {
    const grid = handles.grid;
    if (!grid || c.where !== 'live' || c.key === null || c.asked === null || c.boundAt === null) return null;
    if (liveOwner?.toLowerCase() !== c.account) return null;
    const { coin, key, boundAt } = { coin: c.coin, key: c.key, boundAt: c.boundAt };
    const side = c.asked.side;
    const closeCoins = grid.closeCoins;
    return {
      reread: () => grid.reread(),
      held: () => grid.held?.(coin) ?? null,
      own: async () => (await grid.own?.(coin, key)) ?? (grid.copyOwn ? await grid.copyOwn(coin, side, key, boundAt) : null),
      close: closeCoins ? (coins, closeSide) => closeCoins(coin, coins, closeSide) : undefined,
      pause,
      now: Date.now,
    };
  };

  /** What «Stop copy» — or a close of an ended copy's coins — came to, in the page's words: never whose a position is. */
  const stopWords = (out: CopyStopped, coin: string): string => {
    const size = (v: number) => f.number(Math.abs(v), { maximumFractionDigits: 8 });
    const side = (v: number) => (v > 0 ? 'long' : 'short');
    const closed = out.closed ? 'yes' : 'no';
    if (out.words === 'stoppedOpen') return out.left !== null ? t('stoppedOpen', { size: size(out.left), coin, side: side(out.left) }) : t('stoppedUnread');
    if (out.words === 'stoppedOther') return out.other !== null ? t('stoppedOther', { closed, size: size(out.other), coin, side: side(out.other) }) : t('stopped', { closed });
    if (out.words === 'stoppedUnknown') return out.held !== null ? t('stoppedUnknown', { size: size(out.held), coin, side: side(out.held) }) : t('stoppedUnread');
    if (out.words === 'stopped') return t('stopped', { closed });
    return t(out.words);
  };

  const failedStop: CopyStopped = { stopped: false, left: null, other: null, held: null, closed: false, words: 'stopFailed' };

  /** Runs a stop's steps and says what they came to: the copy marked over once its grid is. */
  const runStop = async (c: KeptCopy, hands: StopHands | null, limits: Readonly<{ overMs: number; closeMs: number; everyMs: number }>) => {
    const out: CopyStopped = hands ? await stopCopy(hands, limits).catch(() => failedStop) : failedStop;
    /* Its grid over and its orders off: the copy is over, whatever is left on its market — and the words say what. */
    if (out.stopped) endCopy(c.bot, c.where, Date.now());
    setStopOut({ ...out, coin: c.coin });
    setSaid(stopWords(out, c.coin));
    setBusy(false);
  };

  /**
   * «Stop copy»: its grid stopped and over, its own coins read, closed at the market, and read again — in Demo on the
   * paper, with real money through the grid's own store (`lib/follow/copy-stop.ts`). «Stopped» only once its own part
   * of its market reads gone; anything left there is said in coins, with the way to close it.
   */
  const stop = async () => {
    if (!copy) return;
    setBusy(true);
    setSaid(null);
    setStopOut(null);
    if (copy.where === 'demo') return runStop(copy, await demoHands(copy), DEMO_STOP);
    /* Its grid not in this page's hands: never marked over while it may still run — the bots page stops it. */
    const grid = handles.grid;
    const hands = liveLine && grid ? liveHands(copy) : null;
    const coin = copy.coin;
    return runStop(copy, hands && grid ? { ...hands, stop: () => grid.stop(coin), over: () => grid.over(coin) } : null, COPY_STOP);
  };

  /**
   * A copy whose grid ended on its own — its loss limit, an end of its range, a trade on its market that was not the
   * copy's — and was not stopped here: its orders are off, but what it bought may still be open, out of its loss limit's
   * reach. What of it is open is read (`liveHands`/`demoHands`), said, and closed only when the person asks — its own
   * coins and no more (`endedHands`).
   */
  const gridsRead = useBotsLive((st) => st.reads.grids);
  const ended = copy !== null && copy.stoppedAt === null && state === 'stopped' && (copy.where === 'demo' ? Boolean(demoGrids[copy.coin] && demoGrids[copy.coin]!.id === copy.gridId) : copy.boundAt !== null);
  const endedWhy: string | null = !ended || !copy ? null : copy.where === 'demo' ? (demoGrids[copy.coin]?.end ?? null) : ((liveGridOf(copy, liveGrids) as (GridSeen & { end?: string | null }) | null)?.end ?? null);
  const [endedOwn, setEndedOwn] = useState<Readonly<{ bot: string; askedAt: number; own: number | null; account: boolean }> | null>(null);
  useEffect(() => {
    if (!ended || !copy) {
      setEndedOwn(null);
      return;
    }
    /* A Demo copy whose paper grid is gone: nothing of it can be read here — over, as it was before. */
    if (copy.where === 'demo' && !Object.values(usePracticeGrid.getState().grids).some((g) => g.id === copy.gridId)) {
      endCopy(copy.bot, copy.where, Date.now());
      return;
    }
    let gone = false;
    const look = async () => {
      let own: number | null = null;
      let account = true;
      if (copy.where === 'demo') {
        own = await Promise.resolve((await demoHands(copy)).own()).catch(() => null);
      } else {
        /* The grids' store not loaded yet: read once it hands its hands. */
        if (!handles.grid) return;
        const hands = liveHands(copy);
        account = hands !== null;
        if (hands) {
          await hands.reread().catch(() => undefined);
          own = await Promise.resolve(hands.own()).catch(() => null);
        }
      }
      if (gone) return;
      setEndedOwn({ bot: copy.bot, askedAt: copy.askedAt, own, account });
      /* Nothing of it open: it is over — said, and «Start a copy again» in its place. */
      if (own !== null && Math.abs(own) <= 1e-9) {
        endCopy(copy.bot, copy.where, Date.now());
        setSaid(`${t('endedHead')} ${t('endedNone')}`);
      }
    };
    void look();
    const timer = setInterval(() => void look(), ENDED_READ_MS);
    return () => {
      gone = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, copy?.bot, copy?.where, copy?.askedAt, liveOwner, gridsRead]);
  const endedNow = endedOwn && copy && endedOwn.bot === copy.bot && endedOwn.askedAt === copy.askedAt ? endedOwn : null;

  /** «Close the copy's coins» of a copy whose grid ended: nothing to stop — its own coins read, closed, read again. */
  const closeEnded = async () => {
    if (!copy) return;
    setBusy(true);
    setSaid(null);
    setStopOut(null);
    if (copy.where === 'demo') return runStop(copy, endedHands(await demoHands(copy)), DEMO_STOP);
    const hands = liveHands(copy);
    return runStop(copy, hands ? endedHands(hands) : null, COPY_STOP);
  };

  const running = state === 'running' || state === 'waiting';
  const result = demoGrid ? gridTotals(demoGrid, mark) : liveLine ? { net: liveLine.net, fees: null as number | null } : null;
  const inUsd = demoGrid ? null : (liveLine?.inUsd ?? null);
  const booksNow = copy && copy.where === 'demo' ? demoBooks(copy as KeptCopy, books[copy.coin]?.trades ?? [], practicePairs(), now) : null;
  const shareText = f.percent(bot.shareBps / 10_000, { maximumFractionDigits: 2 });
  /* An author's share is said only where there is one: a bot of RXN's own, or a share of 0, pays nobody. */
  const shares = bot.author !== null && bot.shareBps > 0;

  return (
    <div ref={box} className={s.copy} data-copy-panel={running ? 'yours' : ended && !open ? 'ended' : open ? 'open' : 'idle'}>
      <BotsRuntime />
      {/* The live grids' store, in a build that trades: it hands this browser's live grids here, and their Stop. Nothing of it is drawn. */}
      {BotsLiveDoor && (
        <MineKinds.Provider value={NO_KINDS}>
          <BotsLiveDoor part="mine" />
        </MineKinds.Provider>
      )}
      {copy && running ? (
        <div className={s.yours} data-copy-state={state}>
          <div className={s.copyHead}>
            <span>{t('yours')}</span>
            <span className={s.state} data-state={state}>
              {t('where', { where: copy.where })} · {t('state', { state })}
            </span>
          </div>
          {state === 'waiting' ? (
            <>
              <p className={s.hint}>{t('waiting')}</p>
              <a className={s.link} href={href(`/trade?market=${encodeURIComponent(copy.coin)}`)}>
                {t('openTerminal')}
              </a>
              <button type="button" className={s.ghost} onClick={() => endCopy(copy.bot, 'live', Date.now())}>
                {t('cancel')}
              </button>
            </>
          ) : (
            <>
              {result && (
                <dl className={s.sum} style={{ margin: 0 }}>
                  <div style={{ borderTop: 0 }}>
                    <dt>{t('yoursResult')}</dt>
                    <dd className={result.net > 0.005 ? s.up : result.net < -0.005 ? s.down : s.flat}>
                      <b className={s.yoursFigure}>{signedUsd(f, result.net)}</b>
                      {inUsd ? <small style={{ display: 'block' }}>{signedShare(f, result.net / inUsd)}</small> : null}
                    </dd>
                  </div>
                  {result.fees !== null && (
                    <div>
                      <dt>{t('yoursFees')}</dt>
                      <dd>{usd(f, result.fees)}</dd>
                    </div>
                  )}
                  {booksNow && (
                    <div>
                      <dt>{t('booksPaper')}</dt>
                      <dd>
                        {usd(f, booksNow.rxnFeeMicro / 1e6)}
                        <small style={{ display: 'block', color: 'var(--text-faint)' }}>
                          {shares ? `${t('booksShare', { share: shareText })} · ${usd(f, booksNow.authorMicro / 1e6)} · ` : ''}
                          {t('paidNothing')}
                        </small>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
              <button type="button" className={s.stopBtn} disabled={busy} onClick={() => void stop()} data-copy-stop="">
                {busy ? t('stopping') : t('stop')}
              </button>
              <p className={s.hint}>{t('stopLine')}</p>
              <a className={s.link} href={href(BOTS_PAGE_PATH)}>
                {t('onBoard')}
              </a>
            </>
          )}
          {said && <p className={s.said}>{said}</p>}
        </div>
      ) : copy && ended && !open ? (
        <div className={s.yours} data-copy-state="ended">
          <div className={s.copyHead}>
            <span>{t('yours')}</span>
            <span className={s.state} data-state="stopped">
              {t('where', { where: copy.where })} · {t('state', { state: 'stopped' })}
            </span>
          </div>
          <p className={s.said} data-copy-ended={endedWhy ?? ''}>
            {t('endedHead')}
            {endedWhy ? ` ${t('endedWhy', { end: endedWhy })}` : ''}
          </p>
          {!endedNow ? (
            <p className={s.hint}>{t('endedReading')}</p>
          ) : !endedNow.account ? (
            <p className={s.hint} data-copy-ended-account="">
              {t('endedAccount')}
            </p>
          ) : endedNow.own === null ? (
            <>
              <p className={s.hint} data-copy-ended-unread="">
                {t('endedUnread')}
              </p>
              <a className={s.link} href={href(`/trade?market=${encodeURIComponent(copy.coin)}`)}>
                {t('openTerminal')}
              </a>
            </>
          ) : Math.abs(endedNow.own) > 1e-9 ? (
            <>
              <p className={s.said} data-copy-ended-open={String(endedNow.own)}>
                {t('endedOpen', { size: f.number(Math.abs(endedNow.own), { maximumFractionDigits: 8 }), coin: copy.coin, side: endedNow.own > 0 ? 'long' : 'short' })}
              </p>
              <button type="button" className={s.stopBtn} disabled={busy} onClick={() => void closeEnded()} data-copy-close-own="">
                {busy ? t('closingOwn') : t('closeOwn')}
              </button>
              <p className={s.hint}>{t('closeOwnLine')}</p>
            </>
          ) : null}
          {said && <p className={s.said}>{said}</p>}
        </div>
      ) : !open ? (
        <>
          <button type="button" className={s.go} disabled={!ready} onClick={() => setOpen(true)} data-copy-start="">
            {copy && state === 'stopped' ? t('again') : t('start')}
          </button>
          <p className={s.hint}>{demo || (phone && TRADING && GRID) ? t('inDemo') : liveOk ? t('inLive') : t('liveNone')}</p>
          {said && (
            <p className={s.said} data-copy-stopped={stopOut?.words} data-copy-left={stopOut ? String(stopOut.left) : undefined} data-copy-other={stopOut ? String(stopOut.other) : undefined}>
              {said}
            </p>
          )}
          {said && stopOut && stopOut.stopped && (stopOut.left !== 0 || (stopOut.other ?? 0) !== 0) ? (
            <a className={s.link} href={href(`/trade?market=${encodeURIComponent(stopOut.coin)}`)} data-copy-open-left="">
              {t('openTerminal')}
            </a>
          ) : null}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) return;
            if (demo || !liveOk) void startDemo();
            else startLive();
          }}
        >
          <div className={s.copyHead}>
            <span>{t('start')}</span>
          </div>
          <label className={s.field}>
            <span className={s.fieldTop}>
              {t('yourMoney')}
              {free !== null && <small>{t('available', { amount: usd(f, free) })}</small>}
            </span>
            <span className={s.input}>
              <span>$</span>
              <input inputMode="decimal" autoComplete="off" value={inputs.investment} onChange={(e) => setInputs((was) => ({ ...was, investment: e.target.value }))} data-copy-money="" />
            </span>
          </label>
          <label className={s.field}>
            <span className={s.fieldTop}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {t('lossLimit')}
                <Info label={t('lossLimit')} wide align="end">
                  {t(lossKey)}
                </Info>
              </span>
            </span>
            <span className={s.input}>
              <span>$</span>
              <input inputMode="decimal" autoComplete="off" value={inputs.maxLoss} onChange={(e) => setInputs((was) => ({ ...was, maxLoss: e.target.value }))} data-copy-loss="" />
            </span>
          </label>
          <div className={s.field}>
            <span className={s.fieldTop}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {t('leverage')}
                <Info label={t('leverage')} wide align="end">
                  {t('leverageWhy', { cap: leverCap })}
                </Info>
              </span>
              <small>{t('leverageCap', { cap: leverCap })}</small>
            </span>
            <span className={s.levers} role="group" aria-label={t('leverage')}>
              {levers.map((x) => (
                <button key={x} type="button" aria-pressed={x === grid.leverage} className={s.lever} onClick={() => setInputs((was) => ({ ...was, leverage: x }))} data-copy-leverage={x}>
                  {x}×
                </button>
              ))}
            </span>
          </div>
          {lossKey === 'lossKeeps' ? (
            <p className={s.hint} data-copy-loss-keeps="">
              {t('lossKeeps')}
            </p>
          ) : null}
          <dl className={s.sum}>
            <div>
              <dt>{t('rangeNow')}</dt>
              <dd>{grid.lower !== null && grid.upper !== null ? t('rangeValue', { low: priceOf(f, grid.lower), high: priceOf(f, grid.upper), lines: grid.lines, leverage: grid.leverage }) : '—'}</dd>
            </div>
            {bot.monthFees !== null && grid.investment > 0 && (
              <div>
                <dt>{t('feesYours')}</dt>
                <dd>{t('feesYoursValue', { amount: usd(f, (bot.monthFees * grid.investment) / 1_000) })}</dd>
              </div>
            )}
          </dl>
          {grid.problem && grid.problem !== 'NO_PRICE' ? <p className={s.said}>{problemWords(grid.problem)}</p> : null}
          {budget && grid.problem === null ? (
            <p className={s.said} data-copy-budget={budget}>
              {t('budget', { code: budget })}
            </p>
          ) : null}
          {!marketKnown ? (
            <p className={s.hint} data-copy-market-reading="">
              {t('marketReading', { coin: bot.coin })}
            </p>
          ) : null}
          {taken && <p className={s.said}>{refusedWords('TAKEN')}</p>}
          {elsewhere && <p className={s.said}>{refusedWords('ELSEWHERE')}</p>}
          <button type="submit" className={s.go} disabled={busy || !marketKnown || grid.problem !== null || budget !== null || taken || elsewhere} data-copy-go="">
            {busy ? t('starting') : demo || !liveOk ? (demo ? t('go') : t('goDemo')) : t('go')}
          </button>
          {!demo && liveOk && (
            <button type="button" className={s.ghost} disabled={busy} onClick={() => void startDemo()}>
              {t('tryDemo')}
            </button>
          )}
          <button type="button" className={s.textBtn} onClick={() => setOpen(false)}>
            {t('cancel')}
          </button>
          <p className={s.hint}>{demo || !liveOk ? t('inDemo') : t('inLive')}</p>
          {!demo && phone && TRADING && GRID ? <p className={s.hint}>{t('livePhone')}</p> : null}
          {said && <p className={s.said}>{said}</p>}
        </form>
      )}
    </div>
  );
}

export default CopyPanel;
