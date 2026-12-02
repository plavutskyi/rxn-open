'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useFormat, useT } from '@/i18n/client';
import { SAFETY } from '@/lib/network';
import { rulesAtGlance } from '@/lib/plan/rules-form';
import { useTrading } from '@/lib/trading/store';
import { glanceWords, ruleUsd } from './glance';
import { heldRules, useRules } from './useRules';
import r from './rules.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/**
 * «My rules» in the ticket: one quiet line before the button — the rules at a glance («$20 a week · $1 a trade
 * · plan only»), or «Off» — and «Set» or «Edit», which opens the screen. The day limit keeps its own line above, with
 * what is left of today: it is not said twice. Nothing here stops an order.
 */
export function RulesLine() {
  const t = useT('plan');
  const ts = useT('safety');
  const f = useFormat();
  const owner = useTrading((st) => st.owner);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const [open, setOpen] = useState(false);
  useEffect(() => useRules.getState().read(owner), [owner]);
  if (!owner) return null;
  const rules = heldRules(held, owner);
  const parts = rules ? rulesAtGlance(rules).filter((part) => part.key !== 'day') : [];
  const words = glanceWords(t, ruleUsd(f.usd), parts, SAFETY ? ts : null);
  return (
    <div className={r.line} data-testid="plan-line">
      <span className={r.lineSay}>
        <b>{t('title')}</b> <i aria-hidden="true">·</i> {words.length ? words.join(' · ') : t('off')}
      </span>
      <button type="button" className={r.lineButton} aria-haspopup="dialog" data-testid="plan-line-open" onClick={() => setOpen(true)}>
        {words.length ? t('edit') : t('set')}
      </button>
      {open && <RulesDialog owner={owner} onClose={() => setOpen(false)} />}
    </div>
  );
}
