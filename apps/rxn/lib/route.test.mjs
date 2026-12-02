import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { doorOf, hasTraderMark, TERMINAL_PATH, TRADER_COOKIE, traderCookie } from "./route.ts";

const q = (text) => new URLSearchParams(text);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the landing is rxn.gg's front door; the terminal lives at /trade", () => {
  assert.equal(TERMINAL_PATH, "/trade");
  assert.equal(doorOf("/", q("")), null);
  assert.ok(read("app/(site)/page.tsx").includes("<Landing"));
  assert.ok(read("app/(site)/trade/page.tsx").includes("<Terminal"));
});

test("a link written before the landing opens the terminal on what it names, every word kept", () => {
  assert.equal(doorOf("/", q("market=xyz:TSLA")), "/trade?market=xyz%3ATSLA");
  assert.equal(doorOf("/", q("tab=markets")), "/trade?tab=markets");
  assert.equal(doorOf("/", q("market=ETH&tab=markets&utm_source=x")), "/trade?market=ETH&tab=markets&utm_source=x");
  // The bot's ticket link written to the front door keeps every word on its way to the terminal.
  assert.equal(doorOf("/", q("market=BTC&side=long&margin=50&lev=5")), "/trade?market=BTC&side=long&margin=50&lev=5");
  // A landing link with only a campaign's words stays on the landing.
  assert.equal(doorOf("/", q("utm_source=x")), null);
});

test("everyone gets the landing at / — a trader too; ?home keeps it even with the terminal's words", () => {
  assert.equal(doorOf("/", q("")), null);
  assert.equal(doorOf("/", q("utm_source=x")), null);
  assert.equal(doorOf("/", q("home")), null);
  assert.equal(doorOf("/", q("home&market=BTC")), null);
  assert.ok(!read("middleware.ts").includes("rxn_trader"), "the door never reads the trader's mark");
});

test("no other address moves", () => {
  for (const path of ["/trade", "/window", "/api/trading", "/robots.txt", "/sitemap.xml", "/trade/"]) {
    assert.equal(doorOf(path, q("market=BTC")), null, path);
  }
});

test("the trader's mark: one cookie, the whole site, a year, Lax, Secure on https — and only the exact value counts", () => {
  assert.equal(TRADER_COOKIE, "rxn_trader");
  assert.equal(traderCookie(true), "rxn_trader=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure");
  assert.equal(traderCookie(false), "rxn_trader=1; Path=/; Max-Age=31536000; SameSite=Lax");
  assert.equal(hasTraderMark("1"), true);
  for (const v of [undefined, null, "", "0", "true", "1 "]) assert.equal(hasTraderMark(v), false, String(v));
});

test("the middleware sends a request through the door before it draws, and the terminal marks a trader from its own page only", () => {
  const mw = read("middleware.ts");
  assert.match(mw, /doorOf\(request\.nextUrl\.pathname, request\.nextUrl\.searchParams\)/);
  assert.match(mw, /NextResponse\.redirect\(/);
  // The mark is set where a wallet connects — in trading code — and `rememberTrader` itself refuses any page but the terminal's.
  assert.match(read("components/trading/Root.tsx"), /rememberTrader\(\)/);
  assert.match(read("lib/route.ts"), /!location\.pathname\.startsWith\(TERMINAL_PATH\)/);
});
