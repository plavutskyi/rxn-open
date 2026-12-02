/**
 * rxn.gg/docs as a book: its chapters in reading order, each at an address of its own, grouped for the menu. The
 * introduction is the door, `/docs`; every other chapter is `/docs/<id>`. Pure, relative imports only: the middleware's
 * list of pages built once (`lib/route.ts`), the language copies (`scripts/locales.mjs`), the sitemap and the tests read it.
 */

export const DOC_SECTIONS = ['intro', 'map', 'start', 'account', 'trading', 'markets', 'tools', 'portfolio', 'predictions', 'season', 'automation', 'agents', 'arena', 'assistant', 'apps', 'developers', 'build', 'fees', 'security', 'partners', 'faq'] as const;
export type DocSection = (typeof DOC_SECTIONS)[number];

/** The menu's groups, in order; each chapter in exactly one (a test holds it). */
export const DOC_GROUPS: readonly Readonly<{ id: 'basics' | 'use' | 'auto' | 'reference' | 'company'; sections: readonly DocSection[] }>[] = [
  { id: 'basics', sections: ['intro', 'map', 'start', 'account'] },
  { id: 'use', sections: ['trading', 'markets', 'tools', 'portfolio', 'predictions', 'season'] },
  { id: 'auto', sections: ['automation', 'agents', 'arena', 'assistant'] },
  { id: 'reference', sections: ['apps', 'developers', 'build', 'fees', 'security', 'faq'] },
  { id: 'company', sections: ['partners'] },
];

export function isDocSection(value: unknown): value is DocSection {
  return typeof value === 'string' && (DOC_SECTIONS as readonly string[]).includes(value);
}

/** A chapter's address on the English site: `/docs` for the introduction, `/docs/fees` for the rest. */
export function docPath(section: DocSection): string {
  return section === 'intro' ? '/docs' : `/docs/${section}`;
}

/** Every chapter's address on the English site, in reading order. */
export const DOC_PATHS: readonly string[] = DOC_SECTIONS.map(docPath);

/** The chapter before and after, in reading order. */
export function neighboursOf(section: DocSection): Readonly<{ prev: DocSection | null; next: DocSection | null }> {
  const i = DOC_SECTIONS.indexOf(section);
  return { prev: i > 0 ? DOC_SECTIONS[i - 1] : null, next: i < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[i + 1] : null };
}

/**
 * Where the anchors of the old one-page docs (1.11–5.11) live now: shared links to `/docs#fees` keep landing on what
 * they meant. The introduction's page moves the browser there (`components/docs/LegacyHash.tsx`).
 */
export const LEGACY_ANCHORS: Readonly<Record<string, string>> = {
  key: '/docs/security#key',
  fees: '/docs/fees',
  builder: '/docs/fees#builder',
  guard: '/docs/trading#guard',
  deposit: '/docs/account#deposit',
  practice: '/docs/start#practice',
  agents: '/docs/agents',
  points: '/docs/season#points',
  partners: '/docs/season#referrals',
  risks: '/docs/security#risks',
  coming: '/docs/map',
};
