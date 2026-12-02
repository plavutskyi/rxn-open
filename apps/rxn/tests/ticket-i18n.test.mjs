import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LOCALE_INFO, LOCALES } from "../i18n/config.ts";
import { leaves } from "../i18n/check.ts";
import { argumentsOf, format } from "../i18n/icu.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";

/**
 * The terminal's ticket in every language: a figure and a word never run together, and
 * the rows of choices never squeeze a word into the next one or past the block's edge. The words are checked here, key
 * by key; the rows are measured in a real browser.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** What the ticket says: the namespaces its components read — whole, or the part of one they read. */
const TICKET_WORDS = { trade: null, limit: null, smart: null, venue: null, simple: null, grid: null, exits: null, phone: ["ticket"], chart: ["draft"], desk: ["preipo", "delisted"] };

/** The ticket's components: the professional ticket and its parts, the simple one, the live grid in «Algo», the Guard and the calendar's line. */
const TICKET_FILES = [
  "components/trading/Ticket.tsx",
  "components/trading/SimpleView.tsx",
  "components/trading/LiveGrid.tsx",
  "components/trading/Guard.tsx",
  "components/trading/Events.tsx",
  "components/simple/SimpleTicket.tsx",
  ...readdirSync(join(ROOT, "components/trading/ticket"))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => `components/trading/ticket/${name}`),
];

/** Scripts written without spaces between words: there a figure stands next to its word by the language's own rule. */
const UNSPACED = /[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}\p{Script_Extensions=Hangul}]/u;
/** A value in place: an argument of the message, or a plural's `#`. */
const VALUE = "\uE000";

/** Every key of the ticket in a language, with its message. */
function ticketKeys(locale) {
  const words = DICTIONARIES[locale];
  assert.ok(words, `${locale} has a dictionary`);
  const out = [];
  for (const [ns, parts] of Object.entries(TICKET_WORDS)) {
    for (const part of parts ?? [null]) {
      const tree = part ? words[ns][part] : words[ns];
      assert.ok(tree, `${locale}: ${ns}${part ? `.${part}` : ""}`);
      for (const [key, message] of Object.entries(leaves(tree))) out.push([`${ns}.${part ? `${part}.` : ""}${key}`, message]);
    }
  }
  return out;
}

/**
 * Where a figure and a word run together in a message: a letter right before a figure («menunggu30»), or a figure right
 * before a word of two letters and more («30dtk»). One letter after a figure is a unit's sign, as a trader reads it —
 * «30s», «2m», «1h», «24h». A figure is a value of the message, its plural's `#`, or a digit written in it.
 */
export function glued(message) {
  const args = new Set(argumentsOf(message));
  const flat = message.replace(/\{(\w+)\}/g, (whole, name) => (args.has(name) ? VALUE : whole)).replace(/#/g, VALUE);
  const found = [];
  for (const m of flat.matchAll(/(\p{L}+)[\uE000\d]/gu)) if (!UNSPACED.test(m[1].at(-1))) found.push(m[0]);
  for (const m of flat.matchAll(/[\uE000\d](\p{L}{2,})/gu)) if (!UNSPACED.test(m[1][0])) found.push(m[0]);
  return found.map((part) => part.replaceAll(VALUE, "{…}"));
}

test("the check sees a figure run into a word, either way, and lets a unit's sign and the unspaced scripts be", () => {
  assert.deepEqual(glued("{n}dtk"), ["{…}dtk"]);
  assert.deepEqual(glued("Tetap menunggu{n}"), ["menunggu{…}"]);
  assert.deepEqual(glued("Wait 30sec"), ["0sec"]);
  assert.deepEqual(glued("{n, plural, one {#min} other {#min}}").length, 2);
  for (const fine of ["{n}s", "{n}\u00a0dtk", "{n}\u202fmin", "Market after {s}s", "Volume 24h", "{leverage}×", "{n}秒", "{n}초", "{n} bps", "Over {n, plural, one {# order} other {# orders}}", "{side, select, long {Long} other {Short}}"]) assert.deepEqual(glued(fine), [], fine);
});

test("the ticket's words are all checked: every namespace its components read is in the list", () => {
  for (const file of TICKET_FILES) {
    const source = read(file);
    for (const [, ns] of source.matchAll(/useT\('(\w+)'\)/g)) assert.ok(ns in TICKET_WORDS, `${file} reads «${ns}»`);
    // `useTradeT` reads `trade` and the day limit's `limit` (`components/trading/hooks.ts`).
    if (source.includes("useTradeT")) assert.ok("trade" in TICKET_WORDS && "limit" in TICKET_WORDS, file);
  }
  const phone = read("components/trading/Ticket.tsx").match(/phoneWords\('([\w.]+)'/g) ?? [];
  for (const call of phone) assert.match(call, /phoneWords\('ticket\./, call);
});

test("no key of the ticket, in any of the twelve languages, runs a figure and a word together", () => {
  assert.equal(LOCALES.length, 12);
  const faults = [];
  for (const locale of LOCALES) for (const [key, message] of ticketKeys(locale)) for (const part of glued(message)) faults.push(`${locale} ${key}: «${part}»`);
  assert.deepEqual(faults, []);
});

test("a chip's duration keeps its figure and its word on one line: the space between them never breaks, the same in all three", () => {
  for (const locale of LOCALES) {
    const ticket = DICTIONARIES[locale].trade.ticket;
    const durations = [ticket.seconds, ticket.minutes, ticket.hours];
    const spaces = durations.map((d) => d.match(/\}(\s?)/u)[1]);
    for (const space of spaces) if (space) assert.match(space, /[\u00a0\u202f]/u, `${locale}: a space that breaks in ${durations.join(" · ")}`);
    assert.equal(new Set(spaces.map(Boolean)).size, 1, `${locale}: ${durations.join(" · ")} — spaced alike`);
  }
  // The frame: Indonesian «Tetap menunggu» then «30 dtk», a chip of its own.
  const id = DICTIONARIES.id.trade.ticket;
  assert.equal(format(id.seconds, { n: "30" }, LOCALE_INFO.id.intl), "30\u00a0dtk");
  assert.equal(id.chaseField.rest, "Tetap menunggu");
});

test("a row of choices never squeezes a word: each choice keeps its words' width, the row goes on to a second line", () => {
  const css = read("components/trading/trading.module.css");
  const rule = (selector) => {
    const at = css.indexOf(`\n${selector} {`);
    assert.ok(at >= 0, selector);
    return css.slice(at, css.indexOf("}", at));
  };
  // A choice grows into the room left and never shrinks under its words (`min-width` alone let it, and the words ran over).
  assert.match(rule(".segItem"), /flex: 1 0 auto;/);
  assert.match(rule(".seg"), /flex-wrap: wrap;/);
  // On more lines than one the choices are shared evenly — three and two, never four and one alone.
  assert.match(rule(".seg[data-per-line] > .segItem"), /flex-basis: calc\(\(100% - \(var\(--per-line\) - 1\) \* var\(--seg-gap\)\) \/ var\(--per-line\) - 2px\);\n  min-width: max-content;/);
  const fields = read("components/trading/ticket/fields.tsx");
  assert.match(fields, /useEvenLines\(row, items\.map\(\(\[, name\]\) => name\)\.join\('\\n'\)\);/);
  assert.match(fields, /<div ref=\{row\} className=\{s\.seg\} role="group"/);
  // A word and its switch: the switch goes under the word where the two do not share a line (Chase's «Then», Scale's «Orders», Stop's «Fills», TWAP's «Over»).
  assert.match(rule(".choice"), /flex-wrap: wrap;/);
  assert.match(rule(".choice .seg"), /flex: 1 1 auto;/);
  assert.doesNotMatch(rule(".choice .seg"), /min-width: 0/);
  assert.match(rule(".amountHead"), /flex-wrap: wrap;/);
  assert.match(rule(".free"), /margin-inline-start: auto;/);
  // The foot under the simple ticket: «Try Demo» goes under «Connect wallet» rather than squeezing it.
  assert.match(rule(".accountFoot"), /flex-wrap: wrap;/);
  assert.match(rule(".accountFoot > .accountFootMain"), /flex: 999 1 auto;/);
  assert.doesNotMatch(rule(".accountFoot > .accountFootMain"), /min-width: 0/);
  // The grid's hint in «Algo» is said whole, never cut by an ellipsis.
  const grid = read("components/grid/grid.module.css");
  const hint = grid.slice(grid.indexOf(".lead .leadHint {"), grid.indexOf("}", grid.indexOf(".lead .leadHint {")));
  assert.doesNotMatch(hint, /ellipsis|nowrap/);
});
