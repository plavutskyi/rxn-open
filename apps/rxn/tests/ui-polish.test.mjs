import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DICTIONARIES } from "../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";
import { CHROME_CSS } from "../lib/chrome.ts";

/**
 * The terminal and the pages, said once and in reach: what was
 * said twice is said once, what a finger misses is 44 px, and nothing stands over the page.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("the simple ticket's terms: one line, the same for either side — no side named, no side behind", () => {
  const source = read("components/simple/SimpleTicket.tsx");
  assert.match(source, /const says = stands\.some\(\(x\) => x\.guard\) \? t\('guard', \{ on: guard\.on \? 'yes' : 'no' \}\) : t\('noLiquidation'\);/);
  assert.match(source, /\{t\('terms'\)\} <i aria-hidden="true">·<\/i> \{says\}/);
  assert.doesNotMatch(source, /sideSays/);
  for (const locale of LIVE_LOCALES) assert.equal(DICTIONARIES[locale].simple.sideSays, undefined, locale);
});

test("the switch between Simple and Pro stands in one place: the professional ticket opens on the head, over the side", () => {
  const blocks = read("components/blocks/Blocks.tsx");
  // The head first, then Long and Short, then the ticket — as the simple ticket opens on its head.
  assert.match(blocks, /<ProHead>\s*<div className=\{s\.seg\} role="radiogroup" aria-label=\{t\('block\.side'\)\}>[\s\S]*?\{ticket\}\s*<\/ProHead>/);
  // Under it, the ticket's own head stands down: the live ticket's and Practice's alike, each drawn once.
  const simple = read("components/simple/SimpleTicket.tsx");
  assert.match(simple, /if \(!SIMPLE_BUILD \|\| above\) return null;/);
  assert.match(simple, /<ProSwitch \/>\s*<HeadAbove\.Provider value=\{true\}>\{children\}<\/HeadAbove\.Provider>/);
});

/* The amount's label, said once under its switch — the live ticket's and Demo's — is drawn and read in
   `lib/trading/ticket-amount.test.mjs`. */

test("a finger's targets: the phone's tabs 44 px, the footer's mark reached over 44 px", () => {
  const phone = read("components/phone/phone.module.css");
  assert.match(phone, /\.tab \{\n  position: relative;\n  height: 44px;/);
  // «Book» and «Spot» are narrower than 44: each tab reaches half the 22 px gap on either side.
  assert.match(phone, /\.tabs \{[^}]*gap: 22px;/);
  assert.match(phone, /\.tab::after \{\n  content: '';\n  position: absolute;\n  inset: 0 -11px;\n\}/);
  const coarse = CHROME_CSS.slice(CHROME_CSS.indexOf("@media (pointer:coarse)"));
  assert.ok(coarse.includes(".rx-brand{position:relative}"));
  // A mark of 24 px drawn in a link of 26: ten more above and below it.
  assert.ok(coarse.includes(".rx-brand::after{content:'';position:absolute;inset:-10px -4px}"));
});

test("the suggestion of a language stands over the page, in its flow: it covers nothing", () => {
  const root = read("components/Root.tsx");
  assert.ok(root.indexOf("<LanguageHint locale={locale} />") < root.indexOf("{children}"), "before the page, not over it");
  assert.equal(root.match(/<LanguageHint /g).length, 1);
  const css = read("i18n/language-hint.module.css");
  assert.doesNotMatch(css, /position: fixed/);
  assert.doesNotMatch(css, /^\s*bottom:/m);
});

test("the product map says a group's state once, by its heading; a chapter never runs past the table on a phone", () => {
  const docs = read("components/docs/Docs.tsx");
  const map = docs.slice(docs.indexOf("if ('map' in block)"), docs.indexOf("if ('h3' in block)"));
  assert.doesNotMatch(map, /StateBadge|head\.state|stateAt/);
  assert.equal((map.match(/<th scope="col">/g) ?? []).length, 2);
  const css = read("components/docs/docs.module.css");
  const table = css.slice(css.indexOf(".mapTable {"), css.indexOf(".mapTable td:last-child {\n    white-space: normal;") + 120);
  assert.doesNotMatch(table, /max-width: 112px/);
  assert.doesNotMatch(table, /nth-child\(2\)/);
});

test("«Show more» hands the keyboard to what it opened, never to the page's start", () => {
  const fold = read("components/landing/Fold.tsx");
  assert.match(fold, /if \(part && !first\) part\.tabIndex = -1;/);
  assert.match(fold, /\(first \?\? part\)\?\.focus\(\{ preventScroll: true \}\);/);
});
