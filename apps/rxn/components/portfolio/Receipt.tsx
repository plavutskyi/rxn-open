'use client';

import { useState, type ReactNode } from 'react';
import type { Receipt, ReceiptCause, ReceiptCost } from '../../engine/receipt.ts';
import { useFormat, useT } from '@/i18n/client';
import { coinWord } from '@/lib/portfolio/view';
import { Info } from '../Info';
import s from './receipt.module.css';

/**
 * The trade receipt: what the ticket promised before the press beside what filled — price, slippage, fees, the
 * all-in — the difference, and where it came from, in the engine's numbers (`engine/receipt.ts`). An order with no promise
 * says why and shows its fills alone. One card everywhere: in the terminal's Journal, beside a line of the history (behind
 * its «i»), on rxn.gg/portfolio's Journal. Spans only, so it stands inside a note, a summary or a list alike.
 */

export type PriceOf = (coin: string, value: number) => string;

const STEP = 20;

/**
 * Basis points as said: one decimal in the reader's own figures, rounded up — the figure said is never the smaller one;
 * what is not none never «0.0».
 */
const bpsFigure = (bps: number, number: (n: number, o?: Intl.NumberFormatOptions) => string, sign = false): string => {
  const up = Math.ceil(Math.abs(bps) * 10 - 1e-9) / 10;
  const abs = bps !== 0 && up === 0 ? 0.1 : up;
  return `${sign ? (bps > 0 ? '+' : bps < 0 ? '−' : '') : ''}${number(abs, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
};

function useWords() {
  const t = useT('receipt');
  const f = useFormat();
  /* To the cent; under a cent its tenths and hundredths, so a fee on a $10 order is not «$0.00». */
  const usd = (value: number, sign = false) => {
    const small = Math.abs(value) < 0.01 && value !== 0;
    const text = f.usd(Math.abs(value), { minimumFractionDigits: 2, maximumFractionDigits: small ? 4 : 2 });
    return `${sign ? (value > 0 ? '+' : value < 0 ? '−' : '') : value < 0 ? '−' : ''}${text}`;
  };
  const bps = (value: number, sign = false) => t('bps', { n: bpsFigure(value, f.number, sign) });
  const size = (coins: number, coin: string) => `${Number(coins.toPrecision(8))} ${coinWord(coin)}`;
  return { t, f, usd, bps, size };
}

/** The verdict of a receipt, short, and its tone: dearer than promised in the short's colour, cheaper in the long's. */
export function useVerdict(): (r: Receipt) => Readonly<{ word: string; tone: 'up' | 'down' | 'dim' }> {
  const { t, bps } = useWords();
  return (r) => {
    if (!r.promise) return { word: t(`by.${r.by ?? 'none'}`), tone: 'dim' };
    if (r.state === 'waiting' || r.state === 'nothing' || r.state === 'gone' || r.state === 'unanswered') return { word: t(r.state), tone: 'dim' };
    /* Moved by the person after the press: its price is not the ticket's, so no verdict on it. */
    if (r.promise.moved) return { word: t('moved'), tone: 'dim' };
    if (!r.diff || r.causes.some((c) => c.kind === 'same')) return { word: t('same'), tone: 'dim' };
    return r.diff.usd > 0 ? { word: t('dearer', { bps: bps(r.diff.bps) }), tone: 'down' } : { word: t('cheaper', { bps: bps(r.diff.bps) }), tone: 'up' };
  };
}

const TONE = { up: s.up, down: s.down, dim: s.dim } as const;

function Row({ name, ticket, came, strong = false }: { name: string; ticket: ReactNode; came: ReactNode; strong?: boolean }) {
  return (
    <span className={`${s.row} ${strong ? s.strong : ''}`} role="row">
      <span role="rowheader">{name}</span>
      <span role="cell">{ticket}</span>
      <span role="cell">{came}</span>
    </span>
  );
}

/**
 * One receipt whole: the two columns, where the difference came from, the fills it adds up to. `run` — an algorithm's
 * order: its run in the algorithm journal, opened by `onRun`; where the Journal is not at hand, none.
 */
export function ReceiptCard({ receipt: r, price, run = null, onRun }: { receipt: Receipt; price: PriceOf; run?: string | null; onRun?: (runId: string) => void }) {
  const { t, usd, bps, size } = useWords();
  const p = r.promise;
  const dash = '—';
  const fees = (c: ReceiptCost | null) => (c ? usd(c.exchangeUsd + c.rxnUsd) : dash);
  const allIn = (c: ReceiptCost | null) => (c && c.allInUsd !== null && c.allInBps !== null ? t('allInLine', { usd: usd(c.allInUsd), bps: bps(c.allInBps) }) : dash);
  const cause = (c: ReceiptCause): string => {
    switch (c.kind) {
      case 'same':
        return t('causes.same');
      case 'unpriced':
        return t('causes.unpriced');
      case 'moved':
        return t('causes.moved');
      case 'partial':
        return t('causes.partial', { filled: size(c.filled, r.coin), of: size(c.of, r.coin), rests: p?.rests ? 'yes' : 'no' });
      case 'book':
        return t(c.usd > 0 ? 'causes.bookDearer' : 'causes.bookCheaper', { usd: usd(c.usd, true), bps: bps(c.bps, true) });
      default:
        return t(`causes.${c.kind}`, { usd: usd(c.usd, true) });
    }
  };
  return (
    <span className={s.card} data-testid="receipt">
      {p ? (
        <span className={s.grid} role="table" aria-label={t('title')}>
          <span className={`${s.row} ${s.head}`} role="row">
            <span role="columnheader" />
            <span role="columnheader">{t('promised')}</span>
            <span role="columnheader">{t('came')}</span>
          </span>
          <Row name={t('size')} ticket={size(p.coins, r.coin)} came={r.fact ? size(r.fact.coins, r.coin) : dash} />
          <Row name={t('price')} ticket={p.average !== null ? price(r.coin, p.average) : dash} came={r.fact ? price(r.coin, r.fact.average) : dash} />
          <Row name={t('slippage')} ticket={r.promised?.slippageUsd != null ? usd(r.promised.slippageUsd) : dash} came={r.came?.slippageUsd != null ? usd(r.came.slippageUsd) : dash} />
          <Row name={t('fees')} ticket={fees(r.promised)} came={r.fact ? fees(r.came) : dash} />
          <Row name={t('allIn')} ticket={allIn(r.promised)} came={allIn(r.came)} strong />
        </span>
      ) : (
        <span className={s.line}>
          {t(`byLine.${r.by ?? 'none'}`)}
          {r.by === 'algo' && run && onRun && (
            <>
              {' '}
              <button type="button" className={s.toRun} onClick={() => onRun(run)} data-testid="receipt-run">
                {t('openRun')}
              </button>
            </>
          )}
        </span>
      )}
      {p && r.state === 'waiting' && <span className={s.line}>{t('waitingLine')}</span>}
      {p && r.state === 'nothing' && <span className={s.line}>{t('nothingLine')}</span>}
      {p && r.state === 'gone' && <span className={s.line}>{t('goneLine')}</span>}
      {p && r.state === 'unanswered' && <span className={s.line}>{t('unansweredLine')}</span>}
      {r.causes.length > 0 && (
        <span className={s.why}>
          <span className={s.whyHead}>{t('why')}</span>
          {r.causes.map((c) => (
            <span key={c.kind} className={s.cause}>
              {cause(c)}
            </span>
          ))}
        </span>
      )}
      {r.fact && (
        <span className={s.foot}>
          {!p && <span>{`${size(r.fact.coins, r.coin)} · ${price(r.coin, r.fact.average)}`}</span>}
          <span>{t('fills', { n: r.fact.fills, hl: usd(r.fact.exchangeUsd), rxn: usd(r.fact.rxnUsd) })}</span>
          {Math.abs(r.fact.closedPnl) >= 0.005 && <span className={r.fact.closedPnl > 0 ? s.up : s.down}>{t('realised', { usd: usd(r.fact.closedPnl, true) })}</span>}
        </span>
      )}
      {p?.liquidation != null && <span className={s.foot}>{t('liquidation', { price: price(r.coin, p.liquidation) })}</span>}
    </span>
  );
}

/** Beside a line of the history: the verdict, and the receipt whole behind its «i». Only for an order with a promise. */
export function ReceiptChip({ receipt, price }: { receipt: Receipt; price: PriceOf }) {
  const t = useT('receipt');
  const verdict = useVerdict()(receipt);
  return (
    <span className={s.chip} data-testid="receipt-chip">
      <span className={TONE[verdict.tone]}>{verdict.word}</span>
      <Info label={t('open')} side="above" align="end" wide>
        <ReceiptCard receipt={receipt} price={price} />
      </Info>
    </span>
  );
}

/**
 * The Journal: every receipt, newest first, twenty at a time — each a row that opens to its card. `practice` marks the
 * list as practice's (no real money). `empty` — what stands while there is none. `runOf` — an algorithm's order's run
 *, opened by `onRun` in the Journal's other list.
 */
export function ReceiptList({ receipts, price, practice = false, compact = false, framed = false, runOf, onRun }: { receipts: readonly Receipt[]; price: PriceOf; practice?: boolean; compact?: boolean; framed?: boolean; runOf?: (receipt: Receipt) => string | null; onRun?: (runId: string) => void }) {
  const { t, f } = useWords();
  const verdict = useVerdict();
  const [n, setN] = useState(STEP);
  const [open, setOpen] = useState<string | null>(null);
  if (!receipts.length) return <p className={s.empty}>{t('journal.empty')}</p>;
  const shown = receipts.slice(0, n);
  return (
    <div className={`${s.list} ${compact ? s.compact : ''} ${framed ? s.framed : ''}`} data-testid="receipt-list">
      <p className={s.lead}>
        {practice && <span className={s.practice}>{t('journal.practice')}</span>}
        {t('journal.lead')} <span className={s.dim}>{t('journal.device')}</span>
      </p>
      <ul className={s.items}>
        {shown.map((r) => {
          const v = verdict(r);
          /* With no promise the verdict names who placed it: said once, at the right. */
          const what = r.promise ? ` · ${t('kind', { kind: r.promise.kind })}` : '';
          const isOpen = open === r.key;
          return (
            <li key={r.key} className={s.item} data-key={r.key}>
              <button type="button" className={s.summary} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.key)}>
                <span className={s.market}>
                  <span className={`${s.mark} ${r.side === 'sell' ? s.markShort : ''}`} aria-hidden="true" />
                  {coinWord(r.coin)}
                  <span className={s.dim}>
                    {t('side', { side: r.side })}
                    {what}
                  </span>
                </span>
                <span className={s.when}>{f.date(r.at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <span className={`${s.verdict} ${TONE[v.tone]}`}>{v.word}</span>
              </button>
              {isOpen && <ReceiptCard receipt={r} price={price} run={r.by === 'algo' ? (runOf?.(r) ?? null) : null} onRun={onRun} />}
            </li>
          );
        })}
      </ul>
      {receipts.length > n && (
        <button type="button" className={s.more} onClick={() => setN((v) => v + STEP)}>
          {t('journal.more')} · {shown.length} / {receipts.length}
        </button>
      )}
    </div>
  );
}

/** A price as a person reads it where the market's own decimals are not at hand: six significant figures, no exponent. */
export function usePlainPrice(): PriceOf {
  const f = useFormat();
  return (_coin, value) => f.number(value, { maximumSignificantDigits: 6 });
}
