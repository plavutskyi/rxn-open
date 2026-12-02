'use client';

import { useEffect, useId, useRef } from 'react';
import { BALANCED_TAKE_AFTER_S, FILL_WAYS, type FillWay, type WayPrice } from '../../../engine/smart-order.ts';
import { useFormat, useT } from '@/i18n/client';
import { chartFeed } from '@/lib/chart/feed';
import { SMART, TICKET } from '@/lib/docs';
import { wayCarries, type TopNow } from '@/lib/trading/fill-way';
import { useFillWay } from '@/lib/trading/fill-way-store';
import type { TicketForm } from '@/lib/trading/form';
import { bpsWord, usdUp } from '@/lib/trading/full-price';
import { Info } from '../../Info';
import s from '../trading.module.css';

/**
 * The smart order, behind `RXN_SMART`: on the Market tab, three ways to fill the same order — Passive, Balanced,
 * Urgent — one row of three buttons, each with its full price in dollars for this size on the book now, and one line
 * under the one picked: how sure it is to fill and RXN's fee. Basis points, the price it fills at and both fees of every
 * way stand behind the «i». The figures are the engine's (`engine/smart-order.ts`); this only says them. The pick is the
 * person's and stays on this device (`lib/trading/fill-way-store.ts`); the market order until one is made. Words:
 * `i18n/messages/*\/smart.ts`.
 */

type Px = (v: number | null) => string;

/**
 * The ticket's part of the smart order: the way picked (read from this device once the page is up, so the server's page
 * and the first one drawn here agree), the book's top as the socket gives it this moment — Passive is priced from it at
 * the press, not from the top the ticket last drew — and the words.
 */
export function useSmart(coin: string, on: boolean) {
  const fill = useFillWay((st) => st.way);
  useEffect(() => useFillWay.getState().load(), []);
  const top = useRef<TopNow | null>(null);
  useEffect(() => {
    top.current = null;
    if (!on) return;
    return chartFeed().holdBook(coin, 'full', (view) => {
      top.current = { bid: view.top?.bid?.price ?? view.book.bids[0]?.price ?? null, ask: view.top?.ask?.price ?? view.book.asks[0]?.price ?? null, at: Date.now() };
    });
  }, [coin, on]);
  return { fill, top, ts: useT('smart') };
}

/** Basis points as the ticket says them, rounded up — a range when the two ends differ: «4.7 bps», «1.5–6.5 bps». */
function bpsOf(say: (n: string) => string, low: number, high: number): string {
  const a = bpsWord(low, (n) => n);
  const b = bpsWord(high, (n) => n);
  return say(a === b ? a : `${a}–${b}`);
}

const spread = (low: number, high: number, word: (v: number) => string) => {
  const a = word(Math.min(low, high));
  const b = word(Math.max(low, high));
  return a === b ? a : `${a}–${b}`;
};

/**
 * A way's full price in a few words: «≈ 4.7 bps · $0.47»; for Balanced the range on this book, «1.5–6.5 bps ·
 * $0.08–$0.33». `bps` writes basis points in the language's own word (the ticket's `ticket.details.bps`).
 */
export function wayAllIn(bps: (n: string) => string, price: WayPrice): string | null {
  if (!price.ok) return null;
  const { low, high } = price;
  return `${low === high ? '≈ ' : ''}${bpsOf(bps, low.allInBps, high.allInBps)} · ${spread(low.allInUsd, high.allInUsd, usdUp)}`;
}

/** A fee as the line says it: the one figure, or «≤» the dearer one when the way may pay either. */
const fee = (low: number, high: number) => (Math.abs(high - low) < 1e-12 ? usdUp(high) : `≤ ${usdUp(Math.max(low, high))}`);

/** A way's full price in dollars on its button: «$0.77»; Balanced's range on this book, «$0.29–0.77», one dollar sign. */
export function waySum(price: WayPrice): string | null {
  if (!price.ok) return null;
  const a = usdUp(Math.min(price.low.allInUsd, price.high.allInUsd));
  const b = usdUp(Math.max(price.low.allInUsd, price.high.allInUsd));
  return a === b ? a : `${a}–${b.replace(/^\$/, '')}`;
}

/**
 * Behind the «i» of «How it fills»: each way's figures for this size — the full price in basis points, the price it fills
 * at, Hyperliquid's fee and RXN's — then what each way is.
 */
function WaysAbout({ prices, form, px }: { prices: readonly WayPrice[] | null; form: TicketForm; px: Px }) {
  const t = useT('trade');
  const ts = useT('smart');
  const f = useFormat();
  const pct = (share: number) => f.percent(share, { maximumFractionDigits: 3 });
  const bps = (n: string) => t('ticket.details.bps', { n });
  const cell = (id: FillWay, say: (price: Extract<WayPrice, { ok: true }>) => string) => {
    const price = prices?.find((p) => p.way === id) ?? null;
    return wayCarries(form, id) && price?.ok ? say(price) : '—';
  };
  const rows: readonly (readonly [string, (price: Extract<WayPrice, { ok: true }>) => string])[] = [
    /* In basis points: the dollars stand on the buttons. */
    [t('ticket.details.allIn'), (p) => bpsOf(bps, p.low.allInBps, p.high.allInBps)],
    [t('ticket.price'), (p) => (p.low === p.high ? px(p.low.price) : spread(p.low.price, p.high.price, (v) => px(v)))],
    [t('ticket.details.hyperliquidFee'), (p) => fee(p.low.hyperliquidUsd, p.high.hyperliquidUsd)],
    [t('ticket.details.rxnFee'), (p) => fee(p.low.rxnUsd, p.high.rxnUsd)],
  ];
  return (
    <span data-testid="fill-ways-about">
      {prices && (
        <span className={s.waysTable}>
          <span />
          {FILL_WAYS.map((id) => (
            <b key={id}>{ts(id)}</b>
          ))}
          {rows.map(([name, say]) => (
            <span key={name} className={s.waysTableRow}>
              <span>{name}</span>
              {FILL_WAYS.map((id) => (
                <span key={id}>{cell(id, say)}</span>
              ))}
            </span>
          ))}
        </span>
      )}
      <span className={s.noteFoot}>{ts('aboutText', { s: String(BALANCED_TAKE_AFTER_S), cap: pct(SMART.chaseCap), slip: pct(TICKET.marketSlippage) })}</span>
    </span>
  );
}

/**
 * «How it fills»: one row of three choices — each its name and its full price in dollars for this size — and under them one
 * line for the one picked: how sure it is to fill and RXN's fee, so the fee is named before the button. The rest behind the «i».
 */
export function FillWays({ prices, way, form, px }: { prices: readonly WayPrice[] | null; way: FillWay; form: TicketForm; px: Px }) {
  const ts = useT('smart');
  const f = useFormat();
  const name = useId();
  const head = `${name}-head`;
  const pct = (share: number) => f.percent(share, { maximumFractionDigits: 3 });
  /* A button's figure: the full price, a word why there is none, or nothing before a size. */
  const sumOf = (price: WayPrice | null) => {
    if (!price) return '';
    if (price.ok) return waySum(price) ?? '';
    if (price.why === 'THIN') return ts('sum.thin');
    if (price.why === 'PAST_CAP') return ts('sum.pastCap');
    if (price.why === 'NO_BOOK') return '…';
    return '—';
  };
  const picked = prices?.find((p) => p.way === way) ?? null;
  const fits = wayCarries(form, way);
  const risk = way === 'passive' ? ts('risk.mayNot') : way === 'balanced' ? ts('risk.after', { s: String(BALANCED_TAKE_AFTER_S) }) : ts('risk.now');
  /* The one line under the picked way: why it cannot carry the order, why there is no figure, or how sure it is and RXN's fee. */
  const line = !fits
    ? ts('noExits')
    : picked && !picked.ok && picked.why === 'THIN'
      ? ts('thin')
      : picked && !picked.ok && picked.why === 'PAST_CAP'
        ? ts('pastCap', { cap: pct(SMART.chaseCap) })
        : picked?.ok
          ? ts('line', { risk, usd: fee(picked.low.rxnUsd, picked.high.rxnUsd) })
          : risk;
  return (
    <div className={s.ways} data-testid="fill-ways">
      <div className={s.waysHead}>
        <span id={head}>{ts('label')}</span>
        <Info label={ts('about')} side="above" align="end" wide>
          <WaysAbout prices={prices} form={form} px={px} />
        </Info>
      </div>
      <div className={s.wayRow} role="radiogroup" aria-labelledby={head}>
        {FILL_WAYS.map((id) => {
          const price = prices?.find((p) => p.way === id) ?? null;
          return (
            <label key={id} className={`${s.way} ${way === id ? s.wayOn : ''}`} data-testid={`fill-way-${id}`} data-way={id}>
              <input type="radio" name={name} value={id} checked={way === id} onChange={() => useFillWay.getState().pick(id)} />
              <span className={s.wayName}>{ts(id)}</span>
              <b className={s.wayAll} data-testid={`fill-way-${id}-all-in`}>
                {wayCarries(form, id) ? sumOf(price) : ''}
              </b>
            </label>
          );
        })}
      </div>
      <p className={`${s.wayLine} ${fits ? '' : s.wayNo}`} data-testid="fill-way-risk">
        {line}
      </p>
    </div>
  );
}
