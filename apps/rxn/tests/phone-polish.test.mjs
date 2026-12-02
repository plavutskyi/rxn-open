// A phone, looked at on a real one: what a thumb meets — the tabs at the foot over the keyboard, a question that
// left by itself, Demo said only under a button, a name cut mid-word in Me, a heading unlike its
// neighbours', a line said over the position it is about, controls smaller than a finger. Read from the source: each
// is a rule of the page's style or its markup.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

import { BAR_CSS, TYPING } from '../lib/bar/html.ts';
import { KEYBOARD_PX, KEYS_ATTR, TYPING_FIELD } from '../lib/bar/keys.ts';
import { BAR_SCRIPT } from '../lib/bar/script.ts';
import { messagesOf } from '../i18n/messages/index.ts';
import { LIVE_LOCALES } from '../i18n/config.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
/** One rule of a stylesheet, by its selector as written. */
const rule = (css, selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `${selector} in the stylesheet`);
  return css.slice(at, css.indexOf('}', at) + 1);
};

test('a field that takes typing: the tabs at the foot step aside, and the room kept for them goes too', () => {
  // Text of any kind, never a box, a switch or a button.
  for (const kind of ['checkbox', 'radio', 'range', 'button', 'submit']) assert.ok(TYPING.includes(`[type=${kind}]`), kind);
  assert.ok(TYPING.includes('textarea') && TYPING.includes('[contenteditable=true]'));
  assert.ok(BAR_CSS.includes(`@media (max-width:899px) and (pointer:coarse){${TYPING}{--rb-foot:0px}${TYPING} .rb-tabs{display:none}}`), 'only on a touch phone');
  // Those that keep the room read it: the phone's column and its sheets.
  assert.match(rule(read('components/phone/phone.module.css'), '.foot'), /height: var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);/);
  const sheets = read('components/window/window.module.css');
  assert.match(sheets, /\n\.sheet \{\n  position: fixed;[^}]*bottom: var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);/);
  assert.match(rule(sheets, '.sheetScrim'), /inset: 0 0 var\(--rb-foot, /);
  assert.match(rule(sheets, '.sheetFull'), /inset: 0 0 var\(--rb-foot, /);
});

test('a field only read brings no keyboard: the tabs stay (an invitation link to copy)', () => {
  assert.ok(TYPING.includes(TYPING_FIELD), 'the style and the script name one field');
  assert.ok(TYPING_FIELD.includes('[type=image],[readonly])'), 'an input only read is not typed in');
  assert.ok(TYPING_FIELD.includes('textarea:not([readonly])'));
  // The fields that are: Daily Call's and the missions' invitation links.
  assert.match(read('components/daily/Play.tsx'), /<input className=\{d\.link\} readOnly /);
  assert.match(read('components/missions/Board.tsx'), /<input className=\{m\.field\} readOnly /);
});

/** The bar's script, run on a made-up page: a phone 390 wide and 844 tall, a field and a button on it. */
function phonePage() {
  const listeners = { doc: {}, view: {} };
  const attrs = new Map();
  const field = { matches: (selector) => selector === TYPING_FIELD };
  const button = { matches: () => false };
  const view = { height: 844, scale: 1, addEventListener: (type, fn) => ((listeners.view[type] ??= []).push(fn)) };
  const page = {
    innerWidth: 390,
    visualViewport: view,
    document: {
      activeElement: null,
      documentElement: { setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k) },
      // The bar's menus, none open on this page.
      querySelector: () => null,
      addEventListener: (type, fn) => ((listeners.doc[type] ??= []).push(fn)),
    },
  };
  page.window = page;
  runInNewContext(BAR_SCRIPT, page);
  const resize = (height) => {
    view.height = height;
    for (const fn of listeners.view.resize ?? []) fn();
  };
  const focus = (el) => {
    page.document.activeElement = el;
    for (const fn of listeners.doc.focusin ?? []) fn({ target: el });
  };
  const away = () => attrs.get(KEYS_ATTR) === 'away';
  return { page, view, field, button, resize, focus, away };
}

test('the keyboard put away while a field keeps its focus (Back, «Done»): the tabs come back — the visual viewport says so', () => {
  assert.ok(TYPING.startsWith(`html:not([${KEYS_ATTR}=away]):has(`), 'the page marked «away» is not typing');
  // Its keyboard 330 tall.
  const { page, view, field, button, resize, focus, away } = phonePage();
  focus(field);
  resize(700);
  resize(514);
  assert.equal(away(), false, 'the keyboard up: typing');
  resize(844);
  assert.equal(away(), true, 'Back put it away, the field still focused: the tabs are back');
  resize(514);
  assert.equal(away(), false, 'a tap on the same field: the keyboard up again, the tabs step aside');
  resize(844);
  focus(field);
  assert.equal(away(), false, 'another field taken: its keyboard is coming');
  // A browser's own bars move the viewport by less than a keyboard: nothing to say.
  resize(844 - KEYBOARD_PX + 10);
  resize(844);
  assert.equal(away(), false, 'the address bar came and went');
  // The keyboard gone with the field — a button took the focus: nothing to mark.
  resize(514);
  page.document.activeElement = button;
  resize(844);
  assert.equal(away(), false);
  // Zoomed in, the viewport is smaller by the zoom: it is no keyboard.
  focus(field);
  view.scale = 2;
  resize(422);
  resize(844 / 2);
  assert.equal(away(), false, 'a pinch is not a keyboard');
  view.scale = 1;
  // Turned on its side: the tallest it stood is the new width's.
  page.innerWidth = 844;
  resize(390);
  resize(390 - 200);
  resize(390);
  assert.equal(away(), true, 'on its side the keyboard is measured from the side’s own height');
});

test('turned on its side with the keyboard up: the tabs stay aside while it is, and come back once Back puts it away', () => {
  // Upright, the keyboard 330 tall; on its side the phone stands 390 tall, its keyboard 200 of it.
  const { page, field, button, resize, focus, away } = phonePage();
  focus(field);
  resize(514);
  page.innerWidth = 844;
  resize(190);
  assert.equal(away(), false, 'the turn is no Back: the keyboard is still over the foot, and the tabs stay aside');
  // A browser's bars move the side's viewport: still the keyboard.
  resize(190 + 56);
  resize(190);
  assert.equal(away(), false, 'the address bar is not the keyboard going');
  resize(390);
  assert.equal(away(), true, 'Back on its side: grown by a keyboard from the lowest it stood, the tabs come back');
  // From there on the side is measured as ever: the keyboard up again, then away.
  resize(190);
  assert.equal(away(), false);
  resize(390);
  assert.equal(away(), true);
  // Turned while the keyboard is away, the field still focused: still away — the turn changes nothing.
  page.innerWidth = 390;
  resize(844);
  assert.equal(away(), true, 'the keyboard was down before the turn and is down after it');
  // The turn in some shells first reports the old height, then the keyboard laid out on the new side.
  focus(field);
  resize(514);
  page.innerWidth = 844;
  resize(514);
  resize(190);
  resize(390);
  assert.equal(away(), true, 'the lowest after the turn is the keyboard, whatever came first');
  // A keyboard that went down with the turn, then up from a tap: Back puts it away again — the tabs back.
  page.innerWidth = 390;
  focus(field);
  resize(514);
  page.innerWidth = 844;
  resize(390);
  resize(190);
  assert.equal(away(), false);
  resize(390);
  assert.equal(away(), true);
  // The keyboard gone with the field after the turn — a button took the focus: nothing to mark.
  page.innerWidth = 390;
  focus(field);
  resize(514);
  page.innerWidth = 844;
  resize(190);
  page.document.activeElement = button;
  resize(390);
  assert.equal(away(), false);
});

test('while the keyboard is up, what stood on the tabs reaches down to it and keeps its top: no band of the trade page, no jump', () => {
  // Predictions and Bots: their layers come down to the keyboard — the search's list over the keys, never Long and Short.
  assert.match(rule(read('components/predictions/predictions.module.css'), '.phone'), /inset: calc\(53px \+ env\(safe-area-inset-top\)\) 0 var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);/);
  assert.match(rule(read('components/phone/bots/bots.module.css'), '.page'), /inset: calc\(53px \+ env\(safe-area-inset-top\)\) 0 var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);/);
  // A sheet (Deposit): its height grows by the tabs' room while they step aside, so its top — and the field — stay.
  const sheet = read('components/window/window.module.css');
  assert.match(sheet, /\n\.sheet \{[^}]*bottom: var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);[^}]*height: calc\(min\(72dvh, calc\(100dvh - 136px - env\(safe-area-inset-top\) - env\(safe-area-inset-bottom\)\)\) \+ 60px \+ env\(safe-area-inset-bottom\) - var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\)\);/);
  // Me's sheet: down to the keyboard, its content where it stood (the room it grows by goes to its foot).
  const me = BAR_CSS.slice(BAR_CSS.indexOf('.rb-sheet:not([hidden]){'), BAR_CSS.indexOf('}', BAR_CSS.indexOf('.rb-sheet:not([hidden]){')) + 1);
  assert.match(me, /--rb-tabs-h:calc\(60px \+ env\(safe-area-inset-bottom,0px\)\);--rb-grow:calc\(var\(--rb-tabs-h\) - var\(--rb-foot,var\(--rb-tabs-h\)\)\);/);
  assert.match(me, /bottom:var\(--rb-foot,var\(--rb-tabs-h\)\);/);
  assert.match(me, /max-height:calc\(100dvh - 200px \+ var\(--rb-grow\)\);/);
  assert.match(me, /padding:6px [^;]* calc\(12px \+ var\(--rb-grow\)\) /);
  // On a desk none of it: the tabs and Me's sheet are a phone's, and `--rb-foot` is set only under a touch phone's keyboard.
  assert.ok(BAR_CSS.indexOf('.rb-sheet:not([hidden]){') > BAR_CSS.indexOf('@media (max-width:899px){'));
});

test("Demo's sign on the new grid: under the way back where the line has no room, its words wrapping inside it on the narrowest phone", () => {
  const css = read('components/grid/new-grid.module.css');
  const crumbs = rule(css, '.crumbs');
  assert.match(crumbs, /flex-wrap: wrap;/);
  assert.match(crumbs, /gap: 4px 12px;/);
  const tag = rule(css, '.demoTag');
  assert.match(tag, /max-width: 100%;/);
  assert.doesNotMatch(tag, /nowrap/, 'its words never run past the screen');
});

test('«Stop all»: its question waits ten seconds, and Back puts it away instead of leaving the page', () => {
  const board = read('components/bots/BoardView.tsx');
  assert.match(board, /const STOP_ALL_ASK_MS = 10_000;/);
  assert.match(board, /const off = setTimeout\(\(\) => setAsked\(false\), STOP_ALL_ASK_MS\);\n\s+const back = watchClose\(\(\) => setAsked\(false\)\);/);
});

test('the new grid in Demo says so at its top, and its side stands unpicked until the ready grids pick it', () => {
  const grid = read('components/grid/NewGrid.tsx');
  assert.match(grid, /\{demo && \(\n\s+<span className=\{s\.demoTag\} data-grid-demo="">\n\s+<b>\{tb\('page\.demo'\)\}<\/b>\n\s+\{tb\('page\.demoLine'\)\}/);
  assert.match(grid, /const undecided = sideAuto && autoPick && testing;/);
  assert.match(grid, /aria-checked=\{!undecided && fields\.side === side\}/);
  // Nothing starts on a side not picked: «Start» waits with the toggle, and never wears Long's colour meanwhile.
  assert.match(grid, /const undecided = sideAuto && autoPick && testing;\n[^\n]*\n\s+const ready = grid\.problem === null && grid\.plan !== null && !taken && !undecided;/);
  assert.equal(grid.match(/const ready = /g).length, 1, 'one readiness, after the side');
  for (const press of grid.match(/<button type="button" className=\{s\.(?:start|quiet)\}[^>]*onClick=\{(?:\(\) => void startDemo\(\)|startLive|\(\) => setAsking\(check\.terms\))\}>/g)) assert.match(press, /disabled=\{[^}]*!ready/, press);
  assert.match(grid, /data-side=\{undecided \? undefined : fields\.side\}/);
  for (const locale of LIVE_LOCALES) {
    const page = messagesOf(locale).bots.page;
    assert.ok(page.demo && page.demoLine, `${locale}: Demo's words`);
  }
  // The way back to the bots answers a full finger.
  assert.match(rule(read('components/grid/new-grid.module.css'), '.crumbs a'), /min-height: 44px;/);
});

test("a section's tiles in Me: a name of two lines breaks with a hyphen at a smaller size, never mid-word bare", () => {
  const name = BAR_CSS.slice(BAR_CSS.indexOf('.rb-sname{'), BAR_CSS.indexOf('}', BAR_CSS.indexOf('.rb-sname{')) + 1);
  assert.match(name, /-webkit-line-clamp:2;font-size:min\(11px,calc\(\(100vw - 26px\) \/ 33\)\);-webkit-hyphens:auto;hyphens:auto;/);
  assert.match(BAR_CSS, /\.rb-srow\{[^}]*padding:8px 0;/, 'the tile gives the name its whole width');
});

test("a tile's name keeps to its tile's width on a narrow phone: «Documentación» whole on 360, not «Documentació / n»", () => {
  // Four tiles a row, the sheet's sides 26 px in all: a name's size follows its tile's width, 11 px from 390 up.
  assert.match(BAR_CSS, /\.rb-rows\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\);gap:4px 0\}/);
  const size = (width) => Math.min(11, (width - 26) / 33);
  assert.equal(size(390), 11, 'a 390 phone: as it was');
  assert.equal(size(1440), 11);
  // Measured on the built page at 11 px: the longest one-word names of Me's tiles in the twelve languages, against a 360
  // phone's tile of 84 px — Spanish was the one past it by 0.6 px; all of them fit with the room to spare at its size.
  const widest = { 'Documentación': 84.6, 'Documentation': 82.4, 'Documentação': 82, 'Документация': 81.1, 'Налаштування': 80 };
  const tile = (360 - 26) / 4;
  for (const [word, at11] of Object.entries(widest)) assert.ok((at11 * size(360)) / 11 < tile - 4, `${word} on 360`);
});

test('the bots page heads like every section: the same face, weight and capitals', () => {
  const own = rule(read('components/bots/page.module.css'), '.h1');
  const theirs = rule(read('components/account/page.module.css'), '.h1');
  for (const line of ['font-weight: 900;', 'text-transform: uppercase;', 'font-size: 34px;']) {
    assert.ok(theirs.includes(line), `the sections' heading: ${line}`);
    assert.ok(own.includes(line), `the bots' heading: ${line}`);
  }
});

test("Demo's line about a trade stands over the position's strip, never on it — counted from the phone's own foot, not a number of its own", () => {
  const css = read('components/practice/practice.module.css');
  const at = css.match(/:global\(body:has\(\[data-position-strip\]\)\) \.toast:not\(\[data-up\]\) \{[^}]*bottom: calc\(var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom, 0px\)\)\) \+ (\d+)px \+ (\d+)px \+ 16px\);/);
  assert.ok(at, 'the foot the column keeps, Long and Short, the strip, a gap');
  assert.doesNotMatch(css, /188px/, 'no sum written out of its parts');
  // Its parts are the phone's: the foot's room, Long and Short's row with its padding, the strip.
  const phone = read('components/phone/phone.module.css');
  assert.match(rule(phone, '.foot'), /height: var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);/);
  const pad = Number(rule(phone, '.actions').match(/padding: (\d+)px 16px;/)[1]);
  const side = Number(rule(phone, '.side').match(/height: (\d+)px;/)[1]);
  assert.equal(Number(at[1]), pad * 2 + side, 'Long and Short’s row');
  assert.equal(Number(at[2]), Number(rule(phone, '.held').match(/\n  height: (\d+)px;/)[1]), 'the strip');
  assert.match(rule(phone, '.held'), /margin: 8px 16px 0;/, 'the strip sits on Long and Short, nothing under it');
  assert.match(read('components/phone/PositionStrip.tsx'), /data-position-strip=""/, 'the strip names itself');
});

test('a finger meets 44 px: the spot pairs, the amount, its unit and «Details»', () => {
  assert.match(read('components/spot/page.module.css'), /@media \(pointer: coarse\) \{\n\s+\.pair \{\n\s+min-height: 44px;/);
  const ticket = read('components/trading/ticket2/ticket2.module.css');
  assert.match(rule(ticket, '.amount input'), /align-self: stretch;/, 'the whole box takes the tap');
  const coarse = ticket.slice(ticket.indexOf('@media (pointer: coarse) {'));
  assert.match(coarse, /\.sum \.text \{\n\s+min-height: 44px;/);
  assert.match(coarse, /\.unit \{\n\s+height: 44px;/);
});

test('a phone with nothing open: no «Panic» over the empty table', () => {
  assert.match(read('components/trading/Positions.tsx'), /data-flat=\{nothing && busy !== 'panic' \? '' : undefined\}/);
  assert.match(read('components/trading/positions.module.css'), /@media \(max-width: 899px\) \{\n\s+\.panic\[data-flat\] \{\n\s+display: none;/);
});

test('the feed\'s join line: two sentences, three lines at most on a phone; the rest is its fine print', () => {
  for (const locale of LIVE_LOCALES) {
    const join = messagesOf(locale).score.feed.join;
    const sentences = join.line.split(/(?<=[.。])\s*/).filter(Boolean);
    assert.equal(sentences.length, 2, `${locale}: ${join.line}`);
    assert.ok(join.line.length <= 110, `${locale}: ${join.line.length} characters`);
  }
});

test('on its side the phone scrolls instead of stacking its rows over one another: the chart a band, the book under it, Long and Short in reach', () => {
  const css = read('components/phone/phone.module.css');
  const at = css.indexOf('@media (orientation: landscape) and (max-height: 520px) {');
  assert.ok(at > 0, 'only a phone on its side: upright, and a tablet’s taller side, keep the column as it is');
  const block = css.slice(at, css.indexOf('\n}\n', at) + 2);
  assert.match(block, /\.phone \{\n\s+overflow-y: auto;\n\s+overscroll-behavior-y: contain;/, 'the column scrolls, the page under it does not');
  // The chart's room: the band between the bar (53) and Long and Short (68) over the tabs' room.
  assert.match(block, /\.upper \{\n\s+flex: none;\n\s+height: max\(170px, calc\(100dvh - 53px - 68px - var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\) - env\(safe-area-inset-top\)\)\);/);
  assert.match(rule(css, '.bar'), /height: 53px;/);
  assert.match(rule(css, '.side'), /height: 52px;/);
  assert.match(rule(css, '.actions'), /padding: 8px 16px;/, '52 + 8 + 8 = 68');
  // The book keeps its rows: it no longer shrinks to nothing under the chart.
  assert.match(block, /\.lower \{\n\s+flex: none;\n\s+\}/);
  // Long and Short over the tabs at the foot, over whatever passes under them — the raised panel too (its room is 2).
  assert.match(block, /\.actions \{\n\s+position: sticky;\n\s+bottom: var\(--rb-foot, calc\(60px \+ env\(safe-area-inset-bottom\)\)\);\n\s+z-index: 3;\n\s+background: var\(--ink-deep\);/);
  assert.match(rule(css, '.lower'), /z-index: 2;/);
});
