import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { isRef, refOf } from "../ref.ts";
import { drawPointsCard, POINTS_FORMATS } from "../points/card.ts";
import { pointsBannedIn } from "../points/view.ts";
import POINTS from "../../i18n/messages/en/points.ts";
import { formatOf } from "../../i18n/format.ts";
import { translator } from "../../i18n/t.ts";
import { boardCardWords, boardFileName, boardPost, dollarsWord, isTab, linesOf, noteOf, PAST, parseBoards, placeOf, pnlWord, shareLink, TAB_RULES, TABS, traderCardWords, traderLines, traderPlace, traderPost } from "./view.ts";
import LEADERBOARD_WORDS from "../../i18n/messages/en/leaderboard.ts";

// The English dictionary's words: what the page says in English.
const SAY = { t: translator("en", { leaderboard: LEADERBOARD_WORDS }, "leaderboard"), p: translator("en", { points: POINTS }, "points"), f: formatOf("en") };
const DISCLAIMER = POINTS.disclaimer;

const A = `0x${"a".repeat(40)}`;
const B = `0x${"b".repeat(40)}`;
const C = `0x${"c".repeat(40)}`;
// The page's view as `apps/rxn-points` writes it (`boards.ts` `boardsOf`).
const file = {
  v: 1,
  season: 1,
  week: 3,
  weeks: 12,
  label: "2026-W47",
  from: "2026-11-16",
  to: "2026-11-22",
  rules: "b1",
  points: "s1.1",
  journal: "x",
  note: DISCLAIMER,
  past: PAST,
  boards: {
    points: { of: 3, rows: [[A, 1_234_567, 1, 20_000], [B, 50_000, 2, 0], [C, 50_000, 2, 125]] },
    pnl: { of: 2, rows: [[B, 1, 1_234, 9], [A, 2, -310, 5]] },
    quality: { of: 1, rows: [[C, 1, 213, 450, 6]] },
  },
};

test("the tables file read as the page reads it; anything malformed is no file", () => {
  const boards = parseBoards(file);
  assert.equal(boards.points.rows.length, 3);
  assert.deepEqual(placeOf(boards, "pnl", A), { rank: 2, of: 2, line: { address: A, rank: 2, figure: "−3.10%", aside: "5 closes", up: false } });
  assert.equal(placeOf(boards, "quality", A), null);
  const bad = (boards) => ({ ...file, boards: { ...file.boards, ...boards } });
  for (const x of [null, "x", { ...file, v: 2 }, { ...file, boards: null }, { ...file, from: "Nov 16" }, bad({ pnl: { of: 1, rows: [[B, 1, 1, 1], [A, 2, 1, 1]] } }), bad({ pnl: { of: 1, rows: [[B, 0, 1, 1]] } }), bad({ quality: { of: 1, rows: [[C, 1, 2.5, 1, 1]] } }), bad({ points: { of: 1, rows: [[A.toUpperCase(), 1, 1, 0]] } }), bad({ points: { of: 1, rows: [[A, 0, 1, 0]] } })]) assert.equal(parseBoards(x), null, JSON.stringify(x)?.slice(0, 80));
});

test("the words of each table: points, a PnL in percent, a Sortino with its drawdown", () => {
  const boards = parseBoards(file);
  assert.deepEqual(linesOf(boards, "points")[0], { address: A, rank: 1, figure: "1,234,567", aside: "+20,000", up: null });
  assert.deepEqual(linesOf(boards, "pnl")[0], { address: B, rank: 1, figure: "+12.34%", aside: "9 closes", up: true });
  assert.deepEqual(linesOf(boards, "quality")[0], { address: C, rank: 1, figure: "2.13", aside: "DD 4.5%", up: null });
  assert.equal(pnlWord(0), "0.00%");
  assert.ok(isTab("pnl") && !isTab("airdrop"));
  assert.deepEqual(TABS.map(([t]) => t), ["points", "pnl", "quality"]);
});

test("the card and the post: no address, the note of its table, the leaderboard's own tag — in both shapes", () => {
  const boards = parseBoards(file);
  for (const [tab, who] of [["points", A], ["pnl", B], ["quality", C]]) {
    const me = placeOf(boards, tab, who);
    const words = boardCardWords(boards, tab, me, SAY);
    assert.equal(words.site, "rxn.gg/leaderboard");
    assert.equal(words.note, tab === "points" ? DISCLAIMER : PAST);
    const post = boardPost(boards, tab, me);
    assert.ok(post.endsWith(noteOf(tab)));
    for (const text of [post, ...Object.values(words).filter(Boolean)]) assert.equal(pointsBannedIn(text), null, `${tab}: ${text}`);
    for (const format of POINTS_FORMATS) {
      const said = [];
      const size = (font) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10);
      const ctx = new Proxy(
        {
          font: "10px sans-serif",
          measureText(text) {
            return { width: [...text].reduce((w, ch) => w + size(this.font) * (/[A-Z0-9%$+#,]/.test(ch) ? 0.66 : /[ .,·:]/.test(ch) ? 0.3 : 0.54), 0) };
          },
          fillText(text) {
            said.push(text);
          },
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
        },
        { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) },
      );
      const drawn = drawPointsCard(ctx, format, words, { display: "Hubot Sans", ui: "Mona Sans" });
      assert.ok(drawn.ok, `${tab} ${format}: ${JSON.stringify(drawn.texts.map((t) => [t.text, Math.round(t.box.x + t.box.w)]))}`);
      assert.ok(!said.some((t) => t.includes(who.slice(2, 8))), "no address on the card");
    }
    assert.equal(refOf(new URL(shareLink(tab)).search), "leaderboard");
  }
  assert.equal(shareLink("points"), "https://rxn.gg/leaderboard?ref=leaderboard");
  assert.equal(shareLink("pnl"), "https://rxn.gg/leaderboard?ref=leaderboard#pnl");
  assert.ok(isRef("leaderboard"));
  assert.equal(boardFileName(boards, "pnl", "16x9"), "rxn-leaderboard-s1-w3-pnl-16x9.png");
});

test("the page: built once, each table's rules behind its «i», both notes at the foot, no promise anywhere it says", () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  for (const lines of Object.values(TAB_RULES)) for (const line of lines) assert.equal(pointsBannedIn(line.replace(/\$[\d,.]+/g, "")), null, line);
  assert.ok(TAB_RULES.pnl.some((l) => /a loss left open still counts/.test(l)));
  assert.match(read("app/(site)/leaderboard/page.tsx"), /export const dynamic = 'error'/);
  const shell = read("components/leaderboard/Leaderboard.tsx");
  // Before the season opens: the Rewards page where the build serves it, else the season's one page (`SeasonSoonPage`) with its own note; the open page keeps both notes.
  assert.match(shell, /if \(!SEASON_OPEN\) \{\s*if \(REWARDS_HUB\) redirect\(localePath\(locale, REWARDS_HUB_PATH\)\);\s*return <SeasonSoonPage locale=\{locale\} \/>;\s*\}/);
  assert.match(shell, /<p className=\{l\.note\}>\{`\$\{p\('disclaimer'\)\}\$\{CLOSE_UP\.has\(locale\) \? '' : ' '\}\$\{t\('past'\)\}`\}<\/p>/);
  assert.match(shell, /<SiteHeader here="leaderboard" quiet \/>/, "RXN's one bar, the leaderboard lit as itself");
  const boards = read("components/leaderboard/Boards.tsx");
  assert.match(boards, /'rule1', 'rule2', 'rule3', 'rule4'/, "how the traders' tables count, behind its «i»");
  assert.doesNotMatch(boards, /—<\/span>|>—</, "never a row of dashes: no file yet is one honest card");
  for (const line of [1, 2, 3, 4].map((n) => LEADERBOARD_WORDS[`rule${n}`])) assert.equal(pointsBannedIn(line.replace(/\$[\d,.]+/g, "")), null, line);
  for (const f of ["components/leaderboard/Leaderboard.tsx", "components/leaderboard/Boards.tsx"]) {
    const src = read(f);
    assert.doesNotMatch(src, /next\/link|useRouter|router\.push/, `${f}: every way between pages is a page load`);
    const strings = [...src.matchAll(/>([^<>{}]+)</g)].map((m) => m[1].trim()).filter(Boolean);
    for (const s of strings) assert.equal(pointsBannedIn(s), null, `${f}: ${s}`);
  }
  // One link each from the season's tabs (rxn.gg/points ↔ rxn.gg/leaderboard); RXN's one bar and the site's footer add
  // their own. The home page has no season block and no link to either.
  assert.equal(read("components/points/Season.tsx").match(/href=\{href\('\/leaderboard'\)\}/g).length, 1);
  assert.equal(read("components/points/Season.tsx").match(/href=\{href\('\/points'\)\}/g).length, 1);
  assert.doesNotMatch(read("components/landing/Landing.tsx"), /href=\{to\('\/(?:leaderboard|points)'\)\}/);
});

// The traders' tables, as `apps/rxn-points` adds them: volume and PnL in dollars by week, month and season.
const periods = {
  week: { volume: { of: 3, rows: [[B, 1, 250_000], [A, 2, 40_000], [C, 3, 26_000]] }, pnl: { of: 2, rows: [[B, 1, 1_234], [A, 2, -310]] } },
  month: { volume: { of: 3, rows: [[B, 1, 900_000], [A, 2, 120_000], [C, 3, 26_000]] }, pnl: { of: 2, rows: [[B, 1, 4_000], [A, 2, 15]] } },
  season: { volume: { of: 3, rows: [[B, 1, 1_900_000], [A, 2, 220_000], [C, 3, 26_000]] }, pnl: { of: 2, rows: [[B, 1, 9_000], [A, 2, 15]] } },
};

test("traders' tables: volume and dollar PnL by period, the week's PnL with its percentage; a file without them still reads", () => {
  const boards = parseBoards({ ...file, periods });
  assert.deepEqual(traderLines(boards, "week", "volume")[0], { address: B, rank: 1, figure: "$250,000", aside: "", up: null });
  assert.deepEqual(traderLines(boards, "week", "pnl")[1], { address: A, rank: 2, figure: "−$310", aside: "−3.10%", up: false });
  assert.deepEqual(traderLines(boards, "season", "pnl")[0], { address: B, rank: 1, figure: "+$9,000", aside: "", up: true });
  // In a page's language: its figures, the same as English's own in English, and the card and post in its words.
  for (const [period, metric] of [["week", "volume"], ["week", "pnl"], ["season", "pnl"]]) assert.deepEqual(traderLines(boards, period, metric, SAY.f), traderLines(boards, period, metric));
  const place = traderPlace(boards, "week", "pnl", A, SAY.f);
  assert.equal(traderCardWords(boards, "week", "pnl", place, SAY).kicker, "SEASON 1 · PNL · THIS WEEK");
  assert.equal(traderPost(boards, "week", "pnl", place, SAY), `−$310 PnL on RXN in week ${boards.week}: rank #2 of ${place.of}.

Past results, not a promise.`);
  assert.deepEqual(traderPlace(boards, "month", "volume", C), { rank: 3, of: 3, line: { address: C, rank: 3, figure: "$26,000", aside: "", up: null } });
  assert.equal(traderPlace(boards, "month", "pnl", C), null);
  const old = parseBoards(file);
  assert.equal(old.periods, null, "an older file");
  assert.deepEqual(traderLines(old, "week", "volume"), []);
  assert.equal(parseBoards({ ...file, periods: { ...periods, month: { volume: periods.month.volume } } }).periods, null, "a period half there is none");
  assert.equal(parseBoards({ ...file, periods: { ...periods, week: { ...periods.week, pnl: { of: 1, rows: [[A, 1, 1.5]] } } } }).periods, null, "whole dollars only");
  assert.equal(dollarsWord(-1200), "−$1,200");
  assert.equal(dollarsWord(950, true), "+$950");
});
