'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { formatPct, formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { bookOf, cancelOrder, closePosition, practiceGuardOf, resetPractice, startReplay, stopReplay } from '@/lib/practice/engine';
import { typing } from '@/lib/practice/form';
import { LEAGUE_RULES, leagueScore, type LedgerEntry } from '@/lib/practice/ledger';
import { PRACTICE_START, practiceFees, practiceOpens } from '@/lib/practice/rules';
import { LEAGUES_ON, NEWCOMER_PATH } from '@/lib/network';
import { LEAGUE_PATH } from '@/lib/places';
import { pnlAfterFees } from '@/lib/pnl';
import { setPracticeGuard, usePractice } from '@/lib/practice/store';
import type { PaperState, PaperTrade } from '@/lib/practice/types';
import { closedView, openView } from '@/lib/share/card';
import { closedByFill, fromPracticeLines, openTradeOf, tradesOf, type ShareTrade } from '@/lib/share/trades';
import { Info } from '../Info';
import { PositionCoin } from '../position/PositionCoin';
import { ResultsButton } from '../share/ResultsButton';
import { ShareButton } from '../share/ShareButton';
import { useDeskPrice } from '../portfolio/Journal';
import { usePracticeReceipts } from './PracticeJournal';
import { ReceiptChip } from '../portfolio/Receipt';
import type { Receipt } from '../../engine/receipt.ts';
import { Elsewhere } from './Elsewhere';
import { onGrid, paperExitsOf, setTyped } from './PracticeExits';
import { usd, useMomentIntl } from './hooks';
import { pctOf } from './percent';
import { PracticeBotsTab, usePracticeBotCount } from './PracticeBotsTab';
import { OwnRunsMirrorDoor } from '../trading/door';
import s from './practice.module.css';

type Tab = 'positions' | 'orders' | 'bots' | 'history' | 'league';

/** A journal line's kind, by its word in the dictionary (`history.what.<kind>`); one not there reads as written. */
const WHAT = ['market', 'limit', 'stop', 'stop_limit', 'take_profit', 'stop_loss', 'close', 'liquidation', 'funding', 'rejected'] as const;
const isWhat = (what: string): what is (typeof WHAT)[number] => (WHAT as readonly string[]).includes(what);

/** An order's role, by its word (`role.<role>`). */
const ROLE = ['limit', 'stop', 'take_profit', 'stop_loss'] as const;
const isRole = (role: string): role is (typeof ROLE)[number] => (ROLE as readonly string[]).includes(role);

/** A moment as the terminal writes it everywhere: «2 Nov, 23:44:49». */
const time = (t: number, intl: string) => new Date(t).toLocaleString(intl, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** A figure inside a line, in bold: the `<b>` of the dictionary's words. */
const bold = { b: (w: string) => <b>{w}</b> };

/** The practice sign: the word in the practice colour, with its dot. */
export function PracticeSign({ replay = false }: { replay?: boolean }) {
  const t = useT('practice');
  return (
    <span className={s.sign}>
      <span className={s.dot} aria-hidden="true" />
      {replay ? t('sign.replay') : t('sign.money')}
    </span>
  );
}

function useSzDecimals() {
  const known = useMarket((st) => st.known);
  return (coin: string) => known[coin]?.szDecimals ?? 4;
}

/**
 * A practice position's card: the book's own P/L at its price now, with what the journal says the trade already realised
 * and paid. The price on the card is the one that P/L is counted at.
 */
function practiceOpenView(coin: string, state: PaperState) {
  const p = state.position;
  if (!p) return null;
  const size = Number(p.size);
  const entry = Number(p.entry);
  const unrealised = Number(state.account.unrealised);
  if (!size || !(entry > 0) || !Number.isFinite(unrealised)) return null;
  const trades = tradesOf(fromPracticeLines(usePractice.getState().ledger));
  const trade = openTradeOf(trades, coin, size);
  // The lowest its fills name, as a closed trade's card takes it: raising it before a tap never multiplies the percent.
  const leverage = trade?.leverage && p.leverage ? Math.min(trade.leverage, p.leverage) : p.leverage;
  return openView({ coin, size, entry, leverage, mark: entry + unrealised / size, at: Date.now(), unrealised }, trade, { practice: true });
}

/**
 * The position's Guard in its row, as live says it: where it closes the position before the liquidation, and
 * one tap to turn it off on this market — or on again. A position with no liquidation (a long at 1×) has nothing to
 * guard: its row says so, with no switch.
 */
function GuardChip({ coin, state, px }: { coin: string; state: PaperState; px: (v: string | null) => string }) {
  const off = usePractice((st) => st.guardOff[coin] === true);
  const at = usePractice(() => practiceGuardOf(coin, state, bookOf(coin)?.instrument.lot));
  const t = useT('practice');
  const d = useT('demo');
  const liquidation = state.position?.liquidation ?? null;
  if (liquidation === null || !(Number(liquidation) > 0))
    return (
      <span className={s.guard} data-testid={`practice-guard-${coin}`}>
        {rich(d('guardNone'), bold)}
      </span>
    );
  return (
    <span className={s.guard} data-testid={`practice-guard-${coin}`}>
      {off ? rich(t('guard.off'), bold) : rich(t('guard.at', { price: at !== null ? px(String(at)) : '—' }), bold)}
      <button type="button" className={s.guardToggle} aria-label={off ? t('guard.turnOnLabel', { coin }) : t('guard.turnOffLabel', { coin })} onClick={() => setPracticeGuard(coin, off)}>
        {off ? t('guard.turnOn') : t('guard.turnOff')}
      </button>
      <Info label={t('guard.about')} align="end">
        {t('guard.line')}
      </Info>
    </span>
  );
}

/** A position: its side and size, entry, the price now and the liquidation, its P/L; close it, half, set its TP and SL, or share it. */
function PositionItem({ coin, state, replay }: { coin: string; state: PaperState; replay: boolean }) {
  const p = state.position!;
  const share = replay ? null : () => practiceOpenView(coin, usePractice.getState().books[coin] ?? state);
  const sz = useSzDecimals()(coin);
  const t = useT('practice');
  const [editing, setEditing] = useState(false);
  /* Escape closes the TP and SL editor, as it closes every other editor on the page. */
  useEffect(() => {
    if (!editing) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setEditing(false);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [editing]);
  const { tp: tpNow, sl: slNow } = paperExitsOf(state);
  const [tp, setTp] = useState(tpNow);
  const [sl, setSl] = useState(slNow);
  const long = !p.size.startsWith('-');
  // The P/L every place shows (`pnl.ts`): unrealised at the mark, before fees — the chart's entry line counts the same.
  const pnl = Number(state.account.unrealised);
  const size = Number(p.size);
  const entry = Number(p.entry);
  const after = size && entry > 0 ? pnlAfterFees(size, entry, entry + pnl / size, practiceFees().taker) : null;
  const px = (v: string | null) => (v === null ? '—' : formatPrice(Number(v), sz));
  return (
    <div className={s.item}>
      <span className={s.itemTitle}>
        <PositionCoin coin={coin} word={coin} label={t('position.openChart', { coin })} />
        <span className={`${s.side} ${long ? s.up : s.down}`}>
          {long ? t('position.long') : t('position.short')} {p.leverage ? `${p.leverage}×` : ''}
        </span>
      </span>
      <span className={`${s.figure} ${pnl >= 0 ? s.up : s.down}`} data-pnl="">
        {usd(pnl, true)}
        {after !== null && (
          <span className={s.after} title={t('position.afterFeesTitle')}>
            {t('position.afterFees', { amount: usd(after, true) })}
          </span>
        )}
      </span>
      <span className={s.itemMeta}>
        <span>{rich(t('position.size', { size: p.size.replace(/^-/, '') }), bold)}</span>
        <span>{rich(t('position.entry', { price: px(p.entry) }), bold)}</span>
        <span>{rich(t('position.liq', { price: px(p.liquidation) }), bold)}</span>
        {(tpNow || slNow) && <span>{rich(t('position.tpsl', { tp: tpNow ? px(tpNow) : '—', sl: slNow ? px(slNow) : '—' }), bold)}</span>}
        {!replay && <GuardChip coin={coin} state={state} px={px} />}
      </span>
      {editing ? (
        <span className={s.itemActions}>
          <span className={s.pair} style={{ flex: 1 }}>
            <span className={s.field}>
              <label htmlFor={`${coin}-tp`}>{t('position.tp')}</label>
              <input id={`${coin}-tp`} inputMode="decimal" value={tp} onChange={(e) => setTp(typing(e.target.value))} onBlur={() => setTp(onGrid(tp, sz))} />
            </span>
            <span className={s.field}>
              <label htmlFor={`${coin}-sl`}>{t('position.sl')}</label>
              <input id={`${coin}-sl`} inputMode="decimal" value={sl} onChange={(e) => setSl(typing(e.target.value))} onBlur={() => setSl(onGrid(sl, sz))} />
            </span>
          </span>
          {/* A price that would move on Hyperliquid's grid is shown moved in its field before anything is set. */}
          <button
            type="button"
            className={s.ghost}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              setTyped(coin, sz, tp, sl, (take, stop) => {
                setTp(take);
                setSl(stop);
              }) && setEditing(false)
            }
          >
            {t('position.set')}
          </button>
          <button type="button" className={s.ghost} onClick={() => setEditing(false)}>
            {t('position.cancel')}
          </button>
        </span>
      ) : (
        <span className={s.itemActions}>
          <button type="button" className={s.ghost} onClick={() => closePosition(coin)} data-path={NEWCOMER_PATH ? 'close' : undefined}>
            {t('position.close')}
          </button>
          <button type="button" className={s.ghost} onClick={() => closePosition(coin, 0.5)} data-path={NEWCOMER_PATH ? 'close-half' : undefined}>
            {t('position.closeHalf')}
          </button>
          <button
            type="button"
            className={s.ghost}
            onClick={() => {
              setTp(tpNow);
              setSl(slNow);
              setEditing(true);
            }}
            data-path={NEWCOMER_PATH ? 'tpsl' : undefined}
          >
            {t('position.tpslButton')}
          </button>
          {share && <ShareButton tone="practice" label={t('position.share', { coin })} make={share} />}
        </span>
      )}
    </div>
  );
}

function Positions({ states, replay }: { states: readonly (readonly [string, PaperState])[]; replay: boolean }) {
  const open = states.filter(([, st]) => st.position);
  const t = useT('practice');
  if (!open.length) return <p className={s.empty}>{t('position.empty')}</p>;
  return (
    <>
      {open.map(([coin, st]) => (
        <PositionItem key={coin} coin={coin} state={st} replay={replay} />
      ))}
    </>
  );
}

function Orders({ states }: { states: readonly (readonly [string, PaperState])[] }) {
  const sz = useSzDecimals();
  const rows = states.flatMap(([coin, st]) => st.lines.map((line) => ({ coin, line })));
  const t = useT('practice');
  if (!rows.length) return <p className={s.empty}>{t('orders.empty')}</p>;
  return (
    <>
      {rows.map(({ coin, line }) => (
        <div key={`${coin}:${line.id}`} className={s.item}>
          <span className={s.itemTitle}>
            {coin}
            <span className={`${s.side} ${line.side === 'buy' ? s.up : s.down}`}>{line.side === 'buy' ? t('orders.buy') : t('orders.sell')}</span>
            <span className={s.dim}>{isRole(line.role) ? t(`role.${line.role}`) : line.role}</span>
          </span>
          <button type="button" className={s.ghost} aria-label={t('orders.cancel', { role: isRole(line.role) ? t(`role.${line.role}`) : t('orders.order'), coin })} onClick={() => cancelOrder(coin, line.id)}>
            ×
          </button>
          <span className={s.itemMeta}>
            <span>{rich(t(line.trigger ? 'orders.trigger' : 'orders.price', { price: formatPrice(Number(line.trigger ?? line.price), sz(coin)) }), bold)}</span>
            <span>{rich(t('position.size', { size: line.size }), bold)}</span>
            {line.state === 'sent' && <span>{t('orders.placing')}</span>}
          </span>
        </div>
      ))}
    </>
  );
}

type Row = Readonly<{ id: string; coin: string; t: number; what: string; side: 'buy' | 'sell' | null; price: string | null; size: string | null; fee: string; realised: string; worst: boolean; order?: string | null }>;

const fromTrade = (coin: string, t: PaperTrade): Row => ({ id: t.id, coin, t: t.t, what: t.cause, side: t.side, price: t.price, size: t.size, fee: t.fee, realised: t.realised, worst: t.worst_case });
const fromLedger = (e: LedgerEntry): Row => ({ id: e.id, coin: e.coin, t: e.t, what: e.what, side: e.side, price: e.price, size: e.size, fee: e.fee, realised: e.realised, worst: e.worst, order: e.order ?? null });

/**
 * The practice journal's history; a line that closed a whole trade carries its «Share» (never a replay's), and the newest
 * line of an order its ticket priced carries the order's receipt: what the ticket promised beside what filled.
 */
function History({ rows, closed, receipts }: { rows: readonly Row[]; closed: ReadonlyMap<string, ShareTrade> | null; receipts: ReadonlyMap<string, Receipt> | null }) {
  const sz = useSzDecimals();
  const t = useT('practice');
  const intl = useMomentIntl();
  const price = useDeskPrice();
  if (!rows.length) return <p className={s.empty}>{t('history.empty')}</p>;
  /* The receipt stands once an order, on its newest line. */
  const told = new Set<string>();
  return (
    <>
      {/* The columns named once, where the rows stand in one line. */}
      <div className={`${s.item} ${s.historyItem} ${s.historyHead}`} aria-hidden="true">
        <span>{t('history.trade')}</span>
        <span className={s.figure}>{t('history.result')}</span>
        <span>{t('history.columns')}</span>
      </div>
      {[...rows].reverse().map((r) => {
        const net = r.what === 'funding' ? Number(r.realised) : Number(r.realised) - Number(r.fee);
        const receipt = r.order && !told.has(r.order) ? (receipts?.get(r.order) ?? null) : null;
        if (receipt) told.add(receipt.key);
        return (
          <div key={r.id} className={`${s.item} ${s.historyItem}`}>
            <span className={s.itemTitle}>
              {r.coin}
              {r.side && <span className={`${s.side} ${r.side === 'buy' ? s.up : s.down}`}>{r.side === 'buy' ? t('orders.buy') : t('orders.sell')}</span>}
              <span className={s.dim}>{isWhat(r.what) ? t(`history.what.${r.what}`) : r.what}</span>
            </span>
            <span className={s.figureAt}>
              <span className={`${s.figure} ${net > 0 ? s.up : net < 0 ? s.down : s.dim}`} aria-label={t('history.resultLabel', { result: net === 0 ? t('history.none') : usd(net, true) })}>
                {net === 0 ? '—' : usd(net, true)}
              </span>
              {closed?.get(r.id) && <ShareButton tone="practice" label={t('history.share', { coin: r.coin })} make={() => closedView(closed.get(r.id)!, { practice: true })} />}
            </span>
            <span className={s.itemMeta}>
              <span>{time(r.t, intl)}</span>
              {r.price && <span>{rich(t('history.at', { price: formatPrice(Number(r.price), sz(r.coin)) }), bold)}</span>}
              {r.size && <span>{rich(t('position.size', { size: r.size }), bold)}</span>}
              {Number(r.fee) > 0 && <span>{rich(t('history.fee', { amount: usd(Number(r.fee)) }), bold)}</span>}
              {receipt?.promise && <ReceiptChip receipt={receipt} price={price} />}
            </span>
          </div>
        );
      })}
    </>
  );
}

/** The league — a mock of its data: the person's own figures as a week of the league will count them. No rivals, no prizes. */
function League() {
  const ledger = usePractice((st) => st.ledger);
  const account = usePractice((st) => st.account);
  const score = leagueScore(account.start, ledger, account.equity);
  const t = useT('practice');
  return (
    <div className={s.league}>
      <div className={s.row}>
        <b>{t('league.title')}</b>
        <Info label={t('league.about')} align="end" wide>
          {t('league.rules', { trades: String(LEAGUE_RULES.minTrades), leverage: String(LEAGUE_RULES.maxLeverage), start: `$${LEAGUE_RULES.start.toLocaleString('en-US')}` })}
        </Info>
      </div>
      <dl className={s.figures}>
        <div>
          <dt>{t('league.return')}</dt>
          <dd className={score.returnPct > 0 ? s.up : score.returnPct < 0 ? s.down : ''}>{formatPct(score.returnPct)}</dd>
        </div>
        <div>
          <dt>{t('league.drawdown')}</dt>
          <dd>{score.drawdownPct.toFixed(2)}%</dd>
        </div>
        <div>
          <dt>{t('league.sortino')}</dt>
          <dd>{score.sortino === null ? '—' : score.sortino.toFixed(2)}</dd>
        </div>
        <div>
          <dt>{t('league.trades')}</dt>
          <dd>
            {score.trades} / {LEAGUE_RULES.minTrades}
          </dd>
        </div>
        <div>
          <dt>{t('league.topLeverage')}</dt>
          <dd>{score.maxLeverage === null ? '—' : `${score.maxLeverage}×`}</dd>
        </div>
        <div>
          <dt>{t('league.counts')}</dt>
          <dd>{score.counts ? t('league.yes') : t('league.notYet')}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * With leagues on, the tab is the real Practice league's door: its rules in one line and its page — never the
 * figures above, whose «at least N trades» the league does not have (volume and the number of trades never count there).
 */
function LeagueDoor() {
  const t = useT('practice');
  const locale = useLocale();
  return (
    <div className={s.leagueDoor}>
      <span className={s.leagueSaid}>
        <b>{t('league.realTitle')}</b>
        <span className={s.dim}>{t('league.realLine')}</span>
      </span>
      <a className={`${s.ghost} ${s.leagueGo}`} href={localePath(locale, LEAGUE_PATH)}>
        {t('league.realGo')}
      </a>
    </div>
  );
}

/** Reset, asked once in place: the account back to its start. */
function Reset() {
  const [asking, setAsking] = useState(false);
  const t = useT('practice');
  if (!asking)
    return (
      <button type="button" className={s.ghost} onClick={() => setAsking(true)}>
        {t('account.reset')}
      </button>
    );
  return (
    <span className={s.row}>
      <span className={s.dim}>{t('account.resetAsk', { amount: `$${PRACTICE_START.toLocaleString('en-US')}` })}</span>
      <button
        type="button"
        className={s.ghost}
        onClick={() => {
          resetPractice();
          setAsking(false);
        }}
      >
        {t('account.reset')}
      </button>
      <button type="button" className={s.text} onClick={() => setAsking(false)}>
        {t('account.keep')}
      </button>
    </span>
  );
}

/** While a replay runs, the live practice account's positions are not gone: one line says so, with the way back. */
function LiveWaits() {
  const held = usePractice((st) => Object.values(st.books).filter((b) => b.position).length);
  const t = useT('practice');
  if (!held) return null;
  return (
    <p className={s.quiet} style={{ paddingTop: 8 }}>
      {t('account.liveWaits', { n: held })}{' '}
      <button type="button" className={s.text} onClick={stopReplay}>
        {t('account.backToLive')}
      </button>
    </p>
  );
}

/**
 * The account's head: the equity, its figures named one by one, and a replay of yesterday. The way out of practice is the
 * header's Live / Demo switch alone. On a phone the head is one line — the equity and the result since the start — and
 * the rest opens behind it, so the positions under it stand in sight.
 */
export function AccountHead({ phone = false }: { phone?: boolean }) {
  const [more, setMore] = useState(false);
  const coin = useMarket((st) => st.coin);
  const account = usePractice((st) => st.account);
  const replay = usePractice((st) => st.replay);
  const replayAccount = usePractice((st) => st.replayState?.account ?? null);
  const equity = replay && replayAccount ? Number(replayAccount.equity) : account.equity;
  const start = replay && replayAccount ? Number(replayAccount.start) : account.start;
  // Two figures, each named: the open positions' P/L — the rows' and the chart's — and the account since it started.
  const open = replay && replayAccount ? Number(replayAccount.unrealised) : account.unrealised;
  const pnl = equity - start;
  // What a new order may take: with a cross position, its gains count; else the cash nothing else holds.
  const crossHeld = usePractice((st) => Object.values(st.modes).includes('cross'));
  const available = replay && replayAccount ? Number(replayAccount.available) : crossHeld ? account.available : account.free;
  const margin = replay && replayAccount ? Number(replayAccount.margin) : account.margin;
  const fees = replay && replayAccount ? Number(replayAccount.fees) : account.fees;
  const t = useT('practice');
  const d = useT('demo');
  const tone = (v: number) => (v > 0 ? s.up : v < 0 ? s.down : '');
  const since = `${usd(pnl, true)} ${start > 0 ? `(${pctOf(pnl, start)})` : ''}`.trim();
  const figures = (
    <dl className={s.figures}>
      <div>
        <dt>{t('account.openPnl')}</dt>
        <dd className={tone(open)} data-pnl="">
          {usd(open, true)}
        </dd>
      </div>
      {/* The phone's one line says it already, above the figures it opens. */}
      {!phone && (
        <div>
          <dt>{t('account.sinceStart')}</dt>
          <dd className={tone(pnl)} data-pnl="">
            {since}
          </dd>
        </div>
      )}
      <div>
        <dt>{t('account.available')}</dt>
        <dd>{usd(available)}</dd>
      </div>
      <div>
        <dt>{t('account.margin')}</dt>
        <dd>{usd(margin)}</dd>
      </div>
      <div>
        <dt>{t('account.feesPaid')}</dt>
        <dd>{usd(fees)}</dd>
      </div>
    </dl>
  );
  const replayWay = replay ? (
    <button type="button" className={s.ghost} onClick={stopReplay}>
      {t('account.backToLive')}
    </button>
  ) : (
    practiceOpens(coin) && (
      <button type="button" className={s.ghost} onClick={() => void startReplay(coin)}>
        {t('account.replayYesterday')}
      </button>
    )
  );
  if (phone)
    return (
      <div className={s.headLine}>
        <button type="button" className={s.headToggle} aria-expanded={more} aria-label={`${d('details')}: ${usd(equity)}, ${t('account.sinceStart')} ${since}`} onClick={() => setMore(!more)}>
          {replay && <span className={s.replaySign}>{t('account.replayAccount')}</span>}
          <span className={s.headEquity}>{usd(equity)}</span>
          <span className={tone(pnl)} data-pnl="">
            {since}
          </span>
          <svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M2.5 4.5 6 8l3.5-3.5" />
          </svg>
        </button>
        {more && (
          <div className={s.headMore}>
            {figures}
            {replayWay && <span className={s.headActions}>{replayWay}</span>}
          </div>
        )}
      </div>
    );
  return (
    <div className={s.accountHead}>
      <div className={s.headWho}>
        {replay && <span className={s.replaySign}>{t('account.replayAccount')}</span>}
        <div className={s.equity}>
          <span className={s.equityFigure}>{usd(equity)}</span>
        </div>
      </div>
      {figures}
      {replayWay && <span className={s.headActions}>{replayWay}</span>}
    </div>
  );
}

/**
 * The practice account where positions stand: its head, then Positions · Orders · History · League — every market at
 * once (the replay's own account while a replay runs). On a phone, the account's tab: the head in one line, a replay
 * behind it. `tab` — the tab it opens on: the phone's opens on Orders where there are orders and no position.
 */
export function PracticeAccount({ phone = false, tab: first = 'positions' }: { phone?: boolean; tab?: Tab }) {
  const [tab, setTab] = useState<Tab>(first);
  const books = usePractice((st) => st.books);
  const ledger = usePractice((st) => st.ledger);
  const replay = usePractice((st) => st.replay);
  const replayState = usePractice((st) => st.replayState);
  const elsewhere = usePractice((st) => st.elsewhere);
  /* The journal's closed trades by the line that closed each — a replay's trades are yesterday's prices, never shared. */
  const closed = useMemo(() => (replay ? null : closedByFill(tradesOf(fromPracticeLines(ledger)))), [replay, ledger]);
  /* Each order's receipt — never a replay's: its orders keep no promise. */
  const receiptList = usePracticeReceipts();
  const receipts = useMemo(() => (replay ? null : new Map(receiptList.map((r) => [r.key, r]))), [replay, receiptList]);
  const t = useT('practice');
  if (elsewhere)
    return (
      <div className={s.account} style={{ padding: 14 }}>
        <Elsewhere />
      </div>
    );
  const states: (readonly [string, PaperState])[] = replay && replayState ? [[replay.coin, replayState]] : Object.entries(books);
  const rows: Row[] = replay && replayState ? replayState.trades.map((t) => fromTrade(replay.coin, t)) : ledger.map(fromLedger);
  const positions = states.filter(([, st]) => st.position).length;
  const orders = states.reduce((n, [, st]) => n + st.lines.length, 0);
  const botCount = usePracticeBotCount();
  const td = useT('desk');
  const tabs: [Tab, string][] = [
    ['positions', t('account.positions', { n: positions })],
    ['orders', t('account.orders', { n: orders })],
    ...(!replay ? ([['bots', botCount > 0 ? `${td('botsTab.tab')} (${botCount})` : td('botsTab.tab')]] as [Tab, string][]) : []),
    ['history', t('account.history')],
  ];
  if (!replay) tabs.push(['league', t('account.league')]);
  return (
    <div className={`${s.account} ${s.band}`}>
      <AccountHead phone={phone} />
      {/* RXN's own algorithms running in Demo, for the Bots tab and its count: they reach Demo through the door. */}
      {!replay && OwnRunsMirrorDoor && <OwnRunsMirrorDoor />}
      <div className={s.tabs} role="tablist" aria-label={t('account.label')}>
        {tabs.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={s.tab} onClick={() => setTab(id)}>
            {name}
          </button>
        ))}
      </div>
      <div className={s.list}>
        {tab === 'positions' && <Positions states={states} replay={replay !== null} />}
        {tab === 'positions' && replay && <LiveWaits />}
        {tab === 'orders' && <Orders states={states} />}
        {tab === 'bots' && !replay && <PracticeBotsTab />}
        {/* The account's results over a period, as a card — never a replay's: those are yesterday's prices. */}
        {tab === 'history' && !replay && ledger.length > 0 && (
          <div className={`${s.row} ${s.spread}`} style={{ paddingBottom: 8 }}>
            <span />
            <ResultsButton source={{ kind: 'practice' }} />
          </div>
        )}
        {tab === 'history' && <History rows={rows} closed={closed} receipts={receipts} />}
        {tab === 'league' && (LEAGUES_ON ? <LeagueDoor /> : <League />)}
        {!replay && (tab === 'positions' || phone) && (
          <div className={`${s.row} ${s.spread}`} style={{ paddingTop: 12 }}>
            <Reset />
          </div>
        )}
      </div>
    </div>
  );
}
