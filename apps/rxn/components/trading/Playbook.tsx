'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import type { T } from '@/i18n/t';
import { SOURCES, type MarketEvent, type SourceId } from '@/lib/calendar/events';
import { firedOf, mark as markWatch, parseCandles, PLAYBOOK, playbookFor, remember, spansOf, watchesOf, type KeyValue, type Playbook, type Standing, type Watch } from '@/lib/calendar/playbook';
import { classOf } from '@/lib/market/classes';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import type { TradeMarket } from '@/lib/trading/account';
import { FLIP_WAIT_MS, useAlgos } from '@/lib/trading/algo/store';
import { percent, typed, typing } from '@/lib/trading/form';
import { holdingOf } from '@/lib/trading/holding';
import { useTrading } from '@/lib/trading/store';
import { firstToFire, standingExits } from '@/lib/trading/tools/exits';
import { guardViews } from '@/lib/trading/tools/guard';
import { info } from '@/lib/trading/venue';
import { coinWord, say } from '@/lib/trading/words';
import { biggestMove, moveAgainst, positionRisk, reduceFee, reduceOffer, stopCheck, type Move, type MoveSpan, type Reduce, type Reduced } from '../../engine/playbook.ts';
import type { PerpPosition } from '../../engine/info.ts';
import { Info } from '../Info';
import { Confirm } from './Confirm';
import { EventLine, eventWords, useCalendarFormats, useNow } from './Events';
import { takerRateOn, useTradeT } from './hooks';
import { usd } from './parts';
import s from './playbook.module.css';

/**
 * A playbook on a HIP-3 position: before an event that can jump its price past a stop, one card — what comes
 * and when, with its source behind the «i»; what it means in this position's numbers (the move that liquidates it at its
 * leverage, where the Guard and the stop stand); that neither protects from a gap; and three actions, each an order shown
 * for Review first: «Reduce to N×» (reduce-only, the part from the engine), «Move stop» (only nearer), «Leave as is».
 * After it, the fact: how far the price jumped, and what closed the position at what price. The card itself never
 * sends anything; the numbers are the engine's (`engine/playbook.ts`); which event and when, the calendar's
 * (`lib/calendar/playbook.ts`). Without a card, the row keeps the calendar's own line.
 */

type PlaybookT = T<'playbook'>;

/** The device's storage, or null where the browser refuses it: the card works without its memory. */
function storage(): KeyValue | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** A signed share as the fact says it: «−6.1%», «+0.4%». */
const signed = (move: number) => `${move > 0 ? '+' : move < 0 ? '−' : ''}${percent(Math.abs(move))}`;

/** The Guard and the person's own stop on a position, as they stand now. */
function useStanding(position: PerpPosition, market: Pick<TradeMarket, 'mark' | 'mid' | 'szDecimals'> | null): Readonly<{ guard: Standing | null; stop: Standing | null }> {
  const orders = useTrading((st) => st.orders);
  return useMemo(() => {
    const view = market ? guardViews({ accountValue: 0, withdrawable: 0, positions: [position], crossValue: null, crossMaintenance: null }, orders ?? [], () => market)[0] : null;
    const guard = view?.on && view.trigger !== null && view.oid !== null ? { trigger: view.trigger, oid: view.oid } : null;
    const order = firstToFire(standingExits(orders ?? [], position.coin, position.size, 'sl'), position.size, 'sl');
    const stop = order && order.triggerPrice !== null ? { trigger: order.triggerPrice, oid: order.oid } : null;
    return { guard, stop };
  }, [orders, position, market]);
}

type Choice = Partial<Pick<Watch, 'kept' | 'done' | 'reduced'>>;

/** What the person chose on this page — «Leave as is», a cut, a fact closed — where the browser keeps no storage: for this visit. */
const CHOSEN = new Map<string, Choice>();

/** The memory of this account's cards on this device, read again when the card changes it; the person's choice as said. */
function useWatches(): readonly [readonly Watch[], (coin: string, key: string, change: Choice) => void, (coin: string, key: string) => Choice] {
  const owner = useTrading((st) => st.owner);
  const now = useNow();
  const [turn, setTurn] = useState(0);
  /* `turn` reads the memory again after a change. */
  const watches = useMemo(() => (owner && storage() ? watchesOf(storage()!, owner, now) : []), [owner, now, turn]);
  const change = (coin: string, key: string, to: Choice) => {
    const store = storage();
    const id = `${owner ?? ''}:${coin}:${key}`;
    CHOSEN.set(id, { ...CHOSEN.get(id), ...to });
    if (owner && store) markWatch(store, owner, coin, key, to, Date.now());
    setTurn((n) => n + 1);
  };
  const chosen = (coin: string, key: string): Choice => {
    const w = watches.find((x) => x.coin === coin && x.key === key);
    return { ...CHOSEN.get(`${owner ?? ''}:${coin}:${key}`), ...(w?.kept ? { kept: true } : {}), ...(w?.done ? { done: true } : {}), ...(w?.reduced ? { reduced: w.reduced } : {}) };
  };
  return [watches, change, chosen];
}

/** The candles around an event, read once per event on this page. */
const MOVES = new Map<string, Promise<Move | null>>();

const MINUTE = 60_000;

/**
 * A minute's candles near each end of each span: ten minutes up to its start, ten up to its end — a report's night is
 * two short reads, not a thousand candles.
 */
async function candlesFor(coin: string, spans: readonly MoveSpan[]) {
  const windows = spans.flatMap((x) => (x.to - x.from <= 30 * MINUTE ? [[x.from - 10 * MINUTE, x.to]] : [[x.from - 10 * MINUTE, x.from], [x.to - 10 * MINUTE, x.to]]));
  const reads = await Promise.all(windows.map(([startTime, endTime]) => info({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime, endTime } })));
  const candles = reads.map(parseCandles);
  return candles.some((c) => c === null) ? null : candles.flatMap((c) => c ?? []);
}

/** The move across the event: undefined while read, null when the candles do not reach both sides. */
function useMove(coin: string, spans: readonly MoveSpan[], ready: boolean): Move | null | undefined {
  const [found, setFound] = useState<{ key: string; move: Move | null } | null>(null);
  const key = `${coin}:${spans.map((x) => `${x.from}-${x.to}`).join(',')}`;
  useEffect(() => {
    if (!ready || spans.length === 0) return;
    let on = true;
    let read = MOVES.get(key);
    if (!read) {
      read = candlesFor(coin, spans)
        .then((candles) => (candles ? biggestMove(candles, spans) : null))
        .catch(() => {
          MOVES.delete(key);
          return null;
        });
      MOVES.set(key, read);
    }
    void read.then((move) => on && setFound({ key, move }));
    return () => {
      on = false;
    };
    /* `key` names the coin and the spans. */
  }, [key, ready]);
  /* Another event's move is never shown for this one while its own is read. */
  return ready && found?.key === key ? found.move : undefined;
}

/** Behind the «i»: RXN's advice, and where the date and the weekend's words come from. */
function About({ t, cap, sources }: { t: PlaybookT; cap: number; sources: readonly SourceId[] }) {
  return (
    <>
      {t('advice', { cap: String(cap) })}
      <br />
      <br />
      <span className={s.sources}>
        {rich(t('sources'), {
          sources: () =>
            sources.map((id, i) => (
              <span key={id}>
                {i > 0 ? ' · ' : ''}
                <a href={SOURCES[id].url} target="_blank" rel="noopener noreferrer">
                  {SOURCES[id].name}
                </a>
              </span>
            )),
        })}
      </span>
    </>
  );
}

/** The fact after an event: the jump across its moments and what closed the position. */
function Fact({ coin, side, kind, title, start, moments, guard, stop, withCoin, onDismiss }: { coin: string; side: 'long' | 'short'; kind: MarketEvent['kind']; title: string; start: number; moments: readonly number[]; guard: Standing | null; stop: Standing | null; withCoin: boolean; onDismiss: () => void }) {
  const t = useT('playbook');
  const fills = useTrading((st) => st.fills);
  const known = useMarket((st) => st.known[coin]);
  const now = useNow();
  const last = moments[moments.length - 1] ?? start;
  const measured = now >= last + PLAYBOOK.windowMs;
  const spans = useMemo(() => spansOf({ kind, start, moments }), [kind, start, moments]);
  const jump = useMove(coin, spans, measured);
  const px = (v: number) => (known ? formatPrice(v, known.szDecimals) : String(Number(v.toPrecision(6))));
  const fired = firedOf(fills ?? [], { coin, start, guard, stop }, now);
  const size = (v: number) => String(Number(v.toFixed(8)));
  const against = jump ? moveAgainst(side, jump) : false;
  const what = { kind: kind === 'earnings' || kind === 'closed' ? kind : 'other', title, coin: coinWord(coin) };
  return (
    <div className={`${s.card} ${s.quiet}`} data-testid={`playbook-fact-${coin}`}>
      <div className={s.head}>
        <span className={s.tag}>{t('name')}</span>
        <span className={s.title}>{withCoin ? t('afterOf', what) : t('after', what)}</span>
        <button type="button" className={s.dismiss} aria-label={t('dismissOf', { coin: coinWord(coin) })} title={t('dismiss')} onClick={onDismiss}>
          ×
        </button>
      </div>
      {measured &&
        (jump ? (
          <p className={s.line}>
            <span className={against ? s.bad : undefined}>{t('jump', { gap: Math.abs(jump.move) >= PLAYBOOK.gapMin ? 'yes' : 'no', span: kind === 'earnings' ? 'report' : 'window', move: signed(jump.move), from: px(jump.before), to: px(jump.after) })}</span>
          </p>
        ) : jump === null ? (
          <p className={s.line}>{t('jumpUnknown')}</p>
        ) : null)}
      <p className={s.truth}>
        {fired
          ? t(`fired.${fired.by}`, { size: size(fired.size), coin: coinWord(coin), price: px(fired.price), trigger: fired.trigger !== null ? 'yes' : 'no', at: fired.trigger !== null ? px(fired.trigger) : '' })
          : t('fired.none')}
      </p>
    </div>
  );
}

/** «Reduce to N×»: the engine's part, shown for Review; reduce-only, a chase on the market stopped first. */
function ReduceReview({ coin, cap, reduce, margin, fee, open, onClose, onSent }: { coin: string; cap: number; reduce: Reduce; margin: number; fee: number; open: boolean; onClose: () => void; onSent: () => void }) {
  const t = useT('playbook');
  const busy = useTrading((st) => st.busy);
  const working = useTrading((st) => st.working[`close:${coin}`] === true);
  const go = async () => {
    onClose();
    /* A chase on the market would buy the part back: it stops first, as a close from the row does. */
    if (await useAlgos.getState().stopMarket(coin, FLIP_WAIT_MS)) {
      onSent();
      void useTrading.getState().close(coin, reduce.share);
    } else useTrading.getState().tell(say('positions.chaseStoppingClose'));
  };
  const leverage = Number(reduce.leverageAfter.toFixed(2));
  return (
    <Confirm open={open} title={t('reduceReview.title', { coin: coinWord(coin), cap: String(cap) })} act={t('reduceReview.act')} busy={busy !== null || working} onAct={() => void go()} onClose={onClose}>
      <p>{t('reduceReview.what', { size: reduce.closeSize, coin: coinWord(coin) })}</p>
      <p className={s.line}>
        {reduce.whole
          ? t('reduceReview.whole', { fee: usd(fee) })
          : t('reduceReview.left', { size: String(reduce.leftSize), coin: coinWord(coin), value: usd(reduce.leftValue), leverage: String(leverage), margin: usd(margin), fee: usd(fee) })}
      </p>
    </Confirm>
  );
}

/** «Move stop»: a price typed, checked by the engine — only nearer — and what the position makes or loses there. */
function StopReview({ position, market, stop, exitRate, open, onClose }: { position: PerpPosition; market: Pick<TradeMarket, 'mark' | 'mid' | 'szDecimals'>; stop: Standing | null; exitRate: number; open: boolean; onClose: () => void }) {
  const t = useT('playbook');
  const busy = useTrading((st) => st.busy);
  const working = useTrading((st) => st.working[`tpsl:${position.coin}`] === true);
  const [price, setPrice] = useState('');
  useEffect(() => {
    if (open) setPrice('');
  }, [open]);
  const px = (v: number) => formatPrice(v, market.szDecimals);
  const side = position.size > 0 ? 'long' : 'short';
  const check = stopCheck({ side, size: Math.abs(position.size), entry: position.entry, prices: [market.mark, market.mid], liquidation: position.liquidation, current: stop?.trigger ?? null, stop: typed(price), exitRate });
  const at = check.problem === 'LOOSER' ? px(stop!.trigger) : check.problem === 'PAST_LIQUIDATION' && position.liquidation ? px(position.liquidation) : '';
  const go = () => {
    const value = typed(price);
    if (value === null || check.problem) return;
    /* Checked again on the orders of this moment: another tab or an agent may have moved the stop since the dialog opened. */
    const now = firstToFire(standingExits(useTrading.getState().orders ?? [], position.coin, position.size, 'sl'), position.size, 'sl');
    const again = stopCheck({ side, size: Math.abs(position.size), entry: position.entry, prices: [market.mark, market.mid], liquidation: position.liquidation, current: now?.triggerPrice ?? null, stop: value, exitRate });
    if (again.problem) return useTrading.getState().tell(t(`stopReview.problem.${again.problem}`, { at: now?.triggerPrice != null ? px(now.triggerPrice) : '' }));
    onClose();
    void useTrading.getState().positionTpsl(position.coin, null, value);
  };
  return (
    <Confirm open={open} title={t('stopReview.title', { coin: coinWord(position.coin) })} act={t('stopReview.act')} busy={busy !== null || working || check.problem !== null} onAct={go} onClose={onClose}>
      <label className={s.field}>
        <span>{t('stopReview.field')}</span>
        <input inputMode="decimal" autoComplete="off" value={price} placeholder={stop ? px(stop.trigger) : undefined} onChange={(e) => setPrice(typing(e.target.value))} aria-label={t('stopReview.field')} data-testid="playbook-stop-price" />
      </label>
      {check.problem ? (
        <p className={price ? s.bad : s.line}>{t(`stopReview.problem.${check.problem}`, { at })}</p>
      ) : (
        <p>
          {t('stopReview.fires', { move: percent(check.move ?? 0), result: check.result === null ? '—' : `${check.result > 0 ? '+' : ''}${usd(check.result)}` })}
        </p>
      )}
      <p className={s.line}>{t('stopReview.note')}</p>
    </Confirm>
  );
}

/** The card before and during an event: what comes, this position's numbers, the truth about a gap, three actions. */
function Card({ card, position, market, reduced, kept, onChange }: { card: Playbook; position: PerpPosition; market: TradeMarket | null; reduced: Reduced | null; kept: boolean; onChange: (change: Choice) => void }) {
  const t = useT('playbook');
  const tt = useTradeT();
  const f = useCalendarFormats();
  const now = useNow();
  const owner = useTrading((st) => st.owner);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const ctx = useMarket((st) => st.ctx[position.coin]);
  const { guard, stop } = useStanding(position, market);
  const [asking, setAsking] = useState<'reduce' | 'stop' | null>(null);
  const coin = position.coin;
  const h = holdingOf(position, ctx?.markPx ?? market?.mark ?? null);
  const risk = h.mark !== null ? positionRisk({ side: h.side, size: h.size, mark: h.mark, liquidation: h.liquidation, backing: h.margin, guard: guard?.trigger ?? null, stop: stop?.trigger ?? null }) : null;
  /* The value and the margin of this moment, always: every leverage the card says is this one. */
  const offer = h.mark !== null ? reduceOffer({ size: h.size, mark: h.mark, backing: h.margin, cap: card.cap, szDecimals: market?.szDecimals ?? null, entry: h.entry, reduced }) : null;
  const exposure = offer?.leverage ?? null;
  const reduce = offer?.reduce ?? null;
  const rate = takerRateOn(market, profile, config);
  const px = (v: number) => (market ? formatPrice(v, market.szDecimals) : String(v));
  /* Without a margin to count on, the leverage the position holds on Hyperliquid. */
  const leverage = exposure ?? position.leverage?.value ?? null;

  /* Where the Guard and the stop stand now, remembered for the fact after the event — the position may be gone by then. */
  const remembered = JSON.stringify({ guard, stop, size: h.size, side: h.side });
  useEffect(() => {
    const store = storage();
    if (!owner || !store) return;
    remember(store, owner, { coin, key: card.key, kind: card.event.kind, title: card.event.title, start: card.start, moments: card.moments, side: h.side, size: h.size, guard, stop }, Date.now());
    /* `remembered` holds what changes. */
  }, [owner, coin, card.key, remembered]);

  const sources: SourceId[] = [card.event.source, ...(card.internal ? (['xyz'] as const) : [])];
  const numbers: ReactNode[] = [];
  if (risk) {
    numbers.push(<span key="liq">{risk.liquidationMove !== null && leverage !== null ? t('liquidates', { leverage: String(leverage), move: percent(risk.liquidationMove) }) : t('noLiquidation')}</span>);
    numbers.push(<span key="guard">{guard && risk.guardMove !== null ? t('guard', { price: px(guard.trigger), move: percent(risk.guardMove) }) : t('guardOff')}</span>);
    if (stop && risk.stopMove !== null) numbers.push(<span key="stop">{t('stop', { price: px(stop.trigger), move: percent(risk.stopMove) })}</span>);
  }
  return (
    <div className={`${s.card} ${kept ? s.quiet : ''}`} data-testid={`playbook-${coin}`} data-phase={card.phase}>
      <div className={s.head}>
        <span className={s.tag}>{t('name')}</span>
        <span className={s.title}>{t('head', { event: eventWords(tt, f, card.event, now) })}</span>
        <Info label={t('about')} align="end" wide>
          <About t={t} cap={card.cap} sources={sources} />
        </Info>
      </div>
      {numbers.length > 0 && <p className={s.numbers}>{numbers}</p>}
      <p className={s.truth}>{t('gap')}</p>
      {kept ? (
        <div className={s.head}>
          <span className={s.line}>{t('kept')}</span>
          <button type="button" className={s.link} onClick={() => onChange({ kept: false })}>
            {t('change')}
          </button>
        </div>
      ) : (
        <>
          {card.internal && <p className={s.line}>{t('internal', { from: f.when.format(card.internal.from), until: f.when.format(card.internal.until), coin: coinWord(coin) })}</p>}
          {exposure !== null && exposure <= card.cap && <p className={s.line}>{t('within', { leverage: String(exposure), cap: String(card.cap) })}</p>}
          {exposure !== null && offer?.reduced && <p className={s.line}>{t('reduced', { leverage: String(exposure) })}</p>}
          <div className={s.actions}>
            {reduce && (
              <button type="button" className={s.primary} disabled={busy !== null} onClick={() => setAsking('reduce')}>
                {t('reduce', { cap: String(card.cap) })}
              </button>
            )}
            <button type="button" className={s.action} disabled={busy !== null || !market} onClick={() => setAsking('stop')}>
              {stop ? t('moveStop') : t('addStop')}
            </button>
            <button type="button" className={s.action} onClick={() => onChange({ kept: true })}>
              {t('keep')}
            </button>
          </div>
        </>
      )}
      {reduce && h.mark !== null && h.margin !== null && <ReduceReview coin={coin} cap={card.cap} reduce={reduce} margin={h.margin} fee={reduceFee(reduce, h.mark, rate)} open={asking === 'reduce'} onClose={() => setAsking(null)} onSent={() => offer?.memo && onChange({ reduced: offer.memo })} />}
      {market && <StopReview position={position} market={{ ...market, mark: h.mark ?? market.mark }} stop={stop} exitRate={rate} open={asking === 'stop'} onClose={() => setAsking(null)} />}
    </div>
  );
}

/**
 * On a position's row: its playbook when an event with a source is near, under way or just past — else the calendar's
 * own line, as without the flag.
 */
export function PlaybookCard({ position, market, away }: { position: PerpPosition; market: TradeMarket | null; away: number | null }) {
  const notes = useMarket((st) => st.notes);
  const now = useNow();
  const [watches, change, chosen] = useWatches();
  const cls = classOf(position.coin, notes);
  const card = useMemo(() => playbookFor({ coin: position.coin, cls, now }), [position.coin, cls, now]);
  const watch = card ? (watches.find((w) => w.coin === position.coin && w.key === card.key) ?? null) : null;
  const choice = card ? chosen(position.coin, card.key) : {};
  if (!card || choice.done) return <EventLine coin={position.coin} leverage={position.leverage?.value ?? null} liquidationMove={away} compact />;
  if (card.phase === 'after') {
    return (
      <Fact
        coin={position.coin}
        side={position.size > 0 ? 'long' : 'short'}
        kind={card.event.kind}
        title={card.event.title}
        start={card.start}
        moments={card.moments}
        guard={watch?.guard ?? null}
        stop={watch?.stop ?? null}
        withCoin={false}
        onDismiss={() => change(position.coin, card.key, { done: true })}
      />
    );
  }
  return <Card card={card} position={position} market={market} reduced={choice.reduced ?? null} kept={choice.kept === true} onChange={(to) => change(position.coin, card.key, to)} />;
}

/**
 * Above the open positions: the facts of the positions an event closed — the Guard, the stop, a liquidation — that this
 * device's card saw before it, once the event is over. A position closed before its event is not one of them.
 */
export function PlaybookAfter() {
  const positions = useTrading((st) => st.account?.positions);
  const fills = useTrading((st) => st.fills);
  const now = useNow();
  const [watches, change, chosen] = useWatches();
  const held = new Set((positions ?? []).filter((p) => p.size !== 0).map((p) => p.coin));
  /* Once the event is over — its last moment and the window after it — so «after the reopen» is never said before it. */
  const over = (w: Watch) => now >= (w.moments[w.moments.length - 1] ?? w.start) + PLAYBOOK.windowMs;
  const shown = watches.filter((w) => !chosen(w.coin, w.key).done && !held.has(w.coin) && over(w) && firedOf(fills ?? [], w, now) !== null);
  if (!positions || shown.length === 0) return null;
  return (
    <div className={s.facts} data-testid="playbook-facts">
      {shown.map((w) => (
        <Fact key={`${w.coin}:${w.key}`} coin={w.coin} side={w.side} kind={w.kind} title={w.title} start={w.start} moments={w.moments} guard={w.guard} stop={w.stop} withCoin onDismiss={() => change(w.coin, w.key, { done: true })} />
      ))}
    </div>
  );
}
