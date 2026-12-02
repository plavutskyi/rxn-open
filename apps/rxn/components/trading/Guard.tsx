'use client';

import { useState } from 'react';
import type { PerpPosition } from '../../engine/info.ts';
import { formatPrice } from '@/lib/market/hyperliquid';
import type { PerpMarket } from '@/lib/trading/account';
import { percent, typed, typing } from '@/lib/trading/form';
import { guardWanted } from '@/lib/trading/guards';
import { agentReady } from '@/lib/trading/key';
import { accountFor, useTrading } from '@/lib/trading/store';
import { GUARD, guardPlace, guardViews, type GuardProblem } from '@/lib/trading/tools/guard';
import type { OrderQuote } from '@/lib/trading/tools/quote';
import type { TradeT } from '@/lib/trading/words';
import { useT } from '@/i18n/client';
import { DraftOnChart } from '../chart/draft';
import { Info } from '../Info';
import { useTradeT } from './hooks';
import s from './trading.module.css';

/**
 * The Guard on the page: one switch per market, one line of where it stands beside the liquidation price —
 * «Guard · 2,106.30 · liq 2,069.75» — and the rest behind the «i». The ticket shows it for the position held, or for the
 * one the order would open; a position's row shows it with the margin that moves it. The line never says more than the
 * page can keep: with trading off in this browser nothing moves it, and it says so.
 */

const WAY = `${Math.round(GUARD.way * 100)}%`;
const ROOM = `${(GUARD.minRoom * 100).toFixed(1)}%`;

/** Why the Guard does not stand, in its line's words. */
const problemLine = (t: TradeT, problem: GuardProblem) => t(`guard.problem.${problem}`);

/** What the Guard is, in a few lines behind its «i» — and, for a position, how far before the liquidation it fires. */
function About({ now }: { now?: string | null }) {
  const t = useTradeT();
  return (
    <>
      {now && (
        <>
          {now}
          <br />
          <br />
        </>
      )}
      {t('guard.about.what', { way: WAY, room: ROOM })}
      <br />
      <br />
      {t('guard.about.how')}
    </>
  );
}

/** The switch: on or off for one market, remembered on this device. */
function Switch({ coin, on, disabled }: { coin: string; on: boolean; disabled?: boolean }) {
  const t = useTradeT();
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={t('guard.switch', { coin })} className={s.switch} disabled={disabled} onClick={() => void useTrading.getState().setGuard(coin, !on)}>
      <span className={s.knob} aria-hidden="true" />
    </button>
  );
}

/** «2,106.30 · liq 2,069.75», and how far before the liquidation that is — for the «i». */
function placeWords(t: TradeT, px: (v: number) => string, trigger: number, liquidation: number | null, side: 'long' | 'short') {
  if (liquidation === null) return { line: px(trigger), now: null };
  const before = (side === 'long' ? trigger - liquidation : liquidation - trigger) / liquidation;
  const at = { trigger: px(trigger), liquidation: px(liquidation) };
  if (before <= 0) return { line: t('guard.place.pastLine', at), now: t('guard.place.pastNow', at) };
  return { line: t('guard.place.line', at), now: t('guard.place.now', { ...at, before: percent(before) }) };
}

/** The Guard of one market as it stands for a held position — on Hyperliquid, moving, being placed, or why not. */
function useGuardLine(coin: string, market: Pick<PerpMarket, 'mark' | 'mid' | 'szDecimals'> | null, position: PerpPosition | null) {
  const t = useTradeT();
  const guards = useTrading((st) => st.guards);
  const orders = useTrading((st) => st.orders);
  const words = useTrading((st) => st.guardWords[coin]);
  const agent = useTrading((st) => st.agent);
  const agents = useTrading((st) => st.profile?.agents);
  const wanted = guardWanted(guards, coin);
  const kept = agentReady(agent, agents ?? []);
  const px = (v: number) => (market ? formatPrice(v, market.szDecimals) : String(v));
  const none = { wanted, kept, line: null as string | null, now: null as string | null };
  if (!position) return none;
  const view = guardViews({ accountValue: 0, withdrawable: 0, positions: [position], crossValue: null, crossMaintenance: null }, orders ?? [], () => market)[0];
  if (!view) return none;
  const standing = view.on && view.trigger !== null ? placeWords(t, px, view.trigger, view.liquidation, view.side) : null;
  const at = view.trigger !== null ? px(view.trigger) : '';
  const say = (line: string, now: string | null = standing?.now ?? null) => ({ wanted, kept, line, now });
  /* Trading off here: nothing places, moves or takes it off — said, never shown as kept. */
  if (!kept) return standing ? say(t('guard.line.notKept', { at })) : say(wanted ? t('guard.line.offUntil') : t('guard.line.off'));
  if (standing) {
    if (!wanted) return say(t('guard.line.turningOff'));
    if (words) return say(words);
    if (view.problem === 'INSIDE' && (view.beforeLiquidation ?? 1) > 0) return say(t('guard.line.inside', { at }));
    if (view.stale) return say(t('guard.line.moving', { at }));
    return say(standing.line);
  }
  if (!wanted) return say(t('guard.line.off'));
  return say(words ?? (view.problem ? problemLine(t, view.problem) : t('guard.line.placing')));
}

/**
 * In the ticket: the switch and where the Guard stands — for the position held, else where it would for this order; that
 * price stands on the chart too while the ticket does. A Guard already placed is the account's own level.
 */
export function TicketGuard({ coin, market, quote, side }: { coin: string; market: PerpMarket; quote: OrderQuote | null; side: 'long' | 'short' }) {
  const say = useTradeT();
  const tc = useT('chart');
  const account = useTrading((st) => st.account);
  const working = useTrading((st) => st.working[`guard:${coin}`] === true);
  const position = account?.positions.find((p) => p.coin === coin && p.size !== 0) ?? null;
  const held = useGuardLine(coin, market, position);
  let { line, now } = held;
  let would: number | null = null;
  if (!position) {
    if (!held.wanted) line = say('guard.line.off');
    else {
      const t = quote?.ticket;
      const place = t && t.opening > 0 ? guardPlace({ side, entry: t.entry, liquidation: t.liquidationPrice, mark: market.mark, mid: market.mid, szDecimals: market.szDecimals }) : null;
      if (place?.trigger != null) {
        ({ line, now } = placeWords(say, (v) => formatPrice(v, market.szDecimals), place.trigger, place.liquidation, side));
        would = place.trigger;
      } else line = problemLine(say, place?.problem ?? 'NO_POSITION');
    }
  }
  return (
    <div className={s.guard} data-testid="guard-line">
      <DraftOnChart id="ticket:guard" picture={would !== null ? { coin, practice: false, kind: 'ticket', ends: [], orders: [], marks: [{ id: 'guard', price: would, kind: 'guard', label: tc('draft.guard') }] } : null} />
      <span className={s.guardText}>
        <b>Guard</b> <i aria-hidden="true">·</i> {line}
      </span>
      <Info label={say('guard.about.label')} align="end" wide>
        <About now={now} />
      </Info>
      <Switch coin={coin} on={held.wanted} disabled={working || !held.kept} />
    </div>
  );
}

/** Margin in or out of an isolated position, typed in place: its liquidation moves, and the Guard with it. */
function MarginEditor({ position, onDone }: { position: PerpPosition; onDone: () => void }) {
  const t = useTradeT();
  const [usd, setUsd] = useState('');
  const moving = useTrading((st) => st.working[`margin:${position.coin}`] === true);
  /* A HIP-3 position's margin is its dex's: what is free there. */
  const free = useTrading((st) => accountFor(st.accounts, position.coin)?.withdrawable ?? null);
  const move = async (sign: 1 | -1) => {
    const value = typed(usd);
    if (value === null) return;
    const outcome = await useTrading.getState().margin(position.coin, sign * value);
    if (outcome?.ok) onDone();
  };
  return (
    <div className={s.inlineEdit}>
      <label className={s.field}>
        <span className={s.fieldLabel}>USDC</span>
        <input inputMode="decimal" autoComplete="off" value={usd} placeholder={free !== null ? t('guard.margin.free', { amount: free.toFixed(2) }) : undefined} onChange={(e) => setUsd(typing(e.target.value))} aria-label={t('guard.margin.label', { coin: position.coin })} />
      </label>
      <button type="button" className={s.close} disabled={moving || typed(usd) === null} onClick={() => void move(1)}>
        {t('guard.margin.add')}
      </button>
      <button type="button" className={s.close} disabled={moving || typed(usd) === null} onClick={() => void move(-1)}>
        {t('guard.margin.remove')}
      </button>
    </div>
  );
}

/** On a position's row: the Guard's line and switch; on an isolated position, its margin too. */
export function PositionGuard({ position, market }: { position: PerpPosition; market: Pick<PerpMarket, 'mark' | 'mid' | 'szDecimals'> | null }) {
  const t = useTradeT();
  const working = useTrading((st) => st.working[`guard:${position.coin}`] === true);
  const { wanted, kept, line, now } = useGuardLine(position.coin, market, position);
  const [editing, setEditing] = useState(false);
  const isolated = position.leverage?.type === 'isolated';
  return (
    <>
      <div className={s.exits} data-testid={`guard-${position.coin}`}>
        <span className={s.dim}>
          Guard {line}{' '}
          <Info label={t('guard.about.labelOn', { coin: position.coin })} wide>
            <About now={now} />
          </Info>
        </span>
        <span className={s.guardActs}>
          {isolated && kept && (
            <button type="button" className={s.textButton} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
              {editing ? t('positions.done') : t('guard.margin.button')}
            </button>
          )}
          <Switch coin={position.coin} on={wanted} disabled={working || !kept} />
        </span>
      </div>
      {editing && <MarginEditor position={position} onDone={() => setEditing(false)} />}
    </>
  );
}
