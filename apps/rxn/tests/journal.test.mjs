/**
 * The trader journal and the week's mirror behind `RXN_JOURNAL`, off by default: without it rxn.gg/portfolio is
 * as it was — no mirror, the Journal's two tabs alone and opening on the orders, none of its words in the browser, none of
 * its marks in a build, `/api/journal/news` the site's 404; with it, every figure the engine's.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { browserMessages } from "../i18n/messages/index.ts";
import { buildEnv, JOURNAL } from "../lib/network.ts";
import { journalMirror, journalOf } from "../engine/trade-journal.ts";
import { useJournalView } from "../lib/portfolio/journal-view.ts";
import { serveHeadlines } from "../lib/portfolio/headlines.ts";
import { journalAccountOf, marketShelf, mirrorOf, rowsOf } from "../lib/portfolio/trader-journal.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** The app's files (`app`, `components`, `lib`) whose imports match `pattern`. */
function importersOf(pattern) {
  const names = [];
  const walk = (dir) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const path = join(dir, name);
      if (name === "node_modules" || name.startsWith(".")) continue;
      if (statSync(join(ROOT, path)).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name) && pattern.test(read(path))) names.push(path.replaceAll("\\", "/"));
    }
  };
  for (const dir of ["app", "components", "lib"]) walk(dir);
  return names;
}

const OWNER = "0x00000000000000000000000000000000000e4a01";
const HOUR = 3_600_000;
/** Thursday 12 Nov 2026, 14:20 UTC. */
const NOW = Date.UTC(2026, 10, 12, 14, 20);
let tid = 1;
const fill = (coin, side, px, sz, time, start, dir, pnl = 0) => ({ coin, px: String(px), sz: String(sz), side, time, startPosition: String(start), dir, closedPnl: String(pnl), hash: `0x${"3".repeat(64)}`, oid: tid, tid: tid++, crossed: true, fee: "0.5", builderFee: "0", feeToken: "USDC" });
/** Two closed BTC longs of the person's own, and an open HYPE short. */
const FILLS = [
  fill("BTC", "B", 96_000, 0.1, NOW - 5 * HOUR, 0, "Open Long"),
  fill("BTC", "A", 95_000, 0.1, NOW - 4.5 * HOUR, 0.1, "Close Long", -100),
  fill("BTC", "B", 94_800, 0.1, NOW - 3 * HOUR, 0, "Open Long"),
  fill("BTC", "A", 94_300, 0.1, NOW - 2 * HOUR, 0.1, "Close Long", -50),
  fill("HYPE", "A", 41, 10, NOW - HOUR, 0, "Open Short"),
];

test("off by default: rxn.gg's build names nothing, this test's process names nothing", () => {
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: "0x00000000000000000000000000000000000000b1" }).NEXT_PUBLIC_RXN_JOURNAL, "off");
  assert.equal(JOURNAL, false);
  assert.equal(useJournalView.getState().tab, "orders", "the Journal opens on the orders, as it did");
});

test("the page reaches the journal only through two doors, each behind the flag — so a build without it carries none", () => {
  /* Who imports the journal's component or its reads: the two doors, the component itself, and the archive's type. */
  const names = importersOf(/(?:from |import\()'[^']*(?:TraderJournal|trader-journal|journal-notes)(?:\.tsx?)?'/);
  assert.deepEqual(names.sort(), ["components/portfolio/Body.tsx", "components/portfolio/Journal.tsx", "components/portfolio/TraderJournal.tsx", "lib/portfolio/headlines.ts", "lib/portfolio/journal-result.ts"].sort());
  assert.match(read("lib/portfolio/headlines.ts"), /^import type \{ Headline \} from '\.\/trader-journal\.ts';$/m, "a type only: nothing of it in the archive's route");
  assert.match(read("lib/portfolio/journal-result.ts"), /^import type \{ FundingState \} from '\.\/trader-journal\.ts';$/m, "the result's words: a type only");
  /* The result's words are the journal's alone: only the component reads them. */
  assert.deepEqual(importersOf(/(?:from |import\()'[^']*journal-result(?:\.ts)?'/), ["components/portfolio/TraderJournal.tsx"]);
  /* Each door's import of the component stands behind the flag; that the bundle then holds none of it is the build's test below. */
  for (const door of ["components/portfolio/Body.tsx", "components/portfolio/Journal.tsx"]) {
    const lines = read(door).split("\n").filter((l) => l.includes("import('./TraderJournal')"));
    assert.ok(lines.length > 0, door);
    for (const line of lines) assert.ok(line.includes("process.env.NEXT_PUBLIC_RXN_JOURNAL === 'on' ? dynamic("), `${door}: ${line.trim()}`);
  }
});

test("one source of plans: only the ticket writes the journal's entries and only the journal reads them", () => {
  /* How a sent trade's entry lands there and shows its plan is run for real in `lib/plan/journal-entries.test.mjs`. */
  /* The journal: rxn.gg/portfolio's and the journal's own page, behind its own flag. */
  assert.deepEqual(importersOf(/(?:from |import\()'[^']*journal-entries(?:\.ts)?'/).sort(), ["components/plan/usePlanTicket.ts", "components/portfolio/TraderJournal.tsx", "lib/portfolio/journal-client.ts"]);
});

test("no figure is counted in the page: the rows and the mirror it shows are the engine's, the funding with them", () => {
  const funding = [
    { time: NOW - 2 * HOUR - 30 * 60_000, coin: "BTC", usdc: -4, size: 0.1, rate: 0.0001 },
    { time: NOW - 30 * 60_000, coin: "HYPE", usdc: 0.5, size: -10, rate: 0.0001 },
  ];
  const account = journalAccountOf(FILLS, OWNER, NOW, { rows: funding, read: [{ from: NOW - 6 * HOUR, to: NOW }] });
  assert.equal(account.funded.size, account.own.length, "every hour of every trade read: each carries its funding");
  const ready = new Set(account.own.map((o) => o.trade.id));
  const shelf = marketShelf();
  const rows = rowsOf(account, ready, [], {}, shelf);
  assert.deepEqual(rows, journalOf({ trades: account.own, market: { candles: Object.fromEntries([...new Set(account.own.map((o) => o.trade.coin))].map((c) => [c, { "1h": [], "4h": [], "1d": [] }])), funding: Object.fromEntries([...new Set(account.own.map((o) => o.trade.coin))].map((c) => [c, []])), headlines: [] }, exits: account.exits, kept: [], notes: {} }));
  assert.deepEqual(mirrorOf(account, ready, [], shelf, NOW, () => 0), journalMirror(rows, account.exits, NOW, () => 0));
  const btc = rows.find((r) => r.trade.coin === "BTC" && r.trade.openedAt === NOW - 3 * HOUR);
  assert.equal(btc.trade.funding, -4, "the hour it was open: on its trade");
  assert.ok(Math.abs(btc.trade.net - (-50 - 1 - 4)) < 1e-9, "its result after both fees and the funding");
});

test("its words ride only with the flag", () => {
  for (const locale of ["en", "uk", "ja"]) {
    assert.deepEqual(browserMessages(locale, true).journal, {}, `${locale}: the default build`);
    assert.deepEqual(browserMessages(locale, false, false, true, false, false, false, false, false, false).journal, {}, `${locale}: flag off`);
    assert.ok(browserMessages(locale, false, false, true, false, false, false, false, false, true).journal.mirror.with, `${locale}: on`);
    assert.deepEqual(browserMessages(locale, true, false, true, false, false, false, false, true, false).journal, {}, `${locale}: «My rules» on opens nothing of the journal`);
  }
  /* The site's root hands the build's flag to the words (its other flags around it change with other lines). */
  assert.match(read("components/Root.tsx"), /browserMessages\([^)]*\bJOURNAL\b[^)]*\)/);
});

test("/api/journal/news is the site's 404 without the flag, and asks the archive nothing", async () => {
  let asked = 0;
  const deps = { store: () => (asked += 1, { articles: async () => [], production: true }), now: () => new Date(), drafts: false, dev: false };
  const off = await serveHeadlines(deps, false, null);
  assert.equal(off.status, 404);
  assert.equal(asked, 0);
  /* The route itself, as the build serves it without the flag. */
  await import("./page-modules.mjs");
  const { GET } = await import("../app/api/journal/news/route.ts");
  assert.equal((await GET(new Request("https://rxn.gg/api/journal/news?lang=uk"))).status, 404);
});

/** Every browser file of a build on disk. */
function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".js")) out.push(path);
  }
  return out;
}

/** What only the journal's own code carries: its test ids. */
const MARKS = ["week-mirror", "trader-journal", "journal-note-input"];

test("a build without the flag carries none of the journal's marks; with it, all of them", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const next = join(ROOT, ".next");
  const texts = files(join(next, "static")).map((file) => readFileSync(file, "utf8"));
  const env = JSON.parse(readFileSync(join(next, "required-server-files.json"), "utf8")).config?.env ?? {};
  const carried = MARKS.filter((mark) => texts.some((text) => text.includes(mark)));
  if (env.NEXT_PUBLIC_RXN_JOURNAL === "on") assert.deepEqual(carried, MARKS, "the flag on: the whole journal is there");
  else assert.deepEqual(carried, [], `RXN_JOURNAL → ${env.NEXT_PUBLIC_RXN_JOURNAL}: not one mark of the journal`);
});

test("rxn.gg/journal is a page in every language — the language menu opens it in the one chosen, a trade's card with its query, and an English address leads whom chose another language to theirs", async () => {
  const { isLocalizedPath, switchPath, LIVE_LOCALES } = await import("../i18n/config.ts");
  const { languageDoorOf } = await import("../lib/route.ts");
  assert.equal(isLocalizedPath("/journal"), true);
  const card = "/journal?trade=SOL%3Along%3A1795741999871&place=live";
  for (const locale of LIVE_LOCALES) {
    if (locale === "en") continue;
    assert.equal(switchPath("/journal", locale), `/${locale}/journal`, locale);
    assert.equal(switchPath(card, locale), `/${locale}${card}`, `${locale}: the card's query travels`);
    assert.equal(switchPath(`/${locale}${card}`, "en"), card, `${locale} → en`);
    assert.equal(languageDoorOf(card, locale), `/${locale}${card}`, `${locale}: the English address leads to the chosen language`);
    assert.ok(existsSync(join(fileURLToPath(new URL("..", import.meta.url)), "app", locale, "journal", "page.tsx")), `${locale}: the page is there`);
  }
  assert.equal(languageDoorOf("/journal", "en"), null, "English stays");
});
