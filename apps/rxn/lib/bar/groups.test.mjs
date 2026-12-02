import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DEMO_START_USD, DEPOSIT_HREF, FOLD_ORDER, foldOf, GROUP_MORE_LIT, groupsOf, itemIsHere, keyOf, moreLitOfGroups, rowOf, sheetGroupsOf, sheetHoldsOf, walletRowsOf, WITHDRAW_HREF } from "./groups.ts";
import { askStart, BOTS_START_EVENT, takeStart } from "./start.ts";
import { VIEW_KEY, viewFor } from "./desk.ts";
import { barHtml, barParts, FOLD_WIDTHS, foldStyle, GROUPS_CSS, inLocale, ROOM_WIDTHS } from "./html.ts";
import { foldFor } from "./room.ts";
import { moreHolds, placeOf, tabsOf, toolsOf } from "./nav.ts";
import { KEPT_BOTS, KEPT_GRIDS, keptBots } from "./count.ts";
import { dollars, readValue } from "./balance.ts";
import { BAR_SCRIPT } from "./script.ts";
import { PRACTICE_START } from "../practice/rules.ts";
import { PRACTICE_BOTS_KEY } from "../practice/bot-store.ts";
import { PRACTICE_GRID_KEY } from "../practice/grid-store.ts";
import { ARENA_PATH as ARENA } from "../agents/arena-path.ts";
import { CONNECT_PATH } from "../agents/connect.ts";
import { VERSUS_PATH as VERSUS } from "../versus/page.ts";
import { AGENT_CONNECT_PATH, ARENA_PATH, BOTS_PAGE_PATH, NEW_GRID_PATH, REWARDS_HUB_PATH, VERSUS_PATH } from "../places.ts";
import { hubOf } from "../earn/hub.ts";
import { ALL_LISTED, REWARDS_LISTED } from "../earn/listed.ts";
import { getT } from "../../i18n/server.ts";
import { isLocalizedPath, LIVE_LOCALES, LOCALIZED_PAGES, PREFIXED_LOCALES } from "../../i18n/config.ts";

const t = getT("en", "chrome");
/** Every section's page built, the terminal's tabs and pages on. */
/** … every growth place listed, as if the operator had opened each after its test (`lib/earn/listed.ts`). */
const ALL = { predictions: true, bridge: true, season: true, groups: true, spot: true, botsPage: true, earn: true, elysium: true, rewards: true, missions: true, daily: true, score: true, league: true, listed: ALL_LISTED, arena: true, versus: true, sentence: true, copy: true, trading: true };
/** The bar by sections in a build that names nothing else. */
const BARE = { predictions: false, groups: true };
const ids = (group) => group.items.map((i) => i.id);
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the row by sections: Trade · Markets · Predictions · Bridge · Bots · Agents · Earn · Elysium · Rewards · More, in this order", () => {
  assert.deepEqual(rowOf(ALL).map(keyOf), ["trade", "markets", "predictions", "bridge", "bots", "agents", "earn", "elysium", "rewards", "more"]);
  // A section whose page is not built has no place in the row; neither has a tab or a page the build keeps shut.
  assert.deepEqual(rowOf(BARE).map(keyOf), ["trade", "markets", "bots", "agents", "rewards", "more"]);
  assert.deepEqual(rowOf({ ...BARE, earn: true, listed: ["earn"] }).map(keyOf), ["trade", "markets", "bots", "agents", "earn", "rewards", "more"]);
  assert.deepEqual(rowOf({ ...BARE, elysium: true }).map(keyOf), ["trade", "markets", "bots", "agents", "elysium", "rewards", "more"]);
  // Learn moved to More; Portfolio to the wallet's menu; Agents is a section of its own, not under Bots.
  assert.deepEqual(ids(groupsOf(ALL).more), ["learn", "docs", "api", "apps", "blog", "about", "status", "support", "x", "telegram"]);
  assert.ok(!rowOf(ALL).some((e) => e.kind === "link" && ["learn", "portfolio"].includes(e.link.id)));
  // The items of each section, in order.
  assert.deepEqual(ids(groupsOf(ALL).trade), ["perps", "spot", "scalp", "demo"]);
  assert.deepEqual(ids(groupsOf(ALL).bots), ["myBots", "grid", "dca", "copy", "sentence"]);
  assert.deepEqual(ids(groupsOf(ALL).agents), ["myAgents", "topAgents", "createAgent", "versus", "connectAi"]);
  assert.deepEqual(ids(groupsOf(ALL).earn), ["hlp", "stakeHype", "traderVaults"]);
  assert.deepEqual(ids(groupsOf(ALL).elysium), ["elysiumHome", "discover", "swap", "elysiumLeaders"]);
  assert.deepEqual(ids(groupsOf(ALL).rewards), ["rewardsHome", "missions", "daily", "score", "league", "referrals", "partners", "points", "leaderboard"]);
});

test("an item leads only where the site serves a page — never a 404: Spot, the bots' page, Earn, Elysium and Rewards by their switches; what is not there is not in the menu, never a Soon", () => {
  const all = (routes) => Object.values(groupsOf(routes)).flatMap((g) => g.items);
  const at = (routes, group, id) => groupsOf(routes)[group].items.find((i) => i.id === id);
  // No switch: no Spot, no Earn, no Elysium, no Rewards page — and Bots is the terminal's section, as it is.
  const bare = all(BARE);
  for (const href of bare.map((i) => i.href)) assert.ok(!/^\/(spot|earn|elysium|rewards)\b|^\/bots\b/.test(href), href);
  assert.ok(!ids(groupsOf(BARE).trade).includes("spot"));
  assert.equal(groupsOf(BARE).bots.items[0].href, "/trade?tab=bots");
  assert.deepEqual([at(BARE, "bots", "grid").href, at(BARE, "bots", "grid").start], ["/trade?tab=bots&start=grid", "grid"]);
  // With the bots' page: My bots there, the new grid at its own address — never an address the page does not
  // read; the new DCA at its own address too. Without the page DCA starts in the terminal's Bots.
  assert.equal(at(ALL, "bots", "myBots").href, "/bots");
  assert.equal(at(ALL, "bots", "grid").href, "/bots/new/grid");
  assert.equal(NEW_GRID_PATH, "/bots/new/grid");
  assert.deepEqual([at(ALL, "bots", "dca").href, at(ALL, "bots", "dca").start], ["/bots/new/dca", undefined]);
  assert.deepEqual([at(BARE, "bots", "dca").href, at(BARE, "bots", "dca").start], ["/trade?tab=bots&start=dca", "dca"]);
  for (const item of all(ALL)) assert.ok(!item.href.includes("?new="), `${item.id}: an address the bots' page does not read`);
  // Copy and a bot from a sentence lead where the bots' page leads them, only where the build has them — with the page or without.
  for (const botsPage of [true, false]) {
    const routes = { ...ALL, botsPage };
    assert.equal(at(routes, "bots", "copy").href, "/agents/arena", "Follow on the arena's leaders");
    assert.equal(at({ ...routes, arena: false }, "bots", "copy").href, "/agents", "no arena: the agents' market, where Follow stands on an agent's page");
    assert.equal(at({ ...routes, copy: false }, "bots", "copy"), undefined, "no Copy without its switches");
    assert.equal(at(routes, "bots", "sentence").href, "/autopilot");
    assert.equal(at({ ...routes, sentence: false }, "bots", "sentence"), undefined, "no sentence without its switch");
  }
  // Not there: not in the menu — Copy and a sentence without their switches, Versus without its own. Nothing says Soon.
  assert.deepEqual(ids(groupsOf(BARE).bots), ["myBots", "grid", "dca"]);
  assert.deepEqual(ids(groupsOf(BARE).agents), ["myAgents", "topAgents", "createAgent", "connectAi"]);
  for (const routes of [ALL, BARE, { ...ALL, season: false }]) for (const item of all(routes)) assert.ok(item.href && item.badge !== "soon", `${item.id}: a page, never a Soon`);
  // The arena where it is built, else the market's top; the pages under the agents are the agents' own addresses.
  assert.equal(at(ALL, "agents", "topAgents").href, "/agents/arena");
  assert.equal(at(BARE, "agents", "topAgents").href, "/agents");
  assert.equal(ARENA_PATH, ARENA);
  assert.equal(VERSUS_PATH, VERSUS);
  assert.equal(AGENT_CONNECT_PATH, CONNECT_PATH);
  // «Create agent» is the form on the agents' page, never «Connect an agent», closed without RXN's agent package.
  for (const routes of [ALL, BARE]) assert.equal(at(routes, "agents", "createAgent").href, "/agents#create");
  // The Rewards page is /rewards/hub: /rewards is the register of fee refunds, never linked as Rewards.
  assert.equal(REWARDS_HUB_PATH, "/rewards/hub");
  assert.equal(at(ALL, "rewards", "rewardsHome").href, "/rewards/hub");
  for (const routes of [ALL, BARE]) for (const item of all(routes)) assert.ok(!/^\/rewards(?:[?#]|$)/.test(item.href), `${item.id}: ${item.href}`);
  // Earn's pools by the page's own anchors.
  assert.deepEqual(groupsOf(ALL).earn.items.map((i) => i.href), ["/earn#hlp", "/earn#stake", "/earn#vaults"]);
  // Spot only where its page is served (`RXN_SPOT_PAGE` beside `RXN_SPOT_TRADE`: `spotPageOf`).
  assert.equal(at(ALL, "trade", "spot").href, "/spot");
  assert.ok(!ids(groupsOf({ ...ALL, spot: false }).trade).includes("spot"));
  // Perpetuals and the Scalp desk by their addresses (`desk.ts`).
  assert.equal(at(ALL, "trade", "perps").href, "/trade?view=perps");
  assert.equal(at(ALL, "trade", "scalp").href, "/trade?view=scalp");
  // The season's points and its table only once it is open: until then their addresses lead to the Rewards page.
  const season = (open) => ids(groupsOf({ ...ALL, season: open }).rewards).filter((id) => id === "points" || id === "leaderboard");
  assert.deepEqual(season(false), []);
  assert.deepEqual(season(true), ["points", "leaderboard"]);
  // The Rewards page's own layout (`hubOf`) agrees with the menu: the season's two cards exactly while the menu links them.
  const served = { missions: true, daily: true, score: true, league: true, referrals: true, listed: ALL_LISTED };
  for (const open of [false, true]) {
    const layout = hubOf({ ...served, season: open });
    const cards = [...layout.today, ...layout.more].filter((p) => p.id === "points" || p.id === "leaderboard").map((p) => p.id);
    assert.deepEqual(cards, season(open), `season ${open}: the hub and the menu agree`);
  }
  // New on the newest places.
  assert.deepEqual(all(ALL).filter((i) => i.badge === "new").map((i) => i.id), ["versus", "discover", "missions", "daily", "score", "league"]);
  // Demo says its play money: the practice account's own start.
  assert.equal(DEMO_START_USD, PRACTICE_START);
  assert.match(barHtml({ here: null, t, routes: ALL }), /<b>Demo · \$10,000<\/b>/);
});

test("a section's item is «you are here» on its own page only: a start never lights, only My bots is Bots' place, and off the terminal the item that leads to the very address wins", () => {
  // One place per page: a start is no place, and of the bots' items only My bots stands for Bots.
  for (const routes of [ALL, BARE]) {
    const bots = groupsOf(routes).bots.items;
    assert.deepEqual(bots.filter((i) => i.place !== null).map((i) => i.id), ["myBots"]);
    for (const item of bots.filter((i) => i.start)) assert.equal(item.place, null, item.id);
  }
  const agents = groupsOf(ALL).agents.items;
  assert.deepEqual(agents.filter((i) => i.place !== null).map((i) => i.id), ["myAgents"]);
  // On a page the server writes: My bots in its menu and the phone's Bots tab, nothing else of Bots.
  const html = barHtml({ here: "bots", t, routes: ALL });
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 2, "My bots in its menu, and the phone's Bots tab");
  // Off the terminal (`Bar.tsx`): the item that leads to this very address — the same path and tab, never one into a page.
  assert.ok(itemIsHere("/agents/arena", "", "", "/agents/arena", ""));
  assert.ok(!itemIsHere("/agents", "", "", "/agents/arena", ""), "My agents is not the arena");
  assert.ok(itemIsHere("/agents/connect", "", "", "/agents/connect/", ""));
  assert.ok(itemIsHere("/elysium", "?tab=swap", "", "/elysium", "?tab=swap&token=0xabc"));
  assert.ok(!itemIsHere("/elysium", "", "", "/elysium", "?tab=swap"), "Elysium home is not Swap");
  assert.ok(itemIsHere("/elysium", "", "", "/elysium", ""));
  assert.ok(itemIsHere("/bots/new/grid", "", "", "/bots/new/grid", ""));
  assert.ok(!itemIsHere("/bots", "", "", "/bots/new/grid", ""));
  assert.ok(!itemIsHere("/rewards/hub", "", "#cup", "/rewards/hub", ""), "an item into a page is its section's");
  assert.ok(itemIsHere("/rewards/hub", "", "", "/rewards/hub", ""));
  const bar = read("../../components/bar/Bar.tsx");
  assert.match(bar, /if \(place !== null && !TRADE_PLACES\.includes\(place\)\)/, "the terminal lights by its section: its address stays /trade");
  // A page that names no place (Earn, Elysium, the Rewards page hand the bar `here={null}`) lights its own by its address.
  assert.match(bar, /const place = here \?\? \(GROUPED \? placeHere\(\) : null\);/);
  // The sections' pages stand under their own names — only in the bar by sections; the Rewards page at /rewards/hub, and
  // /rewards (the register of fee refunds) under none, as before.
  assert.deepEqual(["/spot", "/spot/HYPE", "/earn", "/elysium", "/rewards/hub", "/rewards"].map((p) => placeOf(p, "", ALL)), ["spot", "spot", "earn", "elysium", "rewards", null]);
  assert.equal(placeOf("/bots", "", ALL), "bots");
  assert.equal(placeOf("/bots/new/grid", "", ALL), "bots");
  assert.equal(placeOf("/bots", "", BARE), null);
  // Missions, Daily Call and the trader score — its feed and its receipts — stand under Rewards where they are served:
  // a phone lights More there, never the tab of the page before.
  assert.deepEqual(["/rewards/missions", "/daily", "/score", "/score/feed", "/score/0x0000000000000000000000000000000000000001"].map((p) => placeOf(p, "", ALL)), ["rewards", "rewards", "rewards", "rewards", "rewards"]);
  for (const path of ["/rewards/missions", "/daily", "/score", "/score/feed"]) assert.equal(placeOf(path, "", BARE), null, `${path}: not served, under none`);
  const before = { predictions: true, bridge: true, spot: true, botsPage: true, earn: true, elysium: true, rewards: true, missions: true, daily: true, score: true };
  for (const path of ["/spot", "/bots", "/bots/new/grid", "/earn", "/elysium", "/rewards/hub", "/rewards", "/rewards/missions", "/daily", "/score"]) assert.equal(placeOf(path, "", before), null, `${path}: without the bar by sections, where it stood`);
  // A phone's More stands lit on each of its sections' places: Earn's page, and the season's while it is «soon».
  const holds = sheetHoldsOf({ ...ALL, season: false });
  for (const place of ["earn", "elysium", "rewards", "referrals", "points", "leaderboard", "season"]) assert.ok(holds.includes(place), place);
  const me = (here, routes) => barHtml({ here, t, routes }).match(/<button type="button" class="rb-tab([^"]*)" data-sheet data-tab="more"/)[1];
  assert.equal(me("earn", ALL), " rb-lit");
  assert.equal(me("season", { ...ALL, season: false }), " rb-lit", "/points and /leaderboard while the season is «soon»");
  assert.equal(me("elysium", ALL), " rb-lit");
  assert.equal(me("rewards", ALL), " rb-lit", "More lit on Missions, Daily Call and the score — the place they stand under");
  assert.equal(me("trade", ALL), "");
});

test("the markup: each section a menu that opens downward — its line, its items with a glyph, a name, one line and a mark — lit on every place it holds", () => {
  const html = barHtml({ here: "referrals", t, routes: ALL });
  const nav = html.slice(html.indexOf('<nav class="rb-links rb-groups"'), html.indexOf("</nav>") + 6);
  // Ten entries: seven sections as <details> (they open with no script), More among them; three plain links.
  assert.equal((nav.match(/<details class="rb-pop rb-grp[^"]*" data-pop data-menu="/g) ?? []).length, 7);
  for (const id of ["markets", "predictions", "bridge"]) assert.match(nav, new RegExp(`<a class="rb-link[^"]*" href="[^"]+" data-place="${id}"`));
  assert.match(nav, /data-menu="rewards"><summary class="rb-link rb-lit" data-holds="rewards referrals points leaderboard season">Rewards/, "Rewards lit on Referrals");
  assert.match(nav, /data-menu="trade"><summary class="rb-link" data-holds/);
  assert.match(nav, /<p class="rb-dd-tag">Pick what you trade<\/p>/);
  assert.match(nav, /<a class="rb-di" href="\/referrals" data-place="referrals" aria-current="page"><span class="rb-di-ic"><svg class="rb-glyph"[^]*?<b>Referrals<\/b><small>Your link and your share of fees<\/small>/);
  assert.doesNotMatch(nav, /rb-di-off|rb-soon|aria-disabled/, "every item leads somewhere: none says Soon");
  assert.match(nav, /<b>Discover<\/b><small>[^<]+<\/small><\/span><span class="rb-badge rb-new">New<\/span>/);
  assert.match(nav, /<b>My bots<\/b>[^]*?<span class="rb-badge rb-n" data-count="bots" title="Running in Demo" hidden><\/span>/);
  assert.match(nav, /<i class="rb-edot" aria-hidden="true"><\/i>Elysium/, "Elysium with its mark");
  // A bot's start is never «you are here»: it names its start, and no place.
  const bots = barHtml({ here: "bots", t, routes: BARE });
  assert.equal((bots.match(/data-place="bots"[^>]*aria-current/g) ?? []).length, 2, "My bots in its menu, and the phone's Bots tab");
  assert.match(bots, /<a class="rb-di" href="\/trade\?tab=bots&amp;start=grid" data-start="grid" data-ref>/);
  // More: its own items by name, two to a row; every folding entry inside it, shown where it has folded.
  const more = nav.slice(nav.indexOf('data-menu="more"'));
  for (const key of FOLD_ORDER) assert.match(more, new RegExp(`<div class="rb-fsec rb-fi${foldOf(key)}">`), key);
  assert.match(more, /<div class="rb-dd-grid"><a class="rb-di" href="\/learn" data-place="learn"/);
  // In the page's language, its links in it.
  const uk = barHtml({ here: null, t: getT("uk", "chrome"), locale: "uk", routes: ALL });
  assert.match(uk, /href="\/uk\/trade\?view=perps" data-place="trade"/);
  assert.match(uk, /href="\/uk\/bots\/new\/dca"/);
  // Without the flag the row is as it was: no section, no Deposit, no style of its own.
  const before = barHtml({ here: null, t, routes: { predictions: true } });
  assert.ok(!before.includes("rb-groups") && !before.includes("rb-dep") && !before.includes("data-menu"));
});

test("as the desk narrows, the newest sections fold into More first — Rewards, Elysium, Earn — then Predictions, Bridge, Agents; Trade, Markets and Bots never", () => {
  assert.deepEqual(FOLD_ORDER, ["rewards", "elysium", "earn", "predictions", "bridge", "agents"]);
  for (const key of ["trade", "markets", "bots", "more"]) assert.equal(foldOf(key), 0, key);
  // A page measures its own row: the first fold at which it all fits, before the wallet's words give way.
  const tried = [];
  assert.deepEqual(foldFor(6, (fold, room) => (tried.push(`${fold}${room}`), fold >= 2 && room === "")), { fold: 2, room: "" });
  assert.deepEqual(tried, ["0", "1", "2"]);
  assert.deepEqual(foldFor(6, (fold, room) => fold === 6 && room === "icon"), { fold: 6, room: "icon" }, "the wallet steps down only once all has folded");
  assert.deepEqual(foldFor(6, () => true), { fold: 0, room: "" });
  for (let n = 1; n <= FOLD_ORDER.length; n++) for (let tier = 1; tier <= n; tier++) assert.ok(GROUPS_CSS.includes(`.rb-in[data-fold="${n}"] .rb-groups .rb-f${tier}{display:none}.rb-in[data-fold="${n}"] .rb-fi${tier}{display:block}`), `fold ${n}, tier ${tier}`);
  assert.ok(!GROUPS_CSS.includes(`.rb-in[data-fold="2"] .rb-groups .rb-f3{`), "a fold hides its tiers only");
  // Until it is measured — and on the pages the server writes whole — the widths of the page's language: one a tier,
  // each narrower than the one before, all on a desk; 0 — a tier that language never needs above the phone's width.
  assert.deepEqual(Object.keys(FOLD_WIDTHS).sort(), [...LIVE_LOCALES].sort());
  for (const [locale, widths] of Object.entries(FOLD_WIDTHS)) {
    assert.equal(widths.length, FOLD_ORDER.length, locale);
    const used = widths.filter((w) => w > 0);
    assert.deepEqual(widths.slice(0, used.length), used, `${locale}: no tier after one it never needs`);
    for (let i = 1; i < used.length; i++) assert.ok(used[i] < used[i - 1], `${locale}: tier ${i + 1} narrower`);
    assert.ok(used.every((w) => w >= 900 && w < 1600), locale);
    assert.equal(foldStyle(locale).match(/@media \(max-width/g)?.length ?? 0, used.length, locale);
    // Where even the last fold leaves too little room, the steps a measured bar takes: the account's glyph alone, then
    // Connect's short word — on a desk only, and each narrower than the one before.
    const [word, short] = ROOM_WIDTHS[locale];
    for (const w of [word, short]) assert.ok(w === 0 || (w >= 900 && w < (used.at(-1) ?? 1600)), `${locale}: ${w}`);
    assert.ok(short === 0 || short < word, `${locale}: the short word after the glyph`);
    assert.equal(foldStyle(locale).match(/@media \(min-width:900px\) and \(max-width:\d+px\)/g)?.length ?? 0, [word, short].filter((w) => w > 0).length, locale);
  }
  assert.deepEqual(Object.keys(ROOM_WIDTHS).sort(), [...LIVE_LOCALES].sort());
  assert.ok(foldStyle("uk").includes("@media (min-width:900px) and (max-width:996px){.rb[data-lang=uk] .rb-in:not([data-fold]) .rb-acw{position:absolute"));
  assert.ok(foldStyle("uk").includes("@media (min-width:900px) and (max-width:921px){.rb[data-lang=uk] .rb-in:not([data-fold]) .rb-connect .rb-cw{display:none}"));
  assert.ok(foldStyle("en").startsWith(`@media (max-width:${FOLD_WIDTHS.en[0]}px){.rb[data-lang=en] .rb-in:not([data-fold]) .rb-groups .rb-f1{display:none}`));
  // Every language's widths stand in the bar's one style, read by the bar's language: a page the server writes names its
  // styles by their hashes, and a style of the bar's own would be refused there.
  for (const locale of Object.keys(FOLD_WIDTHS)) assert.ok(GROUPS_CSS.includes(foldStyle(locale)), locale);
  assert.match(barHtml({ here: null, t, routes: ALL }), /^<header class="rb" data-rb data-lang="en"><div class="rb-in">/, "the bar says its language");
  assert.match(barHtml({ here: null, t: getT("uk", "chrome"), locale: "uk", routes: ALL }), /^<header class="rb" data-rb data-lang="uk"><div class="rb-in">/);
  assert.doesNotMatch(barHtml({ here: null, t, routes: ALL }), /<style/, "no style of its own");
  assert.match(read("../../components/bar/Bar.tsx"), /<header className="rb" data-rb="" data-lang=\{html\.lang \?\? undefined\}>/);
  assert.equal(barParts({ here: null, t, routes: { predictions: true } }).lang, null, "none without the bar by sections");
  assert.match(barHtml({ here: null, t, routes: { predictions: true } }), /^<header class="rb" data-rb><div class="rb-in">/);
  // More lights for a page of its own, or of an entry folded into it — where it has folded.
  assert.equal(moreLitOfGroups("docs", ALL), "rb-lit");
  assert.equal(moreLitOfGroups("referrals", ALL), "rb-gl1");
  assert.equal(moreLitOfGroups("earn", ALL), "rb-gl3");
  assert.equal(moreLitOfGroups("predictions", ALL), "rb-gl4");
  assert.equal(moreLitOfGroups("agents", ALL), "rb-gl6");
  assert.equal(moreLitOfGroups("trade", ALL), null);
  assert.equal(moreLitOfGroups("bots", ALL), null);
  for (const lit of ["rb-lit", "rb-gl1", "rb-gl6"]) assert.ok(GROUP_MORE_LIT.includes(lit));
  assert.match(barHtml({ here: "earn", t, routes: ALL }), /data-menu="more"><summary class="rb-link rb-gl3"/);
});

test("Deposit is the bar's one orange action, and the account's menu stands beside every wallet — the bar's own, the terminal's, the portfolio's — and in a build that does not trade", () => {
  const parts = barParts({ here: null, t, routes: ALL });
  assert.match(parts.deposit, /^<a class="rb-dep" href="\/trade\?sheet=deposit" data-sheet-money="deposit" data-ref><svg class="rb-glyph"[^]*<span>Deposit<\/span><\/a>$/);
  assert.equal(barParts({ here: null, t, routes: { ...ALL, trading: false } }).deposit, "", "no Deposit where nothing trades");
  assert.equal(barParts({ here: null, t, routes: { predictions: true, trading: true } }).deposit, "", "nor without the bar by sections");
  assert.match(barHtml({ here: null, t, routes: ALL }), /<div class="rb-end"><a class="rb-dep"[^]*?<\/a><span class="rb-slot" data-slot="wallet">/, "before the wallet");
  assert.match(barParts({ here: null, t, locale: "uk", routes: ALL }).deposit, /href="\/uk\/trade\?sheet=deposit"/);
  assert.equal(DEPOSIT_HREF, "/trade?sheet=deposit");
  assert.equal(WITHDRAW_HREF, "/trade?sheet=withdraw");
  // The bar's own wallet, connected: every row. Beside a wallet that is not the bar's, or before one connects: the
  // account's places — Deposit is the orange button beside it, Disconnect that wallet's own.
  assert.deepEqual(walletRowsOf(ALL), ["portfolio", "deposit", "withdraw", "moveElysium", "history", "alerts", "disconnect"]);
  assert.deepEqual(walletRowsOf({ ...BARE, trading: true }), ["portfolio", "deposit", "withdraw", "history", "alerts", "disconnect"], "Move to Elysium only with its section");
  assert.deepEqual(walletRowsOf(ALL, "account"), ["portfolio", "withdraw", "moveElysium", "history", "alerts"]);
  assert.deepEqual(walletRowsOf({ ...ALL, trading: false }, "account"), ["portfolio", "history", "alerts"], "no trading: no money moves, Portfolio stays");
  const bar = read("../../components/bar/Bar.tsx");
  assert.match(bar, /wallet \? \(\s*<>\s*\{wallet\}\s*<AccountMenu markup=\{html\.account\} \/>\s*<\/>/, "beside the page's own wallet: the terminal, Portfolio, Bridge, Bots, Spot");
  assert.match(bar, /<WalletChip connect=\{html\.connect\} \/>\s*<AccountMenu markup=\{html\.account\} \/>/, "in a build that does not trade");
  assert.match(bar, /\(wallet \?\? <WalletChip connect=\{html\.connect\} \/>\)/, "without the bar by sections: as it was");
  const menu = read("../../components/bar/WalletMenu.tsx");
  assert.match(menu, /<span className="rb-slot" dangerouslySetInnerHTML=\{markup\.connect\} \/>\s*<AccountMenu markup=\{account\} \/>/, "before a wallet connects");
  // The pages the server writes carry it beside Connect too: Markets, the blog, Learn.
  const page = barHtml({ here: "markets", t, routes: ALL });
  assert.match(page, /<span class="rb-slot" data-slot="wallet"><a class="rb-connect"[^]*?<\/a><\/span><details class="rb-pop rb-wm rb-acm" data-pop><summary class="rb-chip" title="Portfolio">/);
  const rows = (html) => [...html.slice(html.indexOf("rb-acm")).matchAll(/<b>([^<]+)<\/b>/g)].slice(0, 5).map((m) => m[1]);
  assert.deepEqual(rows(page), ["Portfolio", "Withdraw", "Move to Elysium", "History", "Alerts"]);
  assert.match(page, /<a class="rb-di" href="\/trade\?sheet=withdraw" data-ref data-sheet-money="withdraw">/);
  assert.match(page, /<button type="button" class="rb-di" data-pop-open="rb-gear">[^]*?<b>Alerts<\/b>/, "the gear's alerts where the page has no notifications screen");
  assert.match(barHtml({ here: null, t, routes: ALL, notify: true }), /<button type="button" class="rb-di" data-notify-open aria-haspopup="dialog">[^]*?<b>Alerts<\/b>/);
  assert.match(barHtml({ here: "portfolio", t, routes: ALL }), /<a class="rb-di" href="\/portfolio" data-place="portfolio" aria-current="page">/);
  // The bar's own wallet, connected: every row, Disconnect a button its menu answers.
  assert.match(barParts({ here: null, t, routes: ALL }).walletRows, /<button type="button" class="rb-di rb-di-out" data-wallet-out>[^]*<b>Disconnect<\/b>/);
  assert.equal(barParts({ here: null, t, routes: { ...ALL, trading: false } }).walletRows, "", "no wallet of the bar's own where nothing trades");
  assert.equal(barParts({ here: null, t, routes: { predictions: true } }).account, "", "nor any of it without the bar by sections");
  assert.doesNotMatch(menu, /from '@\/lib\/(?:trading|wallet)/, "the wallet's code only on Disconnect, by import()");
  assert.match(menu, /process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' \? \(\) => import\('@\/lib\/wallet\/store'\) : null/);
  // The address stays in a phone's slim row, its menu a sheet from the bottom edge; the account's menu is Me there.
  assert.match(GROUPS_CSS, /@media \(max-width:899px\)\{\.rb-dep,\.rb-acm\{display:none\}/);
  assert.doesNotMatch(GROUPS_CSS, /\.rb-wm\{display:none\}|\.rb-wm\}|,\.rb-wm\{display:none/);
  // The terminal opens the windows asked for — by address, and Deposit and Withdraw in place — only in the bar by sections.
  const terminal = read("../../components/bar/terminal.ts");
  assert.match(terminal, /NAV_GROUPS && \(sheet === 'deposit' \|\| sheet === 'withdraw'\)/);
  assert.match(terminal, /closest\?\.<HTMLAnchorElement>\('\.rb a\[data-sheet-money\]'\)/);
});

test("a bot's start from the Bots menu opens on the terminal even before its Bots section is drawn: kept until the section takes it, once", () => {
  assert.equal(BOTS_START_EVENT, "rxn:bots-start");
  assert.equal(takeStart(), null, "none asked");
  askStart("grid", 1000);
  assert.equal(takeStart(2000), "grid", "the section, drawn a second later, takes it");
  assert.equal(takeStart(2000), null, "once");
  askStart("dca", 1000);
  assert.equal(takeStart(1000 + 11_000), null, "a start nobody took soon after is let go");
  const terminal = read("../../components/bar/terminal.ts");
  assert.match(terminal, /askStart\(started\.dataset\.start\);\s*useSection\.getState\(\)\.go\('bots'\);/, "asked before the section is switched to");
  const bots = read("../../components/phone/bots/Bots.tsx");
  assert.match(bots, /show\(takeStart\(\) \?\? named\);/, "the section takes it as it is drawn");
  assert.match(bots, /window\.addEventListener\(BOTS_START_EVENT, hear\)/, "and while it is drawn");
  assert.match(bots, /useEffect\(\(\) => \{\s*if \(!NAV_GROUPS\) return;\s*const show/, "only in the bar by sections: no `?start=` without it");
});

test("Perpetuals and the Scalp desk: the desk opens on the view asked for, Perpetuals leaves the Scalp desk and keeps any other view", () => {
  assert.match(read("../window/store.ts"), new RegExp(`const VIEW_STORE_KEY = '${VIEW_KEY.replace(/\./g, "\\.")}';`), "the desk's own key");
  assert.equal(viewFor("scalp", "trade"), "scalp");
  assert.equal(viewFor("scalp", null), "scalp");
  assert.equal(viewFor("scalp", "scalp"), null);
  assert.equal(viewFor("perps", "scalp"), "trade", "Perpetuals after the Scalp desk: the trade view, not Scalp forever");
  assert.equal(viewFor("perps", "research"), null, "a view the person chose stays theirs");
  assert.equal(viewFor("perps", null), null);
  assert.equal(viewFor("other", "scalp"), null);
  const bar = read("../../components/bar/Bar.tsx");
  assert.match(bar, /useIsoLayout\(\(\) => \{\s*if \(!GROUPED\) return;\s*const url = new URL\(location\.href\);\s*const asked = url\.searchParams\.get\('view'\);/, "only in the bar by sections");
  // On the terminal Perpetuals is the section in place, but from the Scalp desk it goes as a link: the desk opens anew.
  assert.match(read("../../components/bar/terminal.ts"), /place === 'trade' && leavesScalp\(link\)/);
});

test("without RXN_NAV_GROUPS every address and every click is as before: what the bar by sections reads and does stands behind it", () => {
  const terminal = read("../../components/bar/terminal.ts");
  assert.match(terminal, /if \(NAV_GROUPS\) \{\s*\/\/ Deposit/, "Deposit, Withdraw and a bot's start in place");
  assert.match(terminal, /if \(NAV_GROUPS && link && \(\(place === 'bots'/);
  // The script lays out the bar's menus as before where the row is not by sections.
  assert.match(BAR_SCRIPT, /function fit\(d\)\{var p=d\.querySelector\(':scope>\.rb-panel'\);if\(!p\|\|!document\.querySelector\('\.rb-groups'\)/);
  // «My bots» counts only while Demo is on: a live bot is counted on its own page.
  assert.match(read("../../components/bar/Bar.tsx"), /if \(usePractice\.getState\(\)\.on\) \{\s*try \{\s*n = keptBots/);
  const plain = barHtml({ here: "trade", t, routes: { predictions: true, bridge: true } });
  assert.ok(!/rb-groups|rb-dep|data-menu|data-start|data-sheet-money|rb-acm|view=/.test(plain));
});

test("a phone: four tabs and More; Bots opens Bots | Agents; More holds Earn, Elysium and Rewards by section", () => {
  const FULL = { ...ALL, journal: true, screener: true };
  assert.deepEqual(tabsOf(FULL).map((tab) => tab.id), ["markets", "trade", "screener", "predictions"], "four tabs, then More");
  assert.deepEqual(toolsOf(FULL).map((link) => link.id), ["journal", "bots", "bridge", "rewards"], "More's row of tools, under the account's row");
  assert.deepEqual(sheetGroupsOf(ALL).map(([g, items]) => [g, items.map((i) => i.id)]), [
    ["earn", ["hlp", "stakeHype", "traderVaults"]],
    ["elysium", ["elysiumHome", "discover", "swap", "elysiumLeaders"]],
    ["rewards", ["rewardsHome", "missions", "daily", "score", "league", "referrals", "partners", "points", "leaderboard"]],
  ]);
  assert.deepEqual(sheetGroupsOf(BARE).map(([g]) => g), ["rewards"], "Earn and Elysium only where they are built");
  const html = barHtml({ here: null, t, routes: FULL });
  const sheet = html.slice(html.indexOf('<div class="rb-sheet"'));
  assert.match(sheet, /<div class="rb-sgroup" data-sheet-group="earn"><p class="rb-h">Earn<\/p><div class="rb-rows"><a class="rb-srow" href="\/earn#hlp">/);
  assert.match(sheet, /data-sheet-group="rewards"><p class="rb-h">Rewards<\/p>/);
  // In sight: the account's row, then the tools in one row — the Rewards page among them, so its section does
  // not say it again.
  assert.match(sheet, /<div class="rb-sheet-in"><a class="rb-acct" href="\/portfolio" data-place="portfolio">.*?<\/a><div class="rb-tools"><a class="rb-srow rb-tool" href="\/journal" data-place="journal">.*?<\/a><a class="rb-srow rb-tool" href="\/bots" data-place="bots">.*?<\/a><a class="rb-srow rb-tool" href="\/bridge"[^>]*>.*?<\/a><a class="rb-srow rb-tool" href="\/rewards\/hub" data-place="rewards">/);
  const rest = sheet.slice(sheet.indexOf('<details class="rb-all">'));
  assert.ok(rest.includes('data-sheet-group="earn"') && rest.includes('data-sheet-group="rewards"'), "the sections stand under «Everything else»");
  assert.doesNotMatch(rest, /href="\/rewards\/hub"|href="\/bridge"|href="\/learn"|href="\/support"|href="\/journal"|href="\/portfolio"/, "nothing in sight above is said twice");
  // What else the desk holds: Spot where built, Apps, Docs, Blog; the footer's places; X and Telegram.
  assert.match(rest, /<div class="rb-rows">(<a class="rb-srow" href="\/(spot|apps|docs|news)"[^]*?<\/a>){4}<\/div>/);
  const bots = read("../../components/phone/bots/Bots.tsx");
  assert.match(bots, /const segments = NAV_GROUPS && phone;/, "the segments on a phone only: a desk has the bar's Agents");
  assert.match(bots, /\.filter\(\(start\) => !\(NAV_GROUPS && start\.id === 'agent'\)\)/, "the agents are a section of their own");
});

test("a phone's Bots — More's first tool since the bots' own page where the bar by sections serves it — in every language — else the terminal's Bots", () => {
  const tab = (routes) => toolsOf(routes).find((x) => x.id === "bots");
  assert.equal(tab(ALL).href, "/bots", "the same page the desk's My bots opens");
  assert.equal(tab(ALL).href, groupsOf(ALL).bots.items.find((i) => i.id === "myBots").href);
  assert.equal(tab({ ...ALL, botsPage: false }).href, "/trade?tab=bots", "no page served: the terminal's Bots, as before");
  assert.equal(tab({ ...ALL, groups: false }).href, "/trade?tab=bots", "without the bar by sections a link to the page could not leave the terminal");
  assert.equal(tab(BARE).href, "/trade?tab=bots");
  assert.ok(moreHolds(ALL).includes("bots") && moreHolds(ALL).includes("agents"), "More lit on the bots' and the agents' pages");
  // Drawn: the tool's own address in the page's language, lit on the page itself, and never one the terminal keeps for itself.
  const foot = (locale, here) => {
    const html = barHtml({ here, t, locale, routes: ALL });
    return html.slice(html.indexOf('<nav class="rb-tabs"'));
  };
  assert.match(foot("en", null), /<a class="rb-srow rb-tool" href="\/bots" data-place="bots">/);
  assert.doesNotMatch(foot("en", null), /href="\/bots"[^>]*data-ref/, "the page is no address of the terminal");
  // In another language the tool and the menu's My bots lead to one address: the page's own while the bar keeps it at one.
  const myBots = (locale) => barHtml({ here: null, t, locale, routes: ALL }).match(/<a class="rb-di" href="([^"]+)" data-place="bots"/)?.[1];
  assert.ok(myBots("uk"), "the menu's My bots is drawn");
  assert.equal(foot("uk", null).match(/<a class="rb-srow rb-tool" href="([^"]+)" data-place="bots"/)?.[1], myBots("uk"));
  assert.match(foot("en", placeOf("/bots", "", ALL)), /<a class="rb-srow rb-tool" href="\/bots" data-place="bots" aria-current="page">/);
  assert.match(foot("en", placeOf("/bots", "", ALL)), /class="rb-tab rb-lit" data-sheet data-tab="more"/, "and More lit with it");
  // In the terminal a Bots link that leads out of it goes as a link with the bar by sections (`components/bar/terminal.ts`).
  assert.match(read("../../components/bar/terminal.ts"), /\(place === 'bots' && !inTerminal\(link\)\)/);
});

test("the menus open by hover and by click, walk by the keyboard, and close by a click away — one small script, the same on every page", () => {
  // Hover only with a mouse that hovers; a click on a hovered section keeps it open.
  assert.match(BAR_SCRIPT, /matchMedia\('\(hover:hover\) and \(pointer:fine\)'\)/);
  assert.match(BAR_SCRIPT, /e\.pointerType!=='mouse'/);
  assert.match(BAR_SCRIPT, /closest\(M\+'\[data-hover\]>summary'\),o;if\(b\)\{e\.preventDefault\(\);b\.parentNode\.removeAttribute\('data-hover'\)/);
  // ← → walk the row, ↓ ↑ Home End a menu's items; Escape and a click away as every menu of the bar.
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"]) assert.ok(BAR_SCRIPT.includes(`'${key}'`), key);
  assert.match(BAR_SCRIPT, /if\(e\.key!=='Escape'\)return/);
  assert.match(BAR_SCRIPT, /if\(!t\.closest\('details\[data-pop\]'\)\)shut\(\)/);
  assert.doesNotThrow(() => new Function(BAR_SCRIPT));
});

test("My bots counts the Demo bots this browser runs (only while Demo is on); the wallet's head says the account's value as the portfolio does — never a zero for an unread one", async () => {
  assert.equal(KEPT_GRIDS, PRACTICE_GRID_KEY);
  assert.equal(KEPT_BOTS, PRACTICE_BOTS_KEY);
  const store = { [KEPT_GRIDS]: JSON.stringify({ BTC: { state: "running" }, ETH: { state: "stopped" }, SOL: { state: "stopping" } }), [KEPT_BOTS]: JSON.stringify({ HYPE: { status: "paused" }, BTC: { status: "stopped" } }) };
  assert.equal(keptBots((k) => store[k] ?? null), 3);
  assert.equal(keptBots(() => null), 0);
  assert.equal(keptBots(() => "{not json"), 0);
  assert.equal(keptBots(() => "[1,2]"), 0);
  const answer = (body, ok = true) => async () => ({ ok, json: async () => body });
  const at = (v) => [[1, v]];
  const history = [["day", { accountValueHistory: at(1240.5), pnlHistory: at(0), vlm: "0" }], ["week", { accountValueHistory: at(1240.5), pnlHistory: at(0), vlm: "0" }], ["month", { accountValueHistory: at(1240.5), pnlHistory: at(0), vlm: "0" }], ["allTime", { accountValueHistory: at(1240.5), pnlHistory: at(0), vlm: "0" }]];
  assert.equal(await readValue("0xabc", answer(history)), 1240.5);
  assert.equal(await readValue("0xabc", answer(history, false)), null, "a refusal: no figure");
  assert.equal(await readValue("0xabc", answer({ nope: 1 })), null, "another shape: no figure");
  assert.equal(await readValue("0xabc", async () => { throw new Error("offline"); }), null);
  assert.equal(dollars(1240.5), "$1,240.50");
  assert.equal(dollars(-3), "−$3.00");
});

test("every live language names every section, item and wallet row of the menu", () => {
  for (const locale of LIVE_LOCALES) {
    const tt = getT(locale, "chrome");
    const html = barHtml({ here: null, t: tt, locale, routes: ALL });
    assert.ok(!/menu\.|nav\.(spot|earn|elysium|rewards)/.test(html), `${locale}: a key left in the markup`);
    for (const key of ["menu.soon", "menu.new", "menu.running", "menu.deposit", "menu.wallet.label", "menu.wallet.account", "menu.wallet.value", "menu.wallet.disconnect", "menu.segments"]) assert.ok(tt(key) && tt(key) !== key, `${locale}: ${key}`);
  }
});

test("Rewards links Missions, Daily Call, the trader score and the leagues only where each is served — marked New, never a Soon that leads to a 404", () => {
  const ids = (routes) => groupsOf(routes).rewards.items.map((i) => i.id);
  const GROWTH = ["missions", "daily", "score", "league"];
  const base = { predictions: true, groups: true, rewards: true, listed: ALL_LISTED };
  assert.deepEqual(ids(base).filter((id) => GROWTH.includes(id)), [], "off: none of them");
  const on = groupsOf({ ...base, missions: true, daily: true, score: true, league: true }).rewards.items;
  assert.deepEqual(on.slice(0, 5).map((i) => i.id), ["rewardsHome", ...GROWTH]);
  for (const id of GROWTH) {
    const item = on.find((i) => i.id === id);
    assert.equal(item.badge, "new");
    assert.ok(item.href, `${id} leads somewhere`);
    assert.ok(isLocalizedPath(item.href), `${id}: ${item.href} is in every language`);
  }
  // The same addresses the pages themselves serve (`lib/missions/page.ts`, `lib/daily/page.ts`, `lib/score/paths.ts`, `lib/league/page.ts`).
  assert.equal(on.find((i) => i.id === "missions").href, "/rewards/missions");
  assert.equal(on.find((i) => i.id === "daily").href, "/daily");
  assert.equal(on.find((i) => i.id === "score").href, "/score");
  assert.equal(on.find((i) => i.id === "league").href, "/rewards/league");
  // Each on its own: the leagues switched on alone add only themselves.
  assert.deepEqual(ids({ ...base, league: true }).filter((id) => GROWTH.includes(id)), ["league"]);
  // A phone's More shows the same, by section.
  const sheet = sheetGroupsOf({ ...base, missions: true, daily: true, score: true, league: true }).find(([g]) => g === "rewards")[1].map((i) => i.id);
  for (const id of GROWTH) assert.ok(sheet.includes(id), `More: ${id}`);
  // Every language names them, with a line.
  for (const locale of LIVE_LOCALES) {
    const tt = getT(locale, "chrome");
    for (const id of GROWTH) {
      assert.ok(tt(`menu.items.${id}.name`) !== `menu.items.${id}.name`, `${locale}: ${id} name`);
      assert.ok(tt(`menu.items.${id}.line`) !== `menu.items.${id}.line`, `${locale}: ${id} line`);
    }
  }
});

test("the phone's Bots tab and the bar's Bots and Agents lead to their pages in the page's language — never the English page from /uk/trade", () => {
  // Every page the two sections open is a page every language has, so the tab, the menu and the language menu keep the language.
  for (const key of ["bots", "agents"])
    for (const item of groupsOf(ALL)[key].items.filter((i) => i.href?.startsWith("/") && !i.href.startsWith("/trade"))) {
      const path = item.href.split(/[?#]/)[0];
      assert.ok(isLocalizedPath(path), `${key}.${item.id}: ${path} is in every language`);
    }
  for (const path of [BOTS_PAGE_PATH, NEW_GRID_PATH, ARENA_PATH, VERSUS_PATH, AGENT_CONNECT_PATH]) assert.ok(LOCALIZED_PAGES.includes(path), path);
  const tab = toolsOf(ALL).find((x) => x.id === "bots");
  assert.equal(tab.href, BOTS_PAGE_PATH);
  for (const locale of PREFIXED_LOCALES.filter((l) => LIVE_LOCALES.includes(l))) {
    assert.equal(inLocale(tab.href, locale), `/${locale}/bots`, locale);
    const html = barHtml({ here: "trade", t: getT(locale, "chrome"), routes: ALL, locale });
    assert.match(html, new RegExp(`class="rb-srow rb-tool" href="/${locale}/bots" data-place="bots"`), `${locale}: More's Bots from its own /trade`);
    assert.equal(inLocale(`${NEW_GRID_PATH}?coin=BTC`, locale), `/${locale}/bots/new/grid?coin=BTC`);
  }
  // Where the page is not served the tool is the terminal's Bots, in the language as before.
  assert.equal(inLocale(toolsOf({ ...ALL, botsPage: false }).find((x) => x.id === "bots").href, "uk"), "/uk/trade?tab=bots");
});

test("Rewards shows its page and Referrals only — a served growth place waits for the operator's word after its test", () => {
  // 26.11.2026, the operator: «позабирати звідси, щоб не було видно … Залишити реферали. Там і всі винагороди можна».
  assert.deepEqual(REWARDS_LISTED, [], "nothing listed yet");
  const served = { predictions: true, groups: true, rewards: true, season: false, missions: true, daily: true, score: true, league: true, giveaway: true, creators: true };
  assert.deepEqual(ids(groupsOf(served).rewards), ["rewardsHome", "referrals"], "the menu: the Rewards page and Referrals");
  assert.deepEqual(sheetGroupsOf(served).find(([g]) => g === "rewards")[1].map((i) => i.id), ["rewardsHome", "referrals"], "a phone's Me: the same");
  // Listing one opens exactly that one, where it is served — and never one that is not.
  assert.deepEqual(ids(groupsOf({ ...served, listed: ["daily"] }).rewards), ["rewardsHome", "daily", "referrals"]);
  assert.deepEqual(ids(groupsOf({ ...served, daily: false, listed: ["daily"] }).rewards), ["rewardsHome", "referrals"]);
  assert.deepEqual(ids(groupsOf({ ...served, listed: ["partners"] }).rewards), ["rewardsHome", "referrals", "partners"]);
  // Earn's section waits too: not in the row, not in a phone's Me, not in the footer — its page stays at /earn.
  const earnOn = { ...served, earn: true };
  assert.ok(!("earn" in groupsOf(earnOn)), "no Earn section");
  assert.ok(!rowOf(earnOn).some((e) => keyOf(e) === "earn"), "not in the row");
  assert.ok(!sheetGroupsOf(earnOn).some(([g]) => g === "earn"), "not in Me");
  assert.ok("earn" in groupsOf({ ...earnOn, listed: ["earn"] }), "listed: there again");
  // The pages stay served at their addresses and light Rewards there — only nothing leads to them.
  assert.equal(placeOf("/daily", "", served), "rewards");
  // The Rewards page agrees with the menu.
  const page = hubOf({ missions: true, daily: true, forecast: true, score: true, league: true, cup: true, referrals: true, season: false });
  assert.deepEqual([...page.today, ...page.more].map((p) => p.id), ["referrals"]);
});

test("the journal stands beside Markets, and on a phone first of More's tools — only where the build serves its page", () => {
  assert.deepEqual(rowOf({ ...BARE, journal: true }).map(keyOf), ["trade", "markets", "journal", "bots", "agents", "rewards", "more"]);
  assert.ok(!rowOf(BARE).some((e) => e.kind === "link" && e.link.id === "journal"), "off: the row as it was");
  assert.equal(placeOf("/journal", "", { ...BARE, journal: true }), "journal");
  assert.equal(placeOf("/journal", "", BARE), null, "off: the address is the 404 and stands under nothing");
  const t = getT("en", "chrome");
  const on = barHtml({ here: "journal", t, routes: { ...BARE, journal: true } });
  assert.match(on, /<a class="rb-link[^"]*" href="\/journal" data-place="journal" aria-current="page"/);
  assert.match(on, /<a class="rb-srow rb-tool" href="\/journal" data-place="journal" aria-current="page">/, "a phone: first of More's tools, lit on its page");
  assert.match(on, /class="rb-tab rb-lit" data-sheet data-tab="more" data-holds="[^"]*\bjournal\b/, "and More lit with it");
  const off = barHtml({ here: "markets", t, routes: BARE });
  assert.doesNotMatch(off, /href="\/journal"/);
});
