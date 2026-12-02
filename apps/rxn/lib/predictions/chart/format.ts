/**
 * Numbers in fixed-width slots: a figure that changes never moves the words beside it. Every digit takes the width of
 * the widest digit (on the page — `font-variant-numeric: tabular-nums`; on a canvas — `drawTabular` in the
 * components), and padding is a figure space (U+2007), which is exactly one digit wide.
 */

export type Lang = 'en' | 'uk';

export const FIGURE_SPACE = ' ';
export const MINUS = '−';

const LOCALE: Record<Lang, string> = { en: 'en-US', uk: 'uk-UA' };

const formats = new Map<string, Intl.NumberFormat>();
function nf(lang: Lang, digits: number): Intl.NumberFormat {
  const key = `${lang}:${digits}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: true });
    formats.set(key, f);
  }
  return f;
}

/** Ukrainian groups thousands with a narrow no-break space; on a chart every separator stays one plain no-break space. */
function plain(s: string): string {
  return s.replace(/[  ]/g, ' ').replace(/-/g, MINUS);
}

/** How many decimals a price wants: cents above a dollar, enough to see a move below one. */
export function priceDigits(price: number): number {
  const a = Math.abs(price);
  if (!Number.isFinite(a) || a >= 1) return 2;
  if (a >= 0.01) return 4;
  if (a >= 0.0001) return 6;
  return 8;
}

/** A number with a fixed count of decimals in the interface's language. */
export function number(v: number, lang: Lang, digits: number): string {
  if (!Number.isFinite(v)) return '—';
  return plain(nf(lang, digits).format(v));
}

/** A dollar price: `$67,420.50`, `67 420,50 $`. */
export function usd(v: number, lang: Lang, digits: number = priceDigits(v)): string {
  if (!Number.isFinite(v)) return '—';
  const n = number(Math.abs(v), lang, digits);
  const sign = v < 0 ? MINUS : '';
  return lang === 'uk' ? `${sign}${n} $` : `${sign}$${n}`;
}

/** A signed distance in dollars, a true minus below zero: `+$12.40`, `−$3.10`. Zero is `±$0.00`. */
export function signedUsd(v: number, lang: Lang, digits: number): string {
  if (!Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? MINUS : '±';
  const n = number(Math.abs(v), lang, digits);
  return lang === 'uk' ? `${sign}${n} $` : `${sign}$${n}`;
}

/**
 * A chance as whole percent in a three-digit slot: `  7%`, ` 62%`, `100%`. Above 0 and below 1 it never
 * rounds to 0 % or 100 % — a side that can still win or lose never reads as settled.
 */
export function percent(p: number): string {
  if (!Number.isFinite(p)) return `${FIGURE_SPACE}${FIGURE_SPACE}—`;
  let n = Math.round(Math.min(1, Math.max(0, p)) * 100);
  if (p > 0 && n === 0) n = 1;
  if (p < 1 && n === 100) n = 99;
  return `${String(n).padStart(3, FIGURE_SPACE)}%`;
}

/** A countdown that keeps its width: `04:07`, `00:00`; from an hour — `1:04:07`. Never below zero. */
export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** A clock time of the day, 24 h, in the viewer's zone: `14:05`. */
export function clock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** A pool or a bet in short dollars, fixed to one decimal above a thousand: `$840`, `$12.4K`, `$1.2M`. */
export function compactUsd(v: number, lang: Lang): string {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const [n, unit] = a >= 1e6 ? [a / 1e6, lang === 'uk' ? ' млн' : 'M'] : a >= 1e3 ? [a / 1e3, lang === 'uk' ? ' тис.' : 'K'] : [a, ''];
  const digits = unit ? 1 : 0;
  const body = `${number(n, lang, digits)}${unit}`;
  return lang === 'uk' ? `${body} $` : `$${body}`;
}

/** The cells a canvas draws a string in: each digit in a slot of the widest digit, everything else at its own width. */
export function tabularCells(text: string): { ch: string; digit: boolean }[] {
  return [...text].map((ch) => ({ ch, digit: (ch >= '0' && ch <= '9') || ch === FIGURE_SPACE }));
}

/** The width of a string in tabular cells, given the digit slot and a measure of the other characters. */
export function tabularWidth(text: string, digitWidth: number, measure: (ch: string) => number): number {
  let w = 0;
  for (const c of tabularCells(text)) w += c.digit ? digitWidth : measure(c.ch);
  return w;
}
