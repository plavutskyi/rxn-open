import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LIVE_LOCALES, LOCALIZED_PAGES, PREFIXED_LOCALES } from "../../i18n/config.ts";
import { leaves } from "../../i18n/check.ts";
import { browserMessages, DICTIONARIES, en } from "../../i18n/messages/index.ts";
import { COMPANY_FOOT, footerHtml, footOf } from "../chrome.ts";
import { CONTACT } from "../legal/pages.ts";
import { PREDICT_ROWS } from "../legal/predict.ts";
import english from "../legal/text/en.ts";
import { STATIC_PAGES } from "../route.ts";
import { PAGE_FILES } from "../../scripts/locales.mjs";
import { flagsOf } from "../docs/facts.ts";
import { FEATURES, stateOf } from "../docs/features.ts";
import { aggState, CHANGELOG, predictionsState, RESTRICTED_GLANCE, STATUS_PARTS, STATUS_TONE, tradingStates } from "./model.ts";
import { ROADMAP_LINES, ROADMAP_STAGES, roadmapMark, roadmapOf, roadmapWhy } from "./roadmap.ts";
import { COMPANY_DOCS, COMPANY_ORDER, COMPANY_PAGES, COMPANY_PATHS, COMPANY_UPDATED, SECURITY_TXT_PATH } from "./pages.ts";
import { EXPIRES_DAYS, securityTxt } from "./security-txt.ts";
import { OFFICIAL_ORDER, officialLine } from "../official.ts";
import { digestOn } from "../monitor/live.ts";

const APP = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => readFileSync(join(APP, path), "utf8");

test("every company page is a page of every language, built once, in the sitemap and in the footer", () => {
  assert.deepEqual(COMPANY_PAGES, [...COMPANY_PAGES].sort(), "one a line, by the alphabet");
  assert.deepEqual(COMPANY_PAGES, COMPANY_DOCS.map((page) => COMPANY_PATHS[page]));
  assert.deepEqual([...COMPANY_ORDER].sort(), [...COMPANY_DOCS].sort(), "the row names each page once");
  assert.deepEqual(COMPANY_FOOT.flatMap(([, pages]) => pages), COMPANY_ORDER, "the footer in the row's order");
  const mw = read("middleware.ts");
  for (const path of COMPANY_PAGES) {
    assert.ok(LOCALIZED_PAGES.includes(path), path);
    assert.ok(PAGE_FILES.includes(`${path.slice(1)}/page.tsx`), path);
    assert.ok(STATIC_PAGES.includes(path), path);
    for (const locale of PREFIXED_LOCALES) assert.ok(STATIC_PAGES.includes(`/${locale}${path}`), `${locale}${path}`);
    assert.match(read(`app/(site)${path}/page.tsx`), /export const dynamic = 'error'/, path);
    assert.ok(mw.includes(`{ source: '${path}', has: [{ type: 'cookie', key: 'rxn_locale' }] }`), `the language door at ${path}`);
  }
  assert.match(read("app/sitemap.ts"), /const company = COMPANY_PAGES\.flatMap\(\(path\) => entries\(\{ path, updated: COMPANY_UPDATED \}\)\)/);
  assert.match(COMPANY_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
  for (const locale of LIVE_LOCALES) {
    const html = footerHtml(locale, footOf({ predictions: true }));
    for (const path of COMPANY_PAGES) assert.ok(html.includes(`href="${locale === "en" ? path : `/${locale}${path}`}"`), `${locale} ${path}`);
  }
});

test("security.txt: the operator's address, the policy, an expiry under a year ahead, at the RFC's path", () => {
  const now = new Date("2026-11-06T10:00:00.250Z");
  const txt = securityTxt("https://rxn.gg", now);
  assert.equal(SECURITY_TXT_PATH, "/.well-known/security.txt");
  assert.match(txt, new RegExp(`^Contact: mailto:${CONTACT.email}$`, "m"));
  assert.match(txt, /^Policy: https:\/\/rxn\.gg\/security$/m);
  assert.match(txt, /^Canonical: https:\/\/rxn\.gg\/\.well-known\/security\.txt$/m);
  assert.match(txt, /^Preferred-Languages: en, uk$/m);
  const expires = txt.match(/^Expires: (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)$/m)?.[1];
  assert.ok(expires, "Expires is required, RFC 3339");
  const ahead = (Date.parse(expires) - now.getTime()) / 86_400_000;
  assert.ok(ahead > EXPIRES_DAYS - 1 && ahead < 365, `${ahead} days ahead`);
  assert.ok(txt.endsWith("\n"));
  assert.doesNotMatch(txt, /Acknowledg|Encryption|Hiring/, "nothing the operator has not given");
  const route = read("app/.well-known/security.txt/route.ts");
  assert.match(route, /export const dynamic = 'force-dynamic'/);
  assert.match(route, /'content-type': 'text\/plain; charset=utf-8'/);
});

test("the changelog: days newest first, a change once, each in every language's words, no task numbers", () => {
  const days = CHANGELOG.map(({ day }) => day);
  assert.deepEqual(days, [...days].sort().reverse());
  for (const day of days) assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  const ids = CHANGELOG.flatMap(({ items }) => items.map(([id]) => id));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(ids), new Set(Object.keys(en.company.changelog.items)), "every change has its words, and no words stand without a change");
  // The newest days on view, the rest one tap away under «Earlier changes» — in every language.
  const page = read("components/company/Changelog.tsx");
  assert.match(page, /export const CHANGELOG_SHOWN = 2;/);
  assert.match(page, /\{timeline\(days\.slice\(0, CHANGELOG_SHOWN\)\)\}/);
  assert.match(page, /<details className=\{`\$\{s\.more\} \$\{s\.earlier\}`\}>\s*<summary>\{t\('changelog\.earlier'\)\}<\/summary>\s*<div className=\{s\.moreBody\}>\{timeline\(earlier\)\}<\/div>/);
  for (const locale of LIVE_LOCALES) {
    const items = Object.values(DICTIONARIES[locale].company.changelog.items).join(" ");
    assert.ok(DICTIONARIES[locale].company.changelog.earlier.length > 0, locale);
    assert.doesNotMatch(items, /\bMCP\b|OpenAPI|webhook|\bCSV\b|HIP-3/i, `${locale}: no developer's words in the changelog`);
  }
});

test("the roadmap: each line's stage read from its features on the deployment, never written — it cannot lag /docs/map", () => {
  const ids = ROADMAP_LINES.map((line) => line.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(ids), new Set(Object.keys(en.company.roadmap.items)), "every line has its words, and no words stand without a line");
  for (const line of ROADMAP_LINES) {
    if ("site" in line) continue;
    assert.ok(line.features.length > 0, `${line.id} names its features`);
    for (const id of line.features) assert.ok(FEATURES.some((feature) => feature.id === id), `${line.id}: «${id}» is a feature of the map`);
  }
  const switches = Object.keys(flagsOf({}));
  const off = Object.fromEntries(switches.map((name) => [name, false]));
  const on = Object.fromEntries(switches.map((name) => [name, true]));
  // Every switch alone, all off and all on: each line stands in one stage, Live only when every feature of it is live on
  // the map, Next only while every one is planned. Early access is not Live: the agents stay in Building.
  for (const flags of [off, on, ...switches.map((name) => ({ ...off, [name]: true }))]) {
    const roadmap = roadmapOf(flags);
    assert.deepEqual(ROADMAP_STAGES.flatMap((stage) => roadmap[stage]).sort(), [...ids].sort(), "each line in one stage");
    for (const line of ROADMAP_LINES) {
      if ("site" in line) {
        assert.ok(roadmap.live.includes(line.id), line.id);
        continue;
      }
      const states = line.features.map((id) => stateOf(FEATURES.find((feature) => feature.id === id), flags));
      assert.equal(roadmap.live.includes(line.id), states.every((state) => state === "live"), `${line.id}: ${states}`);
      assert.equal(roadmap.next.includes(line.id), states.every((state) => state === "planned"), `${line.id}: ${states}`);
    }
    assert.ok(roadmap.building.includes("agents"), "early access is not Live");
  }
  assert.match(en.company.changelog.items.agents, /early access/);
  // What stands behind a switch is not Live while the switch is off.
  const plain = roadmapOf(off);
  for (const id of ["simpleTicket", "smartOrder", "scalpDesk", "portfolioWeek", "publicApi", "arena", "autopilot"]) assert.ok(!plain.live.includes(id), id);
  // rxn.gg as /docs/map reads it on 8.11: the switches on Production that day — the arena, the autopilot, the rewards'
  // register, the assistant, the grid and the day limit off.
  const site = { ...off, trading: true, bridge: true, withdraw: true, predictions: true, agg: true, agentMarket: true, agents: true, partners: true, competitions: true, ladder: true, multi: true, feeMeter: true, publicApi: true, simple: true, playbook: true, smart: true, radar: true, bestVenue: true };
  assert.deepEqual(roadmapOf(site), {
    live: ["terminal", "guard", "simpleTicket", "smartOrder", "scalpDesk", "practice", "predictions", "money", "portfolioWeek", "referrals", "phone", "publicApi", "languages"],
    building: ["season", "agents", "agentConnect", "bots", "alerts", "assistant", "autopilot", "arena", "push", "apps", "botSentence", "copy", "autopilotServer", "hostedMcp", "spotTicket"],
    // Next is what the map holds as Planned — the right third is never empty while anything is.
    // «Follow» is merged behind its switch — Building, no longer Planned. So is the hosted MCP server. Spot in the ticket too.
    // Bots on RXN's server, stage 1, merged behind `RXN_BOTS_SERVER` — Building too.
    next: ["eventHedge", "baskets", "botMarket", "leagues", "workspaces"],
  });
  // The points season: Building — «soon» — until the deployment names the day it opens, Live from then.
  assert.ok(roadmapOf({ ...site, season: true }).live.includes("season"));
  assert.ok(!roadmapOf({ ...site, season: true }).building.includes("season"));
  // The referrals pay today whatever the season: their line stands apart, and stays Live.
  assert.ok(roadmapOf(site).live.includes("referrals"));
  assert.ok(roadmapOf({ ...site, partners: false }).building.includes("referrals"));
  // Every feature the map holds as Planned stands on the roadmap's Next, by a line of its own.
  const planned = FEATURES.filter((f) => stateOf(f, site) === "planned").map((f) => f.id);
  const nextFeatures = ROADMAP_LINES.filter((line) => roadmapOf(site).next.includes(line.id)).flatMap((line) => line.features);
  for (const id of planned) assert.ok(nextFeatures.includes(id), `${id}: planned, so on Next`);
  // The page reads the deployment's own switches, as the map does, when it is built.
  const page = read("components/company/Roadmap.tsx");
  assert.match(page, /roadmapOf\(flagsOf\(process\.env\)\)/);
});

/**
 * A line whose feature another switch took the place of (`unless` in the registry) stands where the registry
 * puts it — the simple ticket In Demo once the new ticket trades real money — and says why in one plain line, in every
 * language, so the step never reads as one back.
 */
test("the roadmap: a line whose place another switch took keeps its honest stage and says why, in every language", () => {
  const off = Object.fromEntries(Object.keys(flagsOf({})).map((name) => [name, false]));
  for (const line of ROADMAP_LINES) {
    if ("site" in line) continue;
    const taken = line.features.some((id) => FEATURES.find((feature) => feature.id === id)?.unless);
    for (const locale of LIVE_LOCALES) {
      const why = DICTIONARIES[locale].company.roadmap.why?.[line.id];
      assert.equal(Boolean(why), Boolean(taken), `${locale} ${line.id}: words of why exactly where another switch can take the line's place`);
    }
  }
  const site = { ...off, trading: true, simple: true, ticket2: true };
  assert.equal(roadmapWhy("simpleTicket", site), true);
  assert.ok(roadmapOf(site).building.includes("simpleTicket"), "honest: In Demo is not Live");
  assert.equal(roadmapMark("simpleTicket", site), "practice");
  assert.equal(roadmapWhy("simpleTicket", { ...site, ticket2: false }), false, "the simple ticket trades real money: nothing to explain");
  assert.equal(roadmapWhy("simpleTicket", { ...site, simple: false }), false, "switched off: being built, no step to explain");
  assert.equal(roadmapWhy("terminal", site), false);
  const page = read("components/company/Roadmap.tsx");
  assert.match(page, /whys=\{roadmap\[stage\]\.map\(\(id\) => \(roadmapWhy\(id, flags\) \? t\(`roadmap\.why\.\$\{id\}`/);
});

test("the roadmap — each stage shows its first lines, three on a phone and six on a desk, the rest one tap away", () => {
  const page = read("components/company/Roadmap.tsx");
  assert.match(page, /<StageLines id=\{`\$\{stage\}-lines`\} lines=\{roadmap\[stage\]\.map\(\(id\) => t\(`roadmap\.items\.\$\{id\}`/);
  assert.match(page, /all=\{t\('roadmap\.all', \{ n: roadmap\[stage\]\.length \}\)\} less=\{t\('roadmap\.less'\)\}/);
  const lines = read("components/company/StageLines.tsx");
  assert.match(lines, /export const STAGE_SHOWN = 3;/);
  assert.match(lines, /export const STAGE_SHOWN_WIDE = 6;/);
  assert.match(lines, /<li key=\{line\} data-rest=\{i >= STAGE_SHOWN \? '' : undefined\} data-far=\{i >= STAGE_SHOWN_WIDE \? '' : undefined\}>/);
  assert.match(lines, /lines\.length > STAGE_SHOWN && \(\s*<button type="button" className=\{s\.stageMore\} data-wide=\{lines\.length > STAGE_SHOWN_WIDE \? '' : undefined\} aria-expanded=\{open\} aria-controls=\{id\}/);
  const css = read("components/company/company.module.css");
  assert.match(css, /\.stage ul:not\(\[data-open\]\) > li\[data-far\] \{\s*display: none;\s*\}\s*\.stageMore\[data-wide\] \{\s*display: flex;\s*\}\s*\.stageMore \{\s*display: none;/, "a desk: six lines a column, «Show all» only past them");
  assert.match(css, /@media \(max-width: 720px\) \{\s*\/\*[^*]*\*\/\s*\.stage ul:not\(\[data-open\]\) > li\[data-rest\] \{\s*display: none;\s*\}\s*\.stageMore \{\s*display: flex;/);
  // rxn.gg's thirty-three lines come to nine on a phone, three a stage, each stage with its «Show all».
  const site = { ...Object.fromEntries(Object.keys(flagsOf({})).map((k) => [k, false])), trading: true, bridge: true, withdraw: true, predictions: true, agg: true, agentMarket: true, agents: true, partners: true, competitions: true, ladder: true, multi: true, feeMeter: true, publicApi: true, simple: true, playbook: true, smart: true, radar: true, bestVenue: true };
  const roadmap = roadmapOf(site);
  assert.equal(ROADMAP_STAGES.reduce((sum, stage) => sum + roadmap[stage].length, 0), 33);
  assert.equal(ROADMAP_STAGES.reduce((sum, stage) => sum + Math.min(3, roadmap[stage].length), 0), 9);
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].company.roadmap;
    assert.match(words.all, /\{n\}/, locale);
    assert.ok(words.less.length > 0, locale);
  }
});

test("the feature registry stays on the server: the status board's browser code never carries the roadmap", () => {
  // `model.ts` rides to the browser with the status board: it imports nothing, so neither the registry nor the roadmap.
  assert.match(read("components/company/StatusBoard.tsx"), /^'use client';/);
  assert.match(read("components/company/StatusBoard.tsx"), /from '@\/lib\/company\/model'/);
  assert.doesNotMatch(read("lib/company/model.ts"), /^import /m, "model.ts imports nothing");
  // The roadmap, which reads the registry, is imported only where the page is built on the server.
  const importers = [];
  for (const dir of ["app", "components", "lib"]) {
    for (const file of readdirSync(join(APP, dir), { recursive: true })) {
      if (!/\.tsx?$/.test(file)) continue;
      // On Windows `readdirSync` names nested files with `\`: the path is compared with `/`.
      const path = `${dir}/${String(file).replaceAll("\\", "/")}`;
      if (/lib\/company\/roadmap'|\.\/roadmap\.ts'/.test(read(path))) importers.push(path);
    }
  }
  assert.deepEqual(importers, ["components/company/Roadmap.tsx"]);
  for (const path of importers) assert.doesNotMatch(read(path), /^'use client';/m, `${path} is built on the server`);
});

test("the company's words: whole in every language, no internal numbers, no dates on the roadmap, no contact but the operator's", () => {
  for (const locale of LIVE_LOCALES) {
    const words = leaves(DICTIONARIES[locale].company);
    assert.deepEqual(Object.keys(words).sort(), Object.keys(leaves(en.company)).sort(), locale);
    for (const [key, text] of Object.entries(words)) {
      assert.doesNotMatch(text, /RXN-\d|#\d|П-\d|\bdecision \d/i, `${locale} ${key}: no task or decision numbers`);
      // Addresses come in as values (`{email}`, `CONTACT`): no address, link or handle written into the words.
      assert.doesNotMatch(text, /@|https?:|t\.me|mailto/, `${locale} ${key}`);
      if (key.startsWith("roadmap.")) assert.doesNotMatch(text, /\b20\d\d\b|\bQ[1-4]\b/, `${locale} ${key}: the roadmap has no dates`);
    }
  }
  // The honest lines say what is not there.
  assert.match(en.company.security.cards.audit.title, /No audit/);
  assert.match(en.company.security.bounty, /no paid bug bounty/);
  assert.match(en.company.status.report, /No incident history/);
  assert.doesNotMatch(JSON.stringify(en.company), /guarantee|risk-free|profit(?!\.)/i, "no promise of profit");
  // What a feature does, as the feature does it: the fee meter shows 30 days and the last 7 (components/portfolio/Meter.tsx),
  // never a week day by day; the simple ticket trades at 1× isolated, where a buy has no liquidation for Guard to stand ahead of.
  assert.match(en.company.changelog.items.feeMeter, /last 7 days: trades a day, maker and taker, Guard fires/);
  assert.match(read("i18n/messages/en/meter.ts"), /week: 'Last 7 days'/);
  for (const locale of LIVE_LOCALES) assert.doesNotMatch(DICTIONARIES[locale].company.changelog.items.simpleTicket, /Guard/, `${locale}: the simple ticket promises no Guard`);
  assert.match(read("i18n/messages/en/simple.ts"), /at 1× has no liquidation price, so no automatic stop is placed/);
  // The radar: the event against its perp works and comes first; one event on two venues only where both state their rules
  // (AGG gives most of its venues' rules as none, so «Same event» is often empty).
  assert.match(en.company.changelog.items.radar, /a price event against its perp, and one event’s odds on two venues where both state their rules/);
  assert.equal(en.radar.perp.head, "Event against its perp");
  assert.match(en.radar.same.none, /under the same rules/);
  assert.deepEqual(Object.keys(browserMessages("en", true).company), [], "the company's words never ride to the browser");
});

test("status: each part's state from what the server and Hyperliquid answer, never assumed", () => {
  assert.deepEqual(STATUS_PARTS, ["site", "trading", "agents", "hyperliquid", "predictions", "agg", "points"]);
  assert.deepEqual(tradingStates(404, null), { trading: "off", agents: "off" }, "a build without trading");
  assert.deepEqual(tradingStates(200, { open: true, agents: true }), { trading: "open", agents: "open" });
  assert.deepEqual(tradingStates(200, { open: false, agents: false }), { trading: "reduce", agents: "reduce" }, "closing still works");
  assert.deepEqual(tradingStates(200, { open: true, agents: false }), { trading: "open", agents: "reduce" });
  assert.deepEqual(tradingStates(502, { error: "x" }), { trading: "down", agents: "down" });
  assert.deepEqual(tradingStates(200, null), { trading: "down", agents: "down" });
  assert.equal(aggState(200, { reads: true, trading: true }), "open");
  assert.equal(aggState(200, { reads: true, trading: false }), "read");
  assert.equal(aggState(200, { reads: false, trading: false }), "off");
  assert.equal(aggState(500, null), "down");
  assert.equal(predictionsState("trade"), "open");
  assert.equal(predictionsState("read"), "read");
  assert.equal(predictionsState("off"), "off");
  for (const state of Object.keys(STATUS_TONE)) assert.ok(en.company.status.states[state], state);
});

test("restricted regions at a glance: every place and every row from the binding text, pointing to its section", () => {
  const text = JSON.stringify(english.restricted);
  // A section's id, or an older anchor merged into it (`#venues` lands on the venues table, `#predictions`).
  const ids = english.restricted.sections.flatMap((section) => [section.id, ...(section.also ?? [])]);
  // The venues table is drawn from code (`lib/legal/predict.ts`): its places are AGG's row there.
  const drawn = PREDICT_ROWS.find((row) => row.id === "agg").facts.flatMap((fact) => fact.places).filter((p) => "iso" in p).map((p) => p.iso);
  const names = new Intl.DisplayNames(["en-US"], { type: "region" });
  const phrase = { usTerritories: "and its territories", ontario: "Ontario", restOfCanada: "The rest of Canada", occupied: "Russian-occupied regions of Ukraine" };
  assert.deepEqual(RESTRICTED_GLANCE.map((row) => row.level), ["all", "sanctioned", "derivatives", "predictions", "sanctions"]);
  assert.deepEqual(RESTRICTED_GLANCE.map((row) => row.anchor), ["#everywhere", "#sanctioned", "#everywhere", "#venues", "#sanctioned"], "each row points to the section that lists its places");
  for (const { anchor, places, level } of RESTRICTED_GLANCE) {
    assert.ok(ids.includes(anchor.slice(1)), anchor);
    for (const place of places) {
      if (level === "predictions") {
        assert.ok("iso" in place && drawn.includes(place.iso), `${JSON.stringify(place)} is in AGG's row of the venues table`);
      } else if ("iso" in place) {
        const name = names.of(place.iso).replace(/\s*\(.*\)$/, "");
        assert.ok(text.includes(name), `${place.iso}: ${name} is in the text`);
      } else {
        assert.ok(phrase[place.word] && text.includes(phrase[place.word]), place.word);
        for (const locale of LIVE_LOCALES) assert.ok(DICTIONARIES[locale].company.restricted.places[place.word], `${locale} ${place.word}`);
      }
    }
  }
  // The rows' own words in English, held to the binding text.
  assert.match(text, /The whole Interface\./);
  assert.match(text, /Perpetual futures and other derivatives, and prediction markets\./);
  assert.match(text, /to the extent sanctions apply to you or to the service/);
  assert.match(text, /If such sanctions apply to you, you may not use the Interface/);
  // The venues table names no place from a list RXN has not checked; nor does the glance above it.
  for (const locale of LIVE_LOCALES) assert.doesNotMatch(DICTIONARIES[locale].company.restricted.venues, /Polymarket/, locale);
  for (const locale of LIVE_LOCALES) for (const { level } of RESTRICTED_GLANCE) assert.ok(DICTIONARIES[locale].company.restricted.levels[level], `${locale} ${level}`);
  assert.match(read("components/legal/Legal.tsx"), /\{doc === 'restricted' && \(\s*<div className=\{s\.field\}>\s*<RestrictedGlance locale=\{locale\} \/>/);
});

test("the pages say only what the code holds: the builder's address, the fee, the key's days, the contacts", () => {
  const security = read("components/company/Security.tsx");
  assert.match(security, /BUILDER_ADDRESS/);
  assert.match(security, /FEE_TENTHS\.standard/);
  assert.match(security, /KEY_DAYS\.choices/);
  assert.match(security, /mailto:\$\{CONTACT\.email\}\?subject=Security/);
  assert.match(security, /subject: 'Security'/, "every language quotes the subject the button fills");
  assert.match(read("components/company/Brand.tsx"), /subject: 'Press'/);
  const support = read("components/company/Support.tsx");
  for (const name of ["CONTACT.email", "CONTACT.chat", "CONTACT.x", "OFFICIAL_ORDER.map"]) assert.ok(support.includes(name), name);
  // RXN's own Telegram, never a person's account; the official accounts listed (the one list,
  // `lib/official.ts`, which CONTACT reads too); admins never write first.
  assert.doesNotMatch(support, /CONTACT\.telegram/, "no personal account on Support");
  assert.match(support, /t\('support\.officialNever'\)/);
  assert.match(en.company.support.officialNever, /^RXN admins never message first\./);
  for (const file of ["About", "Brand", "Changelog", "Company", "Roadmap", "Security", "Status", "StatusBoard", "Support", "RestrictedGlance"]) {
    const source = read(`components/company/${file}.tsx`);
    assert.doesNotMatch(source, /[\w.+-]+@[\w-]+\.[a-z]{2,}/, `${file}: no address written by hand`);
    assert.doesNotMatch(source, /robots|noindex/, file);
  }
});

test("support names the weekly digest and the bot's answers only where they are on — as the docs do", () => {
  const off = { community: false, digest: false };
  assert.deepEqual(OFFICIAL_ORDER.map((id) => officialLine(id, off)), ["line", "line", "line"]);
  assert.equal(officialLine("chat", { community: true, digest: false }), "lineBot");
  assert.equal(officialLine("channel", { community: false, digest: true }), "lineDigest");
  assert.equal(officialLine("x", { community: true, digest: true }), "line");
  /* The switches as this deployment reads them: off unless set. */
  assert.equal(flagsOf({}).community, false);
  assert.equal(digestOn({}), false);
  assert.equal(digestOn({ RXN_TG_DIGEST: "on" }), false, "no channel — no digest in it");
  assert.equal(digestOn({ RXN_TG_DIGEST: "on", RXN_TG_CHANNEL: "@rxn_gg" }), true);
  /* Every language: the plain line promises neither; the switched ones exist. */
  const BOT = /bot|бот|봇|ボット|机器人|robot/i;
  const DIGEST = /digest|дайджест|resumen|récapitulatif|ringkasan|まとめ|요약|resumo|özet|bản tin|摘要/i;
  for (const locale of LIVE_LOCALES) {
    const o = DICTIONARIES[locale].company.support.official;
    assert.doesNotMatch(o.chat.line, BOT, `${locale}: the chat's plain line names no bot`);
    assert.match(o.chat.lineBot, BOT, `${locale}: lineBot`);
    assert.doesNotMatch(o.channel.line, DIGEST, `${locale}: the channel's plain line names no digest`);
    assert.match(o.channel.lineDigest, DIGEST, `${locale}: lineDigest`);
  }
  const support = read("components/company/Support.tsx");
  assert.match(support, /officialLine\(id, on\)/);
  assert.match(support, /\{lineOf\(id\)\}/);
  assert.match(support, /flagsOf\(process\.env\)\.community/);
});

test("support says on view what RXN can't do with funds; only what to write waits behind «More»", () => {
  const support = read("components/company/Support.tsx");
  const more = support.indexOf("<MoreFold");
  assert.ok(more > 0);
  assert.ok(support.indexOf("t('support.cannot')") < more, "support.cannot before the fold, on view");
  assert.ok(support.indexOf("t('support.include')") > more, "what to write, one tap away");
});
