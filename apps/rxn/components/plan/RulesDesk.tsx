'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useT } from '@/i18n/client';
import { SAFETY } from '@/lib/network';
import { useTrading } from '@/lib/trading/store';
import { heldRules, useRules } from './useRules';
import r from './rules.module.css';

const RulesDialog = dynamic(() => import('./RulesDialog'), { ssr: false });

/**
 * «My rules» on the desk: one quiet button in the desk's own row — «My rules», with «Strict» lit while it is on —
 * that opens the same screen as the ticket's line and the portfolio's card. Nothing here stops an order.
 */
export function RulesDesk() {
  const ts = useT('safety');
  const owner = useTrading((st) => st.owner);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (SAFETY) useRules.getState().read(owner);
  }, [owner]);
  /* A way in that comes with the safety catch: a build with «My rules» alone keeps the desk as it was. */
  if (!owner || !SAFETY) return null;
  const strict = heldRules(held, owner)?.safety.strict === true;
  return (
    <>
      <button type="button" className={r.deskButton} aria-haspopup="dialog" data-testid="plan-desk-open" onClick={() => setOpen(true)}>
        <span>{ts('open')}</span>
        {strict && <b className={r.deskStrict}>{ts('glance.strict')}</b>}
      </button>
      {open && <RulesDialog owner={owner} onClose={() => setOpen(false)} />}
    </>
  );
}
