'use client';

import { useT } from '@/i18n/client';
import { VENUE_RULES } from '@/lib/network';
import { markWords, refusalWords, sendWords } from '@/lib/venue-rules/words';
import type { MarketVerdict } from '@/lib/venue-rules/verdict';
import s from './venue-marks.module.css';

/**
 * Hyperliquid's own rules beside a market's name: a small mark for each — «Hyperp», «Isolated only»,
 * «Reduce-only», «Not permitted» — its sentence a tap or a hover away, and under them the one sentence of why an order
 * would not go — or, for a close on a venue that takes nothing that opens from this account, that it goes reduce-only.
 * Ready for a ticket or a header: hand it the verdict (`lib/venue-rules/verdict.ts` `marketVerdict`) and it draws; with
 * no mark and no refusal, or where the build does not say these rules (`RXN_VENUE_RULES`), it draws nothing.
 */
export function VenueMarks({ verdict, refusal = true }: Readonly<{ verdict: MarketVerdict | null; refusal?: boolean }>) {
  const t = useT('venueRules');
  if (!VENUE_RULES || !verdict) return null;
  const marks = markWords(verdict, t);
  const refused = refusal ? (refusalWords(verdict, t) ?? sendWords(verdict, t)) : null;
  if (marks.length === 0 && !refused) return null;
  return (
    <span className={s.rules} data-testid="venue-rules">
      {marks.map((m) => (
        <details key={m.mark} className={s.mark} data-mark={m.mark}>
          <summary>{m.label}</summary>
          <span className={s.about}>{m.about}</span>
        </details>
      ))}
      {refused && (
        <span className={s.refusal} role="status" data-testid="venue-refusal">
          {refused}
        </span>
      )}
    </span>
  );
}
