'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { rulesSet, tradeRisk } from '../../engine/plan.ts';
import { useFormat, useT } from '@/i18n/client';
import { DAY_LIMIT } from '@/lib/network';
import { useTrading } from '@/lib/trading/store';
import { ruleUsd } from './glance';
import { heldRules, useRules } from './useRules';
import r from './rules.module.css';
import s from '../today/today.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/**
 * «My rules today» on rxn.gg/today: the rules the person already set, in one block — the risk of one
 * trade, the day's loss limit, «Plan only» — and «Set» or «Edit», which opens the same screen as everywhere. Nothing
 * new is held here and nothing stops an order here: the ticket keeps them. Without a wallet, one line says where they
 * are kept.
 */
export function RulesToday() {
  const t = useT('plan');
  const tt = useT('today');
  const f = useFormat();
  const usd = ruleUsd(f.usd);
  const owner = useTrading((st) => st.owner);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const [open, setOpen] = useState(false);
  useEffect(() => useRules.getState().read(owner), [owner]);
  const rules = owner ? heldRules(held, owner) : null;
  const figure = (value: number | null) => (value === null ? <dd className={r.dim}>{t('none')}</dd> : <dd>{usd(value)}</dd>);
  // A wallet's rules not read yet: no empty card in the meantime.
  if (owner && !rules) return null;
  return (
    <section className={s.list} aria-label={tt('rules.title')} data-testid="today-rules">
      <div className={s.listHead}>
        <h2 className={s.h2}>{tt('rules.title')}</h2>
      </div>
      {!owner || !rules ? (
        <p className={s.listEmpty}>{tt('rules.connect')}</p>
      ) : (
        <>
          <dl className={r.figures}>
            <div>
              <dt>{t('risk.label')}</dt>
              {figure(tradeRisk(rules))}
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
          </dl>
          <div className={s.listGo}>
            <button type="button" className={r.cardButton} aria-haspopup="dialog" data-testid="today-rules-open" onClick={() => setOpen(true)}>
              {rulesSet(rules) ? t('edit') : t('set')}
            </button>
          </div>
          {open && <RulesDialog owner={owner} onClose={() => setOpen(false)} />}
        </>
      )}
    </section>
  );
}
