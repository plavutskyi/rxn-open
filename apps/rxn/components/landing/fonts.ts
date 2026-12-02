import type { CSSProperties } from 'react';
import { Geist } from 'next/font/google';
import { faceOf } from '@/lib/landing';

/**
 * The landing's face where its language writes Cyrillic: Hubot Sans and Mona Sans have no Cyrillic, so a
 * Ukrainian or Russian heading fell to Geist letter by letter — «NVDA» in one face, «В НЕДІЛЮ» in another, on one line.
 * There the whole page body is set in Geist, its Latin letters too, so every line is one face. Loaded only where used.
 */
const geist = Geist({ subsets: ['latin', 'cyrillic'], display: 'swap', preload: false, variable: '--font-landing' });

const STACK = 'var(--font-landing), system-ui, sans-serif';

/**
 * Chinese, Japanese and Korean headings in the system's own face, their Latin letters too: the system's heaviest weight
 * stands beside its own Latin, where Hubot Sans at 900 beside it made «BTCを» look patched together.
 */
const CJK_DISPLAY: Readonly<Record<string, string>> = {
  zh: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Source Han Sans SC", system-ui, sans-serif',
  ja: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Yu Gothic", "Meiryo", "Noto Sans JP", system-ui, sans-serif',
  ko: '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Source Han Sans KR", system-ui, sans-serif',
};

/** For the landing's `<main>` in `locale`: the face's class and the stacks the page's CSS reads, or nothing. */
export function landingFace(locale: string, className?: string): Readonly<{ className?: string; style?: CSSProperties }> {
  const cjk = CJK_DISPLAY[locale];
  if (cjk) return { className, style: { ['--font-display' as string]: cjk } };
  if (faceOf(locale) !== 'geist') return { className };
  return { className: className ? `${geist.variable} ${className}` : geist.variable, style: { fontFamily: STACK, ['--font-display' as string]: STACK, ['--font-ui' as string]: STACK } };
}
