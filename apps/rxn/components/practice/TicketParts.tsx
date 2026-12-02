'use client';

import { MARKET_SLIPPAGE } from '../../engine/market.ts';
import { BALANCED_TAKE_AFTER_S, FILL_WAYS, type FillWay, type WayPrice } from '../../engine/smart-order.ts';
import { useFormat, useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { bookOf, practiceGuardOf } from '@/lib/practice/engine';
import { setPracticeGuard, usePractice } from '@/lib/practice/store';
import type { PaperState } from '@/lib/practice/types';
import { DEFAULT_CAP_SHARE } from '@/lib/trading/algo/chase';
import { Info } from '../Info';
import s from './practice.module.css';

/**
 * The live ticket's rows, in Demo: the Guard with its switch — for the position held, or the next one — and the
 * smart order's «How it fills», Passive · Balanced · Urgent, each with its full price for this size on the book now (the
 * engine's `smartPrices`). The same words as the live ticket's; Demo's own account underneath.
 */

const bold = { b: (w: string) => <b>{w}</b> };

/** The Guard's row: where it stands for the position held, or that it guards the next one; one switch per market. */
export function GuardRow({ coin, state, px }: { coin: string; state: PaperState | null; px: (v: number | null) => string }) {
  const t = useT('practice');
  const off = usePractice((st) => st.guardOff[coin] === true);
  const at = state?.position ? practiceGuardOf(coin, state, bookOf(coin)?.instrument.lot) : null;
  const words = off ? (
    rich(t('guard.off'), bold)
  ) : at !== null ? (
    rich(t('guard.at', { price: px(at) }), bold)
  ) : (
    <>
      <b>{t('guard.level')}</b> <i aria-hidden="true">·</i> {t('ticket.guardNext')}
    </>
  );
  return (
    <div className={s.guardRow} data-testid="practice-guard-row">
      <span className={s.guardWords}>{words}</span>
      <Info label={t('guard.about')} align="end">
        {t('guard.line')}
      </Info>
      <button type="button" role="switch" aria-checked={!off} aria-label={off ? t('guard.turnOnLabel', { coin }) : t('guard.turnOffLabel', { coin })} className={s.switch} onClick={() => setPracticeGuard(coin, off)} data-testid="practice-guard-switch">
        <span className={s.knob} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Dollars rounded up to the cent: a price is never said smaller than it is. */
const usdUp = (v: number) => `$${(Math.ceil(v * 100 - 1e-9) / 100).toFixed(2)}`;

/** A way's full price on its button: «$0.77»; Balanced's range on this book, «$0.29–0.77». */
function waySum(price: WayPrice): string | null {
  if (!price.ok) return null;
  const a = usdUp(Math.min(price.low.allInUsd, price.high.allInUsd));
  const b = usdUp(Math.max(price.low.allInUsd, price.high.allInUsd));
  return a === b ? a : `${a}–${b.replace(/^\$/, '')}`;
}

/** «How it fills»: three buttons with their full price, one line under the one picked — how sure it is and RXN's fee. */
export function FillWays({ fill, prices, carries, onPick, urgentUsd }: { fill: FillWay; prices: readonly WayPrice[] | null; carries: (way: FillWay) => boolean; onPick: (way: FillWay) => void; /** Urgent's full price as Demo's paper account fills it — the line under the ticket's own figure. */ urgentUsd: number | null }) {
  const ts = useT('smart');
  const f = useFormat();
  const pct = (share: number) => f.percent(share, { maximumFractionDigits: 3 });
  const picked = prices?.find((p) => p.way === fill) ?? null;
  const fee = picked?.ok ? (Math.abs(picked.high.rxnUsd - picked.low.rxnUsd) < 1e-12 ? usdUp(picked.high.rxnUsd) : `≤ ${usdUp(Math.max(picked.low.rxnUsd, picked.high.rxnUsd))}`) : null;
  const line = !carries(fill)
    ? ts('noExits')
    : picked && !picked.ok
      ? picked.why === 'PAST_CAP'
        ? ts('pastCap', { cap: pct(DEFAULT_CAP_SHARE) })
        : picked.why === 'THIN'
          ? ts('thin')
          : null
      : picked?.ok && fee
        ? ts('line', { risk: ts(`risk.${picked.risk}`, { s: String(BALANCED_TAKE_AFTER_S) }), usd: fee })
        : null;
  return (
    <div className={s.ways} data-testid="practice-fill-ways">
      <div className={s.waysHead}>
        <span>{ts('label')}</span>
        <Info label={ts('about')} side="above" align="end" wide>
          {ts('aboutText', { s: String(BALANCED_TAKE_AFTER_S), cap: pct(DEFAULT_CAP_SHARE), slip: pct(MARKET_SLIPPAGE) })}
        </Info>
      </div>
      <div className={s.waysRow} role="radiogroup" aria-label={ts('label')}>
        {FILL_WAYS.map((way) => {
          const price = prices?.find((p) => p.way === way) ?? null;
          const sum = way === 'urgent' && urgentUsd !== null && price?.ok ? usdUp(urgentUsd) : price ? (waySum(price) ?? (price.ok ? null : price.why === 'PAST_CAP' ? ts('sum.pastCap') : price.why === 'THIN' ? ts('sum.thin') : null)) : null;
          return (
            <button key={way} type="button" role="radio" aria-checked={fill === way} className={s.way} disabled={!carries(way)} onClick={() => onPick(way)} data-testid={`practice-way-${way}`}>
              <b>{ts(way)}</b>
              {sum && <span>{sum}</span>}
            </button>
          );
        })}
      </div>
      {line && <p className={s.wayLine}>{line}</p>}
    </div>
  );
}

/** A way's full price as the line under the ticket says it, for Passive and Balanced: «≈ 1.4 bps · $0.06», a range for Balanced. */
export function wayLine(price: WayPrice | null): Readonly<{ bps: string; usd: string }> | null {
  if (!price?.ok) return null;
  const bps = (v: number) => `${v < 10 ? (Math.ceil(v * 10 - 1e-9) / 10).toFixed(1) : Math.ceil(v - 1e-9)}`;
  const range = (a: string, b: string) => (a === b ? a : `${a}–${b}`);
  const lo = Math.min(price.low.allInUsd, price.high.allInUsd);
  const hi = Math.max(price.low.allInUsd, price.high.allInUsd);
  return { bps: range(bps(Math.min(price.low.allInBps, price.high.allInBps)), bps(Math.max(price.low.allInBps, price.high.allInBps))), usd: range(usdUp(lo), usdUp(hi).replace(/^\$/, '')) };
}
