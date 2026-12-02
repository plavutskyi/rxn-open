'use client';

import { useEffect, useState } from 'react';
import type { SignedCopyable } from '@/engine/copyable';
import { useFormat, useT } from '@/i18n/client';
import type { FollowRates } from '@/lib/follow/config';
import { readLeaders } from '@/lib/follow/read';
import { FollowLeaderSlot } from './FollowSlots';
import { FollowWindow } from './FollowWindow';
import { shortAddress } from './Wallet';
import s from './agents.module.css';
import w from './follow.module.css';

/**
 * «Follow this agent» on an agent's page, behind `RXN_FOLLOW`: the accounts that run it and signed «Copyable» —
 * their own word that others may copy them — each with one button that opens the window of the follower's mandate
 * (`FollowWindow`). Nobody listed — said so; nothing is made up. Under it, where trading and «Follow» are on, the person's
 * own «Copyable» as this agent's runner (`FollowLeaderSlot`). Every word — `i18n/messages/en/follow.ts`.
 */
export function FollowAgent({ agent, name, rates }: { agent: number; name: string; rates: FollowRates }) {
  const t = useT('follow');
  const f = useFormat();
  const [leaders, setLeaders] = useState<readonly SignedCopyable[] | null | 'reading'>('reading');
  const [open, setOpen] = useState<SignedCopyable | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    void readLeaders(agent, abort.signal).then((l) => !abort.signal.aborted && setLeaders(l));
    return () => abort.abort();
  }, [agent]);
  return (
    <section id="follow" className={`${s.card} ${w.follow}`} aria-label={t('title')} data-testid="follow-agent">
      <div className={s.cardHead}>
        <h2 className={s.h2}>{t('title')}</h2>
      </div>
      <p className={s.lead}>{t('lead')}</p>
      {leaders === 'reading' ? <p className={w.note}>{t('loading')}</p> : null}
      {leaders === null ? <p className={w.note}>{t('failed')}</p> : null}
      {Array.isArray(leaders) && leaders.length === 0 ? <p className={w.note}>{t('none')}</p> : null}
      {Array.isArray(leaders) && leaders.length > 0 ? (
        <ul className={w.leaders}>
          {leaders.map((l) => (
            <li key={l.leader} className={w.leaderRow}>
              <span className={w.leaderWho}>
                <strong>{shortAddress(l.leader)}</strong>
                <span>{t('leaderSince', { day: f.date(l.issuedAt, { day: 'numeric', month: 'short' }) })}</span>
              </span>
              <button type="button" className={s.ghost} onClick={() => setOpen(l)} data-testid="follow-open">
                {t('open')}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? <FollowWindow copyable={open} name={name} rates={rates} onClose={() => setOpen(null)} /> : null}
      {/* The person who runs this agent may list themselves here: one signature in their wallet. */}
      <FollowLeaderSlot agent={agent} name={name} />
    </section>
  );
}
