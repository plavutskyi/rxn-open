'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { rulesSet, tradeRisk } from '../../engine/plan.ts';
import { useFormat, useT } from '@/i18n/client';
import { DAY_LIMIT, SAFETY } from '@/lib/network';
import { ruleUsd } from './glance';
import { heldRules, useRules } from './useRules';
import s from '../account/page.module.css';
import r from './rules.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/**
 * «My rules» on rxn.gg/portfolio, for one's own account only: four figures — the week's budget, one trade's
 * risk, the day's loss limit, «Plan only» — and, with the safety catch, trades a day and «Strict»; a dash where
 * a rule is not set, and «Set» or «Edit», which opens the screen.
 */
export function RulesCard({ owner }: { owner: string }) {
  const t = useT('plan');
  const ts = useT('safety');
  const f = useFormat();
  const usd = ruleUsd(f.usd);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const [open, setOpen] = useState(false);
  useEffect(() => useRules.getState().read(owner), [owner]);
  const rules = heldRules(held, owner);
  if (!rules) return null;
  const risk = tradeRisk(rules);
  const figure = (value: number | null) => (value === null ? <dd className={r.dim}>{t('none')}</dd> : <dd>{usd(value)}</dd>);
  return (
    <section className={`${s.card} ${r.card}`} aria-label={t('title')} data-testid="plan-card">
      <h2 className={r.cardTitle}>{t('title')}</h2>
      <dl className={r.figures}>
        <div>
          <dt>{t('budget.label')}</dt>
          {figure(rules.weeklyBudgetUsd)}
        </div>
        <div>
          <dt>{t('risk.label')}</dt>
          {figure(risk)}
        </div>
        {DAY_LIMIT && (
          <div>
            <dt>{t('day.label')}</dt>
            {figure(rules.dayLimit.lossUsd)}
          </div>
        )}
        <div>
          <dt>{t('planOnly.label')}</dt>
          <dd className={rules.planOnly ? undefined : r.dim}>{rules.planOnly ? t('on') : t('off')}</dd>
        </div>
        {SAFETY && (
          <>
            <div>
              <dt>{ts('trades.label')}</dt>
              {rules.safety.tradesPerDay === null ? <dd className={r.dim}>{t('none')}</dd> : <dd>{f.number(rules.safety.tradesPerDay)}</dd>}
            </div>
            <div>
              <dt>{ts('strict.label')}</dt>
              <dd className={rules.safety.strict ? undefined : r.dim}>{rules.safety.strict ? t('on') : t('off')}</dd>
            </div>
          </>
        )}
      </dl>
      <button type="button" className={r.cardButton} aria-haspopup="dialog" data-testid="plan-card-open" onClick={() => setOpen(true)}>
        {rulesSet(rules) ? t('edit') : t('set')}
      </button>
      {open && <RulesDialog owner={owner} onClose={() => setOpen(false)} />}
    </section>
  );
}
