import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DICTIONARIES } from "../i18n/messages/index.ts";

/**
 * The trading screens say one thing one way, and keep the desk's head to icons and figures. The Live / Demo
 * switch has one word per language wherever a person picks between their own money and play money — the terminal's
 * header, the spot ticket, the desk — and the desk's head shows no technical labels: the sync, the line to the venue,
 * the desktop app and the colours speak by icon, their words in the hint.
 */

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Live and Demo: the terminal's two words in the spot ticket and on the desk, in every language", () => {
  for (const [locale, m] of Object.entries(DICTIONARIES)) {
    if (!m) continue;
    const live = m.demo.live;
    const demo = m.demo.demo;
    assert.equal(m.prodom.mode.live, live, `${locale}: the desk's Live`);
    assert.equal(m.prodom.mode.demo, demo, `${locale}: the desk's Demo`);
    assert.equal(m.spot.ticket.live, live, `${locale}: the spot ticket's Live`);
    assert.equal(m.spot.ticket.practice, demo, `${locale}: the spot ticket's Demo`);
    // The desk's sentences name the modes by the same words: never the English «Live» in another language.
    if (live !== "Live") {
      for (const [key, text] of [["mode.liveAbout", m.prodom.mode.liveAbout], ["confirm.modeChanged", m.prodom.confirm.modeChanged], ["finrez.about", m.workspace.finrez.about]]) {
        assert.doesNotMatch(text, /\bLive\b/, `${locale}: ${key} says «Live»`);
        assert.ok(text.includes(live), `${locale}: ${key} names Live as «${live}»`);
      }
    }
  }
  const texts = (v) => (typeof v === "string" ? [v] : Object.values(v).flatMap(texts));
  for (const text of texts(DICTIONARIES.en.spot)) assert.doesNotMatch(text, /practice/i, "English spot says Demo, never Practice");
});

test("the desk's head: icons with hints, a word only when the line to Hyperliquid is in trouble", () => {
  const desk = read("components/workspace/Desk.tsx");
  assert.doesNotMatch(desk, />\s*Desktop\s*</, "the desktop app is an icon, its words in the hint");
  assert.match(desk, /<DesktopGlyph \/>/);
  assert.doesNotMatch(desk, /themePillName/, "the colours' name is in the hint, not on the head");
  assert.match(desk, /const netWord = speed === 'slow' \|\| speed === 'limited' \|\| speed === 'off';/, "Online says nothing: the green dot does");
  assert.match(desk, /\{netWord \? <span>/);
  assert.doesNotMatch(desk, /ping\.route\.toUpperCase\(\)/, "no route codes on the head");
  // The docking tip behind its «i»; the ready layouts stay in sight.
  assert.match(desk, /<Info label=\{t\('guide\.about'\)\}>\{t\('guide\.tip'\)\}<\/Info>/);
  assert.doesNotMatch(desk, /<span className=\{s\.guideTip\}>\{t\('guide\.tip'\)\}/);
  const cloud = read("components/workspace/CloudSyncPill.tsx");
  assert.match(cloud, /<CloudGlyph \/>/);
  assert.doesNotMatch(cloud, /<span>\{label\}<\/span>/, "the sync's state is a dot and a hint, not a word");
  assert.match(cloud, /aria-label=\{label\}/, "a screen reader still hears it");
  for (const [locale, m] of Object.entries(DICTIONARIES)) {
    if (!m) continue;
    assert.ok(m.workspace.guide.about.length > 0, `${locale}: the guide's «i» has a name`);
    assert.doesNotMatch(m.workspace.cloud.offlineHint, /deployment|server|сервер|sunucu|máy chủ|서버|环境/, `${locale}: no server words in the sync's hint`);
  }
});

test("the book's spread badge stands only on empty rows in the book's column, never over another column's figures", () => {
  const draw = read("components/prodom/draw.ts");
  assert.match(draw, /const gap = \(bidRow - askRow - 1\) \* rh;/);
  assert.match(draw, /if \(showSpread && f\.spreadTag && bookCol && gap >= 11\)/);
  assert.match(draw, /const bx = bookCol\.x \+ \(bookCol\.w - tw\) \/ 2;/);
  assert.match(draw, /tw <= bookCol\.w - 4/, "drawn whole or not at all: never squeezed");
  assert.doesNotMatch(draw, /edge - 3 - tw/, "no badge left of the orders column, over the tape or the pulls");
});

test("the ticket's plan note stands only where its words and its page do: never a bare key in the ticket", () => {
  const bar = read("components/trading/ticket2/PreTradeStrategyBar.tsx");
  assert.match(bar, /if \(!SCREENER \|\| !JOURNAL_PAGE\) return null;/);
  // Its words ride with the journal's page alone.
  assert.match(read("i18n/messages/index.ts"), /if \(!journalPage\) out\.traderJournal = \{\};/);
});
