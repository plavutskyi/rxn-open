'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocale } from '@/i18n/client';
import { LOCALE_INFO } from '@/i18n/config';
import { figure } from '@/lib/bar/display';
import { useSettings } from '@/lib/bar/use-settings';
import { useMarket } from '@/lib/market/store';
import { formatPrice } from '@/lib/market/hyperliquid';
import { typed, typing } from '@/lib/trading/form';
import { dexOfCoin } from '../../engine/dexes.ts';
import type { PerpOrder, PerpPosition } from '../../engine/info.ts';
import { fillKey } from '../../engine/receipt.ts';
import type { TwapView } from '@/lib/trading/account';
import { liveMarket, useTrading } from '@/lib/trading/store';
import { guardViews, isGuardCloid } from '@/lib/trading/tools/guard';
import { guardWanted } from '@/lib/trading/guards';
import { agentReady } from '@/lib/trading/key';
import type { PerpMarket } from '@/lib/trading/account';
import { REDUCE_SHARES } from '@/lib/trading/algo/position';
import { FLIP_WAIT_MS, useAlgos } from '@/lib/trading/algo/store';
import { coinWord } from '@/lib/trading/words';
import { pnlAfterFees, pnlTone } from '@/lib/pnl';
import { holdingOf } from '@/lib/trading/holding';
import { useWallet } from '@/lib/wallet/store';
import { closedView, openView } from '@/lib/share/card';
import { isolatedMargin, leverageFor, loadNotes, marginFor } from '@/lib/share/leverage';
import { closedByFill, fromLiveFills, openTradeOf, tradesOf } from '@/lib/share/trades';
import { closedSide, historyRows } from '@/lib/trading/history';
import { DeviceRows } from '../pwa/DeviceRows';
import { ResultsButton } from '../share/ResultsButton';
import { ShareButton } from '../share/ShareButton';
import { ReceiptChip } from '../portfolio/Receipt';
import { useLiveReceipts } from './Journal';
import { useCloseAsk } from './close-ask';
import { Confirm } from './Confirm';
import { EventLine } from './Events';
import { PositionGuard } from './Guard';
import { PlaybookAfterDoor, PlaybookDoor } from './playbook-door';
import { takerRateOn, useTradeT } from './hooks';
import { planFlip } from './ticket/plan-gate';
import { PositionCoin } from '../position/PositionCoin';
import { AccountFacts, WalletList, usd } from './parts';
import { ExitsEditor, exitWord } from './ticket/exits';
import { guardChipOf, signedPercent, signedSum } from './positions-view';
import { DeskBotsTab, useLiveBotCount } from './DeskBotsTab';
import s from './trading.module.css';
import p from './positions.module.css';

/** A row's time in the page's language, in the viewer's own time zone; English keeps its day-before-month form. */
function useWhen() {
  const locale = useLocale();
  return useMemo(() => {
    const intl = locale === 'en' ? 'en-GB' : LOCALE_INFO[locale].intl;
    return {
      time: new Intl.DateTimeFormat(intl, { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      day: new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
      year: new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    };
  }, [locale]);
}

/** A size as a person reads it: no float tails (42.6 + 56.9 is 99.5, not 99.49999…). */
const plainSize = (size: number) => String(Number(size.toFixed(8)));

/** A sum with its sign in front, as PnL reads on every desk: «+$81.30», «−$12.00», «$0.00» — in the person's number format. */
const signed = (value: number | null) => signedSum(value, (v) => usd(v));

/** A percent with its sign, in the person's number format: «+15.03%», «−2,10%». */
const signedPct = (value: number) => figure(signedPercent(value));

/** How far the liquidation is, a percent in the person's number format: «11.0%». */
const awayPct = (away: number) => figure((away * 100).toFixed(1));

const tone = (value: number | null) => {
  const way = pnlTone(value);
  return way === null ? undefined : way === 'up' ? s.long : s.short;
};

/** A price in the market's own steps, or as Hyperliquid wrote it when the market is not on screen. */
function usePrice() {
  const known = useMarket((st) => st.known);
  return (coin: string, value: number | null) => (value === null ? '—' : known[coin] ? formatPrice(value, known[coin].szDecimals) : String(value));
}

/** Fields opened on a row come into sight: in a low band they would stand under its foot. */
const bringUp = (field: HTMLElement | null) => field?.scrollIntoView({ block: 'nearest' });

/** The three dots of «More»: the row's other ways, one tap. */
function Dots() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="3" cy="8" r="1.5" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="13" cy="8" r="1.5" />
    </svg>
  );
}

/** A pencil: the exits are changed here. */
function Pencil() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.5 2.5l3 3L6 13H3v-3z" />
    </svg>
  );
}

/** A shield: the Guard stands on this position. */
function Shield() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 1.8l5 2v4c0 3.1-2.1 5.4-5 6.4-2.9-1-5-3.3-5-6.4v-4z" />
    </svg>
  );
}

/**
 * A small window over the page (`showModal`): the keyboard and a screen reader stay inside, Escape and × close it. For a
 * position's TP and SL: its figures and the fields, nothing more.
 */
function SmallWindow({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const t = useTradeT();
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={box}
      className={`${s.dialog} ${p.window}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(event) => {
        /* One Escape closes this window: heard here, before the ticket's own TP/SL editor (on the document) takes it. */
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      {open && (
        <div className={p.windowBody}>
          <div className={p.windowHead}>
            <h2 id={titleId} className={p.windowTitle}>
              {title}
            </h2>
            <button type="button" className={p.x} aria-label={t('confirm.back')} onClick={onClose}>
              ×
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/**
 * The row's Guard: its state in a word, in colour — green only while its stop stands on
 * Hyperliquid where it should and this browser keeps it; amber while it waits, moves or is not kept; red where it cannot
 * protect. Read as the Guard's own line reads it (`Guard.tsx`): the switch, the RXN key, `guardViews`; a tap opens «⋯»,
 * where the line, its «i», the switch and the margin stand.
 */
function GuardChip({ position, market, onOpen }: { position: PerpPosition; market: Pick<PerpMarket, 'mark' | 'mid' | 'szDecimals'> | null; onOpen: () => void }) {
  const t = useTradeT();
  const guards = useTrading((st) => st.guards);
  const orders = useTrading((st) => st.orders);
  const words = useTrading((st) => st.guardWords[position.coin]);
  const agent = useTrading((st) => st.agent);
  const agents = useTrading((st) => st.profile?.agents);
  const price = usePrice();
  const view = guardViews({ accountValue: 0, withdrawable: 0, positions: [position], crossValue: null, crossMaintenance: null }, orders ?? [], () => market)[0] ?? null;
  const state = guardChipOf({ wanted: guardWanted(guards, position.coin), kept: agentReady(agent, agents ?? []), said: Boolean(words), view });
  const at = state.at !== null ? price(position.coin, state.at) : '';
  const liquidation = price(position.coin, view?.liquidation ?? position.liquidation);
  /* The fuller words behind a hover, from the Guard's own line; on a phone the same tap opens «⋯» with all of it. */
  const line =
    state.word === 'on'
      ? t('guard.place.line', { trigger: at, liquidation })
      : state.word === 'past'
        ? t('guard.place.pastLine', { trigger: at, liquidation })
        : state.word === 'said'
          ? (words ?? '')
          : state.word === 'notKept' || state.word === 'inside' || state.word === 'moving'
            ? t(`guard.line.${state.word}`, { at })
            : state.word === 'paused'
              ? t('guard.line.offUntil')
              : state.word === 'turningOff' || state.word === 'off' || state.word === 'placing'
                ? t(`guard.line.${state.word}`)
                : t(`guard.problem.${state.word === 'idle' ? 'NO_LIQUIDATION' : state.word === 'waiting' ? 'NO_PRICE' : view?.problem === 'NO_MARKET' ? 'NO_MARKET' : 'INSIDE'}`);
  const tone = state.tone === 'on' ? p.chipOn : state.tone === 'warn' ? p.chipWarn : state.tone === 'bad' ? p.chipBad : p.chipOff;
  return (
    <button type="button" className={`${p.guardChip} ${tone}`} data-guard={state.tone} data-guard-word={state.word} title={`Guard · ${line}`} aria-label={`${t(`positions.guardChip.${state.word}`)} · ${line}`} onClick={onOpen}>
      <Shield />
      {t(`positions.guardChip.${state.word}`)}
    </button>
  );
}

/**
 * A position's own tools, under «More»: cut it by a share, the stop to breakeven, turn it round, or flatten the
 * market. Turning round opens a position the other way — asked once in a dialog; the rest only reduce.
 */
function PositionTools({ position, share }: { position: PerpPosition; share: ReactNode }) {
  const t = useTradeT();
  const working = useTrading((st) => st.working);
  const busy = useTrading((st) => st.busy);
  const [flipping, setFlipping] = useState(false);
  const closing = useCloseAsk();
  const coin = position.coin;
  const blocked = busy === 'panic' || working[`close:${coin}`] === true;
  const long = position.size > 0;
  return (
    <div className={p.tools} data-testid="position-tools">
      {REDUCE_SHARES.map((part) => (
        <button key={part} type="button" className={p.tool} disabled={blocked} aria-label={t('positions.tools.closeShare', { percent: String(part * 100), coin })} onClick={() => closing.ask(coin, part)}>
          −{part * 100}%
        </button>
      ))}
      <button type="button" className={p.tool} disabled={blocked || working[`tpsl:${coin}`] === true} onClick={() => void useTrading.getState().breakeven(coin)}>
        {t('positions.tools.breakeven')}
      </button>
      <button type="button" className={p.tool} disabled={blocked || busy !== null} onClick={() => setFlipping(true)}>
        {t('positions.tools.flip')}
      </button>
      <button type="button" className={p.tool} disabled={blocked} onClick={() => void useAlgos.getState().flatten(coin)}>
        {t('positions.tools.flatten')}
      </button>
      {share}
      {closing.dialog}
      <Confirm
        open={flipping}
        title={t('positions.tools.flipTitle', { coin: coinWord(coin), side: long ? 'long' : 'short' })}
        act={t('positions.tools.flip')}
        busy={busy !== null}
        onClose={() => setFlipping(false)}
        onAct={() => {
          setFlipping(false);
          /* A chase there would keep buying into the turned position: it stops first. */
          void useAlgos
            .getState()
            .stopMarket(coin, FLIP_WAIT_MS)
            .then((clear) => {
              if (!clear) return useTrading.getState().tell(t('positions.chaseStoppingFlip'));
              /* The side it turns to opens a trade: the person's own rules first. */
              const flipped = planFlip(coin);
              if (flipped)
                void useTrading
                  .getState()
                  .flip(coin)
                  .then((outcome) => flipped(outcome?.ok === true));
            });
        }}
      >
        <p>{t('positions.tools.flipText', { size: String(Math.abs(position.size) * 2), coin: coinWord(coin), leverage: String(position.leverage?.value ?? '—') })}</p>
        <p className={s.dim}>{t('positions.tools.flipNote')}</p>
      </Confirm>
    </div>
  );
}

/** «Share» on an open position: its card at the mark of the moment, with what its fills already realised and paid. */
function SharePosition({ position }: { position: PerpPosition }) {
  const t = useTradeT();
  const make = () => {
    const mark = useMarket.getState().ctx[position.coin]?.markPx ?? null;
    if (mark === null || position.entry === null) return null;
    const { fills, owner } = useTrading.getState();
    const trade = openTradeOf(tradesOf(fromLiveFills(fills ?? [])), position.coin, position.size);
    const now = Date.now();
    // The lowest leverage the page saw over the whole trade: raising it before a tap never multiplies the percent.
    const notes = loadNotes();
    const leverage = trade && owner ? leverageFor(notes, owner, trade.coin, trade.side, trade.openedAt, now) : null;
    // The most margin it held, as the same trade's card will say once closed.
    const margin = Math.max(isolatedMargin(position) ?? 0, trade && owner ? (marginFor(notes, owner, trade.coin, trade.side, trade.openedAt, now) ?? 0) : 0);
    return openView({ coin: position.coin, size: position.size, entry: position.entry, leverage, margin, mark, at: now }, trade);
  };
  return <ShareButton make={make} word label={t('positions.share', { coin: coinWord(position.coin) })} />;
}

/** A column's head: its word, and what it counts behind a hover where the figure needs it. */
function Head({ children, title, end = false, className }: { children: ReactNode; title?: string; end?: boolean; className?: string }) {
  return (
    <th scope="col" title={title} className={[end ? p.end : '', className ?? ''].join(' ').trim() || undefined}>
      {children}
    </th>
  );
}

/**
 * The open positions as a desk's table: one row each — the market, size, value, entry, mark, PnL with
 * ROE, liquidation, margin, its TP and SL, Close — and «⋯» for the rest: the figures after fees and to liquidation,
 * funding, the tools, Share, and the Guard with its switch and margin. TP/SL opens a small window with the figures and
 * the fields. In a narrow block and on a phone each row is a card: PnL, three figures, TP/SL and Close.
 */
function PositionRows() {
  const t = useTradeT();
  const account = useTrading((st) => st.account);
  const orders = useTrading((st) => st.orders);
  const markets = useTrading((st) => st.markets);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const working = useTrading((st) => st.working);
  const ctx = useMarket((st) => st.ctx);
  const price = usePrice();
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const closer = useCloseAsk();
  /* A position closed on Hyperliquid — its TP, its SL, the Guard, another device — takes its TP/SL window and its «⋯» with
     it: the next position on that market does not open them again by itself. */
  const held = (account?.positions ?? []).map((x) => x.coin).join('|');
  useEffect(() => {
    const coins = held ? held.split('|') : [];
    if (editing !== null && !coins.includes(editing)) setEditing(null);
    if (open !== null && !coins.includes(open)) setOpen(null);
  }, [held, editing, open]);
  if (!account) return <p className={p.empty}>{t('positions.readingAccount')}</p>;
  if (account.positions.length === 0) return <p className={p.empty}>{t('positions.none')}</p>;
  const edited = editing ? account.positions.find((x) => x.coin === editing) ?? null : null;
  return (
    <>
      {closer.dialog}
      <table className={`${p.table} ${p.positionsTable}`} data-testid="positions-table">
        <thead>
          <tr>
            <Head>{t('positions.cols.market')}</Head>
            <Head>{t('positions.cols.size')}</Head>
            <Head title={t('positions.valueTitle')} className={p.value}>
              {t('positions.cols.value')}
            </Head>
            <Head>{t('positions.cols.entry')}</Head>
            <Head className={p.markCell}>{t('positions.cols.mark')}</Head>
            <Head title={t('positions.roeTitle')}>{t('positions.cols.pnl')}</Head>
            <Head>{t('positions.cols.liq')}</Head>
            <Head title={t('positions.marginTitle')}>{t('positions.cols.margin')}</Head>
            <Head>{t('positions.cols.tpsl')}</Head>
            <th scope="col" className={p.end}>
              <span className={p.hidden}>{t('positions.cols.actions')}</span>
            </th>
          </tr>
        </thead>
        {account.positions.map((x) => {
          const mark = ctx[x.coin]?.markPx ?? null;
          const listed = markets?.find((m) => m.coin === x.coin);
          const market = listed ? liveMarket(listed, ctx[x.coin]) : null;
          /* The row's figures at the mark now (`holding.ts`): the size, its value, the margin, PnL at the mark (`pnl.ts`) —
             the chart's entry line and the account count the same — and its ROE; Hyperliquid's own, read every few seconds,
             until a mark. After fees is its own figure, said so. */
          const h = holdingOf(x, mark);
          const from = x.exactEntry ?? x.entry;
          const after = mark !== null && from !== null ? pnlAfterFees(x.size, from, mark, takerRateOn(market, profile, config)) : null;
          const away = h.away;
          const tp = exitWord(orders, x, 'tp', price);
          const sl = exitWord(orders, x, 'sl', price);
          const set = tp !== '—' || sl !== '—';
          /* A close waits for nothing but its own market's close and the panic. */
          const closing = working[`close:${x.coin}`] === true;
          const blocked = closing || busy === 'panic';
          const long = x.size > 0;
          const shown = open === x.coin;
          const side = long ? p.sideLong : p.sideShort;
          return (
            <tbody key={x.coin} className={`${p.position} ${shown ? p.opened : ''}`} data-coin={x.coin}>
              <tr className={p.row}>
                <td className={`${p.market} ${side}`}>
                  <PositionCoin coin={x.coin} word={coinWord(x.coin)} label={t('positions.openChart', { coin: coinWord(x.coin) })} />
                  {dexOfCoin(x.coin) && <span className={s.dex}>{dexOfCoin(x.coin)}</span>}
                  <span className={`${p.sideWord} ${long ? s.long : s.short}`}>{t('positions.sideWord', { side: h.side })}</span>
                  {x.leverage && <span className={p.lev}>{t('positions.leverage', { leverage: String(x.leverage.value), mode: x.leverage.type === 'isolated' ? 'isolated' : 'cross' })}</span>}
                </td>
                <td className={`${p.size} ${long ? s.long : s.short}`} data-label={t('positions.cols.size')} data-size="">
                  {long ? '' : '−'}
                  {plainSize(h.size)} <span className={p.unit}>{coinWord(x.coin)}</span>
                </td>
                <td className={p.value} data-label={t('positions.cols.value')} data-value="">
                  {usd(h.value)}
                </td>
                <td className={p.entry} data-label={t('positions.cols.entry')}>
                  {price(x.coin, x.entry)}
                </td>
                <td className={p.markCell} data-label={t('positions.cols.mark')}>
                  {price(x.coin, h.mark)}
                </td>
                <td className={`${p.pnl} ${tone(h.pnl)}`} data-pnl="" title={after !== null ? t('positions.afterFees', { usd: usd(after) }) : undefined}>
                  <b>{signed(h.pnl)}</b>
                  {h.roe !== null && <span className={p.roe}>({signedPct(h.roe)})</span>}
                </td>
                <td className={p.liq} data-label={t('positions.cols.liq')} title={away !== null ? t('positions.away', { percent: awayPct(away) }) : undefined}>
                  {price(x.coin, x.liquidation)}
                </td>
                <td className={p.margin} data-label={t('positions.cols.margin')} data-margin="">
                  {usd(h.margin)}
                </td>
                <td className={p.tpsl}>
                  <button type="button" className={p.exitsButton} aria-haspopup="dialog" aria-label={set ? t('positions.exits.replaceOf', { coin: coinWord(x.coin), tp, sl }) : t('positions.exits.addOf', { coin: coinWord(x.coin) })} title={`${tp}${sl}`.includes('+') ? t('positions.exits.moreBeside') : undefined} onClick={() => setEditing(x.coin)}>
                    {set ? (
                      <span>
                        <span className={tp === '—' ? p.unset : s.long}>{tp}</span>
                        <span className={p.slash}>/</span>
                        <span className={sl === '—' ? p.unset : s.short}>{sl}</span>
                      </span>
                    ) : (
                      <span className={p.addExits}>{t('positions.exits.add')}</span>
                    )}
                    <Pencil />
                  </button>
                  <GuardChip position={x} market={market} onOpen={() => setOpen(x.coin)} />
                </td>
                <td className={`${p.actions} ${p.positionActions}`}>
                  <button type="button" className={p.more} data-act="more" aria-label={t('positions.moreFor', { coin: x.coin })} aria-expanded={shown} onClick={() => setOpen(shown ? null : x.coin)}>
                    <Dots />
                  </button>
                  {/* Close stays the rightmost, as it was and as on every desk, apart from «⋯»: a click where «More» stood never closes. */}
                  <button type="button" className={p.closeButton} data-act="close" aria-label={t('positions.closeOf', { coin: x.coin })} disabled={blocked} onClick={() => closer.ask(x.coin)}>
                    {closing ? t('positions.closing') : t('positions.close')}
                  </button>
                </td>
              </tr>
              {shown && (
                <tr className={p.detailsRow}>
                  <td colSpan={10}>
                    <div ref={bringUp} className={p.details}>
                      <dl className={p.facts}>
                        <div className={`${p.narrowOnly} ${p.middleToo}`}>
                          <dt>{t('positions.cols.value')}</dt>
                          <dd>{usd(h.value)}</dd>
                        </div>
                        <div className={`${p.narrowOnly} ${p.middleToo}`}>
                          <dt>{t('positions.cols.mark')}</dt>
                          <dd>{price(x.coin, h.mark)}</dd>
                        </div>
                        <div className={p.narrowOnly}>
                          <dt title={t('positions.marginTitle')}>{t('positions.cols.margin')}</dt>
                          <dd>{usd(h.margin)}</dd>
                        </div>
                        {after !== null && (
                          <div>
                            <dt title={t('positions.afterFeesTitle')}>{t('positions.afterFeesLabel')}</dt>
                            <dd className={tone(after)}>{signed(after)}</dd>
                          </div>
                        )}
                        {away !== null && (
                          <div>
                            <dt>{t('positions.toLiquidation')}</dt>
                            <dd>{awayPct(away)}%</dd>
                          </div>
                        )}
                        {x.fundingPaid !== null && (
                          <div>
                            <dt>{t('positions.funding')}</dt>
                            <dd className={tone(-x.fundingPaid)}>{signed(-x.fundingPaid)}</dd>
                          </div>
                        )}
                      </dl>
                      <PositionTools position={x} share={mark !== null && x.entry !== null ? <SharePosition position={x} /> : null} />
                      <div className={p.guard}>
                        <PositionGuard position={x} market={market} />
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              <tr className={p.eventRow}>
                <td colSpan={10}>{PlaybookDoor ? <PlaybookDoor position={x} market={market} away={away} /> : <EventLine coin={x.coin} leverage={x.leverage?.value ?? null} liquidationMove={away} compact />}</td>
              </tr>
            </tbody>
          );
        })}
      </table>
      <ExitsWindow position={edited} onClose={() => setEditing(null)} />
    </>
  );
}

/** TP and SL of a position in a small window: its entry, mark and liquidation, what stands now, and the fields. */
function ExitsWindow({ position, onClose }: { position: PerpPosition | null; onClose: () => void }) {
  const t = useTradeT();
  const orders = useTrading((st) => st.orders);
  const ctx = useMarket((st) => st.ctx);
  const price = usePrice();
  const x = position;
  const mark = x ? ctx[x.coin]?.markPx ?? null : null;
  const long = (x?.size ?? 0) > 0;
  return (
    <SmallWindow open={x !== null} title={x ? t('positions.exits.title', { coin: coinWord(x.coin), side: long ? 'long' : 'short' }) : ''} onClose={onClose}>
      {x && (
        <>
          <dl className={p.windowFacts}>
            <div>
              <dt>{t('positions.cols.entry')}</dt>
              <dd>{price(x.coin, x.entry)}</dd>
            </div>
            <div>
              <dt>{t('positions.cols.mark')}</dt>
              <dd>{price(x.coin, mark)}</dd>
            </div>
            <div>
              <dt>{t('positions.cols.liq')}</dt>
              <dd>{price(x.coin, x.liquidation)}</dd>
            </div>
          </dl>
          <p className={p.windowNow}>{t('positions.exits.line', { tp: exitWord(orders, x, 'tp', price), sl: exitWord(orders, x, 'sl', price) })}</p>
          <ExitsEditor position={x} onDone={onClose} />
        </>
      )}
    </SmallWindow>
  );
}

/** One open order as a row: market, kind, side, size, price — its price moved in place, or cancelled. */
function OrderRow({ order }: { order: PerpOrder }) {
  const t = useTradeT();
  const pending = useTrading((st) => st.pending[order.oid]);
  const price = usePrice();
  const [moving, setMoving] = useState(false);
  const [to, setTo] = useState('');
  const at = order.triggerPrice ?? order.limitPrice;
  /* The Guard moves itself; its × turns it off for the market. */
  const guard = isGuardCloid(order.cloid);
  const name = guard ? t('positions.order.guard') : t(`positions.order.type.${order.type}`);
  const movable = !guard && (order.type === 'limit' || (order.reduceOnly && order.triggerPrice !== null && order.type !== 'trailing'));
  const move = async () => {
    const value = typed(to);
    if (value === null) return;
    const outcome = await useTrading.getState().modify(order.coin, order.oid, value);
    if (outcome?.ok) setMoving(false);
  };
  const buy = order.side === 'buy';
  return (
    <tbody className={p.orderBody}>
      <tr className={p.row}>
        <td className={`${p.market} ${buy ? p.sideLong : p.sideShort}`}>
          <b>{coinWord(order.coin)}</b>
          {dexOfCoin(order.coin) && <span className={s.dex}>{dexOfCoin(order.coin)}</span>}
        </td>
        <td data-label={t('positions.cols.type')}>
          {guard ? (
            <span className={p.guardWord}>
              <Shield /> {name}
            </span>
          ) : (
            name
          )}
          {order.reduceOnly && !guard ? <span className={p.flag}>{t('positions.order.reduce')}</span> : null}
          {order.tif === 'Alo' ? <span className={p.flag}>{t('positions.order.postOnly')}</span> : null}
        </td>
        <td className={buy ? s.long : s.short} data-label={t('positions.cols.side')}>
          {buy ? t('positions.buy') : t('positions.sell')}
        </td>
        <td data-label={t('positions.cols.size')}>{order.size || '—'}</td>
        <td data-label={t('positions.cols.price')}>{price(order.coin, at)}</td>
        <td className={p.actions}>
          {movable && (
            <button type="button" className={p.tool} aria-expanded={moving} aria-label={t('positions.order.moveOf', { coin: order.coin, name })} disabled={pending !== undefined} onClick={() => setMoving((v) => !v)}>
              {t('positions.order.move')}
            </button>
          )}
          <button type="button" className={p.cancel} aria-label={guard ? t('positions.order.guardOff', { coin: order.coin }) : t('positions.order.cancelOf', { coin: order.coin, name })} disabled={pending === 'cancelling'} onClick={() => void useTrading.getState().cancel(order.coin, order.oid)}>
            {pending === 'cancelling' ? '…' : '×'}
          </button>
        </td>
      </tr>
      {moving && (
        <tr className={p.detailsRow}>
          <td colSpan={6}>
            <div className={p.moveRow}>
              <label className={s.field}>
                <span className={s.fieldLabel}>{t('positions.order.newPrice')}</span>
                <input inputMode="decimal" autoComplete="off" value={to} placeholder={String(at)} onChange={(e) => setTo(typing(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && void move()} aria-label={t('positions.order.newPriceFor', { coin: order.coin })} />
              </label>
              <button type="button" className={p.closeButton} disabled={typed(to) === null || pending !== undefined} onClick={() => void move()}>
                {pending === 'sent' ? t('positions.order.moving') : t('positions.order.move')}
              </button>
            </div>
          </td>
        </tr>
      )}
    </tbody>
  );
}

function OrderRows() {
  const t = useTradeT();
  const orders = useTrading((st) => st.orders);
  if (!orders) return <p className={p.empty}>{t('positions.readingOrders')}</p>;
  if (orders.length === 0) return <p className={p.empty}>{t('positions.noOrders')}</p>;
  return (
    <table className={`${p.table} ${p.ordersTable}`} data-testid="orders-table">
      <thead>
        <tr>
          <Head>{t('positions.cols.market')}</Head>
          <Head>{t('positions.cols.type')}</Head>
          <Head>{t('positions.cols.side')}</Head>
          <Head>{t('positions.cols.size')}</Head>
          <Head>{t('positions.cols.price')}</Head>
          <th scope="col" className={p.end}>
            <span className={p.hidden}>{t('positions.cols.actions')}</span>
          </th>
        </tr>
      </thead>
      {orders.map((o) => (
        <OrderRow key={o.oid} order={o} />
      ))}
    </table>
  );
}

/** Hyperliquid's TWAPs of the account: what ran, what runs, and «Stop» on a running one. */
function TwapRows() {
  const say = useTradeT();
  const twaps = useTrading((st) => st.twaps);
  if (!twaps) return <p className={p.empty}>{say('positions.readingTwaps')}</p>;
  const shown = twaps.slice(0, 10);
  if (shown.length === 0) return <p className={p.empty}>{say('positions.noTwaps')}</p>;
  return (
    <table className={`${p.table} ${p.twapTable}`} data-testid="twap-table">
      <thead>
        <tr>
          <Head>{say('positions.cols.market')}</Head>
          <Head>{say('positions.cols.side')}</Head>
          <Head>{say('positions.cols.filled')}</Head>
          <Head>{say('positions.cols.duration')}</Head>
          <Head>{say('positions.cols.status')}</Head>
          <th scope="col" className={p.end}>
            <span className={p.hidden}>{say('positions.cols.actions')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {shown.map((t: TwapView) => (
          <tr key={t.twapId ?? `${t.coin}:${t.startedAt}`} className={p.row}>
            <td className={`${p.market} ${t.side === 'long' ? p.sideLong : p.sideShort}`}>
              <b>{coinWord(t.coin)}</b>
              {dexOfCoin(t.coin) && <span className={s.dex}>{dexOfCoin(t.coin)}</span>}
              {t.reduceOnly ? <span className={p.flag}>{say('positions.order.reduce')}</span> : null}
            </td>
            <td className={t.side === 'long' ? s.long : s.short} data-label={say('positions.cols.side')}>
              {t.side === 'long' ? say('positions.buy') : say('positions.sell')}
            </td>
            <td data-label={say('positions.cols.filled')}>
              {t.executed} <span className={p.unit}>/ {t.size}</span>
            </td>
            <td data-label={say('positions.cols.duration')}>{say('positions.twap.minutes', { minutes: String(t.minutes) })}</td>
            <td data-label={say('positions.cols.status')} className={t.running ? s.long : s.dim}>
              {t.running ? say('positions.twap.running') : t.status}
            </td>
            <td className={p.actions}>
              {t.running && t.twapId !== null && (
                <button type="button" className={p.tool} aria-label={say('positions.twap.stopOf', { coin: t.coin })} onClick={() => t.twapId !== null && void useTrading.getState().stopTwap(t.coin, t.twapId)}>
                  {say('positions.twap.stop')}
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** When a row happened: the day too, once it is not today; the year too, once it is not this year. */
function when(time: number, f: ReturnType<typeof useWhen>): string {
  const day = new Date(time);
  const now = new Date();
  return day.toDateString() === now.toDateString() ? f.time.format(time) : day.getFullYear() === now.getFullYear() ? f.day.format(time) : f.year.format(time);
}

/**
 * History: one row per order (its partial fills added up, the price their average), newest first — each with
 * Hyperliquid's fee and RXN's, and, when the person did not close it, who did: «Closed by Guard» or «Liquidated».
 */
function HistoryRows() {
  const t = useTradeT();
  const formats = useWhen();
  const fills = useTrading((st) => st.fills);
  const owner = useTrading((st) => st.owner);
  const price = usePrice();
  const rows = useMemo(() => historyRows(fills ?? []), [fills]);
  /* The closed trades the fills hold whole, by the fill that closed each: «Share» stands on that fill's row. */
  const closed = useMemo(() => closedByFill(tradesOf(fromLiveFills(fills ?? []))), [fills]);
  /* Each order's receipt: what its ticket promised beside what filled — on the order's row, when it had a promise. */
  const receipts = useLiveReceipts();
  const byKey = useMemo(() => new Map((receipts ?? []).map((r) => [r.key, r])), [receipts]);
  if (!fills) return <p className={p.empty}>{t('positions.readingHistory')}</p>;
  if (rows.length === 0) return <p className={p.empty}>{t('positions.noTrades')}</p>;
  return (
    <table className={`${p.table} ${p.historyTable}`} data-testid="history-table">
      <thead>
        <tr>
          <Head>{t('positions.cols.time')}</Head>
          <Head>{t('positions.cols.market')}</Head>
          <Head>{t('positions.cols.side')}</Head>
          <Head>{t('positions.cols.size')}</Head>
          <Head>{t('positions.cols.price')}</Head>
          <Head>{t('positions.cols.fee')}</Head>
          <Head>{t('positions.cols.rxnFee')}</Head>
          <Head>{t('positions.cols.closedPnl')}</Head>
          <th scope="col" className={p.end}>
            <span className={p.hidden}>{t('positions.cols.actions')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, 30).map((r) => {
          const trade = r.parts.map((part) => closed.get(part.id)).find(Boolean);
          const side = closedSide(r);
          const receipt = byKey.get(fillKey(r.cloid, r.coin, r.orderId));
          const buy = r.side === 'buy';
          return (
            <tr key={r.parts[0].id} className={p.row}>
              <td className={`${p.time} ${buy ? p.sideLong : p.sideShort}`}>{when(r.time, formats)}</td>
              <td className={p.market}>
                <b>{coinWord(r.coin)}</b>
              </td>
              <td data-label={t('positions.cols.side')}>
                {r.mark === 'guard' ? (
                  <span className={s.markGuard} title={t('positions.history.marked', { coin: coinWord(r.coin), side, size: plainSize(r.size), price: price(r.coin, r.price) })}>
                    {t('positions.history.closedByGuard')}
                  </span>
                ) : r.mark === 'liquidation' ? (
                  <span className={s.markLiquidated} title={t('positions.history.marked', { coin: coinWord(r.coin), side, size: plainSize(r.size), price: price(r.coin, r.price) })}>
                    {t('positions.history.liquidated')}
                  </span>
                ) : (
                  <span className={buy ? s.long : s.short}>{buy ? t('positions.buy') : t('positions.sell')}</span>
                )}
              </td>
              <td data-label={t('positions.cols.size')}>
                {plainSize(r.size)}
                {r.parts.length > 1 && (
                  <details className={p.parts}>
                    <summary>{t('positions.history.avgOf', { count: r.parts.length })}</summary>
                    {r.parts.map((part) => t('positions.history.partAt', { size: plainSize(part.size), price: price(r.coin, part.price) })).join(' · ')}
                  </details>
                )}
              </td>
              <td data-label={t('positions.cols.price')}>{price(r.coin, r.price)}</td>
              <td data-label={t('positions.cols.fee')} className={p.fee}>
                {usd(r.fee, 4)}
              </td>
              <td data-label={t('positions.cols.rxnFee')} className={p.fee}>
                {usd(r.builderFee, 4)}
              </td>
              <td data-label={t('positions.cols.closedPnl')} className={tone(r.closedPnl)}>
                {r.closedPnl === 0 ? '—' : signed(r.closedPnl)}
              </td>
              <td className={p.actions}>
                {receipt?.promise && <ReceiptChip receipt={receipt} price={price} />}
                {trade && <ShareButton compact label={t('positions.history.share', { coin: coinWord(trade.coin), side: trade.side })} make={() => closedView(trade, owner ? { leverage: leverageFor(loadNotes(), owner, trade.coin, trade.side, trade.openedAt, trade.lastAt), margin: marginFor(loadNotes(), owner, trade.coin, trade.side, trade.openedAt, trade.lastAt) } : {})} />}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** How long «Hold to close all» asks the press to be held. */
const PANIC_HOLD_MS = 1_000;

/** «Panic»: one tap, one confirmation — every order cancelled, every position closed at the market, every TWAP stopped. */
function Panic() {
  const t = useTradeT();
  const account = useTrading((st) => st.account);
  const orders = useTrading((st) => st.orders);
  const twaps = useTrading((st) => st.twaps);
  const busy = useTrading((st) => st.busy);
  const agent = useTrading((st) => st.agent);
  const [asking, setAsking] = useState(false);
  const positions = account?.positions.length ?? 0;
  const open = orders?.length ?? 0;
  const running = twaps?.filter((t) => t.running).length ?? 0;
  const nothing = positions === 0 && open === 0 && running === 0;
  const parts = [positions ? t('positions.panic.close', { count: positions }) : null, open ? t('positions.panic.cancel', { count: open }) : null, running ? t('positions.panic.stop', { count: running }) : null].filter(Boolean);
  // The gear's «Hold to close all»: a press held for a second closes everything, with no dialog; let go sooner,
  // nothing happens. Off, one tap asks first.
  const hold = useSettings((st) => st.holdCloseAll);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const letGo = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const press = () => {
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      void useTrading.getState().panic();
    }, PANIC_HOLD_MS);
  };
  useEffect(() => letGo, []);
  return (
    <>
      <button
        type="button"
        className={`${p.panic} ${holding ? p.panicHolding : ''}`}
        style={{ ['--hold' as string]: `${PANIC_HOLD_MS}ms` }}
        data-flat={nothing && busy !== 'panic' ? '' : undefined}
        disabled={!agent || nothing || busy === 'panic'}
        title={hold ? t('positions.panic.holdTitle') : t('positions.panic.title')}
        onClick={hold ? undefined : () => setAsking(true)}
        onPointerDown={hold ? press : undefined}
        onPointerUp={hold ? letGo : undefined}
        onPointerLeave={hold ? letGo : undefined}
        onPointerCancel={hold ? letGo : undefined}
        onKeyDown={hold ? (event) => (event.key === 'Enter' || event.key === ' ') && !event.repeat && press() : undefined}
        onKeyUp={hold ? letGo : undefined}
      >
        {busy === 'panic' ? t('positions.closing') : holding ? t('positions.panic.holding') : t('positions.panic.button')}
      </button>
      <Confirm
        open={asking}
        title={t('positions.panic.title')}
        act={t('positions.panic.act')}
        danger
        busy={busy === 'panic'}
        onClose={() => setAsking(false)}
        onAct={() => {
          setAsking(false);
          void useTrading.getState().panic();
        }}
      >
        <p>{parts.length ? t('positions.panic.will', { actions: parts.join(', ') }) : t('positions.panic.flat')}</p>
        <p className={s.dim}>{t('positions.panic.note')}</p>
      </Confirm>
    </>
  );
}

const TABS = ['positions', 'orders', 'twap', 'bots', 'history'] as const;

type Tab = (typeof TABS)[number];

/** Before a wallet: the block keeps its table's shape — the same tabs and columns, one calm line. */
const GUEST_TABS = [
  ['positions', ['market', 'size', 'entry', 'mark', 'pnl', 'liq', 'margin', 'tpsl']],
  ['orders', ['market', 'type', 'side', 'size', 'price']],
  ['twap', ['market', 'side', 'filled', 'duration', 'status']],
  ['bots', ['market', 'type', 'side', 'size', 'status']],
  ['history', ['time', 'market', 'side', 'size', 'price', 'fee', 'rxnFee', 'closedPnl']],
] as const;

const GUEST_EMPTY = { positions: 'positions.none', orders: 'positions.noOrders', twap: 'positions.noTwaps', bots: 'positions.noBots', history: 'positions.noTrades' } as const;

function GuestTable({ first = 'positions' }: { first?: Tab }) {
  const t = useTradeT();
  const [tab, setTab] = useState<(typeof GUEST_TABS)[number][0]>(first);
  const panel = useId();
  const [, columns] = GUEST_TABS.find(([id]) => id === tab)!;
  return (
    <>
      <div className={s.tabsRow}>
        <div className={s.tabs} role="tablist" aria-label={t('positions.tabsLabel')}>
          {GUEST_TABS.map(([id]) => (
            <button key={id} type="button" role="tab" id={`${panel}-${id}`} aria-selected={tab === id} aria-controls={panel} className={s.tab} onClick={() => setTab(id)}>
              {t(`positions.tab.${id}`)}
            </button>
          ))}
        </div>
      </div>
      <div id={panel} role="tabpanel" aria-labelledby={`${panel}-${tab}`}>
        <div className={p.guestHead} style={{ ['--cols' as string]: columns.length }}>
          {columns.map((c) => (
            <span key={c}>{t(`positions.cols.${c}`)}</span>
          ))}
        </div>
        {/* The bar and the ticket ask for the wallet: the empty table only says it is empty (one Connect a screen). */}
        <p className={p.empty}>{t(GUEST_EMPTY[tab])}</p>
      </div>
    </>
  );
}

/**
 * Positions, orders, TWAPs and the history of the connected account, and «Panic»; on a phone's Account (`account`), the wallet
 * above them — connect, or the network, the account and the RXN key with «Turn off trading» and «Disconnect». `tab` — the
 * tab it opens on (the desk's Orders window opens on orders).
 */
export default function Positions({ account = false, tab: first = 'positions' }: { account?: boolean; tab?: Tab }) {
  const t = useTradeT();
  const status = useWallet((st) => st.status);
  const [tab, setTab] = useState<Tab>(first);
  const panel = useId();
  const coin = useMarket((st) => st.coin);
  const note = useTrading((st) => st.note);
  const orders = useTrading((st) => st.orders);
  const twaps = useTrading((st) => st.twaps);
  const positions = useTrading((st) => st.account?.positions.length ?? 0);
  const owner = useTrading((st) => st.owner);
  const connected = status === 'connected';
  /* The table's own word: a refusal, or what happened to another market's row, which the ticket on this market does not say. */
  const said = note && (account || !note.ok || (note.coin !== undefined && note.coin !== coin)) ? note : null;
  const running = twaps?.filter((x) => x.running).length ?? 0;
  const botCount = useLiveBotCount();
  const count = (id: Tab) => (id === 'positions' ? positions : id === 'orders' ? (orders?.length ?? 0) : id === 'twap' ? running : id === 'bots' ? botCount : 0);
  return (
    <div className={`${s.positions} ${p.band}`} data-testid="positions-band">
      {account && (
        <div className={s.accountTop}>
          {connected ? (
            <AccountFacts />
          ) : (
            <>
              <p className={s.popHead}>{t('positions.connectHead')}</p>
              <WalletList />
            </>
          )}
          <DeviceRows />
        </div>
      )}
      {!connected ? (
        !account && <GuestTable first={first} />
      ) : (
        <>
          <div className={s.tabsRow}>
            <div className={s.tabs} role="tablist" aria-label={t('positions.tabsLabel')}>
              {TABS.map((id) => (
                <button key={id} type="button" role="tab" id={`${panel}-${id}`} aria-selected={tab === id} aria-controls={panel} className={s.tab} onClick={() => setTab(id)}>
                  {t(`positions.tab.${id}`)}
                  {count(id) > 0 && <span className={s.count}>{count(id)}</span>}
                </button>
              ))}
            </div>
            {said && !account && (
              <p className={`${said.warn ? s.warn : said.ok ? s.good : s.bad} ${s.rowNote}`} role="status" title={said.text}>
                {said.text}
              </p>
            )}
            <div className={p.bandActions}>
              {/* The account's results over a period, as a card: beside History, where the fills are. */}
              {tab === 'history' && owner && <ResultsButton source={{ kind: 'live', address: owner }} />}
              <Panic />
            </div>
          </div>
          <div id={panel} role="tabpanel" aria-labelledby={`${panel}-${tab}`} className={p.panel}>
            {tab === 'positions' && PlaybookAfterDoor && <PlaybookAfterDoor />}
            {tab === 'positions' ? <PositionRows /> : tab === 'orders' ? <OrderRows /> : tab === 'twap' ? <TwapRows /> : tab === 'bots' ? <DeskBotsTab /> : <HistoryRows />}
          </div>
          {said && account && (
            <p className={`${said.ok ? s.good : s.bad} ${s.blockNote}`} role="status">
              {said.text}
            </p>
          )}
        </>
      )}
    </div>
  );
}
