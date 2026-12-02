/**
 * The words of rxn.gg/docs: a figure from the code put in its place, and the four marks of `lib/docs/model.ts`
 * read into pieces the page draws — or into plain text for a search and a description. Pure, relative imports only.
 */

import type { DocBlock, DocChapter, DocWhen } from './model.ts';

export type Piece =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'bold'; text: string }>
  | Readonly<{ kind: 'code'; text: string }>
  | Readonly<{ kind: 'link'; text: string; href: string }>;

/** Every `{name}` a text asks for. */
export function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map((m) => m[1]);
}

/** The text with each `{name}` written as the figure; a name the facts don't know throws — a page never says `{fee}`. */
export function fill(text: string, facts: Readonly<Record<string, string>>): string {
  return text.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_, name: string) => {
    const value = facts[name];
    if (value === undefined) throw new Error(`docs: no figure named {${name}}`);
    return value;
  });
}

/** The marks read into pieces: `**bold**`, `` `code` ``, `[words](href)`. Anything else is text as written. */
export function piecesOf(text: string): Piece[] {
  const out: Piece[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'bold', text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: 'code', text: m[2] });
    else out.push({ kind: 'link', text: m[3], href: m[4] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}

/** The words without their marks: what a search reads and a description says. */
export function plain(text: string): string {
  return piecesOf(text)
    .map((p) => p.text)
    .join('');
}

/** Every link a text makes. */
export function linksOf(text: string): string[] {
  return piecesOf(text).flatMap((p) => (p.kind === 'link' ? [p.href] : []));
}

/** Whether a block stands on this deployment. */
export function stands(when: DocWhen | undefined, flags: Readonly<Record<string, boolean>>): boolean {
  if (!when) return true;
  const off = when.startsWith('!');
  const name = off ? when.slice(1) : when;
  if (!(name in flags)) throw new Error(`docs: no switch named ${name}`);
  return off ? !flags[name] : flags[name];
}

/** Every string of a block, in order — its own and its children's. */
export function wordsOf(block: DocBlock): string[] {
  if ('h2' in block) return [block.h2];
  if ('h3' in block) return [block.h3];
  if ('p' in block) return [block.p];
  if ('ul' in block) return [...block.ul];
  if ('ol' in block) return [...block.ol];
  if ('table' in block) return [...block.table.head, ...block.table.rows.flat()];
  if ('note' in block) return [block.note];
  if ('more' in block) return [block.more, ...block.body.flatMap(wordsOf)];
  if ('figures' in block) return block.figures.flatMap((f) => [f.figure, f.label]);
  if ('cards' in block) return block.cards.flatMap((c) => [c.title, c.text]);
  if ('faq' in block) return block.faq.flatMap((f) => [f.q, ...f.a]);
  if ('terms' in block) return block.terms.flatMap((t) => [t.term, t.def]);
  if ('steps' in block) return block.steps.flatMap((step) => [step.title, step.text]);
  if ('shot' in block) return [block.caption, block.alt];
  if ('scheme' in block) return [...block.labels, block.caption];
  if ('flow' in block) return [...block.flow.flatMap((node) => [node.title, node.text]), block.caption];
  if ('map' in block) return [];
  return [block.code];
}

/**
 * The words a reader sees without opening anything: the chapter's title, lead and every block outside a
 * disclosure — a disclosure's own line and a question of the FAQ count, what they open does not.
 */
export function glanceWords(chapter: DocChapter): string[] {
  const seen = (block: DocBlock): string[] => ('more' in block ? [block.more] : 'faq' in block ? block.faq.map((f) => f.q) : 'shot' in block ? [block.caption] : wordsOf(block));
  return [chapter.title, chapter.lead, ...chapter.blocks.flatMap(seen)];
}

/** Every string of a chapter. */
export function chapterWords(chapter: DocChapter): string[] {
  return [chapter.title, chapter.description, chapter.lead, ...chapter.blocks.flatMap(wordsOf)];
}

/** A chapter's blocks as they stand on this deployment, a disclosure's own blocks too. */
export function standing(blocks: readonly DocBlock[], flags: Readonly<Record<string, boolean>>): DocBlock[] {
  return blocks.filter((b) => stands(b.when, flags)).map((b) => ('more' in b ? { ...b, body: standing(b.body, flags) } : b));
}
