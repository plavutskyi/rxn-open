/**
 * Spot in the ticket behind `RXN_SPOT_TRADE`, off by default: without it the ticket is as it was — no «Perp ·
 * Spot», no spot order, none of its words in the browser, none of its marks in a build; with it, the spot pair's ticket
 * through the one door, every figure the engine's quote, every order the trade tools' `placeSpot`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { browserMessages } from "../i18n/messages/index.ts";
import { buildEnv, SPOT_TRADE } from "../lib/network.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("off by default: rxn.gg's build names nothing, this test's process names nothing", () => {
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: "0x00000000000000000000000000000000000000b1" }).NEXT_PUBLIC_RXN_SPOT_TRADE, "off");
  assert.equal(SPOT_TRADE, false);
});

test("the ticket's block reaches spot only through the door, and only while the build names it", () => {
  const door = read("components/trading/door.tsx");
  for (const name of ["SpotTicketDoor", "SpotSwitchDoor"]) {
    assert.match(door, new RegExp(`export const ${name} = process\\.env\\.NEXT_PUBLIC_RXN_TRADING === 'on' && process\\.env\\.NEXT_PUBLIC_RXN_SPOT_TRADE === 'on' \\? dynamic`), name);
  }
  const blocks = read("components/blocks/Blocks.tsx");
  assert.match(blocks, /const spot = useSpotChosen\(coin, practice\) && SpotTicketDoor !== null;/);
  /* Where the deployment serves rxn.gg/spot, spot trades there and the market's row leads to it: neither «Perp · Spot» nor
     the spot ticket is drawn over any ticket of the terminal. Where it serves none, both stand as they did. */
  assert.match(blocks, /const spotPage = useSpotPageOpen\(SPOT_PAGE && SpotTicketDoor !== null\);/);
  assert.match(blocks, /const spotHere = spotPage === false && SpotSwitchDoor !== null;/);
  assert.match(blocks, /const market = spotHere && SpotSwitchDoor && !practice \? <SpotSwitchDoor coin=\{coin\} \/> : null;/);
  assert.match(blocks, /if \(spotHere && spot && SpotTicketDoor\)\n\s+return \(/, "the spot pair's ticket stands in the perp's place only when chosen, and only where the spot has no page");
  /* Without the flag the choice is never offered: the hook answers the build's constant first. */
  assert.match(read("lib/spot/ticket-mode.ts"), /return SPOT_TRADE && !practice && pair !== null;/);
  /* Only the door names the spot ticket's files. */
  assert.doesNotMatch(blocks, /SpotTicket'|SpotSwitch'/);
});

test("every figure of the spot ticket is the engine's quote, every order the trade tools' placeSpot", () => {
  const ticket = read("components/trading/SpotTicket.tsx");
  assert.match(ticket, /import \{ quoteSpot, spotMax, spotPrice, spotRyntraRate, [^}]+\} from '\.\.\/\.\.\/engine\/spot-order\.ts';/);
  assert.match(ticket, /useTrading\.getState\(\)\.placeSpot\(request, \{ pair: ticketPair, mid: midNow\.current, \.\.\.spotBookNow\(pair\.coin\), perp: pair\.perp, words: /);
  /* No rate written in the page: Hyperliquid's and RXN's come from the engine. */
  assert.doesNotMatch(ticket, /0\.000[0-9]|0\.07|0\.02 ?%/);
  const store = read("lib/trading/store.ts");
  assert.match(store, /if \(!SPOT_TRADE\) return null;/, "the store sends nothing for spot in a build without it, whoever asks");
  assert.match(store, /spot: SPOT_TRADE,/, "the trade tools refuse spot in a build without it");
});

test("its words ride only with the flag — and only with the trading code", () => {
  for (const locale of ["en", "uk", "ja"]) {
    assert.deepEqual(browserMessages(locale, true).spotTicket, {}, `${locale}: the default build`);
    assert.deepEqual(browserMessages(locale, true, false, true, false, false, false, false).spotTicket, {}, `${locale}: flag off`);
    assert.deepEqual(browserMessages(locale, false, false, true, false, false, false, true).spotTicket, {}, `${locale}: no trading code`);
    assert.ok(browserMessages(locale, true, false, true, false, false, false, true).spotTicket.lines.rxn, `${locale}: on`);
  }
});

/** Every browser file of a build on disk. */
function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".js")) out.push(path);
  }
  return out;
}

/** What only the spot ticket's own code carries: its test ids on the switch and the button. */
const MARKS = ["ticket-market-spot", "spot-send", "spot-rxn-fee"];

test("a build without the flag carries none of the spot ticket's marks; with it, all of them", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const next = join(ROOT, ".next");
  const texts = files(join(next, "static")).map((file) => readFileSync(file, "utf8"));
  const env = JSON.parse(readFileSync(join(next, "required-server-files.json"), "utf8")).config?.env ?? {};
  const carried = MARKS.filter((mark) => texts.some((text) => text.includes(mark)));
  if (env.NEXT_PUBLIC_RXN_SPOT_TRADE === "on") assert.deepEqual(carried, MARKS, "the flag on: the whole ticket is there");
  else assert.deepEqual(carried, [], `RXN_SPOT_TRADE → ${env.NEXT_PUBLIC_RXN_SPOT_TRADE}: not one mark of the spot ticket`);
});

test("every spot ticket sends the book of the moment the order goes — after a confirmation too — never the one of the press", () => {
  /* The terminal's two live spot tickets: the page's book while the venue speaks of it, else none and the trade tools read it. */
  for (const path of ["components/trading/SpotTicket.tsx", "components/trading/SpotPageTicket.tsx"]) {
    const src = read(path);
    assert.match(src, /const midNow = useRef\(mid\);\n\s+midNow\.current = mid;/, path);
    assert.match(src, /const go = \(\) => void useTrading\.getState\(\)\.placeSpot\(request, \{ pair: ticketPair, mid: midNow\.current, \.\.\.spotBookNow\(pair\.coin\), perp: pair\.perp, words: /, path);
    assert.doesNotMatch(src, /placeSpot\(request, \{[^}]*\bbook\b[,:]/, `${path}: no book closed over at the press`);
  }
  const hooks = read("components/trading/hooks.ts");
  assert.match(hooks, /export function spotBookNow\(coin: string\)[^{]+\{[\s\S]+?chartFeed\(\)\.peekBook\?\.\(coin, 'full'\)[\s\S]+?return bookOrRead\(view, Date\.now\(\)\);/);
  /* The spot market page's ticket: the book and the price read from refs when the order goes; with no live book nothing goes. */
  const pro = read("components/trading/SpotProLive.tsx");
  assert.match(pro, /const view = usePairBook\(pair\.coin, 'full', false\);\n\s+const fresh = useBookFresh\(view\);/);
  assert.match(pro, /viewNow\.current = view;/);
  assert.match(pro, /midNow\.current = mid;/);
  assert.match(pro, /const go = \(\) => \{\n\s+const now = bookAtSend\(viewNow\.current, Date\.now\(\)\);/);
  assert.match(pro, /placeSpot\(request, \{ pair: ticketPair, mid: midNow\.current, book: now\.book, priceAgeMs: now\.priceAgeMs, /);
  assert.doesNotMatch(pro, /bookFresh\(view\)/, "never the closure's view");
  /* Practice's ticket and runner hold the book behind the ladder too: they never count as a ladder on screen. */
  const practice = read("components/trading/spot-pro/Practice.tsx");
  assert.equal((practice.match(/usePairBook\([^)]*'full', false\)/g) ?? []).length, 2);
  assert.doesNotMatch(practice, /usePairBook\([^)]*'full'\)/);
  /* A limit through the book: walked level by level as the venue fills it — the engine's walk, its levels, average and rest said. */
  const form = read("components/trading/spot-pro/TicketForm.tsx");
  assert.match(form, /const through = crosses \? spotLimitThrough\(side, Number\(quote\.price\), quote\.sizeNumber, book\) : null;/);
  assert.match(form, /t\('ticket\.crossesDepth', \{ levels: through\.levels, deepest: px\(through\.deepest\), coins: coins\(through\.coins\), name: pair\.name, average: avgPx\(through\.average\) \}\)/);
  assert.match(form, /through\.rests > 0 && /);
  /* A resting order's filled share in the history: the live order's or its fills', never the «open» record's 0 %. */
  assert.match(pro, /<PastView rows=\{withRestingFills\(history\.orders, orders, history\.fills\)\.map\(/);
  /* The engine's own check on the spot order: past the socket's longest silence, STALE. */
  assert.match(read("lib/trading/tools/spot.ts"), /maxPriceAgeMs: BOOK_QUIET_MS,/);
});
