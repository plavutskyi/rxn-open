'use client';

import { sliceProgress } from '../../engine/slices.ts';
import { useFormat, useT } from '@/i18n/client';
import { useOwnAlgos } from '@/lib/algos/store';
import type { AlgoPlace, OwnRun, OwnTrail, OwnTwap } from '@/lib/algos/types';
import { formatPrice } from '@/lib/market/hyperliquid';
import a from './algos.module.css';

const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);
/** Ends after which a trailing run's stop still stands on the venue, where it stood. */
const STOP_STAYS = new Set(['HAND', 'AWAY', 'BUDGET', 'KEY', 'NO_PRICE', 'REFUSED', 'PANIC', 'PAUSED', 'NO_VENUE', 'UNSURE', 'STOP_LEFT']);

/**
 * The runs of RXN's own TWAP and trailing stop of a place — every market's, the one in sight first, each naming its
 * market: its progress — the parts sent of all, the share filled, its average; a trailing stop where it stands and why it
 * waits — and one button: Stop while it runs, Done once it is over.
 */
export function OwnRuns({ coin, place, trailWord }: { coin: string; place: AlgoPlace; trailWord: string }) {
  const runs = useOwnAlgos((st) => st.runs);
  const mine = runs.filter((r) => r.place === place).sort((a, b) => Number(b.coin === coin) - Number(a.coin === coin));
  if (mine.length === 0) return null;
  return (
    <div className={a.runs} data-testid="own-runs">
      {mine.map((r) => (
        <Run key={r.id} run={r} trailWord={trailWord} />
      ))}
    </div>
  );
}

function Run({ run, trailWord }: { run: OwnRun; trailWord: string }) {
  const t = useT('algos');
  const over = run.state !== 'running';
  const px = (v: number | null) => (v === null || !Number.isFinite(v) || v <= 0 ? '—' : formatPrice(v, run.szDecimals));
  const stop = () => useOwnAlgos.getState().stop(run.id);
  const dismiss = () => useOwnAlgos.getState().dismiss(run.id);
  return (
    <div className={a.run} data-testid={`own-run-${run.kind}`}>
      {run.kind === 'twap' ? <TwapLines run={run} px={px} /> : <TrailLines run={run} px={px} trailWord={trailWord} />}
      {over && run.end && (
        <p className={run.end === 'FILLED' || run.end === 'HAND' || run.end === 'FLAT' || run.end === 'RESET' ? a.line : a.why} data-testid="own-run-end">
          {t('own.end', { code: run.end })}
          {run.detail ? ` · ${run.detail}` : ''}
          {run.kind === 'trail' && run.stop && STOP_STAYS.has(run.end) ? ` ${t('own.stopStays', { price: px(run.stop.trigger) })}` : ''}
        </p>
      )}
      {run.away && <p className={a.line}>{t('own.away')}</p>}
      {!run.away && (
        <div className={a.foot}>
          <button type="button" className={a.button} onClick={over ? dismiss : stop} data-testid={over ? 'own-run-dismiss' : 'own-run-stop'}>
            {over ? t('own.dismiss') : t('own.stop')}
          </button>
        </div>
      )}
    </div>
  );
}

function Chip({ run }: { run: OwnRun }) {
  const t = useT('algos');
  return (
    <span className={`${a.chip} ${run.state === 'running' ? a.on : a.over}`} data-testid="own-run-state">
      {t(`state.${run.state}`)}
    </span>
  );
}

function TwapLines({ run, px }: { run: OwnTwap; px: (v: number | null) => string }) {
  const t = useT('algos');
  const f = useFormat();
  const name = coinName(run.coin);
  const progress = sliceProgress(run.plan, run.filled, run.made);
  const size = `${Number(run.plan.total.toFixed(run.szDecimals))} ${name}`;
  return (
    <>
      <div className={a.head}>
        <span className={a.name}>
          {t('kind.twap')} · {t('side', { side: run.side })} · {size}
        </span>
        <Chip run={run} />
      </div>
      <div className={a.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.share * 100)} aria-label={t('kind.twap')}>
        <div className={a.fill} style={{ width: `${Math.round(progress.share * 100)}%` }} />
      </div>
      <p className={a.line} data-testid="own-run-progress">
        {t('own.progress', { made: progress.made, total: progress.children, share: f.percent(progress.share, { maximumFractionDigits: 0 }) })}
        {run.averagePrice !== null ? ` · ${t('own.average', { price: px(run.averagePrice) })}` : ''}
      </p>
    </>
  );
}

function TrailLines({ run, px, trailWord }: { run: OwnTrail; px: (v: number | null) => string; trailWord: string }) {
  const t = useT('algos');
  const f = useFormat();
  const where = run.stop ? t('own.stopAt', { price: px(run.stop.trigger) }) : run.activation !== null ? t('own.activation', { price: px(run.activation) }) : null;
  const waits = run.state === 'running' && run.wait ? t(`own.waiting.${run.wait}`) : null;
  return (
    <>
      <div className={a.head}>
        <span className={a.name}>
          {trailWord} · {t('side', { side: run.side })} · {coinName(run.coin)} · {f.number(run.pct, { maximumFractionDigits: 2 })}%
        </span>
        <Chip run={run} />
      </div>
      <p className={a.line} data-testid="own-run-stop-at">
        {[where, run.moves > 0 ? t('own.moves', { n: run.moves }) : null, waits].filter(Boolean).join(' · ') || (run.state === 'running' ? t('own.waiting.NO_PRICE') : '—')}
      </p>
    </>
  );
}
