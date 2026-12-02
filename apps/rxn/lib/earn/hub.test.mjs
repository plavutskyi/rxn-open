import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { HUB, hubOf, PARTNERS_CONTACT_PATH } from "./hub.ts";
import { ALL_LISTED } from "./listed.ts";
import { DAILY_PATH, LEADERBOARD_PATH, LEAGUE_PATH, MISSIONS_PATH, POINTS_PATH, REFERRALS_PATH, SCORE_PATH } from "../places.ts";
import { isLocalizedPath, LIVE_LOCALES } from "../../i18n/config.ts";
import { DICTIONARIES } from "../../i18n/messages/index.ts";

/** Every growth place listed, as if the operator had opened each after its test (`listed.ts`): what the switches alone decide. */
const ALL = { missions: true, daily: true, score: true, league: true, referrals: true, season: true, listed: ALL_LISTED };
/** rxn.gg as it stands: the growth pages and referral links on, the leagues switched off, the season not open yet. */
const TODAY = { ...ALL, league: false, season: false };
const NONE = { missions: false, daily: false, score: false, league: false, referrals: false, season: false, listed: ALL_LISTED };

const ids = (places) => places.map((p) => p.id);
const mains = (layout) => [...layout.today, ...layout.more].filter((p) => p.main).map((p) => p.id);

test("the first row is what works today, in its order: Missions, Daily Call, the trader score, Referrals; the partner programme under it; nothing that is not open", () => {
  const layout = hubOf(TODAY);
  assert.deepEqual(ids(layout.today), ["missions", "daily", "score", "referrals"]);
  assert.deepEqual(ids(layout.more), ["partners"]);
  assert.deepEqual(Object.keys(layout), ["today", "more"], "no «Soon» line: what is not open is not named");
  assert.deepEqual(mains(layout), ["missions"], "one orange button on the page, the first card's");
  assert.deepEqual(
    [...layout.today, ...layout.more].map((p) => p.path),
    [MISSIONS_PATH, DAILY_PATH, SCORE_PATH, REFERRALS_PATH, PARTNERS_CONTACT_PATH],
  );
});

test("a page this build does not serve is not on the page at all — never a card or a «Soon» that leads to a 404", () => {
  const without = hubOf({ ...TODAY, missions: false, daily: false, score: false });
  assert.deepEqual(ids(without.today), ["referrals"]);
  assert.deepEqual(mains(without), ["referrals"], "the orange goes to the first card left");
  for (const id of ["missions", "daily", "score"]) assert.ok(!ids(without.more).includes(id), `${id}: hidden`);
  // Referral links shut: both of their places are hidden, the growth pages still lead.
  const shut = hubOf({ ...TODAY, referrals: false });
  assert.deepEqual(ids(shut.today), ["missions", "daily", "score"]);
  assert.deepEqual(ids(shut.more), []);
  // Nothing served: no card, no orange.
  const none = hubOf(NONE);
  assert.deepEqual([none.today, none.more, mains(none)], [[], [], []]);
});

test("once the season opens its two pages stand as cards under the first row; before, they are not on the page", () => {
  const open = hubOf(ALL);
  assert.deepEqual(ids(open.more), ["partners", "points", "leaderboard"]);
  assert.deepEqual(open.more.map((p) => p.path), [PARTNERS_CONTACT_PATH, POINTS_PATH, LEADERBOARD_PATH]);
  assert.ok(![...hubOf(TODAY).today, ...hubOf(TODAY).more].some((p) => p.id === "points" || p.id === "leaderboard"));
  assert.deepEqual(mains(open), ["missions"]);
  // Only the first row's first card is orange; with no first row, the first one under it.
  assert.deepEqual(mains(hubOf({ ...NONE, referrals: true })), ["referrals"]);
  assert.deepEqual(mains(hubOf({ ...NONE, season: true })), ["points"]);
});

test("the league joins the first row after the trader score where its page is served, and is nowhere where it is not", () => {
  const on = hubOf({ ...TODAY, league: true });
  assert.deepEqual(ids(on.today), ["missions", "daily", "score", "league", "referrals"]);
  assert.equal(on.today.find((p) => p.id === "league").path, LEAGUE_PATH);
  assert.deepEqual(mains(on), ["missions"], "still one orange button, the first card's");
  const off = hubOf(TODAY);
  assert.ok(!ids(off.today).includes("league") && !ids(off.more).includes("league"), "switched off: no card, no «Soon»");
  assert.deepEqual(hubOf(TODAY), hubOf({ ...TODAY, league: false }), "an unserved league changes nothing else");
  // Alone, it carries the page's one orange.
  assert.deepEqual(mains(hubOf({ ...NONE, league: true })), ["league"]);
});

test("every place has its name in every language, and every served one its line and its button; each page is one every language has", () => {
  for (const entry of HUB) assert.ok(isLocalizedPath(entry.path), `${entry.path}: the language's own page`);
  const served = new Set(HUB.filter((e) => e.id !== "points" && e.id !== "leaderboard").map((e) => e.id));
  for (const locale of LIVE_LOCALES) {
    const hub = DICTIONARIES[locale]?.rewards?.hub;
    assert.ok(hub, locale);
    assert.equal("soon" in hub, false, `${locale}: no «Soon» word on the page`);
    for (const { id } of HUB) {
      assert.ok(hub[id], `${locale}: ${id}'s name`);
      if (served.has(id)) for (const part of ["Line", "Go"]) assert.ok(hub[`${id}${part}`], `${locale}: ${id}${part}`);
    }
    for (const key of ["pointsOn", "pointsGo", "leaderboardLine", "leaderboardGo"]) assert.ok(hub[key], `${locale}: ${key}`);
  }
});

// The register's page is private and the open copy does not carry it: there this one is not run.
const REGISTER_PAGE = new URL("../../app/(site)/rewards/page.tsx", import.meta.url);
test("rxn.gg/rewards while the register is shut: the Rewards page in the same language where it is served, the site's 404 where it is not", { skip: !existsSync(REGISTER_PAGE) && "not in this copy" }, () => {
  for (const locale of LIVE_LOCALES) {
    const file = locale === "en" ? REGISTER_PAGE : new URL(`../../app/${locale}/rewards/page.tsx`, import.meta.url);
    const source = readFileSync(file, "utf8");
    const shut = source.slice(source.indexOf("if (!REGISTER_ON) {"), source.indexOf("const view = await registerPage("));
    assert.match(shut, new RegExp(`if \\(rewardsHubOn\\(process\\.env\\)\\) redirect\\(localePath\\('${locale}', REWARDS_HUB_PATH\\)\\);\\s*notFound\\(\\);`), locale);
  }
});

test("unsaid, the page lists what the operator opened after its test — 26.11.2026 Referrals alone; the season's pages once it opens", () => {
  const served = { missions: true, daily: true, forecast: true, score: true, league: true, cup: true, referrals: true, season: false };
  const layout = hubOf(served);
  assert.deepEqual(ids(layout.today), ["referrals"]);
  assert.deepEqual(ids(layout.more), [], "the partner programme's card waits too");
  assert.deepEqual(mains(layout), ["referrals"], "the one orange button is Referrals'");
  assert.deepEqual(ids(hubOf({ ...served, season: true }).more), ["points", "leaderboard"]);
  // Listing one adds exactly it, where it is served.
  assert.deepEqual(ids(hubOf({ ...served, listed: ["score"] }).today), ["score", "referrals"]);
  assert.deepEqual(ids(hubOf({ ...served, score: false, listed: ["score"] }).today), ["referrals"]);
});
