/**
 * The legal texts by language, and the marks inside a paragraph read into parts. English binds; Ukrainian is a
 * whole translation; any other language gets English's text (`own: false`) and says so in its own words. Pure. Relative
 * imports only: `node --test` imports this module directly.
 */
import { LIVE_LOCALES, type Locale } from '../../../i18n/config.ts';
import { AI } from '../../network.ts';
import en from './en.ts';
import uk from './uk.ts';
import type { LegalDoc } from '../pages.ts';
import type { Block, Doc, Section, Texts } from './types.ts';

/** The languages with a text of their own — as written, with the parts only a build with RXN Assistant shows. */
export const OWN_TEXTS: Readonly<Partial<Record<Locale, Texts>>> = { en, uk };

/**
 * The texts as a build serves them: with RXN Assistant (`RXN_AI`) its sections, paragraphs and table rows
 * join; without it they are gone and the texts are exactly what they were before the Assistant was written into them.
 */
export function forBuild(texts: Texts, ai: boolean): Texts {
  const block = (b: Block): Block => (typeof b === 'object' && 'table' in b ? { table: { head: b.table.head, rows: ai ? [...b.table.rows, ...(b.table.aiRows ?? [])] : b.table.rows } } : b);
  const section = (s: Section): Section => ({ id: s.id, ...(s.also ? { also: s.also } : {}), title: s.title, blocks: [...s.blocks, ...(ai ? (s.aiBlocks ?? []) : [])].map(block) });
  const doc = (d: Doc): Doc => ({ ...d, sections: d.sections.filter((s) => ai || !s.ai).map(section) });
  return Object.fromEntries((Object.keys(texts) as LegalDoc[]).map((name) => [name, doc(texts[name])])) as Record<LegalDoc, Doc>;
}

const BUILT: Readonly<Partial<Record<Locale, Texts>>> = { en: forBuild(en, AI), uk: forBuild(uk, AI) };

export function textsOf(locale: Locale): { texts: Texts; own: boolean } {
  const own = BUILT[locale];
  return own ? { texts: own, own: true } : { texts: BUILT.en!, own: false };
}

/**
 * The live languages with a text of their own: only these are the legal pages' alternates and in the sitemap.
 * Another language shows the English text under its own notice, and names the English page as its canonical — as a
 * docs chapter read in English does (`lib/docs/meta.ts`): one text, one address to a search; the reader keeps theirs.
 */
export const LEGAL_LOCALES: readonly Locale[] = LIVE_LOCALES.filter((locale) => Boolean(OWN_TEXTS[locale]));

export type Inline =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'bold'; parts: readonly Inline[] }>
  | Readonly<{ kind: 'link'; href: string; parts: readonly Inline[] }>
  | Readonly<{ kind: 'value'; name: string }>;

const MARK = /\*\*([\s\S]+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|\{([a-zA-Z][a-zA-Z0-9]*)\}/g;

/** A paragraph's parts: `**bold**`, `[words](href)`, `{value}` — bold and links may hold values, and links bold. */
export function inlineOf(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  MARK.lastIndex = 0;
  const re = new RegExp(MARK.source, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'bold', parts: inlineOf(m[1]) });
    else if (m[2] !== undefined) out.push({ kind: 'link', href: m[3]!, parts: inlineOf(m[2]) });
    else out.push({ kind: 'value', name: m[4]! });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}

/** Every `{value}` a text names, and every link's address: what the test holds to the values and the pages. */
export function marksOf(texts: Texts): { values: Set<string>; links: Set<string> } {
  const values = new Set<string>();
  const links = new Set<string>();
  const walk = (parts: readonly Inline[]) => {
    for (const p of parts) {
      if (p.kind === 'value') values.add(p.name);
      else if (p.kind === 'link') {
        links.add(p.href);
        walk(p.parts);
      } else if (p.kind === 'bold') walk(p.parts);
    }
  };
  const read = (text: string) => walk(inlineOf(text));
  const readBlock = (block: Block) => {
    if (typeof block === 'string') read(block);
    else if ('list' in block) block.list.forEach(read);
    else if ('important' in block) read(block.important);
    else if ('drawn' in block) return;
    else {
      block.table.head.forEach(read);
      block.table.rows.forEach((row) => row.forEach(read));
      block.table.aiRows?.forEach((row) => row.forEach(read));
    }
  };
  for (const doc of Object.values(texts)) {
    read(doc.lead);
    doc.points.forEach(read);
    for (const section of doc.sections) [...section.blocks, ...(section.aiBlocks ?? [])].forEach(readBlock);
  }
  return { values, links };
}
