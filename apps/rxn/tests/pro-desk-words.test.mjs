import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DICTIONARIES, PRO_DESK_NAMESPACES, browserMessages } from "../i18n/messages/index.ts";

/**
 * The pro desk's words (`RXN_PRO_DESK`) ride to the browser only in a build that serves rxn.gg/desk: its order books',
 * quotes', tape's and clusters', and the workspace's — some twenty kilobytes that every other page carried for nothing
 * while the flag was off.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const size = (value) => Buffer.byteLength(JSON.stringify(value), "utf8");

test("the desk's own namespaces are its order books', quotes', tape's and workspace's", () => {
  assert.deepEqual([...PRO_DESK_NAMESPACES], ["prodom", "quotes", "tape", "workspace"]);
});

test("without the flag every page hands the browser none of the desk's words, in every language — and is that much lighter", () => {
  for (const locale of Object.keys(DICTIONARIES)) {
    const off = browserMessages(locale, true);
    for (const ns of PRO_DESK_NAMESPACES) assert.deepEqual(off[ns], {}, `${locale}: ${ns} off by default`);
    const on = browserMessages(locale, true, false, true, false, false, false, false, false, false, false, false, true);
    for (const ns of PRO_DESK_NAMESPACES) assert.deepEqual(on[ns], DICTIONARIES[locale][ns], `${locale}: ${ns} whole with the flag`);
    const saved = size(on) - size(off);
    assert.ok(saved >= 15_000, `${locale}: ${saved} bytes off every other page`);
    /* Nothing else moves with the flag. */
    const { prodom: _a, quotes: _b, tape: _c, workspace: _d, ...restOn } = on;
    const { prodom: _e, quotes: _f, tape: _g, workspace: _h, ...restOff } = off;
    assert.deepEqual(restOn, restOff, `${locale}: only the desk's words`);
  }
  const page = JSON.stringify(browserMessages("en", true));
  assert.doesNotMatch(page, /Cluster frame|Ask before each order|The candle of the cluster columns/, "the desk's English words are not in a page of the site");
  assert.ok(size(browserMessages("en", false)) < size(browserMessages("en", false, false, true, false, false, false, false, false, false, false, false, true)) - 15_000);
});

test("the site's one provider passes the build's flag; nothing outside the desk says the desk's words", () => {
  assert.match(read("components/Root.tsx"), /browserMessages\(locale, HL\.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT\)/);
  assert.match(read("app/(site)/desk/page.tsx"), /if \(!PRO_DESK\) notFound\(\);/, "the desk stands only with the flag that brings its words");
  assert.match(read("app/(site)/desk/popout/page.tsx"), /if \(!PRO_DESK\) notFound\(\);/);
});
