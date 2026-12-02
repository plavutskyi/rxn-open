/**
 * What makes a language whole: every key of English and no other, the same values asked for, the same marked
 * parts, the plural forms its own rules need, and no English left but names (`allowed.ts`). The test runs it on every live
 * language (`tests/i18n.test.mjs`); a translator runs it on theirs before it is live (`node i18n/check-lang.mjs uk`). Pure.
 */
import { ALLOWED_WORDS } from './allowed.ts';
import { LOCALE_INFO, type Locale } from './config.ts';
import { argumentsOf, tagsOf } from './icu.ts';

type Tree = { readonly [key: string]: string | Tree };

/** Every string of a dictionary by its dotted key. */
export function leaves(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === 'string') out[`${prefix}${key}`] = value;
    else Object.assign(out, leaves(value, `${prefix}${key}.`));
  }
  return out;
}

/** The scripts whose words are not Latin: a Latin word there is English left behind unless it is a name. */
const OWN_SCRIPT: readonly Locale[] = ['uk', 'ru', 'zh', 'ko', 'ja'];

const ALLOWED = new Set(ALLOWED_WORDS);

/** The Latin words of a text that are not on the list: what reads as English left behind. */
function strayWords(text: string, min: number): string[] {
  if (/^[a-z0-9-]+$/.test(text.trim())) return []; // a slug the page shows as an example of what to type
  return [...text.matchAll(/(?<![A-Za-z\d])[A-Za-z][A-Za-z'’-]*(?![A-Za-z\d])/gu)].map((m) => m[0].replace(/['’-]+$/, '')).filter((w) => w.length >= min && !ALLOWED.has(w) && !ALLOWED.has(w.split(/[-'’]/)[0]!));
}

/** A message without what is not words of a language: addresses, a path in the home folder (`~/.rxn/agent-key`), values, ICU's own words, marked parts' tags. */
function wordsOf(message: string): string {
  return message.replace(
    /https?:\/\/\S+|~\/[\w./-]*[\w/]|[a-z0-9.-]+\.(?:gg|io|com|xyz)\S*|(?<![\p{L}\d])\/[a-z]+|\{\s*\w+\s*\}|\{\s*\w+\s*,\s*(?:plural|select)\s*,|(?<![\p{L}])(?:zero|one|two|few|many|other|=\d+|[a-z_]+|[A-Z][A-Z_]+)(?=\s*\{)|<\/?[a-zA-Z][\w-]*>/gu,
    '',
  );
}

/** The plural forms a message names: `{n, plural, one {…} few {…} other {…}}` → one, few, other. */
function pluralForms(message: string): string[][] {
  const out: string[][] = [];
  const head = /\{\s*\w+\s*,\s*plural\s*,/g;
  for (let m = head.exec(message); m; m = head.exec(message)) {
    const forms: string[] = [];
    let depth = 0;
    let word = '';
    for (let i = m.index + m[0].length; i < message.length; i++) {
      const c = message[i];
      if (c === '{') {
        if (depth === 0 && word.trim()) forms.push(word.trim());
        depth++;
        word = '';
      } else if (c === '}') {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0) word += c;
    }
    out.push(forms);
  }
  return out;
}

/** What is wrong with `locale`'s dictionary against English's: one line a fault, nothing when it is whole. */
export function faultsOf(locale: Locale, own: Tree, english: Tree): string[] {
  const faults: string[] = [];
  const source = leaves(english);
  const mine = leaves(own);
  for (const key of Object.keys(source)) if (!(key in mine)) faults.push(`${key}: missing`);
  for (const key of Object.keys(mine)) if (!(key in source)) faults.push(`${key}: not in English`);
  const categories = new Intl.PluralRules(LOCALE_INFO[locale].intl).resolvedOptions().pluralCategories as string[];
  for (const [key, value] of Object.entries(mine)) {
    const en = source[key];
    if (en === undefined) continue;
    if (!value.trim()) {
      faults.push(`${key}: empty`);
      continue;
    }
    let args: string[];
    try {
      args = argumentsOf(value);
    } catch (error) {
      faults.push(`${key}: ${(error as Error).message}`);
      continue;
    }
    if (args.join() !== argumentsOf(en).join()) faults.push(`${key}: asks for {${args.join(', ')}}, English for {${argumentsOf(en).join(', ')}}`);
    if (tagsOf(value).join() !== tagsOf(en).join()) faults.push(`${key}: marks <${tagsOf(value).join('>, <')}>, English <${tagsOf(en).join('>, <')}>`);
    for (const forms of pluralForms(value)) {
      const named = forms.filter((f) => !f.startsWith('='));
      const stray = named.filter((f) => !categories.includes(f));
      const lacking = categories.filter((c) => !named.includes(c) && !(c === 'zero' || c === 'two'));
      if (stray.length) faults.push(`${key}: plural forms ${stray.join(', ')} are not ${locale}'s (${categories.join(', ')})`);
      if (lacking.length) faults.push(`${key}: plural lacks ${lacking.join(', ')}`);
    }
    if (locale !== 'en' && value === en && strayWords(wordsOf(value), 2).length) faults.push(`${key}: left in English «${value}»`);
    if (OWN_SCRIPT.includes(locale)) {
      const [left] = strayWords(wordsOf(value), 4);
      if (left) faults.push(`${key}: English word «${left}» in «${value}»`);
    }
  }
  return faults;
}
