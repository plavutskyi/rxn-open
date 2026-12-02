import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LIVE_LOCALES } from '../../i18n/config.ts';
import { DICTIONARIES } from '../../i18n/messages/index.ts';
import { chapterOf } from '../docs/content/index.ts';
import { DOC_SECTIONS } from '../docs/sections.ts';
import { chapterWords } from '../docs/text.ts';

/**
 * A creator's income is never named without «win or lose». The share is of the RXN fee the runs
 * pay — paid whether those runs won or lost, never a share of a profit — and every page that names it says so, in every
 * language: the docs wherever they name the share, and each line of the dictionaries that names what a creator earns.
 */

/** «Win or lose» in each language, as its dictionaries already say it of RXN's own fee (`bots.rxnEarns`). */
const WIN_OR_LOSE = {
  en: /win or lose/,
  uk: /у плюсі чи в мінусі/,
  es: /se gane o se pierda/,
  tr: /kazan\p{L}* da kaybet\p{L}* de/u,
  ru: /в плюсе.{0,8}в минусе/,
  zh: /无论盈亏/,
  ko: /수익이든 손실이든/,
  pt: /com ganho ou com perda/,
  vi: /lãi hay lỗ/,
  ja: /勝ち負けにかかわらず/,
  id: /untung atau rugi/,
  fr: /en gain comme en perte/,
};

/** Every line of the dictionaries that names what a creator earns. */
const LINES = [
  ['agents', 'market.termShareLine'],
  ['agents', 'agent.earned'],
  ['agents', 'agent.detailsShare'],
  ['agents', 'creator.title'],
  ['agents', 'creator.lead'],
  ['agents', 'creator.earned'],
  ['agents', 'creator.row'],
  ['agents', 'creator.detailsShare'],
  ['landing', 'partners.creators.line'],
  ['meta', 'agents.alt'],
  ['creators', 'metaDescription'],
  ['creators', 'sub'],
  ['creators', 'figures.earned'],
  ['creators', 'agents.earned'],
  ['creators', 'earned.line'],
];

const at = (dict, path) => path.split('.').reduce((o, k) => o?.[k], dict);

test('every language has its words for «win or lose»', () => {
  assert.deepEqual(Object.keys(WIN_OR_LOSE).sort(), [...LIVE_LOCALES].sort());
});

test('the docs name a creator’s share only with «win or lose», in every language', () => {
  for (const locale of LIVE_LOCALES) {
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      for (const words of chapterWords(chapter)) {
        if (words.includes('{creatorShare}')) assert.match(words, WIN_OR_LOSE[locale], `${locale} /docs/${section}: «${words.slice(0, 80)}»`);
      }
    }
  }
});

test('the dictionaries name what a creator earns only with «win or lose», in every language', () => {
  for (const locale of LIVE_LOCALES) {
    const dict = DICTIONARIES[locale];
    for (const [ns, path] of LINES) {
      const words = at(dict[ns], path);
      assert.equal(typeof words, 'string', `${locale} ${ns}.${path}`);
      assert.match(words, WIN_OR_LOSE[locale], `${locale} ${ns}.${path}: «${words}»`);
    }
  }
  // The site's own description of the market (English, every search) and the words a creator signs to publish.
  assert.match(readFileSync(new URL('../site.ts', import.meta.url), 'utf8'), /Creators earn 30% of the RXN fee, win or lose\./);
  assert.match(readFileSync(new URL('./sign.ts', import.meta.url), 'utf8'), /of the RXN fee its runs pay, win or lose\./);
});

/**
 * The words outside the dictionaries and the docs that name a creator's share: the agents' link previews (the picture's
 * row and the words for those who cannot see it, as `scripts/og.mjs` draws and writes them) and the facts the blog's
 * article on agents is written from (`lib/editor/built.ts`). Every line in them that names it says «win or lose».
 */
const SHARE = /creators? (?:earn|gets?)\b|\d+% (?:of the (?:RXN )?fee )?to creators|creators?: \d+%|«creatorShare»/i;

test('the link previews and the blog’s facts name a creator’s share only with «win or lose»', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  // The blog's facts are the editor's, and the open copy of the code does not carry the editor: there they are not read.
  const editor = existsSync(new URL('../editor/', import.meta.url)) ? ['../editor/built.ts'] : [];
  const files = ['../../app/agents/opengraph-image.alt.txt', '../../app/agents/twitter-image.alt.txt', '../../scripts/og.mjs', ...editor];
  const named = [];
  for (const path of files) {
    for (const line of read(path).split('\n')) {
      if (!SHARE.test(line)) continue;
      named.push(path);
      assert.match(line, WIN_OR_LOSE.en, `${path}: «${line.trim().slice(0, 160)}»`);
    }
  }
  assert.deepEqual([...new Set(named)], files, 'each of them names it, so each is read');
  // The picture itself: its row says it, not only its words.
  const card = read('../../scripts/og.mjs').split('\n').find((line) => line.includes("dir: 'agents/'"));
  assert.match(card, /row: \[[^\]]*win or lose'\]/);
  assert.equal(read('../../app/agents/opengraph-image.alt.txt'), read('../../app/agents/twitter-image.alt.txt'));
  assert.ok(card.includes(`alt: '${read('../../app/agents/opengraph-image.alt.txt')}'`), 'the alt files are what scripts/og.mjs writes');
});
