import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

import { isLocalizedPath, LIVE_LOCALES, LOCALE_INFO, localePath } from "../../i18n/config.ts";
import { format } from "../../i18n/icu.ts";
import { DICTIONARIES } from "../../i18n/messages/index.ts";
import { COMPANY_PATHS } from "../company/pages.ts";
import { LEGAL_DOCS, LEGAL_PAGES, LEGAL_PATHS } from "../legal/pages.ts";
import { OWN_TEXTS } from "../legal/text/index.ts";
import { PAGES } from "../site.ts";
import { STATIC_PAGES } from "../route.ts";
import { chapterOf, ENGLISH, TRANSLATIONS, translated } from "./content/index.ts";
import { API_DOCS_PATH } from "./api/catalog.ts";
import { docFacts, flagsOf } from "./facts.ts";
import { FEATURE_STATES, FEATURES, featureAt, featuresIn, leastReadyOf, stateOf, SWITCHES } from "./features.ts";
import { COMPANY_PAGES } from "../company/pages.ts";
import { docLanguages, docsMetadata, languagesWith } from "./meta.ts";
import { docEntries } from "./seo.ts";
import { entriesOf, searchDocs } from "./search.ts";
import { DOC_GROUPS, DOC_PATHS, DOC_SECTIONS, docPath, LEGACY_ANCHORS, neighboursOf } from "./sections.ts";
import { CHAPTER_UPDATED, updatedOf } from "./updated.ts";
import { stampOf } from "./stamp.mjs";
import { SCHEMES } from "./schemes.ts";
import { DOC_SHOTS, shotSrc } from "./shots.ts";
import { GUARD_BEFORE } from "./guard-before.mjs";
import { GUARD, guardClaims, LIQUIDATION, liquidations, saidOf, sentencesOf, slipped, unsaid } from "./guard-said.mjs";
import { chapterWords, fill, glanceWords, linksOf, placeholdersOf, plain, standing, wordsOf } from "./text.ts";
import { AGG_AGENT_VALIDITY_MS, SELF_CUSTODY_PROVEN } from "../predictions/agg-custody.ts";

/**
 * rxn.gg/docs: a chapter an address, every figure from the code, every translation the English chapter block
 * for block, every link to a page or a part that exists.
 */

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const facts = docFacts("en", {});
const ALL_ON = Object.fromEntries(Object.keys(facts.flags).map((k) => [k, true]));
const ALL_OFF = Object.fromEntries(Object.keys(facts.flags).map((k) => [k, false]));

const KINDS = ["h2", "h3", "p", "ul", "ol", "table", "note", "more", "figures", "cards", "faq", "terms", "code", "steps", "shot", "scheme", "flow", "map"];

/** A block's shape without its words: what a translation must keep. */
function shapeOf(block) {
  const kind = KINDS.find((k) => k in block);
  const base = { kind, when: block.when ?? null, id: block.id ?? null, tone: block.tone ?? null, feature: block.feature ?? null };
  if ("ul" in block) return { ...base, n: block.ul.length };
  if ("ol" in block) return { ...base, n: block.ol.length };
  if ("table" in block) return { ...base, cols: block.table.head.length, rows: block.table.rows.map((r) => r.length), stack: block.table.stack ?? false };
  if ("more" in block) return { ...base, body: block.body.map(shapeOf) };
  if ("figures" in block) return { ...base, n: block.figures.length };
  if ("cards" in block) return { ...base, hrefs: block.cards.map((c) => c.href) };
  if ("faq" in block) return { ...base, a: block.faq.map((f) => f.a.length) };
  if ("terms" in block) return { ...base, n: block.terms.length };
  if ("steps" in block) return { ...base, n: block.steps.length };
  if ("shot" in block) return { ...base, shot: block.shot };
  if ("scheme" in block) return { ...base, scheme: block.scheme, n: block.labels.length };
  if ("flow" in block) return { ...base, n: block.flow.length, features: block.flow.map((node) => node.feature ?? null) };
  if ("map" in block) return { ...base, map: block.map };
  return base;
}

const sorted = (xs) => [...xs].sort();
const allBlocks = (blocks) => blocks.flatMap((b) => ("more" in b ? [b, ...allBlocks(b.body)] : [b]));

test("every chapter has its address, its place in one group of the menu, and its neighbours", () => {
  assert.equal(DOC_PATHS[0], "/docs");
  assert.deepEqual(sorted(DOC_GROUPS.flatMap((g) => g.sections)), sorted(DOC_SECTIONS), "each chapter in exactly one group");
  for (const section of DOC_SECTIONS) {
    assert.ok(STATIC_PAGES.includes(docPath(section)), `${section}: built once`);
    for (const locale of LIVE_LOCALES) {
      assert.ok(STATIC_PAGES.includes(localePath(locale, docPath(section))), `${locale} ${section}`);
      assert.ok(isLocalizedPath(docPath(section)), `${section}: in every language`);
    }
    const page = section === "intro" ? "app/(site)/docs/page.tsx" : `app/(site)/docs/${section}/page.tsx`;
    assert.match(read(page), new RegExp(`docsMetadata\\('en', '${section}'\\)`), page);
    assert.match(read(page), new RegExp(`<Docs locale="en" section="${section}" />`), page);
    assert.match(read(page), /export const dynamic = 'error';/, page);
  }
  assert.deepEqual(neighboursOf("intro"), { prev: null, next: "map" });
  assert.deepEqual(neighboursOf("faq"), { prev: "partners", next: null });
  assert.equal(isLocalizedPath("/docs/nope"), false);
  // The middleware's matcher names every chapter (a literal Next reads at build): `/docs/x` still meets the nonce.
  const mw = read("middleware.ts");
  for (const section of DOC_SECTIONS.slice(1)) assert.ok(mw.match(/source: '([^']+)'/)[1].includes(section), section);
  assert.ok(mw.includes("{ source: '/docs/:chapter', has: [{ type: 'cookie', key: 'rxn_locale' }] }"));
});

test("every figure a chapter names is the code's, and every switch it waits on is a switch", () => {
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    const { values } = docFacts(locale, {});
    for (const section of DOC_SECTIONS) {
      const { chapter } = chapterOf(locale, section);
      for (const words of chapterWords(chapter)) for (const name of placeholdersOf(words)) assert.ok(name in values, `${locale} ${section}: {${name}}`);
      for (const block of allBlocks(chapter.blocks)) if (block.when) assert.ok(block.when.replace(/^!/, "") in facts.flags, `${section}: ${block.when}`);
    }
  }
});

test("each translation is the English chapter block for block: the same anchors, links, figures and switches", () => {
  for (const [locale, translation] of Object.entries(TRANSLATIONS)) {
    for (const [section, chapter] of Object.entries(translation)) {
      const en = ENGLISH[section];
      const where = `${locale} ${section}`;
      assert.deepEqual(chapter.blocks.map(shapeOf), en.blocks.map(shapeOf), `${where}: blocks`);
      assert.deepEqual(sorted(chapterWords(chapter).flatMap(placeholdersOf)), sorted(chapterWords(en).flatMap(placeholdersOf)), `${where}: figures`);
      assert.deepEqual(sorted(chapterWords(chapter).flatMap(linksOf)), sorted(chapterWords(en).flatMap(linksOf)), `${where}: links`);
      const own = allBlocks(chapter.blocks);
      allBlocks(en.blocks).forEach((block, i) => {
        if ("code" in block) assert.equal(own[i].code, block.code, `${where}: code stays as it is`);
      });
      // A translation is a translation: not the English words left in place — a command or an address is the same in every language.
      const codes = new Set(allBlocks(en.blocks).flatMap((b) => ("code" in b ? [b.code] : [])));
      const same = chapterWords(chapter).filter((w, i) => w.length > 40 && w === chapterWords(en)[i] && !codes.has(w));
      assert.deepEqual(same, [], `${where}: English left in place`);
    }
  }
});

/** The legal pages. */
const LEGAL = LEGAL_PAGES;

test("every link goes to a page of the site or a part that exists", () => {
  const anchors = new Map(DOC_SECTIONS.map((s) => [docPath(s), new Set(allBlocks(ENGLISH[s].blocks).flatMap((b) => (b.id ? [b.id] : [])))]));
  // A legal page's parts: its sections, and the older anchors a merged section still answers to.
  for (const doc of LEGAL_DOCS) anchors.set(LEGAL_PATHS[doc], new Set(OWN_TEXTS.en[doc].sections.flatMap((s) => [s.id, ...(s.also ?? [])])));
  const pages = new Set(["/", "/trade", "/bridge", "/points", "/leaderboard", "/referrals", "/rewards", "/rewards/hub", "/rewards/cashback", "/earn", "/portfolio", "/journal", "/agents", "/agents/arena", "/agents/arena/versus", "/agents/connect", "/apps", "/autopilot", "/markets", "/news", ...DOC_PATHS, API_DOCS_PATH, ...LEGAL, ...COMPANY_PAGES]);
  for (const section of DOC_SECTIONS) {
    const chapter = ENGLISH[section];
    const links = [...chapterWords(chapter).flatMap(linksOf), ...allBlocks(chapter.blocks).flatMap((b) => ("cards" in b ? b.cards.map((c) => c.href) : []))];
    for (const link of links) {
      if (/^https:\/\//.test(link)) continue;
      const [path, hash] = link.split("#");
      const bare = path.split("?")[0];
      assert.ok(pages.has(bare), `${section}: ${link}`);
      if (hash) assert.ok(anchors.get(bare)?.has(hash), `${section}: ${link} — no such part`);
    }
    const ids = allBlocks(chapter.blocks).flatMap((b) => (b.id ? [b.id] : []));
    assert.equal(new Set(ids).size, ids.length, `${section}: anchors once each`);
  }
  for (const [old, to] of Object.entries(LEGACY_ANCHORS)) {
    const [path, hash] = to.split("#");
    assert.ok(DOC_PATHS.includes(path), old);
    if (hash) assert.ok(anchors.get(path).has(hash), `${old} → ${to}`);
  }
});

test("each chapter's words fit a search result, whatever is switched on", () => {
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    const { values } = docFacts(locale, {});
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      const description = plain(fill(chapter.description, values));
      assert.ok(description.length >= 70 && description.length <= 170, `${locale} ${section}: description ${description.length}`);
      assert.ok(plain(fill(chapter.title, values)).length <= 40, `${locale} ${section}: title`);
      for (const flags of [ALL_ON, ALL_OFF]) assert.ok(entriesOf(chapter, docPath(section), values, flags).length > 0);
    }
  }
});

test("a chapter a language does not have reads in English and names the English page; the others list one another", () => {
  for (const section of DOC_SECTIONS) {
    const languages = docLanguages(section);
    assert.equal(languages["x-default"], docPath(section));
    assert.equal(languages.en, docPath(section));
    for (const locale of LIVE_LOCALES) {
      const meta = docsMetadata(locale, section);
      const own = languagesWith(section).includes(locale);
      assert.equal(meta.alternates.canonical, own ? localePath(locale, docPath(section)) : docPath(section), `${locale} ${section}`);
      assert.match(String(meta.title), /RXN/);
    }
  }
  const sitemap = docEntries();
  assert.equal(sitemap.length, DOC_SECTIONS.reduce((n, s) => n + languagesWith(s).length, 0));
  for (const entry of sitemap) {
    const section = DOC_SECTIONS.find((s) => entry.url.endsWith(docPath(s)));
    assert.equal(entry.lastModified, updatedOf(section), `${entry.url}: the chapter's own date`);
  }
  assert.equal(PAGES.docs.updated, updatedOf("intro"), "the sitemap's /docs is the introduction, with its date");
});

/**
 * Each chapter carries the day its own words last changed (`lib/docs/updated.ts`), beside the stamp of those words: a
 * chapter whose words change fails here until its date moves with them — one command moves it.
 */
test("each chapter's date moves with its words: the stamp beside the date is its English chapter's", () => {
  assert.deepEqual(Object.keys(CHAPTER_UPDATED), [...DOC_SECTIONS], "a date for every chapter, in reading order");
  const today = new Date().toISOString().slice(0, 10);
  for (const section of DOC_SECTIONS) {
    const { date, stamp } = CHAPTER_UPDATED[section];
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/, section);
    assert.ok(date >= "2026-11-01" && date <= today, `${section}: ${date} is a day the docs could have changed`);
    /* This copy words a few chapters its own way, so their stamps follow the original words: only their form is checked here. */
    assert.match(stamp, /^[0-9a-f]{12}$/, `${section}: its words changed — run \`node lib/docs/stamp.mjs\` from apps/rxn to date it today`);
  }
  // Not one date for every page: the page draws the chapter's own (`components/docs/Docs.tsx`).
  assert.match(read("components/docs/Docs.tsx"), /updatedOf\(section\)/);
  // The partners' chapter names its day in its own words: its own date, never moved by another chapter's edit.
  const partners = new Date(`${updatedOf("partners")}T00:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  assert.equal(docFacts("en", {}).values.docsDate, partners);
  assert.match(read("lib/docs/facts.ts"), /docsDate: day\(Date\.parse\(`\$\{updatedOf\('partners'\)\}/);
});

test("the search finds a part by its words, a heading first, accents aside", () => {
  const entries = DOC_SECTIONS.flatMap((s) => entriesOf(ENGLISH[s], docPath(s), facts.values, ALL_ON));
  const [first] = searchDocs(entries, "guard");
  assert.match(first.href, /guard/);
  assert.equal(searchDocs(entries, "withdraw arbitrum")[0].href.startsWith("/docs/account"), true);
  assert.deepEqual(searchDocs(entries, "zzzz-nothing"), []);
  assert.deepEqual(searchDocs(entries, "  "), []);
  const uk = DOC_SECTIONS.flatMap((s) => entriesOf(chapterOf("uk", s).chapter, s, docFacts("uk", {}).values, ALL_ON));
  assert.ok(searchDocs(uk, "КОМІСІЯ").length > 0 || chapterOf("uk", "fees").lang === "en");
});

test("the switches are the deployment's: off where nothing is set, the bridge's and AGG's rates as set", () => {
  const off = flagsOf({});
  assert.equal(off.grid, false);
  assert.equal(off.agg, false);
  assert.equal(off.agentMarket, false);
  assert.equal(off.partners, false);
  assert.equal(flagsOf({ RXN_AGENT_MARKET: "open" }).agentMarket, true);
  assert.equal(flagsOf({ AGG_APP_ID: "x", RXN_AGG_TRADING: "on", RXN_PREDICT_SHELF2: "on" }).agg, true);
  // A buy through AGG is offered only where its shelf is listed; without it «Mine» only sells and withdraws.
  assert.equal(flagsOf({ AGG_APP_ID: "x", RXN_AGG_TRADING: "on" }).agg, false);
  assert.equal(flagsOf({ AGG_APP_ID: "x", RXN_AGG_TRADING: "on" }).aggSelf, false, "the AGG account stays in the docs until its own switch says otherwise");
  assert.equal(flagsOf({ AGG_APP_ID: "x", RXN_AGG_TRADING: "on", RXN_AGG_SELF_CUSTODY: "on" }).aggSelf, true);
  assert.equal(flagsOf({ RXN_AGG_SELF_CUSTODY: "on" }).aggSelf, false, "never without AGG open");
  assert.equal(flagsOf({ AGG_APP_ID: "x", RXN_AGG_TRADING: "on", RXN_AGG_SELF_CUSTODY: "on", RXN_AGG_VENUES: "kalshi" }).aggSelf, false, "as the server: no venue a wallet can pay, no switch");
  assert.equal(flagsOf({ UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t" }).partners, true);
  // The competitions open only on RXN_COMPETITIONS=open, and only with the store.
  assert.equal(off.competitions, false);
  assert.equal(flagsOf({ UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t" }).competitions, false);
  assert.equal(flagsOf({ RXN_COMPETITIONS: "open" }).competitions, false);
  assert.equal(flagsOf({ UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t", RXN_COMPETITIONS: "open" }).competitions, true);
  // A HIP-3 venue's page answers only on RXN_DEX=on.
  assert.equal(off.dex, false);
  assert.equal(flagsOf({ RXN_DEX: "yes" }).dex, false);
  assert.equal(flagsOf({ RXN_DEX: " On " }).dex, true);
  // The rewards' public register opens only on the build flag NEXT_PUBLIC_RXN_REWARDS=on.
  assert.equal(off.rewards, false);
  assert.equal(flagsOf({ NEXT_PUBLIC_RXN_REWARDS: "yes" }).rewards, false);
  assert.equal(flagsOf({ NEXT_PUBLIC_RXN_REWARDS: "on" }).rewards, true);
  const rates = docFacts("en", { RXN_BRIDGE_SWAP_BPS: "20", RXN_BRIDGE_BRIDGE_BPS: "10", RXN_BRIDGE_FEE_RECIPIENT: "0x" + "1".repeat(40) }).values;
  assert.equal(rates.bridgeSwap, "0.2%");
  assert.equal(rates.bridgeBridge, "0.1%");
  assert.equal(rates.exBridgeSwap, "$2.00");
  assert.equal(facts.values.feeStd, "0.02%");
  assert.equal(facts.values.exTakerTotal, "$6.50");
  assert.equal(facts.values.exRoundTrip, "$13.00");
  assert.equal(docFacts("uk", {}).values.feeStd, "0,02%");
});

test("words: no profit promised, no word of a block left without its figure", () => {
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      const text = chapterWords(chapter).join(" ");
      assert.doesNotMatch(text, /guaranteed|risk-free|get rich|x100\b|гарантован|без ризику|гарантирован|без риска|garantizad|sin riesgo|garantid|garantili|稳赚|保本|원금 보장|수익 보장/i, `${locale} ${section}`);
      assert.doesNotMatch(text, /\{\s|\s\}/, `${locale} ${section}: a broken figure`);
      for (const block of allBlocks(chapter.blocks)) for (const w of wordsOf(block)) assert.equal((w.match(/\*\*/g) ?? []).length % 2, 0, `${locale} ${section}: bold left open in «${w.slice(0, 40)}»`);
    }
  }
});

/**
 * A chapter reads at a glance. It opens with what it is in one sentence, three steps and a picture; each part
 * says its point in a line or two, and lists, tables and long text wait behind a disclosure. The chapters reworked so far.
 */
const GLANCE = ["intro", "map", "start", "account", "trading", "markets", "tools", "portfolio", "predictions", "season", "automation", "agents", "arena", "assistant", "apps", "developers", "build", "fees", "security", "partners", "faq"];
/** A chapter of answers and terms opens on its questions, the map on its states: no steps and no picture in front of them. */
const REFERENCE = ["faq", "map"];
const PICTURES = ["shot", "scheme", "flow"];
/** How wide a text runs: a Chinese, Japanese or Korean sign takes about two Latin letters' room. */
const widthOf = (text) => [...text].reduce((n, c) => n + (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? 1.9 : 1), 0);
/** The most a line of the glance may take, in letters, in English: about three lines on a phone. */
const LIMIT = { lead: 170, p: 140, note: 120, stepTitle: 32, stepText: 80, caption: 140, label: 36, flowTitle: 28, flowText: 80, more: 64 };

/** Each string the glance shows, with the limit it keeps. */
function glanceParts(chapter, say) {
  const out = [["lead", say(chapter.lead)]];
  for (const b of chapter.blocks) {
    if ("p" in b) out.push(["p", say(b.p)]);
    if ("note" in b) out.push(["note", say(b.note)]);
    if ("more" in b) out.push(["more", say(b.more)]);
    if ("steps" in b) for (const st of b.steps) out.push(["stepTitle", say(st.title)], ["stepText", say(st.text)]);
    if ("shot" in b || "scheme" in b || "flow" in b) out.push(["caption", say(b.caption)]);
    if ("scheme" in b) for (const l of b.labels) out.push(["label", say(l)]);
    if ("flow" in b) for (const n of b.flow) out.push(["flowTitle", say(n.title)], ["flowText", say(n.text)]);
  }
  return out;
}

test("a chapter opens with one sentence, three steps and a picture; the rest waits behind «more»", () => {
  const say = (t) => plain(fill(t, facts.values));
  for (const section of GLANCE) {
    const chapter = ENGLISH[section];
    assert.ok(!/[.!?]\s+\p{Lu}/u.test(say(chapter.lead)), `${section}: the lead is one sentence`);
    if (!REFERENCE.includes(section)) {
      assert.equal(chapter.blocks[0].steps?.length, 3, `${section}: three steps first`);
      assert.ok(PICTURES.some((k) => k in chapter.blocks[1]), `${section}: a picture after the steps`);
    }
    for (const b of chapter.blocks) for (const k of ["table", "ul", "ol", "terms", "figures"]) assert.ok(!(k in b), `${section}: a ${k} stands outside «more»`);
    // Every part: its heading, its line, then at most a picture, a note and its «more» — as a reader sees it, on a
    // deployment with every switch on and on one with every switch off: a line for each is still one line.
    for (const flags of [ALL_ON, ALL_OFF]) {
      let line = 0;
      for (const b of standing(chapter.blocks, flags)) {
        if ("h2" in b) line = 0;
        if ("p" in b) assert.ok(++line <= 1, `${section}: one line per part, then «more» — «${say(b.p).slice(0, 40)}»`);
      }
    }
    for (const [kind, text] of glanceParts(chapter, say)) assert.ok(text.length <= LIMIT[kind], `${section}: ${kind} of ${text.length} > ${LIMIT[kind]} — «${text.slice(0, 50)}»`);
    // As a reader sees it: a line shown only with a switch on and its twin shown only with it off are one line, not two.
    const words = Math.max(...[ALL_ON, ALL_OFF].map((flags) => glanceWords({ ...chapter, blocks: standing(chapter.blocks, flags) }).map(say).join(" ").split(/\s+/).filter(Boolean).length));
    assert.ok(words <= 450, `${section}: ${words} words at a glance`);
  }
});

test("each language's glance as short as the English, give or take its own length of words", () => {
  for (const [locale, translation] of Object.entries(TRANSLATIONS)) {
    const { values } = docFacts(locale, {});
    const say = (t) => plain(fill(t, values));
    for (const section of GLANCE) {
      const chapter = translation[section];
      if (!chapter) continue;
      const en = glanceParts(ENGLISH[section], (t) => plain(fill(t, facts.values)));
      const own = glanceParts(chapter, say);
      own.forEach(([kind, text], i) => {
        const most = Math.max(LIMIT[kind] * 1.45, widthOf(en[i][1]) * 1.6);
        assert.ok(widthOf(text) <= most, `${locale} ${section}: ${kind} runs ${Math.round(widthOf(text))} > ${Math.round(most)} — «${text.slice(0, 50)}»`);
      });
    }
  }
});

test("every scheme has its words, every frame its file in each language it names, light for a phone", () => {
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    for (const section of DOC_SECTIONS) {
      for (const b of allBlocks(chapterOf(locale, section).chapter.blocks)) {
        if ("scheme" in b) assert.equal(b.labels.length, SCHEMES[b.scheme], `${locale} ${section}: ${b.scheme}`);
        if ("shot" in b) assert.ok(b.shot in DOC_SHOTS, `${locale} ${section}: ${b.shot}`);
      }
    }
  }
  for (const [name, shot] of Object.entries(DOC_SHOTS)) {
    assert.ok(shot.langs.includes("en"), `${name}: English is every language's fallback`);
    for (const lang of shot.langs) {
      const file = new URL(`../../public${shotSrc(name, lang)}`, import.meta.url);
      assert.ok(existsSync(file), `${shotSrc(name, lang)}`);
      assert.ok(statSync(file).size <= 60_000, `${name}/${lang}.webp: light enough for a phone`);
      assert.deepEqual(webpSize(readFileSync(file)), { width: shot.width, height: shot.height }, `${name}/${lang}.webp: the size the page holds`);
    }
  }
});

/** A WebP's width and height from its header: lossy, lossless or extended. */
function webpSize(buf) {
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (kind === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
}

/**
 * The docs describe the whole product ahead of its code, each feature with its state, and never
 * fall behind. One registry (`lib/docs/features.ts`); these tests keep the docs, the registry and the site's switches as one.
 */
test("every feature of the registry has its own part in its chapter, in all 12 languages", () => {
  const ids = FEATURES.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, "a feature once");
  const places = FEATURES.map((f) => `${f.chapter}#${f.anchor}`);
  assert.equal(new Set(places).size, places.length, "one part, one feature");
  for (const feature of FEATURES) {
    assert.ok(DOC_SECTIONS.includes(feature.chapter), `${feature.id}: ${feature.chapter} is a chapter`);
    assert.ok(FEATURE_STATES.includes(feature.state), `${feature.id}: ${feature.state}`);
    assert.ok(feature.tasks.every((t) => /^RXN-\d+[a-z0-9]*$/.test(t)), `${feature.id}: its registry lines`);
    for (const locale of LIVE_LOCALES) {
      assert.ok(translated(locale, feature.chapter), `${locale}: ${feature.chapter} in its own words, so ${feature.id} is`);
      const blocks = chapterOf(locale, feature.chapter).chapter.blocks;
      const at = blocks.findIndex((b) => "h2" in b && b.id === feature.anchor);
      assert.ok(at >= 0, `${locale}: ${feature.id} has no part at /docs/${feature.chapter}#${feature.anchor}`);
      assert.equal(blocks[at].when, undefined, `${locale}: ${feature.id}'s part stands whatever is switched on`);
      // A full part: its line at a glance, and what it is, for whom and how it works behind «more».
      const next = blocks.slice(at + 1, blocks.findIndex((b, i) => i > at && "h2" in b) >>> 0);
      assert.ok(next.some((b) => "p" in b || "note" in b), `${locale}: ${feature.id} has its line`);
      assert.ok(next.some((b) => "more" in b), `${locale}: ${feature.id} has its full description`);
    }
    assert.equal(featureAt(feature.chapter, feature.anchor), feature);
  }
});

/**
 * The developer's path walks through features other chapters describe — paper mode, publishing, the Practice
 * league, Live — so a heading or a box of a flow may name one, and carries its state as the map reads it.
 */
test("a heading or a flow's box that names a feature names one of the registry, never its own home", () => {
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    for (const section of DOC_SECTIONS) {
      const { chapter } = chapterOf(locale, section);
      for (const block of allBlocks(chapter.blocks)) {
        const named = ("h2" in block ? [block.feature] : "flow" in block ? block.flow.map((n) => n.feature) : []).flat();
        for (const id of named.filter(Boolean)) {
          const feature = FEATURES.find((f) => f.id === id);
          assert.ok(feature, `${locale} ${section}: no feature ${id}`);
          if ("h2" in block) assert.ok(!(feature.chapter === section && feature.anchor === block.id), `${section}#${block.id}: ${id} is described here — name it by its place, not by «feature»`);
        }
      }
    }
  }
  // The path, step by step: the template, paper, publishing, the Practice league, Live — each with its state. Live is an
  // agent connected to its creator's account and a row in the arena's Live table: it needs both switches.
  const path = ENGLISH.build.blocks[1].flow.map((n) => n.feature);
  assert.deepEqual(path, ["agent-template", "paper-agents", "publish", "practice-league", ["connect-agent", "arena"]]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const id of path) assert.ok(ENGLISH.build.blocks.some((b) => "h2" in b && (same(b.feature, id) || featureAt("build", b.id)?.id === id)), `${id}: a part of its own on the path`);
  // Nothing on the path reads Live on a build that names nothing, and the steps that wait on publishing say so.
  const plain = flagsOf({});
  for (const id of path) assert.notEqual(leastReadyOf(id, plain), "live", String(id));
  // Live reads as far as the less ready of the two: the arena open without connecting is not Live, nor the other way.
  const live = path[4];
  assert.equal(leastReadyOf(live, { ...plain, arena: true, agentConnect: false }), "building", "the arena open, connecting an agent not");
  assert.equal(leastReadyOf(live, { ...plain, arena: false, agentConnect: true }), "building", "connecting open, the arena not");
  assert.equal(leastReadyOf(live, { ...plain, arena: true, agentConnect: true }), "early", "both: as far as connecting an agent, early");
  assert.equal(leastReadyOf(["arena", "nothing-here"], plain), null, "a feature not in the registry names no state");
});

test("a feature is Live only while its switch is on, and every switch is the deployment's", () => {
  for (const feature of FEATURES) {
    if (!feature.flag) continue;
    assert.ok(feature.flag.name in facts.flags, `${feature.id}: ${feature.flag.name} is a switch`);
    assert.notEqual(feature.state, "live", `${feature.id}: Live with its switch off`);
    assert.notEqual(stateOf(feature, ALL_OFF), "live", `${feature.id}: Live with its switch off`);
    // A switch that takes the feature's place (`unless`): with both on, its state; with it off, the feature's own.
    assert.equal(stateOf(feature, ALL_ON), feature.unless ? feature.unless.state : feature.flag.on, feature.id);
    assert.notEqual(feature.flag.on, feature.state, `${feature.id}: the switch changes nothing`);
    if (feature.unless) {
      assert.ok(feature.unless.name in facts.flags, `${feature.id}: ${feature.unless.name} is a switch`);
      assert.notEqual(feature.unless.state, "live", `${feature.id}: Live where another switch took its place`);
      assert.equal(stateOf(feature, { ...ALL_ON, [feature.unless.name]: false }), feature.flag.on, `${feature.id}: its own state while nothing takes its place`);
      assert.equal(stateOf(feature, { ...ALL_OFF, [feature.unless.name]: true }), feature.state, `${feature.id}: its own switch off decides first`);
    }
  }
  // On a build that says nothing, nothing behind a switch reads Live; the map holds every feature once.
  const plain = flagsOf({});
  for (const feature of FEATURES) if (feature.flag && !plain[feature.flag.name]) assert.notEqual(stateOf(feature, plain), "live", feature.id);
  for (const flags of [ALL_ON, ALL_OFF, plain]) assert.equal(FEATURE_STATES.flatMap((st) => featuresIn(st, flags)).length, FEATURES.length);
});

test("every switch lib/network.ts reads has its entry in the registry, and a feature waits on it", () => {
  const network = read("lib/network.ts");
  const switches = new Set([...network.matchAll(/(?<![A-Z0-9_])RXN_[A-Z0-9_]+/g)].map((m) => m[0]));
  for (const name of switches) assert.ok(name in SWITCHES, `lib/network.ts reads ${name}: name it in SWITCHES (lib/docs/features.ts) and give it a feature`);
  for (const [name, entry] of Object.entries(SWITCHES)) {
    assert.ok(switches.has(name), `${name}: lib/network.ts no longer reads it`);
    if ("flag" in entry) {
      assert.ok(entry.flag in facts.flags, `${name} → ${entry.flag}: a switch of the docs`);
      assert.ok(FEATURES.some((f) => f.flag?.name === entry.flag), `${name}: no feature waits on ${entry.flag}`);
    } else {
      assert.ok(entry.none.length > 10, `${name}: why it stands for no feature`);
      // A switch the docs know by its name (RXN_SPOT_PAGE → spotPage) stands for that feature, not for none.
      const flag = name.slice(4).toLowerCase().replace(/_([a-z])/g, (_, c) => c.toUpperCase());
      assert.ok(!(flag in facts.flags), `${name}: the docs have the switch ${flag} — name it ({ flag: '${flag}' }), not none`);
    }
  }
  // Each `NEXT_PUBLIC_RXN_*` the build writes is one of those switches' (`buildEnv`).
  for (const [, word] of network.matchAll(/NEXT_PUBLIC_RXN_([A-Z0-9_]+):/g)) {
    if (word === "NETWORK" || word === "TRADING") continue;
    assert.ok(`RXN_${word}` in SWITCHES, `NEXT_PUBLIC_RXN_${word}`);
  }
});

test("the product map lists every state, says plans can change, and the old words are gone", () => {
  const map = ENGLISH.map;
  assert.deepEqual(map.blocks.flatMap((b) => ("map" in b ? [b.map] : [])), [...FEATURE_STATES]);
  assert.match(chapterWords(map).join(" "), /Plans can change/);
  for (const state of FEATURE_STATES) assert.ok(map.blocks.some((b) => "h2" in b && b.id === state), state);
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      const text = chapterWords(chapter).join(" ");
      // DCA and copy trading are on the plan, not «not in RXN»; X is posted by hand.
      assert.doesNotMatch(text, /not in RXN|no DCA bot|not planned|approved by a person before it goes out/i, `${locale} ${section}`);
    }
  }
});

/**
 * The docs say what the interface does. The simple ticket trades at 1×, isolated: a buy there has no
 * liquidation price, so no stop is placed and the ticket says so; a sell has one, and Guard stands ahead of it
 * (`engine/simple.ts` `simpleStands`). Its part of /docs/trading holds the ticket's own sentences from
 * `i18n/messages/<locale>/simple.ts`, in every language, so the two cannot drift apart.
 */
test("the simple ticket's part says what the ticket says: no stop on a buy at 1×, Guard on a sell — in every language", () => {
  const words = (t) => plain(t).replace(/\s+/g, " ");
  for (const locale of LIVE_LOCALES) {
    const { chapter, lang } = chapterOf(locale, "trading");
    assert.equal(lang, locale, `${locale}: the trading chapter in its own words`);
    const at = chapter.blocks.findIndex((b) => "h2" in b && b.id === "simple");
    const part = chapter.blocks.slice(at + 1, chapter.blocks.findIndex((b, i) => i > at && "h2" in b));
    const { simple } = DICTIONARIES[locale];
    const say = (message, values) => words(format(message, values, LOCALE_INFO[locale].intl));
    // At a glance, «Buy NVDA for $50»: a buy at 1×, on which no Guard stands, so the line names none.
    const glance = part.find((b) => "p" in b).p;
    assert.match(glance, /1×|1倍|1배/, `${locale}: the line names the ticket's 1×`);
    assert.doesNotMatch(glance, /Guard/, `${locale}: the line at a glance promises no Guard`);
    // Behind «more», the ticket's own sentences: no stop on a buy; Guard, and where it can fail, on a sell.
    const text = part.flatMap(wordsOf).map(words).join(" ");
    assert.ok(text.includes(say(simple.lines.noLiquidation, { way: "buy" })), `${locale}: says, as the ticket does, «${say(simple.lines.noLiquidation, { way: "buy" })}»`);
    assert.ok(text.includes(say(simple.lines.guardAbout, { way: "sell" })), `${locale}: says, as the ticket does, «${say(simple.lines.guardAbout, { way: "sell" })}»`);
    // «Guard on» is what the ticket says of a side that can be liquidated, never of the ticket as a whole.
    const on = say(simple.guard, { on: "yes" });
    assert.doesNotMatch(text, new RegExp(`${on.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u"), `${locale}: «${on}» said of the whole ticket`);
  }
  // The introduction's lines on protection: Guard by default where a position can be liquidated, not from every first trade.
  const intro = chapterWords(ENGLISH.intro).join(" ");
  assert.match(intro, /Guard on by default wherever a position can be liquidated/);
  assert.doesNotMatch(intro, /Guard is on from the first trade/);
});

/**
 * The words each language uses for a first trade or an «at once». Liquidation's own (`guard-said.mjs` `LIQUIDATION`) are
 * each found in its own ticket's «no liquidation» (`simple.ts`): a sentence that names Guard there says where it stands.
 */
const FIRST = { en: /\bfirst\b|\bat once\b/i, es: /\bprimer|al instante/i, fr: /\bpremi|aussitôt/i, id: /\bpertama\b|langsung/i, ja: /最初|初めて|すぐ/, ko: /첫|바로/, pt: /\bprimeir|na hora/i, ru: /перв|сразу/i, tr: /\bilk\b|hemen/i, uk: /перш|одразу|відразу/i, vi: /đầu tiên|ngay/i, zh: /第一|随即|立即/ };

/**
 * /docs/start leads to a first trade, and on a new device the simple ticket opens first (`components/simple/view.ts`) —
 * unless the new ticket stands in its place (`RXN_TICKET2`: then the simple ticket opens in Demo alone, `simpleOpens`):
 * a long or a buy at 1× has no liquidation price, so no Guard stands on it (`engine/simple.ts` `simpleLiquidates`). So the
 * chapter promises Guard only where a position can be liquidated, says in the ticket's own words that a long at 1× has
 * none, and — where the build opens the simple ticket — that on a short Guard stands and a jump can pass it.
 */
test("/docs/start: Guard only where a position can be liquidated — none on a long at 1×, in the ticket's own words, in every language", () => {
  const words = (t) => plain(t).replace(/\s+/g, " ");
  for (const locale of LIVE_LOCALES) {
    const { chapter, lang } = chapterOf(locale, "start");
    assert.equal(lang, locale, `${locale}: the start chapter in its own words`);
    const { simple } = DICTIONARIES[locale];
    const say = (message, values) => words(format(message, values, LOCALE_INFO[locale].intl));
    assert.match(simple.noLiquidation, LIQUIDATION[locale], `${locale}: liquidation as the ticket says it`);
    // The step «Enable trading»: Guard, and where it stands.
    const enable = chapter.blocks[0].steps[2].text;
    assert.ok(sentencesOf(enable).some((s) => GUARD.test(s) && LIQUIDATION[locale].test(s)), `${locale}: «${enable}» says where Guard stands`);
    // «Your first trade»: at a glance, where the build opens the simple ticket, the ticket's own sentence — a long at 1×
    // has no liquidation price, so no stop. Without it the first trade goes in the full ticket at its own leverage, and
    // no line there speaks of 1×.
    const at = chapter.blocks.findIndex((b) => "h2" in b && b.id === "first");
    const part = chapter.blocks.slice(at + 1, chapter.blocks.findIndex((b, i) => i > at && "h2" in b));
    const glances = part.filter((b) => "p" in b);
    const noStop = say(simple.lines.noLiquidation, { way: "long" });
    const simpleGlance = glances.find((b) => b.when === "simpleOpens");
    assert.ok(simpleGlance && words(simpleGlance.p).includes(noStop), `${locale}: says at a glance, where the build opens the simple ticket, as the ticket does, «${noStop}»`);
    for (const { p, when } of glances) {
      assert.doesNotMatch(p, GUARD, `${locale}: the first trade's line promises no Guard`);
      if (when !== "simpleOpens") assert.doesNotMatch(p, /1×|1倍|1배/, `${locale}: «${p}» speaks of 1× where the full ticket opens`);
    }
    // Every block as the full-ticket build draws it: none says the simple ticket's 1× sentence.
    for (const block of allBlocks(standing(chapter.blocks, { ...ALL_ON, simpleOpens: false }))) {
      if (!("more" in block) && wordsOf(block).some((t) => words(t).includes(noStop))) assert.fail(`${locale}: «${noStop}» said where the build opens the full ticket`);
    }
    // Behind «more», where the build opens the simple ticket: Guard on a short, and the jump that can pass it.
    const more = part.find((b) => "more" in b).body;
    const simpleFirst = more.find((b) => b.when === "simpleOpens");
    assert.ok(simpleFirst && "p" in simpleFirst, `${locale}: the simple ticket's paragraph stands only where the build opens it`);
    assert.ok(words(simpleFirst.p).includes(say(simple.lines.guardAbout, { way: "short" })), `${locale}: says, as the ticket does, «${say(simple.lines.guardAbout, { way: "short" })}»`);
    assert.ok(linksOf(simpleFirst.p).includes("/docs/trading#simple"), `${locale}: the paragraph leads to the simple ticket's part`);
    // Every sentence of the chapter that names Guard says where it stands; «Guard on» is never said of the whole ticket.
    for (const text of chapterWords(chapter)) {
      for (const sentence of sentencesOf(text)) if (GUARD.test(sentence)) assert.match(sentence, LIQUIDATION[locale], `${locale}: «${sentence}» names Guard without where it stands`);
    }
    const on = say(simple.guard, { on: "yes" });
    assert.doesNotMatch(chapterWords(chapter).map(words).join(" "), new RegExp(`${on.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u"), `${locale}: «${on}» said of a first trade`);
  }
});

test("no chapter, in any language, says Guard is on or stands from a first trade without saying where", () => {
  for (const locale of LIVE_LOCALES) {
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      for (const text of chapterWords(chapter)) {
        for (const sentence of sentencesOf(text)) {
          if (GUARD.test(sentence) && FIRST[locale].test(sentence)) assert.match(sentence, LIQUIDATION[locale], `${locale} ${section}: «${sentence}»`);
        }
      }
    }
  }
  const english = DOC_SECTIONS.flatMap((section) => chapterWords(ENGLISH[section])).join(" ");
  assert.doesNotMatch(english, /Guard is on from the first (?:trade|order)|Guard stands at once|with Guard standing\./);
});

/** A key of the site's words that holds Guard's own: `guard`, `guardValue`, `guardFired`… — not Earnings Guard's (`botsNext`). */
const keptUnderGuard = (path) => !path.startsWith("botsNext.") && path.split(".").some((key) => /^guard/.test(key));
/** For each of a chapter's strings (`chapterWords`), whether it stands in the chapter's part on Guard (`#guard`). */
const inGuardPart = (chapter) => {
  const out = [false, false, false];
  let part = null;
  for (const block of chapter.blocks) {
    if ("h2" in block) part = block.id;
    for (const _ of wordsOf(block)) out.push(part === "guard");
  }
  return out;
};
const leavesOf = (value, path = "", out = []) => {
  if (typeof value === "string") out.push([path, value]);
  else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) leavesOf(inner, path ? `${path}.${key}` : key, out);
  return out;
};

/**
 * Every string of the docs and of the site's words in a language, beside the English string it translates, and whether it
 * speaks of Guard in every sentence (`about`, `guard-said.mjs`). A string kept under Guard's own key
 * (`landing.tools.guard.line`, `…mandate.guardValue`) does, whether or not it names it: its card or its row does. So does
 * every string of a chapter's part on Guard (`/docs/trading#guard`): «When you open a position, RXN places…» is Guard,
 * said without its name.
 */
function stringsBeside(locale) {
  const out = [];
  for (const section of DOC_SECTIONS) {
    const { chapter, lang } = chapterOf(locale, section);
    if (lang !== locale) continue;
    const english = chapterWords(ENGLISH[section]);
    const about = inGuardPart(ENGLISH[section]);
    chapterWords(chapter).forEach((text, i) => out.push([`docs/${section} #${i}`, english[i], text, about[i]]));
  }
  const own = new Map(leavesOf(DICTIONARIES[locale]));
  for (const [path, english] of leavesOf(DICTIONARIES.en)) if (own.has(path)) out.push([path, english, own.get(path), keptUnderGuard(path)]);
  return out;
}

/**
 * Mutations the rule must catch in every language: a sentence that speaks of Guard and names liquidation said instead as
 * «Guard is on» (`ON`), or as «Guard is on where there is liquidity» — with each language's words for liquidity, and in
 * Korean for a close (`LIQUIDITY`). The line's «liquidation price» left in a sentence of its own is not where Guard stands
 * (`LINE`).
 */
const ON = { es: "Guard está activo.", fr: "Guard est activé.", id: "Guard aktif.", ja: "Guardはオンです。", ko: "Guard가 켜져 있어요.", pt: "Guard está ativo.", ru: "Guard включён.", tr: "Guard açık.", uk: "Guard увімкнений.", vi: "Guard đang bật.", zh: "Guard 已开启。" };
const LIQUIDITY = { es: "Guard está activo donde hay liquidez.", fr: "Guard est activé sur un marché liquide, là où il y a de la liquidité.", id: "Guard aktif selama ada likuiditas.", ja: "Guardは流動性のある市場でオンです。", ko: "Guard는 포지션을 청산할 때까지 켜져 있고, 미청산 포지션을 청산해요.", pt: "Guard está ativo onde há liquidez.", ru: "Guard включён там, где есть ликвидность.", tr: "Guard, likidite olan her yerde açık.", uk: "Guard увімкнений там, де є ліквідність, і на неліквідному ринку.", vi: "Guard đang bật ở nơi có thanh khoản.", zh: "Guard 在有流动性的地方开启。" };
const LINE = { es: "La línea sobre el botón muestra el tamaño, el precio de liquidación y el coste.", fr: "La ligne au-dessus du bouton affiche la taille, le prix de liquidation et le coût.", id: "Baris di atas tombol menunjukkan ukuran, harga likuidasi, dan biaya.", ja: "ボタンの上の行に、サイズ、清算価格、コストが表示されます。", ko: "버튼 위 줄에 크기, 청산가, 비용이 표시돼요.", pt: "A linha acima do botão mostra o tamanho, o preço de liquidação e o custo.", ru: "Строка над кнопкой показывает размер, цену ликвидации и стоимость.", tr: "Düğmenin üstündeki satır büyüklüğü, likidasyon fiyatını ve maliyeti gösterir.", uk: "Рядок над кнопкою показує розмір, ціну ліквідації й вартість.", vi: "Dòng phía trên nút hiển thị khối lượng, giá thanh lý và chi phí.", zh: "按钮上方一行显示规模、强平价和成本。" };
/** «…to the liquidation price — never nearer to it than {room}»: the Japanese and Korean name the price again, in a sentence of its own. */
const TWICE = new Set(["ja trade.guard.about.what", "ko trade.guard.about.what"]);
const glued = (locale, sentences) => sentences.join(["ja", "zh"].includes(locale) ? "" : " ");

test("Guard is said to stand only where a position can be liquidated — every sentence of the docs and the site, in every language", () => {
  // What was said before, caught; and what only shows or switches it, let be.
  for (const said of ["Guard is on.", "Size from the risk you pick. Guard on.", "Guard on by default", "Set a Guard stop on every position", "Guard rides with every position, between your entry and liquidation.", "RXN’s Guard stands on every position.", "Keep Guard standing on your positions", "Your position stays: 1 BTC, with its Guard.", "Guard: the stop RXN places on every position before liquidation", "Behind your stop stands Guard, on by default, for when the stop was never set.", "Guard stands on every new position unless you switch it off.", "A Guard stop goes on every new position before liquidation.", "Guard is on by default, on every market."]) {
    assert.ok(unsaid(said).length > 0, `the rule catches «${said}»`);
  }
  for (const said of ["Placed on Hyperliquid itself, on every position. On by default.", "On every position", "When you open a position, RXN places a reduce-only stop-market order on Hyperliquid for the whole position.", "Guard is RXN’s stop before liquidation. When a position opens, RXN places a reduce-only stop-market order."]) {
    assert.ok(unsaid(said, true).length > 0, `the rule catches «${said}» under Guard's key or in its part`);
  }
  assert.ok(keptUnderGuard("landing.tools.guard.line") && keptUnderGuard("landing.agents.mandate.guardValue") && !keptUnderGuard("botsNext.guardLead"), "Guard's own keys");
  for (const shown of ["Guard on {coin}", "Turn the Guard on for {coin}", "Opening with Guard on, and closing on RXN a position opened on RXN count 1.25×.", "{on, select, yes {Guard on} other {Guard off}}", "Where Guard stands and how it follows you", "Guard: an automatic stop before liquidation, on by default.", "Guard places a stop on every position that can be liquidated.", "Kept for Guard moving its stop and Panic closing every position."]) {
    assert.deepEqual(unsaid(shown), [], `«${shown}» shows, switches or defines Guard`);
  }
  // «Hyperliquid» is no word for liquidation, nor liquidity, nor a Korean close; a choice's key is no word said; where Guard
  // stands is one more «liquidation».
  for (const locale of ["es", "fr", "pt"]) assert.doesNotMatch("Placed on Hyperliquid itself.", LIQUIDATION[locale], locale);
  const NOT = { es: ["liquidez"], fr: ["la liquidité", "un marché peu liquide", "illiquide"], id: ["likuiditas"], ko: ["포지션을 청산해요", "청산할 때까지", "청산한 포지션", "포지션을 청산했어요", "미청산 포지션", "청산 주문"], pt: ["liquidez"], ru: ["ликвидность", "неликвидный рынок"], tr: ["likidite"], uk: ["ліквідність", "неліквідний ринок"] };
  const IS = { es: ["liquidación", "se liquida"], fr: ["liquidation", "liquidée", "contre vous liquide la position", "la liquide"], id: ["dilikuidasi"], ko: ["청산될 수 있는", "청산 전에", "청산가", "강제 청산했어요"], pt: ["liquidação", "liquidada"], ru: ["ликвидации", "ликвидирована"], tr: ["likidasyon", "likide olur"], uk: ["ліквідації", "можна ліквідувати"] };
  for (const [locale, words] of Object.entries(NOT)) for (const w of words) assert.doesNotMatch(w, LIQUIDATION[locale], `${locale}: «${w}» is no liquidation`);
  for (const [locale, words] of Object.entries(IS)) for (const w of words) assert.match(w, LIQUIDATION[locale], `${locale}: «${w}» is a liquidation`);
  assert.equal(liquidations("{why, select, LIQUIDATED {the position was liquidated} GUARD_OFF {the Guard was turned off}}", "en"), 1);
  assert.equal(liquidations("Guard rides with every position, between your entry and liquidation.", "en"), 1);
  assert.equal(liquidations("Wherever a position can be liquidated, Guard rides between your entry and liquidation.", "en"), 2);
  assert.equal(liquidations("The line shows the liquidation price. Guard is on.", "en"), 0, "a liquidation said beside Guard only where it speaks of Guard");
  // A translation's liquidation counts where it speaks of Guard, and only there: «…the liquidation price and the cost. Guard
  // is on.» drops where Guard stands, in every language — said of where it stands or of what it is.
  const line = "The line above the button shows the size, the liquidation price and the cost.";
  for (const english of [`${line} Guard stands wherever a position can be liquidated.`, `${line} Guard is an automatic stop before liquidation.`]) {
    for (const locale of LIVE_LOCALES.filter((l) => l !== "en")) {
      for (const about of [false, true]) {
        for (const guard of [ON[locale], LIQUIDITY[locale]]) assert.notDeepEqual(slipped(english, glued(locale, [LINE[locale], guard]), locale, about), [], `${locale}: «${LINE[locale]} ${guard}» slips beside «${english}»`);
      }
    }
  }
  // Every language has the trading chapter's part on Guard, so its strings are read as Guard's.
  for (const locale of LIVE_LOCALES) {
    assert.ok(stringsBeside(locale).some(([where, , , about]) => where.startsWith("docs/trading ") && about), `${locale}: /docs/trading#guard is read as Guard's own`);
  }
  for (const [where, english, , about] of stringsBeside("en")) {
    for (const sentence of unsaid(english, about)) assert.fail(`en ${where}: «${sentence}» says Guard stands without saying where`);
  }
  for (const locale of LIVE_LOCALES) {
    if (locale === "en") continue;
    for (const [where, english, text, about] of stringsBeside(locale)) {
      assert.deepEqual(slipped(english, text, locale, about), [], `${locale} ${where}: «${text}»`);
      // Where the English says Guard stands, or names liquidation beside it: each sentence of the translation that speaks of
      // Guard and names liquidation, said instead as «Guard is on» or of liquidity, is caught. Not where the translation
      // names the liquidation price twice and the English the second time says «it» (`TWICE`): the other sentence still does.
      if (!guardClaims(english, about).length && !liquidations(english, "en", about)) continue;
      const said = saidOf(text);
      const more = TWICE.has(`${locale} ${where}`);
      said.forEach((sentence, i) => {
        if (!(about || GUARD.test(sentence)) || !LIQUIDATION[locale].test(sentence)) return;
        for (const guard of [ON[locale], LIQUIDITY[locale]]) {
          const mutant = glued(locale, said.map((s, j) => (j === i ? guard : s)));
          assert.ok(slipped(english, mutant, locale, about).length > 0 || more, `${locale} ${where}: «${mutant}» slips past`);
        }
      });
    }
  }
});

/**
 * What was said before, word for word in every language (`guard-before.mjs`): no sentence of the docs or of the site's
 * words says it again. A revert of one string is caught here even where a translation's own words slip past the rules.
 */
test("no sentence once said of Guard without where it stands comes back — word for word, in every language", () => {
  assert.deepEqual(Object.keys(GUARD_BEFORE).sort(), [...LIVE_LOCALES].sort(), "the old sentences of every language");
  for (const locale of LIVE_LOCALES) {
    assert.ok(GUARD_BEFORE[locale].length > 0, locale);
    const said = new Set();
    for (const [, text] of leavesOf(DICTIONARIES[locale])) for (const s of sentencesOf(text)) said.add(s.trim());
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang === locale) for (const text of chapterWords(chapter)) for (const s of sentencesOf(text)) said.add(s.trim());
    }
    for (const old of GUARD_BEFORE[locale]) assert.ok(!said.has(old), `${locale}: «${old}» is said again`);
  }
});

test("the arena's chapter says RXN's season, 12 weeks, not the arena's own four", () => {
  assert.equal(docFacts("en", {}).values.arenaWeeks, "12");
  assert.equal(docFacts("uk", {}).values.arenaWeeks, "12");
});

test("the arena's chapter says the stretch before RXN's season: one, never reset — in every language, behind «more»", () => {
  const START = { en: "Until RXN’s season opens", uk: "Доки сезон RXN не відкрито", es: "Hasta que abra la temporada de RXN", tr: "RXN sezonu açılana kadar arena ilk", ru: "Пока сезон RXN не открыт", zh: "在 RXN 赛季开启之前", ko: "RXN 시즌이 열리기 전에는", pt: "Até a temporada da RXN abrir", vi: "Cho đến khi mùa của RXN mở", ja: "RXNのシーズンが始まるまで", id: "Sampai musim RXN dibuka", fr: "Tant que la saison de RXN n’est pas ouverte" };
  for (const locale of LIVE_LOCALES) {
    const { chapter, lang } = chapterOf(locale, "arena");
    const more = JSON.stringify(chapter.blocks.filter((b) => "more" in b));
    const glance = JSON.stringify(chapter.blocks.filter((b) => !("more" in b)));
    assert.ok(more.includes(START[lang]), `${locale}: in «more»`);
    assert.ok(!glance.includes(START[lang]), `${locale}: not at a glance`);
  }
});

test("Elysium's part — its state is one of the registry's (building while off, early once on), said in the registry's own word in every language, and no figure of Relay's cost anywhere in it", () => {
  const elysium = FEATURES.find((f) => f.id === "elysium");
  assert.deepEqual({ chapter: elysium.chapter, anchor: elysium.anchor, off: elysium.state, flag: elysium.flag }, { chapter: "developers", anchor: "elysium", off: "building", flag: { name: "elysium", on: "early" } });
  assert.ok(FEATURE_STATES.includes(elysium.state) && FEATURE_STATES.includes(elysium.flag.on), "both states are the registry's");
  assert.equal(stateOf(elysium, flagsOf({})), "building");
  assert.equal(stateOf(elysium, flagsOf({ RXN_ELYSIUM_READS: "on" })), "building", "the reads need the REST: RXN_API is the build's");
  assert.equal(stateOf(elysium, { ...ALL_OFF, elysium: true }), "early");
  // The badge beside the heading is the registry's state in each language's own word — «Будуємо» is `building` in Ukrainian.
  assert.equal(DICTIONARIES.uk.docs.states.building, "Будуємо");
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    const states = DICTIONARIES[locale].docs.states;
    assert.deepEqual(Object.keys(states).sort(), [...FEATURE_STATES].sort(), `${locale}: a word for every state of the registry, and no other`);
    const { chapter, lang } = chapterOf(locale, "developers");
    assert.equal(lang, locale);
    const at = chapter.blocks.findIndex((b) => "h2" in b && b.id === "elysium");
    assert.ok(at >= 0, `${locale}: Elysium's part`);
    const next = chapter.blocks.findIndex((b, i) => i > at && "h2" in b);
    const { values } = docFacts(locale, {});
    const text = allBlocks(chapter.blocks.slice(at, next)).flatMap(wordsOf).map((w) => fill(w, values)).join(" ");
    // Relay quoted −8.3 % out of Elysium on 11 November 2026, past the «5–7 %» once written here: no percent is said at all.
    assert.doesNotMatch(text, /\d\s*%|%\s*\d/, `${locale}: no percent in Elysium's part`);
    assert.ok(text.includes(values.elysiumExitDays), `${locale}: the bridge's days, from the engine`);
  }
  assert.ok(!("elysiumRelayFrom" in facts.values) && !("elysiumRelayTo" in facts.values), "no figure of Relay's cost among the docs' facts");
});

test("the docs never send a person to a private message on X — help goes through rxn.gg/support, in every language", () => {
  // «write to RXN on X» and its words in each language (as agents.md has it).
  const ON_X = /RXN on X|RXN sur X|RXN в X|RXN en X|RXN no X|X’te yaz|RXN trên X|RXN di X|XでRXN|X에서 RXN|X 上联系|DM\b|direct message/i;
  for (const locale of LIVE_LOCALES) {
    for (const section of DOC_SECTIONS) {
      const { chapter } = chapterOf(locale, section);
      const text = JSON.stringify(chapter);
      assert.doesNotMatch(text, ON_X, `${locale}/${section}`);
    }
    // The MCP server's early access, where the developers' chapter speaks of trying it: a link to Support.
    const developers = JSON.stringify(chapterOf(locale, "developers").chapter);
    assert.ok(developers.includes("](/support)"), `${locale}: developers → /support`);
  }
});

test("the docs say a Versus prize only on a deployment that sets one; with none, they say there is no prize", () => {
  const SETTING = JSON.stringify([{ week: "2026-11-23", usdc: [20] }]);
  assert.equal(flagsOf({}).versusPrize, false);
  assert.equal(flagsOf({ RXN_VERSUS_PRIZE: "{" }).versusPrize, false, "a setting refused is no prize");
  assert.equal(flagsOf({ RXN_VERSUS_PRIZE: JSON.stringify([{ week: "2026-11-23", usdc: [0] }]) }).versusPrize, false, "nor a week with no amount");
  assert.equal(flagsOf({ RXN_VERSUS_PRIZE: SETTING }).versusPrize, true);
  const none = flagsOf({});
  const prized = flagsOf({ RXN_VERSUS_PRIZE: SETTING });
  const prizeWords = (blocks) => blocks.flatMap(wordsOf).filter((w) => /\{versusPrize|USDC/.test(w));
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    // With nothing set, no chapter names a prize's figures.
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      for (const w of standing(chapter.blocks, none).flatMap(wordsOf)) assert.doesNotMatch(w, /\{versusPrize/, `${locale} ${section}`);
    }
    // The Versus part: no prize and no USDC payout with nothing set; the prize's paragraph, and only it, with one set.
    const { chapter } = chapterOf(locale, "arena");
    const from = chapter.blocks.findIndex((b) => "h2" in b && b.id === "versus");
    const to = chapter.blocks.findIndex((b, i) => i > from && "h2" in b);
    assert.ok(from >= 0 && to > from, `${locale}: the Versus part`);
    const part = chapter.blocks.slice(from, to);
    assert.deepEqual(prizeWords(standing(part, none)), [], `${locale}: no prize said with nothing set`);
    const said = prizeWords(standing(part, prized));
    assert.equal(said.length, 1, `${locale}: the prize's paragraph with a prize set`);
    assert.match(said[0], /USDC/);
    assert.match(said[0], /\{versusPrizeWallet\}.*\{versusPrizeClaim\}.*\{versusPrizePay\}/s);
    // Paper only either way: one closing line stands, never both.
    assert.equal(standing(part, none).flatMap(wordsOf).length, standing(part, prized).flatMap(wordsOf).length, `${locale}: one line for the other`);
  }
  const english = (flags) => standing(ENGLISH.arena.blocks, flags).flatMap(wordsOf).join(" ");
  assert.match(english(none), /Paper only: no prize, no points/);
  assert.doesNotMatch(english(prized), /no prize/);
});

/** A part of a chapter: the blocks after its heading, up to the next one. */
const partOf = (blocks, id) => {
  const at = blocks.findIndex((b) => "h2" in b && b.id === id);
  assert.ok(at >= 0, id);
  const end = blocks.findIndex((b, i) => i > at && "h2" in b);
  return blocks.slice(at + 1, end < 0 ? blocks.length : end);
};

/**
 * AGG's key on a Hyperliquid account: a buy from one's own wallet that fills on Hyperliquid asks for it the first time
 * (`lib/predictions/agg-custody.ts`). Such a buy is quoted only once Hyperliquid's whole path has been walked
 * (`SELF_CUSTODY_PROVEN`) and the deployment lists it, so the sentence waits on `aggHlKey`, which reads both: it comes
 * back by itself the day Hyperliquid joins the proven venues, in every language, with the key's days from the code.
 */
test("the AGG key on Hyperliquid is said exactly where a buy from one's own wallet may fill there, and comes back with it", () => {
  const self = { AGG_APP_ID: "x", RXN_AGG_TRADING: "on", RXN_AGG_SELF_CUSTODY: "on" };
  const proven = SELF_CUSTODY_PROVEN.includes("hyperliquid");
  assert.equal(flagsOf({ ...self, RXN_AGG_VENUES: "polymarket,hyperliquid" }).aggHlKey, proven, "Hyperliquid listed: said once its path is proven, and not before");
  assert.equal(flagsOf(self).aggHlKey, false, "the server leaves Hyperliquid out unless the deployment names it");
  assert.equal(flagsOf({ ...self, RXN_AGG_VENUES: "polymarket" }).aggHlKey, false);
  assert.equal(flagsOf({ AGG_APP_ID: "x", RXN_AGG_TRADING: "on", RXN_AGG_VENUES: "polymarket,hyperliquid" }).aggHlKey, false, "never without the self-custody switch");
  assert.equal(facts.values.aggKeyDays, String(AGG_AGENT_VALIDITY_MS / 86_400_000));
  for (const locale of LIVE_LOCALES) {
    const said = allBlocks(chapterOf(locale, "predictions").chapter.blocks).filter((b) => b.when === "aggHlKey");
    assert.equal(said.length, 1, `${locale}: the key's sentence, behind aggHlKey`);
    assert.match(said[0].p, /\{aggKeyDays\}/, `${locale}: the key's days from the code`);
    // Nowhere else: no sentence of the key's days stands on a deployment where a buy cannot fill on Hyperliquid.
    for (const section of DOC_SECTIONS) {
      const { chapter, lang } = chapterOf(locale, section);
      if (lang !== locale) continue;
      for (const w of standing(chapter.blocks, { ...ALL_ON, aggHlKey: false }).flatMap(wordsOf)) assert.doesNotMatch(w, /\{aggKeyDays\}/, `${locale} ${section}`);
    }
  }
});

test("predictions money: Cash out and both ways to withdraw stand on their switches, and neither is said to be «being built»", () => {
  const off = flagsOf({});
  for (const name of ["cashOut", "polyWithdraw", "aggMoney", "aggWithdraw"]) assert.equal(off[name], false, `${name}: off where nothing is set`);
  const signIn = { AGG_APP_ID: "x", AGG_SESSION_SECRET: "s".repeat(32) };
  assert.equal(flagsOf({ RXN_AGG_MONEY: "on" }).aggMoney, false, "no AGG sign-in, no balance card");
  assert.equal(flagsOf({ ...signIn, RXN_AGG_MONEY: "on", AGG_SESSION_SECRET: "short" }).aggMoney, false, "a session secret too short is none");
  assert.equal(flagsOf(signIn).aggMoney, false, "the card waits on its own switch");
  assert.equal(flagsOf({ ...signIn, RXN_AGG_MONEY: "on" }).aggMoney, true);
  assert.equal(flagsOf({ ...signIn, RXN_AGG_MONEY: "on" }).aggWithdraw, true, "either way out is a way out");
  // The switch's words, as the server reads them (`lib/predictions/agg/switch.ts`): on by 1, true, yes or on in any case.
  for (const word of ["1", "true", "yes", "on", " ON ", "True"]) assert.equal(flagsOf({ ...signIn, RXN_AGG_MONEY: word }).aggMoney, true, word);
  for (const word of ["", "0", "off", "no", "open", "2"]) assert.equal(flagsOf({ ...signIn, RXN_AGG_MONEY: word }).aggMoney, false, word);
  // A build whose Predictions tab does not trade (as here, with no build flags) sells nothing and draws no wallet card.
  const tab2 = { RXN_PREDICTIONS2: "on", AGG_APP_ID: "x", RXN_AGG_TRADING: "on", RXN_AGG_SELF_CUSTODY: "on" };
  assert.equal(flagsOf(tab2).cashOut, false);
  assert.equal(flagsOf(tab2).polyWithdraw, false);
  // The registry: each part's state follows its switch; live once on.
  for (const [id, flag] of [["cash-out", "cashOut"], ["agg-withdraw", "aggWithdraw"]]) {
    const feature = FEATURES.find((f) => f.id === id);
    assert.equal(feature.flag?.name, flag, id);
    assert.equal(stateOf(feature, { ...ALL_OFF, [flag]: true }), "live", id);
    assert.equal(stateOf(feature, ALL_OFF), "building", id);
  }
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    const blocks = chapterOf(locale, "predictions").chapter.blocks;
    const offNotes = (id) => allBlocks(partOf(blocks, id)).filter((b) => "note" in b && b.tone === "off").map((b) => b.when);
    assert.deepEqual(offNotes("cash-out"), ["!cashOut"], `${locale}: Cash out says it is off only while it is`);
    assert.deepEqual(offNotes("agg-withdraw"), ["!aggWithdraw", "!polyWithdraw", "!aggMoney"], `${locale}: each way out says it is off only while it is`);
  }
  const english = (id) => allBlocks(partOf(ENGLISH.predictions.blocks, id)).flatMap(wordsOf).join(" ");
  for (const id of ["cash-out", "agg-withdraw"]) assert.doesNotMatch(english(id), /being built|will /i, id);
});

/** The rare sets of switches (not rxn.gg's): what the simple ticket's and the spot ticket's parts say follows the code. */
test("the simple ticket opens in Demo only where it is switched on beside the new ticket; the line «Spot …» only on the new ticket", () => {
  for (const locale of ["en", ...Object.keys(TRANSLATIONS)]) {
    const trading = chapterOf(locale, "trading").chapter.blocks;
    const simple = allBlocks(partOf(trading, "simple")).map((b) => b.when).filter(Boolean);
    assert.deepEqual(simple, ["simpleDemo", "!simple"], `${locale}: the simple part`);
    const spot = allBlocks(partOf(chapterOf(locale, "markets").chapter.blocks, "spot-ticket")).map((b) => b.when).filter(Boolean);
    assert.deepEqual(spot, ["!spotLine", "spotLine"], `${locale}: the spot ticket's part`);
    const venue = partOf(chapterOf(locale, "markets").chapter.blocks, "venue").filter((b) => "p" in b).map((b) => b.when);
    assert.deepEqual(venue, ["venueLine", "!venueLine"], `${locale}: the best venue's line at a glance, as this site's ticket has it`);
  }
  // The simple ticket in Demo: switched on with the new ticket; the line «Spot …»: the spot page with the new ticket.
  const keys = Object.keys(flagsOf({}));
  assert.ok(keys.includes("simpleDemo") && keys.includes("spotLine"));
});

test("in Chinese and Japanese a bold lead glued to its dash takes the full dash «——», never a single «—»", () => {
  for (const locale of ["zh", "ja"]) {
    const text = read(`lib/docs/content/${locale}.ts`);
    assert.ok((text.match(/\*\*[^*\n]+\*\*——/g) ?? []).length > 0, `${locale}: the full dash is the one in use`);
    assert.deepEqual(text.match(/\*\*[^*\n]+\*\*—(?!—)/g) ?? [], [], `${locale}: a single dash after a bold lead`);
  }
  // The giveaway's part, where one stood.
  assert.match(read("lib/docs/content/zh.ts"), /'\*\*开奖后出局\*\*——开奖后/);
});

/**
 * What the docs say RXN takes on a Hyperliquid prediction is the engine's figure for the deployment's switch —
 * the same the ticket, «Mine» and practice charge: off, none on a buy and 0.02 % on a sale; on, 0.05 % both ways.
 */
test("the predictions chapter and the fee tables say the engine's rates on a HIP-4 buy and sale, by the switch", async () => {
  const { outcomeFeeSchedule } = await import("../../engine/outcome-fee.ts");
  const off = docFacts("en", {}).values;
  const on = docFacts("en", { RXN_OUTCOME_BUY_FEE: "on" }).values;
  assert.equal(off.hip4BuyFee, "0%");
  assert.equal(off.hip4SaleFee, "0.02%");
  assert.equal(on.hip4BuyFee, "0.05%");
  assert.equal(on.hip4SaleFee, "0.05%");
  assert.equal(outcomeFeeSchedule(false).sale / 1000, 0.02, "the docs' 0.02 % is the engine's");
  for (const locale of LIVE_LOCALES) {
    const words = [chapterOf(locale, "predictions"), chapterOf(locale, "fees")].map((c) => chapterWords(c.chapter).join(" ")).join(" ");
    assert.match(words, /\{hip4BuyFee\}/, `${locale}: the buy's rate from the code`);
    assert.match(words, /\{hip4SaleFee\}/, `${locale}: the sale's rate from the code`);
  }
  const hip4 = chapterWords(ENGLISH.predictions).join(" ");
  assert.doesNotMatch(hip4, /none on a buy;|nothing on a HIP-4 buy/, "no word that a buy is never charged");
});
