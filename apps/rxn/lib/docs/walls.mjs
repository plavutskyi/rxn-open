// The walls of text in rxn.gg/docs (the chapter's glance, carried into every disclosure): each string of a chapter with how it
// reads — an item of a list, a table's cell or a term's line, or a paragraph, a note or an answer — and its words in
// English with its figures written in. Used by `walls.test.mjs`; `node lib/docs/walls.mjs` prints the longest.
import { ENGLISH } from './content/index.ts';
import { docFacts } from './facts.ts';
import { DOC_SECTIONS } from './sections.ts';
import { fill, plain } from './text.ts';

/** The most words a reader takes in one piece: an item of a list, and a paragraph. */
export const MOST = { item: 60, paragraph: 80 };

const { values } = docFacts('en', {});
export const wordsIn = (text) => plain(fill(text, values)).split(/\s+/).filter(Boolean).length;

/** A string's place: its chapter, its part and its first five words — the same however the blocks around it move. */
export const placeOf = (section, part, text) => `${section}#${part} «${plain(fill(text, values)).split(/\s+/).slice(0, 5).join(' ')}»`;

/** Every string of every chapter with its kind and words, a disclosure's and a table's too. */
export function piecesOfDocs() {
  const out = [];
  const add = (section, part, kind, text) => out.push({ place: placeOf(section, part, text), kind, words: wordsIn(text) });
  const walk = (section, blocks, part) => {
    for (const b of blocks) {
      if ('h2' in b) part = b.id;
      if ('p' in b) add(section, part, 'paragraph', b.p);
      if ('note' in b) add(section, part, 'paragraph', b.note);
      if ('ul' in b) for (const x of b.ul) add(section, part, 'item', x);
      if ('ol' in b) for (const x of b.ol) add(section, part, 'item', x);
      if ('terms' in b) for (const t of b.terms) add(section, part, 'item', t.def);
      if ('table' in b) for (const row of b.table.rows) for (const cell of row) add(section, part, 'item', cell);
      if ('steps' in b) for (const s of b.steps) add(section, part, 'item', s.text);
      if ('flow' in b) for (const n of b.flow) add(section, part, 'item', n.text);
      if ('cards' in b) for (const c of b.cards) add(section, part, 'item', c.text);
      if ('faq' in b) for (const f of b.faq) for (const a of f.a) add(section, part, 'paragraph', a);
      if ('more' in b) walk(section, b.body, part);
    }
  };
  for (const section of DOC_SECTIONS) {
    add(section, '-', 'paragraph', ENGLISH[section].lead);
    walk(section, ENGLISH[section].blocks, '-');
  }
  return out;
}

/** The pieces past their kind's most, longest first. */
export const wallsOfDocs = () => piecesOfDocs().filter((p) => p.words > MOST[p.kind]).sort((a, b) => b.words - a.words);

if (import.meta.main) for (const w of wallsOfDocs()) console.log(String(w.words).padStart(4), w.kind.padEnd(9), w.place);
