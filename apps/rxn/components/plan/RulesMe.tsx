'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useFormat, useT } from '@/i18n/client';
import { SAFETY } from '@/lib/network';
import { rulesAtGlance } from '@/lib/plan/rules-form';
import { useMe } from '@/lib/points/me';
import { glanceWords, ruleUsd } from './glance';
import { heldRules, useRules } from './useRules';
import r from './rules.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/**
 * «My rules» in a phone's Me: one tile beside the person's own figures — «My rules», and the first rule set or
 * «Off» — that opens the screen. Nothing until a wallet has connected in this browser, as the figures beside it.
 */
export function RulesMe() {
  const t = useT('plan');
  const ts = useT('safety');
  const f = useFormat();
  const owner = useMe((st) => st.address);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const [open, setOpen] = useState(false);
  useEffect(() => useRules.getState().read(owner), [owner]);
  const rules = heldRules(held, owner);
  if (!owner || !rules) return null;
  const first = glanceWords(t, ruleUsd(f.usd), rulesAtGlance(rules), SAFETY ? ts : null)[0];
  return (
    <>
      <button type="button" className="rb-fig" aria-haspopup="dialog" data-testid="plan-me" onClick={() => setOpen(true)}>
        <small>{t('title')}</small>
        <b className={r.tileValue}>{first ?? t('off')}</b>
      </button>
      {open && <RulesDialog owner={owner} onClose={() => setOpen(false)} />}
    </>
  );
}
