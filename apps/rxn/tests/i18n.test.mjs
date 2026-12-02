import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { DEFAULT_LOCALE, LIVE_LOCALES, LOCALE_COOKIE, LOCALE_INFO, LOCALES, LOCALIZED_PAGES, hintOn, isLocalizedPath, localePath, PREFIXED_LOCALES, splitLocale, suggestedLocale, switchPath } from "../i18n/config.ts";
import { formatOf } from "../i18n/format.ts";
import { faultsOf, leaves } from "../i18n/check.ts";
import { argumentsOf, format } from "../i18n/icu.ts";
import { languagesOf } from "../i18n/meta.ts";
import { DICTIONARIES, en } from "../i18n/messages/index.ts";
import { translator } from "../i18n/t.ts";
import { HINT } from "../i18n/words-hint.ts";
import { MARKET_REFUSALS } from "../engine/allow.ts";
import { languageDoorOf, STATIC_PAGES } from "../lib/route.ts";
import { expectedFiles, localizedSource, PAGE_FILES, ROUTE_FILES } from "../scripts/locales.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// ---------- the message format ----------

test("ICU: values, the language's own plural forms with #, exact cases first, select by word", () => {
  const days = "{n, plural, =0 {today} one {# day} other {# days}}";
  assert.equal(format(days, { n: 0 }, "en-US"), "today");
  assert.equal(format(days, { n: 1 }, "en-US"), "1 day");
  assert.equal(format(days, { n: 1200 }, "en-US"), "1,200 days");
  const uk = "{n, plural, one {# день} few {# дні} many {# днів} other {# дня}}";
  assert.deepEqual([1, 2, 5, 21, 22, 25, 1.5].map((n) => format(uk, { n }, "uk-UA")), ["1 день", "2 дні", "5 днів", "21 день", "22 дні", "25 днів", "1,5 дня"]);
  assert.equal(format("{side, select, long {Long} short {Short} other {—}}", { side: "short" }, "en-US"), "Short");
  assert.equal(format("{side, select, long {Long} other {—}}", { side: "x" }, "en-US"), "—");
  assert.equal(format("Paid {amount} to {who}", { amount: "$5", who: "you" }, "en-US"), "Paid $5 to you");
  assert.equal(format("It’s 'quoted' — no braces", undefined, "en-US"), "It’s 'quoted' — no braces");
  assert.equal(format("{n, plural, one {# kalan} other {# kalan}}", { n: 1234 }, "tr-TR"), "1.234 kalan");
  assert.throws(() => format("{n}", {}, "en-US"), /no value/);
  assert.throws(() => format("{n, plural, one {x}}", { n: 1 }, "en-US"), /other/);
  assert.deepEqual(argumentsOf("{a} and {n, plural, one {# {b}} other {#}}"), ["a", "b", "n"]);
});

test("formats in the reader's language: separators, money, compact and dates by Intl", () => {
  assert.equal(formatOf("en").usd(1234.5), "$1,234.50");
  assert.equal(formatOf("en").percent(0.025), "2.5%");
  assert.equal(formatOf("en").date("2026-11-02T12:00:00Z", { month: "short", day: "numeric" }), "Nov 2");
  assert.equal(formatOf("uk").number(1234.5).replace(/\s/g, " "), "1 234,5");
  assert.equal(formatOf("tr").percent(0.025), "%2,5");
  assert.equal(formatOf("ru").percent(0.0002), "0,02%");
  assert.equal(formatOf("uk").usd(-1234.5).replace(/\s/g, " "), "-$1 234,50");
  assert.equal(formatOf("ru").usd(10, { maximumFractionDigits: 0 }), "$10");
  assert.equal(formatOf("uk").usd(1013, { signDisplay: "exceptZero", maximumFractionDigits: 0 }).replace(/\s/g, " "), "+$1 013", "a plus sign in front of the dollar too");
  assert.equal(formatOf("pt").usd(1234.5), "$1.234,50");
  assert.equal(formatOf("zh").usd(10000), "$10,000.00", "never US$");
  assert.match(formatOf("zh").date("2026-11-02T12:00:00Z", { month: "long", day: "numeric" }), /^11月2日$/);
});

// ---------- the addresses ----------

test("English at the root, every other language under its prefix; a switch keeps the page, its query and its place", () => {
  assert.equal(DEFAULT_LOCALE, "en");
  assert.equal(localePath("en", "/trade?market=BTC"), "/trade?market=BTC");
  assert.equal(localePath("uk", "/"), "/uk");
  assert.equal(localePath("uk", "/?home"), "/uk?home");
  assert.equal(localePath("uk", "/trade?market=BTC#book"), "/uk/trade?market=BTC#book");
  assert.equal(localePath("ko", "https://x.com/rxn_gg"), "https://x.com/rxn_gg", "another site's address stays as it is");
  assert.deepEqual(splitLocale("/uk/trade"), { locale: "uk", path: "/trade" });
  assert.deepEqual(splitLocale("/uk"), { locale: "uk", path: "/" });
  assert.deepEqual(splitLocale("/trade"), { locale: "en", path: "/trade" });
  assert.deepEqual(splitLocale("/en/trade"), { locale: "en", path: "/en/trade" }, "English has no prefix of its own");
  assert.deepEqual(splitLocale("/ukx"), { locale: "en", path: "/ukx" });
  assert.equal(switchPath("/uk/trade?market=ETH#x", "es"), "/es/trade?market=ETH#x");
  assert.equal(switchPath("/es/docs", "en"), "/docs");
  assert.equal(switchPath("/", "zh"), "/zh");
  assert.equal(switchPath("/ko", "en"), "/");
});

test("twelve languages, each with its own tag, preview locale and Intl locale; the suggestion in each one's own words", () => {
  assert.deepEqual([...LOCALES], ["en", "uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]);
  assert.equal(LOCALE_INFO.zh.tag, "zh-Hans");
  assert.equal(LOCALE_INFO.pt.tag, "pt-BR");
  for (const locale of LOCALES) {
    const info = LOCALE_INFO[locale];
    assert.match(info.og, /^[a-z]{2}_[A-Z]{2}$/, locale);
    assert.doesNotThrow(() => new Intl.NumberFormat(info.intl), locale);
    assert.ok(HINT[locale].line && HINT[locale].go && HINT[locale].close, locale);
  }
  assert.equal(LIVE_LOCALES[0], "en");
  assert.deepEqual(PREFIXED_LOCALES, LIVE_LOCALES.filter((l) => l !== "en"));
});

test("the browser's language is only suggested, and only one the site speaks; Traditional Chinese is not offered Simplified", () => {
  assert.equal(suggestedLocale(["en-GB", "uk"]), "en");
  assert.equal(suggestedLocale(["fr-FR"]), "fr");
  assert.equal(suggestedLocale(["de-DE"]), null);
  // The hint: only on an English page every language has, not the terminal, only before a choice — never a
  // page already in a language suggesting another.
  assert.equal(hintOn("en", "/", ["uk-UA"], null), "uk");
  assert.equal(hintOn("en", "/docs", ["zh-CN"], null), "zh");
  assert.equal(hintOn("zh", "/", ["uk-UA"], null), null, "a Chinese page never offers Ukrainian");
  assert.equal(hintOn("tr", "/docs", ["uk"], null), null);
  assert.equal(hintOn("en", "/trade", ["uk"], null), null, "the terminal keeps its order buttons clear");
  // The professional desk: every language has it, so the language menu opens it in the one chosen — the menu
  // used to keep /desk in English — and no strip is laid over its windows.
  for (const page of ["/desk", "/desk/popout"]) {
    assert.ok(LOCALIZED_PAGES.includes(page) && isLocalizedPath(page), page);
    assert.equal(hintOn("en", page, ["uk"], null), null, `${page}: a desk that fills the screen takes no strip`);
  }
  assert.match(read("lib/bar/script.ts"), /N=\$\{JSON\.stringify\(NO_HINT_PAGES\)\}/, "the bar's script keeps the strip's place by the same list");
  assert.match(read("lib/bar/script.ts"), /N\.indexOf\(p\)>=0/);
  assert.equal(hintOn("en", "/", ["uk"], "en"), null, "a dismiss is a choice");
  assert.equal(hintOn("en", "/", ["uk"], "ko"), null);
  assert.equal(hintOn("en", "/", ["en-GB", "uk"], null), null, "a reader of English is not offered another");
  assert.equal(hintOn("en", "/", ["fr-FR"], null), "fr");
  assert.equal(hintOn("en", "/", ["de-DE"], null), null);
  assert.equal(hintOn("en", "/desktop", ["uk"], null), null, "a page English only");
  for (const locale of LOCALES) {
    const asked = suggestedLocale([locale === "zh" ? "zh-CN" : `${locale}-XX`]);
    assert.equal(asked, LOCALE_INFO[locale].live ? locale : null, locale);
  }
  assert.equal(suggestedLocale(["zh-TW"]), null);
  assert.equal(suggestedLocale(["zh-Hant-HK"]), null);
});

test("only a person's own choice moves them, only on a page every language has, and never the crawler", () => {
  assert.equal(languageDoorOf("/trade", undefined), null);
  assert.equal(languageDoorOf("/trade", "en"), null);
  assert.equal(languageDoorOf("/trade", "xx"), null);
  for (const locale of LOCALES.filter((l) => l !== "en")) {
    const live = LOCALE_INFO[locale].live;
    assert.equal(languageDoorOf("/trade?market=BTC", locale), live ? `/${locale}/trade?market=BTC` : null, locale);
    assert.equal(languageDoorOf("/", locale), live ? `/${locale}` : null, locale);
    assert.equal(languageDoorOf("/news", locale), live ? `/${locale}/news` : null, "the blog is in every language");
    assert.equal(languageDoorOf("/news/a-story", locale), live ? `/${locale}/news/a-story` : null, locale);
    assert.equal(languageDoorOf("/news/a-story/image.png", locale), null, "a picture has one address");
    assert.equal(languageDoorOf("/news/rss.xml", locale), null, "so does the feed");
    assert.equal(languageDoorOf("/desktop", locale), null, "a page not yet in every language stays");
    assert.equal(languageDoorOf("/markets/btc", locale), live ? `/${locale}/markets/btc` : null, locale);
    assert.equal(languageDoorOf("/dex/xyz", locale), live ? `/${locale}/dex/xyz` : null, locale);
    assert.equal(languageDoorOf(`/${locale}/trade`, locale), null, "an address that names its language stays");
  }
  const mw = read("middleware.ts");
  assert.equal(LOCALE_COOKIE, "rxn_locale");
  for (const page of ["/", "/dex/:dex", "/docs", "/points", "/leaderboard", "/apps", "/markets", "/markets/:market", "/news", "/news/:slug", "/news/category/:category", "/news/authors/:author"]) assert.ok(mw.includes(`{ source: '${page}', has: [{ type: 'cookie', key: '${LOCALE_COOKIE}' }] }`), page);
  assert.ok(mw.includes("if (/^\\/markets(?:\\/|$)/.test(request.nextUrl.pathname)) return NextResponse.next();"), "the markets' own policy, never the nonce's");
  assert.match(mw, /'private, no-store'/, "the move is never kept by the CDN for someone else");
  // A page built once in a live language passes the middleware by, like its English one; anything else under it — and
  // every address of a language not yet live, a 404 — takes the request's nonce.
  const general = new RegExp(`^${mw.match(/source: '([^']+)'/)[1]}$`);
  for (const locale of LOCALES.filter((l) => l !== "en")) {
    const live = PREFIXED_LOCALES.includes(locale);
    for (const page of ["/", "/docs", "/points", "/leaderboard", "/apps"]) assert.equal(general.test(localePath(locale, page)), !live, localePath(locale, page));
    for (const page of ["/trade", "/referrals", "/portfolio", "/docs/x", "/nope"]) assert.equal(general.test(localePath(locale, page)), true, localePath(locale, page));
    for (const page of ["/dex/xyz", "/markets", "/markets/xyz-nvda", "/news", "/news/a-story", "/news/category/crypto", "/news/authors/rxn-data-desk"]) assert.equal(general.test(localePath(locale, page)), !live, localePath(locale, page));
    for (const page of ["/news/a-story/image.png", "/news/a/b", "/news/rss.xml"]) assert.equal(general.test(localePath(locale, page)), true, localePath(locale, page));
  }
  for (const page of STATIC_PAGES) assert.equal(general.test(page), false, page);
});

test("each page's preview picture keeps its address, its words for those who can't see it in the page's language", () => {
  const dirs = { home: "", trade: "trade/", docs: "docs/", points: "points/", leaderboard: "leaderboard/", referrals: "referrals/", portfolio: "portfolio/", apps: "apps/" };
  for (const [page, dir] of Object.entries(dirs)) {
    for (const name of ["opengraph-image", "twitter-image"]) assert.equal(read(`app/${dir}${name}.alt.txt`), en.meta[page].alt, `${page} ${name}`);
  }
});

test("each page names itself in every live language and x-default; the sitemap lists each language's address", () => {
  const languages = languagesOf("/trade");
  assert.equal(languages["x-default"], "/trade");
  for (const locale of LIVE_LOCALES) assert.equal(languages[LOCALE_INFO[locale].tag], localePath(locale, "/trade"));
  assert.equal(Object.keys(languages).length, LIVE_LOCALES.length + 1);
  assert.match(read("app/sitemap.ts"), /\.flatMap\(entries\)/);
  for (const page of LOCALIZED_PAGES) {
    const dir = page === "/" ? "" : `${page.slice(1)}/`;
    assert.ok(PAGE_FILES.includes(`${dir}page.tsx`) || ROUTE_FILES.includes(`${dir}route.ts`), page);
  }
  assert.ok(isLocalizedPath("/markets/xyz-nvda") && isLocalizedPath("/markets") && !isLocalizedPath("/markets/xyz-nvda/og.png"));
  // A HIP-3 venue's page: its own address in every language, nothing deeper.
  assert.ok(isLocalizedPath("/dex/xyz") && !isLocalizedPath("/dex") && !isLocalizedPath("/dex/xyz/x") && !isLocalizedPath("/dex/XYZ"));
  assert.ok(ROUTE_FILES.includes("dex/[dex]/route.ts"));
  // The blog: its pages, never its pictures, feeds or sitemap.
  for (const page of ["/news", "/news/a-story", "/news/category/crypto", "/news/authors/rxn-data-desk", "/news/how-we-work", "/news/methodology"]) assert.ok(isLocalizedPath(page), page);
  for (const page of ["/news/a-story/image.png", "/news/rss.xml", "/news/sitemap.xml", "/news/latest.json", "/news/cards/x.png", "/newsx"]) assert.ok(!isLocalizedPath(page), page);
  for (const file of ["news/route.ts", "news/[slug]/route.ts", "news/category/[category]/route.ts", "news/authors/[author]/route.ts", "news/how-we-work/route.ts", "news/methodology/route.ts"]) assert.ok(ROUTE_FILES.includes(file), file);
});

test("<html lang> is the page's language; a language's pages hand its dictionary to the browser", () => {
  const root = read("components/Root.tsx");
  assert.match(root, /<html lang=\{LOCALE_INFO\[locale\]\.tag\}/);
  /* Every page's words at the root, a section's beside them (`Words`), all from the build's one dictionary. */
  assert.match(root, /<I18nProvider locale=\{locale\} messages=\{wordsOf\(siteMessages\(locale\), ROOT_WORDS\)\}>/);
  assert.match(root, /browserMessages\(locale, HL\.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT\)/);
  assert.match(read("app/(site)/layout.tsx"), /<Root locale="en">/);
  for (const locale of PREFIXED_LOCALES) assert.ok(read(`app/${locale}/layout.tsx`).includes(`<Root locale="${locale}">`), locale);
  assert.doesNotMatch(read("app/(site)/layout.tsx"), /headers\(\)|cookies\(\)/, "a page built once reads no request");
});

test("each language served has the English pages, copied in its words; nothing else, and no language not served", () => {
  // The rewards are in shadow, and the open copy of the code does not carry their page: there it is not compared.
  const shadow = (path) => /(^|\/)rewards\//.test(path) && !existsSync(new URL("../app/(site)/rewards/page.tsx", import.meta.url));
  const expected = expectedFiles((path) => (shadow(path) ? "" : read(`app/${path}`)));
  assert.equal(expected.size, (PAGE_FILES.length + ROUTE_FILES.length) * PREFIXED_LOCALES.length);
  for (const [path, text] of expected) {
    if (shadow(path)) continue;
    assert.ok(existsSync(new URL(`../app/${path}`, import.meta.url)), `app/${path} missing: run node scripts/locales.mjs`);
    assert.equal(read(`app/${path}`), text, `app/${path} out of step: run node scripts/locales.mjs`);
    assert.doesNotMatch(text, /['"]en['"]/, path);
  }
  for (const locale of LOCALES.filter((l) => !PREFIXED_LOCALES.includes(l))) assert.ok(!existsSync(new URL(`../app/${locale}`, import.meta.url)), locale);
  assert.equal(localizedSource("x('en'); <Root locale=\"en\">; 'enter'", "layout.tsx", "ko").split(String.fromCharCode(10))[1], "x('ko'); <Root locale=\"ko\">; 'enter'");
});

// ---------- the dictionaries ----------

test("t(): the language's words with values in, English's words for a key a language lacks on the server, the key in the browser", () => {
  const t = translator("en", en, "common", en);
  assert.equal(t("notFound.heading"), "Page not found");
  const partial = { ...en, common: { notFound: {} } };
  assert.equal(translator("uk", partial, "common", en)("notFound.heading"), "Page not found");
  assert.equal(translator("uk", partial, "common")("notFound.heading"), "common.notFound.heading");
});

test("every live language is whole: each key of English, the same values and marked parts, its own plural forms, no English left but names", () => {
  for (const value of Object.values(leaves(en))) assert.doesNotThrow(() => argumentsOf(value), value);
  for (const locale of LIVE_LOCALES) {
    if (locale === "en") continue;
    assert.ok(DICTIONARIES[locale], `${locale} is live with no dictionary`);
    assert.deepEqual(faultsOf(locale, DICTIONARIES[locale], en), [], locale);
  }
  // The check itself: it sees a missing key, a stray plural form, English left behind and an English word in Cyrillic.
  const english = { a: { b: "Open the terminal", n: "{n, plural, one {# day} other {# days}}" } };
  assert.deepEqual(faultsOf("uk", { a: { b: "Open the terminal", n: "{n, plural, one {# день} other {# днів}}" } }, english), ["a.b: left in English «Open the terminal»", "a.b: English word «Open» in «Open the terminal»", "a.n: plural lacks few, many"]);
  assert.deepEqual(faultsOf("zh", { a: { n: "{n, plural, one {#天} other {#天}}" } }, english), ["a.b: missing", "a.n: plural forms one are not zh's (other)"]);
  assert.deepEqual(faultsOf("ru", { a: { b: "Открыть терминал", n: "{n, plural, one {# день} few {# дня} many {# дней} other {# дня}}" } }, english), []);
  assert.deepEqual(faultsOf("ru", { a: { b: "Открыть <b>terminal</b>", n: "{count, plural, one {# день} few {# дня} many {# дней} other {# дня}}" } }, english), ["a.b: marks <b>, English <>", "a.b: English word «terminal» in «Открыть <b>terminal</b>»", "a.n: asks for {count}, English for {n}"]);
  // A path a person types is not English left behind; a word beside it still is.
  assert.deepEqual(faultsOf("uk", { a: { b: "Ключ лежить у файлі ~/.rxn/agent-key." } }, { a: { b: "The key stays in ~/.rxn/agent-key." } }), []);
  assert.deepEqual(faultsOf("uk", { a: { b: "Ключ у ~/.rxn/agent-key, open it." } }, { a: { b: "The key is in ~/.rxn/agent-key, open it." } }), ["a.b: English word «open» in «Ключ у ~/.rxn/agent-key, open it.»"]);
});

// ---------- the autopilot's page after its first live run ----------

test("the autopilot's words: every reason of the bots' market list has its own in every language, with what the market holds and what the list asks; «Stop all» counts in the language's own plural and says nothing of a zero", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].pilot;
    const intl = LOCALE_INFO[locale].intl;
    const say = (code) => format(words.offList, { code, coin: "ETH", have: "$1.2M", need: "$5M" }, intl);
    const fallback = say("NAME");
    assert.equal(say("ANY"), fallback, `${locale}: a name that is no market reads as the rest`);
    const said = new Set([fallback]);
    for (const code of [...MARKET_REFUSALS.filter((c) => c !== "NAME" && c !== "ANY"), "UNREAD"]) {
      assert.notEqual(say(code), fallback, `${locale}: ${code} has no words of its own`);
      said.add(say(code));
    }
    assert.equal(said.size, 10, `${locale}: each reason reads differently`);
    for (const code of ["OPEN_INTEREST", "VOLUME", "DEPTH"]) for (const part of ["ETH", "$1.2M", "$5M"]) assert.ok(say(code).includes(part), `${locale}: ${code} without ${part}`);
    /* The live run of 10.11: nothing to cancel, one position closed, no stop left — no «0» anywhere, one «1». */
    const live = format(words.stopDone, { cancelled: 0, kept: 0, closed: 1 }, intl);
    assert.ok(!live.includes("0") && live.includes("1"), `${locale}: ${live}`);
    assert.ok(!/\s\s|\s$/.test(live), `${locale}: stray space in «${live}»`);
    const kept = format(words.stopDone, { cancelled: 3, kept: 2, closed: 0 }, intl);
    assert.ok(kept.includes("3") && kept.includes("2") && !kept.includes("0"), `${locale}: ${kept}`);
    assert.ok(!/\s\s|\s$/.test(kept), `${locale}: stray space in «${kept}»`);
    assert.notEqual(format(words.marketsListed, { n: 0 }, intl), format(words.marketsListed, { n: 37 }, intl));
    assert.ok(format(words.marketsListed, { n: 37 }, intl).includes("37") && !format(words.marketsListed, { n: 0 }, intl).includes("0"), locale);
  }
  const en1 = (values) => format(en.pilot.stopDone, values, "en-US");
  assert.equal(en1({ cancelled: 0, kept: 0, closed: 1 }), "Stopped. 1 position closed. No bot orders or stops are left on Hyperliquid.");
  assert.equal(en1({ cancelled: 1, kept: 1, closed: 0 }), "Stopped. 1 order cancelled. 1 stop stays on Hyperliquid with its position.");
  assert.equal(en1({ cancelled: 2, kept: 2, closed: 2 }), "Stopped. 2 orders cancelled. 2 positions closed. 2 stops stay on Hyperliquid with their positions.");
  const uk = (values) => format(DICTIONARIES.uk.pilot.stopDone, values, "uk-UA");
  assert.equal(uk({ cancelled: 0, kept: 0, closed: 1 }), "Зупинено. Закрито 1 позицію. Ордерів і стопів ботів на Hyperliquid не лишилось.");
  assert.equal(uk({ cancelled: 5, kept: 2, closed: 0 }), "Зупинено. Скасовано 5 ордерів. На Hyperliquid лишилось 2 стопи: вони бережуть свої позиції.");
  assert.equal(format(en.pilot.offList, { code: "OPEN_INTEREST", coin: "ETH", have: "$1.2M", need: "$5M" }, "en-US"), "ETH is too small for bots: $1.2M in open positions, they need $5M.");
  assert.doesNotMatch(format(en.pilot.offList, { code: "OPEN_INTEREST", coin: "ETH", have: "$1.2M", need: "$5M" }, "en-US"), /limits refuse/);
});

test("the autopilot's words for a close Hyperliquid refused: a short plate — the markets by name, each reason in one line of its own, two buttons — in every language; the line of success unchanged", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].pilot;
    const intl = LOCALE_INFO[locale].intl;
    assert.ok(format(words.stopUnclosed, { coins: "ETH, BTC" }, intl).includes("ETH, BTC"), locale);
    assert.ok(format(words.stopUnclosed, { coins: "ETH" }, intl).length <= 40, `${locale}: a title, not a sentence`);
    const reasons = new Set(["ORACLE", "BOOK", "UNREAD", "VENUE"].map((why) => format(words.stopUnclosedWhy, { why }, intl)));
    assert.equal(reasons.size, 4, `${locale}: each reason reads differently`);
    for (const text of reasons) assert.ok(text.length <= 110 && !/\s\s|\s$/.test(text), `${locale}: one line — «${text}»`);
    assert.ok(words.stopRetry.length <= 24, `${locale}: a button`);
    assert.ok(format(words.stopUnclosedOpen, { coin: "ETH" }, intl).includes("ETH"), locale);
    const long = format(words.stillOpen, { side: "long", size: "0.0061", coin: "ETH" }, intl);
    const short = format(words.stillOpen, { side: "short", size: "0.0061", coin: "ETH" }, intl);
    assert.ok(long.includes("0.0061") && long.includes("ETH") && long !== short && long.length <= 48, `${locale}: a chip — «${long}»`);
  }
  assert.equal(format(en.pilot.stopUnclosed, { coins: "ETH" }, "en-US"), "Still open: ETH");
  assert.equal(format(en.pilot.stopUnclosedWhy, { why: "ORACLE" }, "en-US"), "Hyperliquid refused the close: the price is too far from its oracle.");
  assert.equal(format(DICTIONARIES.uk.pilot.stopUnclosedWhy, { why: "ORACLE" }, "uk-UA"), "Hyperliquid відмовила в закритті: ціна надто далека від оракула.");
  assert.equal(format(en.pilot.stillOpen, { side: "long", size: "0.0061", coin: "ETH" }, "en-US"), "Position open · Long 0.0061 ETH");
  /* The line of success says what it said: the live run's own words. */
  assert.equal(format(en.pilot.stopDone, { cancelled: 0, kept: 2, closed: 0 }, "en-US"), "Stopped. 2 stops stay on Hyperliquid with their positions.");
});

test("in a tab: real money from a tab has its own words in every language — not the bot choice's «Runs in the RXN desktop app»", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].pilot;
    assert.ok(words.liveDesktop && words.liveDesktop !== words.hostDesktop, locale);
    assert.ok(words.liveDesktop.includes("RXN") && words.liveDesktop.length <= 48, `${locale}: «${words.liveDesktop}»`);
  }
  assert.equal(en.pilot.liveDesktop, "Go live in the RXN desktop app");
});
