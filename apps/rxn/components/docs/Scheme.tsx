import type { ReactNode } from 'react';
import { GUARD_FACTS, HYPERLIQUID_BASE } from '@/lib/docs';
import { FEATURE_STATES } from '@/lib/docs/features';
import { FEE_TENTHS } from '@/lib/landing';
import { PARTNER } from '@/lib/partners/rules';
import { EXAMPLE, type DocScheme } from '@/lib/docs/schemes';
import { StateMark } from './StateMark';
import s from './docs.module.css';

/**
 * The schemes of rxn.gg/docs, drawn by the page in RXN's own marks: the terminal's lines, its orange for an
 * action, its violet hatch for liquidation. Every proportion is the code's (`GUARD_FACTS`, `EXAMPLE`); every word is the
 * chapter's, in the page's language, real text a reader can select, search and translate. Light: no image to load.
 */
export function Scheme({ id, labels, counts = [] }: { id: DocScheme; labels: readonly ReactNode[]; counts?: readonly number[] }) {
  if (id === 'guard') return <GuardScheme labels={labels} />;
  if (id === 'outcome') return <OutcomeScheme labels={labels} />;
  if (id === 'fees') return <FeesScheme labels={labels} />;
  if (id === 'key') return <KeyScheme labels={labels} />;
  if (id === 'can') return <KeyScheme labels={labels} name="can" />;
  if (id === 'states') return <StatesScheme labels={labels} counts={counts} />;
  if (id === 'money') return <MoneyScheme labels={labels} />;
  if (id === 'share') return <ShareScheme labels={labels} />;
  if (id === 'board') return <BoardScheme labels={labels} />;
  return <LeverageScheme labels={labels} />;
}

const Tick = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Cross = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** A share's price on the way from nothing to the payout — the market's chance — and what each end pays. */
function OutcomeScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [price, wins, loses] = labels;
  const at = `${EXAMPLE.share * 100}%`;
  return (
    <div className={s.out} data-scheme="outcome">
      <span className={s.outPrice} style={{ marginLeft: `max(0px, calc(${at} - 12px))` }}>
        {price}
      </span>
      <span className={s.outBar} aria-hidden="true">
        <i style={{ width: at }} />
        <b style={{ left: at }} />
      </span>
      <span className={s.outEnds}>
        <span className={s.outLose}>
          <Cross />
          {loses}
        </span>
        <span className={s.outWin}>
          <Tick />
          {wins}
        </span>
      </span>
    </div>
  );
}

/** What a market order costs: Hyperliquid's fee and RXN's side by side, at their real proportion. */
function FeesScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [hyperliquid, rxn, whole] = labels;
  const hl = HYPERLIQUID_BASE.taker / 100;
  const ours = FEE_TENTHS.standard / 100_000;
  const share = `${(hl / (hl + ours)) * 100}%`;
  return (
    <div className={s.fee} data-scheme="fees">
      <span className={s.feeWhole}>{whole}</span>
      <span className={s.feeBar} style={{ gridTemplateColumns: `${share} 1fr` }}>
        <span className={s.feeHl}>
          <i aria-hidden="true" />
          {hyperliquid}
        </span>
        <span className={s.feeRxn}>
          <i aria-hidden="true" />
          {rxn}
        </span>
      </span>
    </div>
  );
}

/** What a thing can do beside what it never does: the RXN key, the agents' watch, the Assistant. */
function KeyScheme({ labels, name = 'key' }: { labels: readonly ReactNode[]; name?: 'key' | 'can' }) {
  const [can, canWhat, never, neverWhat] = labels;
  return (
    <div className={s.key} data-scheme={name}>
      <div className={s.keyCan}>
        <b>
          <Tick />
          {can}
        </b>
        <span>{canWhat}</span>
      </div>
      <div className={s.keyNever}>
        <b>
          <Cross />
          {never}
        </b>
        <span>{neverWhat}</span>
      </div>
    </div>
  );
}

/** Entry, Guard and liquidation as the chart draws them; the price falls, Guard closes the position on its line. */
function GuardScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [entry, guard, liquidation] = labels;
  const top = 16;
  const bottom = 82;
  const at = top + GUARD_FACTS.way * (bottom - top);
  // The price: from the entry, down in steps with a bounce each, onto Guard's line.
  const from = 50;
  const to = 82;
  const steps = 5;
  const path: [number, number][] = [[from, top]];
  for (let i = 1; i <= steps; i += 1) {
    const x = from + ((to - from) * i) / steps;
    const y = top + ((at - top) * i) / steps;
    if (i < steps) path.push([x - (to - from) / steps / 2, y + 5], [x, y - 2]);
    else path.push([x, y]);
  }
  const after: [number, number][] = [
    [to, at],
    [to + 5, at + 5],
    [to + 8, at + 3],
    [to + 13, bottom],
  ];
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <div className={s.gChart} data-scheme="guard">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={pts(after)} className={s.gAfter} />
        <polyline points={pts(path)} className={s.gPath} />
      </svg>
      <span className={s.gLiqZone} style={{ top: `${bottom}%` }} aria-hidden="true" />
      <span className={`${s.gLine} ${s.gEntry}`} style={{ top: `${top}%` }}>
        <span>{entry}</span>
      </span>
      <span className={`${s.gLine} ${s.gGuard}`} style={{ top: `${at}%` }}>
        <span>{guard}</span>
      </span>
      <span className={`${s.gLine} ${s.gLiq}`} style={{ top: `${bottom}%` }}>
        <span>{liquidation}</span>
      </span>
      <span className={s.gDot} style={{ left: `${to}%`, top: `${at}%` }} aria-hidden="true" />
    </div>
  );
}

/** The margin as one block and the position as as many blocks as the leverage: the same money, reaching further. */
function LeverageScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [margin, position, leverage] = labels;
  const blocks = Array.from({ length: EXAMPLE.leverage }, (_, i) => i);
  return (
    <div className={s.lev} data-scheme="leverage">
      <span className={s.levLabel}>{margin}</span>
      <span className={s.levBar} style={{ gridTemplateColumns: `repeat(${EXAMPLE.leverage}, 1fr)` }} aria-hidden="true">
        <i className={s.levOwn} />
      </span>
      <span className={s.levLabel}>{position}</span>
      <span className={s.levBar} style={{ gridTemplateColumns: `repeat(${EXAMPLE.leverage}, 1fr)` }} aria-hidden="true">
        {blocks.map((i) => (
          <i key={i} className={i === 0 ? s.levOwn : s.levReach} />
        ))}
      </span>
      <span className={s.levTimes}>{leverage}</span>
    </div>
  );
}

/**
 * The product map at a glance: how many features stand in each state on this site, from the same registry and the same
 * switches as the map (`lib/docs/features.ts`) — one bar of five parts in the state's own colour and mark, and the count
 * beside each name.
 */
function StatesScheme({ labels, counts }: { labels: readonly ReactNode[]; counts: readonly number[] }) {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return (
    <div className={s.states} data-scheme="states">
      <span className={s.statesBar} aria-hidden="true">
        {FEATURE_STATES.map((state, i) => (counts[i] ? <i key={state} className={s[`state_${state}`]} style={{ flexGrow: counts[i] / total }} /> : null))}
      </span>
      <ul className={s.statesList}>
        {FEATURE_STATES.map((state, i) => (
          <li key={state} className={s[`state_${state}`]}>
            <StateMark state={state} className={s.statesMark} />
            <span>{labels[i]}</span>
            <b>{counts[i] ?? 0}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Money between the wallet and the Hyperliquid account, the official way, each direction with its own line. */
function MoneyScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [wallet, account, deposit, withdraw] = labels;
  return (
    <div className={s.money} data-scheme="money">
      <span className={s.moneyBox}>{wallet}</span>
      <span className={s.moneyWays}>
        <span className={s.moneyIn}>
          <i aria-hidden="true" />
          {deposit}
        </span>
        <span className={s.moneyOut}>
          <i aria-hidden="true" />
          {withdraw}
        </span>
      </span>
      <span className={`${s.moneyBox} ${s.moneyAccount}`}>{account}</span>
    </div>
  );
}

/** A friend's RXN fee on a trade, and the referrer's share of it beside what RXN keeps, at the rules' own proportion. */
function ShareScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [yours, rxn, whole] = labels;
  const share = `${PARTNER.shareBps / 100}%`;
  return (
    <div className={s.fee} data-scheme="share">
      <span className={s.feeWhole}>{whole}</span>
      <span className={s.feeBar} style={{ gridTemplateColumns: `${share} 1fr` }}>
        <span className={s.feeRxn}>
          <i aria-hidden="true" />
          {yours}
        </span>
        <span className={s.feeHl}>
          <i aria-hidden="true" />
          {rxn}
        </span>
      </span>
    </div>
  );
}

/** The arena's table as it reads, with no figure in it: its two tabs, its columns, and rows of muted bars. */
function BoardScheme({ labels }: { labels: readonly ReactNode[] }) {
  const [live, demo, agent, net, drawdown, fills] = labels;
  const rows = [0.72, 0.56, 0.38];
  return (
    <div className={s.board} data-scheme="board">
      <span className={s.boardTabs}>
        <b>{live}</b>
        <span>{demo}</span>
      </span>
      <span className={s.boardRow}>
        <span>{agent}</span>
        <span>{net}</span>
        <span>{drawdown}</span>
        <span>{fills}</span>
      </span>
      {rows.map((w, i) => (
        <span key={i} className={s.boardRow} aria-hidden="true">
          <i style={{ width: `${w * 100}%` }} />
          <i />
          <i />
          <i />
        </span>
      ))}
    </div>
  );
}
