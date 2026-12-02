/**
 * The docs' search: each part of each chapter — the words from one heading to the next — as one entry, and the
 * entries that hold every word typed, best first. Pure, relative imports only: built on the server, searched in the
 * browser (`components/docs/DocsSearch.tsx`).
 */

import type { DocBlock, DocChapter } from './model.ts';
import { fill, plain, standing, wordsOf } from './text.ts';

export type SearchEntry = Readonly<{
  href: string;
  /** The chapter's title. */
  chapter: string;
  /** The part's heading — the chapter's title for its opening. */
  heading: string;
  /** The part's words, plain, as long as `MAX_TEXT`. */
  text: string;
}>;

export type SearchResult = SearchEntry & Readonly<{ snippet: string }>;

/** How much of a part the index carries: enough to find it, little enough to hand to every page. */
const MAX_TEXT = 600;

/** One chapter's entries: its opening, then each `h2` part with its words. */
export function entriesOf(chapter: DocChapter, href: string, facts: Readonly<Record<string, string>>, flags: Readonly<Record<string, boolean>>): SearchEntry[] {
  const say = (text: string) => plain(fill(text, facts));
  const out: SearchEntry[] = [];
  let heading = say(chapter.title);
  let anchor = '';
  let words: string[] = [say(chapter.lead)];
  const flush = () => {
    const text = words.join(' ').replace(/\s+/g, ' ').trim();
    out.push({ href: anchor ? `${href}#${anchor}` : href, chapter: say(chapter.title), heading, text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text });
  };
  for (const block of standing(chapter.blocks, flags) as DocBlock[]) {
    if ('h2' in block) {
      flush();
      heading = say(block.h2);
      anchor = block.id;
      words = [];
      continue;
    }
    words.push(...wordsOf(block).map(say));
  }
  flush();
  return out;
}

/** Lower case, no accents, one space: «Комісія», «comisión» and «COMISION» read alike. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The entries that hold every word of the query, best first: a word in the heading counts more than one in the text. */
export function searchDocs(entries: readonly SearchEntry[], query: string, limit = 8): SearchResult[] {
  const words = fold(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const scored: { entry: SearchEntry; score: number; at: number }[] = [];
  for (const entry of entries) {
    const heading = fold(`${entry.chapter} ${entry.heading}`);
    const text = fold(entry.text);
    let score = 0;
    let at = -1;
    let all = true;
    for (const word of words) {
      const inHeading = heading.includes(word);
      const i = text.indexOf(word);
      if (!inHeading && i < 0) {
        all = false;
        break;
      }
      score += inHeading ? 3 : 1;
      if (at < 0 && i >= 0) at = i;
    }
    if (all) scored.push({ entry, score, at });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ entry, at }) => ({ ...entry, snippet: snippetOf(entry.text, at) }));
}

/** About 140 characters of the text around where the query is found. */
function snippetOf(text: string, at: number): string {
  if (at < 0 || text.length <= 140) return text.length > 140 ? `${text.slice(0, 140)}…` : text;
  const start = Math.max(0, at - 40);
  const end = Math.min(text.length, start + 140);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}
