import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { BAR_CSS, barFor, barHtml, barParts, MORE_LIT, moreLitOf } from "./html.ts";
import { readFileSync } from "node:fs";
import { ACCOUNT, ACCOUNT_IN_TERMINAL, BOTS_HOLDS, FOLDS, FOLDS_LAST, FOLDS_NARROW, mainOf, moreHolds, moreOf, placeOf, rowsOf, sheetOf, tabsOf, toolsOf } from "./nav.ts";
import { BAR_SCRIPT, BAR_SCRIPT_HASH } from "./script.ts";
import { startsOf } from "../phone-bots.ts";
import { DEFAULTS, GROUPS, inFormat, marksOf, NUMBER_FORMATS, parseSettings, serializeSettings, SETTING_KEYS } from "./settings.ts";
import { getT } from "../../i18n/server.ts";
import en from "../../i18n/messages/en/chrome.ts";
import enPhone from "../../i18n/messages/en/phone.ts";
import { PREFIXED_LOCALES } from "../../i18n/config.ts";

const t = getT("en", "chrome");
const COMPANY = new Set(["about", "roadmap", "support", "status", "security", "legal"]);
// Bots carries the phone's own word (`phone.tabs.bots`), the same on a desk's row and a phone's tab.
const labels = (links) => links.map((l) => (COMPANY.has(l.id) ? (l.id === "legal" ? t("legal.title") : t(`company.${l.id}`)) : l.id === "bots" ? enPhone.tabs.bots : t(`nav.${l.id}`)));

test("one list of places, in the bar's order, one name each", () => {
  assert.deepEqual(labels(mainOf({ predictions: true })), ["Trade", "Predictions", "Markets", "Portfolio", "Bots", "Learn", "Points", "Leaderboard", "Referrals"]);
  assert.deepEqual(labels(mainOf({ predictions: false })), ["Trade", "Markets", "Portfolio", "Bots", "Learn", "Points", "Leaderboard", "Referrals"], "no link to a tab the build keeps shut");
  assert.deepEqual(labels(moreOf({ predictions: true, season: true })), ["Agents", "Apps", "Docs", "Blog", "Demo", "Builder code", "X · @rxn_gg", "Telegram"]);
  // The agents' page by its name, in More: the row keeps its one way in, Bots.
  assert.equal(moreOf({ predictions: true, season: true })[0].href, "/agents");
  // Bridge where the build offers it: in the row after Markets, never hidden in More.
  assert.deepEqual(labels(mainOf({ predictions: true, bridge: true })), ["Trade", "Predictions", "Markets", "Bridge", "Portfolio", "Bots", "Learn", "Points", "Leaderboard", "Referrals"]);
  // Learn: in sight on every desk, beside Bots — never under More, never folding away.
  assert.ok(!moreOf({ predictions: true, season: true }).some((l) => l.id === "learn") && ![...FOLDS, ...FOLDS_NARROW, ...FOLDS_LAST].includes("learn"), "Learn stays in the row");
  assert.equal(mainOf({ predictions: true }).find((l) => l.id === "learn").href, "/learn");
  assert.equal(placeOf("/learn"), "learn");
  assert.ok(!moreOf({ predictions: true, season: true }).some((l) => l.id === "bridge"), "Bridge is not in More on a desk");
  assert.deepEqual(labels(toolsOf({ predictions: true, bridge: true, journal: true })), ["Journal", "Bots", "Bridge", "Referrals"], "on a phone Bridge stands in More's row of tools, in sight");
  // The phone is a version of its own — Markets · Trade · Screener · Predict at the foot, then More.
  const FOOT = { predictions: true, journal: true, screener: true };
  assert.deepEqual(tabsOf(FOOT).map((tab) => tab.id), ["markets", "trade", "screener", "predictions"], "four places, then More — the screener in the middle of the five");
  assert.deepEqual(tabsOf({ predictions: false }).map((tab) => tab.id), ["markets", "trade"], "no Screener where its page is not served, no Predict where the build keeps the tab shut");
  assert.deepEqual(tabsOf(FOOT).map((tab) => tab.href), ["/markets", "/trade", "/screener", "/predictions"], "each opens in one tap");
  assert.deepEqual(tabsOf(FOOT)[0], { id: "markets", place: "markets", href: "/markets", holds: ["markets"] }, "Markets is the list of every market — never the screener");
  assert.deepEqual(tabsOf(FOOT)[1].holds, ["trade", "spot"], "Trade stays lit on the spot's page: the two stand one tap apart at its top");
  for (const id of [...FOLDS, ...FOLDS_NARROW, ...FOLDS_LAST]) assert.notEqual(id, "bridge", "Bridge never folds before the season's links");
  assert.ok(tabsOf(FOOT).length <= 4, "never more than four tabs beside More on a phone");
  // More: the account's own row, its tools in one row and its own rows, in sight — then the rest, folded
  // under one row: the season's tiles only once it is open; what works; the web footer's places, which a phone does
  // not show; X and Telegram. Demo is the switch at the top of the terminal.
  assert.deepEqual(labels(toolsOf({ predictions: true })), ["Bots", "Referrals"]);
  assert.deepEqual(labels(toolsOf({ predictions: false, journal: true, groups: true, rewards: true })), ["Journal", "Bots", "Rewards"], "the journal first; the Rewards page in the bar by sections");
  assert.ok(toolsOf({ predictions: true, journal: true, bridge: true, groups: true, rewards: true }).length <= 4, "never more than four tools in the row");
  assert.deepEqual(labels(rowsOf()), ["Learn", "Support"]);
  assert.deepEqual(
    sheetOf({ predictions: true, season: false }).map(([group, links]) => [group, labels(links)]),
    [
      ["more", ["Apps", "Docs", "Blog"]],
      ["company", ["About", "Roadmap", "Status", "Security", "Legal"]],
      ["social", ["X · @rxn_gg", "Telegram"]],
    ],
    "before the season opens, no card of it: only what works — and nothing that stands in sight above is said twice",
  );
  assert.equal(ACCOUNT.id, "portfolio", "the account, first in More");
  assert.deepEqual(moreHolds({ predictions: true, season: false }), ["portfolio", "bots", "agents", "referrals", "learn", "support", "apps", "docs", "blog", "about", "roadmap", "status", "security", "legal", "x", "telegram"]);
  assert.ok(moreHolds(FOOT).includes("journal") && moreHolds(FOOT).includes("portfolio"), "the journal and the account are More's");
  for (const tab of tabsOf(FOOT)) for (const place of tab.holds) assert.ok(!moreHolds(FOOT).includes(place), `More never lights with a tab: ${place}`);
  assert.deepEqual(sheetOf({ predictions: true, season: true })[0], ["season", sheetOf({ predictions: true, season: true })[0][1]]);
  assert.deepEqual(labels(sheetOf({ predictions: true, season: true })[0][1]), ["Points", "Leaderboard"], "the season's tiles once it is open");
  assert.ok(![...toolsOf({ predictions: false }), ...sheetOf({ predictions: false }).flatMap(([, l]) => l)].some((l) => l.id === "predictions"), "no Predictions in More where the build keeps the tab shut");
  // Every place of the desk's bar is reachable on a phone by a way that leads there: a tab's own place, a tool or a row
  // of More — or, for the agents, the link the Bots page always has (More staying lit on a place is no way to it).
  assert.equal(startsOf({ trading: false, grid: false, pilot: false, sentence: false }, false, true).find((s) => s.id === "agent").href, "/agents", "Bots → Agents opens the agents' page");
  // One name and one way in on a desk and on a phone: the row's Bots is More's Bots — the same place, the
  // same word — and the agents stand under it on both.
  const deskBots = mainOf({ predictions: true }).find((l) => l.id === "bots");
  assert.equal(deskBots.href, toolsOf({ predictions: true }).find((link) => link.id === "bots").href);
  assert.ok(!mainOf({ predictions: true }).some((l) => l.id === "agents"), "no second name for it in the row");
  assert.deepEqual(BOTS_HOLDS, ["bots", "agents"]);
  for (const season of [true, false]) {
    const routes = { predictions: true, bridge: true, season };
    const phone = new Set([...tabsOf(routes).flatMap((tab) => tab.holds), ...moreHolds(routes)]);
    // Builder code stays the desk's; Demo is the switch at the top of the
    // terminal, one tap from Trade; the season's card while it is «soon» stands on both.
    for (const link of [...mainOf(routes), ...moreOf({ predictions: true, season })].filter((l) => l.id !== "builder" && l.id !== "practice")) assert.ok(phone.has(link.id), `${link.id} is on the phone (season ${season ? "open" : "soon"})`);
  }
  const all = [...mainOf({ predictions: true }), ...moreOf(), ...moreOf({ predictions: true, season: true }), ...sheetOf().flatMap(([, l]) => l)];
  for (const word of ["Partners", "Invite", "Share RXN", "Get your link", "News", "Launch", "Open terminal"]) assert.ok(!labels(all.filter((l) => !COMPANY.has(l.id))).some((name) => name.includes(word)), `«${word}» is not a name in the bar`);
  // Every fold is a link of the bar; none folds twice.
  const folds = [...FOLDS, ...FOLDS_NARROW, ...FOLDS_LAST];
  for (const id of folds) assert.ok(mainOf({ predictions: true }).some((l) => l.id === id));
  assert.equal(new Set(folds).size, folds.length);
  assert.deepEqual(FOLDS_LAST, ["bots"], "Bots — RXN's face — is the last link to fold into More");
  // A narrow desk in a long language: Predictions gives way below 1100 with Points, so Learn and Bridge stay in
  // the row and nothing runs under the wallet's button (measured in every language between 900 and 1359 px).
  assert.deepEqual(FOLDS_NARROW, ["points", "predictions"]);
  const narrow = barHtml({ here: "learn", t, routes: { predictions: true, bridge: true } });
  assert.match(narrow, /<a class="rb-link rb-folds2" href="\/predictions" data-place="predictions"/, "in the row on a wide desk: its own page");
  assert.match(narrow, /<a class="rb-item rb-fold2" href="\/predictions"/, "in More where it folds");
  assert.match(narrow, /<a class="rb-link" href="\/learn" data-place="learn"/, "Learn never folds");
  assert.match(narrow, /<a class="rb-link" href="\/bridge" data-place="bridge"/, "nor Bridge");
});

test("More's light: one rule for the markup and for a section switched in place — the terminal's Predictions folded on a narrow desk lights More either way", () => {
  const routes = { predictions: true, bridge: true };
  // The rule, place by place: its own pages; a folded link's tier; dark under Bots' agents, in the row and nowhere.
  assert.equal(moreLitOf("predictions", routes), "rb-lit2", "Predictions folds below 1100 px: lit there, by CSS");
  assert.equal(moreLitOf("points", routes), "rb-lit2");
  assert.equal(moreLitOf("leaderboard", routes), "rb-lit1");
  assert.equal(moreLitOf("bots", routes), "rb-lit3");
  assert.equal(moreLitOf("docs", routes), "rb-lit", "one of More's own pages");
  assert.equal(moreLitOf("agents", routes), null, "Bots is the lit one there");
  assert.equal(moreLitOf("trade", routes), null);
  assert.equal(moreLitOf("learn", routes), null);
  assert.equal(moreLitOf(null, routes), null);
  assert.equal(moreLitOf("predictions", { predictions: false }), null, "no Predictions in the row, none folded");
  // The markup says what the rule says, for every place it may be written for.
  const places = [null, ...new Set([...mainOf(routes), ...moreOf({ ...routes, season: true })].map((l) => l.id))];
  for (const here of places) {
    const lit = moreLitOf(here, routes);
    assert.ok(lit === null || MORE_LIT.includes(lit), String(here));
    const summary = barHtml({ here, t, routes }).match(/<summary class="(rb-link[^"]*)">More/)?.[1];
    assert.equal(summary, lit ? `rb-link ${lit}` : "rb-link", `More's markup on ${here}`);
  }
  // Each light has its width in the style: lit2 below 1100 px, where Predictions has folded.
  for (const name of MORE_LIT.slice(1)) assert.match(BAR_CSS, new RegExp(`\\.rb-link\\.${name}::after`), name);
  assert.match(BAR_CSS, /@media \(max-width:1099px\)\{\.rb-folds2\{display:none\}\.rb-fold2\{display:flex\}[^}]*\}[^@]*\.rb-link\.rb-lit2::after/);
  // The bar on a Next page writes its markup once; a section switched in place says More's light again by the same rule.
  const bar = readFileSync(new URL("../../components/bar/Bar.tsx", import.meta.url), "utf8");
  const effect = bar.slice(bar.indexOf("useIsoLayout(() => {"), bar.indexOf("}, [here]);"));
  assert.match(effect, /const lit = moreLitOf\(here\);/);
  assert.match(effect, /querySelectorAll<HTMLElement>\('\.rb \.rb-more > summary'\)/);
  assert.match(effect, /for \(const name of MORE_LIT\) more\.classList\.toggle\(name, name === lit\);/);
});

test("every place by the same name in every language's words, and no link to a page that is not there: Portfolio and Referrals on their pages opens the terminal's account, Referrals the partners' page", () => {
  for (const link of [...mainOf({ predictions: true }), ...moreOf(), ...sheetOf().flatMap(([, l]) => l)].filter((l) => !COMPANY.has(l.id) && l.id !== "bots")) assert.ok(en.nav[link.id], link.id);
  assert.equal(enPhone.tabs.bots, "Bots");
  const byId = Object.fromEntries([...mainOf({ predictions: true }), ...moreOf()].map((l) => [l.id, l.href]));
  assert.equal(byId.portfolio, "/portfolio");
  assert.equal(byId.referrals, "/referrals");
  assert.equal(ACCOUNT_IN_TERMINAL, "/trade?sheet=account", "the terminal's own account, where Portfolio stays in practice");
  assert.equal(byId.bots, "/trade?tab=bots");
  assert.equal(byId.blog, "/news");
  assert.equal(byId.builder, "/docs/fees#builder");
  assert.equal(byId.predictions, "/predictions", "Predictions on a page of its own");
});

test("each address stands under its place; the old names and the partner's link under Referrals", () => {
  const cases = [
    ["/trade", "", "trade"],
    ["/trade", "?tab=predictions", "predictions"],
    ["/predictions", "", "predictions"],
    ["/trade", "?tab=bots", "bots"],
    ["/trade", "?market=ETH", "trade"],
    ["/markets", "", "markets"],
    ["/markets/btc", "", "markets"],
    ["/portfolio", "", "portfolio"],
    ["/points", "", "points"],
    ["/leaderboard", "", "leaderboard"],
    ["/partners", "", "referrals"],
    ["/referrals", "", "referrals"],
    ["/r/abc", "", "referrals"],
    ["/apps", "", "apps"],
    ["/desktop", "", null],
    ["/about", "", "about"],
    ["/security", "", "security"],
    ["/legal", "", "legal"],
    ["/brand", "", null],
    ["/docs", "", "docs"],
    ["/news", "", "blog"],
    ["/news/some-article", "", "blog"],
    ["/", "", null],
    ["/admin", "", null],
    ["/nope", "", null],
  ];
  for (const [path, search, place] of cases) assert.equal(placeOf(path, search, { predictions: true, season: true }), place, `${path}${search}`);
});

test("the bar's markup: the mark home, the links, More, Connect, the globe and the gear; the place lit", () => {
  const html = barHtml({ here: "leaderboard", t, routes: { predictions: true } });
  assert.match(html, /^<header class="rb" data-rb><div class="rb-in"><a class="rb-brand" href="\/" aria-label="RXN, home">/);
  assert.match(html, /<a class="rb-link rb-folds" href="\/leaderboard" data-place="leaderboard" aria-current="page">Leaderboard<\/a>/);
  assert.match(html, /<a class="rb-item rb-fold" href="\/leaderboard" data-place="leaderboard" aria-current="page">Leaderboard<\/a>/, "folded into More, it stays lit");
  assert.match(html, /<summary class="rb-link rb-lit1">More/, "More lights up where the leaderboard has folded into it");
  assert.equal((html.match(/rb-link[^"]*" href="\/leaderboard"[^>]*aria-current/g) ?? []).length, 1);
  assert.match(html, /<a class="rb-connect" href="\/trade\?connect=1" data-ref><span class="rb-cw">Connect<\/span><span class="rb-cs">Connect<\/span><svg class="rb-ci"/);
  assert.match(html, /<a class="rb-link" href="\/trade" data-place="trade" data-ref>Trade<\/a>/, "a way into the terminal carries the post's tag on");
  // Bots in the desk's row: the phone tab's own word and place, its glyph, lit on its own section and on the
  // agents' pages it holds; no «Agents» beside it.
  const onAgents = barHtml({ here: "agents", t, routes: { predictions: true } });
  assert.match(onAgents, /<a class="rb-link rb-folds3 rb-lit" href="\/trade\?tab=bots" data-place="bots" data-ref data-holds="bots agents"><svg class="rb-glyph"[^>]*>.*?<\/svg>Bots<\/a>/, "lit on an agent's page");
  assert.match(barHtml({ here: "bots", t, routes: { predictions: true } }), /<a class="rb-link rb-folds3" href="\/trade\?tab=bots" data-place="bots" data-ref aria-current="page" data-holds="bots agents">/, "its own section");
  assert.match(html, /<a class="rb-link rb-folds3" href="\/trade\?tab=bots" data-place="bots" data-ref data-holds="bots agents">/, "quiet elsewhere");
  assert.doesNotMatch(onAgents, /class="rb-link[^"]*" href="\/agents"/, "one way in: the agents stand under Bots");
  // In More the agents' page is named, and current on its own page — but More stays quiet there: Bots is the lit one.
  assert.match(onAgents, /<a class="rb-item" href="\/agents" data-place="agents" aria-current="page">Agents<\/a>/);
  assert.match(onAgents, /<summary class="rb-link">More/, "one place lit in the row");
  assert.match(barHtml({ here: null, t, tabs: { predict: "Прогнози", bots: "Боти", me: "Я", account: "Баланс" }, routes: { predictions: true } }), /data-holds="bots agents"><svg[^>]*>.*?<\/svg>Боти<\/a>/, "the row's word is the tab's, in the page's language");
  assert.match(BAR_CSS, /\.rb \.rb-link\[data-place=bots\]\{gap:6px;color:#c9a2ff\}/);
  assert.match(html, /<details class="rb-pop rb-globe" data-pop><summary class="rb-icon" aria-label="Language and numbers"/);
  assert.match(html, /<details class="rb-pop rb-gear" data-pop><summary class="rb-icon" aria-label="Settings"/);
  assert.match(html, /<nav class="rb-tabs" aria-label="Places">/);
  assert.match(barHtml({ here: "leaderboard", t, routes: { predictions: true, season: true } }), /<div class="rb-sheet" id="rb-sheet" data-sheet-panel hidden><div class="rb-sheet-in"><a class="rb-acct" [^>]*>.*?<\/a><div class="rb-tools">.*?<\/div><div class="rb-list">.*?<\/div><div class="rb-me"><\/div><details class="rb-all"><summary class="rb-lrow rb-all-s"><svg class="rb-glyph"[^>]*>.*?<\/svg><span class="rb-lname">Everything else<\/span><svg class="rb-go"[^>]*>.*?<\/svg><\/summary><div class="rb-all-in"><div class="rb-season"><p class="rb-h">Season 1<\/p><div class="rb-rows">/, "once open: the account, the tools, the rows, the person's figures — then the rest folded, the season's rows first under its name (hidden while there are figures)");
  assert.match(barHtml({ here: null, t, routes: { predictions: true, season: false, journal: true } }), /<div class="rb-sheet-in"><a class="rb-acct" href="\/portfolio" data-place="portfolio"><svg class="rb-glyph"[^>]*>.*?<\/svg><span class="rb-acct-w"><b>Portfolio<\/b><small>Balance, positions and history<\/small><\/span><svg class="rb-go"[^>]*>.*?<\/svg><\/a><div class="rb-tools"><a class="rb-srow rb-tool" href="\/journal" data-place="journal"><svg class="rb-glyph"[^>]*>.*?<\/svg><span class="rb-sname">Journal<\/span><\/a><a class="rb-srow rb-tool" href="\/trade\?tab=bots" data-place="bots" data-ref><svg class="rb-glyph"[^>]*>.*?<\/svg><span class="rb-sname">Bots<\/span><\/a><a class="rb-srow rb-tool" href="\/referrals" data-place="referrals">.*?<\/a><\/div><div class="rb-list"><a class="rb-lrow" href="\/learn" data-place="learn"><svg class="rb-glyph"[^>]*>.*?<\/svg><span class="rb-lname">Learn<\/span><svg class="rb-go"[^>]*>.*?<\/svg><\/a><button type="button" class="rb-lrow" data-pop-open="rb-globe">.*?<span class="rb-lname">Language<\/span>.*?<\/button><button type="button" class="rb-lrow" data-pop-open="rb-gear">.*?<span class="rb-lname">Settings<\/span>.*?<\/button><a class="rb-lrow" href="\/support" data-place="support">.*?<span class="rb-lname">Support<\/span>.*?<\/a><\/div><div class="rb-me"><\/div>/, "More: the account's own row first, its tools — the journal first of them — then four rows: Learn, the language and the settings, support");
  assert.match(html, /<p class="rb-note">Built on Hyperliquid\. Not investment advice\. Perpetual futures carry risk of loss\.<\/p><\/div><\/div>$/, "the footer's note at the foot of More");
  assert.match(barHtml({ here: "security", t }), /<button type="button" class="rb-tab rb-lit" data-sheet data-tab="more"/, "More lit under a page it holds");
  assert.match(barHtml({ here: "portfolio", t }), /<button type="button" class="rb-tab rb-lit" data-sheet data-tab="more"/, "More lit on the portfolio");
  assert.match(barHtml({ here: "journal", t, routes: { predictions: true, journal: true } }), /<button type="button" class="rb-tab rb-lit" data-sheet data-tab="more"/, "and on the journal");
  // Five tabs — each a link that opens in one tap, lit on its own place and on every place it holds.
  const FIVE = { predictions: true, journal: true, screener: true };
  const five = barHtml({ here: "agents", t, routes: FIVE });
  assert.deepEqual([...five.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]), ["markets", "trade", "screener", "predictions", "more"]);
  assert.match(five, /<a class="rb-tab" href="\/markets" data-place="markets" data-tab="markets" data-holds="markets"><svg class="rb-glyph"[^>]*>.*?<\/svg><span>Markets<\/span><\/a>/, "Markets is the list — in the terminal its own sheet opens in place (`data-place`)");
  assert.match(five, /<a class="rb-tab" href="\/trade" data-place="trade" data-tab="trade" data-holds="trade spot" data-ref>/);
  assert.match(barHtml({ here: "spot", t, routes: FIVE }), /<a class="rb-tab rb-lit" href="\/trade" data-place="trade" data-tab="trade"/, "Trade lit on the spot's page");
  assert.match(five, /<a class="rb-tab" href="\/screener" data-place="screener" data-tab="screener" data-holds="screener"><svg class="rb-glyph"[^>]*>.*?<\/svg><span>Screener<\/span><\/a>/, "the screener in the middle, a tab of its own");
  assert.match(barHtml({ here: "screener", t, routes: FIVE }), /data-tab="screener" data-holds="screener" aria-current="page">/);
  assert.match(five, /<a class="rb-tab" href="\/predictions" data-place="predictions" data-tab="predictions" data-holds="predictions"><svg class="rb-glyph"[^>]*>.*?<\/svg><span>Predict<\/span><\/a>/, "Predict carries the phone's short word");
  assert.match(five, /<span>Predict<\/span><\/a><button type="button" class="rb-tab rb-lit" data-sheet data-tab="more" data-holds="[^"]*\bagents\b[^"]*" aria-expanded="false" aria-controls="rb-sheet"><svg class="rb-glyph"[^>]*>.*?<\/svg><span>More<\/span><\/button><\/nav>/, "More lit on an agent's page: Bots is one of its tools");
  assert.match(barHtml({ here: "bots", t, routes: { predictions: true } }), /<a class="rb-srow rb-tool" href="\/trade\?tab=bots" data-place="bots" data-ref aria-current="page">/);
  assert.doesNotMatch(five, /class="rb-srow[^"]*" href="[^"]*" data-place="(?:agents|practice|markets|screener|predictions)"/, "Agents and Demo are not in More, nor is a tab's own place");
  assert.match(BAR_CSS, /\.rb-tabs \.rb-tab\[data-tab=screener\]:not\(\[aria-current\]\):not\(\.rb-lit\) \.rb-glyph\{color:#c9a2ff;background:rgba\(153,69,255,\.16\)\}/, "the screener keeps a mark of its own: the place the day is planned from");
  // The tabs' words are the page's language's: the bar's own (`chrome.nav`), and the phone's short one for Predict.
  assert.match(barHtml({ here: null, t: getT("uk", "chrome"), tabs: { predict: "Прогнози", bots: "Боти", me: "Я", account: "Баланс" }, routes: FIVE }), /<span>Ринки<\/span>.*<span>Торгівля<\/span>.*<span>Скринер<\/span>.*<span>Прогнози<\/span>.*<span>Ще<\/span>/);
  // A tab is a thumb's size at any width, and its word never wraps or runs into its neighbour.
  const foot = BAR_CSS.slice(BAR_CSS.indexOf("@media (max-width:899px){"));
  assert.match(foot, /\.rb-tabs\{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;[^}]*height:calc\(60px \+ env\(safe-area-inset-bottom,0px\)\)/);
  assert.match(foot, /\.rb-tab>span\{max-width:100%;overflow:hidden;white-space:nowrap\}/);
  assert.match(BAR_CSS, /\.rb-lrow\{[^}]*min-height:52px/, "a row of More: a thumb cannot miss it");
  assert.match(BAR_CSS, /\.rb-tools\{display:grid;grid-auto-flow:column;grid-auto-columns:minmax\(0,1fr\)/, "the tools share one row, however many the build has");
  assert.doesNotMatch(barHtml({ here: "security", t }), /class="rb-link[^"]*" href="\/security"/, "the desk's row holds no company page");
  assert.match(barHtml({ here: "agents", t, back: "/agents" }), /^<header class="rb" data-rb><div class="rb-in"><a class="rb-back" href="\/agents" aria-label="Back"><svg/, "a nested page's «Back» before the mark");
  assert.doesNotMatch(barHtml({ here: "agents", t }), /rb-back/);
  assert.doesNotMatch(html, /data-layout-reset/, "the layout is the terminal's: off it, no reset");
  assert.match(barParts({ here: "trade", t }).end, /data-layout-reset/);
  assert.equal(barHtml({ here: null, t }).match(/aria-current="page"/g), null, "a page of none lights none");
  assert.match(barFor("/news/an-article", "", { t }), /data-place="blog" aria-current="page"/);
  // No capitals shouted in the bar: sentence case only.
  assert.doesNotMatch(BAR_CSS.match(/\.rb-link\{[^}]*\}/)[0], /uppercase/);
  assert.match(BAR_CSS, /\.rb,\.rb-tabs,\.rb-sheet\{[^}]*text-transform:none/);
});

test("a phone's bar: the globe and the gear stay plain <details> in the row, their panels sheets from the bottom edge; on a phone their buttons stand in More; More's places as tiles; the lit tab in a pill", () => {
  const parts = barParts({ here: "trade", t, locale: "en" });
  // The panels are the row's own <details>: they open with no script on a desk and a tablet.
  assert.match(parts.end, /<details class="rb-pop rb-globe" data-pop><summary class="rb-icon"/);
  assert.match(parts.end, /<details class="rb-pop rb-gear" data-pop><summary class="rb-icon"/);
  // A phone's slim row has no room to spare — Language and Settings open the same panels from More.
  assert.match(parts.head, /<button type="button" class="rb-lrow" data-pop-open="rb-globe"><svg class="rb-glyph"[^>]*>.*?<\/svg><span class="rb-lname">Language<\/span><svg class="rb-go"[^>]*>.*?<\/svg><\/button><button type="button" class="rb-lrow" data-pop-open="rb-gear">/);
  const small = BAR_CSS.slice(BAR_CSS.indexOf("@media (max-width:480px){"));
  assert.match(small, /^@media \(max-width:480px\)\{\.rb-end \.rb-globe,\.rb-end \.rb-gear\{position:absolute;width:0;height:0\}\.rb-globe>summary,\.rb-gear>summary\{display:none\}/, "on a phone only");
  assert.match(BAR_SCRIPT, /closest\('\[data-pop-open\]'\)/, "the script opens the panel More names");
  const phone = BAR_CSS.slice(BAR_CSS.indexOf("@media (max-width:899px){"));
  assert.match(phone, /\.rb-panel\{position:fixed;top:auto;left:0;right:0;bottom:0;/);
  assert.match(phone, /\.rb-opt\{height:48px;/, "a language a thumb takes");
  assert.match(phone, /\.rb-sw,\.rb-row\{min-height:50px;/);
  assert.match(phone, /\.rb-rows\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(phone, /\.rb-srow\{[^}]*min-height:84px/, "a tile a thumb takes");
  assert.match(phone, /\.rb-tab\[aria-current\] \.rb-glyph,[^{]*\{color:var\(--rb-action\);background:rgba\(255,104,28,\.15\)\}/);
  // A finger leaves nothing lit: the row it tapped does not stay highlighted as if chosen.
  assert.match(BAR_CSS, /@media \(hover:none\)\{a\.rb-opt:hover,\.rb-sw:hover,\.rb-item:hover\{background:transparent\}\}/);
});

test("the gear: every switch has its words, each once, and the globe the three number formats", () => {
  const html = barParts({ here: "trade", t }).end;
  assert.deepEqual(SETTING_KEYS, GROUPS.flatMap(([, keys]) => keys));
  assert.equal(new Set(SETTING_KEYS).size, SETTING_KEYS.length);
  for (const key of SETTING_KEYS) {
    assert.ok(en.set[key], key);
    assert.equal(html.split(`data-set="${key}"`).length - 1, 1, key);
  }
  for (const f of NUMBER_FORMATS) assert.match(html, new RegExp(`data-numbers="${f}"`));
  assert.match(html, /<a class="rb-opt" href="\/" data-locale="en" lang="en" aria-current="true"><span>English<\/span>/);
  // Every language served is listed, each once, with its own address.
  for (const locale of PREFIXED_LOCALES) assert.equal(html.split(`data-locale="${locale}"`).length - 1, 1, locale);
  assert.doesNotMatch(html, /Soon|soon/, "only what is served, no line about the rest");
});

test("the settings store: defaults, a broken or foreign value falls back, only what differs is written", () => {
  assert.deepEqual(parseSettings(null), DEFAULTS);
  assert.deepEqual(parseSettings("not json"), DEFAULTS);
  assert.deepEqual(parseSettings("[1,2]"), DEFAULTS);
  assert.equal(DEFAULTS.openConfirm, false, "an order goes in one tap; a review only where the person turns it on");
  assert.equal(DEFAULTS.closeConfirm, false);
  const mine = parseSettings(JSON.stringify({ showPnl: false, fillSound: true, numbers: "1.234,56", openConfirm: "yes", nope: true }));
  assert.equal(mine.showPnl, false);
  assert.equal(mine.fillSound, true);
  assert.equal(mine.numbers, "1.234,56");
  assert.equal(mine.openConfirm, DEFAULTS.openConfirm, "a value of the wrong kind is not taken");
  assert.equal("nope" in mine, false);
  assert.equal(parseSettings(JSON.stringify({ numbers: "1'234.56" })).numbers, "1,234.56");
  assert.equal(serializeSettings(DEFAULTS), "{}");
  assert.deepEqual(JSON.parse(serializeSettings({ ...DEFAULTS, compact: false })), { compact: false });
  assert.deepEqual(parseSettings(serializeSettings({ ...DEFAULTS, compact: false, numbers: "1 234,56" })), { ...DEFAULTS, compact: false, numbers: "1 234,56" });
});

test("a number format swaps the marks of figures only", () => {
  assert.deepEqual(marksOf("1,234.56"), { group: ",", decimal: "." });
  assert.equal(inFormat("$1,234,567.89", "1.234,56"), "$1.234.567,89");
  assert.equal(inFormat("-$12,040.5 · +3.14%", "1 234,56"), "-$12 040,5 · +3,14%");
  assert.equal(inFormat("BTC 76,834", "1.234,56"), "BTC 76.834");
  assert.equal(inFormat("0.0013% / h", "1.234,56"), "0,0013% / h");
  assert.equal(inFormat("xyz:TSLA 12x", "1.234,56"), "xyz:TSLA 12x", "a ticker stays");
  assert.equal(inFormat("1,234.56", "1,234.56"), "1,234.56");
});

test("the bar's script: plain, from the same settings, and its written hash is its own", () => {
  assert.doesNotThrow(() => new Function(BAR_SCRIPT));
  assert.match(BAR_SCRIPT, /^\(\(\)=>\{if\(window\.__rxnBar\)return;/);
  assert.ok(BAR_SCRIPT.includes(JSON.stringify(DEFAULTS)), "the defaults are the store's");
  assert.doesNotMatch(BAR_SCRIPT, /<\/script|eval\(|innerHTML|fetch\(/);
  assert.equal(BAR_SCRIPT_HASH, createHash("sha256").update(BAR_SCRIPT, "utf8").digest("base64"), "write the new hash into script.ts");
});

test("the bar's script keeps the language strip's place before the first paint — by the same rules as the strip", async () => {
  const { HINT_ATTR, hintOn } = await import("../../i18n/config.ts");
  const run = ({ lang = "en", path = "/bots", languages = ["uk-UA", "en"], cookie = "" }) => {
    const marks = {};
    const root = { lang, setAttribute: (k, v) => (marks[k] = v), removeAttribute: () => {} };
    const document = { documentElement: root, cookie, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
    new Function("window", "document", "location", "navigator", "innerWidth", BAR_SCRIPT)({}, document, { pathname: path }, { languages, language: languages[0] }, 1280);
    return marks[HINT_ATTR] ?? null;
  };
  const cases = [
    {},
    { languages: ["en-US", "uk"] },
    { languages: ["zh-TW", "ja"] },
    { languages: ["zh-CN"] },
    { path: "/trade" },
    { path: "/desk" },
    { lang: "uk" },
    { cookie: "a=1; rxn_locale=en" },
    { languages: ["de-DE"] },
  ];
  for (const c of cases) {
    const want = hintOn(c.lang === "uk" ? "uk" : "en", c.path ?? "/bots", c.languages ?? ["uk-UA", "en"], c.cookie ? "en" : null);
    assert.equal(run(c), want, JSON.stringify(c));
  }
  assert.equal(run({}), "uk");
  assert.equal(run({ languages: ["zh-TW", "ja"] }), "ja");
});

test("my buys and sells on the chart: the market's own fills, oldest first, as the chart's «mine» marks", async () => {
  const { ownFillMarks } = await import("../chart/fills.ts");
  const fills = [
    { coin: "ETH", time: 3, price: 3000, size: 0.5, side: "sell" },
    { coin: "BTC", time: 2, price: 76000, size: 0.01, side: "buy" },
    { coin: "ETH", time: 1, price: 2990, size: 1, side: "buy" },
    { coin: "ETH", time: 4, price: 0, size: 1, side: "buy" },
  ];
  assert.deepEqual(
    ownFillMarks(fills, "ETH").map((m) => [m.t, m.price, m.side, m.label, m.own, m.kind]),
    [
      [1, "2990", "buy", "B 1", true, "trade"],
      [3, "3000", "sell", "S 0.5", true, "trade"],
    ],
  );
  assert.deepEqual(ownFillMarks(null, "ETH"), []);
  assert.equal(ownFillMarks(Array.from({ length: 80 }, (_, i) => ({ coin: "ETH", time: i, price: 1, size: 1, side: "buy" })), "ETH").length, 60);
});

test("while the season is not open neither Points nor Leaderboard is linked — no Season card either; the day it opens they come back to the row", () => {
  const closed = { predictions: true, season: false };
  const open = { predictions: true, season: true };
  assert.deepEqual(labels(mainOf(closed)), ["Trade", "Predictions", "Markets", "Portfolio", "Bots", "Learn", "Referrals"], "no page that is not open in the row");
  assert.deepEqual(labels(moreOf(closed)), ["Agents", "Apps", "Docs", "Blog", "Demo", "Builder code", "X · @rxn_gg", "Telegram"], "nor in More");
  assert.deepEqual(labels([...toolsOf(closed), ...rowsOf(), ...sheetOf(closed)[0][1]]), ["Bots", "Referrals", "Learn", "Support", "Apps", "Docs", "Blog"], "nor on a phone");
  assert.ok(!sheetOf(closed).some(([group]) => group === "season"), "no season's tiles before it opens");
  // Open: the two pages in the row again, each page its own place.
  assert.deepEqual(labels(mainOf(open)), ["Trade", "Predictions", "Markets", "Portfolio", "Bots", "Learn", "Points", "Leaderboard", "Referrals"]);
  assert.ok(!moreOf(open).some((l) => l.id === "season"));
  assert.deepEqual(labels(sheetOf(open)[0][1]), ["Points", "Leaderboard"]);
  assert.ok(!sheetOf(open).flatMap(([, l]) => l).some((l) => l.id === "season"));
  assert.equal(placeOf("/points", "", open), "points");
  assert.equal(placeOf("/leaderboard", "", open), "leaderboard");
  // A route list that says nothing of the season is the open one, as before.
  assert.deepEqual(mainOf({ predictions: true }), mainOf(open));
  // The markup before it opens: no link to either page anywhere in the bar, and no «soon».
  const html = barHtml({ here: null, t, locale: "en", routes: closed });
  assert.ok(!/href="\/(points|leaderboard)"/.test(html), "no link to a page that is not open");
  assert.doesNotMatch(html, /Season 1 — soon|rb-soon/);
  const later = barHtml({ here: "points", t, locale: "en", routes: open });
  assert.ok(later.includes('href="/points" data-place="points" aria-current="page">Points</a>'), "Points in the row once open");
  assert.ok(!later.includes('data-place="season"'));
});
