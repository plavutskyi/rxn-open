import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { LIVE_LOCALES, LOCALE_INFO } from "../../i18n/config.ts";
import { chapterOf, ENGLISH } from "./content/index.ts";
import { docFacts } from "./facts.ts";
import { chapterMarkdown, docMarkdownPath, docsMarkdown, markdownResponse } from "./markdown.ts";
import { DOC_SECTIONS, docPath } from "./sections.ts";
import { plain, fill, standing } from "./text.ts";
import { updatedOf } from "./updated.ts";
import { ROUTE_FILES } from "../../scripts/locales.mjs";

/**
 * Every chapter of rxn.gg/docs as Markdown (`markdown.ts`): at `/docs/<chapter>.md` in each language, all of them in one
 * text at rxn.gg/llms-full.txt, and on the clipboard from «Copy page» — the same words the page shows.
 */

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const facts = docFacts("en", {});
const ALL_ON = Object.fromEntries(Object.keys(facts.flags).map((k) => [k, true]));
const ALL_OFF = Object.fromEntries(Object.keys(facts.flags).map((k) => [k, false]));
const allBlocks = (blocks) => blocks.flatMap((b) => ("more" in b ? [b, ...allBlocks(b.body)] : [b]));

test("each chapter has its Markdown address: /docs.md for the introduction, /docs/<chapter>.md for the rest", async () => {
  assert.equal(docMarkdownPath("intro"), "/docs.md");
  assert.equal(docMarkdownPath("fees"), "/docs/fees.md");
  // A folder each, built once, as the pages are — and the same in every language (`scripts/locales.mjs`).
  for (const section of DOC_SECTIONS) {
    const file = `${docMarkdownPath(section).slice(1)}/route.ts`;
    const route = read(`app/${file}`);
    assert.match(route, /export const dynamic = 'force-static';/, file);
    assert.match(route, new RegExp(`return markdownResponse\\('en', '${section}'\\);`), file);
    assert.ok(ROUTE_FILES.includes(file), `${file}: copied into every language`);
    for (const locale of LIVE_LOCALES.filter((l) => l !== "en")) assert.ok(existsSync(new URL(`../../app/${locale}/${file}`, import.meta.url)), `${locale}/${file}`);
  }
  // The answer: Markdown, a day on the CDN, the page named as its canonical address — in the page's language.
  const response = markdownResponse("uk", "fees");
  assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.match(response.headers.get("cache-control"), /s-maxage=86400/);
  assert.equal(response.headers.get("link"), '<https://rxn.gg/uk/docs/fees>; rel="canonical"');
  assert.match(await response.text(), /^# /);
});

test("a chapter's Markdown is the page: its title, its date, every part, figures written in, whole links, in each language", () => {
  for (const locale of LIVE_LOCALES) {
    const { values, flags } = docFacts(locale, {});
    for (const section of DOC_SECTIONS) {
      const md = chapterMarkdown(locale, section, {});
      const { chapter } = chapterOf(locale, section);
      const where = `${locale} ${section}`;
      assert.ok(md.startsWith(`# ${plain(fill(chapter.title, values))}\n`), `${where}: its title first`);
      const date = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${updatedOf(section)}T00:00:00Z`));
      assert.ok(md.includes(date), `${where}: the chapter's own date`);
      assert.doesNotMatch(md, /\{[a-zA-Z][a-zA-Z0-9]*\}/, `${where}: a figure left unwritten`);
      assert.doesNotMatch(md, /\]\(\/(?!\/)/, `${where}: a link without its site`);
      const parts = standing(chapter.blocks, flags).filter((b) => "h2" in b).length;
      assert.equal(md.split("\n").filter((line) => line.startsWith("## ")).length, parts, `${where}: every part, once`);
    }
  }
  // Every disclosure opened, every frame with its address, a table as a table.
  const trading = chapterMarkdown("en", "trading", {});
  assert.match(trading, /^### Every check and switch$/m);
  assert.match(trading, /!\[[^\]]+\]\(https:\/\/rxn\.gg\/docs-shots\/ticket2\/en\.webp\)/);
  assert.match(trading, /^\| Order \| What it does \|$/m);
  assert.match(chapterMarkdown("uk", "fees", {}), /https:\/\/rxn\.gg\/uk\/docs\/fees/, "a language's links stay in it");
});

test("llms-full.txt: every chapter in English, in reading order, in one text", () => {
  const full = docsMarkdown({});
  let at = 0;
  for (const section of DOC_SECTIONS) {
    const title = `# ${plain(fill(ENGLISH[section].title, facts.values))}`;
    const found = full.indexOf(`\n${title}\n`, at);
    assert.ok(found > at, `${section}: in its place`);
    at = found;
  }
  assert.match(full, /^# RXN Docs\n/);
  const route = read("app/llms-full.txt/route.ts");
  assert.match(route, /export const dynamic = 'force-static';/);
  assert.match(route, /docsMarkdown\(\)/);
});

test("«Copy page» beside each chapter's date copies its Markdown, and a link opens it", () => {
  const page = read("components/docs/Docs.tsx");
  assert.match(page, /<CopyPage src=\{to\(docMarkdownPath\(section\)\)\}/);
  const button = read("components/docs/CopyPage.tsx");
  assert.match(button, /fetch\(src\)/);
  assert.match(button, /navigator\.clipboard/);
  assert.match(button, /<a className=\{s\.pageTool\} href=\{src\}/, "the Markdown opens without a script too");
});

/** A chapter that keeps the picture it has, as it is: the page for partners. */
const AS_IT_IS = ["partners"];

test("every chapter has a real frame or a scheme of its own, beyond its flow — and shows one whatever is switched on", () => {
  for (const section of DOC_SECTIONS) {
    if (AS_IT_IS.includes(section)) continue;
    for (const locale of LIVE_LOCALES) {
      const blocks = allBlocks(chapterOf(locale, section).chapter.blocks);
      assert.ok(blocks.some((b) => "shot" in b || "scheme" in b), `${locale} ${section}: no frame and no scheme`);
    }
    for (const [name, flags] of [["on", ALL_ON], ["off", ALL_OFF]]) assert.ok(allBlocks(standing(ENGLISH[section].blocks, flags)).some((b) => "shot" in b || "scheme" in b), `${section}: none stands with every switch ${name}`);
  }
  // The ticket's frames are the new ticket's, beside the steps: the old ticket's frame is gone from the docs; their own
  // frame of Chase (`algo`) is the new ticket's More options, with its price limit filled in.
  assert.equal(ENGLISH.trading.blocks[1].shot, "ticket2");
  assert.equal(ENGLISH.tools.blocks[1].shot, "algo");
  for (const section of DOC_SECTIONS) assert.ok(!allBlocks(ENGLISH[section].blocks).some((b) => b.shot === "ticket"), section);
  assert.ok(docPath("intro") === "/docs");
});
