import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { BAR_CSS, barParts, WALLET_GLYPH } from "../lib/bar/html.ts";
import { ROOMS, roomFor } from "../lib/bar/room.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";
import { getT } from "../i18n/server.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/**
 * The bar's width on a phone: on a build that trades the wallet's button
 * says «Connect wallet» / «Підключити гаманець», and beside the Live / Demo switch the row ran past the screen — the gear
 * out of reach, the mark gone. The widths themselves are measured in a real browser on a build that trades, 12 languages ×
 * 320 · 360 · 375 · 390 · 412; here, what makes them hold.
 */

test("the wallet's button steps down one step at a time and keeps the first that fits", () => {
  assert.deepEqual([...ROOMS], ["", "short", "icon", "tight"]);
  const tried = [];
  // A row 60 px too wide: the short word saves 70 px on Ukrainian.
  const over = { "": 60, short: -10, icon: -60, tight: -70 };
  assert.equal(roomFor((room) => (tried.push(room), over[room] <= 0)), "short");
  assert.deepEqual(tried, ["", "short"], "no step past the first that fits");
  assert.equal(roomFor(() => true), "", "room enough: the whole words");
  assert.equal(roomFor((room) => room === "icon" || room === "tight"), "icon");
  assert.equal(roomFor(() => false), "tight", "nothing fits: the narrowest step, never a hidden mark");
});

test("the mark and the gear never give way: no step hides them, and the switch takes no room from them", () => {
  for (const rule of BAR_CSS.split("}"))
    if (/data-room|data-tight/.test(rule)) assert.doesNotMatch(rule, /rb-brand|rb-word|rb-gear|rb-globe|rb-icon\b|data-practice-switch/, rule);
  assert.doesNotMatch(read("components/practice/practice.module.css"), /rb-brand|data-tight/);
  // The phone's own rule for the word beside the mark is a width, not a step: below 420 px the mark is the glyph alone.
  assert.match(BAR_CSS, /@media \(max-width:420px\)\{\.rb-word\{display:none\}\}/);
});

test("each step: the short word in place of the whole; then the glyph, the whole words kept for a screen reader", () => {
  assert.match(BAR_CSS, /\.rb-cs,\.rb-ci\{display:none\}/, "the whole words alone, where there is room");
  // The button's name is the words drawn: the short word is not hidden from a screen reader, or the short step has none.
  assert.doesNotMatch(barParts({ here: "trade", t: getT("en", "chrome") }).connect, /rb-cs"[^>]*aria-hidden/);
  assert.match(BAR_CSS, /\.rb-in\[data-room=short\] \.rb-connect \.rb-cw\{display:none\}\.rb-in\[data-room=short\] \.rb-connect \.rb-cs\{display:inline\}/);
  const hidden = /\.rb-in\[data-room=icon\] \.rb-cw,\.rb-in\[data-room=tight\] \.rb-cw\{([^}]*)\}/.exec(BAR_CSS)?.[1] ?? "";
  assert.match(hidden, /clip-path:inset\(50%\)/, "clipped, not gone: a screen reader still reads «Connect wallet»");
  assert.doesNotMatch(hidden, /display:none|visibility:hidden/);
  assert.match(BAR_CSS, /\.rb-in\[data-room=icon\] \.rb-ci,\.rb-in\[data-room=tight\] \.rb-ci\{display:block\}/);
  // On a phone the glyph's button is the globe's and the gear's size, with a finger's 44 px around it.
  assert.match(BAR_CSS, /@media \(max-width:899px\)\{[^@]*\.rb-in\[data-room=icon\] :is\(\.rb-connect,\.rb-chip\),\.rb-in\[data-room=tight\] :is\(\.rb-connect,\.rb-chip\)\{width:34px\}\.rb-in\[data-room=icon\] \.rb-connect::after,\.rb-in\[data-room=tight\] \.rb-connect::after\{inset:-5px\}/);
  assert.match(WALLET_GLYPH, /^<svg class="rb-ci" viewBox="0 0 20 20" aria-hidden="true">/);
});

test("every language has a short word no longer than the whole, and both reach the bar and the wallet's own button", () => {
  for (const locale of LIVE_LOCALES) {
    const whole = DICTIONARIES[locale].wallet.button.connect;
    const short = DICTIONARIES[locale].chrome.connect;
    assert.ok(short && short.length <= whole.length, `${locale}: «${short}» for «${whole}»`);
    const connect = barParts({ here: "trade", t: getT(locale, "chrome"), locale, connectWord: whole }).connect;
    assert.ok(connect.includes(`<span class="rb-cw">${whole}</span><span class="rb-cs">${short}</span>${WALLET_GLYPH}`), locale);
  }
  const button = read("components/trading/WalletButton.tsx");
  assert.match(button, /connectFace\(t\('button\.connect'\), c\('connect'\)\)/, "the build that trades: the same three steps");
  assert.match(button, /className=\{`\$\{s\.walletAddr\} rb-cw`\}/, "connected: the address gives way to the glyph");
  assert.match(read("components/bar/WalletChip.tsx"), /<span className="rb-cw">\{shortAddress\(address\)\}<\/span>/);
  const css = read("components/trading/connect.module.css");
  assert.match(css, /:global\(\.rb-in\[data-room='icon'\]\) \.walletButton,\s*:global\(\.rb-in\[data-room='tight'\]\) \.walletButton \{\s*position: relative;\s*width: 36px;\s*padding: 0;/);
});

test("the bar measures itself on every Next page, before it is painted, and again when its end or the screen changes", () => {
  const bar = read("components/bar/Bar.tsx");
  assert.match(bar, /const row = useRef<HTMLDivElement>\(null\);\s*useBarRoom\(row\);/);
  assert.match(bar, /<div className="rb-in" ref=\{row\}>/);
  const room = read("components/bar/room.ts");
  assert.match(room, /useLayoutEffect\(/, "laid out before the frame is painted");
  assert.match(room, /resize\.observe\(bar, \{ box: 'border-box' \}\)/, "the screen's width: a step changes the gutters, not this box");
  assert.match(room, /change\.observe\(end, \{ childList: true, subtree: true, characterData: true \}\)/, "the wallet comes, connects, the words change");
  assert.match(room, /addEventListener\('loadingdone', fit\)/, "a font arrives");
});
