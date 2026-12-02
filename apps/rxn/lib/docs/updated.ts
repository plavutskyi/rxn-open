/**
 * The day each chapter of rxn.gg/docs last changed its words: under its heading, in its `dateModified`, its preview's
 * `modifiedTime`, its Markdown and the sitemap. Each date stands beside the stamp of the English chapter it was set for
 * (`lib/docs/stamp.mjs`); a test holds the two together, so a chapter whose words change fails until its date moves —
 * `node lib/docs/stamp.mjs` (from apps/rxn) moves it to today and writes the new stamp. A translation keeps its English
 * chapter block for block, so the English chapter's stamp is the chapter's. The first dates were read from the history of
 * `lib/docs/content/en.ts`: the day of the last commit that changed each chapter. Pure, relative imports only.
 */

import type { DocSection } from './sections.ts';

export const CHAPTER_UPDATED = {
  intro: { date: '2026-12-02', stamp: 'cba2e87f1cfd' },
  map: { date: '2026-11-20', stamp: '7d95d9d27a92' },
  start: { date: '2026-12-02', stamp: 'bd4896d41c7c' },
  account: { date: '2026-12-02', stamp: 'fea03e3a5baa' },
  trading: { date: '2026-11-23', stamp: 'e91c6196f128' },
  markets: { date: '2026-12-02', stamp: '58b69766f7c3' },
  tools: { date: '2026-11-22', stamp: '148cbcec2f2e' },
  portfolio: { date: '2026-11-30', stamp: 'ed7ae9d66578' },
  predictions: { date: '2026-12-02', stamp: '07b31655e182' },
  season: { date: '2026-12-02', stamp: '79b93641be95' },
  automation: { date: '2026-12-01', stamp: 'b99422c237a1' },
  agents: { date: '2026-11-22', stamp: '3a43bf055904' },
  arena: { date: '2026-12-01', stamp: 'd32d76890e8d' },
  assistant: { date: '2026-11-22', stamp: '975595d42cd3' },
  apps: { date: '2026-12-02', stamp: '8871bcda70f2' },
  developers: { date: '2026-11-22', stamp: '9aae124c25af' },
  build: { date: '2026-11-20', stamp: '0ddb6815c5cb' },
  fees: { date: '2026-12-02', stamp: '7fa8dc78810e' },
  security: { date: '2026-11-22', stamp: 'bea6a7667bca' },
  partners: { date: '2026-12-02', stamp: '5010f04df0b4' },
  faq: { date: '2026-11-22', stamp: 'b52f9bd321ac' },
} as const satisfies Readonly<Record<DocSection, Readonly<{ date: string; stamp: string }>>>;

/** The day a chapter's words last changed, `YYYY-MM-DD`. */
export const updatedOf = (section: DocSection): string => CHAPTER_UPDATED[section].date;
