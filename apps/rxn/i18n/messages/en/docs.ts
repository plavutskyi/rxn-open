/**
 * Words of docs: English, the source. The frame of rxn.gg/docs — the menu, the search, the way between
 * chapters. The chapters themselves are long text, not interface: they live in `lib/docs/content/<language>.ts`, where a
 * chapter not yet translated reads in English under the `fallback` line.
 */
const docs = {
  // The menu's name and the first step of every chapter's breadcrumb.
  name: 'Docs',
  // The menu's groups of chapters.
  groups: {
    basics: 'Basics',
    use: 'Using RXN',
    auto: 'Automation & agents',
    reference: 'Reference',
    company: 'Company',
  },
  // aria-label of the menu of chapters.
  menu: 'Chapters',
  // On a phone the menu folds into one bar: «Chapters · Fees».
  menuButton: 'Chapters',
  search: {
    label: 'Search the docs',
    placeholder: 'Search the docs',
    // Shown when nothing matches the words typed.
    empty: 'Nothing found for “{query}”',
    // The keys that open the search, said to a screen reader.
    keys: 'Press / to search',
    // How many results: said to a screen reader.
    count: '{n, plural, one {# result} other {# results}}',
  },
  // The column of the chapter's parts on a wide screen.
  onThisPage: 'On this page',
  prev: 'Previous',
  next: 'Next',
  updated: 'Updated {date}',
  readTime: '{n} min read',
  // A chapter not yet translated: it reads in English under this line, in the page's language.
  fallback: 'This chapter is not yet in {language}. Here it is in English.',
  // The «#» beside a heading.
  anchor: 'Link to this part',
  // The boxes beside the text.
  notes: {
    info: 'Good to know',
    warn: 'Risk',
    off: 'Not switched on yet',
  },
  // The state beside each feature: one word a reader gets at once, and what it means on hover.
  stateLabel: 'State',
  states: {
    live: 'Live',
    early: 'Early access',
    practice: 'In Demo',
    building: 'Building',
    planned: 'Planned',
  },
  stateHints: {
    live: 'Works on rxn.gg now',
    early: 'Open to the first people; it may still change',
    practice: 'Works in Demo, with play money',
    building: 'Being built now; not on rxn.gg yet',
    planned: 'Described in full; work has not started',
  },
  // The product map: a state no feature is in on this site, and how many are in one.
  mapEmpty: 'Nothing is in this state on this site right now.',
  mapCount: '{n, plural, one {# feature} other {# features}}',
  // The map's table: its heads over the feature and the chapter that describes it.
  mapFeature: 'Feature',
  mapWhere: 'Chapter',
  // The copy button of a code block: the builder address, a command.
  copy: 'Copy',
  copied: 'Copied',
  copyLabel: 'Copy the address',
  copyCommand: 'Copy the command',
  // «Copy page» beside the chapter's date: the chapter as Markdown (`/docs/<chapter>.md`), and a link to open it.
  copyPage: 'Copy page',
  copyPageLabel: 'Copy this page as Markdown, for an AI or your notes',
  markdown: 'Markdown',
  markdownLabel: 'Open this page as Markdown',
  // The line at the foot of every chapter.
  foot: 'RXN is software, not advice. Nothing here promises a profit. Trading perps can lose you more than you expect.',
} as const;

export default docs;
