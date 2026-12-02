'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { shareOf, type BoardTiles } from '@/engine/bot-board';
import { typeCounts, type BoardLine, type BotType } from '@/lib/bots/board';
import type { StopAllOutcome, StopOutcome } from '@/lib/bots/live-state';
import { SUB_ACCOUNTS_URL } from '@/lib/bots/paths';
import { watchClose } from '@/lib/close-watcher';
import { Info } from '../Info';
import { Coin } from './Coin';
import { priceOf, signedShare, signedUsd, toneOf, type Fmt } from './fmt';
import { SidePill } from './parts';
import { useBotsShown } from './runtime';
import { Start } from './Start';
import s from './page.module.css';

/**
 * What a bot's acts do: Demo's runners or the account's live stores. `choice` — what «Stop» may do with its position:
 * `both` — close it at the market or keep it; `keep` — kept here, closed in the terminal; `close` — its stop closes it
 * (two legs); `none` — it holds no position of the book's (Earnings Guard's rehearsal).
 */
export type RowActs = Readonly<{
  /** Pause or Resume — null where this bot has no pause by hand: its words say why. */
  pause: ((line: BoardLine) => void) | null;
  pausable: (line: BoardLine) => boolean;
  /** Why Pause stands still for this bot. */
  pauseWhy: string | ((line: BoardLine) => string);
  stop: (line: BoardLine, close: boolean) => Promise<StopOutcome>;
  choice: (line: BoardLine) => 'both' | 'keep' | 'close' | 'none';
  /** Its settings — `off`: not open now (a bot of RXN's server while the server is switched off), its title says why. */
  edit: (line: BoardLine) => Readonly<{ href: string; title: string; onClick?: () => void; off?: boolean }>;
}>;

type T = ReturnType<typeof useT<'bots'>>;
type TG = ReturnType<typeof useT<'grid'>>;

/** A bot's rule as words: a grid's range and its grids, a DCA's amount and pace, a Trend's signal… */
function ruleOf(line: BoardLine, t: T, tg: TG, f: Fmt): string {
  const r = line.rule;
  switch (r.kind) {
    case 'grid':
      return `${priceOf(f, r.lower)} – ${priceOf(f, r.upper)} · ${tg('new.grids', { count: Math.max(1, r.lines - 1) })}`;
    case 'dca': {
      const every = r.everyHours % 24 === 0 ? t('page.everyDays', { n: r.everyHours / 24 }) : t('page.everyHours', { n: String(r.everyHours) });
      const amount = f.usd(r.amountUsd, { maximumFractionDigits: 0 });
      return r.dipShare === null ? t('page.rule.dca', { amount, every }) : t('page.rule.dcaDips', { amount, every, dip: f.percent(r.dipShare, { maximumFractionDigits: 1 }) });
    }
    case 'mm': {
      const band = `${priceOf(f, r.lower)} – ${priceOf(f, r.upper)}`;
      const volume = f.usd(r.volumeUsd, { notation: 'compact', maximumFractionDigits: 1 });
      return r.costPerMillion === null ? t('page.rule.mm', { band, volume }) : t('page.rule.mmCost', { band, volume, cost: f.usd(r.costPerMillion, { maximumFractionDigits: 0 }) });
    }
    case 'trend':
      return t('page.rule.trend', { mode: r.mode, lookback: String(r.lookback), frame: r.frame });
    case 'earnings':
      return t('page.rule.earnings', { action: r.action });
    case 'legs':
      return t('page.rule.legs', { other: r.other });
    case 'copy':
      return t('page.rule.copy', { leader: r.leader });
  }
}

/** Seven days of a bot as a line: its colour by what it made. */
function Spark({ points, tone }: { points: BoardLine['points']; tone: string }) {
  const w = 120;
  const h = 34;
  if (points.length < 2) return null;
  const t0 = points[0]![0];
  const t1 = points[points.length - 1]![0];
  const values = points.map(([, v]) => v);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const x = (t: number) => (t1 > t0 ? ((t - t0) / (t1 - t0)) * w : 0);
  const y = (v: number) => (hi > lo ? h - 3 - ((v - lo) / (hi - lo)) * (h - 6) : h / 2);
  const line = points.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <svg className={s.spark} data-tone={tone} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 ${y(0).toFixed(1)}H${w}`} className={s.sparkZero} />
      <path d={`${line} L${w} ${y(0).toFixed(1)} L0 ${y(0).toFixed(1)} Z`} className={s.sparkArea} />
      <path d={line} className={s.sparkLine} />
    </svg>
  );
}

function Runs({ line }: { line: BoardLine }) {
  const t = useT('bots');
  const r = line.runs;
  return <>{r.days > 0 ? t('page.runs', { days: String(r.days), hours: String(r.hours) }) : t('page.runsHours', { hours: String(r.hours), minutes: String(r.minutes) })}</>;
}

/** How long «Stop all»'s question waits for its answer: long enough to read it on a phone, not a lock left standing. */
const STOP_ALL_ASK_MS = 10_000;

/**
 * «Stop all»: a second press within a few seconds stops every bot here. With real money it says «stopped» only once
 * Hyperliquid shows each bot over (`act` answers what it confirmed); until then it says it is waiting, and after, what
 * it could not confirm. Positions stay, each with its stop. The question is put away by its own «Cancel», by Android's
 * Back and Escape (`watchClose`: never a step back through the history), or by itself after `STOP_ALL_ASK_MS`.
 */
function StopAll({ lines, act }: { lines: readonly BoardLine[]; act: (lines: readonly BoardLine[]) => Promise<StopAllOutcome | null> }) {
  const t = useT('bots');
  const [asked, setAsked] = useState(false);
  const [going, setGoing] = useState(false);
  const [said, setSaid] = useState<StopAllOutcome | null>(null);
  useEffect(() => {
    if (!asked) return;
    const off = setTimeout(() => setAsked(false), STOP_ALL_ASK_MS);
    const back = watchClose(() => setAsked(false));
    return () => {
      clearTimeout(off);
      back();
    };
  }, [asked]);
  const live = lines.filter((l) => l.state !== 'stopping');
  const names = (ids: readonly string[]) =>
    ids
      .map((id) => lines.find((l) => l.id === id))
      .filter((l): l is BoardLine => Boolean(l))
      .map((l) => `${t(`page.kind.${l.type}`)} ${l.market}`)
      .join(', ');
  const all = async () => {
    setAsked(false);
    setSaid(null);
    setGoing(true);
    try {
      setSaid(await act(live));
    } finally {
      setGoing(false);
    }
  };
  return (
    <div className={s.stopAll}>
      {going ? (
        <button type="button" className={s.stopAllBtn} disabled data-going="" aria-live="polite">
          {t('page.stoppingAll')}
        </button>
      ) : asked ? (
        <span className={s.askRow}>
          <button type="button" className={s.stopAllBtn} data-asked="" onClick={() => void all()}>
            {t('page.stopAllAsk', { count: live.length })}
          </button>
          <button type="button" className={s.cancel} onClick={() => setAsked(false)}>
            {t('page.cancel')}
          </button>
        </span>
      ) : (
        <button type="button" className={s.stopAllBtn} disabled={live.length === 0} onClick={() => setAsked(true)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="4" y="4" width="8" height="8" rx="1.5" />
          </svg>
          {t('page.stopAll')}
        </button>
      )}
      {said && (
        <p className={s.stopSaid} role={said.left.length > 0 || said.detail ? 'alert' : 'status'} data-stop-said={said.left.length > 0 || said.detail ? 'left' : 'done'}>
          {said.left.length > 0 ? t('page.stopLeft', { count: said.stopped, bots: names(said.left) }) : said.detail ? t('page.stopUnsure', { count: said.stopped }) : t('page.stoppedAll', { count: said.stopped })}
        </p>
      )}
    </div>
  );
}

/**
 * Over every bot: one hero — the whole result now, Total PnL — and beside it what they closed, what they hold at the
 * mark, the money in them and the worst case by their own limits; how many run, and «Stop all».
 */
function Summary({ lines, tiles, stopAll }: { lines: readonly BoardLine[]; tiles: BoardTiles; stopAll: (lines: readonly BoardLine[]) => Promise<StopAllOutcome | null> }) {
  const t = useT('bots');
  const f = useFormat();
  const grids = lines.every((l) => l.type === 'grid');
  const closedWord = grids ? t('page.gridProfit') : t('page.realised');
  return (
    <section className={s.summary} aria-label={t('page.total')} data-bots-summary="">
      <div className={s.sumHero}>
        <span className={s.label}>
          {t('page.total')}
          <Info label={t('page.total')}>{t('page.totalInfo')}</Info>
        </span>
        <b className={`${s.sumBig} ${s[toneOf(tiles.net)]}`} data-total="">
          {signedUsd(f, tiles.net)}
        </b>
        <span className={s.sumOf}>{t('page.totalOf', { share: signedShare(f, shareOf(tiles.net, tiles.inUsd)), amount: f.usd(tiles.inUsd, { maximumFractionDigits: 0 }) })}</span>
      </div>
      <dl className={s.sumPairs}>
        <div>
          <dt className={s.label}>
            {closedWord}
            <Info label={closedWord}>{t('page.realisedInfo')}</Info>
          </dt>
          <dd className={s[toneOf(tiles.realised)]}>{signedUsd(f, tiles.realised)}</dd>
        </div>
        <div>
          <dt className={s.label}>
            {t('page.unrealised')}
            <Info label={t('page.unrealised')}>{t('page.unrealisedInfo')}</Info>
          </dt>
          <dd className={s[toneOf(tiles.unrealised)]}>{signedUsd(f, tiles.unrealised)}</dd>
        </div>
        <div>
          <dt className={s.label}>{t('page.inBots')}</dt>
          <dd>{f.usd(tiles.inUsd, { maximumFractionDigits: 0 })}</dd>
        </div>
        <div>
          <dt className={s.label}>
            {t('page.worst')}
            <Info label={t('page.worst')} align="end">
              {t('page.worstInfo')}
            </Info>
          </dt>
          <dd>{tiles.worstUsd > 0 ? `−${f.usd(tiles.worstUsd, { maximumFractionDigits: 0 })}` : f.usd(0, { maximumFractionDigits: 0 })}</dd>
        </div>
      </dl>
      <div className={s.sumSide}>
        <span className={s.counts}>
          <i aria-hidden="true" />
          {t('page.runningCount', { count: f.number(tiles.running) })}
          {tiles.paused > 0 && <> · {t('page.paused', { count: f.number(tiles.paused) })}</>}
          {tiles.stopping > 0 && <> · {t('page.stoppingCount', { count: f.number(tiles.stopping) })}</>}
        </span>
        <StopAll lines={lines} act={stopAll} />
      </div>
    </section>
  );
}

/** A bot's acts: Pause or Resume, Edit, Stop. */
function Acts({ line, acts, onStop }: { line: BoardLine; acts: RowActs; onStop: () => void }) {
  const t = useT('bots');
  const bot = `${t(`page.kind.${line.type}`)} ${line.market}`;
  const paused = line.state === 'paused';
  const stopping = line.state === 'stopping';
  const pausable = acts.pause !== null && acts.pausable(line);
  const pauseWord = paused ? t('page.resume') : t('page.pause');
  const edit = acts.edit(line);
  const why = typeof acts.pauseWhy === 'function' ? acts.pauseWhy(line) : acts.pauseWhy;
  return (
    <div className={s.acts}>
      <button type="button" className={s.ib} disabled={!pausable || stopping} title={pausable ? pauseWord : why} aria-label={t('page.act', { act: pauseWord, bot })} onClick={() => acts.pause?.(line)}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          {paused ? <path d="M5 3.5l7 4.5-7 4.5z" className={s.fill} /> : <path d="M6 4v8M10 4v8" />}
        </svg>
      </button>
      <a className={s.ib} href={edit.off ? undefined : edit.href} title={edit.title} aria-label={t('page.act', { act: t('page.edit'), bot })} aria-disabled={edit.off ? true : undefined} data-off={edit.off ? '' : undefined} onClick={edit.onClick}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 13l1-3.5 6.5-6.5 2.5 2.5-6.5 6.5zM9.5 4l2.5 2.5" />
        </svg>
      </a>
      <button type="button" className={s.stopBtn} disabled={stopping} aria-label={t('page.act', { act: t('page.stop'), bot })} onClick={onStop}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <rect x="4" y="4" width="8" height="8" rx="1.5" />
        </svg>
        <span>{t('page.stop')}</span>
      </button>
    </div>
  );
}

/**
 * A running bot: its market, kind, side and leverage, its rule, its state — a grid out of its range said so — how long it
 * has run and where; its three numbers — what it closed, what it holds at the mark, the two together — its seven days as
 * a curve, and its acts. A pill of where it runs stands beside its state: Demo, this tab — or RXN's server, 24/7.
 */
function BotCard({ line, acts, onStop }: { line: BoardLine; acts: RowActs; onStop: () => void }) {
  const t = useT('bots');
  const tg = useT('grid');
  const f = useFormat();
  const state = line.outside ? 'outside' : line.state;
  const closedWord = line.type === 'grid' ? t('page.gridProfit') : t('page.realised');
  return (
    <li className={s.bot} data-bot={line.type} data-state={state}>
      <div className={s.botId}>
        <Coin coin={line.coin} size={38} />
        <div className={s.botWords}>
          <div className={s.botTop}>
            <b className={s.market}>{line.market}</b>
            <span className={s.kind}>{t(`page.kind.${line.type}`)}</span>
            <SidePill side={line.side} leverage={line.leverage} />
          </div>
          <p className={s.rule}>{ruleOf(line, t, tg, f)}</p>
          <div className={s.botMeta}>
            <span className={s.state} data-state={state}>
              <i aria-hidden="true" />
              {t(`page.state.${state}`)}
            </span>
            <span className={s.metaDim}>
              <Runs line={line} />
            </span>
            <span className={s.where} data-where={line.where}>
              {t(`page.where.${line.where}`)}
            </span>
          </div>
        </div>
      </div>
      <dl className={s.three}>
        <div>
          <dt>{closedWord}</dt>
          <dd className={s[toneOf(line.realised)]}>{signedUsd(f, line.realised)}</dd>
        </div>
        <div>
          <dt>{t('page.unrealised')}</dt>
          <dd className={s[toneOf(line.unrealised)]}>{signedUsd(f, line.unrealised)}</dd>
        </div>
        <div className={s.totalCell}>
          <dt>{t('page.total')}</dt>
          <dd className={s[toneOf(line.net)]}>
            {signedUsd(f, line.net)}
            <small>{signedShare(f, shareOf(line.net, line.inUsd))}</small>
          </dd>
        </div>
      </dl>
      <div className={s.botSpark} title={t('page.spark')}>
        <Spark points={line.points} tone={toneOf(line.profit)} />
        <small>{t('page.spark')}</small>
      </div>
      <Acts line={line} acts={acts} onStop={onStop} />
    </li>
  );
}

/**
 * «Stop» asks what becomes of the position, as OKX and Bitsgap ask: closed at the market now, or kept with its stop. A
 * bot whose position closes in the terminal (a live run, a copy) offers to keep it and says where it closes; two legs
 * close both as they stop; Earnings Guard holds nothing of the book. With real money the close waits until Hyperliquid
 * shows the bot over, and says so when it could not close.
 */
function StopDialog({ line, acts, onDone }: { line: BoardLine; acts: RowActs; onDone: () => void }) {
  const t = useT('bots');
  const f = useFormat();
  const ref = useRef<HTMLDialogElement>(null);
  const choice = acts.choice(line);
  const [close, setClose] = useState(choice === 'close');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<'notClosed' | 'notOver' | Readonly<{ words: string }> | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const bot = `${t(`page.kind.${line.type}`)} ${line.market}`;
  const go = async () => {
    setBusy(true);
    setSaid(null);
    const asked = close && (choice === 'both' || choice === 'close');
    const out = await acts.stop(line, asked).catch((): StopOutcome => ({ stopped: false, closed: false }));
    setBusy(false);
    /* Refused before it went (a bot of RXN's server: the wallet declined, the server said no): the window says why. */
    if (out.words) return setSaid({ words: out.words });
    if (asked && out.closed === false) return setSaid(out.stopped ? 'notClosed' : 'notOver');
    ref.current?.close();
  };
  const terminal = `/trade?market=${encodeURIComponent(line.coin)}${line.where === 'demo' ? '&practice' : ''}`;
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby="bots-stop-title"
      onClose={onDone}
      onCancel={(e) => {
        /* While a stop goes out, the window stays: it says how the stop ended. */
        if (busy) e.preventDefault();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) ref.current?.close();
      }}
    >
      <div className={s.dlgBox}>
        <div className={s.dlgHead}>
          <Coin coin={line.coin} size={32} />
          <h2 id="bots-stop-title" className={s.dlgTitle}>
            {t('page.stopTitle', { bot })}
          </h2>
          <button type="button" className={s.dlgX} aria-label={t('page.cancel')} disabled={busy} onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
        <p className={s.dlgLead}>{t('page.stopLead')}</p>
        {choice !== 'none' && (
          <div className={s.opts} role="radiogroup" aria-label={t('page.stopLead')}>
            <label className={s.opt} data-off={choice === 'keep' ? '' : undefined}>
              <input type="radio" name="bots-stop" checked={close && choice !== 'keep'} disabled={choice === 'keep' || busy} onChange={() => setClose(true)} />
              <span className={s.optMark} aria-hidden="true" />
              <span className={s.optWords}>
                <b>{t('page.close')}</b>
                <small>{choice === 'keep' ? t('page.closeLive') : t('page.closeLine', { amount: signedUsd(f, line.unrealised) })}</small>
              </span>
            </label>
            {choice !== 'close' && (
              <label className={s.opt}>
                <input type="radio" name="bots-stop" checked={!close || choice === 'keep'} disabled={busy} onChange={() => setClose(false)} />
                <span className={s.optMark} aria-hidden="true" />
                <span className={s.optWords}>
                  <b>{t('page.keep')}</b>
                  <small>{t('page.keepLine')}</small>
                </span>
              </label>
            )}
          </div>
        )}
        {said && (
          <p className={s.dlgSaid} role="alert">
            {typeof said === 'object' ? (
              said.words
            ) : (
              <>
                {said === 'notClosed' ? t('page.stopNotClosed') : t('page.stopNotOver')} <a href={terminal}>{t('page.toTerminal')}</a>
              </>
            )}
          </p>
        )}
        <div className={s.dlgActs}>
          <button type="button" className={s.cancel} disabled={busy} onClick={() => ref.current?.close()}>
            {t('page.cancel')}
          </button>
          <button type="button" className={s.dlgStop} disabled={busy} onClick={() => void go()} data-going={busy ? '' : undefined}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="4" y="4" width="8" height="8" rx="1.5" />
            </svg>
            {busy ? t('page.stoppingNow') : t('page.stopGo')}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * The board: with bots — the summary, the list of them (by kind, once there are two kinds), «Stop» asking about the
 * position, and the starts under them; without — the starts alone, the grid first. The head hears how many there are.
 */
export function BoardView({ lines, tiles, acts, stopAll, taken, foot }: { lines: readonly BoardLine[]; tiles: BoardTiles; acts: RowActs; stopAll: (lines: readonly BoardLine[]) => Promise<StopAllOutcome | null>; taken: (coin: string) => boolean; foot?: ReactNode }) {
  const t = useT('bots');
  const [only, setOnly] = useState<BotType | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  useEffect(() => {
    useBotsShown.setState({ count: lines.length });
  }, [lines.length]);
  useEffect(() => () => useBotsShown.setState({ count: null }), []);
  const counts = typeCounts(lines);
  const shown = only && counts.some((c) => c.type === only) ? lines.filter((l) => l.type === only) : lines;
  const asked = stopping ? (lines.find((l) => l.id === stopping) ?? null) : null;
  if (lines.length === 0)
    return (
      <>
        <Start empty taken={taken} />
        {foot}
      </>
    );
  return (
    <>
      <Summary lines={lines} tiles={tiles} stopAll={stopAll} />
      <section className={s.block} aria-labelledby="bots-mine">
        <div className={s.blockHead}>
          <h2 id="bots-mine" className={s.h2}>
            {t('page.mine')}
            <span className={s.count}>{lines.length}</span>
            <Info label={t('page.mine')} wide>
              {t('page.mineInfo')}{' '}
              <a className={s.infoLink} href={SUB_ACCOUNTS_URL} target="_blank" rel="noopener noreferrer">
                {t('page.subAccounts')}
              </a>
            </Info>
          </h2>
          {counts.length > 1 && (
            <div className={s.filter} role="group" aria-label={t('page.filter')}>
              <button type="button" aria-pressed={!only} onClick={() => setOnly(null)}>
                {t('page.all')} <span>{lines.length}</span>
              </button>
              {counts.map((c) => (
                <button key={c.type} type="button" aria-pressed={only === c.type} onClick={() => setOnly(only === c.type ? null : c.type)}>
                  {t(`page.kind.${c.type}`)} <span>{c.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <ul className={s.bots} data-bots-list="">
          {shown.map((line) => (
            <BotCard key={line.id} line={line} acts={acts} onStop={() => setStopping(line.id)} />
          ))}
        </ul>
        {foot}
      </section>
      <Start empty={false} taken={taken} />
      {asked && <StopDialog key={asked.id} line={asked} acts={acts} onDone={() => setStopping(null)} />}
    </>
  );
}
