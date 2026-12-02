import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import en from "../i18n/messages/en/index.ts";
import { formatOf } from "../i18n/format.ts";
import { translator } from "../i18n/t.ts";
import { ALGO_SHOT, algoShotSrc, BOOK_SHOT, bookShotSrc, CALC_SIZE, CALC_SIZES, clockAt, DESK, DESK_SHOT, deskShotSrc, FAQ, FEE_PERCENT, FEE_TENTHS, FEES, feeTenthsOf, labelOf, marketCounts, MIDNIGHTS, MOMENTS, placeOf, POSTER, POSTER_DESK_FROM, POSTER_PHONE_UPTO, posterOf, SCREEN, TABS, tabLines, WEEKEND_MINUTES } from "./landing.ts";

/** The landing's words in English: the dictionary is where the page reads them. */
const t = translator("en", en, "landing", en);

/** Every string of a dictionary. */
const leaves = (tree) => Object.values(tree).flatMap((v) => (typeof v === "string" ? [v] : leaves(v)));

/* The chart core (`@ryntra/core`) is installed with the app where the tree has it; a tree without it skips what reads it. */
const NO_CORE = existsSync(new URL("../node_modules/@ryntra/core/package.json", import.meta.url)) ? false : "reads the chart core (@ryntra/core), which is not in this tree";

test("the weekend runs 65½ hours from Friday's close to Monday's bell in New York, through five moments in order", () => {
  assert.equal(WEEKEND_MINUTES, 3930);
  assert.deepEqual(clockAt(0), { day: "fri", time: "16:00" });
  assert.deepEqual(clockAt(WEEKEND_MINUTES), { day: "mon", time: "09:30" });
  assert.deepEqual(clockAt(-5), clockAt(0));
  assert.deepEqual(clockAt(WEEKEND_MINUTES + 99), clockAt(WEEKEND_MINUTES));
  assert.deepEqual(MOMENTS.map((m) => m.key), ["closed", "scalp", "guard", "practice", "bell"]);
  const when = MOMENTS.map((m) => clockAt(m.minute)).map(({ day, time }) => t("clock.when", { day: t("clock.dayShort", { day }), time }));
  assert.deepEqual(when, ["Fri 16:00", "Sat 03:00", "Sun 14:00", "Sun 21:00", "Mon 09:30"]);
  for (let i = 1; i < MOMENTS.length; i += 1) assert.ok(MOMENTS[i].minute > MOMENTS[i - 1].minute, "in order on the line");
  assert.equal(placeOf(0), 0);
  assert.equal(placeOf(WEEKEND_MINUTES), 1);
  // Midnights on the line: Saturday 8 hours in, then a day each.
  assert.deepEqual(MIDNIGHTS.map(([d]) => d), ["sat", "sun", "mon"]);
  assert.ok(Math.abs(MIDNIGHTS[0][1] - (8 * 60) / WEEKEND_MINUTES) < 1e-9);
  for (const m of MOMENTS) assert.ok(t(`moments.${m.key}.tag`) && t(`moments.${m.key}.title`) && t(`moments.${m.key}.line`), m.key);
});

test("practice is said for what it is: Hyperliquid's own perps, never stocks before the bell", () => {
  // Practice runs on the venue's own perps only (lib/practice/rules.ts): the weekend's practice moment says so.
  assert.match(t("moments.practice.line"), /Hyperliquid's own perps/);
  assert.doesNotMatch(t("moments.practice.line") + t("moments.practice.title"), /open|stock|same limits/i);
  assert.match(t("practice.line", { balance: "$10,000" }), /Hyperliquid's own perps/);
  assert.match(t("practice.figures.replay"), /^top /, "60× is the fastest replay, not the only one");
});

test("the screener's counts add up: stocks, crypto and the rest are every market", () => {
  const g = (cls) => ({ lead: { cls } });
  const groups = [g("stocks"), g("stocks"), g("crypto"), g("indices"), g("fx"), g("rates"), g(null), g("preipo"), g("commodities")];
  const [all, stocks, crypto, other] = marketCounts(groups);
  assert.deepEqual([all, stocks, crypto, other], [9, 2, 1, 6]);
  assert.equal(stocks + crypto + other, all);
  assert.deepEqual(marketCounts([]), [0, 0, 0, 0]);
  assert.deepEqual(TABS, ["all", "crypto", "stocks", "indices", "commodities", "fx"]);
  for (const tab of TABS) assert.ok(t(`screener.tabs.${tab}`), tab);
});

test("the landing's Stocks: each line at a share's price, never a pre-IPO contract in its venue's own unit", () => {
  // Anthropic on 21.11 as the terminal groups it: EntropyIO's contract the busiest, its venues ordered in the line's own unit.
  const row = (coin, cls, price, volume, preipo = false) => ({ coin, cls, price, volume, preipo });
  const io = row("io:ANTH", "stocks", 1540, 26e6, true);
  const groups = [
    { lead: io, venues: [row("xyz:ANT", "stocks", 87.1, 9e6), row("para:ANTH", "stocks", 86.9, 4e4), io] },
    { lead: row("xyz:NVDA", "stocks", 204, 1e8), venues: [row("xyz:NVDA", "stocks", 204, 1e8)] },
    // Cerebras: listed, but only EntropyIO's contract stands here — no share's price to show.
    { lead: row("io:CRBS", "stocks", 300, 5e6, true), venues: [row("io:CRBS", "stocks", 300, 5e6, true)] },
    { lead: row("io:OAI", "preipo", 902, 3e6, true), venues: [row("io:OAI", "preipo", 902, 3e6, true)] },
  ];
  assert.deepEqual(tabLines(groups, "stocks", 8).map((r) => [r.coin, r.price]), [["xyz:NVDA", 204], ["xyz:ANT", 87.1]]);
  assert.deepEqual(tabLines(groups, "stocks", 1).map((r) => r.coin), ["xyz:NVDA"]);
  assert.deepEqual(tabLines(groups, "preipo", 8).map((r) => r.coin), ["io:OAI"], "a pre-IPO line keeps its own contract");
});

test("the screener and the ticker open with one market of each kind, by the venue's coins, each with a name a person reads", () => {
  const coins = SCREEN.map(([c]) => c);
  assert.equal(new Set(coins).size, coins.length, "no market twice");
  for (const [c, name] of SCREEN) {
    assert.match(c, /^(?:[a-z]+:)?[A-Z0-9]+$/, c);
    assert.ok(name.length > 1, c);
  }
  assert.equal(labelOf("xyz:NVDA"), "NVDA");
  assert.equal(labelOf("xyz:CL", "WTI OIL"), "WTI OIL");
  assert.equal(labelOf("BTC"), "BTC");
});

test("the calculator says the engine's fee: a chase or a scale in growth mode pays the growth rate", () => {
  assert.equal(feeTenthsOf("standard", false), FEE_TENTHS.standard);
  assert.equal(feeTenthsOf("growth", true), FEE_TENTHS.growth);
  assert.equal(feeTenthsOf("algo", false), FEE_TENTHS.algo);
  assert.equal(feeTenthsOf("algo", true), FEE_TENTHS.growth, "never above the market's own rate");
  assert.equal(feeTenthsOf("postOnly", true), 0);
  assert.ok(CALC_SIZES.includes(CALC_SIZE));
  // $10,000 on a standard market: $2.00, as the mockup says.
  assert.equal((CALC_SIZE * feeTenthsOf("standard", false)) / 100_000, 2);
  assert.ok(DESK.risks.includes(DESK.risk));
});

test("the words keep the wording rules: no promise of profit, no forbidden word, leverage nowhere, no count written by hand", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../components/landing/Landing.tsx", import.meta.url), "utf8");
  // What a person reads: the dictionary's words (a placeholder's name is not one) and the page's own.
  const words = [...leaves(en.landing).map((s) => s.replace(/\{\w+/g, "{")), page].join(" ");
  const never = [/guarantee/i, /\b100x\b/i, /degen/i, /passive income/i, /risk[- ]free/i, /no[- ]loss/i, /free money/i, /airdrop/i, /\bprofit/i, /leverage/i, /partner(?:ed|ship)?\s+(?:of|with)\b|official partner/i];
  for (const bad of [...never, /\bsoon\b(?![^]*Trading opens soon)/]) {
    assert.doesNotMatch(words.replace(/Trading opens soon/g, ""), bad, String(bad));
  }
  // «Soon» is said of one thing only: trading while the site is paused. The page promises nothing the site has not
  // opened: no season, no points, no board to climb, no cup, no league, no prize draw — in any language.
  assert.doesNotMatch(words, /\bseason\b|\bpoints?\b|climb|\bcup\b|\bleagues?\b|giveaway|\bprizes?\b/i);
  const { DICTIONARIES } = await import("../i18n/messages/index.ts");
  for (const [locale, m] of Object.entries(DICTIONARIES)) {
    const all = leaves(m.landing).join(" ");
    assert.doesNotMatch(all, /\{(?:n|weeks|start|week)\b[^}]*\}[^{]*(?:Season|Сезон|Temporada|Saison|Sezon|Musim|Mùa|赛季|シーズン|시즌)/u, locale);
    assert.doesNotMatch(all, /Season|Сезон|Temporada|Saison|Sezon\b|Musim|Mùa|赛季|シーズン|시즌|Кубок|Cup\b/u, `${locale}: no season and no cup on the home page`);
  }
  // The count of markets is read from the feed, never written into the page.
  assert.doesNotMatch(page, /\b3\d\d\b markets/);
  assert.equal(FAQ.length, 8);
  for (const key of FAQ) assert.ok(en.landing.faq[key].q && en.landing.faq[key].a, key);
  // The FAQ's price is the fees' own list, figure by figure.
  const f = formatOf("en");
  const fee = Object.fromEntries(FEES.map(([share, key]) => [key, f.percent(share, FEE_PERCENT)]));
  assert.match(t("faq.cost.a", fee), /: 0\.02% on crypto and standard markets, 0\.005% on markets in growth mode, most stocks among them, 0\.01% on post-only orders of a chase or a scale, 0% on post-only limit orders you place\./);
  for (const [, key] of FEES) assert.ok(t("faq.cost.a", fee).includes(` on ${t(`fees.what.${key}`)}`), key);
});

test("the landing stands under RXN's one bar, and the site's footer", async () => {
  const { readFileSync } = await import("node:fs");
  const landing = readFileSync(new URL("../components/landing/Landing.tsx", import.meta.url), "utf8");
  assert.match(landing, /<SiteHeader here=\{null\} \/>/);
  assert.doesNotMatch(landing, /NAV\.map\(|<header /, "no header of its own");
  assert.match(landing, /<SiteFooter locale=\{locale\} \/>/, "the footer in the page's language");
  // Each in the page's language: `to(path)` is the path itself in English.
  for (const href of ["href={to('/referrals')}", "href={to(AGENTS_PATH)}"]) assert.ok(landing.includes(href), href);
  // The programme by its name only: never a partnership with anyone; two sentences, a line each; its share in
  // the page's own percent (Turkish writes %25).
  assert.equal(en.landing.partners.title, "Bring traders.\nEarn {share} of the fee.");
  assert.ok(landing.includes("t('partners.title', { share: f.percent(PARTNER.shareBps / 10_000) })"), "the share in the page's own percent");
  // Every rule's figure from the code that decides it, never by hand — the partners' term by the rules the deployment counts by.
  for (const from of ["GUARD_FACTS.way", "KEY_DAYS.choices", "AGENTS.readTools", "AGENTS.maxDays", "AGENT.creatorShareBps", "AGENT.rankMinTrades", "termMonthsOf(process.env)", "PRACTICE_BALANCE"]) assert.ok(landing.includes(from), from);
});

test("the words that promise a trade follow the deployment's switch; the landing loads no terminal", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const landing = read("components/landing/Landing.tsx");
  assert.match(landing, /const trading = TRADING && switchOf\(NETWORK, process\.env\.RXN_PAUSED\) === 'open';/);
  assert.match(landing, /\{trading \? \(/);
  assert.match(landing, /data-paused=""[^>]*>\s*<p className=\{h\.eyebrow\}>\{t\('start\.paused'\)\}<\/p>/);
  assert.equal(en.landing.start.paused, "Trading opens soon");
  // Predictions only where the build opens the tab.
  assert.match(landing, /const predictions = predictionsOf\(process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS, trading\) !== 'off';/);
  assert.match(landing, /\{predictions && \(/);
  // The first paint carries none of the market's code: the live parts come from one chunk, in the browser only.
  for (const file of ["Landing.tsx", "frames.tsx", "slots.tsx", "Screen.tsx", "Session.tsx", "FeeCalc.tsx", "live.tsx"]) {
    const source = read(`components/landing/${file}`);
    assert.doesNotMatch(source, /Terminal\b(?!_PATH)|gsap|lenis/, file);
  }
  for (const file of ["Landing.tsx", "frames.tsx", "slots.tsx", "Screen.tsx"]) assert.doesNotMatch(read(`components/landing/${file}`), /lib\/market\/(feed|store)/, file);
  assert.match(read("components/landing/slots.tsx"), /dynamic\(\(\) => import\('\.\/live'\)\.then\(pick\), \{ ssr: false/);
});

test("coming back to the terminal, the wallet is read again before it is followed: another account or a site let go is never kept", async () => {
  const { readFileSync } = await import("node:fs");
  const store = readFileSync(new URL("./wallet/store.ts", import.meta.url), "utf8");
  assert.match(store, /if \(now\.status === 'connected' && now\.wallet\) \{\s*const at = epoch;\s*void take\(now\.wallet, false, at\)/);
  // An answer from before a let-go (Disconnect, the page's stop) changes nothing.
  assert.match(store, /if \(at !== epoch\) return false;/);
  assert.match(store, /return \(\) => \{\s*epoch \+= 1;/);
});

test("no dictionary carries a control character: Ukrainian's «3 a.m.» lost its 3 to two of them, and Hubot Sans drew them as GitHub's cat", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const root = new URL("../i18n/messages/", import.meta.url);
  for (const lang of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
    for (const file of readdirSync(new URL(`${lang}/`, root)).filter((f) => f.endsWith(".ts"))) {
      const text = readFileSync(new URL(`${lang}/${file}`, root), "utf8");
      // eslint-disable-next-line no-control-regex
      assert.doesNotMatch(text, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/, `${lang}/${file}`);
    }
  }
  const uk = (await import("../i18n/messages/uk/landing.ts")).default;
  // The hero says what the market word shows on the reader's day: no days off.
  assert.equal(uk.hero.title, "<line>{market} {when, select, sat {у суботу} sun {у неділю} other {цілодобово}}.</line> <line>Без вихідних.</line>");
  assert.equal(en.landing.hero.title, "<line>{market} {when, select, sat {on a Saturday} sun {on a Sunday} other {around the clock}}.</line> <line>No days off.</line>");
  assert.match(uk.moments.scalp.title, /о\u00a03\u00a0ночі/);
});

test("a heading is sized by its own words: its longest word fits its column, the hero's lines fit theirs whichever market word turns", async () => {
  const { emOf, faceOf, fitCqi, heroFitOf, longestEm, tie, unbreakable } = await import("./landing.ts");
  // The widths are the faces' own, measured in Chrome at 900: «EXCHANGE.» in Hubot Sans, «НЕДІЛЮ.» in Geist.
  assert.ok(Math.abs(emOf("EXCHANGE.", "hubot") - 6.455) < 0.01);
  assert.equal(longestEm("Every exchange.\nOne screener.", "hubot"), Math.max(emOf("EXCHANGE.", "hubot"), emOf("SCREENER.", "hubot")));
  assert.equal(faceOf("uk"), "geist");
  assert.equal(faceOf("ru"), "geist");
  assert.equal(faceOf("en"), "hubot");
  assert.equal(faceOf("vi"), "hubot");
  // A no-break space holds a phrase together; a Chinese heading (keep-all) breaks after its comma or stop, never inside a clause.
  assert.deepEqual(unbreakable("BTC о\u00a03\u00a0ночі."), ["BTC", "о\u00a03\u00a0ночі."]);
  assert.deepEqual(unbreakable("先用实时价格模拟交易，再冲排行榜。"), ["先用实时价格模拟交易，", "再冲排行榜。"]);
  // Ukrainian and Russian: no line ends on a one-letter word; no language opens a line with a dash; pre-IPO stays whole.
  assert.equal(tie("Потім — у рейтинг і в неділю", "uk"), "Потім\u00a0— у\u00a0рейтинг і\u00a0в\u00a0неділю");
  assert.equal(tie("crypto, pre-IPO — gold", "en"), "crypto, pre\u2011IPO\u00a0— gold");
  assert.equal(tie("actions US, pré-IPO, or", "fr"), "actions US, pré\u2011IPO, or");
  assert.equal(fitCqi(9.6), "10.00cqi");
  // The hero: a wide screen holds «S&P 500 on a Sunday.» on one line; a phone gives the word its own line where a space follows it.
  const MARK = "\u2063";
  const en = heroFitOf(`<line>${MARK} on a Sunday.</line> <line>BTC at 3 a.m.</line>`, MARK, ["NVDA", "Gold", "Tesla", "Oil", "S&P 500"], "hubot");
  assert.equal(en.stack, true);
  assert.ok(parseFloat(en.line) < parseFloat(en.word), "the whole line is wider than its longest word");
  const widestLine = emOf("S&P 500", "hubot") + 0.44 + emOf(" on a Sunday.", "hubot");
  assert.equal(en.line, fitCqi(widestLine));
  const ja = heroFitOf(`<line>${MARK}を、日曜日に。</line><line>BTCを、午前3時に。</line>`, MARK, ["NVDA", "ゴールド"], "hubot", "ja");
  assert.equal(ja.stack, false, "a particle follows the word: it stays in the line");
  // …and each line stays whole on a phone too.
  assert.equal(ja.word, ja.line);
  assert.equal(ja.rest, ja.line);
  // Chinese and Japanese never break where a letter meets a figure or Latin: «午前3時» holds; a word joiner has no width.
  assert.equal(tie("BTCを、午前3時に。", "ja"), "BTC\u2060を、午前\u20603\u2060時に。");
  assert.equal(emOf("午前\u20603", "hubot", "ja"), emOf("午前3", "hubot", "ja"));
  // A phone keeps «BTC о 3 ночі.» one line where a readable size holds it: the line, not its longest word, sets the size.
  const uk = heroFitOf(`<line>${MARK} в неділю.</line> <line>BTC о 3 ночі.</line>`, MARK, ["NVDA", "Золото", "Тесла", "Нафта", "S&P 500"], "geist", "uk");
  assert.equal(uk.stack, true);
  assert.equal(uk.rest, fitCqi(Math.max(emOf("S&P 500", "geist", "uk") + 0.44, emOf("в неділю.", "geist", "uk"), emOf("BTC о 3 ночі.", "geist", "uk"))));
  // Every heading of the page takes its size from its words.
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../components/landing/Landing.tsx", import.meta.url), "utf8");
  const h2s = page.match(/<h2 className=\{`\$\{h\.dsp\} \$\{h\.h2\}`\}[^>]*>/g) ?? [];
  assert.ok(h2s.length >= 9, String(h2s.length));
  for (const tag of h2s) assert.match(tag, /style=\{fit\(t\('/, tag);
  assert.match(page, /heroFitAllOf\(titles, MARK, words, face, locale\)/);
});

test("the hero is rxn.gg/trade as a visitor opens it: the terminal's own measures, words and chart, made smaller as one picture", { skip: NO_CORE }, async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { CHART_WORDS, SCREEN_SIZE, axisOf, candlesIn, intervalOf, niceStep, priceScale, ticksOf } = await import("./landing-screen.ts");
  const { screenWordsOf } = await import("./landing-screen-words.ts");
  const { messagesOf } = await import("../i18n/messages/index.ts");
  const { LOCALES } = await import("../i18n/config.ts");
  // The screen is drawn at the terminal's own size and scaled as a whole, by CSS alone: no figure moves when the column narrows.
  const css = read("components/landing/screen.module.css");
  assert.ok(css.includes(`.desk{--u:calc(100cqi / ${SCREEN_SIZE.desk.w})}`));
  assert.ok(css.includes(`.phone{--u:calc(100cqi / ${SCREEN_SIZE.phone.w})}`));
  assert.ok(css.includes(`.desk{height:calc(var(--u)*${SCREEN_SIZE.desk.h})`));
  assert.ok(css.includes(`.phone{height:calc(var(--u)*${SCREEN_SIZE.phone.h})`));
  // The desk's screen where the column is as wide as the terminal's desk (900 px, where it turns to the phone's page).
  assert.match(css, /@container \(min-width: 900px\)\{[^}]*\}\.deskWrap\{display:block\}\.phoneWrap\{display:none\}/);
  // Its chart as the chart core counts it: nine steps to a pane, 800 apart on three days of BTC; ten pixels a candle.
  assert.equal(niceStep(7160, 9), 800);
  assert.equal(niceStep(16600, 3), 8000);
  assert.deepEqual(ticksOf(75090, 77700, 800), [75200, 76000, 76800, 77600]);
  assert.equal(candlesIn(662), 62);
  assert.equal(candlesIn(290), 25);
  const scale = priceScale([{ h: 100, l: 90 }], 100);
  assert.ok(Math.abs(scale.y(100) - 14) < 1e-9 && Math.abs(scale.y(90) - 92) < 1e-9);
  assert.equal(intervalOf(1, "hour", CHART_WORDS.en, "en"), "1h");
  assert.equal(intervalOf(1, "hour", CHART_WORDS.uk, "uk"), "1 год");
  assert.equal(axisOf("uk") > axisOf("en"), true);
  // The chart core's own words, held to the core: it speaks Ukrainian and English.
  const core = await import("@ryntra/core/chart");
  for (const lang of ["en", "uk"]) {
    const words = core.chartWords(lang);
    assert.equal(CHART_WORDS[lang].live, words.states.live, lang);
    assert.deepEqual(CHART_WORDS[lang].ohlcv, words.ohlcv, lang);
    for (const unit of ["minute", "hour", "day"]) assert.equal(CHART_WORDS[lang].units[unit], words.units[unit], `${lang} ${unit}`);
    assert.equal(CHART_WORDS[lang].indicators, core.indicatorWords(lang).indicators, lang);
  }
  // Every other language shows its chart pack's words, as the terminal's chart says them (lib/chart/words/).
  const { chartBarOf } = await import("./landing-screen-words.ts");
  for (const locale of LOCALES) {
    const bar = chartBarOf(locale);
    if (locale === "en" || locale === "uk") assert.deepEqual(bar, CHART_WORDS[locale], locale);
    else {
      const pack = (await import(`./chart/words/${locale}.ts`)).default;
      assert.equal(bar.indicators, pack.indicators.indicators, locale);
      assert.equal(bar.live, pack.chart.states.live, locale);
      assert.deepEqual(bar.ohlcv, pack.chart.ohlcv, locale);
      assert.notEqual(bar.indicators, CHART_WORDS.en.indicators, locale);
    }
  }
  // Every word of the screen is the terminal's own key, found in every language; the ticket's too, read by the server —
  // in a build with the bar by sections and the new ticket and in one with neither.
  // Earn built but not listed: the bar a visitor sees has no Earn.
  const NEW = { routes: { predictions: true, bridge: true, groups: true, earn: true, rewards: true, season: false }, ticket2: true };
  const OLD = { routes: { predictions: true, bridge: true }, ticket2: false };
  const english = screenWordsOf("en", (ns) => translator("en", messagesOf("en"), ns), NEW);
  for (const locale of LOCALES) {
    for (const build of [NEW, OLD]) {
      const words = screenWordsOf(locale, (ns) => translator(locale, messagesOf(locale), ns), build);
      const flat = JSON.stringify(words);
      /* A group of words may hold groups of its own (the chart's: its OHLCV line, its units). */
      const deep = (v) => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flat() : v && typeof v === "object" ? Object.values(v).flatMap((x) => (x && typeof x === "object" && !Array.isArray(x) ? deep(x) : [x])) : []);
      const values = Object.values(words).flatMap(deep);
      for (const value of values.filter((v) => typeof v !== "boolean")) {
        assert.ok(typeof value === "string" && value.length > 0, `${locale}: an empty word`);
        assert.doesNotMatch(value, /^[a-z]+(\.[a-zA-Z_]+)+$/, `${locale}: a key read as itself — ${value}`);
      }
      assert.match(words.spread, /\{spread\}.*\{share\}|\{share\}.*\{spread\}/, locale);
      assert.equal(words.lang, locale === "uk" ? "uk" : "en");
      if (locale !== "en" && build === NEW) assert.notEqual(flat, JSON.stringify(english), `${locale} reads its own words`);
    }
  }
  assert.equal(english.connectWallet, "Connect wallet");
  assert.equal(english.chart, "Chart · BTC-USD");
  assert.deepEqual(english.kinds, ["Market", "Limit", "Stop", "Algo"]);
  // The screen is the terminal «Start trading» opens — the bar by sections, each section with its ▾, and the
  // new ticket, where the build has them; the row and the ticket as they were where it has not.
  assert.deepEqual(english.nav, [["trade", "Trade", true], ["markets", "Markets", false], ["predictions", "Predictions", false], ["bridge", "Bridge", false], ["bots", "Bots", true], ["agents", "Agents", true], ["rewards", "Rewards", true], ["more", "More", true]]);
  assert.equal(english.groups, true);
  // The row folds at the terminal's 1440 as the bar's own widths fold it there, in each language: what stands
  // in More is left out of the drawn row, More and the row's end stay — the drawn row names what the terminal's frame does.
  const { FOLD_WIDTHS } = await import("./bar/html.ts");
  const { FOLD_ORDER } = await import("./bar/groups.ts");
  const { deskFoldOf } = await import("./landing-screen-words.ts");
  for (const locale of LOCALES) {
    const fold = FOLD_WIDTHS[locale].filter((w) => w > 0 && SCREEN_SIZE.desk.w <= w).length;
    assert.equal(deskFoldOf(locale), fold, locale);
    const ids = screenWordsOf(locale, (ns) => translator(locale, messagesOf(locale), ns), NEW).nav.map(([id]) => id);
    for (const key of FOLD_ORDER.slice(0, fold)) assert.ok(!ids.includes(key), `${locale}: ${key} stands in More at 1440`);
    for (const key of ["trade", "markets", "bots", "more"]) assert.ok(ids.includes(key), `${locale}: ${key} never folds`);
  }
  const ukrainian = screenWordsOf("uk", (ns) => translator("uk", messagesOf("uk"), ns), NEW);
  assert.deepEqual(ukrainian.nav.map(([id]) => id), ["trade", "markets", "predictions", "bridge", "bots", "agents", "more"], "Ukrainian: Rewards in More at 1440, as the terminal; Earn not listed");
  assert.equal(deskFoldOf("uk", 1600), 0, "a wider desk folds nothing");
  // With Today, the screener and the journal in the row — rxn.gg's own — the drawn row folds as the terminal
  // measured it at 1440 (`DESK_FOLDS`, rxn.gg/trade 02.12): More no longer runs under Demo; the row names the terminal's.
  const { DESK_FOLDS } = await import("./landing-screen-words.ts");
  const LIVE = { ...NEW, routes: { ...NEW.routes, today: true, screener: true, journal: true } };
  for (const locale of LOCALES) {
    assert.equal(deskFoldOf(locale, SCREEN_SIZE.desk.w, LIVE.routes), Math.max(DESK_FOLDS[locale], FOLD_WIDTHS[locale].filter((w) => w > 0 && SCREEN_SIZE.desk.w <= w).length), locale);
    assert.equal(deskFoldOf(locale, SCREEN_SIZE.desk.w, NEW.routes), FOLD_WIDTHS[locale].filter((w) => w > 0 && SCREEN_SIZE.desk.w <= w).length, `${locale}: a row without them folds by the widths`);
  }
  const liveNav = (locale) => screenWordsOf(locale, (ns) => translator(locale, messagesOf(locale), ns), LIVE).nav.map(([id]) => id);
  assert.deepEqual(liveNav("en"), ["trade", "today", "markets", "screener", "journal", "bridge", "bots", "agents", "more"], "English: as rxn.gg/trade at 1440");
  assert.deepEqual(liveNav("uk"), ["trade", "today", "markets", "screener", "journal", "bots", "more"], "Ukrainian: as rxn.gg/uk/trade at 1440");
  assert.deepEqual(liveNav("ja"), ["trade", "today", "markets", "screener", "journal", "predictions", "bridge", "bots", "agents", "rewards", "more"], "Japanese: nothing folds, as the terminal");
  assert.equal(deskFoldOf("uk", 1600, LIVE.routes), 0, "a wider desk still folds nothing");
  assert.equal(english.connect, "Connect wallet");
  assert.deepEqual(english.ticket2, { isolated: "Isolated", guard: "Guard", long: "Long", short: "Short", amount: "Your money", makes: "2× → position", options: "More options", hint: "Limit, TP/SL, DCA", play: "New here? Try it with $10,000 of play money" });
  const old = screenWordsOf("en", (ns) => translator("en", messagesOf("en"), ns), OLD);
  assert.equal(old.groups, false);
  assert.equal(old.ticket2, null);
  assert.ok(old.nav.every(([, , menu]) => menu === false), "the row before sections: plain links, More after them");
  const { MONEY_SHARES } = await import("../engine/ticket-money.ts");
  const { TICKET2_SHARES } = await import("./landing-screen.ts");
  assert.deepEqual([...TICKET2_SHARES], [...MONEY_SHARES], "the hero's quick shares are the engine's");
  const drawn = read("components/landing/Screen.tsx");
  assert.match(drawn, /\{w\.ticket2 \? <Ticket2 w=\{w\} t=\{w\.ticket2\} \/> : <Ticket w=\{w\} \/>\}/);
  assert.doesNotMatch(drawn, /^import .*(engine|trading)/m, "the hero carries none of the ticket's code");
  // The hero no longer carries a desk of its own: the ticket a visitor sees, and the book laid out by the terminal's ladder.
  const live = read("components/landing/live.tsx");
  assert.match(live, /ladderOf\(book, DESK_ROWS\)/);
  assert.match(live, /formatSize\(r\.size, sz\)/);
  assert.doesNotMatch(read("components/landing/frames.tsx"), /DeskFrame/);
  // The screen is a picture inside the hero's one link: none of its parts is a control, and a screen reader hears the link.
  const screen = read("components/landing/Screen.tsx");
  assert.doesNotMatch(screen, /<(a|button|input)\b/);
  assert.match(screen, /className=\{s\.deskWrap\} aria-hidden="true"/);
  assert.match(screen, /className=\{s\.phoneWrap\} aria-hidden="true"/);
});

test("the landing keeps its risk lines on view, short: perps not shares, Guard can fill worse", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../components/landing/Landing.tsx", import.meta.url), "utf8");
  assert.equal(en.landing.markets.shares, "Stocks and indices here are perps that track the price, not shares.");
  assert.equal(en.landing.safety.fine, "Trading carries risk: in a fast market Guard can fill at a worse price.");
  for (const key of ["markets.shares", "safety.fine"]) assert.ok(page.includes(`{t('${key}')}`), key);
  // Never behind a phone's «Show more»: the risk line stands after the safety card's folded part, outside it.
  const fine = page.indexOf("{t('safety.fine')}");
  const part = page.lastIndexOf("className={h.part}", fine);
  assert.ok(page.lastIndexOf("</div>", fine) > part, "safety.fine is not inside the folded part");
  assert.ok(page.indexOf("{t('markets.shares')}") > page.indexOf("<CountsSlot />"), "under the counts");
});

test("the partners' block keeps its condition beside «Open Referrals»: only new traders count", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../components/landing/Landing.tsx", import.meta.url), "utf8");
  assert.equal(en.landing.partners.fine, "Only new traders count. Your own wallets don't.");
  const fine = page.indexOf("{t('partners.fine')}");
  assert.ok(fine > 0, "the condition is drawn");
  assert.ok(page.indexOf("{t('partners.go')}") > fine, "beside the action, in the row after the folded steps");
  assert.doesNotMatch(page, /<span \/>/, "no empty place where the condition stood");
});

test("the hero's market word is whole in every frame — on the first paint, under reduced motion, and while it turns", () => {
  const css = readFileSync(new URL("../components/landing/home.module.css", import.meta.url), "utf8");
  const frames = (name) => css.match(new RegExp(`@keyframes ${name}\\{([^}]*\\})\\}`))[1];
  // A fade, never a slide under the plate's clip: no frame shows half a word.
  for (const name of ["rotIn", "rotOut"]) assert.doesNotMatch(frames(name), /translate/, name);
  // Never a blur — a blurred orange word on its orange plate read as a smudge at 1440. Only its opacity moves.
  for (const name of ["rotIn", "rotOut"]) assert.doesNotMatch(frames(name), /blur|filter/, name);
  const turn = css.match(/\.rotIn\{[^}]*animation:rotIn ([\d.]+)s \S+ ([\d.]+)s/);
  assert.ok(Number(turn[1]) + Number(turn[2]) < 0.5, "the turn takes under half a second");
  // The new word shows only once the plate has eased to its width.
  const width = Number(css.match(/\.rot\{[^}]*transition:width ([\d.]+)s/)[1]);
  const delay = Number(css.match(/\.rotIn\{[^}]*animation:rotIn [\d.]+s \S+ ([\d.]+)s/)[1]);
  assert.ok(delay >= width, `the word (${delay}s) after the plate (${width}s)`);
  // The first word stands as the server drew it: no class, no animation; reduced motion keeps it.
  const rotor = readFileSync(new URL("../components/landing/Rotor.tsx", import.meta.url), "utf8");
  assert.match(rotor, /at\.was === null \? undefined : h\.rotIn/);
  assert.match(rotor, /prefers-reduced-motion: reduce\)'\)\.matches\) return;/);
});

test("one Connect colour — the hero's ticket asks for the wallet in the terminal's own violet and words", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const screen = read("components/landing/Screen.tsx");
  assert.match(screen, /<span className=\{s\.connectWide\}>\{w\.connectWallet\}<\/span>/);
  const css = read("components/landing/screen.module.css");
  const wide = css.match(/\.connectWide\{[^}]*\}/)[0];
  const button = read("components/connect-wallet.module.css");
  assert.match(wide, /rgba\(153,69,255,\.32\),rgba\(153,69,255,\.18\)/, "the bar's violet");
  assert.match(button.replace(/\s/g, ""), /rgba\(153,69,255,0\.32\),rgba\(153,69,255,0\.18\)/, "as the terminal's wallet button");
  assert.doesNotMatch(wide, /ff681c|ff8a47/i, "never the trade's orange");
  assert.doesNotMatch(css, /\.act\{|\.textBtn\{/, "the orange send and the orange «Connect» under the positions are gone from the hero");
  assert.doesNotMatch(screen, /guestConnect/, "the terminal has no «Connect» beside «No open positions»; neither has its picture");
  assert.match(read("lib/landing-screen-words.ts"), /connectWallet: words\('wallet'\)\('button\.connect'\)/, "the wallet button's own words");
});

test("the hero's poster loads at once, each box only its own frame, and goes in one frame once the live screen is whole", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const screen = read("components/landing/Screen.tsx");
  assert.doesNotMatch(screen, /loading="lazy"/, "the first screen is never lazy");
  assert.match(screen, /<source media=\{`\(min-width: \$\{POSTER_DESK_FROM\}px\)`\} srcSet=\{w\.poster\.desk\}/);
  assert.match(screen, /<source media=\{`\(max-width: \$\{POSTER_PHONE_UPTO\}px\)`\} srcSet=\{w\.poster\.phone\}/);
  assert.equal((screen.match(/src=\{NOTHING\}/g) ?? []).length, 2, "a box on a width that draws the other screen asks for nothing");
  assert.match(screen, /const poster = `\$\{s\.poster\} \$\{filled\(data\) \? s\.posterGone : ''\}`/);
  // One frame or the other: the poster is hidden at once, with no opacity on the way — a fade showed the
  // picture's words and the drawn ones over each other.
  const screenCss = read("components/landing/screen.module.css");
  assert.match(screenCss, /\.posterGone\{visibility:hidden\}/, "gone, not only clear");
  assert.doesNotMatch(screenCss.slice(screenCss.indexOf(".poster{"), screenCss.indexOf(".desk{--u")), /opacity|transition/, "no half-clear frame between the two");
  // The widths: the hero draws the desk from a 900 px column, the window less `.wrap`'s two sides.
  assert.match(read("components/landing/screen.module.css"), /@container \(min-width: 900px\)\{\.card\{[^}]*\}\.deskWrap\{display:block\}/);
  assert.match(read("components/landing/home.module.css"), /\.wrap\{width:var\(--page-field\);margin:0 auto;padding-inline:0\}/);
  assert.match(read("app/globals.css"), /--page-margin: max\(clamp\(16px, 5vw, 120px\)/);
  const column = (window, scrollbar) => window - scrollbar - 2 * Math.min(120, Math.max(16, 0.05 * window));
  assert.ok(column(POSTER_DESK_FROM, 0) >= 900 && column(POSTER_DESK_FROM - 1, 0) < 900, "the desk's frame from the first width that draws the desk");
  assert.ok(column(POSTER_PHONE_UPTO + 1, 17) >= 900, "past the phone's frame the desk is drawn, even beside a 17 px scrollbar");
  assert.ok(POSTER_DESK_FROM <= POSTER_PHONE_UPTO, "no width is left without its frame");
  for (const locale of POSTER.langs) {
    const frames = posterOf(locale);
    for (const src of [frames.desk, frames.phone]) assert.ok(readFileSync(new URL(`../public${src}`, import.meta.url)).length > 10_000, src);
  }
  assert.deepEqual(posterOf("xx"), posterOf("en"));
});

test("the hero's chart says «Live» only while the venue keeps answering its reads, not while old candles stand on it", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const screen = read("components/landing/Screen.tsx");
  assert.match(screen, /\.\.\.\(live \? undefined : \{ visibility: 'hidden' \}\)/);
  assert.equal((screen.match(/<ChartBar w=\{w\} phone(=\{false\})? live=\{isLive\(d\)\} \/>/g) ?? []).length, 2, "the desk's chart and the phone's");
  assert.match(screen, /const isLive = \(d: ScreenData \| null\): boolean => d !== null && d\.live && /, "the chip asks the reads, not only the candles");
  assert.match(screen, /const filled = \(d: ScreenData \| null\): d is ScreenData => isLive\(d\) && /, "the poster comes back once the reads stop answering");
  const live = read("components/landing/live.tsx");
  assert.match(live, /const live = heroLive\(\{ candles: candleRead, book: bookRead \}\);/);
  assert.match(live, /\{ value: \(await r\.json\(\)\) as T, at: answeredAt\(r\) \}/, "an answer the reader kept is as old as the venue gave it");
  assert.match(live, /setHeld\(\(was\) => afterTry\(was, answer, tried\)\)/, "each finished read through `afterTry`");
  assert.match(live, /document\.addEventListener\('visibilitychange', inSight\)/, "back in sight, the screen reads at once");
});

test("the hero stops calling itself live when its reads fail — the book within 15 s, the candles within 90 s — and is live again once they answer", async () => {
  const { afterTry, heroLive, LIVE_MS, NOT_READ } = await import("./landing-screen.ts");
  const T = 1_700_000_000_000;
  assert.equal(heroLive({ candles: NOT_READ, book: NOT_READ }), false, "nothing read yet: the poster");
  // Both reads answer at T, as the page's hooks hold them.
  let candles = afterTry(NOT_READ, { value: ["candles of T"], at: T }, T);
  let book = afterTry(NOT_READ, { value: "book of T", at: T }, T);
  assert.equal(heroLive({ candles, book }), true, "both answered");
  assert.equal(heroLive({ candles, book: afterTry(NOT_READ, null, T) }), false, "the book never answered");
  // Then every read fails — the book every 2.5 s, the candles each minute: the figures stay, «Live» goes after 15 s.
  const live = [];
  for (let t = T + 2_500; t <= T + 30_000; t += 2_500) {
    book = afterTry(book, null, t);
    if (t === T + 30_000) candles = afterTry(candles, null, t);
    live.push([t - T, heroLive({ candles, book })]);
  }
  assert.deepEqual(live.filter(([, on]) => on).map(([ms]) => ms), [2_500, 5_000, 7_500, 10_000, 12_500, 15_000]);
  assert.equal(LIVE_MS.book, 15_000);
  assert.equal(book.value, "book of T", "a failed read keeps the figures it had: the screen does not go blank");
  assert.equal(book.at, T, "…but not their moment");
  // The book answers again: live at once.
  book = afterTry(book, { value: "book of T+32.5s", at: T + 32_500 }, T + 32_500);
  assert.equal(heroLive({ candles, book }), true);
  // The candles are read once a minute: one failed read is still live, the second is not — however fresh the book.
  const fresh = afterTry(book, { value: "book", at: T + 120_000 }, T + 120_000);
  candles = afterTry(candles, null, T + 60_000);
  assert.equal(heroLive({ candles, book: fresh }), true, "one read of the candles missed");
  candles = afterTry(candles, null, T + 120_000);
  assert.equal(heroLive({ candles, book: fresh }), false, "two: the chart is old");
  assert.equal(LIVE_MS.candles, 90_000);
  // A list the reader kept through a 429 pause comes back as an answer, but as old as the venue gave it: not live.
  const kept = afterTry(NOT_READ, { value: ["kept"], at: T + 20_000 }, T + 120_000);
  assert.equal(heroLive({ candles: kept, book: fresh }), false);
  // A page out of sight tries nothing: it claims nothing new, and the read it makes back in sight decides.
  const left = { candles: afterTry(NOT_READ, { value: [1], at: T }, T), book: afterTry(NOT_READ, { value: 1, at: T }, T) };
  assert.equal(heroLive(left), true, "ten minutes out of sight, before the read back in sight finishes: no flash of the poster");
  const back = T + 600_000;
  assert.equal(heroLive({ candles: afterTry(left.candles, null, back), book: afterTry(left.book, null, back) }), false, "that read failed");
  assert.equal(heroLive({ candles: afterTry(left.candles, { value: [2], at: back }, back), book: afterTry(left.book, { value: 2, at: back }, back) }), true, "that read answered");
});

test("no try of a hero read outlasts its answer's «Live» — the hook gives each the read's `LIVE_MS`", () => {
  const live = readFileSync(new URL("../components/landing/live.tsx", import.meta.url), "utf8");
  assert.match(live, /const answer = await tryRead\(read, ctl\.signal, patience\);/, "every try through `tryRead`, with the screen's signal and its patience");
  assert.doesNotMatch(live, /await read\(ctl\.signal\)/, "no try waits on the screen's signal alone");
  assert.match(live, /useVenueRead\(coin, 2_500, LIVE_MS\.book, /, "the book: every 2.5 s, 15 s at most");
  assert.match(live, /useVenueRead\(coin, 60_000, LIVE_MS\.candles, /, "the candles: every minute, 90 s at most");
});

test("a 429 storm or a full budget holds the book's read for a minute — the hero's try gives up at 15 s and «Live» goes", async (t) => {
  const T = 1_700_000_000_000;
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: T });
  const { answeredAt, createInfoGate, PAUSES_MS } = await import("./market/info.ts");
  const { afterTry, heroLive, LIVE_MS, NOT_READ, tryRead } = await import("./landing-screen.ts");
  const INFO = "https://api.hyperliquid.xyz/info";
  /** The hero's read of the book as `live.tsx` makes it (`useBook`, `info`): the reader's answer and its moment, or null. */
  const bookRead = (gate) => async (signal) => {
    try {
      const r = await gate.fetch(INFO, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "l2Book", coin: "BTC" }), signal });
      return r.ok ? { value: await r.json(), at: answeredAt(r) } : null;
    } catch {
      return null;
    }
  };
  /** Moves the mocked clock 100 ms at a time until `promise` settles: its value and the ms it took — or `null` past `limit`. */
  const within = async (promise, limit) => {
    let settled = null;
    promise.then((value) => (settled = { value }));
    const began = Date.now();
    for (;;) {
      for (let i = 0; i < 8; i += 1) await new Promise((r) => setImmediate(r));
      if (settled) return { ...settled, ms: Date.now() - began };
      if (Date.now() - began >= limit) return null;
      t.mock.timers.tick(100);
    }
  };
  const BOOK = JSON.stringify({ levels: [[{ px: "100", sz: "1", n: 1 }], [{ px: "101", sz: "1", n: 1 }]] });
  const candles = afterTry(NOT_READ, { value: ["candles"], at: T }, T);

  for (const [what, deps, refuse] of [
    // Every read the venue is asked says 429: the reader pauses 1, 2, 4, 8, 16, 30 s, and a book never takes a last answer.
    ["a 429 storm", {}, true],
    // The minute's budget is spent: the book's next read waits for room — until the first leaves the minute.
    ["a full budget", { budget: 2, ceiling: 2, reserve: 2 }, false],
  ]) {
    let refusing = false;
    const gate = createInfoGate({ ...deps, fetch: async () => (refusing ? new Response("null", { status: 429 }) : new Response(BOOK, { status: 200 })) });
    const stop = new AbortController();
    // The book answers: the hero is live.
    const first = await within(tryRead(bookRead(gate), stop.signal, LIVE_MS.book), 1_000);
    assert.ok(first?.value, `${what}: the first read answers`);
    let book = afterTry(NOT_READ, first.value, Date.now());
    assert.equal(heroLive({ candles, book }), true, `${what}: live`);
    const answered = book.at;
    refusing = refuse;
    // The next read, 2.5 s on: as the hook made it before the fix — waiting on the read itself — and as a try now.
    t.mock.timers.tick(2_500);
    let bare = null;
    bookRead(gate)(stop.signal).then((value) => (bare = { value, at: Date.now() }));
    const tried = await within(tryRead(bookRead(gate), stop.signal, LIVE_MS.book), 60_000);
    assert.deepEqual(tried, { value: null, ms: LIVE_MS.book }, `${what}: the try gives up at 15 s`);
    book = afterTry(book, tried.value, Date.now());
    assert.equal(book.value, first.value.value, `${what}: the figures stay`);
    assert.equal(book.at, answered, `${what}: …but not their moment`);
    assert.equal(book.tried - answered, 17_500, `${what}: the last answer 17.5 s ago`);
    assert.equal(heroLive({ candles, book }), false, `${what}: «Live» goes`);
    // The read alone still waits — a minute after the last answer it has not finished, and «Live» would still stand.
    await within(new Promise(() => {}), 30_000);
    assert.equal(bare, null, `${what}: the read alone still waits 47.5 s after the last answer`);
    stop.abort();
    await within(Promise.resolve(), 0);
    assert.equal(bare?.value, null, `${what}: the screen gone, its read ends`);
  }
  assert.equal(PAUSES_MS.reduce((a, b) => a + b, 0), 61_000, "the pauses a book waits out through a 429 storm: a minute");
});

/** A WebP's width and height, from its header: lossy (`VP8 `), lossless (`VP8L`) or extended (`VP8X`). */
function webpSize(buf) {
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.toString("ascii", 8, 12), "WEBP");
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === "VP8X") return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  throw new Error(`not a WebP frame: ${kind}`);
}

test("the Chase card is the ticket's Algo tab with its price limit muted, in every language — the docs keep their example", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.deepEqual(ALGO_SHOT.langs, DESK_SHOT.langs, "the languages of the site, as «Your desk» and the Scalp card");
  for (const locale of ALGO_SHOT.langs) {
    const src = algoShotSrc(locale);
    assert.equal(src, `/landing/algo/${locale}.webp`);
    const frame = readFileSync(new URL(`../public${src}`, import.meta.url));
    assert.deepEqual(webpSize(frame), { width: ALGO_SHOT.width, height: ALGO_SHOT.height }, src);
    assert.ok(frame.length <= 60_000, `${src}: light enough for a phone`);
    assert.ok(!frame.equals(readFileSync(new URL(`../public/docs-shots/algo/${locale}.webp`, import.meta.url))), `${src}: not the docs' frame, with its recorded price`);
  }
  assert.equal(algoShotSrc("xx"), "/landing/algo/en.webp", "a language without its own shows the English");
  const landing = read("components/landing/Landing.tsx");
  assert.match(landing, /<img src=\{algoShotSrc\(locale\)\} width=\{ALGO_SHOT\.width\} height=\{ALGO_SHOT\.height\} alt=\{t\('tools\.chase\.alt'\)\}/);
  assert.doesNotMatch(landing, /docs-shots|shotSrc\('algo'/, "the card no longer shows the docs' frame of «Up to 112,800.0»");
  // The docs show the tool at work: their frame of the tab stays, beside the ticket's and the phone's.
  for (const lang of ["en", "uk"]) assert.match(read(`lib/docs/content/${lang}.ts`), /shot: 'algo'/);
});

test("the Scalp card is the Scalp view's book in the page's language, every frame of one size — no 1.11 frame of a market left", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.deepEqual(BOOK_SHOT.langs, DESK_SHOT.langs, "the languages of the site, as «Your desk»");
  for (const locale of BOOK_SHOT.langs) {
    const src = bookShotSrc(locale);
    assert.equal(src, `/landing/book/${locale}.webp`);
    assert.deepEqual(webpSize(readFileSync(new URL(`../public${src}`, import.meta.url))), { width: BOOK_SHOT.width, height: BOOK_SHOT.height }, src);
    const desk = deskShotSrc(locale);
    assert.deepEqual(webpSize(readFileSync(new URL(`../public${desk}`, import.meta.url))), { width: DESK_SHOT.width, height: DESK_SHOT.height }, desk);
  }
  assert.equal(bookShotSrc("xx"), "/landing/book/en.webp", "a language without its own shows the English");
  const landing = read("components/landing/Landing.tsx");
  assert.match(landing, /<img className=\{h\.shot\} src=\{bookShotSrc\(locale\)\} width=\{BOOK_SHOT\.width\} height=\{BOOK_SHOT\.height\} alt=\{t\('tools\.scalp\.alt'\)\}/);
  assert.doesNotMatch(landing, /shot-book/, "the old frame, with its prices and «Age 30 ms», is gone");
});

/* ---------------------------------------------------------------- the first screen leads where it says -- */

const read209 = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the hero's word and its market are one — five words, five of the screener's markets, in the same order in every language", async () => {
  const { HERO_MARKETS } = await import("./landing.ts");
  const { DICTIONARIES } = await import("../i18n/messages/index.ts");
  const { LIVE_LOCALES } = await import("../i18n/config.ts");
  assert.deepEqual(HERO_MARKETS, ["xyz:NVDA", "xyz:GOLD", "xyz:TSLA", "xyz:CL", "xyz:SP500"]);
  const screen = new Map(SCREEN.map(([coin, , key]) => [coin, key]));
  for (const coin of HERO_MARKETS) assert.ok(screen.has(coin), `${coin}: one of the screener's own coins`);
  // English, word by word: the word on screen names the market behind the click.
  const words = en.landing.hero.rotate.split(" · ");
  assert.deepEqual(
    words.map((w, i) => [w, HERO_MARKETS[i]]),
    [["NVDA", "xyz:NVDA"], ["Gold", "xyz:GOLD"], ["Tesla", "xyz:TSLA"], ["Oil", "xyz:CL"], ["S&P 500", "xyz:SP500"]],
  );
  // Every language turns the same markets in the same order: NVDA first, the language's Tesla third, its oil fourth, the
  // S&P 500 last — so its gold is second.
  for (const locale of LIVE_LOCALES) {
    const m = DICTIONARIES[locale].landing;
    const turn = m.hero.rotate.split(" · ");
    assert.equal(turn.length, HERO_MARKETS.length, `${locale}: one word a market`);
    assert.equal(turn[0], "NVDA", locale);
    assert.equal(turn[2], m.screener.names.tsla, `${locale}: Tesla third`);
    assert.ok(m.screener.names.oil.toLocaleLowerCase(locale).includes(turn[3].toLocaleLowerCase(locale)), `${locale}: oil fourth — «${turn[3]}» in «${m.screener.names.oil}»`);
    assert.match(turn[4], /500$/, `${locale}: the S&P 500 last`);
  }
});

test("both of the page's main buttons open the market the H1's word shows — the server's first, then whichever word turns", async () => {
  const landing = read209("components/landing/Landing.tsx");
  assert.match(landing, /const heroHrefs = heroMarketsOf\(process\.env\.RXN_HERO_MARKETS\) \? HERO_MARKETS\.map\(\(coin\) => to\(`\$\{TERMINAL_PATH\}\?market=\$\{coin\}`\)\) : HERO_MARKETS\.map\(\(\) => to\(TERMINAL_PATH\)\);/);
  // Until the one balance and move to a dex have run on mainnet, the words' markets stay behind their own flag.
  const { heroMarketsOf } = await import("./network.ts");
  assert.equal(heroMarketsOf("on"), true);
  assert.equal(heroMarketsOf(" ON "), true);
  for (const off of [undefined, "", "off", "true", "1", "onn"]) assert.equal(heroMarketsOf(off), false, `${off}: BTC behind every word`);
  const links = landing.match(/<HeroLink className=\{`\$\{h\.btn\} \$\{h\['btn-p'\]\} \$\{h\.ctaOpen\}`\} hrefs=\{heroHrefs\}>\s*\{trading \? t\('cta\.start'\) : t\('cta\.open'\)\} <Go \/>\s*<\/HeroLink>/g) ?? [];
  assert.equal(links.length, 2, "the hero's and the last screen's main button");
  assert.doesNotMatch(landing, /ctaOpen\}`\} href=\{to\(TERMINAL_PATH\)\}/, "no main button opens the terminal's first market (BTC) any more");
  // The hero's desk shows BTC, and opens BTC: the picture and its link agree.
  assert.match(landing, /<a className=\{`\$\{sc\.card\} \$\{h\.lift\}`\} href=\{to\(TERMINAL_PATH\)\} aria-label=\{t\('cta\.openFull'\)\}>/);
  assert.equal(DESK.coin, "BTC");
  // The word and the links read one state, so they change in one render; the link is drawn first with the first word.
  const link = read209("components/landing/HeroLink.tsx");
  const rotor = read209("components/landing/Rotor.tsx");
  assert.match(link, /^'use client';/);
  assert.match(link, /const \{ now \} = useHeroWord\(\);/);
  assert.match(link, /href=\{hrefs\[now\] \?\? hrefs\[0\]\}/);
  assert.match(rotor, /const at = useHeroWord\(\);/);
  assert.doesNotMatch(rotor, /useState/, "no word of the rotor's own beside the shared one");
  // The word holds while the hero is out of the window: the last button opens the market last seen.
  assert.match(rotor, /!inSight\(box\.current\)\) return;/);
  // …and starts again from the first word once the hero goes.
  assert.match(rotor, /window\.clearInterval\(timer\);\s*firstHeroWord\(\);/);
});

test("the hero's word turns in order, comes back to the first after the last, and starts again from the first", async () => {
  const { firstHeroWord, heroWordNow, turnHeroWord } = await import("../components/landing/hero-word.ts");
  const { HERO_MARKETS } = await import("./landing.ts");
  const n = HERO_MARKETS.length;
  assert.deepEqual(heroWordNow(), { now: 0, was: null }, "the server's word: the first, nothing fading");
  turnHeroWord(n);
  assert.deepEqual(heroWordNow(), { now: 1, was: 0 });
  for (let i = 1; i < n; i += 1) turnHeroWord(n);
  assert.deepEqual(heroWordNow(), { now: 0, was: n - 1 }, "after the S&P 500, NVDA again");
  const before = heroWordNow();
  firstHeroWord();
  assert.deepEqual(heroWordNow(), { now: 0, was: null });
  assert.notEqual(heroWordNow(), before);
  const first = heroWordNow();
  firstHeroWord();
  assert.equal(heroWordNow(), first, "already the first: nothing to tell");
});

test("Demo opens on a market Demo trades, never «opens soon» on the hero's market; a partner's line names it", async () => {
  const { DEMO_MARKET, HERO_MARKETS } = await import("./landing.ts");
  const { practiceOpens } = await import("./practice/rules.ts");
  const { DICTIONARIES } = await import("../i18n/messages/index.ts");
  const { LIVE_LOCALES } = await import("../i18n/config.ts");
  assert.equal(DEMO_MARKET, "BTC");
  assert.equal(practiceOpens(DEMO_MARKET), true);
  // Tripwire: the day Demo trades one of the hero's markets, Demo can follow the hero's word, and the line names it no more.
  for (const coin of HERO_MARKETS) assert.equal(practiceOpens(coin), false, `${coin}: Demo does not trade it — the invite line says Bitcoin for that`);
  const landing = read209("components/landing/Landing.tsx");
  assert.match(landing, /const practice = to\(`\$\{TERMINAL_PATH\}\?practice=1&market=\$\{DEMO_MARKET\}`\);/);
  // Every Demo button of the page is that link.
  const demos = landing.match(/href=\{practice\}/g) ?? [];
  assert.equal(demos.length, 3, "the hero's, the Demo block's and the last screen's");
  assert.doesNotMatch(landing, /practice=1(?!&market=\$\{DEMO_MARKET\})/);
  // The line a partner's link shows says where Demo opens, in every language, by the name the page gives Bitcoin.
  assert.equal(en.landing.invite.line, "Invited by {code}. Try Demo first: Bitcoin at live prices, no wallet needed.");
  for (const locale of LIVE_LOCALES) {
    const m = DICTIONARIES[locale].landing;
    assert.ok(m.invite.line.includes(m.screener.names.btc), `${locale}: «${m.invite.line}» names ${m.screener.names.btc}`);
    for (const word of m.hero.rotate.split(" · ")) assert.ok(!m.invite.line.includes(word), `${locale}: Demo is not offered on ${word}`);
  }
});

test("four steps to the first trade — money in the account before the key — in every language, four in a row or two by two", async () => {
  const { START } = await import("./landing.ts");
  const { DICTIONARIES } = await import("../i18n/messages/index.ts");
  const { LIVE_LOCALES } = await import("../i18n/config.ts");
  assert.deepEqual(START, ["connect", "fund", "enable", "trade"]);
  assert.equal(en.landing.start.title, "Four steps to your first trade.");
  assert.deepEqual(START.map((key) => en.landing.start[key].title), ["Connect", "Add money", "Turn on trading", "Trade"]);
  for (const locale of LIVE_LOCALES) {
    const s = DICTIONARIES[locale].landing.start;
    for (const key of START) assert.ok(s[key].title && s[key].line, `${locale}: start.${key}`);
    assert.equal(new Set(START.map((key) => s[key].title)).size, START.length, `${locale}: four different steps`);
  }
  const landing = read209("components/landing/Landing.tsx");
  assert.match(landing, /\{START\.map\(\(key, i\) => \{\s*const last = i === START\.length - 1;/);
  assert.match(landing, /<ol className=\{h\.steps\}>/, "the grid is the stylesheet's: four in a row on a computer, two by two below");
  const css = read209("components/landing/home.module.css");
  assert.ok(css.includes(".steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}"));
  assert.match(css, /@media \(max-width: 980px\)\{[^\n]*\.steps\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.doesNotMatch(css, /\.steps\{grid-template-columns:repeat\(3,/, "no row of three left for four steps");
});

test("the line under the H1 says what RXN adds — Guard before liquidation by default and the whole cost before the click", async () => {
  const { DICTIONARIES } = await import("../i18n/messages/index.ts");
  const { LIVE_LOCALES } = await import("../i18n/config.ts");
  assert.equal(en.landing.hero.sub, "Every Hyperliquid market in one terminal. Guard before liquidation, the whole cost before you click.");
  for (const locale of LIVE_LOCALES) {
    const sub = DICTIONARIES[locale].landing.hero.sub;
    assert.match(sub, /Guard/, locale);
    assert.match(sub, /Hyperliquid/, locale);
  }
});

test("the built page draws one market on both main buttons — the first word's with RXN_HERO_MARKETS, else BTC — and Demo on Bitcoin, in each language's own addresses", { skip: !existsSync(new URL("../.next/server/app/index.html", import.meta.url)) && "no build in .next: run npm run build first" }, () => {
  const html = (page) => readFileSync(new URL(`../.next/server/app/${page}.html`, import.meta.url), "utf8");
  for (const [page, prefix] of [["index", ""], ["uk", "/uk"], ["ja", "/ja"]]) {
    const doc = html(page);
    const main = [...doc.matchAll(/<a class="[^"]*ctaOpen[^"]*" href="([^"]+)"/g)].map((m) => m[1]);
    // A build with `RXN_HERO_MARKETS=on` draws the first word's market; one without it, the terminal's first market (BTC).
    const first = main[0] === `${prefix}/trade` ? `${prefix}/trade` : `${prefix}/trade?market=xyz:NVDA`;
    assert.deepEqual(main, [first, first], page);
    const demo = [...doc.matchAll(/<a class="[^"]*ctaDemo[^"]*" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(demo, [`${prefix}/trade?practice=1&amp;market=BTC`, `${prefix}/trade?practice=1&amp;market=BTC`], page);
  }
});

test("the hero names the reader's day, never the build's: Saturday's or Sunday's line on the weekend in New York, a line true on any day else", async () => {
  const vm = await import("node:vm");
  const { HERO_DAY_SCRIPT, HERO_DAYS, heroDayOf, heroFitAllOf, heroFitOf, faceOf } = await import("./landing.ts");
  // Monday 23.11, 6:50 in New York: a weekday — and Sunday until 05:00 UTC, as New York's own clock says.
  assert.equal(heroDayOf(Date.parse("2026-11-23T11:50:00Z")), "other");
  assert.equal(heroDayOf(Date.parse("2026-11-23T03:00:00Z")), "sun");
  assert.equal(heroDayOf(Date.parse("2026-11-21T15:00:00Z")), "sat");
  assert.equal(heroDayOf(Date.parse("2026-11-21T03:00:00Z")), "other", "Friday night in New York");
  // The script the page runs before its first paint says the same day as the clock in the code.
  for (const at of ["2026-11-23T11:50:00Z", "2026-11-23T03:00:00Z", "2026-11-21T15:00:00Z", "2026-11-28T04:59:00Z", "2026-11-28T05:01:00Z"]) {
    const set = {};
    const root = { setAttribute: (k, v) => (set[k] = v) };
    class Fixed extends Date {
      static now() {
        return Date.parse(at);
      }
    }
    vm.runInNewContext(HERO_DAY_SCRIPT, { document: { querySelector: (q) => (q === "[data-landing]" ? root : null) }, Intl, Date: Fixed });
    assert.equal(set["data-day"], heroDayOf(Date.parse(at)), at);
  }
  // Every language: three wordings of one heading — the same lines, the market word first, each day its own words.
  const { readdirSync } = await import("node:fs");
  const MARK = "\u2063";
  const root = new URL("../i18n/messages/", import.meta.url);
  for (const lang of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
    const words = (await import(`../i18n/messages/${lang}/index.ts`)).default;
    const say = translator(lang, words, "landing", en);
    const titles = HERO_DAYS.map((when) => say("hero.title", { market: MARK, when }));
    const lines = titles.map((title) => title.split(/<\/?line>/).map((l) => l.trim()).filter(Boolean));
    assert.ok(lines.every((l) => l.length === lines[0].length), `${lang}: one shape of lines`);
    assert.ok(lines.every((l) => l[0].startsWith(MARK)), `${lang}: the market word first`);
    assert.equal(new Set(titles).size, 3, `${lang}: each day its own words`);
    assert.ok(!/\{|\}/.test(titles.join("")), `${lang}: every day said`);
    // The size holds whichever day is shown: the tightest of the three.
    const fit = heroFitAllOf(titles, MARK, ["NVDA", "S&P 500"], faceOf(lang), lang);
    for (const title of titles) assert.ok(parseFloat(fit.line) <= parseFloat(heroFitOf(title, MARK, ["NVDA", "S&P 500"], faceOf(lang), lang).line), lang);
  }
  // The page shows one wording by the root's day, the any-day line until the clock is read.
  const css = readFileSync(new URL("../components/landing/home.module.css", import.meta.url), "utf8");
  assert.match(css, /\.day\{display:none\}/);
  assert.match(css, /\[data-landing\]:not\(\[data-day=sat\]\):not\(\[data-day=sun\]\) \.day\[data-on=other\]/);
  const page = readFileSync(new URL("../components/landing/Landing.tsx", import.meta.url), "utf8");
  assert.ok(page.indexOf("{heroTitle}") < page.indexOf("__html: HERO_DAY_SCRIPT"), "the day is read right after the heading is parsed");
});

test("the hero comes in sharp: no blur in its entrance and nothing of it held once it ends", () => {
  const css = readFileSync(new URL("../components/landing/home.module.css", import.meta.url), "utf8");
  for (const name of ["heroIn", "heroFocus"]) assert.doesNotMatch(css.match(new RegExp(`@keyframes ${name}\\{[^@]*?\\}\\}`))[0], /blur|filter/, name);
  assert.match(css, /\.in\{animation:heroIn [^}]* backwards\}/);
});

test("no skeleton on the landing: the hero's empty figures keep their room with nothing drawn in it", () => {
  const css = readFileSync(new URL("../components/landing/screen.module.css", import.meta.url), "utf8");
  assert.doesNotMatch(css.match(/\.blank\{[^}]*\}/)[0], /background/);
});
