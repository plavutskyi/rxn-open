'use client';

import { useT } from '@/i18n/client';
import { Info } from '../../Info';
import m from './money.module.css';

/**
 * AGG's mode beside a figure, in one word: «Paper» — AGG's «Paper trading», made-up money; «Unknown» — the mode was not
 * read, so nothing is bought. What it means stays behind «i». Real money carries no tag.
 */
export function ModeTag({ mode, testId }: { mode: 'paper' | 'unknown'; testId?: string }) {
  const t = useT('predictMoney');
  const word = mode === 'paper' ? t('mode.paper') : t('mode.unknown');
  return (
    <span className={m.paperTag} data-testid={testId} data-mode={mode}>
      {word}
      <Info label={word} align="end">
        {mode === 'paper' ? t('mode.paperAbout') : t('mode.unknownAbout')}
      </Info>
    </span>
  );
}
