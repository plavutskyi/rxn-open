/**
 * The numbers a translated article says, read as its language writes them: `$4,5 млрд`, `45億ドル`, `%43`,
 * `580 jt`, `0,5 б. п.`. A translation may write a number the way its readers do — the site's own numbers do
 * (`i18n/format.ts`) — but never another number: `translation.ts` checks every one against the English original's.
 *
 * Each language reads only its own separators (Intl's, `LOCALE_INFO.intl`) and its own scale words. A Latin letter that
 * means another scale in the language is that language's: in Indonesian `M` is a *miliar* (1e9), in Spanish `B` is a
 * *billón* (1e12), in Turkish `B` is a *bin* (1e3) — so an English `$580M` left in an Indonesian text reads as 580e9 and
 * stops the translation, as it would mislead its reader. Pure; relative imports only.
 */

import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';

/** A number as a text says it: what it reads as, and whether it is a figure (a unit, a sign of money, a decimal) or a bare count. */
export type Said = Readonly<{ raw: string; value: number; figure: boolean }>;

type Scale = readonly (readonly [word: string, factor: number])[];

const EN_LETTERS: Scale = [
  ['thousand', 1e3],
  ['million', 1e6],
  ['billion', 1e9],
  ['trillion', 1e12],
  ['K', 1e3],
  ['M', 1e6],
  ['B', 1e9],
  ['T', 1e12],
];

/** Each language's words for a thousand, a million…, longest first where one begins another. */
const SCALES: Readonly<Record<Locale, Scale>> = {
  en: EN_LETTERS,
  uk: [['тис.', 1e3], ['тис', 1e3], ['млн', 1e6], ['млрд', 1e9], ['трлн', 1e12], ...EN_LETTERS],
  ru: [['тыс.', 1e3], ['тыс', 1e3], ['млн', 1e6], ['млрд', 1e9], ['трлн', 1e12], ...EN_LETTERS],
  es: [['mil millones', 1e9], ['mil M', 1e9], ['millones', 1e6], ['millón', 1e6], ['billones', 1e12], ['billón', 1e12], ['mil', 1e3], ['K', 1e3], ['M', 1e6], ['B', 1e12]],
  tr: [['milyar', 1e9], ['milyon', 1e6], ['trilyon', 1e12], ['bin', 1e3], ['Mlr', 1e9], ['Mr', 1e9], ['Mn', 1e6], ['Tn', 1e12], ['B', 1e3]],
  pt: [['milhões', 1e6], ['milhão', 1e6], ['bilhões', 1e9], ['bilhão', 1e9], ['trilhões', 1e12], ['trilhão', 1e12], ['mil', 1e3], ['mi', 1e6], ['bi', 1e9], ['tri', 1e12], ['K', 1e3], ['M', 1e6], ['B', 1e9]],
  vi: [['nghìn tỷ', 1e12], ['ngàn tỷ', 1e12], ['nghìn', 1e3], ['ngàn', 1e3], ['triệu', 1e6], ['tỷ', 1e9], ['NT', 1e12], ['Tr', 1e6], ['N', 1e3], ['T', 1e9]],
  id: [['ribu', 1e3], ['juta', 1e6], ['miliar', 1e9], ['triliun', 1e12], ['rb', 1e3], ['jt', 1e6], ['M', 1e9], ['T', 1e12]],
  zh: [['万亿', 1e12], ['千', 1e3], ['万', 1e4], ['亿', 1e8], ...EN_LETTERS],
  ja: [['千', 1e3], ['万', 1e4], ['億', 1e8], ['兆', 1e12], ...EN_LETTERS],
  ko: [['천', 1e3], ['만', 1e4], ['억', 1e8], ['조', 1e12], ...EN_LETTERS],
  // French: a *billion* is 1e12, as Spanish *billón*; a thousand million is a *milliard* (`Md`).
  fr: [['milliards', 1e9], ['milliard', 1e9], ['millions', 1e6], ['million', 1e6], ['billions', 1e12], ['billion', 1e12], ['Mds', 1e9], ['Md', 1e9], ['k', 1e3], ['K', 1e3], ['M', 1e6]],
};

/** Basis points, in the words the languages write them: a ten-thousandth each. */
const BPS = [
  'bps', 'bp', 'б. п.', 'б.п.', 'п. б.', 'pbs', 'pb', 'baz puan', '个基点', '基点', 'ベーシスポイント', '베이시스포인트', '베이시스 포인트', 'điểm cơ bản', 'basis poin',
  'базисний пункт', 'базисні пункти', 'базисних пункти', 'базисних пунктів', 'базисного пункту',
  'базисный пункт', 'базисных пункта', 'базисных пунктов', 'базисного пункта',
  'punto básico', 'puntos básicos', 'ponto-base', 'pontos-base', 'ponto base', 'pontos base', 'ponto básico', 'pontos básicos',
];

const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Seps = Readonly<{ decimal: string; group: string }>;
const sepsCache = new Map<Locale, Seps>();
/** The language's decimal mark and its group mark, as Intl writes them; a space of any width is a space. */
function sepsOf(locale: Locale): Seps {
  let s = sepsCache.get(locale);
  if (!s) {
    const parts = new Intl.NumberFormat(LOCALE_INFO[locale].intl).formatToParts(1234567.5);
    const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
    const g = parts.find((p) => p.type === 'group')?.value ?? ',';
    s = { decimal, group: /\s/.test(g) ? '   ' : g };
    sepsCache.set(locale, s);
  }
  return s;
}

/** What is never a number of the article: a time, a day written in figures, round the clock, a link, code. */
function plainFor(text: string): string {
  return text
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/`[^`]*`/g, ' ')
    .replace(/^\s*\d+\.\s/gm, ' ')
    .replace(/\b\d{4}-\d{2}-\d{2}(?:T[\d:]+Z)?\b/g, ' ')
    .replace(/\b\d{1,2}[./]\d{1,2}[./](?:19|20)\d{2}\b/g, ' ')
    .replace(/(?<!\d)(?:[01]?\d|2[0-4]):[0-5]\d(?!\d)/g, ' ')
    .replace(/24\s?[/／]\s?7|7\s?[/／]\s?24/g, ' ')
    .replace(/365\s?(?:日|일|ngày|hari|днів|дней|días|dias|gün)/g, ' ')
    .replace(/(?:Items?|пункт[иі]?|пункты?|ítems?|ítem|maddeler?|madde|项目|項目|항목|mục|butir|itens?)\s?\d{1,2}[.,]\d{2}(?:\s?(?:і|и|y|ve|和|및|và|dan|e|и|と)\s?\d{1,2}[.,]\d{2})*/giu, ' ')
    .replace(/\b(?:\d{1,2}-[A-Z]|[A-Z]-\d{1,2})(?:\/A)?\b/g, ' ');
}

/**
 * A word of letters ends where its own script's letters end: «млрд» is not «млрдх», but a Korean particle may follow
 * «bp» («2bp는»). A long word may carry a suffix — Turkish attaches one («4,5 milyarlık», «470 milyonla») — a short one
 * may not («bin» is not «bina»).
 */
function bounded(w: string): string {
  if (!/\p{L}$/u.test(w)) return reEsc(w);
  if (/^\p{Script=Cyrillic}/u.test(w)) return `${reEsc(w)}(?![\\p{Script=Cyrillic}0-9])`;
  if (/^\p{Script=Latin}/u.test(w)) return [...w].length >= 6 ? reEsc(w) : `${reEsc(w)}(?![\\p{Script=Latin}0-9])`;
  return reEsc(w);
}

const tokenCache = new Map<Locale, RegExp>();
function tokenOf(locale: Locale): RegExp {
  let re = tokenCache.get(locale);
  if (!re) {
    const { decimal, group } = sepsOf(locale);
    const scales = [...SCALES[locale]].sort((a, b) => b[0].length - a[0].length);
    const word = scales.map(([w]) => bounded(w)).join('|');
    const unit = ['%', ...BPS].map((w) => bounded(w)).join('|');
    const number = `\\d+(?:[${reEsc(group)}]\\d{3}(?!\\d))*(?:${reEsc(decimal)}\\d+)?`;
    re = new RegExp(`(?<![A-Za-z0-9_.,\\-\\u00a0\\u202f])([-+−]?)(\\$\\s?)?(%\\s?)?(${number})(?:\\s?(${word}))?(?:\\s?(${unit}))?`, 'gu');
    tokenCache.set(locale, re);
  }
  re.lastIndex = 0;
  return re;
}

/** Every number `text` says in `locale`, as it reads. */
export function numbersSaid(text: string, locale: Locale): Said[] {
  const { decimal, group } = sepsOf(locale);
  const scale = new Map(SCALES[locale]);
  const out: Said[] = [];
  for (const m of plainFor(text).matchAll(tokenOf(locale))) {
    const [raw, sign, dollar, pre, digits, scaleWord, unit] = m;
    const plain = digits!.replace(new RegExp(`[${reEsc(group)}]`, 'g'), '').replace(decimal, '.');
    let value = Number(plain);
    if (!Number.isFinite(value)) continue;
    if (scaleWord) value *= scale.get(scaleWord) ?? 1;
    const percent = Boolean(pre) || unit === '%';
    if (percent) value /= 100;
    else if (unit) value /= 10_000;
    if (sign === '-' || sign === '−') value = -value;
    out.push({ raw: raw!.trim(), value, figure: Boolean(dollar || pre || unit || scaleWord || digits!.includes(decimal)) });
  }
  return out;
}

/** Whether two numbers are the same as written: `$4.5B` and `45億`, `43%` and `%43`. A sign said in words («down») is no sign. */
export const sameNumber = (a: number, b: number): boolean => Math.abs(Math.abs(a) - Math.abs(b)) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9 + 1e-12;
