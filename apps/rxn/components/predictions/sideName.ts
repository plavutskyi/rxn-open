'use client';

import { useCallback } from 'react';
import { useT } from '@/i18n/client';
import { readLine } from '@/lib/predict-browse/lines';
import { readName } from '@/lib/predict-browse/names';
import { outcomeArt } from '@/lib/predictions/art';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { useOutcomeName } from './parts';

/**
 * A side's name on its button: a common word in the page's language («Over» — «Більше»); a name as the venue gives it
 * while it is short («DAL»); a long one, its team's letters — never a name cut with «…» where the price stands.
 */
export const buttonName = (event: PredictionEvent, label: string, said: (label: string) => string): string => (readName(label) ? said(label) : label.length <= 6 ? label : (outcomeArt(event, { label, fallback: false })?.text ?? label));

/**
 * An outcome's or a side's name as the showcase says it: a venue's common word — «Draw», «Other», «Yes»,
 * «Over», «Up», a bucket's «Below $60,000», a total's «Over 2.5», «Higher» — in the page's language; a level titled with
 * an arrow in words, as the tab says it (`useOutcomeName`); any other name — a team, a person — as the venue gives it.
 * `question` — the event's title.
 */
export function useSideName(question = ''): (label: string) => string {
  const b = useT('predictBrowse');
  const t = useT('predictions');
  const outcome = useOutcomeName(question);
  return useCallback(
    (label: string) => {
      const read = readName(label);
      if (read && 'word' in read) return b(`names.${read.word}`);
      if (read) return t(`side.${read.bound}`, { price: read.price });
      const line = readLine(label);
      if (line && 'word' in line) return b(`lines.${line.word}`);
      if (line) return b(`lines.${line.line}`, { line: line.value });
      return outcome(label);
    },
    [b, t, outcome],
  );
}
