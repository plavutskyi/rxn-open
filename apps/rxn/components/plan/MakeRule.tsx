'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { suggestedLossStreak, worstLossRun } from '../../engine/safety.ts';
import { useT } from '@/i18n/client';
import { SAFETY } from '@/lib/network';
import { STREAK_LOSSES } from '@/lib/plan/rules-form';
import { usdWord } from '@/lib/portfolio/view';
import { heldRules, useRules } from './useRules';
import r from './rules.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/** A journal trade as «Make it a rule» reads it: when it closed, what it made, its fees, and the most held at its entry. */
export type MakeRuleTrade = Readonly<{ closedAt: number | null; net: number; fees?: number | null; peak?: number | null; entry?: number | null }>;

/**
 * «Make it a rule» in the journal: the longest run of losing trades of the period shown, in numbers — how many
 * in a row and what it cost after every fee, written as the journal writes money — and one press that opens «My rules»
 * with a pause after fewer losses already picked (`suggestedLossStreak`). A loss is one as the safety catch counts it: a
 * trade about even before fees, or one that lost only the spread, is not (`lostTrade`). The person saves it or not:
 * nothing is set by itself. Said only while the run is long enough to say something and no pause as strict is set already.
 */
export function MakeRule({ owner, trades }: { owner: string; trades: readonly MakeRuleTrade[] }) {
  const ts = useT('safety');
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (SAFETY) useRules.getState().read(owner);
  }, [owner]);
  const run = useMemo(() => worstLossRun(trades.map((t) => ({ closedAt: t.closedAt, netUsd: t.net, feesUsd: t.fees ?? null, valueUsd: t.peak != null && t.entry != null ? t.peak * t.entry : null }))), [trades]);
  if (!SAFETY || !run) return null;
  const pause = suggestedLossStreak(run.losses, STREAK_LOSSES);
  const rules = heldRules(held, owner);
  const set = rules?.safety.lossStreak ?? null;
  if (pause === null || !rules || (set !== null && set <= pause)) return null;
  return (
    <div className={r.line} data-testid="journal-make-rule">
      <span className={r.lineSay}>
        {ts('journal.say', { n: run.losses, usd: usdWord(run.netUsd) })} <i aria-hidden="true">·</i> {ts('glance.streak', { n: pause })}
      </span>
      <button type="button" className={r.lineButton} aria-haspopup="dialog" data-testid="journal-make-rule-open" onClick={() => setOpen(true)}>
        {ts('journal.make')}
      </button>
      {open && <RulesDialog owner={owner} suggest={{ streak: pause, streakPause: rules.safety.lossStreak === null ? 1 : rules.safety.streakPauseHours }} onClose={() => setOpen(false)} />}
    </div>
  );
}
