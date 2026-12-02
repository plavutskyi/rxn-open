import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { isRef, refOf } from "../ref.ts";
import { FORMATS } from "../share/draw.ts";
import { drawPointsCard, pointsCardWords, pointsFileName, POINTS_FORMATS } from "./card.ts";
import { addressOf, parseView, pointsBannedIn, postText, RULES, seasonWord, SHARE_LINK, standingOf, weekWord } from "./view.ts";
import POINTS from "../../i18n/messages/en/points.ts";
import { formatOf } from "../../i18n/format.ts";
import { translator } from "../../i18n/t.ts";

// The English dictionary's words: what the pages say in English.
const SAY = { t: translator("en", { points: POINTS }, "points"), f: formatOf("en") };
const DISCLAIMER = POINTS.disclaimer;
const RULE_LINES = RULES.map((k) => POINTS.rules[k]);

const A = `0x${"a".repeat(40)}`;
const B = `0x${"b".repeat(40)}`;
const C = `0x${"c".repeat(40)}`;
// The page's view as `apps/rxn-points` writes it (`snapshot.ts` `publicViewOf`).
const file = { v: 1, season: 1, week: 3, weeks: 12, label: "2026-W47", from: "2026-11-16", to: "2026-11-22", rules: "s1.1", root: "0x01", note: DISCLAIMER, rows: [[A, 1_234_567, 1, 20_000], [B, 50_000, 2, 0], [C, 50_000, 2, 125]] };

test("the snapshot file read as the page reads it; anything malformed is no snapshot", () => {
  const view = parseView(file);
  assert.equal(view.rows.length, 3);
  assert.deepEqual(standingOf(view, B), { points: 50_000, rank: 2, of: 3, week: 0 });
  assert.equal(standingOf(view, `0x${"d".repeat(40)}`), null);
  for (const bad of [null, "x", { ...file, v: 2 }, { ...file, rows: [[A, -1, 1, 0]] }, { ...file, rows: [[A.toUpperCase(), 1, 1, 0]] }, { ...file, rows: [[A, 1.5, 1, 0]] }, { ...file, from: "Nov 16" }, { ...file, rows: "x" }]) assert.equal(parseView(bad), null, JSON.stringify(bad)?.slice(0, 60));
});

test("an address as a person pastes it", () => {
  assert.equal(addressOf(`  ${A.toUpperCase().replace("0X", "0x")} `), A);
  for (const bad of ["", "0x123", "aaaa", `${A}0`, "vitalik.eth"]) assert.equal(addressOf(bad), null, bad);
});

test("the words: the week, the post, the card — the note on cash value always, no token, no drop, no money", () => {
  const view = parseView(file);
  const me = standingOf(view, A);
  assert.equal(weekWord(view, SAY), "Week 3 of 12 · Nov 16 – Nov 22");
  const post = postText(view, me, SAY);
  assert.equal(post, "Season 1 on RXN: 1,234,567 points, rank #1 of 3 after week 3 of 12.\n\nPoints have no cash value. Rules may change.");
  const words = pointsCardWords(view, me, SAY);
  assert.deepEqual(words, { kicker: "SEASON 1 · POINTS", figure: "1,234,567", rank: "Rank #1 of 3", week: "Week 3 of 12 · Nov 16 – Nov 22", gain: "+20,000 this week", site: "rxn.gg/points", note: DISCLAIMER });
  for (const text of [post, ...Object.values(words).filter(Boolean), DISCLAIMER]) assert.equal(pointsBannedIn(text), null, text);
  // The rules name fees in dollars — facts of the venue, not money anyone gets — and nothing else the list bans.
  for (const line of RULE_LINES) assert.equal(pointsBannedIn(line.replace(/\$[\d.]+/g, "")), null, line);
  for (const word of ["Airdrop soon", "Claim your tokens", "TGE in Q1", "$RXN", "worth $50", "earn points"]) assert.notEqual(pointsBannedIn(word), null, word);
  assert.equal(pointsCardWords(view, standingOf(view, B), SAY).gain, null, "no gain line on a week with none");
});

test("the card's words stay inside the card, in both shapes, even at a seven-digit figure", () => {
  const view = parseView(file);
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
    const drawn = drawPointsCard(ctx, format, pointsCardWords(view, standingOf(view, A), SAY), { display: "Hubot Sans", ui: "Mona Sans" });
    assert.ok(drawn.ok, `${format}: ${JSON.stringify(drawn.texts.map((t) => [t.text, Math.round(t.box.x + t.box.w)]))}`);
    assert.ok(said.includes("1,234,567") && said.includes(DISCLAIMER) && said.includes("rxn.gg/points"), format);
    assert.ok(!said.some((t) => t.includes(A.slice(2, 8))), "no address on the card");
    assert.ok(FORMATS[format].width > 0);
  }
  assert.equal(pointsFileName(1, 3, "1x1"), "rxn-points-s1-w3-1x1.png");
});

test("the card's link carries the closed tag `points`, which the terminal keeps as it keeps `pnl`", () => {
  assert.equal(SHARE_LINK, "https://rxn.gg/points?ref=points");
  assert.ok(isRef("points"));
  assert.equal(refOf(new URL(SHARE_LINK).search), "points");
});

test("the page: built once, the rules behind the «i», the note at the foot, no promise anywhere it says", () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  const page = read("components/points/Points.tsx");
  assert.match(page, /<Info label=\{t\('how'\)\} wide>/, "the rules behind the «i»; its words from the dictionary");
  assert.match(page, /<p className=\{s\.note\}>\{t\('disclaimer'\)\}<\/p>/);
  assert.match(page, /<SiteHeader here="points" quiet \/>/);
  assert.match(read("app/(site)/points/page.tsx"), /export const dynamic = 'error'/);
  for (const f of ["components/points/Points.tsx", "components/points/Lookup.tsx", "components/points/PointsShare.tsx", "components/points/Season.tsx"]) {
    const src = read(f);
    assert.doesNotMatch(src, /next\/link|useRouter|router\.push/, `${f}: every way between pages is a page load`);
    const strings = [...src.matchAll(/>([^<>{}]+)</g)].map((m) => m[1].trim()).filter(Boolean);
    for (const s of strings) assert.equal(pointsBannedIn(s), null, `${f}: ${s}`);
  }
});

test("before the first snapshot: the week the season is in and the day of its first standings, never a day already past", () => {
  const at = (iso) => Date.parse(iso);
  // An open season: its first day is the deployment's word, here a Monday, 2 November.
  const S = { n: 1, start: "2026-11-02", weeks: 12 };
  assert.equal(seasonWord(at("2026-11-02T00:00:00Z"), SAY, S), "Week 1 of 12 · first standings Mon, Nov 9");
  assert.equal(seasonWord(at("2026-11-08T23:59:00Z"), SAY, S), "Week 1 of 12 · first standings Mon, Nov 9");
  assert.equal(seasonWord(at("2026-11-09T00:00:00Z"), SAY, S), "Week 2 of 12 · first standings soon", "the day itself: no table yet, so no day promised");
  assert.equal(seasonWord(at("2026-11-09T12:00:00Z"), SAY, S), "Week 2 of 12 · first standings soon", "the day itself, before the run");
  assert.equal(seasonWord(at("2026-11-11T12:00:00Z"), SAY, S), "Week 2 of 12 · first standings soon", "a day past is not promised again");
  assert.equal(seasonWord(at("2026-10-30T12:00:00Z"), SAY, S), "Week 1 of 12 · first standings Mon, Nov 9", "before the start: week 1");
  assert.equal(seasonWord(at("2027-06-01T12:00:00Z"), SAY, S), "Week 12 of 12 · first standings soon");
  assert.equal(seasonWord(at("2026-12-08T00:00:00Z"), SAY, { start: "2026-12-07", weeks: 12 }), "Week 1 of 12 · first standings Mon, Dec 14", "from whatever day the season opens");
  assert.ok(!RULE_LINES.some((l) => /12:10/.test(l)), "no hour of the venue's file in the «i»");
});
