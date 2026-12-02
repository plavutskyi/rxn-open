import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LIVE_LOCALES } from "../../i18n/config.ts";
import { DICTIONARIES } from "../../i18n/messages/index.ts";
import { CLOSED_COUNTRIES, CLOSED_REGIONS } from "./closed.ts";
import { PREDICT_COUNTRIES_HREF, PREDICT_NOTES, PREDICT_PLACE_WORDS, PREDICT_POINTER_NOTES, PREDICT_ROW_IDS, PREDICT_ROWS, predictRowsFor, sourcesOf, UA_POLYMARKET_DECISION } from "./predict.ts";
import { predictCells, predictDocValues } from "./predict-words.ts";
import { AGG_DEFAULT_VENUES } from "./values.ts";
import { forBuild, OWN_TEXTS } from "./text/index.ts";

const APP = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => readFileSync(join(APP, path), "utf8");
const placesOf = (row) => row.facts.flatMap((f) => f.places);
const isoOf = (row) => placesOf(row).filter((p) => "iso" in p).map((p) => p.iso);
const wordsOf = (row) => placesOf(row).filter((p) => "word" in p).map((p) => p.word);
const rowOf = (id) => PREDICT_ROWS.find((r) => r.id === id);
const OWN_PAGE = /^\/restricted#[a-z]+$/;

test("one row each, in the reader's order: RXN, Hyperliquid, AGG, then the venues", () => {
  assert.deepEqual(PREDICT_ROWS.map((r) => r.id), [...PREDICT_ROW_IDS]);
  for (const row of PREDICT_ROWS) {
    assert.ok(row.facts.length > 0, row.id);
    for (const fact of row.facts) {
      for (const place of fact.places) if ("iso" in place) assert.match(place.iso, /^[A-Z]{2}$/, `${row.id}: ${place.iso}`);
      for (const place of fact.places) if ("word" in place) assert.ok(PREDICT_PLACE_WORDS.includes(place.word), `${row.id}: ${place.word}`);
      if (fact.note !== null) assert.ok(PREDICT_NOTES.includes(fact.note), `${row.id}: ${fact.note}`);
      assert.ok(fact.places.length > 0 || fact.note !== null, `${row.id}: a fact that says nothing`);
      const { href, checked } = fact.source;
      if (href !== null) assert.match(href, /^(?:\/restricted#[a-z]+|https:\/\/[a-z0-9.-]+(?:\/\S*)?)$/, row.id);
      if (checked !== null) assert.match(checked, /^\d{4}-\d{2}-\d{2}$/, row.id);
    }
    assert.equal(new Set(placesOf(row).map((p) => JSON.stringify(p))).size, placesOf(row).length, `${row.id}: a place twice`);
  }
});

test("every fact stands on its own source: a venue's fact names places or says anything only from a page RXN checked, with the day", () => {
  for (const row of PREDICT_ROWS)
    for (const fact of row.facts) {
      const { href, checked } = fact.source;
      // RXN's own sections of the Restricted Jurisdictions: the binding text itself, no reading to date.
      if (href !== null && OWN_PAGE.test(href)) {
        assert.equal(row.id, "rxn", `${row.id}: only RXN's own row stands on RXN's own page`);
        assert.equal(checked, null);
        continue;
      }
      if (checked === null) {
        // Not checked: no place, and no note but one that sends the reader to the venue's own list or terms.
        assert.deepEqual(fact.places, [], `${row.id}: places with no checked source behind them`);
        assert.ok(PREDICT_POINTER_NOTES.includes(fact.note), `${row.id}: «${fact.note}» says something with no checked source behind it`);
      } else {
        assert.ok(href?.startsWith("https://"), `${row.id}: a checked source names its page`);
        assert.ok(!PREDICT_POINTER_NOTES.includes(fact.note), `${row.id}: a checked source names what it says`);
      }
    }
  const checked = PREDICT_ROWS.filter((r) => r.facts.some((f) => f.source.checked !== null)).map((r) => r.id);
  assert.deepEqual(checked, ["hyperliquid", "agg", "polymarket"]);
});

test("Ukraine and Polymarket: the regulator's own decision is the source — its number, the day it was taken, the day RXN checked it", () => {
  const [ua, list] = rowOf("polymarket").facts;
  assert.deepEqual(ua.places, [{ iso: "UA" }]);
  assert.equal(ua.note, "uaRegulator");
  assert.equal(ua.source, UA_POLYMARKET_DECISION);
  assert.deepEqual(UA_POLYMARKET_DECISION.decision, { body: "nkek", number: "695", decided: "2025-12-10" });
  assert.equal(UA_POLYMARKET_DECISION.kind, "decision");
  assert.equal(UA_POLYMARKET_DECISION.href, "https://nkek.gov.ua/npas/695-10-12-2025");
  assert.match(UA_POLYMARKET_DECISION.checked, /^2026-\d{2}-\d{2}$/);
  assert.ok(UA_POLYMARKET_DECISION.checked > UA_POLYMARKET_DECISION.decision.decided);
  // Polymarket's own list is a separate source, not checked: it names no place.
  assert.deepEqual(list.places, []);
  assert.equal(list.note, "venueList");
  assert.equal(list.source.checked, null);
  assert.equal(list.source.kind, "list");
  assert.deepEqual(sourcesOf(rowOf("polymarket")).map((s) => s.kind), ["decision", "list"]);
  // A decision is a source only with all it names.
  for (const row of PREDICT_ROWS) for (const { source } of row.facts) assert.equal(source.kind === "decision", Boolean(source.decision?.number && source.decision?.decided), row.id);
});

test("RXN's own row is the place list the rest of the site holds: every closed country, the territories, the occupied regions", () => {
  const [excluded, sanctioned] = rowOf("rxn").facts;
  const territories = ["PR", "GU", "VI", "AS", "MP", "UM"];
  const all = [...excluded.places, ...sanctioned.places];
  const words = all.filter((p) => "word" in p).map((p) => p.word);
  const iso = all.filter((p) => "iso" in p).map((p) => p.iso);
  for (const code of CLOSED_COUNTRIES) {
    if (territories.includes(code)) assert.ok(words.includes("usTerritories"), code);
    // Russia and Belarus by name, as far as sanctions reach — as the Restricted Jurisdictions name them.
    else if (code === "RU" || code === "BY") assert.ok(sanctioned.places.some((p) => p.word === "russiaBelarus"), code);
    else assert.ok(iso.includes(code), code);
  }
  assert.ok(CLOSED_REGIONS.UA && words.includes("occupied"));
  // The excluded jurisdictions point to their section, the sanctioned places to theirs.
  assert.equal(excluded.source.href, "/restricted#everywhere");
  assert.deepEqual(isoOf({ facts: [excluded] }), ["US", "CA", "GB"]);
  assert.equal(sanctioned.source.href, "/restricted#sanctioned");
  assert.ok(isoOf({ facts: [sanctioned] }).every((c) => ["CU", "IR", "KP", "SY"].includes(c)));
  for (const doc of ["restricted"]) {
    const ids = OWN_TEXTS.en[doc].sections.map((s) => s.id);
    assert.ok(ids.includes("everywhere") && ids.includes("sanctioned"));
  }
  assert.match(JSON.stringify(OWN_TEXTS.en.restricted), /Russia and Belarus, to the extent sanctions apply/);
});

test("AGG's row is the list the Restricted Jurisdictions has always named for AGG; Hyperliquid's keeps the citizens and the outcome markets' further places", () => {
  const names = new Intl.DisplayNames(["en-US"], { type: "region" });
  const agg = rowOf("agg");
  const aggBefore = "Cuba, Iran, North Korea, Syria, Crimea, the Donetsk and Luhansk regions, the United States, the United Kingdom, France, Belgium, Ontario, Singapore, Poland, Thailand and Taiwan";
  for (const code of isoOf(agg)) assert.ok(aggBefore.includes(names.of(code)), code);
  assert.deepEqual(wordsOf(agg), ["ontario", "crimea", "donetsk", "luhansk"]);
  assert.equal(agg.facts[0].source.href, "https://build.agg.market/terms-and-conditions");
  const hl = rowOf("hyperliquid");
  assert.deepEqual(hl.facts.map((f) => f.note), [null, "hlCitizens", "hip4More"]);
  assert.ok(hl.facts.every((f) => f.source.href === "https://app.hyperliquid.xyz/terms" && f.source.checked === "2026-11-05"));
  assert.equal(sourcesOf(hl).length, 1, "one source, named once");
});

test("the rows follow the deployment's AGG venues: a venue's row only where it routes, the rest in one", () => {
  // The same list as AGG's settings (`legal.test.mjs` holds the two equal).
  const DEFAULT_VENUES = AGG_DEFAULT_VENUES;
  assert.deepEqual(predictRowsFor([...DEFAULT_VENUES]).map((r) => r.id), ["rxn", "hyperliquid", "agg", "polymarket", "kalshi", "others"]);
  assert.deepEqual(predictRowsFor([...DEFAULT_VENUES]).find((r) => r.id === "others").venues, DEFAULT_VENUES.filter((v) => v !== "polymarket" && v !== "kalshi"));
  assert.deepEqual(predictRowsFor(["polymarket"]).map((r) => r.id), ["rxn", "hyperliquid", "agg", "polymarket"]);
  assert.deepEqual(predictRowsFor(["limitless"]).map((r) => r.id), ["rxn", "hyperliquid", "agg", "others"]);
  assert.deepEqual(predictRowsFor([]).map((r) => r.id), ["rxn", "hyperliquid", "agg"], "AGG's terms still hold a balance left there");
});

test("every live language draws every row: names, places, notes, sources and dates, nothing left as a key", () => {
  for (const locale of LIVE_LOCALES) {
    const t = DICTIONARIES[locale].predictCountries;
    for (const word of PREDICT_PLACE_WORDS) assert.ok(t.places[word], `${locale} ${word}`);
    for (const note of PREDICT_NOTES) assert.ok(t.notes[note], `${locale} ${note}`);
    assert.ok(t.ticket && t.prevail && t.yours && t.placeNote && t.factJoin && t.source.decision.nkek, locale);
    const cells = predictCells(locale, {});
    assert.deepEqual(cells.map((c) => c.id), ["rxn", "hyperliquid", "agg", "polymarket", "kalshi", "others"], locale);
    for (const cell of cells) {
      const row = rowOf(cell.id);
      assert.equal(cell.facts.length, row.facts.length, `${locale} ${cell.id}: one line a fact`);
      assert.equal(cell.sources.length, sourcesOf(row).length, `${locale} ${cell.id}: each source once`);
      for (const text of [cell.venue, cell.where, ...cell.facts, ...cell.sources.map((s) => s.text)]) {
        assert.ok(text.length > 0, `${locale} ${cell.id}`);
        assert.doesNotMatch(text, /predictCountries\.|\{|\}/, `${locale} ${cell.id}: «${text}»`);
      }
      sourcesOf(row).forEach((source, i) => assert.equal(cell.sources[i].checked === null, source.checked === null, `${locale} ${cell.id} source ${i}`));
      assert.doesNotMatch(cell.where, /\.\.|。。/, `${locale} ${cell.id}: a date's own dot and the sentence's`);
    }
    // Ukraine's line names the day of the decision, and its source the decision's number and day.
    const poly = cells.find((c) => c.id === "polymarket");
    assert.match(poly.facts[0], /2025/, `${locale}: the day of the decision`);
    assert.match(poly.sources[0].text, /695/, `${locale}: the decision's number`);
    assert.match(poly.sources[0].text, /2025/, `${locale}: the decision's day`);
    assert.ok(poly.sources[0].checked, `${locale}: the day RXN checked it`);
    assert.equal(poly.sources[1].checked, null, `${locale}: Polymarket's own list, not checked`);
    // Russia and Belarus stand by name in RXN's own row.
    assert.equal(cells.find((c) => c.id === "rxn").facts[1].includes(t.places.russiaBelarus), true, locale);
  }
  const en = predictCells("en", {});
  const cell = (id) => en.find((c) => c.id === id);
  assert.deepEqual(cell("agg").sources, [{ text: "AGG terms", href: "https://build.agg.market/terms-and-conditions", checked: "Checked on Nov 5, 2026" }]);
  assert.equal(cell("agg").where, "United States, United Kingdom, France, Belgium, Ontario (Canada), Singapore, Poland, Thailand, Taiwan, Cuba, Iran, North Korea, Syria, Crimea, Donetsk region, Luhansk region");
  assert.deepEqual(cell("polymarket").facts, ["Ukraine: access restricted under the decision of the national electronic communications regulator (NKEK) of December 10, 2025", "The places on Polymarket’s own list"]);
  assert.equal(cell("polymarket").where, "Ukraine: access restricted under the decision of the national electronic communications regulator (NKEK) of December 10, 2025. The places on Polymarket’s own list");
  assert.deepEqual(cell("polymarket").sources[0], { text: "NKEK resolution No. 695 of Dec 10, 2025", href: "https://nkek.gov.ua/npas/695-10-12-2025", checked: "Checked on Nov 20, 2026" });
  assert.doesNotMatch(cell("polymarket").where, /since/, "a decision of a day, not a state since a day");
  assert.deepEqual(cell("rxn").sources.map((s) => s.href), ["/restricted#everywhere", "/restricted#sanctioned"]);
  assert.equal(cell("rxn").facts[0], "United States, U.S. territories, Canada, United Kingdom");
  assert.match(cell("rxn").facts[1], /^Cuba, Iran, North Korea, Syria, the Russian-occupied regions of Ukraine, Russia and Belarus \(as far as sanctions apply\), anyone under sanctions$/);
  assert.deepEqual(cell("hyperliquid").facts.slice(1), ["Also the citizens of places under sanctions or export controls, wherever they live", "Outcome markets (HIP-4) may also be closed in further places Hyperliquid designates"]);
  assert.equal(cell("kalshi").where, "The places in Kalshi’s own terms");
  assert.doesNotMatch(JSON.stringify(en), /identity/i, "nothing about Kalshi checking identity without a source");
  assert.equal(cell("others").venue, "Limitless, Opinion, Predict, Pred, Tiprun, Probable, Myriad, Novig, ProphetX, BetDEX");
  const uk = predictCells("uk", {});
  assert.match(uk.find((c) => c.id === "agg").where, /^Сполучені Штати, Велика Британія, Франція/);
  assert.match(uk.find((c) => c.id === "polymarket").facts[0], /^Україна: доступ обмежено за рішенням .* від 10 грудня 2025 р\.$/);
  assert.match(uk.find((c) => c.id === "polymarket").where, /від 10 грудня 2025 р\. Місця з власного списку Polymarket$/);
  assert.match(uk.find((c) => c.id === "polymarket").sources[0].text, /^Постанова НКЕК № 695 від/);
  assert.deepEqual(predictCells("en", { RXN_AGG_VENUES: "polymarket,limitless" }).find((c) => c.id === "others").venue, "Limitless");
});

test("the docs name the same cells, every row present whatever the deployment routes to", () => {
  const values = predictDocValues("en", { RXN_AGG_VENUES: "polymarket" });
  assert.deepEqual(Object.keys(values).sort(), ["predictAgg", "predictHyperliquid", "predictKalshi", "predictOtherVenues", "predictOthers", "predictPolymarket", "predictRxn"]);
  assert.equal(values.predictAgg, predictCells("en", {}).find((c) => c.id === "agg").where);
  assert.equal(values.predictPolymarket, predictCells("en", {}).find((c) => c.id === "polymarket").where);
  assert.equal(values.predictOtherVenues, "Limitless, Opinion, Predict, Pred, Tiprun, Probable, Myriad, Novig, ProphetX, BetDEX", "no other venue here: the default list names them");
  assert.match(read("lib/docs/facts.ts"), /\.\.\.predictDocValues\(locale, env\)/);
  // In every language the chapter points at the table itself, and on a phone its rows read as cards.
  for (const locale of LIVE_LOCALES) {
    const text = read(`lib/docs/content/${locale}.ts`);
    const part = text.slice(text.indexOf("id: 'countries'"), text.indexOf("{predictOthers}'],"));
    assert.match(part, /\]\(\/restricted#predictions\)/, locale);
    assert.match(text.slice(text.indexOf("{predictOthers}'],"), text.indexOf("{predictOthers}'],") + 80), /stack: true/, locale);
  }
});

test("the Restricted Jurisdictions hold one venues table: the drawn one, where the old venues anchor lands too", () => {
  for (const [locale, texts] of Object.entries(OWN_TEXTS)) {
    for (const doc of ["restricted", "terms"]) {
      const section = forBuild(texts, false)[doc].sections.find((s) => s.id === "predictions");
      assert.ok(section, `${locale} ${doc}#predictions`);
      assert.ok(section.blocks.some((b) => typeof b === "object" && b.drawn === "predictions"), `${locale} ${doc}: the table`);
    }
    const restricted = forBuild(texts, false).restricted;
    const tables = restricted.sections.flatMap((s) => s.blocks.filter((b) => typeof b === "object" && ("drawn" in b || ("table" in b && b.table.head.length === 3))).map(() => s.id));
    assert.deepEqual(tables, ["predictions"], `${locale}: one venues table`);
    assert.ok(!restricted.sections.some((s) => s.id === "venues"), `${locale}: no second venues section`);
    assert.deepEqual(restricted.sections.find((s) => s.id === "predictions").also, ["venues"], `${locale}: #venues lands on it`);
    // Nothing beside the table names a venue's countries the table does not, or says RXN has not read what it names.
    const words = JSON.stringify(restricted.sections.find((s) => s.id === "predictions").blocks);
    assert.doesNotMatch(words, /Germany|Німеччин|Polymarket|Kalshi/, locale);
  }
  const page = read("components/legal/Legal.tsx");
  assert.match(page, /section\.also\?\.map\(\(id\) => <span key=\{id\} id=\{id\}/);
  assert.equal(PREDICT_COUNTRIES_HREF, "/restricted#predictions");
  assert.match(page, /if \('drawn' in block\) return <PredictCountries locale=\{locale\} \/>;/);
  const table = read("components/legal/PredictCountries.tsx");
  assert.match(table, /predictCells\(locale\)/);
  assert.match(table, /t\('prevail'\)/);
  assert.match(table, /t\('yours'\)/);
  // No gate: nothing on the site refuses a prediction by country.
  assert.doesNotMatch(table + read("lib/legal/predict.ts") + read("lib/legal/predict-words.ts"), /closedPlace|x-vercel-ip-country|headers\(\)/);
});
