// The stamp of a chapter's English words, and the one way a chapter's date moves (`lib/docs/updated.ts`):
//   node lib/docs/stamp.mjs        (from apps/rxn) — each chapter whose words changed gets today's date (UTC) and its new stamp.
// A test (`lib/docs/docs.test.mjs`) fails while a chapter's stamp is not its words', so its date can never stay behind them.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

/** Twelve hex digits of the SHA-256 of the chapter as data: any word, block, link or switch changed changes it. */
export const stampOf = (chapter) => createHash('sha256').update(JSON.stringify(chapter)).digest('hex').slice(0, 12);

if (import.meta.main) {
  const { ENGLISH } = await import('./content/index.ts');
  const { CHAPTER_UPDATED } = await import('./updated.ts');
  const file = new URL('./updated.ts', import.meta.url);
  const today = new Date().toISOString().slice(0, 10);
  let text = readFileSync(file, 'utf8');
  for (const [section, { date, stamp }] of Object.entries(CHAPTER_UPDATED)) {
    const now = stampOf(ENGLISH[section]);
    if (now === stamp) continue;
    const line = `  ${section}: { date: '${date}', stamp: '${stamp}' },`;
    if (!text.includes(line)) throw new Error(`stamp: no line «${line}» in updated.ts`);
    text = text.replace(line, `  ${section}: { date: '${today}', stamp: '${now}' },`);
    console.log(`stamp: ${section} — ${date} → ${today}`);
  }
  writeFileSync(file, text);
}
