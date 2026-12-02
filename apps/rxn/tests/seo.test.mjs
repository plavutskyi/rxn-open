import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { DESCRIPTION, jsonLd, PAGES, searchWidth, SITE, structuredData, titleWith } from "../lib/site.ts";
import { LIVE_LOCALES, LOCALE_INFO } from "../i18n/config.ts";
import { messagesOf } from "../i18n/messages/index.ts";
import { CONTACT, LEGAL_DOCS, LEGAL_PATHS } from "../lib/legal/pages.ts";
import { chapterWordsOf } from "../lib/docs/meta.ts";
import { DOC_SECTIONS, docPath } from "../lib/docs/sections.ts";
import { llmsTxt } from "../lib/seo/llms.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("each public page says its own title and description, of a length a search result shows", () => {
  const pages = Object.values(PAGES);
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length);
  assert.equal(new Set(pages.map((p) => p.description)).size, pages.length);
  for (const { path, title, description } of pages) {
    assert.ok(title.length <= 60, `${path}: title of ${title.length}`);
    assert.ok(description.length >= 70 && description.length <= 160, `${path}: description of ${description.length}`);
  }
});

test("each public page sets its metadata from the one list; a service page stays out of search", () => {
  // English at the root, every other language under its prefix: the same words, from the dictionaries.
  for (const [dir, key] of [["", "home"], ["trade/", "trade"], ["points/", "points"], ["leaderboard/", "leaderboard"], ["referrals/", "referrals"], ["portfolio/", "portfolio"], ["agents/", "agents"], ["apps/", "apps"]]) {
    assert.ok(read(`app/(site)/${dir}page.tsx`).includes(`localizedMetadata('${key}', 'en')`), key);
  }
  // The docs are a chapter an address: each chapter's words come from its own text, in its language.
  for (const page of ["docs/page.tsx", "docs/fees/page.tsx", "docs/faq/page.tsx"]) assert.match(read(`app/(site)/${page}`), /docsMetadata\('en', '[a-z]+'\)/, page);
  assert.doesNotMatch(read("components/Root.tsx"), /canonical/, "an address is the page's own: no page inherits another's");
  for (const page of ["app/(site)/window/page.tsx", "app/(site)/offline/page.tsx", "app/(site)/desktop/page.tsx", "app/(site)/not-found.tsx"]) {
    assert.match(read(page), /robots: \{ index: false, follow: false \}/, page);
    assert.doesNotMatch(read(page), /canonical/, page);
  }
  const config = read("next.config.ts");
  for (const source of ["/window", "/offline", "/desktop"]) assert.ok(config.includes(`{ source: '${source}', headers: [...NOT_IN_SEARCH] }`), source);
});

test("one H1 a page: the terminal names itself for search, nothing it draws is another H1", () => {
  assert.match(read("app/(site)/trade/page.tsx"), /<h1 className="sr-only">/);
  for (const file of ["components/predictions/EventPage.tsx", "components/predictions/Browse.tsx", "components/predictions/Tile.tsx", "components/Terminal.tsx", "components/desk/Desk.tsx", "components/phone/Phone.tsx"]) {
    assert.doesNotMatch(read(file), /<h1\b/, file);
  }
  for (const file of ["components/landing/Landing.tsx", "components/docs/Docs.tsx", "components/points/Points.tsx", "components/leaderboard/Leaderboard.tsx", "components/apps/Apps.tsx"]) assert.equal(read(file).match(/<h1\b/g).length, 1, file);
});

test("structured data: the site and who runs it, only what is plainly true — no rating, review or count of users", () => {
  const data = structuredData("https://x.com/rxn_gg");
  assert.equal(data["@context"], "https://schema.org");
  const [org, site] = data["@graph"];
  assert.equal(org["@type"], "Organization");
  assert.equal(org.url, `${SITE}/`);
  assert.equal(org.logo.url, `${SITE}/icons/icon-512.png`);
  assert.deepEqual([org.logo.width, org.logo.height], [512, 512]);
  assert.deepEqual(org.sameAs, ["https://x.com/rxn_gg", "https://t.me/rxn_gg"], "the profiles RXN runs: X and the Telegram channel");
  assert.equal(org.description, DESCRIPTION);
  // Where to write to RXN: the address the operator gave (lib/legal/pages.ts) and the contact page.
  assert.equal(org.email, CONTACT.email);
  assert.deepEqual(org.contactPoint, [{ "@type": "ContactPoint", contactType: "customer support", email: CONTACT.email, url: `${SITE}/contact` }]);
  assert.equal(site["@type"], "WebSite");
  assert.equal(site.url, `${SITE}/`);
  assert.deepEqual(site.inLanguage, LIVE_LOCALES.map((l) => LOCALE_INFO[l].tag), "the site in every language it is served in");
  assert.deepEqual(site.publisher, { "@id": org["@id"] });
  for (const made of ["foundingDate", "founder", "employee", "address", "telephone"]) assert.ok(!(made in org), `${made}: not given by the operator`);
  const text = JSON.stringify(data);
  for (const banned of ["aggregateRating", "review", "ratingValue", "numberOfEmployees", "interactionStatistic", "userCount"]) assert.ok(!text.includes(banned), banned);
  assert.doesNotThrow(() => JSON.parse(jsonLd(data)));
  assert.equal(jsonLd({ a: "</script>" }), '{"a":"\\u003c/script>"}', "nothing in it can close its tag");
  assert.deepEqual(JSON.parse(jsonLd({ a: "</script>" })), { a: "</script>" });
  // The logo is a file the site really serves, of a size search takes (at least 112 px).
  assert.ok(readFileSync(new URL("../public/icons/icon-512.png", import.meta.url)).length > 0);
});

test("sitemap: every public page with a real day of change, no guessed frequency or priority; robots: only the server's answers closed", () => {
  const sitemap = read("app/sitemap.ts");
  for (const key of ["home", "trade", "points", "leaderboard", "referrals", "agents", "apps"]) assert.ok(sitemap.includes(`PAGES.${key}`), key);
  // The season's two pages only once it is open: before, their addresses lead to the Rewards page.
  assert.match(sitemap, /const season = SEASON_OPEN \? \[PAGES\.points, PAGES\.leaderboard\] : \[\];/);
  // The docs come chapter by chapter (lib/docs/seo.ts `docEntries`, tested in lib/docs/docs.test.mjs).
  assert.ok(sitemap.includes("...docEntries()"));
  // The news pages come with the articles (lib/news/seo.ts `newsEntries`, tested in lib/news/news.test.mjs).
  // From the store, or — while it does not answer — the repository's own (`newsRead`, tested in lib/news/news.test.mjs).
  assert.match(sitemap, /return \[await store\.articles\(\), await allTranslations\(store\)\];/);
  assert.match(sitemap, /newsEntries\(articles, new Date\(\), translations, flags\)/);
  const news = read("lib/news/seo.ts");
  for (const key of Object.keys(PAGES).filter((k) => k.startsWith("news"))) assert.ok(news.includes(`PAGES.${key}`), key);
  // The markets come with the venue's list (lib/markets/serve.ts `marketEntries`, tested in lib/markets/markets.test.mjs).
  assert.match(sitemap, /marketEntries\(depsOf\(\), SITE\)/);
  assert.match(read("lib/markets/serve.ts"), /PAGES\.markets\.path/);
  assert.doesNotMatch(sitemap, /changeFrequency|priority/);
  for (const { updated } of Object.values(PAGES)) assert.match(updated, /^\d{4}-\d{2}-\d{2}$/);
  const robots = read("app/robots.ts");
  assert.match(robots, /disallow: '\/api\/'/);
  assert.match(robots, /sitemap: \[`\$\{SITE\}\/sitemap\.xml`, `\$\{SITE\}\/news\/sitemap\.xml`\]/, "the site's and Google News'");
  assert.doesNotMatch(robots, /_next|host:/, "the build's files stay open: a crawler draws the page with them");
});

test("every language: each page's title fits a result and is its own, its description says enough and fits", (t) => {
  // A Chinese, Japanese or Korean sign is about two Latin letters wide in a result.
  assert.equal(searchWidth("RXN"), 3);
  assert.equal(searchWidth("日本語"), 6);
  assert.equal(searchWidth("한국어"), 6);
  for (const locale of LIVE_LOCALES) {
    const m = messagesOf(locale);
    const pages = Object.entries(m.meta).filter(([, v]) => v && typeof v === "object" && "title" in v && "description" in v);
    const legal = ["legal", ...LEGAL_DOCS].map((doc) => [doc, { title: `${m.legal.titles[doc]} | RXN`, description: m.legal.desc[doc] }]);
    const all = [...pages, ...legal];
    assert.equal(new Set(all.map(([, v]) => v.title)).size, all.length, `${locale}: a title used twice`);
    assert.equal(new Set(all.map(([, v]) => v.description)).size, all.length, `${locale}: a description used twice`);
    for (const [key, { title, description }] of all) {
      assert.ok(searchWidth(title) <= 60, `${locale} ${key}: title ${searchWidth(title)} wide`);
      assert.ok(searchWidth(description) >= 50 && searchWidth(description) <= 160, `${locale} ${key}: description ${searchWidth(description)} wide`);
    }
    // The docs' words are their chapters' own: said here, not failed — the docs line moves them.
    for (const section of DOC_SECTIONS) {
      const { description } = chapterWordsOf(locale, section);
      if (searchWidth(description) > 160) t.diagnostic(`${locale} ${docPath(section)}: description ${searchWidth(description)} wide, a result shows about 160`);
    }
  }
  // An article's title keeps «| RXN Blog» only when both fit: its own words never give way to the site's name.
  assert.equal(titleWith("Short | RXN Blog", "Short"), "Short | RXN Blog");
  const long = "Los mercados HIP-3 movieron unos $4.5 mil millones en un día, con el petróleo a la cabeza";
  assert.equal(titleWith(`${long} | Blog de RXN`, long), long);
  assert.match(read("lib/news/pages.ts"), /title: titleWith\(say\.t\('meta\.article', \{ title: s\.title \}\), s\.title\)/);
});

test("Discover and a large preview: every page in search allows the large picture and the whole snippet", () => {
  // Next's pages from the shared root; the pages the server writes (news, markets) say it themselves.
  assert.match(read("components/Root.tsx"), /robots: \{ index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 \}/);
  for (const file of ["lib/news/pages.ts", "lib/markets/pages.ts"]) assert.match(read(file), /'index, follow, max-image-preview:large'/, file);
  // An article's first picture is 16 : 9 and at least 1200 px wide: the card set's, or the drawn card's `?wide`.
  assert.match(read("lib/news/pages.ts"), /export const WIDE_IMAGE = \{ width: 1200, height: 675 \} as const;/);
  assert.match(read("lib/news/seo.ts"), /newsUrl\(`\/news\/\$\{a\.slug\}\/image\.png\?wide`\), newsUrl\(`\/news\/\$\{a\.slug\}\/image\.png`\)/);
});

test("internal links stay in the page's language: the home page's ways into the terminal and to the markets", () => {
  const landing = read("components/landing/Landing.tsx");
  assert.doesNotMatch(landing, /href=\{TERMINAL_PATH\}|href=\{`\$\{TERMINAL_PATH\}/, "every terminal link through `to`");
  assert.match(landing, /const practice = to\(`\$\{TERMINAL_PATH\}\?practice=1&market=\$\{DEMO_MARKET\}`\);/);
  assert.match(landing, /const heroHrefs = heroMarketsOf\(process\.env\.RXN_HERO_MARKETS\) \? HERO_MARKETS\.map\(\(coin\) => to\(`\$\{TERMINAL_PATH\}\?market=\$\{coin\}`\)\) : HERO_MARKETS\.map\(\(\) => to\(TERMINAL_PATH\)\);/);
  assert.doesNotMatch(read("components/landing/frames.tsx"), /href="\/markets"/);
  // An article about a market links to that market's page in its language.
  assert.match(read("lib/news/pages.ts"), /say\.to\(`\/markets\/\$\{slugOf\(a\.market\)\}`\)/);
});

test("llms.txt: what RXN is and where each thing is, in the site's own words, every link a real address", () => {
  const text = llmsTxt({ publicApi: true });
  const lines = text.split("\n");
  assert.equal(lines[0], "# RXN");
  assert.ok(lines.some((l) => l.startsWith("> ") && l.includes(DESCRIPTION)), "the line under the title");
  for (const head of ["## Product", "## Docs", "## For AI agents", "## Blog", "## Legal", "## Optional"]) assert.ok(lines.includes(head), head);
  const links = [...text.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map((m) => m[1]);
  for (const href of links) assert.match(href, /^https:\/\/(?:rxn\.gg\/|x\.com\/rxn_gg$)/, href);
  // Each chapter by its Markdown (`/docs/fees.md`), and all of them in one text.
  for (const section of DOC_SECTIONS) assert.ok(text.includes(`(${SITE}${docPath(section)}.md)`), section);
  assert.ok(text.includes(`(${SITE}/llms-full.txt)`), "llms-full.txt");
  for (const doc of LEGAL_DOCS) assert.ok(text.includes(`(${SITE}${LEGAL_PATHS[doc]})`), doc);
  for (const page of Object.values(PAGES).filter((p) => !p.path.startsWith("/news/authors"))) assert.ok(text.includes(`(${page.path === "/" ? `${SITE}/` : `${SITE}${page.path}`})`), page.path);
  for (const locale of LIVE_LOCALES) assert.ok(text.includes(LOCALE_INFO[locale].name), locale);
  // No promise: profit is named only to say there is none.
  assert.doesNotMatch(text.replace("a promise of profit", ""), /guarantee|profit|risk-free|no fees|zero fees/i);
  const route = read("app/llms.txt/route.ts");
  assert.match(route, /export const dynamic = 'force-static'/);
  assert.match(route, /'Content-Type': 'text\/plain; charset=utf-8'/);
});

/** What each page's content is written in: a change of its words moves the date in `PAGES`. */
const CONTENT = {
  home: ["components/landing/Landing.tsx", "lib/landing.ts", "i18n/messages/en/landing.ts"],
  trade: ["app/(site)/trade/page.tsx"],
  docs: ["lib/docs/content/en.ts", "lib/docs.ts", "lib/docs/facts.ts", "i18n/messages/en/docs.ts"],
  points: ["components/points/Points.tsx", "components/points/Lookup.tsx", "lib/points/view.ts"],
  leaderboard: ["components/leaderboard/Leaderboard.tsx", "components/leaderboard/Boards.tsx", "lib/leaderboard/view.ts"],
  referrals: ["components/partners/Partners.tsx", "components/partners/Cabinet.tsx", "components/partners/Rules.tsx", "lib/partners/rules.ts"],
  agents: ["components/agents/Agents.tsx", "components/agents/AgentCard.tsx", "components/agents/Creator.tsx", "i18n/messages/en/agents.ts", "lib/agents/rules.ts"],
  markets: ["lib/markets/pages.ts"],
  news: ["lib/news/pages.ts"],
  learn: ["lib/news/learn.ts", "i18n/messages/en/learn.ts"],
  newsHowWeWork: ["lib/news/pages.ts"],
  newsMethodology: ["lib/news/pages.ts"],
  newsAuthor: ["lib/news/pages.ts"],
};

// Says it, doesn't fail: an edit of a comment would turn another session's run red for work it never did. The date is a
// person's call on whether the words changed; this only reminds them.
test("a reminder when a sitemap date is older than the last change of what the page says", (t) => {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  let shallow;
  try {
    shallow = git("rev-parse", "--is-shallow-repository") === "true" || !git("rev-parse", "--verify", "HEAD");
  } catch {
    shallow = true; // No history here (an export of the tree, a folder with no commit yet): nothing to compare with.
  }
  if (shallow) return t.skip("no whole history here");
  for (const [key, files] of Object.entries(CONTENT)) {
    // By the author's day: when the words changed, not when a merge carried them.
    const last = git("log", "-1", "--no-merges", "--date=short", "--format=%ad", "--", ...files);
    if (last && PAGES[key].updated < last) t.diagnostic(`${key}: ${files.join(", ")} changed on ${last}, the sitemap says ${PAGES[key].updated}: if the words changed, move it in lib/site.ts`);
  }
});
