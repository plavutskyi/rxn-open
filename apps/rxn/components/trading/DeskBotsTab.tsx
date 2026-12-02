'use client';

import { sliceProgress } from '../../engine/slices.ts';
import { useFormat, useHref, useT } from '@/i18n/client';
import { useOwnAlgos } from '@/lib/algos/store';
import type { OwnRun } from '@/lib/algos/types';
import { useMarket } from '@/lib/market/store';
import { useAlgos } from '@/lib/trading/algo/store';
import { useTrading } from '@/lib/trading/store';
import { coinWord } from '@/lib/trading/words';
import bt from '../desk/bots-tab.module.css';

/** RXN's own algorithms (a TWAP, a trailing stop) running at `place`: the Bots tabs list them beside the rest. */
function useOwnRunning(place: OwnRun['place']): readonly OwnRun[] {
  const runs = useOwnAlgos((st) => st.runs);
  return runs.filter((r) => r.place === place && r.state === 'running');
}

export function useLiveBotCount(): number {
  const chases = useAlgos((st) => st.chases);
  const twaps = useTrading((st) => st.twaps);
  const own = useOwnRunning('live');
  const activeChases = chases.filter((c) => c.state === 'running' || c.state === 'paused').length;
  const activeTwaps = (twaps ?? []).filter((t) => t.running).length;
  return activeChases + activeTwaps + own.length;
}

/** One of RXN's own runs as a row of a Bots tab: its kind, market, side, how much is done, and «Stop». */
function OwnRunRow({ run }: { run: OwnRun }) {
  const t = useT('desk');
  const f = useFormat();
  const done = run.kind === 'twap' ? sliceProgress(run.plan, run.filled, run.made).share : null;
  const state = t('botsTab.state.running');
  return (
    <tr>
      <td>
        <span className={bt.kind}>{t(run.kind === 'twap' ? 'botsTab.kind.twap' : 'botsTab.kind.trail')}</span>
      </td>
      <td>
        <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(run.coin)}>
          {coinWord(run.coin)}
        </button>
      </td>
      <td className={run.side === 'long' ? bt.long : bt.short}>{t(run.side === 'long' ? 'botsTab.side.long' : 'botsTab.side.short')}</td>
      <td>{done !== null && done > 0 ? `${state} · ${t('botsTab.filled', { pct: f.percent(Math.min(1, done), { maximumFractionDigits: 0 }) })}` : state}</td>
      <td>
        <button type="button" className={bt.stop} onClick={() => useOwnAlgos.getState().stop(run.id)}>
          {t('botsTab.stop')}
        </button>
      </td>
    </tr>
  );
}

/** A part done, 0…1, of a run whose whole is `total`; null while nothing is done or the whole is not known. */
const partDone = (done: number, total: number): number | null => (total > 0 && done > 0 ? Math.min(1, done / total) : null);

/**
 * Live «Bots» tab inside the bottom Positions panel: unified monitor for active Chases and TWAPs
 * with 1-click Stop and direct link to launch full Grid / DCA / Trend bots on `/bots`. Every word in the reader's language:
 * the kind, the side, what the run is doing and how much of it is done.
 */
export function DeskBotsTab() {
  const t = useT('desk');
  const f = useFormat();
  const href = useHref();
  const chases = useAlgos((st) => st.chases).filter((c) => c.state === 'running' || c.state === 'paused');
  const twaps = (useTrading((st) => st.twaps) ?? []).filter((x) => x.running);
  const own = useOwnRunning('live');
  const total = chases.length + twaps.length + own.length;
  const filled = (part: number | null) => (part === null ? null : t('botsTab.filled', { pct: f.percent(part, { maximumFractionDigits: 0 }) }));

  if (total === 0) {
    return (
      <div className={bt.empty} data-testid="positions-bots-empty">
        <span>{t('botsTab.empty')}</span>
        <a href={href('/bots')} className={bt.launch}>
          + {t('botsTab.launch')}
        </a>
      </div>
    );
  }

  return (
    <div className={bt.wrap} data-testid="positions-bots-list">
      <div className={bt.headRow}>
        <span className={bt.summary}>{t('botsTab.activeCount', { count: f.number(total) })}</span>
        <a href={href('/bots')} className={bt.launch}>
          + {t('botsTab.launch')}
        </a>
      </div>
      <table className={bt.table}>
        <thead>
          <tr>
            <th>{t('botsTab.colKind')}</th>
            <th>{t('botsTab.colMarket')}</th>
            <th>{t('botsTab.colSide')}</th>
            <th>{t('botsTab.colProgress')}</th>
            <th>{t('botsTab.colAction')}</th>
          </tr>
        </thead>
        <tbody>
          {chases.map((c) => {
            const state = t(c.stopping ? 'botsTab.state.stopping' : c.state === 'paused' ? 'botsTab.state.paused' : 'botsTab.state.running');
            const part = filled(partDone(c.filled + c.resting, c.plan.total));
            return (
              <tr key={c.id}>
                <td>
                  <span className={bt.kind}>{t('botsTab.kind.chase')}</span>
                </td>
                <td>
                  <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(c.plan.coin)}>
                    {coinWord(c.plan.coin)}
                  </button>
                </td>
                <td className={c.plan.side === 'long' ? bt.long : bt.short}>{t(c.plan.side === 'long' ? 'botsTab.side.long' : 'botsTab.side.short')}</td>
                <td>{part === null ? state : `${state} · ${part}`}</td>
                <td>
                  <button type="button" className={bt.stop} disabled={c.stopping === true} onClick={() => void useAlgos.getState().stop(c.id)}>
                    {t('botsTab.stop')}
                  </button>
                </td>
              </tr>
            );
          })}
          {twaps.map((x) => (
            <tr key={`twap:${x.coin}:${x.twapId ?? x.startedAt}`}>
              <td>
                <span className={bt.kind}>{t('botsTab.kind.twap')}</span>
              </td>
              <td>
                <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(x.coin)}>
                  {coinWord(x.coin)}
                </button>
              </td>
              <td className={x.side === 'long' ? bt.long : bt.short}>{t(x.side === 'long' ? 'botsTab.side.long' : 'botsTab.side.short')}</td>
              <td>{filled(partDone(x.executed, x.size)) ?? t('botsTab.state.running')}</td>
              <td>
                {x.twapId !== null && (
                  <button type="button" className={bt.stop} onClick={() => void useTrading.getState().stopTwap(x.coin, x.twapId!)}>
                    {t('botsTab.stop')}
                  </button>
                )}
              </td>
            </tr>
          ))}
          {own.map((run) => (
            <OwnRunRow key={run.id} run={run} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
