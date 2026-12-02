/**
 * Rxn.gg/learn and the rule it keeps — a lesson stands only while its feature does. With its switch off a lesson
 * leaves rxn.gg/learn, the blog's «Start here» and every other list, and no hole is left; switched on, it is back. Its own
 * address never turns into a 404: it says «not switched on yet». And no lesson of the plan and none on the page is
 * without its switch — or `none`, said outright. The editor's own half (its plan as written, the lessons it keeps) is
 * `lib/editor/lessons.test.mjs`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { checkArticle, DEVICES, isDevice, isLevel, LESSON_FLAGS, LEVELS, newestFirst, NO_FLAG, withLessonFields } from "./article.ts";
import { featureOff, flagOf, lessonOf, rungsOf } from "./lessons.ts";
import { PLAN_LESSONS } from "./plan-lessons.ts";
import { leadSize, learnPage, learnRungs } from "./learn.ts";
import { NEWS_CSS } from "./style.ts";
import { COVER, figureSizeOf, listPage } from "./pages.ts";
import { learnEntries, newsEntries, rssFeed } from "./seo.ts";
import { depsOf, serveArticle, serveLatest, serveLearn, serveList } from "./serve.ts";
import { redisNewsStore } from "./redis-store.ts";
import { memoryRedis } from "../memory-redis.ts";
import { flagsOf, lessonFlagsOf, pausedOf } from "../docs/facts.ts";
import { gridOf, planOf, predictionsOf } from "../network.ts";
import { LIVE_LOCALES, LOCALE_INFO, localePath } from "../../i18n/config.ts";
import { en, messagesOf } from "../../i18n/messages/index.ts";
import { PAGES } from "../site.ts";
import { mainOf, rowsOf } from "../bar/nav.ts";

const NOW = new Date("2026-11-14T12:00:00Z");
const BODY = "A lesson on the terminal that is long enough to be one: it says what to press, where it is and what happens next, in plain words, on real screens of the terminal. ".repeat(3);
/** Every switch this deployment knows, by name: what a lesson's `flag` may say besides `none`. */
const KNOWN = new Set(Object.keys(flagsOf({})));

/** A live lesson's fields; each test changes what it needs. */
const fields = (over = {}) => ({
  slug: "a-lesson",
  title: "How to do a thing on RXN, step by step",
  description: "What you get: a thing done on real screens of the terminal, with every step in order and nothing left to guess.",
  rubric: "guides",
  category: "learn",
  flag: "none",
  level: "demo",
  device: "both",
  status: "published",
  published: "2026-11-10T10:00:00Z",
  updated: null,
  author: "rxn-data-desk",
  approved: { by: "owner", at: "2026-11-01T09:00:00Z" },
  image: null,
  art: null,
  lead: null,
  market: null,
  facts: [],
  sources: [{ name: "RXN docs", url: "https://rxn.gg/docs" }],
  corrections: [],
  ...over,
});
const lesson = (over = {}) => checkArticle(fields(over), BODY);

function memory(articles) {
  return { kind: "memory", production: true, articles: async () => articles, article: async (slug) => articles.find((a) => a.slug === slug) ?? null, card: async () => null, cardFile: async () => null };
}
const deps = (store, flags) => ({ store: () => store, now: () => NOW, drafts: false, dev: false, flags: () => flags });

/** The three lessons of a small blog: Demo's path (behind `path`), a first trade (no switch), a grid bot (behind `grid`). */
const PATH = lesson({ slug: "first-trade-in-demo", title: "Your first trade in Demo, step by step", flag: "path", level: "demo", art: { id: "demo-path", alt: "The RXN terminal in Demo with the path card above the ticket." }, published: "2026-11-08T10:00:00Z" });
const FIRST = lesson({ slug: "your-first-perp-trade", title: "How to open your first perp trade on RXN", flag: "none", level: "first-trade", art: { id: "first-trade", alt: "The RXN terminal with an open BTC position on a desk." }, published: "2026-11-07T10:00:00Z" });
const GRID = lesson({ slug: "a-grid-bot", title: "How to run a grid bot on RXN in Demo", flag: "grid", level: "bots", published: "2026-11-09T10:00:00Z" });
const BLOG = [PATH, FIRST, GRID];

const slugsIn = (html) => [...html.matchAll(/href="(?:\/[a-z]{2})?\/news\/([a-z0-9-]+)"/g)].map((m) => m[1]);
const railOf = (html) => html.match(/<section class="rail"[^>]*>(.*?)<\/section>/)?.[1] ?? "";

test("an article says its lesson's switch, level and screen — or nothing; anything else names the field", () => {
  const a = lesson();
  assert.deepEqual([a.flag, a.level, a.device], ["none", "demo", "both"]);
  const unsaid = checkArticle(fields({ flag: undefined, level: undefined, device: undefined }), BODY);
  assert.deepEqual([unsaid.flag, unsaid.level, unsaid.device], [null, null, null], "a story, or a copy from before the fields");
  assert.throws(() => lesson({ flag: "RXN_PATH" }), /flag/);
  assert.throws(() => lesson({ flag: "" }), /flag/);
  assert.throws(() => lesson({ level: "expert" }), /level/);
  assert.throws(() => lesson({ device: "tablet" }), /device/);
  assert.deepEqual(LEVELS, ["look", "demo", "first-trade", "plan", "bots"], "the order a newcomer climbs");
  assert.ok(DEVICES.every(isDevice) && LEVELS.every(isLevel));
});

test("the rule: a lesson's feature switched off → it leaves rxn.gg/learn and «Start here», with no hole; switched on → it is back", () => {
  const off = { grid: true, path: false };
  const on = { grid: true, path: true };
  // rxn.gg/learn.
  const hubOff = learnPage(BLOG, { now: NOW, drafts: false, flags: off });
  const hubOn = learnPage(BLOG, { now: NOW, drafts: false, flags: on });
  assert.ok(!slugsIn(hubOff).includes(PATH.slug), "off: not on the page");
  assert.ok(slugsIn(hubOn).includes(PATH.slug), "on: back on the page");
  // No empty level, no hole: Demo's level goes with its only lesson, and the levels left are numbered in order.
  assert.deepEqual(learnRungs(BLOG, { now: NOW, drafts: false, flags: off }).map((r) => r.level), ["first-trade", "bots"]);
  assert.deepEqual(learnRungs(BLOG, { now: NOW, drafts: false, flags: on }).map((r) => r.level), ["demo", "first-trade", "bots"]);
  assert.deepEqual([...hubOff.matchAll(/<p class="level-n">Level (\d)<\/p>/g)].map((m) => m[1]), ["1", "2"]);
  assert.deepEqual([...hubOn.matchAll(/<p class="level-n">Level (\d)<\/p>/g)].map((m) => m[1]), ["1", "2", "3"]);
  assert.doesNotMatch(hubOff, /level-demo/, "no step for an empty level");
  assert.doesNotMatch(hubOff, /<div class="lessons[^"]*"><\/div>/, "no empty row");
  // The blog's «Start here»: the lesson leaves it, the rail closes up (one lesson left — the big card, no row with a gap).
  const startOff = railOf(listPage(BLOG, new Map(), { now: NOW, drafts: false, flags: off }));
  const startOn = railOf(listPage(BLOG, new Map(), { now: NOW, drafts: false, flags: on }));
  assert.ok(!slugsIn(startOff).includes(PATH.slug), "off: not in «Start here»");
  assert.ok(slugsIn(startOn).includes(PATH.slug), "on: back in «Start here»");
  assert.match(startOff, /class="lead with-art"/, "one lesson left: the big card");
  assert.doesNotMatch(startOff, /<div class="grid/, "and no row beside it with a hole");
  assert.match(startOn, /<div class="grid two">/, "two lessons: two halves");
  // Nor in the blog's feed below, a section or the author's page: the lesson leaves every list.
  assert.ok(!slugsIn(listPage(BLOG, new Map(), { now: NOW, drafts: false, flags: off })).includes(PATH.slug));
  // A switch unsaid stands for off: a page with no word of the deployment's switches lists no lesson behind one.
  assert.ok(!slugsIn(learnPage(BLOG, { now: NOW, drafts: false })).includes(PATH.slug));
  assert.ok(slugsIn(learnPage(BLOG, { now: NOW, drafts: false })).includes(FIRST.slug), "a lesson with no switch stands");
});

/* `news.test.mjs` holds the rule on the repository's own published lessons; here, on a blog made for it: which four, where
   the rest are, and a lesson without a cover, which the rail never takes. */
test("past the rail's four, a lesson with a cover stands on rxn.gg/learn only; a lesson without a cover stays one of the blog's stories", () => {
  const cover = { id: "first-trade", alt: "The RXN terminal with an open BTC position on a desk." };
  const words = ["first", "second", "third", "fourth", "fifth", "sixth"];
  const taught = words.map((w, i) => lesson({ slug: `lesson-${i + 1}`, title: `How to do the ${w} thing on RXN, step by step`, art: cover, published: `2026-11-0${i + 1}T10:00:00Z` }));
  const coverless = lesson({ slug: "a-lesson-without-a-cover", title: "How to do a thing with no cover on RXN, step by step", published: "2026-11-09T10:00:00Z" });
  /* As the store gives them: the newest first. */
  const blog = [...taught, coverless].sort(newestFirst);
  const page = listPage(blog, new Map(), { now: NOW, drafts: false, flags: {} });
  const rail = railOf(page);
  assert.deepEqual([...new Set(slugsIn(rail))], ["lesson-6", "lesson-5", "lesson-4", "lesson-3"], "the four newest, the newest first");
  assert.match(rail, /class="lead with-art"/, "four: the big card over a row of three");
  assert.match(rail, /class="rail-all" href="\/learn"/, "«All lessons» leads to the rest");
  const stories = slugsIn(page.slice(page.indexOf(rail) + rail.length));
  for (const slug of ["lesson-1", "lesson-2"]) assert.ok(!stories.includes(slug), `${slug}: past the four, not a story`);
  assert.ok(stories.includes(coverless.slug), "a lesson without a cover has no place in the rail: it stays a story");
  assert.match(page, /<h2>Latest<\/h2>/, "the stories under their own heading");
  const hub = learnPage(blog, { now: NOW, drafts: false, flags: {} });
  for (const a of taught) assert.ok(slugsIn(hub).includes(a.slug), `${a.slug}: on rxn.gg/learn`);
});

test("an article about a feature that is off keeps its address: a page, not a 404, marked «not switched on yet»; on, no mark", async () => {
  const store = memory(BLOG);
  const off = await serveArticle(PATH.slug, deps(store, { path: false }));
  const on = await serveArticle(PATH.slug, deps(store, { path: true }));
  assert.equal(off.status, 200);
  assert.equal(on.status, 200);
  const page = await off.text();
  assert.match(page, /<aside class="callout warn off" role="note"><b>Not switched on yet<\/b>/);
  assert.doesNotMatch(await on.text(), /callout warn off/);
  // In each language the mark is the language's own.
  const uk = await (await serveArticle(PATH.slug, deps(store, { path: false }), false, "uk")).text();
  assert.ok(uk.includes(messagesOf("uk").learn.off.title));
  // «Keep learning» under another lesson leaves it out, and so does the landing's newest.
  const first = await (await serveArticle(FIRST.slug, deps(store, { path: false, grid: true }))).text();
  assert.ok(!slugsIn(first.slice(first.indexOf('class="next"'))).includes(PATH.slug));
  const latest = await (await serveLatest(deps(store, { path: false, grid: true }))).json();
  assert.ok(!latest.articles.some((a) => a.slug === PATH.slug));
  assert.ok((await (await serveLatest(deps(store, { path: true, grid: true }))).json()).articles.some((a) => a.slug === PATH.slug));
});

test("guard: no lesson of the plan and none on rxn.gg/learn is without its switch — or «none», said outright", () => {
  // The plan's lessons: each names a switch of the deployment, or null — the plan's own «no switch»; its level and screen.
  for (const [id, l] of Object.entries(PLAN_LESSONS)) {
    assert.ok(l.flag === null || KNOWN.has(l.flag), `${id}: «${l.flag}» is a switch of the deployment`);
    assert.ok(isLevel(l.level) && isDevice(l.device), `${id}: its level and screen`);
  }
  // The repository's lessons: each says the three fields in its own file, its switch one the deployment knows or `none`.
  const dir = new URL("../../content/news/", import.meta.url);
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".md") && n !== "README.md")) {
    const raw = JSON.parse(/^---\n([\s\S]*?)\n---\n/.exec(readFileSync(new URL(name, dir), "utf8"))[1]);
    if ((raw.category ?? "") !== "learn") continue;
    for (const key of ["flag", "level", "device"]) assert.ok(Object.hasOwn(raw, key), `${name}: says «${key}»`);
    assert.ok(raw.flag === NO_FLAG || KNOWN.has(raw.flag), `${name}: «${raw.flag}» is a switch of the deployment or «none»`);
  }
  // The page: a lesson whose switch is unsaid is not on it — never on a guess.
  const unsaid = checkArticle(fields({ slug: "an-old-copy", flag: undefined }), BODY);
  assert.equal(lessonOf(unsaid), null);
  assert.ok(!slugsIn(learnPage([unsaid, FIRST], { now: NOW, drafts: false, flags: {} })).includes("an-old-copy"));
  for (const rung of rungsOf([...BLOG, unsaid], { path: true, grid: true })) for (const l of rung.lessons) assert.ok(l.flag === NO_FLAG || KNOWN.has(l.flag), l.article.slug);
});

test("guard: a lesson's switch is a key of the deployment's switches (`flagsOf`), both ways — a typo is refused, never a lesson hidden for good", async () => {
  // The article's own list and the deployment's switches are one list.
  assert.deepEqual([...LESSON_FLAGS].sort(), [...KNOWN].sort(), "`LESSON_FLAGS` is `flagsOf`'s keys, none more, none less");
  assert.ok(!LESSON_FLAGS.includes(NO_FLAG), "«none» is said beside the switches, never one of them");
  // A typo stops the article with its field, where it is written — the editor's draft, a file, the store.
  for (const typo of ["tradng", "Trading", "seekerconnect", "paths", "gridBot"]) assert.throws(() => lesson({ flag: typo }), /flag/, typo);
  for (const name of LESSON_FLAGS) assert.equal(lesson({ flag: name }).flag, name);
  // The plan's lessons, the repository's articles and the samples: every switch they name is one of them.
  for (const [id, l] of Object.entries(PLAN_LESSONS)) assert.ok(l.flag === null || KNOWN.has(l.flag), `${id}: «${l.flag}»`);
  for (const dir of [new URL("../../content/news/", import.meta.url), new URL("./fixtures/", import.meta.url)]) {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".md") && n !== "README.md")) {
      const raw = JSON.parse(/^---\n([\s\S]*?)\n---\n/.exec(readFileSync(new URL(name, dir), "utf8"))[1]);
      if (raw.flag !== undefined && raw.flag !== null) assert.ok(raw.flag === NO_FLAG || KNOWN.has(raw.flag), `${name}: «${raw.flag}»`);
    }
  }
  // The plan's own type names the deployment's switches, so a typo there fails the typecheck too.
  assert.match(readFileSync(new URL("./plan-lessons.ts", import.meta.url), "utf8"), /flag: DocFlag \| null;/);
});

test("a pause is not a switch-off: while `RXN_PAUSED` pauses trading, its lessons stay in every list, search and RSS, with no «not switched on yet»", async () => {
  // The one word that pauses: «close» — the trading code stays, only what reduces works (`switchOf`). «true» and «1» carry
  // no trading code at all, as an unsaid switch or a typo (on mainnet, the preview): no pause, the features are not there.
  for (const word of ["close", " Close ", "CLOSE"]) assert.equal(pausedOf(word), true, word);
  for (const word of [undefined, "", "false", "0", "true", "1", " TRUE ", "tru", "paused", "open"]) assert.equal(pausedOf(word), false, String(word));
  // Paused: trading and the features beside it read as with trading open — their own flags still decide.
  const paused = lessonFlagsOf({ RXN_PAUSED: "close", RXN_GRID: "on", RXN_PLAN: "on", RXN_PREDICTIONS: "trade" });
  assert.equal(paused.trading, true);
  assert.equal(paused.grid, gridOf("on", true));
  assert.equal(paused.plan, planOf("on", true));
  assert.equal(paused.predictions, predictionsOf("trade", true) === "trade");
  assert.equal(lessonFlagsOf({ RXN_PAUSED: "close" }).trading, true);
  assert.equal(lessonFlagsOf({ RXN_PAUSED: "close" }).grid, gridOf(undefined, true), "a feature off by its own flag stays off");
  // Not paused: exactly the deployment's switches — a feature switched off still takes its lessons out.
  for (const env of [{}, { RXN_PAUSED: "tru" }, { RXN_PAUSED: "false" }, { RXN_PAUSED: "true" }, { RXN_PAUSED: "1" }]) assert.deepEqual(lessonFlagsOf(env), flagsOf(env), JSON.stringify(env));
  // The switches of the docs are left as they are: the pause shows there as it is.
  assert.equal(flagsOf({ RXN_PAUSED: "close" }).trading, false);

  // A lesson about trading, on a paused deployment.
  const TRADE = lesson({ slug: "limit-and-stop-orders", title: "How to place limit and stop orders on RXN", flag: "trading", level: "first-trade", art: { id: "first-trade", alt: "The RXN ticket with a limit order." }, published: "2026-11-09T12:00:00Z" });
  const blog = [TRADE, FIRST];
  const flags = lessonFlagsOf({ RXN_PAUSED: "close" });
  const store = memory(blog);
  const page = await (await serveArticle(TRADE.slug, deps(store, flags))).text();
  assert.doesNotMatch(page, /callout warn off/, "no «not switched on yet» mark");
  assert.doesNotMatch(page, /noindex/, "in search");
  assert.ok(slugsIn(await (await serveLearn(deps(store, flags), "en")).text()).includes(TRADE.slug), "on rxn.gg/learn");
  assert.ok(slugsIn(railOf(await (await serveList(deps(store, flags))).text())).includes(TRADE.slug), "in «Start here»");
  assert.ok(rssFeed(blog, NOW, flags).includes(`/news/${TRADE.slug}`), "in RSS");
  assert.ok(newsEntries(blog, NOW, new Map(), flags).some((e) => e.url.endsWith(`/news/${TRADE.slug}`)), "in the site's sitemap");
  // The same lesson where the build carries no trading code — no word of a pause, or «true»: marked, out of search — as before.
  for (const env of [{}, { RXN_PAUSED: "true" }]) {
    const off = await (await serveArticle(TRADE.slug, deps(store, lessonFlagsOf(env)))).text();
    assert.match(off, /callout warn off/, JSON.stringify(env));
    assert.ok(!rssFeed(blog, NOW, lessonFlagsOf(env)).includes(`/news/${TRADE.slug}`), JSON.stringify(env));
    assert.ok(!newsEntries(blog, NOW, new Map(), lessonFlagsOf(env)).some((e) => e.url.endsWith(`/news/${TRADE.slug}`)), JSON.stringify(env));
  }
  // Every reader of the blog and the site's sitemap read by the lessons' switches.
  assert.deepEqual(depsOf({ RXN_PAUSED: "close" }).flags(), flags);
  assert.match(readFileSync(new URL("./serve.ts", import.meta.url), "utf8"), /flags: \(\) => lessonFlagsOf\(env\)/);
});

test("a drawn cover's lead stays inside its card at every width: sized by the cover's own width and by its length", () => {
  assert.equal(leadSize("+2.4%"), "");
  assert.equal(leadSize("$10,000"), ' class="mid"');
  assert.equal(leadSize("$1,250,000.00".slice(0, 12)), ' class="long"', "the longest a lead may be");
  assert.equal(leadSize("¥1,2"), "", "by characters, not bytes");
  // The cover is the size's container, clips what could still run over, and every size is a share of its width.
  assert.match(NEWS_CSS, /\.drawn\{container-type:inline-size;[^}]*overflow:hidden;/);
  assert.match(NEWS_CSS, /\.drawn b\{[^}]*font-size:min\(68px,19cqi\);[^}]*max-width:100%\}/);
  assert.match(NEWS_CSS, /\.drawn b\.mid\{font-size:min\(56px,13cqi\)\}/);
  assert.match(NEWS_CSS, /\.drawn b\.long\{font-size:min\(48px,9\.5cqi\)\}/);
  assert.match(NEWS_CSS, /\.drawn b\.word\{[^}]*overflow-wrap:anywhere\}/, "a level's long name wraps rather than running out");
  // On the page: a lesson without a picture, with the longest lead, gets the smallest step.
  const long = { ...lesson({ slug: "a-long-lead", art: null }), lead: { value: "$100,000,000", label: "the notional a whale moved in one block" } };
  assert.match(learnPage([long], { now: NOW, drafts: false, flags: {} }), /<div class="art drawn" aria-hidden="true"><b class="long">\$100,000,000<\/b>/);
  // The article's own picture draws the same lead: at its full size while it fits one line, a step smaller when it would not.
  const room = COVER.width - 80 - 200;
  assert.equal(figureSizeOf("$4.5B", 150, room), 150, "a short lead as it always was");
  assert.equal(figureSizeOf("30", 150, room), 150);
  assert.ok(figureSizeOf("$100,000,000", 150, room) * 12 * 0.8 <= room, "the longest fits across the cover");
  assert.ok(figureSizeOf("$100,000,000", 84, 1200 - 72 - 150) <= 84);
  const picture = readFileSync(new URL("./picture.tsx", import.meta.url), "utf8");
  assert.match(picture, /const size = figureSizeOf\(a\.lead\.value, max, room\);/);
  assert.match(picture, /<Figure a=\{a\} size=\{150\} room=\{W - 80 - 200\} \/>/, "the cover's room: its own left and right");
  assert.match(picture, /left: 80, top: 64, right: 200,/);
  assert.match(picture, /<Figure a=\{a\} size=\{84\} room=\{W - 72 - 150\} \/>/, "the card's room");
  assert.match(picture, /left: 72, top: 148, right: 150,/);
});

test("a lesson the editor wrote from its plan (`guide-<subject>`) before it said the fields itself takes its subject's", () => {
  const guard = PLAN_LESSONS["how-to-use-guard-on-rxn"];
  const a = checkArticle(fields({ slug: "guide-how-to-use-guard-on-rxn", flag: undefined, level: undefined, device: undefined }), BODY);
  assert.equal(flagOf(a), guard.flag);
  assert.deepEqual([lessonOf(a).flag, lessonOf(a).level, lessonOf(a).device], [guard.flag, guard.level, guard.device]);
  assert.equal(featureOff(a, { trading: false }), true, "Guard's lesson leaves the lists where trading is off");
  assert.equal(featureOff(a, { trading: true }), false);
  const b = checkArticle(fields({ slug: "guide-liquidation-on-hyperliquid", flag: undefined, level: undefined, device: undefined }), BODY);
  assert.equal(PLAN_LESSONS["liquidation-on-hyperliquid"].flag, null);
  assert.equal(flagOf(b), NO_FLAG, "a subject with no switch: none, said by its null");
  // An address that is no subject's says nothing on its own.
  assert.equal(flagOf(checkArticle(fields({ slug: "guide-no-such-subject", flag: undefined }), BODY)), null);
});

test("a copy published from the repository's draft before the fields existed takes them from its file", async () => {
  const copy = checkArticle(fields({ slug: PATH.slug, flag: undefined, level: undefined, device: undefined }), BODY);
  const draft = checkArticle(fields({ slug: PATH.slug, status: "draft", published: null, approved: null, flag: "path", level: "demo", device: "both" }), BODY);
  assert.deepEqual([withLessonFields(copy, draft).flag, withLessonFields(copy, draft).level], ["path", "demo"]);
  assert.equal(withLessonFields(copy, undefined), copy);
  // Through the store: the copy kept in Upstash, the draft in the repository.
  const { fileOf } = await import("./redis-store.ts");
  const redis = memoryRedis().call;
  await redis(["SET", `rxnnews:article:${copy.slug}`, fileOf(copy)]);
  await redis(["SADD", "rxnnews:slugs", copy.slug]);
  const store = redisNewsStore(redis, memory([draft]), { keepMs: 0 });
  const read = await store.article(PATH.slug);
  assert.equal(read.status, "published");
  assert.equal(read.flag, "path");
  assert.equal(featureOff(read, { path: false }), true);
});

test("rxn.gg/learn: levels in order, a card says what you get, minutes and screen; its words for search; hreflang to every language", async () => {
  const page = learnPage(BLOG, { now: NOW, drafts: false, flags: { path: true, grid: true } });
  assert.match(page, /<title>Learn RXN \| Step-by-step lessons on real screens<\/title>/);
  assert.equal(en.learn.meta.title, PAGES.learn.title, "English's words for search are the site's");
  assert.equal(en.learn.meta.description, PAGES.learn.description);
  assert.match(page, /<link rel="canonical" href="https:\/\/rxn\.gg\/learn">/);
  for (const l of LIVE_LOCALES) assert.ok(page.includes(`<link rel="alternate" hreflang="${LOCALE_INFO[l].tag}" href="https://rxn.gg${localePath(l, "/learn")}">`), l);
  assert.ok(page.includes('hreflang="x-default" href="https://rxn.gg/learn"'));
  assert.match(page, /<meta name="robots" content="index, follow/);
  assert.match(page, /"@type":"CollectionPage"/);
  assert.match(page, /"@type":"ItemList"/);
  // The bar lights Learn.
  assert.match(page, /href="\/learn" data-place="learn" aria-current="page"/);
  // Levels in the order a newcomer climbs; a card's description, minutes and screen.
  const order = [...page.matchAll(/<section class="level" id="level-([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ["demo", "first-trade", "bots"]);
  assert.match(page, /<p class="desc">What you get: a thing done/);
  assert.match(page, /\d+ min<\/span>/);
  assert.match(page, /Phone and computer<\/span>/);
  // One action: Demo.
  assert.equal((page.match(/class="go"/g) ?? []).length, 1);
  assert.match(page, /<a class="go" href="\/trade\?practice=1" data-ref>Open Demo<\/a>/);
  // In every language: its words, its addresses.
  for (const l of LIVE_LOCALES) {
    const r = await serveLearn(deps(memory(BLOG), { path: true, grid: true }), l);
    assert.equal(r.status, 200, l);
    const html = await r.text();
    assert.ok(html.includes(`<html lang="${LOCALE_INFO[l].tag}">`), l);
    assert.ok(html.includes(messagesOf(l).learn.level.demo.name), l);
    assert.ok(html.includes(`href="${localePath(l, `/news/${PATH.slug}`)}"`), `${l}: a card opens the article in the page's language`);
  }
  // Nothing to show: one line, Demo, out of search with its links followed.
  const empty = await serveLearn(deps(memory([PATH]), { path: false }));
  assert.equal(empty.headers.get("x-robots-tag"), "noindex, follow");
  assert.match(await empty.text(), /The first lessons are coming\./);
});

test("the sitemap lists rxn.gg/learn in every language once a lesson whose feature stands is on it; the blog's «Start here» leads there", async () => {
  const entries = learnEntries(BLOG, NOW, { path: true, grid: true });
  assert.equal(entries.length, LIVE_LOCALES.length);
  assert.deepEqual(entries.map((e) => e.url).sort(), LIVE_LOCALES.map((l) => `https://rxn.gg${localePath(l, "/learn")}`).sort());
  assert.equal(Object.keys(entries[0].alternates.languages).length, LIVE_LOCALES.length + 1);
  assert.deepEqual(learnEntries([PATH], NOW, { path: false }), [], "none while it has nothing to show");
  const sitemap = readFileSync(new URL("../../app/sitemap.ts", import.meta.url), "utf8");
  assert.match(sitemap, /const flags = lessonFlagsOf\(process\.env\);/);
  assert.match(sitemap, /learnEntries\(articles, new Date\(\), flags\)/);
  const list = await (await serveList(deps(memory(BLOG), { path: true, grid: true }))).text();
  assert.match(railOf(list), /<a class="rail-all" href="\/learn">All lessons<\/a>/);
  const uk = await (await serveList(deps(memory(BLOG), { path: true, grid: true }), "uk")).text();
  assert.ok(railOf(uk).includes(`<a class="rail-all" href="/uk/learn">${messagesOf("uk").learn.all}</a>`));
});

test("Learn in the bar: in the desk's row beside Bots, on a phone the first row of More", () => {
  assert.ok(mainOf({ predictions: true }).some((l) => l.id === "learn"));
  assert.equal(rowsOf()[0].id, "learn");
  for (const l of LIVE_LOCALES) assert.ok(messagesOf(l).chrome.nav.learn, l);
  // The route of each language answers rxn.gg/learn in its own words (`scripts/locales.mjs`).
  for (const l of LIVE_LOCALES.filter((x) => x !== "en")) assert.match(readFileSync(new URL(`../../app/${l}/learn/route.ts`, import.meta.url), "utf8"), new RegExp(`serveLearn\\(depsOf\\(\\), '${l}'\\)`));
});

/* ------------------------------------------------------------ the lesson's standard (its second part) -- */

const fence = (kind, rest, lines) => ["```" + kind + (rest ? ` ${rest}` : ""), ...lines, "```"].join("\n");
const STEP = (line) => fence("step", "deposit-menu mobile-apps", [line]);
const STANDARD = [
  "In this lesson you open the account and add money. The money stays in your own account.",
  STEP("Open the account menu and press Deposit. | The account menu with Deposit, marked (1)."),
  STEP("Choose the way in and type the amount. | The deposit window, marked (2)."),
  STEP("Press Deposit and sign in your wallet. | The deposit window with Deposit, marked (3)."),
  fence("details", "The numbers", ["- Less than $5 sent to the bridge on Arbitrum is lost."]),
  fence("wrong", "What can go wrong", ["The window does not let you deposit | Check the amount and the chain.", "A site asks you to sign | Sign only on rxn.gg."]),
].join("\n\n");

test("a lesson's step: its number, one sentence of action, its frame of the web version on every screen — a phone's only one tap away, where the way differs", async () => {
  const { lessonFaults, renderMarkdown } = await import("./markdown.ts");
  const html = renderMarkdown(STANDARD, "lesson", { locale: "uk", words: { phone: "На телефоні" } });
  assert.deepEqual([...html.matchAll(/<b class="step-n" aria-hidden="true">(\d)<\/b>/g)].map((m) => m[1]), ["1", "2", "3"], "numbered in order");
  assert.match(html, /<section class="step" id="step-1"><h3 class="step-do">.*?<span>Open the account menu and press Deposit\.<\/span><\/h3>/);
  assert.match(html, /<a class="on-desk" href="\/news\/shots\/deposit-menu\/uk\.webp"[^>]*><img src="\/news\/shots\/deposit-menu\/uk\.webp" width="\d+" height="\d+" alt="The account menu with Deposit, marked \(1\)\."/, "the reader's language's frame");
  // A lesson teaches the web version first: the step's one picture is the web version's — no phone's frame in its place
  // on any screen, and no way back «to a computer», for the computer's frame is the one shown.
  assert.equal([...html.matchAll(/<img /g)].length, 3, "one picture a step: the web version's");
  assert.doesNotMatch(html, /on-phone|to-desk/);
  assert.match(html, /<figcaption><a class="to-phone" href="\/news\/shots\/mobile-apps\/uk\.webp"[^>]*>На телефоні<\/a><\/figcaption>/, "the phone's frame one tap away, in the page's words");
  assert.match(html, /<section class="wrong"><h2 id="what-can-go-wrong">What can go wrong<\/h2><ul><li><b>The window does not let you deposit<\/b><span>Check the amount and the chain\.<\/span><\/li>/);
  assert.deepEqual(lessonFaults(STANDARD), []);
  // A step whose way is the same on a phone names the web version's frame alone: no link under it.
  const alone = renderMarkdown(fence("step", "deposit-menu", ["Press Deposit. | The menu."]), "lesson", { locale: "uk", words: { phone: "На телефоні" } });
  assert.match(alone, /<figure class="frame step-frame narrow"><a class="on-desk" [^>]*><img [^>]*><\/a><\/figure>/, "a menu's frame stands near its own size, not stretched across the column");
  assert.doesNotMatch(alone, /figcaption|to-phone/);
  // How wide a frame stands, by its own width: a menu narrow, a window in between, the whole terminal the column's.
  const kindOf = (id) => renderMarkdown(fence("step", id, ["Press Deposit. | The frame."])).match(/<figure class="frame step-frame([^"]*)">/)[1];
  assert.deepEqual(["wallet-deposit", "wallet-pick", "wallet-connect"].map(kindOf), [" narrow", " mid", ""]);
  // A step is one sentence, says no number, and names real frames — one, or one and a phone's.
  for (const [line, why] of [
    ["Open the menu. Then press Deposit. | The menu.", /one sentence/],
    ["Type 100 and press Deposit. | The window.", /no number/],
  ]) assert.throws(() => renderMarkdown(fence("step", "deposit-menu mobile-apps", [line])), why);
  assert.throws(() => renderMarkdown(fence("step", "deposit-menu mobile-apps mobile-apps", ["Press Deposit. | The menu."])), /names its frame of the web version/);
  assert.throws(() => renderMarkdown(fence("step", "deposit-menu no-such-frame", ["Press Deposit. | The menu."])), /no frame/);
  assert.throws(() => renderMarkdown(fence("step", "no-such-frame", ["Press Deposit. | The menu."])), /no frame/);
});

test("the standard holds a lesson whole: three to six steps, one «what can go wrong» of two or three, the numbers behind a disclosure", async () => {
  const { lessonFaults, LESSON_STEPS } = await import("./markdown.ts");
  const parts = STANDARD.split("\n\n");
  const steps = (n) => [parts[0], ...Array.from({ length: n }, () => parts[1]), parts[4], parts[5]].join("\n\n");
  assert.deepEqual(LESSON_STEPS, { min: 3, max: 6 });
  assert.match(lessonFaults(steps(2))[0], /3 to 6 steps, this one 2/);
  assert.match(lessonFaults(steps(7))[0], /3 to 6 steps, this one 7/);
  assert.deepEqual(lessonFaults(steps(6)), []);
  assert.match(lessonFaults([parts[0], parts[1], parts[2], parts[3], parts[4]].join("\n\n"))[0], /one ```wrong block/);
  assert.match(lessonFaults([...parts.slice(0, 5), fence("wrong", "What can go wrong", ["Only one | case"])].join("\n\n"))[0], /2 or 3 cases/);
  assert.match(lessonFaults([...parts.slice(0, 4), parts[5]].join("\n\n"))[0], /behind ```details/);
  assert.deepEqual(lessonFaults("A story with no step at all, long enough to be one."), [], "no step: no lesson of the standard");
  // An article that breaks it does not pass, and says why.
  assert.throws(() => checkArticle(fields({ facts: [{ text: "$5", value: 5, what: "the least on the bridge" }] }), [parts[0], parts[1], parts[2], parts[3], parts[4]].join("\n\n")), /one ```wrong block/);
  assert.doesNotThrow(() => checkArticle(fields({ facts: [{ text: "$5", value: 5, what: "the least on the bridge" }] }), STANDARD));
});

test("a lesson ends where its reader goes next: Try it in Demo, and the next lesson of rxn.gg/learn — its level's, else the next level's", async () => {
  const { articlePage } = await import("./pages.ts");
  const { langOf } = await import("./pages.ts");
  const flags = { path: true, grid: true };
  const ctx = { now: NOW, drafts: false, flags, lessons: BLOG };
  const demo = articlePage(PATH, null, ctx);
  assert.match(demo, /<section class="lesson-end" aria-labelledby="lesson-end-title"><div class="try"><div><h2 id="lesson-end-title">Try it in Demo<\/h2>/);
  assert.match(demo, /<a class="go" href="\/trade\?practice=1" data-ref>Open Demo<\/a>/);
  assert.match(demo, /<a class="next-lesson" href="\/news\/your-first-perp-trade"><span class="next-k">Next lesson<\/span><b>How to open your first perp trade on RXN<\/b>/, "Demo's level done: the next level's first");
  assert.match(articlePage(FIRST, null, ctx), /<a class="next-lesson" href="\/news\/a-grid-bot">/);
  assert.doesNotMatch(articlePage(GRID, null, ctx), /class="next-lesson"/, "the last lesson: Demo alone");
  // The next one skips a lesson whose feature is off; an article that is no lesson has no such end.
  assert.match(articlePage(PATH, null, { ...ctx, flags: { path: true, grid: false } }), /class="lesson-end"/);
  assert.doesNotMatch(articlePage(FIRST, null, { ...ctx, flags: { path: true, grid: false } }), /class="next-lesson"/);
  const story = checkArticle(fields({ slug: "a-story", category: "news", rubric: "rxn-data", flag: undefined, level: undefined, device: undefined }), BODY);
  assert.doesNotMatch(articlePage(story, null, ctx), /class="lesson-end"/);
  // In the reader's language.
  const uk = articlePage(PATH, null, ctx, langOf("uk"));
  assert.ok(uk.includes(messagesOf("uk").learn.next) && uk.includes(messagesOf("uk").learn.try.button));
});
