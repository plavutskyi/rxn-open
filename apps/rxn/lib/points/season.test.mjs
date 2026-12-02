import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { LIVE_LOCALES } from "../../i18n/config.ts";
import { leaves } from "../../i18n/check.ts";
import { localizedMetadata, SOON_PICTURES } from "../../i18n/meta.ts";
import { browserMessages, DICTIONARIES, en, SOON_POINTS } from "../../i18n/messages/index.ts";
import { translator } from "../../i18n/t.ts";
import { barHtml } from "../bar/html.ts";
import { footerInner, footOf, seasonNameOf } from "../chrome.ts";
import { CHANGELOG, changelogOf, SEASON_CHANGES } from "../company/model.ts";
import { roadmapOf } from "../company/roadmap.ts";
import { chapterOf } from "../docs/content/index.ts";
import { docFacts, flagsOf } from "../docs/facts.ts";
import { FEATURES, stateOf, SWITCHES } from "../docs/features.ts";
import { fill, standing } from "../docs/text.ts";
import { SEASON_FACTS } from "../docs.ts";
import { buildEnv, SEASON_START, seasonOf } from "../network.ts";
import { PAGES } from "../site.ts";
import { pointsBannedIn, SEASON, SEASON_OPEN, seasonFrom } from "./view.ts";

/**
 * The points season's one switch: `RXN_SEASON_START`, the day the season opens. Unsaid — the season is
 * «soon» wherever rxn.gg speaks of it: no date, no week's number, no standing, no table. Said — everything reads as it
 * did, with the weeks counted from that day.
 */

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const DAY = "2026-12-07";
const OPEN = seasonFrom(DAY);
const allBlocks = (blocks) => blocks.flatMap((b) => ("more" in b ? [b, ...allBlocks(b.body)] : [b]));

test("RXN_SEASON_START: a real day opens the season; nothing keeps it «soon»; a typo refuses the build", () => {
  for (const day of ["2026-12-07", " 2026-12-07 ", "2027-01-04", "2028-02-29"]) assert.equal(seasonOf(day), day.trim(), day);
  for (const value of [undefined, "", "  ", "soon", "on", "true", "open", "2026-12-7", "07.12.2026", "2026-13-01", "2026-02-30", "2027-02-29", "2026-12-07T00:00:00Z"]) assert.equal(seasonOf(value), null, String(value));
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SEASON_START, "", "a build that names no day: «soon»");
  assert.equal(buildEnv({ RXN_SEASON_START: " " }).NEXT_PUBLIC_RXN_SEASON_START, "");
  assert.equal(buildEnv({ RXN_SEASON_START: DAY }).NEXT_PUBLIC_RXN_SEASON_START, DAY);
  for (const typo of ["on", "soon", "2026-12-7", "2026-02-30", "December 7"]) assert.throws(() => buildEnv({ RXN_SEASON_START: typo }), /RXN_SEASON_START is not a day/, typo);
  // The build's own word is what `next.config.ts` wrote out — none in the shell that runs these tests, unless it names one.
  assert.equal(SEASON_START, seasonOf(process.env.NEXT_PUBLIC_RXN_SEASON_START));
  assert.deepEqual(SEASON_OPEN, seasonFrom(SEASON_START));
  assert.match(read("next.config.ts"), /env: ENV|\.\.\.ENV/, "next.config.ts writes every word of buildEnv into the build");
});

test("the season's number and length are the rules'; its first day is nowhere in the code or the words", () => {
  assert.deepEqual({ ...SEASON }, { n: 1, weeks: 12 });
  assert.deepEqual({ ...SEASON_FACTS }, { ...SEASON });
  assert.equal(seasonFrom(null), null, "no day: «soon»");
  assert.deepEqual(OPEN, { n: 1, weeks: 12, start: DAY });
  // An earlier day for the season, 2 November, is gone from what the site says and from how it counts.
  const sources = ["lib/points/view.ts", "lib/docs.ts", "lib/docs/facts.ts", "lib/landing.ts", "lib/site.ts", "scripts/og.mjs", "app/points/opengraph-image.alt.txt", "app/points/twitter-image.alt.txt"];
  for (const file of sources) assert.doesNotMatch(read(file), /2026-11-02|Nov(?:ember)? 2\b|2 листопада/, file);
  for (const locale of ["en", ...LIVE_LOCALES.filter((l) => l !== "en")]) {
    const words = DICTIONARIES[locale];
    for (const ns of ["points", "leaderboard", "landing", "meta", "season", "chrome"]) {
      for (const [key, text] of Object.entries(leaves(words[ns]))) assert.doesNotMatch(text, /Nov(?:ember)? 2\b|2 листопада|2 ноября|2 de noviembre|2 novembre|2\/11|2 Kasım|2 Nov\b|11月2日|11월 2일/, `${locale}.${ns}.${key}`);
    }
  }
});

test("«soon» in every language: the season's name, one line a page, no date, no week, no word on earlier trades", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].season;
    const t = translator(locale, DICTIONARIES[locale], "season");
    assert.ok(t("soon", { n: 1 }).includes("1"), `${locale}: the season's number in its name`);
    assert.ok(!("landing" in words), `${locale}: the home page says nothing of the season`);
    for (const [key, text] of Object.entries(leaves(words))) {
      assert.doesNotMatch(text, /\{(?:week|weeks|start|from|to|day|rank|of)\b/, `${locale}.season.${key}: no week, no date, no rank`);
      assert.doesNotMatch(text, /\d{2,}/, `${locale}.season.${key}: no number but the season's own`);
      assert.equal(pointsBannedIn(text), null, `${locale}.season.${key}: points never say a token, a drop or money`);
    }
    // The note on cash value stands wherever points are named to a search.
    assert.ok(words.meta.points.description.includes(DICTIONARIES[locale].points.disclaimer.split(/[.。]/)[0]), `${locale}: the note in the description`);
  }
  // English: «Season 1 — soon», and nothing that reads as a promise about trades made before the season opens.
  assert.equal(translator("en", en, "season")("soon", { n: 1 }), "Season 1 — soon");
  for (const [key, text] of Object.entries(leaves(en.season))) {
    assert.doesNotMatch(text, /standings|\bweeks?\b|\bbefore\b|already|retroactive|\bsince\b|\bearn(?:ed|s)?\b|\bcount(?:s|ed)?\b|guarantee/i, `season.${key}`);
  }
});

test("the pages: rxn.gg/points and rxn.gg/leaderboard are one «soon» card until the season opens, and read nothing", () => {
  // One page for both while the season is «soon» — the season's name as its title, one card, one way in.
  const points = read("components/points/Points.tsx");
  // Before it opens: the Rewards page where the build serves it, the season's one card elsewhere.
  const closed = /if \(!SEASON_OPEN\) \{\s*if \(REWARDS_HUB\) redirect\(localePath\(locale, REWARDS_HUB_PATH\)\);\s*return <SeasonSoonPage locale=\{locale\} \/>;\s*\}/;
  assert.match(points, closed, "the standings only once the season is open");
  assert.match(points, /<Lookup \/>/);
  assert.match(points, /<p className=\{s\.note\}>\{t\('disclaimer'\)\}<\/p>/, "the note on cash value stands on the open page");
  const board = read("components/leaderboard/Leaderboard.tsx");
  assert.match(board, closed, "the tables only once the season is open");
  assert.match(board, /<Boards \/>/);
  const page = read("components/points/SeasonSoonPage.tsx");
  assert.match(page, /<SiteHeader here="season" quiet \/>/, "under Season, in More");
  assert.match(page, /<h1 className=\{a\.h1\}>\{t\('soon', \{ n: SEASON\.n \}\)\}<\/h1>/);
  assert.match(page, /<p className=\{s\.note\}>\{p\('disclaimer'\)\}<\/p>/, "the note on cash value stands under the card");
  assert.doesNotMatch(page, /SeasonNav/, "no switch between two «soon» pages");
  const soon = read("components/points/Season.tsx").match(/export function SeasonSoon[\s\S]*?\n}\n/)[0];
  assert.match(soon, /t\('soon', \{ n: SEASON\.n \}\)/);
  assert.match(soon, /<span>\{t\('points'\)\}<\/span>/, "what each page will be, in a line");
  assert.match(soon, /<span>\{t\('leaderboard'\)\}<\/span>/);
  assert.equal(soon.match(/<a /g).length, 1, "one way in");
  assert.match(soon, /href=\{href\(TERMINAL_PATH\)\}/);
  assert.doesNotMatch(soon, /fetch|useEffect|seasonWord|weekWord|Date\./, "no snapshot read, no clock, no week");
  // The snapshots' addresses answer as with nothing published; the run's own way in is untouched.
  for (const [dir, name] of [["points", "points"], ["leaderboard", "leaderboard"]]) {
    assert.match(read(`app/(site)/${dir}/latest.json/route.ts`), new RegExp(`fileRoute\\(SEASON_OPEN \\? publishedStore\\(\\) : null, '${name}'\\)`), dir);
  }
  assert.doesNotMatch(read("app/api/points/publish/route.ts"), /SEASON_OPEN|SEASON_START/, "the daily run publishes as it did");
  // A connected wallet's figures in the phone's More: no points and no rank before the season opens — not even «Soon»
  // (More shows what works) — and no snapshot asked for.
  const figures = read("components/bar/Figures.tsx");
  assert.match(figures, /\{SEASON_OPEN && \(\s*<>\s*<a className="rb-fig" href=\{href\(POINTS_PATH\)\}/);
  assert.match(figures, /<b>\{pointsWord\(me\?\.points \?\? 0\)\}<\/b>/);
  assert.doesNotMatch(figures, /soon\(/);
  assert.match(read("lib/points/me.ts"), /if \(!address \|\| !SEASON_OPEN\) return;/);
  // The home page's Demo block names no season, no week, no board and no points, open or not: the RXN Cup,
  // not points, is what comes, and it is not open either.
  const landing = read("components/landing/Landing.tsx");
  assert.doesNotMatch(landing, /SEASON|SeasonWeek|seasonLastDay|getT\(locale, 'season'\)|href=\{to\('\/(?:leaderboard|points)'\)\}/);
  assert.doesNotMatch(read("components/landing/Session.tsx"), /SeasonWeek|seasonWeek/);
});

test("the bar and the footer name no season before it opens — no «Season 1 — soon» anywhere in them; «Season 1» once it is open — in every language", () => {
  for (const locale of LIVE_LOCALES) {
    const chrome = translator(locale, DICTIONARIES[locale], "chrome");
    const name = translator(locale, DICTIONARIES[locale], "season")("soon", { n: 1 });
    assert.equal(seasonNameOf(locale, null), name, locale);
    assert.equal(seasonNameOf(locale, OPEN), null, locale);
    const esc = (s) => s.replace(/&/g, "&amp;");
    // The footer's columns are the menu's sections; the season's points stand under Earn and rewards once it
    // is open, as the menu leads to them — while it is «soon», no link and no word of it.
    const soon = footerInner(locale, footOf({ predictions: true, season: false }));
    const open = footerInner(locale, footOf({ predictions: true, season: true }));
    assert.ok(!soon.includes(esc(name)), `${locale}: not «${name}» in the footer`);
    assert.ok(!soon.includes(`<h2>${esc(chrome("nav.season"))}</h2>`), `${locale}: no column of the season`);
    assert.ok(!soon.includes('href="') || !soon.includes(`${locale === "en" ? "" : `/${locale}`}/points"`), `${locale}: no points while «soon»`);
    assert.ok(open.includes(`${locale === "en" ? "" : `/${locale}`}/points"`), `${locale}: the points once it is open`);
    // A phone's More holds the season's tiles only once the season is open: no «soon» head before it.
    const closed = barHtml({ here: null, t: chrome, locale, routes: { predictions: true, season: false } });
    assert.ok(!closed.split('<div class="rb-sheet-in">')[1].split('<div class="rb-me">')[0].includes(`<p class="rb-h">`), `${locale}: no season over More's sheet before it opens`);
    assert.ok(!closed.includes(esc(name)), `${locale}: not «${name}» in the bar`);
    assert.ok(barHtml({ here: null, t: chrome, locale, routes: { predictions: true, season: true } }).includes(`<p class="rb-h">${esc(chrome("season"))}</p>`), `${locale}: in More's sheet once it is open`);
  }
  assert.doesNotMatch(read("components/bar/Bar.tsx"), /season:/, "the bar is handed no season's name");
  assert.doesNotMatch(read("lib/chrome.ts").split("export const headerHtml")[1].split("\n")[1], /season/, "nor is the bar of the pages the server writes");
});

test("to a search and a preview: «soon» with its own picture until the season opens, then the page's own words", () => {
  for (const page of ["points", "leaderboard"]) {
    for (const locale of LIVE_LOCALES) {
      const words = DICTIONARIES[locale];
      const soon = localizedMetadata(page, locale, false);
      assert.equal(soon.title, words.season.meta[page].title, `${locale} ${page}`);
      assert.equal(soon.description, words.season.meta[page].description);
      assert.deepEqual(soon.openGraph.images, [{ url: SOON_PICTURES[page], alt: words.season.meta[page].alt, width: 1200, height: 630, type: "image/jpeg" }]);
      assert.equal(soon.twitter.images[0].url, SOON_PICTURES[page]);
      const open = localizedMetadata(page, locale, true);
      assert.equal(open.title, words.meta[page].title, `${locale} ${page}: as it was`);
      assert.deepEqual(open.openGraph.images, [{ url: `/${page}/opengraph-image.png`, alt: words.meta[page].alt, width: 1200, height: 630, type: "image/png" }]);
      assert.equal(open.twitter.images[0].url, `/${page}/twitter-image.png`);
      assert.equal(soon.alternates.canonical, open.alternates.canonical, "the same address either way");
    }
    assert.doesNotMatch(JSON.stringify(localizedMetadata(page, "en", false)), /standings|this week|12 weeks|top wallets|your rank/i, page);
    assert.equal(localizedMetadata(page, "en", true).title, PAGES[page].title);
    assert.ok(en.season.meta[page].title.length <= 60, `${page}: a title a result shows whole`);
    // The picture is a file the middleware already passes by: a JPEG under /landing/.
    assert.match(SOON_PICTURES[page], /^\/landing\/.+\.jpg$/);
    assert.ok(existsSync(new URL(`../../public${SOON_PICTURES[page]}`, import.meta.url)), SOON_PICTURES[page]);
    assert.ok(read("middleware.ts").includes("landing/.+[.]jpg$"), "left out of the middleware as the landing's pictures are");
    assert.ok(read("scripts/og.mjs").includes(`out: '${SOON_PICTURES[page].slice(1)}'`), "drawn by scripts/og.mjs");
  }
  // Another page's words never change with the season.
  assert.deepEqual(localizedMetadata("referrals", "en", false), localizedMetadata("referrals", "en", true));
  for (const page of ["points", "leaderboard"]) for (const key of ["home", "points", "leaderboard"]) assert.ok(read("app/sitemap.ts").includes(`PAGES.${key}`), `${key}: in the sitemap either way`);
});

test("the browser gets no word of weeks, standings or tables until the season opens — and none of «soon» after", () => {
  for (const locale of LIVE_LOCALES) {
    const soon = browserMessages(locale, false, false, false);
    assert.deepEqual(Object.keys(soon.points), [...SOON_POINTS], locale);
    assert.deepEqual(soon.leaderboard, {}, locale);
    assert.deepEqual(soon.season, DICTIONARIES[locale].season, `${locale}: the «soon» words ride`);
    // The home page's Demo block has no season words to hold back: it rides whole either way.
    assert.deepEqual(soon.landing, DICTIONARIES[locale].landing, `${locale}: the landing's words as they are`);
    assert.deepEqual(Object.keys(soon.landing.practice), ["eyebrow", "title", "line", "figures"], locale);
    const open = browserMessages(locale, false, false, true);
    assert.deepEqual(open.points, DICTIONARIES[locale].points, `${locale}: as it was once open`);
    assert.deepEqual(open.leaderboard, DICTIONARIES[locale].leaderboard);
    assert.deepEqual(open.landing, DICTIONARIES[locale].landing);
    assert.deepEqual(open.season, {});
    assert.deepEqual(browserMessages(locale, false), open, "a caller that says nothing of the season gets the open one, as before");
  }
  const payload = JSON.stringify(browserMessages("en", true, true, false));
  assert.doesNotMatch(payload, /standings|Week \{week\}|Top wallets|Your points|No points for|THIS WEEK/,"what the built page carries in English");
  // The few words a client component says before the season opens are all there.
  const season = read("components/points/Season.tsx");
  const said = [...season.matchAll(/export function (SeasonNav|SeasonSoon)[\s\S]*?\n}\n/g)].map((m) => m[0]).join("");
  for (const [, key] of said.matchAll(/\b(?:t|p)\('([a-zA-Z.]+)'/g)) if (key in en.points) assert.ok(SOON_POINTS.includes(key), `points.${key} rides to the browser`);
  assert.match(read("components/Root.tsx"), /browserMessages\(locale, HL\.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT\)/);
});

test("the docs, the product map, the roadmap and the changelog follow the same switch", () => {
  assert.deepEqual(SWITCHES.RXN_SEASON_START, { flag: "season" });
  assert.equal(flagsOf({}).season, SEASON_START !== null, "a build that names no day: «soon»");
  assert.equal(flagsOf({ RXN_SEASON_START: DAY }).season, true);
  assert.equal(flagsOf({ RXN_SEASON_START: "soon" }).season, SEASON_START !== null, "a typo opens nothing");
  for (const id of ["points", "leaderboard"]) {
    const feature = FEATURES.find((f) => f.id === id);
    assert.deepEqual(feature.flag, { name: "season", on: "live" }, id);
    assert.equal(stateOf(feature, { season: false }), "building", `${id}: built, not open — never Live`);
    assert.equal(stateOf(feature, { season: true }), "live", id);
  }
  // The season's dates stand in the docs only once it is open; until then a note says «soon», with no date.
  const closed = docFacts("en", {});
  if (SEASON_START === null) assert.deepEqual([closed.values.seasonStart, closed.values.seasonEnd], ["", ""]);
  const open = docFacts("en", { RXN_SEASON_START: SEASON_START ?? DAY });
  if (SEASON_START === null) assert.deepEqual([open.values.seasonStart, open.values.seasonEnd, open.values.seasonWeeks], ["December 7, 2026", "February 28, 2027", "12"]);
  for (const locale of LIVE_LOCALES) {
    const { chapter } = chapterOf(locale, "season");
    const blocks = allBlocks(chapter.blocks);
    const dated = blocks.filter((b) => JSON.stringify(b).includes("{seasonStart}") || JSON.stringify(b).includes("{seasonEnd}"));
    assert.equal(dated.length, 1, `${locale}: one line names the season's dates`);
    assert.equal(dated[0].when, "season", `${locale}: only once the season is open`);
    // The season's «soon»: the one note before it opens that says how long it runs. Other parts may wait on the season
    // too (the leaderboards say they open with it) — never with a date.
    for (const b of blocks.filter((x) => x.when === "!season")) assert.doesNotMatch(JSON.stringify(b), /\{season(?:Start|End)\}/, locale);
    const notes = blocks.filter((b) => b.when === "!season" && "note" in b && b.note.includes("{seasonWeeks}"));
    assert.equal(notes.length, 1, locale);
    assert.equal(notes[0].tone, "off");
    assert.match(notes[0].note, /\{seasonWeeks\}/, `${locale}: its length, from the day it opens`);
    assert.doesNotMatch(notes[0].note, /\{season(?:Start|End)\}/, locale);
    const off = JSON.stringify(standing(chapter.blocks, { ...flagsOf({}), season: false }));
    assert.ok(off.includes(notes[0].note) && !off.includes("{seasonStart}"), `${locale}: «soon», no date`);
    const on = JSON.stringify(standing(chapter.blocks, { ...flagsOf({}), season: true }));
    assert.ok(!on.includes(notes[0].note) && on.includes("{seasonStart}"), `${locale}: the dates, no «soon»`);
  }
  const { chapter } = chapterOf("en", "season");
  const note = allBlocks(chapter.blocks).find((b) => b.when === "!season" && "note" in b && b.note.includes("{seasonWeeks}")).note;
  assert.equal(fill(note, docFacts("en", {}).values), "Season 1 has not opened yet: soon. It will run 12 weeks from the day it opens.");
  // The roadmap: «Points, leaderboards and referrals» is Building until the day is named.
  const flags = { ...Object.fromEntries(Object.keys(flagsOf({})).map((k) => [k, true])) };
  assert.ok(roadmapOf({ ...flags, season: false }).building.includes("season"));
  assert.ok(roadmapOf(flags).live.includes("season"));
  assert.match(read("components/company/Roadmap.tsx"), /roadmapOf\(flagsOf\(process\.env\)\)/);
  // The changelog does not say the season went live while it has not.
  assert.deepEqual([...SEASON_CHANGES], ["points", "leaderboard"]);
  const ids = (log) => log.flatMap(({ items }) => items.map(([id]) => id));
  assert.equal(changelogOf(true), CHANGELOG, "as it was once open");
  for (const id of SEASON_CHANGES) {
    assert.ok(ids(CHANGELOG).includes(id), id);
    assert.ok(!ids(changelogOf(false)).includes(id), `${id}: not said while the season is «soon»`);
  }
  assert.equal(ids(changelogOf(false)).length, ids(CHANGELOG).length - SEASON_CHANGES.length, "every other line stays");
  assert.match(read("components/company/Changelog.tsx"), /changelogOf\(SEASON_START !== null\)/);
});
