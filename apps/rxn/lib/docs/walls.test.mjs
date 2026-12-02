import { test } from "node:test";
import assert from "node:assert/strict";

import { MOST, piecesOfDocs, wallsOfDocs } from "./walls.mjs";

/**
 * No wall of text in rxn.gg/docs, behind a disclosure either: an item of a list, a table's cell or a term's line at most
 * 60 words, a paragraph, a note or an answer at most 80 — in English, figures written in (`walls.mjs`). A translation keeps
 * the English chapter block for block (`docs.test.mjs`), so it is cut where the English is.
 *
 * What is longer today stands below with its count. An entry may only shrink and leaves the list once its piece fits: cut
 * into steps, a list, a table or a disclosure of its own, the words unchanged. Nothing new joins it.
 */
const LONG = new Map([
  ["agents#watch «An order of yours that»", 167],
  ["portfolio#trader-journal «The week — trades closed»", 158],
  ["arena#versus «Paper only: no points, and»", 103],
  ["apps#push «What RXN keeps — your»", 99],
  ["portfolio#trader-journal «What is not counted —»", 73],
  ["predictions#how «The chance RXN shows is»", 96],
  ["arena#practice «No server runs these agents»", 96],
  ["start#switches «DCA orders — 2 to»", 95],
  ["account#hl-account «On a unified account (most»", 94],
  ["account#deposit «With a wallet connected, Deposit»", 94],
  ["portfolio#history «Everything at rxn.gg/portfolio is read»", 94],
  ["portfolio#stream «Hide sizes, dollars and wallet»", 92],
  ["apps#push «How often — every minute»", 88],
  ["tools#speed «Q buys at the best»", 87],
  ["start#path «Each step lights the part»", 86],
  ["account#elysium «Out of Elysium there are»", 86],
  ["developers#hosted «A link to the ticket»", 86],
  ["automation#next-bots «Two legs — a long»", 85],
  ["predictions#radar «One event, or not compared»", 84],
  ["predictions#ladder-bot «The ladder — one order»", 84],
  ["account#email-card «To your account, no gas»", 83],
  ["build#open-code «File gone from the branch»", 82],
  ["tools#grid-follow «Out the far side —»", 81],
  ["agents#passport «Every agent’s page carries a»", 81],
  ["predictions#ladder-bot «What Demo cannot know —»", 78],
  ["apps#window-closed «Close the terminal — while»", 78],
  ["account#email-card «The wallet is yours —»", 74],
  ["portfolio#stream «Live — RXN’s server reads»", 73],
  ["automation#shadow «Go live — after 7»", 73],
  ["trading#simple «Guard only where there is»", 70],
  ["automation#hold-plan «The entry — once: now,»", 70],
  ["automation#shadow «Away longer — that time»", 70],
  ["developers#webhooks «When — RXN reads the»", 69],
  ["build#skills «The passport — per skill»", 69],
  ["markets#elysium-hub «Can mint — its contract,»", 68],
  ["automation#next-bots «Stocks for bots — the»", 67],
  ["apps#window-closed «Where a bot runs —»", 67],
  ["markets#venue «The entry, all in —»", 65],
  ["season#score «A stop from the opening»", 65],
  ["automation#hold-plan «Your rules — the weekly»", 64],
  ["arena#versus «An agent with no order»", 64],
  ["arena#arena «From fills only — of»", 63],
  ["build#open-code «Checked — RXN’s server read»", 63],
]);

test("no new wall of text: an item at most 60 words, a paragraph at most 80, the longer ones of today listed and shrinking", () => {
  assert.deepEqual(MOST, { item: 60, paragraph: 80 });
  const pieces = piecesOfDocs();
  const places = new Map();
  for (const piece of wallsOfDocs()) {
    assert.ok(!places.has(piece.place), `${piece.place}: two long pieces with one place — cut one of them`);
    places.set(piece.place, piece.words);
    assert.ok(LONG.has(piece.place), `${piece.place}: ${piece.words} words, past ${MOST[piece.kind]} for ${piece.kind === "item" ? "an item" : "a paragraph"} — cut it into steps, a list or a disclosure`);
    assert.ok(piece.words <= LONG.get(piece.place), `${piece.place}: ${piece.words} words, longer than the ${LONG.get(piece.place)} it is allowed`);
  }
  for (const [place, words] of LONG) {
    if (places.has(place)) continue;
    const now = pieces.find((p) => p.place === place);
    assert.fail(now ? `${place}: ${now.words} words now — it fits; take it off the list` : `${place}: no such piece any more — take it off the list`);
  }
  assert.ok(pieces.length > 1000, "every string of every chapter is read");
});

test("the twenty longest walls are cut: every piece they became fits its limit", () => {
  // Where each stood, by its first words; each is now in pieces of its own.
  const CUT = ["trading#confirm «A book far from the", "fees#priority «Hyperliquid also takes priority away", "fees#priority «Hyperliquid gives priority only to", "tools#grid «A short grid does the", "automation#shadow «Where it runs — In", "arena#practice «The trend agents risk 0.5–1%", "markets#venue-rules «Venues with a list —", "start#wallet «RXN works with the EVM", "start#path «Plan — three lines: why", "agents#copy «Your trades by hand stay", "apps#window-closed «One Stop all for every", "predictions#event «Hedge with a perp —", "agents#copy «The leader’s exit is kept»", "tools#speed «Over the Scalp desk’s book,", "tools#multi «One market is On chart:", "trading#smart «Each way is one button", "markets#elysium-hub «Swap, checked — before you", "intro#what «RXN is a website and", "agents#receipts «Or send the receipt, or", "fees#builder-share «If the shares set for"];
  const pieces = piecesOfDocs();
  for (const start of CUT) {
    const found = pieces.filter((p) => p.place.startsWith(start));
    assert.ok(found.length > 0, `${start}: still there`);
    for (const p of found) assert.ok(p.words <= MOST[p.kind], `${p.place}: ${p.words} words`);
  }
  assert.equal(new Set(CUT).size, 20);
});
