/**
 * rxn.gg/llms.txt: what RXN is and where each thing is, for a language model or an agent reading the site —
 * the format of llmstxt.org: a title, a line, a few facts, then lists of links with a few words each. Every word here
 * is already the site's: the pages' own descriptions (`PAGES`), the docs chapters' titles and descriptions with their
 * figures written in (`chapterWordsOf`) — each linked to its Markdown, with all of them in one text at llms-full.txt —
 * the legal pages' names. Nothing is promised that a page does not say. For AI
 * agents: rxn.gg/agents.md first — the one file an agent reads to connect (`agents-md.ts`) — then the REST's
 * OpenAPI where the build has the REST on, the MCP server's part of the docs and the Skills.
 * Pure: tested by `tests/seo.test.mjs`. Relative imports only.
 */

import { LIVE_LOCALES, LOCALE_INFO, localePath } from '../../i18n/config.ts';
import { messagesOf } from '../../i18n/messages/index.ts';
import { AGENTS } from '../docs.ts';
import { docMarkdownPath } from '../docs/markdown.ts';
import { chapterWordsOf } from '../docs/meta.ts';
import { DOC_SECTIONS } from '../docs/sections.ts';
import { CONTACT, LEGAL_DOCS, LEGAL_PATHS } from '../legal/pages.ts';
import { DESCRIPTION, PAGES, type PublicPage, SITE } from '../site.ts';
import { AGENTS_MD_PATH, SETUP_SENTENCE } from './agents-md.ts';

const url = (path: string) => (path === '/' ? `${SITE}/` : `${SITE}${path}`);

/** A page as a line of the list: its name, its own description. */
const item = (page: PublicPage, name: string) => `- [${name}](${url(page.path)}): ${page.description}`;

/**
 * The build's switches the list waits on: the REST at /v1 answers — its OpenAPI document among it — only where the build
 * turned it on (`RXN_API`, `lib/network.ts` `PUBLIC_API`); off, no line here sends an agent to a 404.
 */
export type LlmsInput = Readonly<{ publicApi: boolean }>;

export function llmsTxt({ publicApi }: LlmsInput): string {
  const legal = messagesOf('en').legal;
  const docs = DOC_SECTIONS.map((section) => {
    const { title, description } = chapterWordsOf('en', section);
    return `- [${title}](${url(docMarkdownPath(section))}): ${description}`;
  });
  const languages = LIVE_LOCALES.map((l) => `[${LOCALE_INFO[l].name}](${url(localePath(l, '/'))})`).join(' · ');
  return [
    '# RXN',
    '',
    `> ${DESCRIPTION} Your funds stay in your own Hyperliquid account: RXN never holds them.`,
    '',
    `RXN (${SITE}) is a trading terminal on Hyperliquid, for people, bots and AI agents. Orders go to Hyperliquid, signed`,
    "by the trader's own wallet or a key the trader approved; a bot or an agent trades only within the budget the trader",
    'signed. The full cost of an order is shown before it is sent. Perps trading carries a high risk of loss; nothing on RXN',
    'is investment advice or a promise of profit. RXN is not available in some countries: see the restricted list below.',
    '',
    `The site is in ${LIVE_LOCALES.length} languages: ${languages}.`,
    '',
    '## Product',
    '',
    item(PAGES.home, 'Home'),
    item(PAGES.trade, 'Terminal'),
    item(PAGES.markets, 'Markets'),
    item(PAGES.agents, 'Agents'),
    item(PAGES.portfolio, 'Portfolio'),
    item(PAGES.points, 'Points'),
    item(PAGES.leaderboard, 'Leaderboard'),
    item(PAGES.referrals, 'Referrals'),
    item(PAGES.apps, 'Apps'),
    '',
    '## Docs',
    '',
    `The docs are at [rxn.gg/docs](${url(PAGES.docs.path)}). Each chapter below is its Markdown — the page is the same address without \`.md\` — and every chapter in one text is [llms-full.txt](${url('/llms-full.txt')}).`,
    '',
    ...docs,
    '',
    '## For AI agents',
    '',
    `- [agents.md](${url(AGENTS_MD_PATH)}): how an AI agent connects to RXN, in one short file — the read tools, trading only under a mandate the person signs, paper mode, the REST API, webhooks and limits. A person sets it up with one sentence: «${SETUP_SENTENCE}».`,
    ...(publicApi ? [`- [OpenAPI](${url('/v1/openapi.json')}): the read-only REST API at ${url('/v1')} — every route, parameter and answer; no key.`] : []),
    `- [MCP server](${url('/docs/developers#mcp')}): ${AGENTS.readTools} read tools for Claude, Codex, Cursor, Gemini CLI or your own agent, and trade tools only under limits the person signs in their wallet.`,
    `- [Skills](${url(`${AGENTS_MD_PATH}#skills`)}): the Agent Skills that teach an AI to read markets, size a trade from a risk, trade within a mandate and connect.`,
    '',
    '## Blog',
    '',
    item(PAGES.news, 'RXN Blog'),
    item(PAGES.learn, 'Learn RXN'),
    item(PAGES.newsHowWeWork, 'How the blog is made'),
    item(PAGES.newsMethodology, 'Methodology'),
    `- [RSS](${url('/news/rss.xml')}): every live article, newest first.`,
    '',
    '## Legal',
    '',
    `- [${legal.titles.legal}](${url(LEGAL_PATHS.legal)}): ${legal.desc.legal}`,
    ...LEGAL_DOCS.map((doc) => `- [${legal.titles[doc]}](${url(LEGAL_PATHS[doc])}): ${legal.desc[doc]}`),
    '',
    '## Optional',
    '',
    `- [Sitemap](${url('/sitemap.xml')}): every page in search, in each of its languages.`,
    `- [X](${CONTACT.x}): RXN's one profile.`,
    '',
  ].join('\n');
}
