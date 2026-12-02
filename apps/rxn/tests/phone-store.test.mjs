import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { logoOf, plateOf } from "../lib/market/names.ts";
import { ON_LIGHT } from "../lib/market/plates.ts";

/**
 * The phone before the Solana dApp Store: the coin's mark never an empty circle, the first visit's hint over the
 * chart instead of a row over the book, a calmer chart bar, and 44 px under every thumb on Markets, the search, the simple
 * ticket and Portfolio. The layout is measured in a real browser.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
/** The body of the first rule in `css` that starts with `selector`, after `from`. */
const rule = (css, selector, from = 0) => {
  const at = css.indexOf(`${selector} {`, from);
  assert.ok(at >= 0, selector);
  return css.slice(at, css.indexOf("}", at));
};

test("a dark mark on a clear ground stands on a light disc, in the terminal and on the pages rxn.gg writes, from one list", () => {
  for (const file of ON_LIGHT) assert.ok(existsSync(join(ROOT, "public/coins", `${file}.webp`)), `${file}.webp is a logo the site serves`);
  for (const coin of ["ETH", "XRP", "ADA", "NEAR"]) assert.equal(plateOf(coin), true, `${coin}: its dark mark would vanish on the ink`);
  // Bitcoin's own orange disc, Hyperliquid's light mark, Polkadot's pink: they read on the ink as they are.
  for (const coin of ["BTC", "HYPE", "DOT", "SOL"]) assert.equal(plateOf(coin), false, coin);
  assert.equal(plateOf("zzz:NOTHING"), false, "no logo, no disc: the ticker's letters");
  assert.ok(logoOf("ETH"));
  // One list: the server's pages read the same set, no copy of their own.
  const pages = read("lib/markets/pages.ts");
  assert.match(pages, /import \{ ON_LIGHT \} from '\.\.\/market\/plates\.ts';/);
  assert.doesNotMatch(pages, /const ON_LIGHT/);
});

test("the coin's logo: its letters until the picture comes and where it cannot, the disc for a dark mark, at once on the first screen", () => {
  const list = read("components/markets/MarketList.tsx");
  const logo = list.slice(list.indexOf("export function CoinLogo"), list.indexOf("export function MarketName"));
  assert.match(logo, /onError=\{\(\) => setState\('gone'\)\}/, "a picture that cannot come leaves the letters");
  assert.match(logo, /\{state === 'wait' && letters\}/, "the letters stand while it comes");
  assert.match(logo, /if \(img\?\.complete\) setState\(img\.naturalWidth > 0 \? 'shown' : 'gone'\);/, "a picture the browser already had is read at once");
  assert.match(logo, /data-plate=\{plate \? '' : undefined\}/);
  assert.match(logo, /loading=\{eager \? 'eager' : 'lazy'\}/);
  assert.match(logo, /fetchPriority=\{eager \? 'high' : 'auto'\}/);
  assert.match(read("components/desk/Venues.tsx"), /<CoinLogo coin=\{coin\} size=\{size\} eager \/>/, "the market's name over the chart: fetched at once");
  const css = read("components/markets/markets.module.css");
  assert.match(rule(css, ".logo[data-wait]"), /opacity: 0;/);
  assert.match(rule(css, ".logo[data-plate]"), /background: #eef1ff;/);
  assert.match(rule(css, ".logoBox > *"), /grid-area: 1 \/ 1;/);
});

test("a tab of one letter keeps a thumb's width", () => {
  const css = read("components/phone/phone.module.css");
  // A tab of one letter (ja «板») keeps 22 px: with the 11 px reach on either side, 44.
  assert.match(css, /\.tab \{\n  min-width: 22px;\n\}\n\n\.tab::after \{\n  content: '';\n  position: absolute;\n  inset: 0 -11px;/);
});

test("a phone's chart bar: intervals, indicators and settings — no drawing pencil, the feed's state only when it is not live", () => {
  const css = read("components/chart/chart.module.css");
  const block = css.slice(css.indexOf("/* A phone's bar, calmer"));
  assert.match(block, /:global\(:where\(html:not\(\[data-desk\]\)\)\) \.core :global\(\.ryntra-chart__draw-toggle\),\n\s+:global\(:where\(html:not\(\[data-desk\]\)\)\) \.core :global\(\.ryntra-chart__state--live\) \{\n\s+display: none;/);
  // Inside the phone's container query, never the desk's: a narrow chart block on the desk keeps its pencil.
  const query = css.lastIndexOf("@container superchart (max-width: 480px)", css.indexOf("/* A phone's bar, calmer"));
  assert.ok(query > 0 && css.slice(query, css.indexOf("/* A phone's bar, calmer")).split("}").length > 1);
  assert.doesNotMatch(block.slice(0, block.indexOf("}\n}")), /state--warn/, "a feed that is not live still says so");
});

test("44 px under every thumb: Markets' rows, star, chips and heads; the search's Cancel, tabs, heads and chips; the simple ticket's lines; Portfolio's buttons", () => {
  const markets = read("components/markets/markets.module.css");
  const touch = markets.slice(markets.indexOf("/*\n * The Markets sheet under a thumb"));
  assert.match(touch, /@media \(pointer: coarse\)/);
  assert.match(touch, /\.item \{\n\s+padding-top: 0;\n\s+padding-bottom: 0;/, "the row's whole height is its button");
  assert.match(touch, /\.pickRow \{\n\s+min-height: 44px;/);
  assert.match(touch, /\.star::after \{\n\s+content: '';\n\s+position: absolute;\n\s+inset: -8px;/, "28 + 2 × 8");
  assert.match(touch, /\.list \.chips \{\n\s+margin-block: -4px;\n\s+padding-block: 4px;/, "the scrolling row leaves the reach room");
  assert.match(touch, /\.list \.chip::after \{\n\s+content: '';\n\s+position: absolute;\n\s+inset: -4px 0;/, "36 + 2 × 4");
  assert.match(touch, /\.top \.filtersCompact \{\n\s+width: 44px;/);
  for (const part of [touch]) assert.match(part, /:global\(:where\(html:not\(\[data-desk\]\)\)\)/, "a desk on a touch screen keeps its list");

  assert.match(touch, /\.list \.chip \{\n\s+position: relative;\n\s+justify-content: center;\n\s+min-width: 44px;\n\s+height: 36px;/, "«All» as wide as a thumb");
  assert.match(touch, /\.top \{\n\s+gap: 14px;/, "Filters clear of the «i»'s reach");

  const search = read("components/desk/search.module.css");
  const phone = search.slice(search.indexOf("@media (max-width: 899px)"), search.indexOf("@media (hover: hover) and (pointer: fine)"));
  assert.match(phone, /\.cancel,\n\s+\.tab \{\n\s+height: 44px;/);
  assert.match(phone, /\.tab \{\n\s+justify-content: center;\n\s+min-width: 44px;/, "the favourites' star and «All»");
  assert.match(phone, /\.heads \{\n\s+height: 46px;/, "44 between the row's two rules");
  assert.match(phone, /\.quick \{\n\s+margin-block: -5px;\n\s+padding-block: 5px;/);
  assert.match(phone, /\.chip::after \{\n\s+content: '';\n\s+position: absolute;\n\s+inset: -5px 0;/, "34 + 2 × 5");

  const simple = read("components/simple/simple.module.css");
  assert.match(simple, /@media \(pointer: coarse\) \{\n\s+:global\(:where\(html:not\(\[data-desk\]\)\)\) \.line \{\n\s+min-height: 40px;/, "40 + the 4 px gap: the two «i» never cross");

  const account = read("components/account/page.module.css");
  assert.match(account, /@media \(pointer: coarse\) \{\n\s+:global\(:where\(html:not\(\[data-desk\]\)\)\) \.go,\n\s+:global\(:where\(html:not\(\[data-desk\]\)\)\) \.ghost \{\n\s+height: 44px;/);
});
