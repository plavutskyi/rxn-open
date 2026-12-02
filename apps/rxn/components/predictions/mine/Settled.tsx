'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';
import type { AggHeld } from '@/lib/predictions/held-agg';
import type { SettledView } from '@/lib/predictions/held-settled';
import { Info } from '../../Info';
import { signedPct, signedUsd, tone } from './format';
import m from './mine.module.css';

/** Shown at first: the newest few; the rest one tap away. */
const FIRST = 5;

/** `known` — false where the fills of a side are not all in sight: its result is not said, never guessed. */
type Ended = Readonly<{ key: string; title: string; side: string | null; won: boolean | null; known: boolean; result: number | null; resultPct: number | null }>;

/**
 * What ended: a quiet list under what is held — each settled market, the side, won or lost, and the result in
 * dollars and per cent, a loss as plainly as a win. Hyperliquid's off the account's fills, AGG's by AGG's word. A side
 * whose buys are out of Hyperliquid's reach is won or lost by its settlement, and its result is said to be unknown.
 */
export function Settled({ hl, agg }: { hl: readonly SettledView[]; agg: readonly AggHeld[] }) {
  const t = useT('predictMine');
  const [all, setAll] = useState(false);
  const ended: Ended[] = [
    ...hl.map((v) => ({ key: `hl:${v.coin}`, title: v.title ?? t('settled.unnamed', { outcome: String(v.outcome) }), side: v.side, won: v.won, known: v.known, result: v.result, resultPct: v.resultPct })),
    ...agg.map((a) => ({ key: `agg:${a.id}`, title: a.question, side: a.side, won: a.settled?.won ?? null, known: true, result: a.settled?.result ?? null, resultPct: a.settled?.result != null && a.cost ? a.settled.result / a.cost : null })),
  ];
  const shown = all ? ended : ended.slice(0, FIRST);
  return (
    <section className={m.settled} aria-label={t('settled.title')} data-testid="mine-settled">
      <h3>{t('settled.title')}</h3>
      {shown.map((e) => (
        <div key={e.key} className={m.ended}>
          <span>
            <b>{e.title}</b>
            <small>{[e.side, e.won === null ? t('settled.ended') : e.won ? t('settled.won') : t('settled.lost')].filter(Boolean).join(' · ')}</small>
          </span>
          {e.known ? (
            <>
              <span className={`${m.num} ${tone(e.result, m.up, m.down)}`}>{e.result !== null ? signedUsd(e.result) : '—'}</span>
              <span className={`${m.num} ${tone(e.result, m.up, m.down)}`}>{e.resultPct !== null ? signedPct(e.resultPct) : ''}</span>
            </>
          ) : (
            <span className={m.unknown} data-testid="settled-unknown">
              {t('settled.unknown')}
              <Info label={t('settled.unknownAbout')} align="end">
                {t('settled.unknownWhy')}
              </Info>
            </span>
          )}
        </div>
      ))}
      {!all && ended.length > FIRST && (
        <button type="button" className={m.more} onClick={() => setAll(true)}>
          {t('settled.more', { count: ended.length })}
        </button>
      )}
    </section>
  );
}

