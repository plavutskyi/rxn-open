import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import desk from "../i18n/messages/en/desk.ts";
import { DESCRIPTION, SITE, TITLE } from "../lib/site.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const bytes = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

test("the link preview says what the X profile says", () => {
  assert.equal(SITE, "https://rxn.gg");
  assert.equal(TITLE, "RXN | Every market. One terminal.");
  assert.equal(DESCRIPTION, "Pro perps terminal for every market: crypto, stocks, indices, pre-IPO, gold, oil and FX. Built on Hyperliquid.");
  const layout = read("components/Root.tsx");
  for (const piece of ["metadataBase: new URL(SITE)", "card: 'summary_large_image'", "robots: { index: true, follow: true, 'max-image-preview': 'large'"]) assert.ok(layout.includes(piece), piece);
});

test("each public page's preview picture is a 1200 × 630 PNG with its words, for Open Graph and for X", () => {
  const WORDS = { "": /^RXN — Every market\. One terminal\./, "trade/": /^RXN Terminal — /, "docs/": /^RXN Docs — / };
  for (const [dir, words] of Object.entries(WORDS)) {
    for (const name of ["opengraph-image", "twitter-image"]) {
      const png = bytes(`app/${dir}${name}.png`);
      assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
      assert.equal(png.readUInt32BE(16), 1200);
      assert.equal(png.readUInt32BE(20), 630);
      assert.ok(png.length < 1_000_000, `${dir}${name}.png is ${png.length} bytes`);
      assert.match(read(`app/${dir}${name}.alt.txt`), words);
    }
  }
});

test("a build that does not trade offers no wallet: one clean «Trading opens soon» — the wallet only behind the door", () => {
  for (const file of ["components/blocks/Blocks.tsx", "components/desk/Header.tsx", "components/desk/Desk.tsx", "components/phone/Phone.tsx"]) {
    const source = read(file);
    assert.doesNotMatch(source, /Connect wallet|with a wallet/i, file);
  }
  // The blocks' and the phone's words live in the desk's dictionary: it offers no wallet either.
  assert.doesNotMatch(JSON.stringify(desk), /Connect wallet|with a wallet/i, "i18n/messages/en/desk.ts");
  const blocks = read("components/blocks/Blocks.tsx");
  assert.equal(desk.block.soon, "Trading opens soon");
  assert.ok(blocks.includes("{t('block.soon')}"));
  assert.equal(desk.block.ticketSoon, "Non-custodial. Built on Hyperliquid.");
  // On a build that does not trade each door is null: the ticket, the positions and the header stay as the preview shows
  // them — with practice as the way in, which touches no money and no trading code.
  assert.match(blocks, /const ticket = practice \? \(\s*<PracticeTicket \/>\s*\) : TradeDoor \? \(\s*<TradeDoor facts=\{<TicketFacts \/>\} \/>\s*\) : \(\s*<>\s*<TicketFacts \/>\s*<Soon mark>\{t\('block\.ticketSoon'\)\}<\/Soon>\s*<PracticeEnter \/>/);
  assert.match(blocks, /if \(PositionsDoor\) return <PositionsDoor account=\{account\} \/>;/);
  const deskSource = read("components/desk/Desk.tsx");
  assert.ok(deskSource.includes("c('tradingSoon')"), "«Trading soon» in the page's words (chrome)");
  assert.match(deskSource, /WalletDoor \? \(\s*<WalletDoor \/>\s*\) : \(\s*<span className=\{s\.soon\}>/);
});

test("crawlers read the desk, not a block on another monitor", () => {
  const robots = read("app/robots.ts");
  assert.ok(robots.includes("allow: '/'"));
  // Closed by its own «noindex», which a crawler can read only if robots.txt lets it in.
  assert.doesNotMatch(robots, /disallow:.*window/);
  assert.ok(read("app/(site)/window/page.tsx").includes("robots: { index: false, follow: false }"));
});
