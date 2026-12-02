// Every language's pages: a copy of the English site's pages (`app/(site)/`) under the language's prefix
// (`app/uk/`), its own root with `<html lang>`, the words from its dictionary. The English page is the one source: its
// language is written there as the bare `'en'` (or `"en"`), and the copy says its own. Plain folders, not a dynamic
// `[locale]` segment: each page is built once like the English one, and an address of a language not served is the
// English site's 404. Run from apps/rxn after a page below changes or a language goes live (`i18n/config.ts`); a test
// (`tests/i18n.test.mjs`) fails a copy out of step.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCALES, PREFIXED_LOCALES } from '../i18n/config.ts';
import { COMPANY_PAGES } from '../lib/company/pages.ts';
import { DOC_SECTIONS } from '../lib/docs/sections.ts';
import { LEGAL_PAGES } from '../lib/legal/pages.ts';

const APP = fileURLToPath(new URL('../app/', import.meta.url));

/** The English pages every language has: its root, its 404 and the pages of `LOCALIZED_PAGES`. */
const PAGES = [
  'layout.tsx',
  'not-found.tsx',
  '[...missing]/page.tsx',
  'page.tsx',
  'trade/page.tsx',
  'docs/page.tsx',
  // The API reference: a page of the docs that is no chapter.
  'docs/api/page.tsx',
  ...DOC_SECTIONS.filter((chapter) => chapter !== 'intro').map((chapter) => `docs/${chapter}/page.tsx`),
  'points/page.tsx',
  'leaderboard/page.tsx',
  'referrals/page.tsx',
  'portfolio/page.tsx',
  // The trader journal, behind its own switch: each language's copy answers 404 while it is off.
  'journal/page.tsx',
  'agents/page.tsx',
  'agents/[id]/page.tsx',
  'agents/arena/page.tsx',
  // Versus: people against RXN's agents each week, a tab of the arena.
  'agents/arena/versus/page.tsx',
  'agents/connect/page.tsx',
  'agents/creator/[address]/page.tsx',
  'apps/page.tsx',
  'autopilot/page.tsx',
  // The bots page and its new grid; a bot's own page and its copy, and its author's door.
  'bots/[id]/page.tsx',
  'bots/[id]/author/page.tsx',
  'bots/page.tsx',
  'bots/new/grid/page.tsx',
  'bots/new/dca/page.tsx',
  // The market maker, behind its own switch.
  'bots/new/mm/page.tsx',
  'bridge/page.tsx',
  'c/[code]/page.tsx',
  // The RXN Cup and, under the same address while it is off, the Community Cup; a
  // community's own RXN Cup; the Community Cup's rules. Each behind its own switch.
  'cup/page.tsx',
  'cup/[code]/page.tsx',
  'cup/rules/page.tsx',
  // Daily Call: one question a day.
  'daily/page.tsx',
  // The forecasters' league, a page of Daily Call behind its own switch.
  'daily/league/page.tsx',
  // The professional desk, behind its own switch, and its windows out on another monitor.
  'desk/page.tsx',
  'desk/popout/page.tsx',
  // Earn and the Rewards page, each behind its own switch.
  'earn/page.tsx',
  // Elysium's own section, behind its own switch: each language's copy answers 404 while it is off.
  'elysium/page.tsx',
  'rewards/page.tsx',
  'rewards/hub/page.tsx',
  // Cashback on trades through RXN, behind its own switch.
  'rewards/cashback/page.tsx',
  // Missions, XP and levels, beside the Rewards page.
  'rewards/missions/page.tsx',
  // Leagues and the free RXN Challenge, beside missions.
  'rewards/league/page.tsx',
  // The monthly giveaway on X and the creator programme, each behind its own switch.
  'giveaway/page.tsx',
  'creators/page.tsx',
  // The spot's own page, behind its server switch, and the same page on the pair its address names.
  'spot/page.tsx',
  'spot/[pair]/page.tsx',
  // What to trade now: a grid of live charts of every market, behind its own switch.
  'screener/page.tsx',
  // The morning read and the day's list, behind its own switch: each language's copy answers 404 while it is off.
  'today/page.tsx',
  // The prediction screener, behind its own switch: each language's copy answers 404 while it is off.
  'predictions/screener/page.tsx',
  // Predictions on a page of their own: the first screen read on the server.
  'predictions/page.tsx',
  // The trader score: the field, an address's score and month, a closed trade's receipt.
  'score/page.tsx',
  'score/[address]/page.tsx',
  'score/[address]/t/[trade]/page.tsx',
  // The honest feed.
  'score/feed/page.tsx',
  ...COMPANY_PAGES.map((path) => `${path.slice(1)}/page.tsx`),
  ...LEGAL_PAGES.map((path) => `${path.slice(1)}/page.tsx`),
];

/**
 * …and the layouts around those pages that the English site has: a section's own words stand in its folder's
 * `layout.tsx` (`<Words>`).
 */
const LAYOUTS = [...new Set(PAGES.flatMap((file) => file.split('/').slice(0, -1).map((_, i, dirs) => dirs.slice(0, i + 1).join('/'))))]
  .map((dir) => `${dir}/layout.tsx`)
  .filter((file) => existsSync(join(APP, '(site)', file)));

/** Every English file each language has a copy of. */
export const PAGE_FILES = [...PAGES, ...LAYOUTS];

/**
 * …and the answers the server writes whole, beside the group (`app/`): a HIP-3 venue's page, each chapter of the
 * docs as Markdown (`/docs.md`, `/docs/<chapter>.md`: a folder each, built once), rxn.gg/learn, rxn.gg/markets
 * and each market's page,
 * rxn.gg/news — the list, an article, a section, the author and the desk's two pages — and a trade's replay
 *. Not their pictures, feeds and sitemap: those stay at one address.
 */
export const ROUTE_FILES = ['dex/[dex]/route.ts', 'docs.md/route.ts', ...DOC_SECTIONS.filter((chapter) => chapter !== 'intro').map((chapter) => `docs/${chapter}.md/route.ts`), 'learn/route.ts', 'markets/route.ts', 'markets/[market]/route.ts', 'news/route.ts', 'news/[slug]/route.ts', 'news/category/[category]/route.ts', 'news/authors/[author]/route.ts', 'news/how-we-work/route.ts', 'news/methodology/route.ts', 'replay/[id]/route.ts'];

const MARK = '// Written by scripts/locales.mjs';

/** The copy of the English page `file` (its text `source`) in `locale`. Pure. */
export function localizedSource(source, file, locale, from = `app/(site)/${file}`) {
  const body = source.replace(/(['"])en\1/g, (_, q) => `${q}${locale}${q}`);
  return `${MARK} from ${from}: edit that page, then run \`node scripts/locales.mjs\`.\n${body}`;
}

/** Every file the languages served should have: path under `app/` → text. */
export function expectedFiles(read = (path) => readFileSync(join(APP, path), 'utf8')) {
  const out = new Map();
  for (const [file, from] of [...PAGE_FILES.map((f) => [f, `(site)/${f}`]), ...ROUTE_FILES.map((f) => [f, f])]) {
    const source = read(from);
    for (const locale of PREFIXED_LOCALES) out.set(`${locale}/${file}`, localizedSource(source, file, locale, `app/${from}`));
  }
  return out;
}

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

if (import.meta.main) {
  // A language no longer served loses its copies — only ever folders this script wrote.
  for (const locale of LOCALES) {
    const dir = join(APP, locale);
    if (PREFIXED_LOCALES.includes(locale) || !existsSync(dir)) continue;
    const files = filesUnder(dir);
    if (files.some((f) => !readFileSync(f, 'utf8').startsWith(MARK))) throw new Error(`app/${locale}/ holds a file this script did not write`);
    rmSync(dir, { recursive: true });
    console.log(`locales: removed app/${locale}/`);
  }
  for (const [path, text] of expectedFiles()) {
    const target = join(APP, path);
    mkdirSync(dirname(target), { recursive: true });
    if (existsSync(target) && readFileSync(target, 'utf8') === text) continue;
    writeFileSync(target, text);
    console.log(`locales: wrote app/${path}`);
  }
}
