/**
 * The shape of a legal text. A paragraph is a string; inside it `**words**` are bold, `[words](/risk#leverage)`
 * is a link (an address of the English site, put in the page's language when drawn; `mailto:` and `https:` as they are),
 * and `{name}` is a value the page puts in: the operator's facts (`OWNER`, a marked blank while unknown), the contacts and
 * the fees read from the code (`values.ts`). A test fails a `{name}` nobody fills and a section an `uk` text lacks.
 * Pure.
 */
import type { LegalDoc } from '../pages.ts';

export type Block =
  /** A paragraph. */
  | string
  /** Points, unordered. */
  | Readonly<{ list: readonly string[] }>
  /** A paragraph set apart: what a reader must not miss (the limits of liability, the warnings). */
  | Readonly<{ important: string }>
  /**
   * A table: its head and its rows, cell by cell (cells take the same marks as a paragraph). `aiRows` follow the rows
   * only in a build that offers RXN Assistant (`RXN_AI`): elsewhere the table is as if they were never written.
   */
  | Readonly<{ table: Readonly<{ head: readonly string[]; rows: readonly (readonly string[])[]; aiRows?: readonly (readonly string[])[] }> }>
  /**
   * A table the page draws from code, in the reader's language: `predictions` — where a prediction cannot be bought,
   * venue by venue, each fact with its source and the day it was checked (`../predict.ts`). No words of its own here.
   */
  | Readonly<{ drawn: 'predictions' }>;

export type Section = Readonly<{
  /** The anchor: `/risk#leverage`. Stable — the docs and other pages link to it. */
  id: string;
  /** Older anchors that lead here too: a section merged into this one, so links to it still land on its words. */
  also?: readonly string[];
  title: string;
  blocks: readonly Block[];
  /** Only in a build that offers RXN Assistant (`RXN_AI`): elsewhere the document has no such section. */
  ai?: true;
  /** Paragraphs after the blocks, only in a build that offers RXN Assistant (`RXN_AI`). */
  aiBlocks?: readonly Block[];
}>;

export type Doc = Readonly<{
  title: string;
  /** One line under the title, and the hub's line for the document. */
  lead: string;
  /** The document in a few plain points, before the text itself: what a reader must know if they read nothing else. */
  points: readonly string[];
  sections: readonly Section[];
}>;

export type Texts = Readonly<Record<LegalDoc, Doc>>;
