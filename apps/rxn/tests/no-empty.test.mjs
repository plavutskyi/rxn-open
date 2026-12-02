/**
 * The pages a guest opens first never say «there is hardly anyone here» — no «Soon», no count of nobody, no
 * «No trade yet», no «nobody yet», no «View only» beside a button that does nothing — in any of the site's languages.
 *
 * Two layers. What every page is drawn with — the bar and its menus, the footer, the words of each language — is read
 * always. The built site is read as a guest opens it, with no wallet and no cookie, once there is a build in `.next`: the
 * test starts it (`next start`) on a free port and reads each of the pages below in every language, a redirect followed.
 * Without a build that part says so and is skipped: `npm run build`, then `node --test tests/no-empty.test.mjs`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LIVE_LOCALES, localePath } from "../i18n/config.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";
import { getT } from "../i18n/server.ts";
import { barHtml } from "../lib/bar/html.ts";
import { footOf, footerInner } from "../lib/chrome.ts";
import { GUARDED_PAGES, foundIn, foundInText } from "./no-empty.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

test("the guard itself: it finds a chip, a phrase and a name — and never a word inside another", () => {
  assert.deepEqual(foundIn("<span>Soon</span>", "en"), ["a «Soon» chip: «Soon»", "«soon»: «Soon»"]);
  assert.deepEqual(foundIn('<button aria-label="Elysium · Скоро"></button>', "uk"), ["a «Soon» chip: «Elysium · Скоро»"]);
  assert.deepEqual(foundIn("<p>Адреси скорочено. Скоріше за все.</p>", "uk"), [], "«скорочено» is no «Скоро»");
  assert.deepEqual(foundIn("<p>10 answers so far today</p>", "en"), [], "ten answers are a crowd");
  assert.ok(foundIn("<p>0 answers so far today</p>", "en").length > 0);
  assert.ok(foundIn("<p>Nobody has a 3-day streak yet.</p>", "en").length > 0);
  assert.ok(foundIn("<p>No trade yet</p>", "en").length > 0);
  assert.ok(foundIn("<span>View only</span>", "en").length > 0);
  assert.ok(foundIn("<b>即将推出</b>", "zh").length > 0);
  assert.deepEqual(foundIn('<script>self.__next_f.push([1,"Soon · Nobody has a 3-day streak yet."])</script><style>.rb-soon{}</style>', "en"), [], "not the scripts' data, not the styles");
  assert.ok(foundIn("<h1>Season 1 — soon</h1>", "en").length > 0);
  assert.ok(foundIn("<h1>Сезон 1 — скоро</h1>", "uk").length > 0);
  // A browser's visible text, one element a line.
  assert.deepEqual(foundInText("Pools\nSoon\nView on Hyperliquid", "en"), ["a «Soon» chip: «Soon»", "«soon»: «Soon»"]);
  assert.deepEqual(foundInText("Pools\nView on Hyperliquid", "en"), []);
});

/** The bar's and the footer's route lists: every section on, rxn.gg as it stands (the season not open), and none. */
const ROUTE_SETS = {
  all: { predictions: true, bridge: true, season: true, groups: true, spot: true, botsPage: true, earn: true, elysium: true, rewards: true, missions: true, daily: true, score: true, arena: true, versus: true, sentence: true, copy: true, trading: true },
  today: { predictions: true, bridge: true, season: false, groups: true, spot: true, botsPage: true, earn: true, elysium: false, rewards: true, missions: true, daily: true, score: true, arena: true, versus: true, sentence: true, copy: true, trading: true },
  bare: { predictions: false, groups: true, season: false },
  row: { predictions: true, season: false },
};

test("the bar, its menus and the footer — on every page — say none of it, in every language and every build", () => {
  for (const locale of LIVE_LOCALES) {
    const t = getT(locale, "chrome");
    for (const [name, routes] of Object.entries(ROUTE_SETS)) {
      const html = `${barHtml({ here: null, t, locale, routes })}<footer>${footerInner(locale, footOf(routes))}</footer>`;
      assert.deepEqual(foundIn(html, locale), [], `${locale}, ${name}`);
      if (routes.season === false) assert.ok(!/href="[^"]*\/(points|leaderboard)"/.test(html), `${locale}, ${name}: no link to the season's pages before it opens`);
    }
  }
});

test("what the browser draws on its own says none of it either: the bridge's networks, Earn's buttons, the agents' tabs", () => {
  const read = (path) => readFileSync(join(ROOT, path), "utf8");
  assert.doesNotMatch(read("components/trading/Bridge.tsx"), /move\.soon|elysiumSoon|data-soon/, "no «Elysium · Soon» chip in the bridge's row of networks");
  assert.doesNotMatch(read("components/earn/EarnPage.tsx"), /viewOnly|testnetFirst/, "no «View only» beside a dead button");
  assert.doesNotMatch(read("components/agents/Hub.tsx"), /tabs\.soon|onchain/, "no On-chain tab");
  assert.doesNotMatch(read("components/rewards/Hub.tsx"), /hub\.soon/, "no «Soon» line on the Rewards page");
});

test("the words a «Soon» chip, an empty board or a dead button said have left every language", () => {
  for (const locale of LIVE_LOCALES) {
    const w = DICTIONARIES[locale];
    const gone = [
      ["rewards.hub.soon", w.rewards.hub.soon],
      ["rewards.hub.cup", w.rewards.hub.cup],
      ["earn.viewOnly", w.earn.viewOnly],
      ["earn.testnetFirst", w.earn.testnetFirst],
      ["arena.hub.tabs.soon", w.arena.hub.tabs.soon],
      ["arena.hub.tabs.onchain", w.arena.hub.tabs.onchain],
      ["arena.hub.create.soon", w.arena.hub.create.soon],
      ["arena.hub.versusSoon", w.arena.hub.versusSoon],
      ["arena.live.empty", w.arena.live.empty],
      ["bridge.move.soon", w.bridge.move.soon],
      ["bridge.move.elysiumSoon", w.bridge.move.elysiumSoon],
      ["daily.noBoard", w.daily.noBoard],
      ["daily.noCrowd", w.daily.noCrowd],
      ["agents.market.idleMore", w.agents.market.idleMore],
      ["agents.creator.soon", w.agents.creator.soon],
    ];
    for (const [key, value] of gone) assert.equal(value, undefined, `${locale}: ${key}`);
    // The shelf's one example card, marked as one, in every language.
    assert.ok(w.arena.hub.example.tag && w.arena.hub.example.name && w.arena.hub.example.pitch && w.arena.hub.example.line, `${locale}: the example card`);
  }
});

const BUILT = existsSync(join(ROOT, ".next", "BUILD_ID"));

/** The season's two pages: before it opens they lead to the Rewards page, where the build has one. */
const SEASON_PAGES = ["/points", "/leaderboard"];

/** A port nobody listens on. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** The built site on a port of its own, until `stop`. */
async function startSite() {
  const port = await freePort();
  const bin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [bin, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: ROOT, env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  const until = Date.now() + 90_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`next start ended: ${log.slice(-600)}`);
    try {
      await fetch(`${base}/robots.txt`, { signal: AbortSignal.timeout(2_000) });
      break;
    } catch {
      if (Date.now() > until) {
        child.kill();
        throw new Error(`next start did not answer in 90 s: ${log.slice(-600)}`);
      }
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  return { base, stop: () => child.kill() };
}

test("the built site, as a guest opens it — no wallet, no cookie — says none of it on these pages, in every language", { skip: !BUILT && "no build in .next: run npm run build, then node --test tests/no-empty.test.mjs", timeout: 600_000 }, async (t) => {
  // The site runs with this process's environment: a page whose switch is read per request (Daily Call, Earn, the Rewards
  // page) answers only where the environment serves it — run the test with the deployment's own to read them all.
  // As this build was built: its own flags (`required-server-files.json`). Before the season opens its two pages lead to
  // the Rewards page; a build with no Rewards page has nowhere to lead them and keeps the season's one card — there the
  // two are not read, and the test says so.
  const env = JSON.parse(readFileSync(join(ROOT, ".next", "required-server-files.json"), "utf8")).config?.env ?? {};
  const seasonShut = !env.NEXT_PUBLIC_RXN_SEASON_START;
  const hub = env.NEXT_PUBLIC_RXN_REWARDS_HUB === "on";
  const pages = seasonShut && !hub ? GUARDED_PAGES.filter((page) => !SEASON_PAGES.includes(page)) : GUARDED_PAGES;
  if (pages.length < GUARDED_PAGES.length) t.diagnostic(`this build has no Rewards page: ${SEASON_PAGES.join(" and ")} keep the season's one card and are not read`);
  const site = await startSite();
  try {
    const asks = LIVE_LOCALES.flatMap((locale) => pages.map((page) => ({ locale, page, url: `${site.base}${localePath(locale, page)}` })));
    const failures = [];
    const served = new Set();
    // A few at a time: the pages that read the venue do it on the server.
    for (let i = 0; i < asks.length; i += 6) {
      await Promise.all(
        asks.slice(i, i + 6).map(async ({ locale, page, url }) => {
          const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
          const html = await res.text();
          assert.ok(res.status < 500, `${url}: ${res.status}`);
          if (res.status === 200) served.add(page);
          for (const found of foundIn(html, locale)) failures.push(`${locale} ${page} → ${new URL(res.url).pathname}: ${found}`);
        }),
      );
    }
    const shut = pages.filter((page) => !served.has(page));
    t.diagnostic(shut.length ? `not served by this build and environment (404): ${shut.join(", ")}` : "every page served");
    assert.deepEqual(failures, []);
    // The season's two pages lead to the Rewards page while the season is not open, in every language.
    if (seasonShut && hub) {
      for (const locale of LIVE_LOCALES) {
        for (const page of SEASON_PAGES) {
          const res = await fetch(`${site.base}${localePath(locale, page)}`, { redirect: "manual" });
          assert.ok([307, 308].includes(res.status), `${locale} ${page}: ${res.status}`);
          assert.equal(new URL(res.headers.get("location"), site.base).pathname, localePath(locale, "/rewards/hub"), `${locale} ${page}`);
        }
      }
    }
  } finally {
    site.stop();
  }
});
