// The blog's translations in the repository, from apps/rxn:
//
//   node scripts/news-translations.mjs check [lang]     every translation against its original: what fails, what is
//                                                       stale (made from words the original has changed), what is missing
//   node scripts/news-translations.mjs stub <lang> <slug>   a file to start from: the original's fingerprint and words
//
// A translation lives in `content/news/<lang>/<slug>.md` (`lib/news/translation.ts`). Exits 1 on a fault.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLocale, LIVE_LOCALES } from '../i18n/config.ts';
import { parseArticle } from '../lib/news/article.ts';
import { fingerprintOf, isFresh, parseTranslation } from '../lib/news/translation.ts';

const DIR = fileURLToPath(new URL('../content/news/', import.meta.url));
const originals = new Map(
  readdirSync(DIR)
    .filter((n) => n.endsWith('.md') && n !== 'README.md')
    .map((n) => {
      const a = parseArticle(readFileSync(join(DIR, n), 'utf8'), n);
      return [a.slug, a];
    }),
);

const [command, lang, slug] = process.argv.slice(2);

if (command === 'stub') {
  const a = originals.get(slug);
  if (!isLocale(lang) || lang === 'en' || !a) throw new Error('usage: node scripts/news-translations.mjs stub <lang> <slug>');
  const fields = { slug: a.slug, locale: lang, of: fingerprintOf(a), translated: { by: '', at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') }, title: a.title, description: a.description, lead: a.lead, imageAlt: a.image?.alt ?? null, corrections: a.corrections.map((c) => c.text) };
  process.stdout.write(`---\n${JSON.stringify(fields, null, 2)}\n---\n${a.body}\n`);
} else if (command === 'check') {
  const langs = lang ? [lang] : LIVE_LOCALES.filter((l) => l !== 'en');
  let faults = 0;
  for (const l of langs) {
    for (const a of originals.values()) {
      const file = join(DIR, l, `${a.slug}.md`);
      let text;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        console.log(`${l}/${a.slug}: missing`);
        continue;
      }
      try {
        const t = parseTranslation(a, text, `${l}/${a.slug}`);
        if (!isFresh(t, a)) {
          faults++;
          console.log(`${l}/${a.slug}: stale — the original changed (of ${t.of}, now ${fingerprintOf(a)})`);
        } else console.log(`${l}/${a.slug}: ok`);
      } catch (error) {
        faults++;
        console.log(`${l}/${a.slug}: ${error.message}`);
      }
    }
  }
  process.exitCode = faults ? 1 : 0;
} else {
  throw new Error('usage: node scripts/news-translations.mjs check [lang] | stub <lang> <slug>');
}
