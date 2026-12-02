'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useHref } from '@/i18n/client';
import type { GatherView } from '@/lib/cup/page';
import s from '../account/page.module.css';
import c from './cup.module.css';
import { CupJoin } from './CupJoin';

/**
 * rxn.gg/cup while the teams gather: every team to choose from — its name, how many joined, its captain — and
 * the join itself for the one chosen, so the cup's own page takes the join (one signature, as on the team's page), beside
 * the terms. Every word is the server's (`lib/cup/page.ts`); the browser keeps only which team is chosen.
 */
export function CupPick({ view, aside, note }: { view: GatherView; aside: ReactNode; note?: string }) {
  const href = useHref();
  const join = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState(view.teams[0]?.code ?? null);
  const team = view.teams.find((t) => t.code === code) ?? view.teams[0] ?? null;
  // On a phone the join sits under the list: bring it into view once a team is chosen (a desk sees it already).
  const choose = (next: string) => {
    setCode(next);
    requestAnimationFrame(() => join.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  return (
    <>
      <section className={`${s.card} ${c.pickCard}`} aria-label={view.title}>
        <h2 className={c.sectionTitle}>{view.title}</h2>
        <p className={c.pickLine}>{view.line}</p>
        <ul className={c.pickList}>
          {view.teams.map((t) => (
            <li key={t.code}>
              <button type="button" className={c.pickTeam} aria-pressed={team?.code === t.code} onClick={() => choose(t.code)}>
                {/* A team's name is its community's own words, as written. */}
                <span className={c.pickName}>{t.name}</span>
                <span className={c.pickFacts}>{t.facts.join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
        {note && <p className={c.pickNote}>{note}</p>}
      </section>
      <div className={c.top}>
        {team ? (
          <div className={c.pickJoin} ref={join}>
            <CupJoin code={team.code} words={team.join} block={team.block} members={team.members} />
            <a className={c.pickLink} href={href(`/c/${team.code}`)}>
              {view.teamLabel}: {team.name} →
            </a>
          </div>
        ) : null}
        {aside}
      </div>
    </>
  );
}
