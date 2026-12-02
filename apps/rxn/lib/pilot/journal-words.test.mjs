/**
 * The autopilot's journal in every language (no technical text on the page): each
 * line the executor writes has its words in each dictionary — short, with its figures, never a code. Here, beside the
 * autopilot: nothing outside it imports `lib/pilot` (`tests/pilot.test.mjs`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { LIVE_LOCALES, LOCALE_INFO } from "../../i18n/config.ts";
import { format } from "../../i18n/icu.ts";
import { DICTIONARIES, en } from "../../i18n/messages/index.ts";
import { lineWords } from "./journal-words.ts";

test("the autopilot's journal reads in every language: each line the executor writes has its words there — short, with its figures, never a code", () => {
  const run = { bot: "dca", stopLine: 92_406 };
  const lines = [
    { what: "start", detail: { bot: "dca", coin: "BTC" } },
    { what: "leverage", detail: { leverage: 1, margin: "isolated" } },
    { what: "stop_line_set", detail: { price: "83165", size: "0.00025" } },
    { what: "place", detail: { side: "buy", price: "108712", size: "0.00012", stop: "92406" } },
    { what: "filled", detail: { price: 108_712, size: 0.00012 } },
    { what: "closed", detail: { net: 1.5 } },
    { what: "close", detail: { why: "GUARD" } },
    { what: "close", detail: { why: "CLOSE" } },
    { what: "close", detail: { why: "STOP_LINE" } },
    { what: "close", detail: { why: "SIGNAL" } },
    { what: "guard", detail: {} },
    { what: "guard_failed", detail: { detail: "x" } },
    { what: "stops_off", detail: { orders: 2 } },
    { what: "cancel", detail: { orders: 1 } },
    { what: "move_stop", detail: { stop: "95000" } },
    { what: "stop_kept", detail: {} },
    { what: "refused", detail: { layer: "MARKET", code: "DEPTH" } },
    { what: "refused", detail: { layer: "MANDATE", code: "DAILY" } },
    { what: "refused", detail: { layer: "RUN", code: "X" } },
    { what: "hold", detail: { minutes: 15 } },
    { what: "resume", detail: {} },
    { what: "missed", detail: { buys: 2 } },
    { what: "skip", detail: { why: "SIZE" } },
    { what: "skip", detail: { why: "CAP" } },
    { what: "not_placed", detail: {} },
    { what: "unfilled", detail: {} },
    { what: "venue_said", detail: { detail: "x" } },
    { what: "stop_line", detail: { mark: 90_000 } },
    { what: "end", detail: { why: "STOP_ALL" } },
    { what: "settled", detail: { result: 0.02, fees: 0.01 } },
  ];
  for (const locale of LIVE_LOCALES) {
    const intl = LOCALE_INFO[locale].intl;
    const said = new Set();
    for (const line of lines) {
      const words = lineWords(line, run);
      assert.ok(words, `${line.what}: no words`);
      const message = words.key.split(".").reduce((node, part) => node?.[part], DICTIONARIES[locale][words.ns]);
      assert.equal(typeof message, "string", `${locale}: ${words.ns}.${words.key} is not in the dictionary`);
      const values = Object.fromEntries(Object.entries(words.values).map(([k, v]) => [k, k === "result" || k === "fees" ? "$0.02" : v]));
      const text = format(message, values, intl);
      assert.ok(text.length > 0 && text.length <= 90 && !/0x[0-9a-f]|[a-z]+_[a-z]+|\{|\}/.test(text), `${locale}: «${text}»`);
      said.add(text);
    }
    assert.ok(said.size >= 27, `${locale}: ${said.size} different lines`);
    for (const key of ["statLost", "statRisk", "limitsHead", "limitDay", "limitUntil", "more"]) assert.ok(DICTIONARIES[locale].pilot[key].length <= 34, `${locale}: ${key} is a label, not a sentence`);
    assert.ok(format(DICTIONARIES[locale].pilot.journalRaw, { n: 7 }, intl).includes("7"), locale);
  }
  assert.equal(format(en.pilot.lines.settled, { result: "+$0.02", fees: "$0.01" }, "en-US"), "Result counted: +$0.02, fees $0.01");
  assert.equal(format(en.bots.lines.stop_line, { price: "92,406" }, "en-US"), "Stop line set at 92,406");
});
