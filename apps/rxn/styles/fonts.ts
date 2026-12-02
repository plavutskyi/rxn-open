import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n/config';
import { Geist, Geist_Mono, Hubot_Sans, Mona_Sans } from 'next/font/google';
import localFont from 'next/font/local';

/**
 * RXN's two faces: Hubot Sans for words, sums and buttons, Mona Sans for everything else.
 * Neither has Cyrillic, so a Ukrainian letter falls to Geist before the metric fallback; Latin letters keep their own
 * faces. Geist Mono stays for code (`--font-mono`). The files are served from this site, so the page loads no font from
 * anywhere else.
 */
const display = Hubot_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font-display', display: 'swap' });
const ui = Mona_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font-ui', display: 'swap' });
const cyrillic = Geist({ subsets: ['cyrillic'], display: 'swap', adjustFontFallback: false, preload: false });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap', preload: false });
/**
 * Mona Sans's own figures, tabular by default (`scripts/figures-font.py`, 4 KB): the scalper's book and tape draw
 * on a canvas, which has no `font-variant-numeric`, so they set their figures in this face and every figure on the Scalp
 * view — canvas, ladder, positions — is the same Mona Sans with `tnum`. Figures and their signs only: letters fall to
 * Mona Sans. Loaded where it is used.
 */
const figures = localFont({ src: './rxn-figures.woff2', variable: '--font-figures', display: 'swap', preload: false, weight: '200 900', adjustFontFallback: false });

/**
 * The faces a language's own script falls to: the system's — Chinese, Korean and Japanese are too large to serve.
 * Each platform's first, then Noto for the rest. Latin letters and figures keep RXN's faces.
 */
const SCRIPT_FACES: Readonly<Partial<Record<Locale, readonly string[]>>> = {
  zh: ['"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', '"Noto Sans SC"', '"Source Han Sans SC"'],
  ko: ['"Apple SD Gothic Neo"', '"Malgun Gothic"', '"Noto Sans KR"', '"Source Han Sans KR"'],
  ja: ['"Hiragino Sans"', '"Hiragino Kaku Gothic ProN"', '"Yu Gothic UI"', '"Meiryo"', '"Noto Sans JP"'],
};

/** A face's stack with the Cyrillic face right after the face itself, then the language's script, ahead of the metric fallback. */
function withScripts(stack: string, locale: Locale): string {
  const [face, ...rest] = stack.split(',').map((part) => part.trim());
  return [face, cyrillic.style.fontFamily, ...(SCRIPT_FACES[locale] ?? []), ...rest].join(', ');
}

/** For the root element in `locale`: the classes that load the faces, and the stacks the CSS reads. */
export function fontsOf(locale: Locale): Readonly<{ className: string; style: CSSProperties }> {
  return {
    className: `${display.variable} ${ui.variable} ${mono.variable} ${figures.variable}`,
    style: { ['--font-display' as string]: withScripts(display.style.fontFamily, locale), ['--font-ui' as string]: withScripts(ui.style.fontFamily, locale) },
  };
}
