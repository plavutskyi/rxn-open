/**
 * An article of rxn.gg/news in another language: its words only — title, description, the lead's figure and
 * label, the picture's words, its corrections and body. Everything else is the English original's and stays there:
 * its facts and their sources, its times, its approval, its market. A translation is never approved on its own: the
 * owner's one «yes» is for the English article, and a translation that passes the checks here follows it.
 *
 * A file, `content/news/<lang>/<slug>.md` (or the same in Upstash, `redis-store.ts`), is JSON between two `---` lines,
 * then the body:
 *
 *     ---
 *     { "slug": "…", "locale": "uk", "of": "<the original's fingerprint>", "translated": { "by": "…", "at": "…" },
 *       "title": "…", "description": "…", "lead": { "value": "$4,5 млрд", "label": "…" }, "imageAlt": null, "corrections": [] }
 *     ---
 *     Перший абзац…
 *
 * **The checks** (`checkTranslation`), whoever translated it — a person or a model:
 * - every number is the original's: each figure of the translation reads (in its language, `numbers.ts`) as a figure of
 *   the English text, and each figure of the English text is in the translation; a bare count too, but for the small
 *   ones a day or a month is written with;
 * - the same tickers (`$NVDA`), markets (`xyz:CL`), code and links; the same headings, figures and details blocks;
 * - the desk's rules in the language: no promise of money, no «risk-free», no multiplier, no leverage in a headline;
 * - it is in that language and not the English text left as it was.
 *
 * **Fresh or not.** `of` is the fingerprint of the English words it was made from (`fingerprintOf`). When the original
 * changes — a correction — the translation no longer matches and is not shown: the page gives the English text, marked,
 * until a new translation comes. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { isLocale, type Locale } from '../../i18n/config.ts';
import { type Article, BANNED, numbersIn, readNumber } from './article.ts';
import { renderMarkdown } from './markdown.ts';
import { numbersSaid, sameNumber } from './numbers.ts';

export type Translation = Readonly<{
  slug: string;
  locale: Locale;
  /** The fingerprint of the English words it was made from. */
  of: string;
  /** Who translated and when: a model's id or a person. */
  translated: Readonly<{ by: string; at: string }>;
  title: string;
  description: string;
  lead: Readonly<{ value: string; label: string }> | null;
  imageAlt: string | null;
  /** The corrections' words, one for each of the original's, in its order. */
  corrections: readonly string[];
  body: string;
}>;

export class TranslationError extends Error {
  constructor(where: string, why: string) {
    super(`${where}: ${why}`);
    this.name = 'TranslationError';
  }
}

/** The English words a translation is made from, as one fingerprint: a change of any of them makes it stale. */
export function fingerprintOf(a: Pick<Article, 'title' | 'description' | 'lead' | 'image' | 'art' | 'corrections' | 'body'>): string {
  const words = JSON.stringify([a.title, a.description, a.lead?.value ?? null, a.lead?.label ?? null, a.image?.alt ?? a.art?.alt ?? null, a.corrections.map((c) => c.text), a.body.trim()]);
  return createHash('sha256').update(words, 'utf8').digest('hex').slice(0, 16);
}

/** Whether `t` was made from the article as it stands now. */
export const isFresh = (t: Translation, a: Article): boolean => t.slug === a.slug && t.of === fingerprintOf(a);

/**
 * Words the desk never writes, in each language: promises of money, «without risk», getting rich, airdrops. The English list (`BANNED`) holds in every language too.
 */
export const BANNED_IN: Readonly<Record<Exclude<Locale, 'en'>, readonly RegExp[]>> = {
  uk: [/гарантован/iu, /без\s+ризику/iu, /пасивн\S*\s+дох/iu, /розбагат/iu, /а[ії]рдроп|ейрдроп/iu, /ікс[иі]в?\b/iu],
  ru: [/гарантирован/iu, /без\s+риска/iu, /пассивн\S*\s+доход/iu, /разбогат/iu, /аирдроп|эйрдроп/iu, /иксы/iu],
  es: [/garantizad/iu, /sin\s+riesgo/iu, /hazte\s+rico/iu, /ingresos?\s+pasivos?/iu],
  tr: [/garanti/iu, /kesin\s+kazan/iu, /zengin\s+ol/iu, /risksiz/iu, /pasif\s+gelir/iu],
  zh: [/稳赚/u, /保本/u, /暴富/u, /百倍/u, /躺赚/u, /保证收益/u, /无风险/u, /空投/u],
  ko: [/원금\s?보장/u, /수익\s?보장/u, /대박/u, /무위험/u, /에어드[랍롭]/u],
  pt: [/garantid/iu, /dinheiro\s+f[aá]cil/iu, /fique\s+rico/iu, /sem\s+risco/iu, /renda\s+passiva/iu],
  vi: [/đảm\s+bảo\s+lợi\s+nhuận/iu, /không\s+(?:có\s+)?rủi\s+ro/iu, /làm\s+giàu/iu, /thu\s+nhập\s+thụ\s+động/iu],
  ja: [/確実に儲/u, /元本保証/u, /利益保証/u, /ノーリスク/u, /リスクなし/u, /爆益/u, /億り人/u, /エアドロップ/u],
  id: [/dijamin\s+untung/iu, /keuntungan\s+dijamin/iu, /tanpa\s+risiko/iu, /cepat\s+kaya/iu, /penghasilan\s+pasif/iu],
  fr: [/garanti/iu, /sans\s+risque/iu, /deven(?:ez|ir)\s+riche/iu, /argent\s+facile/iu, /revenus?\s+passifs?/iu],
};

/**
 * A multiplier the way the languages write it: «10倍», «10배» — never in a headline (it reads as leverage). In the body a
 * plain ratio the English says too («20 times the loss limit») stays the language's own word; the numbers rule still holds.
 */
const MULTIPLIER = /\d+\s?(?:倍|배(?!\p{Script=Hangul}))/u;
/** Leverage, never in a headline. */
const LEVERAGE = /плеч|leverage|apalancamiento|kaldıraç|杠杆|레버리지|alavancagem|đòn bẩy|レバレッジ|levier/iu;

/** Each language's own letters: a translation is written in them, and is not the English text left as it was. */
const SCRIPT: Readonly<Record<Exclude<Locale, 'en'>, Readonly<{ must: RegExp; never?: RegExp }>>> = {
  uk: { must: /[іїєґ]/iu, never: /[ыэъё]/iu },
  ru: { must: /[ыэё]/iu, never: /[іїєґ]/iu },
  es: { must: /[ñáéíóú¿¡]/iu },
  tr: { must: /[ğışİçöü]/u },
  zh: { must: /\p{Script=Han}/u, never: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u },
  ko: { must: /\p{Script=Hangul}/u },
  pt: { must: /[ãõçâêô]/iu },
  vi: { must: /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu },
  ja: { must: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, never: /\p{Script=Hangul}/u },
  id: { must: /\b(?:yang|dan|di|untuk|dengan|dari)\b/iu },
  fr: { must: /[àâçéèêëîïôûùœ]/iu },
};

const TICKER = /\$[A-Z][A-Z0-9]{0,15}\b/g;
const MARKET_NAME = /\b[a-z]{1,8}:[A-Z0-9]{1,16}\b/g;
/** Inline code, never a fence's backticks. */
const CODE = /(?<!`)`(?!`)[^`\n]+`(?!`)/g;
const LINK = /\]\(([^)\s]+)\)/g;

const setOf = (re: RegExp, text: string, pick = (m: RegExpMatchArray) => m[0]) => new Set([...text.matchAll(re)].map(pick));
const missing = (want: ReadonlySet<string>, got: ReadonlySet<string>) => [...want].filter((x) => !got.has(x));

/** The shape of a body: its headings, its blocks of figures and details, its frames and a lesson's steps with theirs, in order — the same in every language. */
function shapeOf(body: string): string {
  return body
    .split('\n')
    .map((l) => (/^#{2,3}\s/.test(l) ? l.match(/^#+/)![0] : /^```(?:shot|step)\s/.test(l) ? `\`${l.slice(3).trim()}` : /^```(figures|details|steps|tip|warn|wrong)/.test(l) ? `\`${l.slice(3).split(' ')[0]}` : ''))
    .filter(Boolean)
    .join(' ');
}

/** The original's numbers: each as English writes it, read. */
function englishNumbers(text: string): { value: number; figure: boolean; raw: string }[] {
  /* «1 bp» is a basis point as «2 bps» are: read as one (the English rules count only «bps»). */
  return numbersIn(text.replace(/(\d)\s?bp\b/g, '$1 bps')).flatMap((raw) => {
    const read = readNumber(raw);
    return read ? [{ raw, value: read.value, figure: /[$%KMBT.]|bps/.test(raw) }] : [];
  });
}

/** A bare count small enough to be a day or a month — «3 листопада», «11月3日» — or a year the original names. */
const calendarish = (value: number, english: string) => (Number.isInteger(value) && value >= 0 && value <= 31) || (Number.isInteger(value) && value >= 1900 && value <= 2100 && english.includes(String(value)));

const str = (value: unknown, where: string, { min = 1, max = 10_000 } = {}): string => {
  if (typeof value !== 'string') throw new TranslationError(where, 'must be text');
  const text = value.trim();
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new TranslationError(where, 'a control character');
  if ([...text].length < min || [...text].length > max) throw new TranslationError(where, `must be ${min}–${max} characters, is ${[...text].length}`);
  return text;
};

/** The words of a translation a reader sees. */
const wordsOf = (t: Pick<Translation, 'title' | 'description' | 'lead' | 'imageAlt' | 'corrections' | 'body'>) => [t.title, t.description, t.lead?.value ?? '', t.lead?.label ?? '', t.imageAlt ?? '', ...t.corrections, t.body];

/**
 * A translation of `original` from its fields and body, checked; throws a TranslationError naming what broke. `fresh` —
 * whether it must be made from the original as it stands now (a new translation must; one read back may be stale).
 */
export function checkTranslation(original: Article, raw: Record<string, unknown>, body: string, { fresh = false } = {}): Translation {
  const where = `${original.slug} (${String(raw.locale)})`;
  if (raw.slug !== original.slug) throw new TranslationError(where, `is of «${String(raw.slug)}», not of «${original.slug}»`);
  if (!isLocale(raw.locale) || raw.locale === 'en') throw new TranslationError(where, 'locale: one of the site’s languages other than English');
  const locale = raw.locale;
  const of = str(raw.of, `${where}: of`, { max: 64 });
  if (fresh && of !== fingerprintOf(original)) throw new TranslationError(where, 'is of an older version of the article');
  const tr = (raw.translated ?? {}) as Record<string, unknown>;
  const translated = { by: str(tr.by, `${where}: translated.by`, { max: 80 }), at: str(tr.at, `${where}: translated.at`, { max: 24 }) };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(translated.at)) throw new TranslationError(`${where}: translated.at`, 'a UTC time as 2026-11-04T10:00:00Z');
  const title = str(raw.title, `${where}: title`, { min: 6, max: 120 });
  const description = str(raw.description, `${where}: description`, { min: 30, max: 200 });
  let lead: Translation['lead'] = null;
  if (original.lead) {
    const o = (raw.lead ?? {}) as Record<string, unknown>;
    lead = { value: str(o.value, `${where}: lead.value`, { max: 20 }), label: str(o.label, `${where}: lead.label`, { max: 70 }) };
  } else if (raw.lead) throw new TranslationError(`${where}: lead`, 'the original has none');
  const imageAlt = original.image || original.art ? str(raw.imageAlt, `${where}: imageAlt`, { min: 5, max: 200 }) : null;
  const corrections = ((raw.corrections ?? []) as unknown[]).map((c, i) => str(c, `${where}: corrections[${i}]`, { max: 500 }));
  if (corrections.length !== original.corrections.length) throw new TranslationError(`${where}: corrections`, `the original has ${original.corrections.length}`);
  const text = body.trim();
  if (text.length < 100) throw new TranslationError(`${where}: body`, 'too short to be the article');
  renderMarkdown(text, `${where}: body`);
  const t: Translation = { slug: original.slug, locale, of, translated, title, description, lead, imageAlt, corrections, body: text };

  const words = wordsOf(t);
  const all = words.join('\n');
  const englishAll = [original.title, original.description, original.lead?.value ?? '', original.lead?.label ?? '', original.image?.alt ?? '', ...original.corrections.map((c) => c.text), original.body].join('\n');

  /* In its language, not the English left as it was. */
  const script = SCRIPT[locale as Exclude<Locale, 'en'>];
  if (!script.must.test(all) || (script.never && script.never.test(all))) throw new TranslationError(where, `is not written in ${locale}`);
  if (text === original.body.trim() || title === original.title) throw new TranslationError(where, 'is the English text');

  /* The desk's rules. */
  for (const w of words) {
    const bad = [...BANNED, ...BANNED_IN[locale as Exclude<Locale, 'en'>]].find((re) => re.test(w));
    if (bad) throw new TranslationError(`${where}: words`, `says what the desk never writes (${bad})`);
  }
  if (LEVERAGE.test(title) || MULTIPLIER.test(title) || /\d+\s?[x×]/iu.test(title)) throw new TranslationError(`${where}: title`, 'no leverage or multiplier in a headline');

  /* The same shape, tickers, markets, code and links. */
  if (shapeOf(text) !== shapeOf(original.body)) throw new TranslationError(`${where}: body`, `its headings and blocks are not the original’s (${shapeOf(text)} ≠ ${shapeOf(original.body)})`);
  for (const [name, re, pick] of [
    ['ticker', TICKER, undefined],
    ['market', MARKET_NAME, undefined],
    ['code', CODE, undefined],
    ['link', LINK, (m: RegExpMatchArray) => m[1]!],
  ] as const) {
    const want = setOf(re, englishAll, pick);
    const got = setOf(re, all, pick);
    const lost = missing(want, got);
    const added = missing(got, want);
    if (lost.length) throw new TranslationError(where, `the ${name} ${lost.map((x) => `«${x}»`).join(', ')} of the original is not in it`);
    if (added.length) throw new TranslationError(where, `the ${name} ${added.map((x) => `«${x}»`).join(', ')} is not the original’s`);
  }

  /* Every number the original's, and every figure of the original there. */
  const english = englishNumbers(englishAll);
  const said = words.flatMap((w) => numbersSaid(w, locale));
  for (const n of said) {
    if (!n.figure && calendarish(n.value, englishAll)) continue;
    if (!english.some((e) => sameNumber(e.value, n.value))) throw new TranslationError(`${where}: numbers`, `«${n.raw}» is not a number of the original`);
  }
  for (const e of english) {
    if (!e.figure && calendarish(e.value, englishAll)) continue;
    if (!said.some((n) => sameNumber(e.value, n.value))) throw new TranslationError(`${where}: numbers`, `the original’s «${e.raw}» is not in it`);
  }
  if (lead && original.lead) {
    const v = readNumber(original.lead.value)?.value;
    const got = numbersSaid(lead.value, locale);
    if (v === undefined || got.length !== 1 || !sameNumber(v, got[0]!.value)) throw new TranslationError(`${where}: lead.value`, `«${lead.value}» is not «${original.lead.value}»`);
  }
  return t;
}

/** A translation file: JSON between `---` lines, then the body. */
export function parseTranslation(original: Article, file: string, where = 'translation', opts: { fresh?: boolean } = {}): Translation {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(file);
  if (!m) throw new TranslationError(where, 'a file starts with its fields as JSON between two «---» lines');
  let raw: unknown;
  try {
    raw = JSON.parse(m[1]!);
  } catch (error) {
    throw new TranslationError(where, `fields are not JSON (${(error as Error).message})`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TranslationError(where, 'fields are one JSON object');
  return checkTranslation(original, raw as Record<string, unknown>, m[2]!, opts);
}

/** The slug a translation file names, before it is checked against its original. */
export function slugOfFile(file: string): string | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(file);
  try {
    const raw = m ? (JSON.parse(m[1]!) as Record<string, unknown>) : null;
    return typeof raw?.slug === 'string' ? raw.slug : null;
  } catch {
    return null;
  }
}

/** A translation as its file. */
export function translationFileOf(t: Translation): string {
  const { body, ...fields } = t;
  return `---\n${JSON.stringify(fields, null, 2)}\n---\n${body}\n`;
}
