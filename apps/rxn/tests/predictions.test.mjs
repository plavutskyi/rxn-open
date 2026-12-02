import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { sourceFiles, specifiersOf } from "./guard.mjs";
import en from "../i18n/messages/en/index.ts";
import { FAR_ASK, levelOf, sideFigure, sideOf, sidesOf } from "../lib/predictions/sides.ts";
import { listChance, mergedTop } from "../lib/predictions/store.ts";

/**
 * The Predictions tab is behind its own flag: `RXN_PREDICTIONS` («off» unless a deployment names it). Its code
 * is reached through one door whose condition is written out, so a build that keeps «Predictions soon» carries none of
 * it; its reads sign nothing and its ticket is trading code, behind the trading door — in a build that trades only.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");
const target = (file, spec) => (spec.startsWith("@/") ? rel(resolve(ROOT, spec.slice(2))) : spec.startsWith(".") ? rel(resolve(dirname(join(ROOT, file)), spec)) : null);

test("nothing outside the tab reaches its components but through its door", () => {
  const offenders = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    /* A test that draws one of the tab's components to markup is not the app: no bundle carries it. */
    if (file.startsWith("components/predictions/") || file.endsWith(".test.mjs")) continue;
    for (const spec of specifiersOf(readFileSync(path, "utf8"))) {
      const to = target(file, spec);
      /* The prediction screener's own page: its route alone, behind its server switch, which needs the tab on. */
      if (/^app\/(?:\(site\)|[a-z]{2})\/predictions\/screener\/page\.tsx$/.test(file) && to === "components/predictions/screener/PredictScreenerPage") continue;
      /* The section's own page is drawn by the server through `SitePage`, which reaches the tab only by its door. */
      const way = to?.replace(/\.tsx?$/, "");
      if (to?.startsWith("components/predictions/") && way !== "components/predictions/door" && way !== "components/predictions/SitePage") offenders.push(`${file} → ${spec}`);
    }
  }
  assert.deepEqual(offenders, []);
  const page = readFileSync(join(ROOT, "components/predictions/SitePage.tsx"), "utf8");
  const inside = specifiersOf(page).filter((spec) => spec.startsWith("./"));
  assert.deepEqual(inside.sort(), ["./door", "./predictions.module.css"], "the page holds none of the tab's code but behind the door");
});

test("the door's one way in is the flag, written out, and a chunk loaded only behind it", () => {
  const door = read("components/predictions/door.tsx");
  const exports = [...door.matchAll(/^export const (\w+) = (.+);$/gm)];
  assert.deepEqual(exports.map((m) => m[1]), ["PredictionsDoor", "PredictionsSiteDoor"]);
  assert.match(exports[0][2], /^process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' \|\| process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' \? dynamic\(\(\) => import\('\.\/Predictions'\), \{ ssr: false \}\) : null$/);
  // The section's own page, drawn by the server first — behind the same flag, written out the same way, through
  // React's own lazy: next/dynamic writes its chunks' preloads without the page's nonce, which the policy refuses.
  assert.match(door, /^const Site = process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' \|\| process\.env\.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' \? lazy\(\(\) => import\('\.\/Site'\)\.then\(\(m\) => \(\{ default: m\.PredictionsSite \}\)\)\) : null;$/m);
  assert.match(exports[1][2], /^Site \? \(props: Parameters<typeof PredictionsSite>\[0\]\) => <Site \{\.\.\.props\} \/> : null$/);
  assert.doesNotMatch(door, /^import (?!dynamic from 'next\/dynamic';|\{ lazy \} from 'react';|type \{ PredictionsSite \} from '\.\/Site';)/m, "the door imports nothing but next/dynamic, React's lazy and a type");
});

test("the tab's reads sign nothing and trade nothing: lib/predictions and its components reach no trading code, no signing, no wallet", () => {
  const offenders = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (!file.startsWith("lib/predictions/") && !file.startsWith("components/predictions/")) continue;
    for (const spec of specifiersOf(readFileSync(path, "utf8"))) {
      const to = target(file, spec)?.replace(/\.tsx?$/, "") ?? "";
      if (spec === "viem" || spec.startsWith("viem/") || ["lib/trading/", "lib/wallet/", "lib/deposit/", "components/trading/"].some((dir) => to.startsWith(dir)) || /^engine\/(signing|key-vault|agent-key|actions|intent|ticket)$/.test(to)) {
        if (to === "components/trading/door") continue;
        // AGG's server code signs nothing (`lib/predictions/agg/`); its test signs a SIWE message with a made-up key, as the person's wallet would.
        if (file === "lib/predictions/agg/agg.test.mjs" && (spec === "viem" || spec.startsWith("viem/"))) continue;
        // «Mine»'s cash out sells through the trading store as the event's ticket does: reached only through its
        // own door, a dynamic import behind the build's trading condition written out in place, as the trading door's
        // branches are (`tests/door.test.mjs` `MINE_REACH`). Nothing else in the tab reaches trading code.
        if (file === "components/predictions/mine/sale-door.ts" && ["lib/trading/store", "lib/trading/tools/tools", "lib/trading/tools/outcome", "lib/trading/tools/types", "lib/wallet/store", "components/trading/agg-own"].includes(to)) continue;
        // The ladder bot live on Hyperliquid buys through the same store, by its own door shut the same way
        // (`tests/door.test.mjs` `HL_BOT_REACH`): the store, the ticket's fee on an outcome order, the account's outcome reads.
        if (file === "lib/predictions/bots/hl-door.ts" && ["lib/trading/store", "lib/trading/tools/outcome", "lib/trading/account"].includes(to)) continue;
        offenders.push(`${file} → ${spec}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("RXN's one bar links Predictions only where the build opens the tab", () => {
  const nav = read("lib/bar/nav.ts");
  assert.match(nav, /export const ROUTES: Routes = \{\n  predictions: PREDICTIONS !== 'off',\n  bridge: BRIDGE,\n  season: SEASON_START !== null,\n/);
  assert.match(nav, /\.\.\.\(routes\.predictions \? \(\[\{ id: 'predictions', place: 'predictions', href: PLACES\.predictions\.href, holds: \['predictions'\] \}\] as const\) : \[\]\),/, "a phone's Predict tab too");
  const terminal = read("components/Terminal.tsx");
  assert.match(terminal, /\{ready && predictions && PredictionsDoor && <PredictionsDoor desk=\{desk\} \/>\}/);
  assert.match(read("lib/section.ts"), /value === 'predictions' && predictions \? 'predictions' : 'trade'/, "a link to the tab on a build that keeps it «soon» opens Trade");
});

test("on the tab the header carries no perp — no market, day, layout, alerts or search — and the phone's trade page under it is out of reach", () => {
  const header = read("components/desk/Header.tsx");
  assert.match(header, /const predictions = useSection\(\(st\) => st\.section === 'predictions'\) && PREDICTIONS !== 'off';/);
  assert.match(header, /if \(predictions\) return null;/, "no market row: the market, its price and day, the layout, the alerts and the search");
  assert.match(read("components/phone/Phone.tsx"), /<div className=\{s\.under\} inert=\{predicting \|\| botting\}>/);
});

test("practice on an outcome needs no wallet and no trading code; a question's ticket names its outcome", () => {
  const page = read("components/predictions/Predictions.tsx");
  assert.match(page, /\{practice \? \(\s*<PaperTicket /, "practice first, before the live ticket's door");
  assert.match(read("components/predictions/EventPage.tsx"), /<span className=\{tone\}>\{t\(selling \? 'ticket\.sellSide' : 'ticket\.buy', \{ side: named\(chosen\.label\) \}\)\}<\/span>\s*\{event\.kind === 'multi' && <span> · \{named\(market\.label\)\}<\/span>\}/, "the ticket's head names the side and the outcome it buys, a level in words, the side in the page's language");
  assert.equal(en.predictions.ticket.buy, "Buy {side}", "in the words of the dictionary");
  assert.equal(en.predictions.ticket.sellSide, "Sell {side}", "on Sell, the head says Sell");
  const paper = read("components/predictions/PaperTicket.tsx");
  assert.doesNotMatch(paper, /from '(@\/lib\/(trading|wallet|deposit)|\.\.\/trading|@\/engine)/, "the practice ticket reaches nothing that trades");
  assert.match(read("components/trading/PredictionTicket.tsx"), /const label = multi \? `\$\{market\.label\} — \$\{chosen\.label\}` : chosen\.label;/);
});

test("each side by its own ask: a side anyone sells keeps its price; «Thin» stands where the payout does", () => {
  /* Cases as the live books stood. */
  assert.deepEqual(sidesOf({ yes: 0.123, no: null }), { yes: "thin", no: "none" }, "BTC > 74,580: Yes sold at 12.3¢ — its price; No offered by no one — a dash");
  assert.deepEqual(sidesOf({ yes: 0.229, no: 0.98 }), { yes: "thin", no: "far" }, "ETH: Up at 22.9¢ keeps its price; Down at 98¢ on a thin book — «Thin» in its place");
  assert.deepEqual(sidesOf({ yes: 0.8, no: 0.351 }), { yes: "thin", no: "thin" }, "HYPE: Down at 35.1¢ and Up at 80¢ both keep their prices");
  assert.deepEqual(sidesOf({ yes: 0.999, no: 0.999 }), { yes: "far", no: "far" }, "SOL's sellers only at 99.9¢: «Thin», never «Up 99.9¢ / Down 99.9¢»");
  assert.deepEqual(sidesOf({ yes: 0.461, no: 0.541 }), { yes: "price", no: "price" }, "a spread of 0.2 points: prices and payouts");
  assert.deepEqual(sidesOf({ yes: 0.55, no: 0.55 }), { yes: "price", no: "price" }, "a spread of exactly 10 points is not past the rule");
  assert.deepEqual(sidesOf({ yes: 0.98, no: 0.025 }), { yes: "price", no: "price" }, "98¢ on a tight book is a price like any other");
  assert.deepEqual(sidesOf({ yes: null, no: null }), { yes: "none", no: "none" }, "nothing offered: dashes, not «Thin»");
  assert.equal(sideOf(0.969, null), "thin");
  assert.equal(sideOf(FAR_ASK, null), "far");
  /* What the button shows: the price whenever the side can be bought; «Thin» in the payout's place; once a row. */
  assert.deepEqual(sideFigure("thin"), { price: true, under: "thin" }, "«12.3¢ · Thin»: Thin in place of the payout, not of the price");
  assert.deepEqual(sideFigure("far"), { price: false, under: "thin" }, "only ≥ 97¢ on a thin book loses its price");
  assert.deepEqual(sideFigure("none"), { price: false, under: "dash" });
  assert.deepEqual(sideFigure("price"), { price: true, under: "times" });
  assert.deepEqual(sideFigure("thin", true), { price: true, under: "times" }, "the row says Thin already: the button shows its payout");
  assert.deepEqual(sideFigure("far", true), { price: false, under: "dash" }, "the row says Thin already: a far side a dash, never Thin a third time");
  const parts = read("components/predictions/parts.tsx");
  assert.doesNotMatch(parts, /sideBare/, "no side stands as its name alone: a price, «Thin» or a dash");
  assert.match(parts, /const figure = sideFigure\(state, said\);/, "the button reads the one rule");
  for (const file of ["Tile.tsx", "EventPage.tsx", "Fast.tsx", "Predictions.tsx"]) {
    const text = read(`components/predictions/${file}`);
    assert.doesNotMatch(text, /thinOf/, `${file}: no market-wide thin rule left`);
    for (const button of text.match(/<SideButton [^\n]*\/>/g) ?? []) assert.match(button, /state=\{(?:sides\.(?:yes|no)|n === 0 \? sides\.yes : sides\.no)\}/, `${file}: every side button reads its own side — ${button.slice(0, 80)}`);
  }
  /* A row with a chance figure says «Thin» once, under the name; its buttons do not repeat it. */
  for (const file of ["Tile.tsx", "EventPage.tsx", "Fast.tsx"]) assert.match(read(`components/predictions/${file}`), /const said = chance\.kind === 'thin';/, `${file}: the row's Thin said once`);
});

test("the chance and the buttons read one book: never «Chance: Thin» beside «Up 99.0¢ / Down 4.1¢»", () => {
  const market = { yes: { coin: "#1" }, no: { coin: "#2" }, mid: null };
  /* Yes's own book holds sellers only at 99¢, No's sellers only at 4.1¢ — alone, Yes reads «Thin»; as one book, bid 95.9¢, ask 99¢. */
  const tops = { "#1": { bid: null, ask: 0.99, at: 1 }, "#2": { bid: null, ask: 0.041, at: 1 } };
  assert.deepEqual(mergedTop(tops, market), { bid: 0.959, ask: 0.99 });
  const chance = listChance({ tops, lasts: {} }, market);
  assert.equal(chance.kind, "mid", "a chance, as the buttons' book gives one");
  assert.ok(Math.abs(chance.p - 0.9745) < 1e-9, String(chance.p));
  /* Thin on the buttons is thin on the chance: one rule, one book. */
  const thin = { "#1": { bid: null, ask: 0.123, at: 1 }, "#2": { bid: null, ask: null, at: 1 } };
  assert.equal(listChance({ tops: thin, lasts: {} }, market).kind, "thin");
  assert.match(read("components/predictions/Fast.tsx"), /const asks = asksOf\(tops, market\);[\s\S]*?const chance = listChance\(\{ tops, lasts \}, market\);/);
  assert.match(read("components/predictions/parts.tsx"), /const top = mergedTop\(tops, market\);/, "the buttons' asks are the one book's");
});

test("a level reads in words: a «hit» question's arrows — «Reaches $120,000», «Dips to $70,000»; a sign at one moment — «Above», «Below»; in every language", async () => {
  assert.deepEqual(levelOf("↓ 70,000", "What price will Bitcoin hit in November?"), { way: "dips", price: "$70,000" });
  assert.deepEqual(levelOf("↑ 120,000", "What price will Bitcoin hit in November?"), { way: "reaches", price: "$120,000" });
  assert.deepEqual(levelOf("↑$130k"), { way: "reaches", price: "$130K" }, "an arrow is a touch whatever the title");
  assert.deepEqual(levelOf("<3.5"), { way: "below", price: "$3.5" });
  assert.deepEqual(levelOf("> 120,000", "Bitcoin above ___ on November 30?"), { way: "above", price: "$120,000" });
  assert.deepEqual(levelOf("> 120,000", "Will Bitcoin reach $120k in 2026?"), { way: "reaches", price: "$120,000" }, "a question about reaching a price: a touch");
  for (const name of ["Jordan Bardella", "No change", "↑ Bitcoin", "Over 2.5", "2027"]) assert.equal(levelOf(name), null, `${name} is no level`);
  for (const lang of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const { default: words } = await import(`../i18n/messages/${lang}/predictions.ts`);
    for (const key of ["above", "below", "reaches", "dips"]) assert.match(words.side[key], /\{price\}/, `${lang}: side.${key} names the level`);
    assert.equal(new Set(["above", "below", "reaches", "dips"].map((k) => words.side[k])).size, 4, `${lang}: four ways, four words`);
    assert.ok(words.side.farTitle.includes("97"), `${lang}: a far side's title names 97¢`);
  }
});

test("«Thin» fits a phone's side button in every language: never «Poca liquidez» cut in 80 px", async () => {
  for (const lang of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const { default: words } = await import(`../i18n/messages/${lang}/predictions.ts`);
    assert.ok([...words.side.thin].length <= 10, `${lang}: «${words.side.thin}» is a word, not a phrase`);
  }
});

test("Radar: rows, not paragraphs — the lead, the scope and the risk behind «i», an empty part left out, Open beside its title", () => {
  const radar = read("components/predictions/Radar.tsx");
  assert.doesNotMatch(radar, /<p className=\{p\.dim\}>\{t\('lead'\)\}<\/p>/, "no lead under the name");
  assert.doesNotMatch(radar, /t\('perp\.none'\)/, "no empty part with a line of its own");
  assert.match(radar, /\{rows\.pairs\.length > 0 && \(/, "the pairs part only with a pair");
  assert.match(radar, /\{(?:rows\.perp|filteredPerp)\.length > 0 && \(/, "event against perp only with a row");
  assert.match(radar, /<div className=\{s\.top\}>\s*<div className=\{s\.what\}>[\s\S]*?<\/div>\s*<div className=\{s\.opens\}>/, "the title and its Open together");
  assert.match(read("components/predictions/radar.module.css"), /\.desk \.opens \{\s*order: 1;\s*grid-column: -2 \/ -1;/, "on a desk, Open in every row's last column");
});

test("Radar on a phone: each part's first rows, the rest behind «Show all N» — a screen or two, not ~21,600 px", async () => {
  const radar = read("components/predictions/Radar.tsx");
  assert.match(radar, /export const FOLD_ROWS = 3;/);
  // A phone folds always; the clean tab (`v2`) folds a desk too.
  assert.match(radar, /<Folded rows=\{rows\.pairs\} fold=\{v2 \|\| !desk\}/, "the pairs fold on a phone");
  assert.match(radar, /<Folded rows=\{(?:rows\.perp|pricedPerp)\} fold=\{v2 \|\| !desk\}/, "event against perp folds on a phone");
  assert.match(radar, /const v2 = usePredictions2\(\);/, "the desk folds only behind the clean tab's switch");
  for (const lang of ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"]) {
    const { default: words } = await import(`../i18n/messages/${lang}/radar.ts`);
    assert.match(words.fold.all, /\{n\}/, `${lang}: «Show all» says how many`);
    assert.ok(words.fold.less.length > 0, lang);
  }
});

test("touch targets of 44 px on the tab: boards, views, chips, the star, a card's foot, a page's tabs", () => {
  const css = read("components/predictions/predictions.module.css");
  const rule = (sel) => css.match(new RegExp(`\\n${sel.replace(/\./g, "\\.")} \\{([^}]*)\\}`))?.[1] ?? "";
  assert.match(rule(".board"), /min-height: 44px;/);
  assert.match(rule(".ctab"), /height: 44px;/);
  assert.match(rule(".tab"), /height: 44px;/);
  assert.match(rule(".chip"), /height: 44px;/);
  assert.match(rule(".star"), /width: 44px;\s*height: 44px;/);
  assert.match(rule(".tileFootButton"), /min-height: 44px;/);
  assert.doesNotMatch(rule(".stripTitle"), /nowrap/, "Fast's «Settles …» wraps, never cut");
  assert.doesNotMatch(css, /overflow-wrap: anywhere/, "names wrap by whole words");
});
