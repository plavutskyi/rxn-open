'use client';

import { useState, type ReactNode } from 'react';
import { runCsv, type AlgoRun, type RunCost, type RunFact } from '../../engine/algo-journal.ts';
import type { ReceiptFill } from '../../engine/receipt.ts';
import { useFormat, useT } from '@/i18n/client';
import { useJournalView } from '@/lib/portfolio/journal-view';
import { coinWord } from '@/lib/portfolio/view';
import { Info } from '../Info';
import type { PriceOf } from './Receipt';
import s from './algo-journal.module.css';
import r from './receipt.module.css';

/**
 * The algorithm journal: every run of an algorithm or a bot kept on this device, newest first — each a row that
 * opens to its page: the plan at the start beside what its orders filled, the difference, the check of its fills against
 * the venue's by its mark, and its orders one by one. In the engine's numbers (`engine/algo-journal.ts`); read only.
 */

const STEP = 20;
const CHILDREN_SHOWN = 12;

/** Basis points as said: one decimal, rounded up — the figure said is never the smaller one; what is not none never «0.0». */
const bpsFigure = (bps: number, number: (n: number, o?: Intl.NumberFormatOptions) => string, sign = false): string => {
  const up = Math.ceil(Math.abs(bps) * 10 - 1e-9) / 10;
  const abs = bps !== 0 && up === 0 ? 0.1 : up;
  return `${sign ? (bps > 0 ? '+' : bps < 0 ? '−' : '') : ''}${number(abs, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
};

function useWords() {
  const t = useT('algos');
  const f = useFormat();
  const usd = (value: number, sign = false) => {
    const small = Math.abs(value) < 0.01 && value !== 0;
    const text = f.usd(Math.abs(value), { minimumFractionDigits: 2, maximumFractionDigits: small ? 4 : 2 });
    return `${sign ? (value > 0 ? '+' : value < 0 ? '−' : '') : value < 0 ? '−' : ''}${text}`;
  };
  const bps = (value: number, sign = false) => t('bps', { n: bpsFigure(value, f.number, sign) });
  const size = (coins: number, coin: string) => `${Number(coins.toPrecision(8))} ${coinWord(coin)}`;
  const pct = (share: number) => f.number(share, { style: 'percent', maximumFractionDigits: 0 });
  const time = (at: number) => f.date(at, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const when = (at: number) => f.date(at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const span = (ms: number) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))} s` : t('minutes', { n: f.number(ms / 60_000, { maximumFractionDigits: 1 }) }));
  return { t, f, usd, bps, size, pct, time, when, span };
}

const TONE = { up: r.up, down: r.down, dim: r.dim } as const;

/** A run's verdict against its plan, short, and its tone; a run that did not finish says its state. */
function useRunVerdict(): (fact: RunFact) => Readonly<{ word: string; tone: 'up' | 'down' | 'dim' }> {
  const { t, bps } = useWords();
  return (x) => {
    if (x.state === 'interrupted' || x.state === 'running' || x.state === 'paused') return { word: t(`state.${x.state}`), tone: 'dim' };
    /* A chase is planned at its worst price: «cheaper than planned» would say little. Its average against the middle at the
       start says what it did. */
    if (x.run.kind === 'chase' && x.vsMid) {
      const dir = x.vsMid.bps > 0.0001 ? 'dearer' : x.vsMid.bps < -0.0001 ? 'cheaper' : 'same';
      return { word: t(x.run.side === 'short' ? 'vsMidSell' : 'vsMid', { bps: bps(Math.abs(x.vsMid.bps)), dir }), tone: dir === 'dearer' ? 'down' : dir === 'cheaper' ? 'up' : 'dim' };
    }
    if (!x.diff) return { word: t(`state.${x.state}`), tone: 'dim' };
    if (Math.abs(x.diff.usd) < 0.005) return { word: t('same'), tone: 'dim' };
    return x.diff.usd > 0 ? { word: t('dearer', { bps: bps(x.diff.bps) }), tone: 'down' } : { word: t('cheaper', { bps: bps(x.diff.bps) }), tone: 'up' };
  };
}

function Row({ name, plan, fact, strong = false }: { name: string; plan: ReactNode; fact: ReactNode; strong?: boolean }) {
  return (
    <span className={`${r.row} ${strong ? r.strong : ''}`} role="row">
      <span role="rowheader">{name}</span>
      <span role="cell">{plan}</span>
      <span role="cell">{fact}</span>
    </span>
  );
}

/** A run's fills saved as a CSV file in this browser: no server sees them. */
function saveCsv(run: AlgoRun, fills: readonly ReceiptFill[], runs: readonly AlgoRun[]): void {
  try {
    const blob = new Blob([runCsv(run, fills, runs)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rxn-${run.place}-${run.kind}-${new Date(run.at).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  } catch {
    /* A browser that saves nothing: the page shows it all the same. */
  }
}

/** One run's page: the plan beside the fact, where they differ, the check, its orders. */
export function RunPage({ fact: x, price, fills, runs }: { fact: RunFact; price: PriceOf; fills: readonly ReceiptFill[]; runs: readonly AlgoRun[] }) {
  const { t, usd, bps, size, pct, time, when, span } = useWords();
  const [all, setAll] = useState(false);
  const run = x.run;
  const p = run.plan;
  const dash = '—';
  const oneWay = run.side !== null;
  const fees = (c: RunCost | null) => (c ? usd(c.exchangeUsd + c.rxnUsd) : dash);
  const allIn = (c: RunCost | null) => (c ? t('allInLine', { usd: usd(c.allInUsd), bps: bps(c.allInBps) }) : dash);
  const venue = t('venue', { place: run.place });
  const sell = run.side === 'short';
  const children = all ? x.children : x.children.slice(-CHILDREN_SHOWN);
  const planSize = p.coins !== null ? size(p.coins, run.coin) : p.usd !== null && run.kind === 'twap' ? usd(p.usd) : dash;
  const filled = x.fact ? (p.coins ? t('filledOf', { done: size(x.fact.coins, run.coin), share: pct(Math.min(9.99, x.fact.coins / p.coins)) }) : size(x.fact.coins, run.coin)) : p.coins ? '0' : dash;
  const what =
    run.kind === 'twap' && p.minutes !== null
      ? t('minutes', { n: String(p.minutes) })
      : run.kind === 'scale' && p.rungs !== null
        ? t('rungs', { n: p.rungs })
        : run.kind === 'grid' && p.rungs !== null
          ? t('lines', { n: p.rungs })
          : run.kind === 'chase' && p.takeAfterMs !== null
            ? t('takeAfter', { time: span(p.takeAfterMs) })
            : null;
  const check = x.check;
  const going = x.state === 'running' || x.state === 'paused';
  const mineLine = `${t('fills', { n: check.mine.fills ?? 0 })} · ${size(check.mine.coins ?? 0, run.coin)}`;
  const checkLine =
    check.match === null
      ? going && (run.tag?.startsWith('key:') || run.own?.coins != null)
        ? t('checkLater')
        : check.mine.from === 'own' || run.tag === null || run.tag.startsWith('key:')
          ? t('checkNone')
          : t('checkOld')
      : check.mine.from === 'children'
        ? check.marked === false
          ? t('checkOff', { venue, mine: mineLine, theirs: `${t('fills', { n: check.venue.fills })} · ${size(check.venue.coins, run.coin)}` })
          : check.countedSame === false
            ? t('checkCounted', { mine: size(check.counted ?? 0, run.coin), theirs: mineLine })
            : check.marked === null && check.countedSame === true
              ? t('checkExecuted', { venue, fills: t('fills', { n: check.mine.fills ?? 0 }), size: size(check.mine.coins ?? 0, run.coin) })
              : t('checkSame', { venue, fills: t('fills', { n: check.mine.fills ?? 0 }), size: size(check.mine.coins ?? 0, run.coin) })
        : check.match
          ? t('checkOwnSame', { venue, coin: coinWord(run.coin), fills: t('fills', { n: check.venue.fills }), fees: usd(check.venue.fees) })
          : t('checkOwnOff', { venue, coin: coinWord(run.coin), mine: t('fills', { n: check.mine.fills ?? 0 }), theirs: t('fills', { n: check.venue.fills }) });
  return (
    <div className={`${r.card} ${s.page}`} data-testid="algo-run">
      <span className={s.meta}>
        <span className={`${s.chip} ${s[`chip_${x.state}`]}`} data-testid="algo-run-state">
          {t(`state.${x.state}`)}
        </span>
        <span className={r.dim}>{t('started', { when: when(run.at) })}</span>
        {what && <span className={r.dim}>{what}</span>}
      </span>
      {x.state === 'interrupted' && (
        <span className={s.alarm} data-testid="algo-run-interrupted">
          {t('interruptedLine')}
        </span>
      )}
      {x.state !== 'interrupted' && run.interruptions > 0 && <span className={r.line}>{t('resumed', { n: run.interruptions })}</span>}
      {/* Interrupted says why itself: the code an algorithm ended with after that is not its finish. */}
      {x.state !== 'interrupted' && (run.words || run.end) && <span className={r.line}>{run.words ?? t('end', { code: run.end! })}</span>}
      {x.state === 'interrupted' && run.words && <span className={r.line}>{run.words}</span>}
      {!run.page && run.kind === 'twap' && x.state === 'running' && <span className={r.line}>{t('awayLine')}</span>}

      {oneWay ? (
        <span className={r.grid} role="table" aria-label={`${t('plan')} · ${t('fact')}`}>
          <span className={`${r.row} ${r.head}`} role="row">
            <span role="columnheader" />
            <span role="columnheader">{t('plan')}</span>
            <span role="columnheader">{t('fact')}</span>
          </span>
          <Row name={t('size')} plan={planSize} fact={filled} />
          {p.worst !== null && <Row name={t('worst')} plan={`${sell ? '≥' : '≤'} ${price(run.coin, p.worst)}`} fact="" />}
          <Row name={t('price')} plan={x.planned !== null && x.fact ? price(run.coin, x.planned) : p.estimate ? price(run.coin, p.estimate.average) : dash} fact={x.fact ? price(run.coin, x.fact.average) : dash} />
          <Row
            name={t('mid')}
            plan={p.mid !== null ? price(run.coin, p.mid) : dash}
            fact={x.vsMid ? t(sell ? 'vsMidSell' : 'vsMid', { bps: bps(Math.abs(x.vsMid.bps)), dir: x.vsMid.bps > 0.0001 ? 'dearer' : x.vsMid.bps < -0.0001 ? 'cheaper' : 'same' }) : dash}
          />
          <Row name={t('makerTaker')} plan={p.estimate ? t('shares', { maker: pct(1 - p.estimate.taken), taker: pct(p.estimate.taken) }) : dash} fact={x.maker !== null ? t('shares', { maker: pct(x.maker), taker: pct(1 - x.maker) }) : dash} />
          <Row name={t('fees')} plan={fees(x.promised)} fact={x.fact ? fees(x.came) : dash} />
          <Row name={t('allIn')} plan={allIn(x.promised)} fact={allIn(x.came)} strong />
        </span>
      ) : (
        <span className={r.grid} role="table" aria-label={t('fact')}>
          {p.usd !== null && <Row name={t('lossLimit')} plan={usd(p.usd)} fact="" />}
          <Row name={t('volume')} plan="" fact={x.fact ? usd(x.fact.notional) : dash} />
          <Row name={t('makerTaker')} plan="" fact={x.maker !== null ? t('shares', { maker: pct(x.maker), taker: pct(1 - x.maker) }) : dash} />
          <Row name={t('fees')} plan="" fact={x.fact ? t('feesSplit', { hl: usd(x.fact.exchangeUsd), rxn: usd(x.fact.rxnUsd) }) : dash} />
          <Row name={t('realised')} plan="" fact={x.fact ? usd(x.fact.closedPnl, true) : dash} strong />
        </span>
      )}

      {oneWay && (
        <span className={r.why}>
          <span className={`${s.verdict} ${x.diff ? TONE[x.diff.usd > 0.005 ? 'down' : x.diff.usd < -0.005 ? 'up' : 'dim'] : r.dim}`} data-testid="algo-run-verdict">
            {x.diff ? (Math.abs(x.diff.usd) < 0.005 ? t('same') : x.diff.usd > 0 ? t('dearer', { bps: bps(x.diff.bps) }) : t('cheaper', { bps: bps(x.diff.bps) })) : t('noPlan')}
            {x.diff && ` · ${usd(x.diff.usd, true)}`}
          </span>
          <span className={r.line}>{p.estimate ? t(`planHow.${run.kind}`) : t('noEstimate')}</span>
        </span>
      )}

      {x.fact && (
        <span className={r.foot}>
          <span>{t('ordersValue', { n: run.children.length || x.fact.fills, moves: x.moves })}</span>
          <span>{t('feesSplit', { hl: usd(x.fact.exchangeUsd), rxn: usd(x.fact.rxnUsd) })}</span>
          {x.span !== null && x.span > 0 && <span>{`${t('span')}: ${span(x.span)}`}</span>}
        </span>
      )}

      <span className={`${s.check} ${check.match === false ? s.checkOff : check.match ? s.checkOk : ''}`} data-testid="algo-run-check">
        <span className={s.checkMark} aria-hidden="true">
          {check.match === false ? '≠' : check.match ? '=' : '·'}
        </span>
        <span>
          <b>{t('check')}</b> {checkLine}
        </span>
      </span>

      {x.children.length > 0 && (
        <span className={s.children}>
          <span className={r.whyHead}>{t('children')}</span>
          <span className={s.table} role="table" aria-label={t('children')}>
            <span className={`${s.trow} ${s.thead}`} role="row">
              <span role="columnheader">{t('col.when')}</span>
              <span role="columnheader">{t('col.how')}</span>
              <span role="columnheader">{t('col.price')}</span>
              <span role="columnheader">{t('col.filled')}</span>
            </span>
            {children.map((c) => (
              <span key={c.child.id} className={s.trow} role="row" title={c.child.id}>
                <span role="cell">{time(c.child.at)}</span>
                <span role="cell">{t('how', { how: c.child.how })}</span>
                <span role="cell">{c.average !== null ? price(run.coin, c.average) : c.child.price !== null ? price(run.coin, c.child.price) : dash}</span>
                <span role="cell" className={c.coins > 0 ? '' : r.dim}>
                  {c.coins > 0 ? size(c.coins, run.coin) : '0'}
                </span>
              </span>
            ))}
          </span>
          {!all && x.children.length > CHILDREN_SHOWN && (
            <button type="button" className={r.more} onClick={() => setAll(true)}>
              {t('allOrders', { n: x.children.length })}
            </button>
          )}
        </span>
      )}

      {x.fact && (
        <span className={s.actions}>
          <button type="button" className={r.more} onClick={() => saveCsv(run, fills, runs)} data-testid="algo-run-csv">
            {t('csv')}
          </button>
          <Info label={t('csvAbout')} side="above">
            {t('csvAbout')}
          </Info>
        </span>
      )}
    </div>
  );
}

/** Every run, newest first, twenty at a time — each a row that opens to its page. */
export function AlgoRunList({ facts, fills, runs, price, practice = false, compact = false, framed = false }: { facts: readonly RunFact[]; fills: readonly ReceiptFill[]; runs: readonly AlgoRun[]; price: PriceOf; practice?: boolean; compact?: boolean; framed?: boolean }) {
  const { t, when, size } = useWords();
  const tr = useT('receipt');
  const verdict = useRunVerdict();
  const open = useJournalView((st) => st.open);
  const toggle = useJournalView((st) => st.toggle);
  const [n, setN] = useState(STEP);
  if (!facts.length) return <p className={r.empty}>{t('empty')}</p>;
  /* A run opened from a receipt further down the list than the twenty shown is shown with them. */
  const at = open ? facts.findIndex((x) => x.run.id === open) : -1;
  const shown = facts.slice(0, Math.max(n, at + 1));
  return (
    <div className={`${r.list} ${s.runs} ${compact ? r.compact : ''} ${framed ? r.framed : ''}`} data-testid="algo-run-list">
      <p className={r.lead}>
        {practice && <span className={r.practice}>{tr('journal.practice')}</span>}
        {t('lead')} <span className={r.dim}>{t('device')}</span>
      </p>
      <ul className={r.items}>
        {shown.map((x) => {
          const v = verdict(x);
          const isOpen = open === x.run.id;
          const side = x.run.side;
          return (
            <li key={x.run.id} className={r.item} data-key={x.run.id}>
              <button type="button" className={r.summary} aria-expanded={isOpen} onClick={() => toggle(x.run.id)}>
                <span className={r.market}>
                  <span className={`${r.mark} ${side === 'short' ? r.markShort : side === null ? s.markBoth : ''}`} aria-hidden="true" />
                  {coinWord(x.run.coin)}
                  <span className={r.dim}>
                    {t(`kind.${x.run.kind}`)} · {t('side', { side: side ?? 'both' })}
                    {x.fact && x.run.plan.coins ? ` · ${size(x.fact.coins, x.run.coin)}` : ''}
                  </span>
                </span>
                <span className={r.when}>{when(x.run.at)}</span>
                <span className={`${r.verdict} ${TONE[v.tone]}`}>{v.word}</span>
              </button>
              {isOpen && <RunPage fact={x} price={price} fills={fills} runs={runs} />}
            </li>
          );
        })}
      </ul>
      {facts.length > shown.length && (
        <button type="button" className={r.more} onClick={() => setN((v) => v + STEP)}>
          {t('more')} · {shown.length} / {facts.length}
        </button>
      )}
    </div>
  );
}

/** The Journal's two lists: the orders' receipts and the algorithms' runs. One quiet switch above them. */
export function JournalTabs({ orders, runs, count, framed = false, trades }: { orders: ReactNode; runs: ReactNode; count: number; framed?: boolean; trades?: Readonly<{ label: string; body: ReactNode }> }) {
  const t = useT('algos');
  const chosen = useJournalView((st) => st.tab);
  const set = useJournalView((st) => st.set);
  /* The person's own trades stand first where they are offered; elsewhere their tab reads as the orders'. */
  const tab = chosen === 'trades' && !trades ? 'orders' : chosen;
  return (
    <div className={`${s.tabs} ${framed ? s.tabsFramed : ''}`} data-testid="journal-tabs">
      <div className={s.switch} role="tablist" aria-label={t('tabs.runs')}>
        {trades && (
          <button type="button" role="tab" aria-selected={tab === 'trades'} className={s.tab} onClick={() => set('trades')} data-testid="journal-trades-tab">
            {trades.label}
          </button>
        )}
        <button type="button" role="tab" aria-selected={tab === 'orders'} className={s.tab} onClick={() => set('orders')}>
          {t('tabs.orders')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'runs'} className={s.tab} onClick={() => set('runs')} data-testid="journal-runs-tab">
          {t('tabs.runs')}
          {count > 0 && <span className={s.count}>{count}</span>}
        </button>
      </div>
      {tab === 'trades' && trades ? trades.body : tab === 'orders' ? orders : runs}
    </div>
  );
}
