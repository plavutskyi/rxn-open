'use client';

import { useEffect, useMemo, useState } from 'react';
import type { UserStrategy } from '@/engine/strategies';
import { useT } from '@/i18n/client';
import { useFocusPlan } from '@/lib/movers/focus-plan';
import { useStrategies } from '@/lib/movers/strategies';
import { JOURNAL_PAGE, SCREENER } from '@/lib/network';
import { ENTER_TAGS } from '@/lib/portfolio/journal-kept';
import { usePendingIntents } from '@/lib/portfolio/journal-memory';
import t2 from './ticket2.module.css';

const QUICK_TAGS = ENTER_TAGS.slice(0, 5);

/**
 * Quiet, 1-line pre-trade strategy & note bar right above the order button in `Ticket2`.
 * - Collapsed by default into a single slim strip (`⚑ Strategy · Plan note`), adding near-zero visual noise.
 * - Auto-surfaces the trader's own 1-line Screener Day Plan note if this coin is pinned.
 * - Saves the chosen strategy, adherence (`on` / `off`), entry tag, and 1-line invalidation note locally
 *   (`rxn.journal.pending-plan.v1`) so `/journal` attaches it automatically when the trade closes.
 * - Never blocks or slows down order execution.
 */
export function PreTradeStrategyBar({ coin }: { coin: string }) {
  const tm = useT('movers');
  const tj = useT('traderJournal');
  const strategies = useStrategies((st) => st.strategies);
  const loadStrategies = useStrategies((st) => st.load);
  const focusItems = useFocusPlan((st) => st.items);
  const loadFocus = useFocusPlan((st) => st.load);
  const pendingByCoin = usePendingIntents((st) => st.byCoin);
  const loadPending = usePendingIntents((st) => st.load);
  const setForCoin = usePendingIntents((st) => st.setForCoin);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    loadStrategies();
    loadFocus();
    loadPending();
  }, [loadStrategies, loadFocus, loadPending]);

  const key = coin.toUpperCase();
  const saved = pendingByCoin[key] ?? null;
  const focusHit = useMemo(
    () => focusItems.find((f) => f.coin.toUpperCase() === key) ?? null,
    [focusItems, key],
  );

  /* The note goes to rxn.gg/journal, and its words ride to the browser only with that page: without it, no bar — never a
     bare key in the ticket. */
  if (!SCREENER || !JOURNAL_PAGE) return null;

  const stratName = (st: UserStrategy) =>
    st.builtin ? tm(`v2.strategy.templates.${st.name}` as Parameters<typeof tm>[0]) : st.name;

  const activeStrat = saved?.strategyId ? strategies.find((s) => s.id === saved.strategyId) ?? null : null;
  const effectiveNote = saved?.note ?? focusHit?.note ?? '';
  const hasAnything = Boolean(activeStrat || saved?.enterTag || effectiveNote);

  const commit = (patch: Partial<{ strategyId: string | null; version: string; adherence: 'on' | 'off'; enterTag: string | null; note: string }>) => {
    const nextStratId = patch.strategyId !== undefined ? patch.strategyId : saved?.strategyId ?? null;
    const picked = nextStratId ? strategies.find((s) => s.id === nextStratId) ?? null : null;
    setForCoin(coin, {
      strategyId: nextStratId,
      version: patch.version ?? picked?.version ?? saved?.version ?? 'v1.0',
      adherence: patch.adherence ?? saved?.adherence ?? 'on',
      enterTag: patch.enterTag !== undefined ? patch.enterTag : saved?.enterTag ?? null,
      note: patch.note !== undefined ? patch.note : effectiveNote,
    });
  };

  return (
    <div className={t2.prePlan} data-testid="t2-pre-plan">
      <button
        type="button"
        className={`${t2.prePlanBar} ${hasAnything ? t2.prePlanBarOn : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="t2-pre-plan-toggle"
      >
        <span className={t2.prePlanLead}>
          <span aria-hidden="true">⚑</span>
          {activeStrat ? (
            <strong>
              {stratName(activeStrat)} <small>{activeStrat.version}</small>
            </strong>
          ) : (
            <span>{tj('v2.memory.prePlanPrompt')}</span>
          )}
          {saved?.enterTag && (
            <span className={t2.prePlanChip}>
              {tj(`card.enterTags.${saved.enterTag}` as Parameters<typeof tj>[0])}
            </span>
          )}
          {focusHit && !activeStrat && (
            <span className={t2.prePlanStar} title={tm('v2.plan.title')}>
              ★
            </span>
          )}
        </span>
        <span className={t2.prePlanChev} aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>

      {!open && effectiveNote && (
        <p className={t2.prePlanNotePreview} title={effectiveNote}>
          {effectiveNote}
        </p>
      )}

      {open && (
        <div className={t2.prePlanBody}>
          <select
            className={t2.prePlanSelect}
            value={saved?.strategyId ?? ''}
            aria-label={tj('v2.strategies.tradeLabel')}
            onChange={(e) => {
              const id = e.target.value || null;
              const picked = id ? strategies.find((s) => s.id === id) : null;
              commit({ strategyId: id, version: picked?.version ?? 'v1.0' });
            }}
          >
            <option value="">{tj('v2.strategies.none')}</option>
            {strategies.map((st) => (
              <option key={st.id} value={st.id}>
                {stratName(st)} ({st.version})
              </option>
            ))}
          </select>

          <div className={t2.prePlanTags}>
            {QUICK_TAGS.map((tg) => {
              const on = saved?.enterTag === tg;
              return (
                <button
                  key={tg}
                  type="button"
                  className={`${t2.prePlanTag} ${on ? t2.prePlanTagOn : ''}`}
                  aria-pressed={on}
                  onClick={() => commit({ enterTag: on ? null : tg })}
                >
                  {tj(`card.enterTags.${tg}` as Parameters<typeof tj>[0])}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            className={t2.prePlanInput}
            maxLength={120}
            value={effectiveNote}
            placeholder={tj('v2.memory.prePlanNoteHint')}
            onChange={(e) => commit({ note: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
