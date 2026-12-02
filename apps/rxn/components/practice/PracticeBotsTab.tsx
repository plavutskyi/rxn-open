'use client';

import { useFormat, useHref, useT } from '@/i18n/client';
import { useMarket } from '@/lib/market/store';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { stopPracticeBot } from '@/lib/practice/bots';
import { stopPracticeLegs } from '@/lib/practice/bots-next';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import { stopPracticeGrid } from '@/lib/practice/grid';
import { usePaperAlgos } from '@/lib/practice/algo-store';
import { stopPaperAlgo } from '@/lib/practice/algos';
import { useOwnRunLines } from '@/lib/practice/own-runs';
import { useGridForm } from '../grid/form';
import bt from '../desk/bots-tab.module.css';

const symOf = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

type Side = 'long' | 'short' | 'both' | null;
type Run = 'running' | 'paused' | 'stopping';

export function usePracticeBotCount(): number {
  const grids = usePracticeGrid((st) => st.grids);
  const bots = usePracticeBots((st) => st.bots);
  const algos = usePaperAlgos((st) => st.algos);
  const own = useOwnRunLines((st) => st.lines);
  const gCount = Object.values(grids).filter((g) => g.state !== 'stopped').length;
  const bCount = Object.values(bots).filter((b) => b.status !== 'stopped').length;
  const aCount = Object.values(algos).filter((a) => a.end === null).length;
  return gCount + bCount + aCount + own.length;
}

/**
 * Demo «Bots» tab inside the bottom PracticeAccount panel: shows every active Demo Grid, DCA, Trend, Earnings Guard,
 * Pair Legs and Chase/TWAP run across all markets with 1-click Stop and direct launch controls. Each column says one
 * thing in the reader's language: the kind, the market (a pair names both), the side, what the run is doing.
 */
export function PracticeBotsTab() {
  const t = useT('desk');
  const f = useFormat();
  const href = useHref();
  const sideCell = (side: Side) =>
    side === null ? <td>—</td> : <td className={side === 'long' ? bt.long : side === 'short' ? bt.short : undefined}>{t(`botsTab.side.${side}`)}</td>;
  const runWord = (run: Run) => t(`botsTab.state.${run}`);
  const grids = Object.values(usePracticeGrid((st) => st.grids)).filter((g) => g.state !== 'stopped');
  const bots = Object.values(usePracticeBots((st) => st.bots)).filter((b) => b.status !== 'stopped');
  const algos = Object.values(usePaperAlgos((st) => st.algos)).filter((a) => a.end === null);
  const own = useOwnRunLines((st) => st.lines);
  const stopOwn = useOwnRunLines((st) => st.stop);
  const total = grids.length + bots.length + algos.length + own.length;

  const openAlgoTab = () => {
    useGridForm.getState().show('practice', true);
  };

  if (total === 0) {
    return (
      <div className={bt.empty} data-testid="practice-bots-empty">
        <span>{t('botsTab.empty')}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className={bt.launch} onClick={openAlgoTab}>
            + {t('botsTab.startInTicket')}
          </button>
          <a href={href('/bots')} className={bt.launch}>
            {t('botsTab.launch')} →
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={bt.wrap} data-testid="practice-bots-list">
      <div className={bt.headRow}>
        <span className={bt.summary}>{t('botsTab.activeCount', { count: f.number(total) })}</span>
        <button type="button" className={bt.launch} onClick={openAlgoTab}>
          + {t('botsTab.startInTicket')}
        </button>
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
          {grids.map((g) => (
            <tr key={`grid:${g.coin}`}>
              <td>
                <span className={bt.kind}>{t('botsTab.kind.grid')}</span>
              </td>
              <td>
                <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(g.coin)}>
                  {symOf(g.coin)}
                </button>
              </td>
              {sideCell(g.plan.side)}
              <td>{runWord(g.state === 'stopped' ? 'stopping' : g.state)}</td>
              <td>
                <button type="button" className={bt.stop} onClick={() => stopPracticeGrid(g.coin)}>
                  {t('botsTab.stop')}
                </button>
              </td>
            </tr>
          ))}
          {bots.map((b) => (
            <tr key={`bot:${b.coin}:${b.kind}`}>
              <td>
                <span className={bt.kind}>{t(`botsTab.kind.${b.kind}`)}</span>
              </td>
              <td>
                <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(b.coin)}>
                  {b.kind === 'legs' ? `${symOf(b.coin)} / ${symOf(b.other)}` : symOf(b.coin)}
                </button>
              </td>
              {sideCell(b.kind === 'dca' ? 'long' : b.kind === 'trend' ? b.params.sides : null)}
              <td>{runWord(b.status === 'stopped' ? 'stopping' : b.status)}</td>
              <td>
                <button
                  type="button"
                  className={bt.stop}
                  onClick={() => (b.kind === 'legs' ? stopPracticeLegs(b.coin) : stopPracticeBot(b.coin))}
                >
                  {t('botsTab.stop')}
                </button>
              </td>
            </tr>
          ))}
          {algos.map((a) => (
            <tr key={`algo:${a.coin}:${a.kind}`}>
              <td>
                <span className={bt.kind}>{t(`botsTab.kind.${a.kind}`)}</span>
              </td>
              <td>
                <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(a.coin)}>
                  {symOf(a.coin)}
                </button>
              </td>
              {sideCell(a.side)}
              <td>
                {a.kind === 'twap' && a.slices > 0 && a.made > 0
                  ? `${runWord('running')} · ${t('botsTab.filled', { pct: f.percent(Math.min(1, a.made / a.slices), { maximumFractionDigits: 0 }) })}`
                  : runWord('running')}
              </td>
              <td>
                <button type="button" className={bt.stop} onClick={() => stopPaperAlgo(a.coin)}>
                  {t('botsTab.stop')}
                </button>
              </td>
            </tr>
          ))}
          {own.map((run) => (
            <tr key={run.id}>
              <td>
                <span className={bt.kind}>{t(run.kind === 'twap' ? 'botsTab.kind.twap' : 'botsTab.kind.trail')}</span>
              </td>
              <td>
                <button type="button" className={bt.marketBtn} onClick={() => useMarket.getState().select(run.coin)}>
                  {symOf(run.coin)}
                </button>
              </td>
              {sideCell(run.side)}
              <td>
                {run.done !== null && run.done > 0
                  ? `${runWord('running')} · ${t('botsTab.filled', { pct: f.percent(Math.min(1, run.done), { maximumFractionDigits: 0 }) })}`
                  : runWord('running')}
              </td>
              <td>
                <button type="button" className={bt.stop} disabled={stopOwn === null} onClick={() => stopOwn?.(run.id)}>
                  {t('botsTab.stop')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
