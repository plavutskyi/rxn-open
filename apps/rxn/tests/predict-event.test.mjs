import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { hedgeLink } from "../lib/predictions/perp.ts";

/**
 * An event's page: what is new, alerts on the chance and a perp against the bet — behind the server switch
 * `RXN_PREDICT_EVENT`, off wherever a deployment does not name it; the hedge opens the terminal's ticket through words it
 * already takes, and fills nothing it does not.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("the hedge's link speaks the ticket's own words — market, side, margin, leverage and isolated — in the forms the ticket takes", () => {
  const link = hedgeLink({ coin: "BTC", side: "short", margin: 508, leverage: 3 });
  assert.equal(link, "/trade?market=BTC&side=short&margin=508&lev=3&mode=isolated");
  /* The ticket's names and rules, read from its source as text: nothing of the trading code is imported here. */
  const names = read("lib/trading/ticket-link.ts");
  for (const [key, word] of [["market", "market"], ["side", "side"], ["margin", "margin"], ["leverage", "lev"]]) assert.match(names, new RegExp(`^  ${key}: '${word}',$`, "m"), key);
  const rules = read("lib/trading/link.ts");
  assert.ok(rules.includes("const MARGIN = /^\\d{1,7}(\\.\\d{1,2})?$/;"), "the margin the ticket takes");
  assert.ok(rules.includes("const LEVERAGE = /^\\d{1,3}$/;"), "the leverage the ticket takes");
  const MARGIN = /^\d{1,7}(\.\d{1,2})?$/;
  const LEVERAGE = /^\d{1,3}$/;
  for (const input of [{ coin: "BTC", side: "short", margin: 508, leverage: 3 }, { coin: "xyz:CL", side: "long", margin: 12.345, leverage: 2.9 }, { coin: "ETH", side: "long", margin: 0.996, leverage: 1 }]) {
    const params = new URLSearchParams(hedgeLink(input).split("?")[1]);
    assert.equal(params.get("market"), input.coin);
    assert.equal(params.get("side"), input.side);
    assert.ok(MARGIN.test(params.get("margin")) && Number(params.get("margin")) > 0 && Number(params.get("margin")) <= input.margin, params.get("margin"));
    assert.ok(LEVERAGE.test(params.get("lev")) && Number(params.get("lev")) <= input.leverage, params.get("lev"));
  }
  assert.equal(new URLSearchParams(hedgeLink({ coin: "xyz:CL", side: "long", margin: 12.345, leverage: 2.9 }).split("?")[1]).toString(), "market=xyz%3ACL&side=long&margin=12.34&lev=2&mode=isolated");
});

test("without the switch the event page is as it was — every new part stands behind it", () => {
  const page = read("components/predictions/EventPage.tsx");
  assert.match(page, /const more = usePredictEvent\(\);/);
  for (const part of ["<AlertBell ", "<EventAlerts ", "<NewsLine ", "<Hedge "]) {
    const uses = [...page.matchAll(new RegExp(`\\{([^{}]*)${part}`, "g"))];
    assert.ok(uses.length > 0, `${part} is drawn`);
    for (const use of uses) assert.match(use[1], /^more && /, `${part} behind the switch`);
  }
  const client = read("lib/predictions/event/client.ts");
  assert.match(client, /create<\{ on: boolean \}>\(\(\) => \(\{ on: false \}\)\)/, "off until the server says on");
  const list = read("components/predictions/event/AlertsList.tsx");
  assert.match(list, /if \(!on \|\| alerts\.length === 0\) return null;/, "the radar's list too");
});

test("alerts are watched on every page of the terminal through a door of their own, asking nothing while none is set", () => {
  const door = read("components/pwa/event-alerts-door.tsx");
  assert.match(door, /^export const EventAlertsDoor =\s*process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' \|\| process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' \? dynamic\(\(\) => import\('\.\/EventAlertsWatch'\)/m);
  assert.doesNotMatch(door, /^import (?!dynamic from 'next\/dynamic';)/m, "the door imports nothing but next/dynamic");
  assert.match(read("components/Terminal.tsx"), /\{ready && !showcase && EventAlertsDoor && <EventAlertsDoor \/>\}/);
  const watch = read("components/pwa/EventAlertsWatch.tsx");
  assert.match(watch, /if \(any\) void readPredictEvent\(\);/, "the switch asked only while an alert is set");
  assert.match(watch, /if \(!any \|\| !on \|\| !notifying\) return;/, "watched only with an alert, the switch on and notifications on");
  assert.match(watch, /kind: 'price'/, "said as a price alert the person set: the notifications screen's row for those");
});

test("the hedge's figures are the engine's — the component sizes nothing itself", () => {
  const hedge = read("components/predictions/event/Hedge.tsx");
  assert.match(hedge, /from '@\/engine\/hedge'/);
  assert.match(hedge, /hedgeOf\(\{ bet: /);
  assert.doesNotMatch(hedge, /Math\.(sqrt|log|exp)\(/, "no model in the page");
});

test("the hedge stands only against a real bet, and on a phone after the page's reading — never between the chart and the buy", () => {
  const hedge = read("components/predictions/event/Hedge.tsx");
  assert.match(hedge, /const basis = hedgeBasis\(\{ agg, aggMode, aggTrading: status\?\.trading === true, practice, perpsTrade: TRADING, hipBuys: PREDICTIONS === 'trade', held, side, perp \}\);/);
  assert.match(hedge, /return basis \? <HedgeCard /, "no basis, no card");
  assert.match(hedge, /return subject && TRADING \? <HedgeGate /, "a build that cannot open a perp reads nothing for one");
  for (const fact of ["hedge.loss", "hedge.cover", "hedge.range", "hedge.funding", "hedge.worst"]) assert.ok(hedge.includes(`t('${fact}'`), `${fact} on sight`);
  const page = read("components/predictions/EventPage.tsx");
  const tabs = page.indexOf('role="tablist"');
  const phoneHedge = page.indexOf("{more && phone && <Hedge ");
  assert.ok(tabs > 0 && phoneHedge > tabs, "on a phone the card follows the rules and the book");
  assert.ok(phoneHedge < page.indexOf("{phone && <Related "), "and comes before events like it");
});

test("no hedge words promise more than the numbers — no «same», «covers» only with its figure, in every language", () => {
  const en = read("i18n/messages/en/predictEvent.ts");
  assert.doesNotMatch(en, /\bsame\b/i);
  assert.doesNotMatch(en, /protects?/i);
  assert.doesNotMatch(en, /like your other notifications/);
  for (const lang of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const words = read(`i18n/messages/${lang}/predictEvent.ts`);
    const hedgeWords = words.slice(words.indexOf("  hedge: {"));
    assert.doesNotMatch(hedgeWords, /^    move: /m, `${lang}: the «moves the same the other way» line is gone`);
    for (const key of ["loss", "cover", "coverValue", "range", "rangeValue", "worst", "held", "full", "funding", "fundingValue"]) assert.match(words, new RegExp(`^    ${key}: '`, "m"), `${lang}: ${key}`);
    assert.match(words, /coverValue: '[^']*\{pct\}/, `${lang}: «covers» carries its number`);
    assert.match(words, /fundingValue: '[^']*\{dir, select, pay \{[^}]+\} other \{[^}]+\}\}[^']*'/, `${lang}: funding says who pays`);
    assert.match(words, /fundingValue: '[^']*\{usd\}/, `${lang}: funding carries its dollars`);
    assert.match(words, /^    scope: '[^']*\{minutes\}/m, `${lang}: the alert's line names its pause`);
  }
  /* Liquidation on the card itself, not only behind «i». */
  assert.match(en, /^    range: 'Liquidated at a move of',$/m);
  assert.match(en, /^    worst: 'Past that move the perp is liquidated /m);
});
