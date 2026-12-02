'use client';

import type { ReactNode } from 'react';
import { useT } from '@/i18n/client';
import type { BotSide, BotType } from '@/lib/bots/board';
import s from './page.module.css';

/** Each kind's mark, on a bot's card and on the starts. */
export const GLYPH: Readonly<Record<BotType | 'sentence', ReactNode>> = {
  grid: <path d="M3 5h14M3 10h14M3 15h14M7 3v14M13 3v14" />,
  dca: <path d="M4 16v-4M8 16V9M12 16V7M16 16V4" />,
  mm: <path d="M3 7h6l2-3M17 13h-6l-2 3M3 10h14" />,
  trend: <path d="M3 15l5-5 3 3 6-7M13 6h4v4" />,
  earnings: <path d="M10 3l6 2.5v4.5c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V5.5z" />,
  legs: <path d="M5 4v12M15 4v12M5 8h10M5 12h10" />,
  copy: <path d="M4 14c3-1 4-6 7-6s3 3 5 2M4 17c3-1 4-6 7-6s3 3 5 2" />,
  sentence: <path d="M4 5h12M4 9h12M4 13h7M13 13l2 2 3-4" />,
};

/** Long or Short and its leverage, as one pill: «Long 3×». */
export function SidePill({ side, leverage }: { side: BotSide; leverage: number | null }) {
  const t = useT('bots');
  return (
    <span className={s.sidePill} data-side={side}>
      {t(`page.side.${side}`)}
      {leverage !== null && <> {leverage}×</>}
    </span>
  );
}
