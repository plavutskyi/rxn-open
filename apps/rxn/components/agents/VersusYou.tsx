'use client';

import { useEffect, useState } from 'react';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { useFormat } from '@/i18n/client';
import { format, type Values } from '@/i18n/icu';
import { pnlOf, returnOf } from '@/lib/agents/format';
import { ME_EVENT, type Me } from '@/lib/versus/client';
import { micro, pct, scoreOf } from './versus-figures';
import type { PlayWords } from './VersusPlay';
import s from './agents.module.css';
import a from './arena.module.css';
import v from './versus.module.css';

/**
 * One's own row of rxn.gg/agents/arena/versus's table, under the rows it lists when one stands below them: the
 * same figures in the same columns, marked «You». It asks the server nothing of its own — the entry card (`VersusPlay`)
 * hands over each week it reads (`ME_EVENT`). Nothing while one has no entry, no place yet, or a place the table lists.
 */
export function VersusYou({ locale, top, words }: { locale: Locale; top: number; words: PlayWords['table'] }) {
  const f = useFormat();
  const intl = LOCALE_INFO[locale].intl;
  const say = (text: string, values?: Values) => format(text, values, intl);
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    const heard = (event: Event) => setMe((event as CustomEvent<Me | null>).detail ?? null);
    window.addEventListener(ME_EVENT, heard);
    return () => window.removeEventListener(ME_EVENT, heard);
  }, []);
  const row = me?.row ?? null;
  if (!me || !row || row.place <= top) return null;
  const r = row.run;
  const tone = r.returnBps > 0 ? s.up : r.returnBps < 0 ? s.down : '';
  return (
    <tbody className={v.ownRow}>
      <tr className={v.gap} aria-hidden="true">
        <td colSpan={6}>…</td>
      </tr>
      <tr className={r.ended ? a.unranked : ''} data-kind="person" data-testid="versus-you">
        <td className={a.place} data-label={words.place}>
          {row.place}
        </td>
        <th scope="row" className={a.agent}>
          <span className={v.person}>{me.name}</span>
          <span className={a.chips}>
            <span className={`${a.chip} ${v.chipYou}`}>{words.you}</span>
            <span className={`${a.chip} ${v.chipPerson}`}>{words.person}</span>
            {me.signed ? <span className={a.chip}>{words.signed}</span> : null}
            {row.beat ? (
              <span className={`${a.chip} ${v.chipBeat}`} title={words.beatHint}>
                {words.beat}
              </span>
            ) : null}
          </span>
          {r.ended ? <span className={a.note}>{say(words.stopped, { end: r.ended })}</span> : null}
        </th>
        <td className={`${a.figure} ${a.result}`} data-label={words.result}>
          <span className={tone}>{returnOf(r.returnBps, f)}</span>
          <span className={a.sub}>{pnlOf(micro(r.netUsd), f)}</span>
        </td>
        <td className={a.figure} data-label={words.drawdown}>
          {pct(r.drawdownBps, f)}
          <span className={a.sub}>{f.usd(r.drawdownUsd, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </td>
        <td className={`${a.figure} ${v.tradesCol}`} data-label={words.trades}>
          {f.number(r.trades)}
          {r.trades ? <span className={a.sub}>{say(words.split, { wins: r.wins, losses: r.losses })}</span> : null}
        </td>
        <td className={`${a.figure} ${a.sortino}`} data-label={words.score}>
          {r.score === null ? words.none : scoreOf(r.score, f)}
        </td>
      </tr>
    </tbody>
  );
}
