'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { runFact } from '../../engine/algo-journal.ts';
import { useFormat, useT } from '@/i18n/client';
import { wirePrice } from '@/engine/market';
import { figure } from '@/lib/bar/display';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { useAlgoRuns } from '@/lib/portfolio/algo-runs';
import { useJournalView } from '@/lib/portfolio/journal-view';
import { dropPaperAlgo, runPaperAlgos, startPaperChase, startPaperTwap, stopPaperAlgo, type PaperStartProblem } from '@/lib/practice/algos';
import { usePaperAlgos, type PaperAlgo } from '@/lib/practice/algo-store';
import { HYPERLIQUID_BASE_MAKER_RATE, practiceFees, RXN_PRACTICE_ALGO_RATE } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { useTicket } from '@/lib/ticket';
import { useNow } from '../portfolio/Journal';
import { RunPage } from '../portfolio/AlgoJournal';
import { usePracticeFills } from './PracticeJournal';
import { money } from '../grid/GridPanel';
import { Seg } from '../bots/BotPanels';
import { usePracticeMarket } from './hooks';
import { PracticeTwapDoor } from '../trading/door';
import g from '../grid/grid.module.css';

/* The runner comes with practice's own code: practice's bots and grids are written in the journal from the first look. */
runPaperAlgos();

const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);
/** A rate as basis points: «1.5 bps». */
const bpsOf = (rate: number) => `${Number((rate * 10_000).toFixed(2))} bps`;
/** «Take the rest» after so many seconds; 0 — never: it rests. */
const TAKES = [0, 30, 120, 600] as const;
const MINUTES = [5, 15, 30, 60] as const;

function Field({ label, value, onChange, unit, placeholder, testId }: { label: string; value: string; onChange: (v: string) => void; unit?: ReactNode; placeholder?: string; testId?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={g.field} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      <label htmlFor={id}>{label}</label>
      <input ref={input} id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} data-testid={testId} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').replace(',', '.'))} />
      {unit && <span className={g.unit}>{unit}</span>}
    </div>
  );
}

const typed = (v: string): number | null => {
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Practice's Chase and TWAP in the ticket's «Algo»: a form on the market's live paper book, then the run as it
 * goes — what filled, where it rests, the slices sent — and the way to its page in the Journal.
 */
export function PracticePaperAlgo({ kind }: { kind: 'chase' | 'twap' }) {
  const coin = useMarket((st) => st.coin);
  const market = usePracticeMarket(coin);
  const mid = useMarket((st) => st.ctx[coin]?.midPx ?? st.ctx[coin]?.markPx ?? st.mids[coin] ?? null);
  const algo = usePaperAlgos((st) => st.algos[coin] ?? null);
  if (!market) return null;
  const px = (v: number | null) => (v === null || !Number.isFinite(v) || v <= 0 ? '—' : formatPrice(v, market.szDecimals));
  const paper = (
    <>
      {algo ? <PaperRun algo={algo} px={px} /> : <PaperForm key={`${kind}:${coin}`} kind={kind} coin={coin} szDecimals={market.szDecimals} mid={mid} px={px} />}
      <LastRun kind={algo?.kind ?? kind} coin={coin} px={px} />
    </>
  );
  /* RXN's own TWAP (`RXN_OWN_ALGOS`): the choice of who runs it, the paper TWAP above as «Exchange». */
  if (kind === 'twap' && PracticeTwapDoor && !algo) return <PracticeTwapDoor coin={coin} szDecimals={market.szDecimals} exchange={paper} />;
  return paper;
}

/**
 * The last run of this algorithm on this market, its page whole behind a disclosure — its plan beside its fact, an
 * interrupted one said so — where the terminal's Journal is not at hand (a phone).
 */
function LastRun({ kind, coin, px }: { kind: 'chase' | 'twap'; coin: string; px: (v: number | null) => string }) {
  const t = useT('algos');
  const all = useAlgoRuns((st) => st.runs);
  const since = usePractice((st) => st.since);
  const fills = usePracticeFills();
  const now = useNow(5_000);
  const runs = useMemo(() => all.filter((r) => r.place === 'practice' && r.at >= since), [all, since]);
  const last = runs.find((r) => r.coin === coin && r.kind === kind) ?? null;
  const fact = useMemo(() => (last ? runFact(last, fills, Math.max(now, Date.now()), runs) : null), [last, fills, now, runs]);
  if (!fact) return null;
  return (
    <details className={g.stops} data-testid="paper-last-run">
      <summary>
        {t('paper.lastRun')} · {t(`state.${fact.state}`)}
      </summary>
      <RunPage fact={fact} price={(_coin, value) => px(value)} fills={fills} runs={runs} />
    </details>
  );
}

function PaperForm({ kind, coin, szDecimals, mid, px }: { kind: 'chase' | 'twap'; coin: string; szDecimals: number; mid: number | null; px: (v: number | null) => string }) {
  const t = useT('algos');
  /* The side is the ticket's own, above the tabs — one choice of it on the screen, as the grid has it. */
  const side = useTicket((st) => st.side);
  const [usd, setUsd] = useState('');
  const [worst, setWorst] = useState('');
  /* A worst price belongs to the side it was typed for. */
  useEffect(() => setWorst(''), [side]);
  const [take, setTake] = useState<(typeof TAKES)[number]>(0);
  const [minutes, setMinutes] = useState<(typeof MINUTES)[number]>(5);
  const [refused, setRefused] = useState<PaperStartProblem | null>(null);
  const name = coinName(coin);
  const fees = practiceFees();
  const amount = typed(usd);
  /* The worst price the person does not say: 1 % past the middle, on the side it goes — the live chase's own default. */
  const cap = typed(worst) ?? (mid !== null ? Number(wirePrice(mid * (side === 'long' ? 1.01 : 0.99), szDecimals)) : null);
  const slices = minutes * 2;
  const line =
    kind === 'chase'
      ? t('paper.chaseLine', { side, worst: px(cap), maker: bpsOf(HYPERLIQUID_BASE_MAKER_RATE), rxn: bpsOf(RXN_PRACTICE_ALGO_RATE) })
      : t('paper.twapLine', { slices, usd: amount ? money(amount / slices) : '—', taker: bpsOf(fees.hyperliquidTaker) });
  const start = () => {
    if (!amount || mid === null) return;
    const coins = amount / mid;
    const problem = kind === 'chase' ? (cap === null ? 'NO_PRICE' : startPaperChase({ coin, side, coins, cap, takeAfterMs: take === 0 ? null : take * 1000, szDecimals })) : startPaperTwap({ coin, side, coins, minutes, szDecimals });
    setRefused(problem);
  };
  const short = (s: number) => (s < 60 ? `${s} s` : t('minutes', { n: String(s / 60) }));
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid={`paper-${kind}`}>
      <p className={g.note}>{kind === 'chase' ? t('paper.chaseAbout') : t('paper.twapAbout')}</p>
      <Field label={t('paper.size')} value={usd} onChange={setUsd} unit="USDC" testId={`paper-${kind}-usd`} />
      {kind === 'chase' ? (
        <>
          <Field label={t('paper.worst')} value={worst} onChange={setWorst} placeholder={px(cap)} testId="paper-chase-worst" />
          <div className={g.lead}>
            <span className={g.label}>{t('paper.then')}</span>
          </div>
          <Seg<(typeof TAKES)[number]> label={t('paper.then')} items={TAKES.map((n) => [n, n === 0 ? t('paper.rest') : short(n)] as const)} value={take} onChange={setTake} />
        </>
      ) : (
        <>
          <div className={g.lead}>
            <span className={g.label}>{t('paper.over')}</span>
          </div>
          <Seg<(typeof MINUTES)[number]> label={t('paper.over')} items={MINUTES.map((m) => [m, t('minutes', { n: String(m) })] as const)} value={minutes} onChange={setMinutes} />
        </>
      )}
      <p className={g.note} data-testid={`paper-${kind}-line`}>
        {line}
      </p>
      <p className={g.note}>{t('paper.pageNote')}</p>
      {refused && (
        <p className={g.why} data-testid="paper-why">
          {t(`paper.problems.${refused}`)}
        </p>
      )}
      <button type="button" className={`${g.act} ${side === 'long' ? g.actLong : g.actShort}`} disabled={!amount || mid === null} onClick={start} data-testid={`paper-${kind}-start`}>
        {t('paper.start', { kind, side, coin: name })}
      </button>
    </div>
  );
}

function PaperRun({ algo: a, px }: { algo: PaperAlgo; px: (v: number | null) => string }) {
  const t = useT('algos');
  const f = useFormat();
  const show = useJournalView((st) => st.show);
  /* A run of the account before its last reset: the journal lists the account's runs since, and this one is not there. */
  const since = usePractice((st) => st.since);
  const listed = a.startedAt >= since;
  const over = a.state !== 'running';
  const name = coinName(a.coin);
  const size = (coins: number) => figure(`${Number(coins.toFixed(a.szDecimals))} ${name}`);
  const rows: (readonly [string, string])[] = [[t('paper.filled'), t('filledOf', { done: size(a.filled), share: f.number(Math.min(1, a.filled / a.total), { style: 'percent', maximumFractionDigits: 0 }) })]];
  if (a.kind === 'chase') {
    if (!over) rows.push([t('paper.restsAt'), a.resting ? px(a.resting.price) : '—']);
    rows.push([t('paper.moves'), String(a.moves)]);
  } else rows.push([t('paper.sliced'), t('paper.slicedValue', { made: String(a.made), total: String(a.slices) })]);
  return (
    <div className={`${g.panel} ${g.practice}`} data-testid="paper-run">
      <div className={g.lead}>
        <span className={g.head}>
          {t(`kind.${a.kind}`)} · {t('side', { side: a.side })} · {size(a.total)}
        </span>
        <span className={`${g.chip} ${over ? g.chipOver : g.chipOn}`} data-testid="paper-run-state">
          {t(`state.${a.state}`)}
        </span>
      </div>
      {over && a.end && <p className={a.end === 'HAND' || a.end === 'RESET' || a.end === 'FILLED' || a.end === 'FINISHED' || a.end === 'TAKEN' ? g.note : g.why}>{t('end', { code: a.end })}</p>}
      <dl className={g.rows} data-testid="paper-run-rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {listed && (
        <button type="button" className={g.ghost} onClick={() => show(a.runId)} data-testid="paper-run-journal">
          {t('paper.seeRun')}
        </button>
      )}
      {over ? (
        <button type="button" className={g.ghost} onClick={() => dropPaperAlgo(a.coin)} data-testid="paper-run-dismiss">
          {t('paper.dismiss')}
        </button>
      ) : (
        <button type="button" className={g.stop} onClick={() => stopPaperAlgo(a.coin)} data-testid="paper-run-stop">
          {t('paper.stop')}
        </button>
      )}
    </div>
  );
}
