import { test } from "node:test";
import assert from "node:assert/strict";

import { BAR_SCRIPT } from "./bar/script.ts";
import { CHROME_CSS, FOOT, footerHtml, footOf, headerHtml } from "./chrome.ts";
import { ALL_LISTED } from "./earn/listed.ts";

test("the pages the server writes carry RXN's one bar and its script", () => {
  const html = headerHtml("markets");
  assert.match(html, /^<header class="rb" data-rb>/);
  assert.match(html, /<a class="rb-link" href="\/markets" data-place="markets" aria-current="page">Markets<\/a>/);
  assert.ok(html.endsWith(`<script>${BAR_SCRIPT}</script>`), "the bar's script, named by hash in the page's policy");
  assert.equal(headerHtml(null).match(/aria-current="page"/g), null, "a page of none lights none");
});

/** Every section the menu can have, open: the footer then links every page it may. */
const ALL = { predictions: true, bridge: true, season: true, groups: true, spot: true, botsPage: true, earn: true, rewards: true, missions: true, daily: true, score: true, league: true, listed: ALL_LISTED, arena: true, versus: true, sentence: true, copy: true, trading: true };

test("one footer: the menu's sections as columns — Trade, Bots and agents, Earn and rewards, Company, Help — each page once, the note", () => {
  const html = footerHtml("en", footOf(ALL));
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...html.matchAll(/<div class="rx-col"><h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Trade", "Bots and agents", "Earn and rewards", "Company", "Help"]);
  for (const href of ["/", "/trade?view=perps", "/spot", "/trade?view=scalp", "/trade?practice=1", "/markets", "/predictions", "/bridge"]) assert.ok(hrefs.includes(href), href);
  // «Create agent» is the form on /agents (a way into a page): the footer names /agents once, as My agents.
  for (const href of ["/bots", "/bots/new/grid", "/autopilot", "/agents", "/agents/arena", "/agents/arena/versus"]) assert.ok(hrefs.includes(href), href);
  for (const href of ["/earn", "/rewards/hub", "/rewards/missions", "/daily", "/score", "/rewards/league", "/referrals", "/docs/partners", "/points", "/leaderboard"]) assert.ok(hrefs.includes(href), href);
  for (const href of ["/about", "/roadmap", "/changelog", "/brand", "/news", "/apps", "/learn", "/docs", "/docs/developers", "/support", "/status", "/security", "https://x.com/rxn_gg"]) assert.ok(hrefs.includes(href), href);
  assert.match(html, /<h2>Company<\/h2><a href="\/about">About<\/a><a href="\/roadmap">Roadmap<\/a><a href="\/changelog">Changelog<\/a><a href="\/brand">Brand<\/a><a href="\/news">Blog<\/a><a href="\/apps">Apps<\/a><\/div><div class="rx-col"><h2>Help<\/h2><a href="\/learn">Learn<\/a><a href="\/docs">Docs<\/a><a href="\/docs\/developers">API<\/a><a href="\/support">Support<\/a><a href="\/status">Status<\/a><a href="\/security">Security<\/a>/);
  assert.match(footerHtml("uk", footOf(ALL)), /<a href="\/uk\/status">Статус<\/a>/);
  assert.match(html, />Referrals<\/a>/);
  assert.match(html, /<a href="\/trade\?practice=1" data-ref>Demo<\/a>/, "Demo by its own word, the terminal's links carrying the referral");
  assert.doesNotMatch(html, />Partners<|>News<|Soon|Season 1/, "one name per place, no «soon», no season of its own");
  assert.equal(hrefs.length, new Set(hrefs).size, "each once");
  for (const href of hrefs) assert.doesNotMatch(href, /#|start=/, `${href}: never a way into a page or a bot's start — a page, once`);
  assert.match(html, /Built on Hyperliquid\. Not investment advice\. Perpetual futures carry risk of loss\./);
});

test("Earn not listed — the column holds the rewards alone and says «Rewards», never «Earn and rewards»", () => {
  const { listed, ...unlisted } = ALL;
  const html = footerHtml("en", footOf(unlisted));
  assert.deepEqual([...html.matchAll(/<div class="rx-col"><h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Trade", "Bots and agents", "Rewards", "Company", "Help"]);
  assert.ok(!/href="\/earn"/.test(html), "no Earn link");
  assert.match(footerHtml("uk", footOf(unlisted)), /<h2>Винагороди<\/h2>/);
});

test("the footer links only the pages this build has, as the menu decides: never a 404, never a Soon", async () => {
  const { groupsOf, rowOf } = await import("./bar/groups.ts");
  const links = (routes) => footOf(routes).flatMap(([, l]) => l.map(([href]) => href));
  // A build with none of the sections' pages: no Spot, Earn, Rewards page, Missions, Daily Call, score, bots' page, Predictions, Bridge.
  const bare = links({ predictions: false, season: false });
  for (const href of ["/spot", "/earn", "/rewards/hub", "/rewards/missions", "/daily", "/score", "/rewards/league", "/bots", "/bots/new/grid", "/predictions", "/bridge", "/agents/arena", "/agents/arena/versus", "/autopilot"]) assert.ok(!bare.includes(href), href);
  assert.ok(bare.includes("/trade?tab=bots"), "My bots: the terminal's Bots where the bots' page is not served");
  assert.ok(!bare.includes("/points"), "the season's points while it is «soon»: the menu says Soon, the footer says nothing");
  assert.ok(!bare.includes("/leaderboard"), "the season's table while it is «soon», as its points");
  assert.ok(links({ predictions: false, season: true }).includes("/points"), "once the season is open");
  assert.ok(links({ predictions: false, season: true }).includes("/leaderboard"), "and its table with it");
  // Every link of the footer is a link of the menu: an item with a page, a row link, or a page of More and the company's.
  for (const routes of [ALL, { predictions: false }, { predictions: true, earn: true, rewards: true }]) {
    const menu = new Set([...Object.values(groupsOf(routes)).flatMap((g) => g.items.flatMap((i) => (i.href ? [i.href.split("#")[0]] : []))), ...rowOf(routes).flatMap((e) => (e.kind === "link" ? [e.link.href] : [])), "/earn", "/roadmap", "/changelog", "/brand", "/security"]);
    for (const href of links(routes)) assert.ok(menu.has(href), `${href}: in the menu`);
  }
  // This build's footer is the menu's own build.
  assert.deepEqual(FOOT, footOf());
});

test("the style reads nothing from elsewhere and names only its own classes", () => {
  assert.doesNotMatch(CHROME_CSS, /url\(|@import/);
  for (const [, selector] of CHROME_CSS.matchAll(/(?:^|\})([^{}@]+)\{/g)) for (const part of selector.split(",")) assert.match(part.trim(), /^\.rx-/, part);
});
