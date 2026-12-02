import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The simple ticket's foot on the desk: a person sees one value of the account.
 * The foot said «Balance» of the market's dex alone while the account window says every dex as one — $500 on Hyperliquid's
 * own perps and $300 on trade[XYZ] read «$800» in the window, «$500» on BTC and «$300» on NVDA. Now the foot is the
 * window's own figure and words (`useAccountValue`, «Account value»); what this market can use stays the ticket's «Free»
 * (the dex's free margin, a unified account's token in spot). Before a wallet: «Connect wallet» and «Try Demo» — no
 * line of words.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

const { accountFor, accountValueOf, mergeAccounts } = await import("./store.ts");
const { parseSpot, unifiedDex } = await import("./unified.ts");

const dex = (accountValue, withdrawable = accountValue, positions = []) => ({ accountValue, withdrawable, positions, crossValue: accountValue, crossMaintenance: 0 });
const spotOf = (balances) => parseSpot({ balances: balances.map(([token, coin, total, hold]) => ({ token, coin, total: String(total), hold: String(hold), entryNtl: "0.0" })), tokenToAvailableAfterMaintenance: [] });

test("a standard account on two dexes: the window and the foot say $800 — one dex's $500 or $300 is the market's «Free», not the account", () => {
  const accounts = { "": dex(500), xyz: dex(300) };
  assert.equal(mergeAccounts(accounts).accountValue, 800, "the account window's figure, and now the foot's");
  // What the foot said before: a different «balance» on each market.
  assert.equal(accountFor(accounts, "BTC").accountValue, 500);
  assert.equal(accountFor(accounts, "xyz:NVDA").accountValue, 300);
  // The ticket's «Free» stays the market's own: the dex's free margin.
  assert.equal(accountFor(accounts, "BTC").withdrawable, 500);
  assert.equal(accountFor(accounts, "xyz:NVDA").withdrawable, 300);
});

test("a unified account on three dexes: USDC counted once for two dexes, USDH beside it — the window and the foot say $850", () => {
  // 800 USDC in spot (120 of it held as margin), 50 USDH; Hyperliquid's perps and trade[XYZ] margin in USDC, «hl» in USDH.
  const spot = spotOf([
    [0, "USDC", 800, 120],
    [360, "USDH", 50, 0],
  ]);
  const accounts = { "": unifiedDex(dex(0, 0), spot, 0), xyz: unifiedDex(dex(0, 0), spot, 0), hl: unifiedDex(dex(0, 0), spot, 360) };
  assert.equal(mergeAccounts(accounts).accountValue, 850, "each token once: 800 USDC + 50 USDH");
  // A dex alone would have said 800 on BTC and NVDA and 50 on the USDH market.
  assert.equal(accountFor(accounts, "xyz:NVDA").accountValue, 800);
  assert.equal(accountFor(accounts, "hl:GOLD").accountValue, 50);
  // The market's «Free» is its own collateral token's: USDC's 680 free, or USDH's 50.
  assert.equal(accountFor(accounts, "BTC").withdrawable, 680);
  assert.equal(accountFor(accounts, "xyz:NVDA").withdrawable, 680);
  assert.equal(accountFor(accounts, "hl:GOLD").withdrawable, 50);
});

test("a standard account's money on spot is its value too: 16.29 USDC there and the perps empty read $16.29, not $0.00", () => {
  const accounts = { "": dex(0) };
  assert.equal(mergeAccounts(accounts).accountValue, 0, "the perps alone: what the window said before");
  const spot = spotOf([
    [0, "USDC", 16.28610375, 0],
    [254, "USOL", 0.00046651, 0],
  ]);
  // Before USOL's price is read: the dollars; with it, the dust's cents as well.
  assert.equal(accountValueOf({ accounts, spot, spotPrices: null }), 16.28610375);
  assert.ok(Math.abs(accountValueOf({ accounts, spot, spotPrices: new Map([[254, 71.7]]) }) - (16.28610375 + 0.00046651 * 71.7)) < 1e-9);
  // Spot not read yet: the perps, as before — and nothing before the account is read at all.
  assert.equal(accountValueOf({ accounts, spot: null, spotPrices: null }), 0);
  assert.equal(accountValueOf({ accounts: null, spot, spotPrices: null }), null);
  // Perps and spot together: $500 of margin and 40 USDC on spot.
  assert.equal(accountValueOf({ accounts: { "": dex(500) }, spot: spotOf([[0, "USDC", 40, 0]]), spotPrices: null }), 540);
});

test("a unified account's value is its spot, each token once — the dexes weighed by it are not added again", () => {
  const spot = spotOf([
    [0, "USDC", 800, 120],
    [360, "USDH", 50, 0],
  ]);
  const accounts = { "": unifiedDex(dex(0, 0), spot, 0), xyz: unifiedDex(dex(0, 0), spot, 0), hl: unifiedDex(dex(0, 0), spot, 360) };
  assert.equal(accountValueOf({ accounts, spot, spotPrices: null }), 850, "USDH a dex settles in counts at a dollar, as its margin");
  assert.equal(accountValueOf({ accounts, spot: null, spotPrices: null }), 850, "spot unread: the merged figure");
});

test("the foot and the account window read one figure in one way: `useAccountValue`, formatted by `usd`, said «Account value»", () => {
  const hooks = read("components/trading/hooks.ts");
  assert.match(hooks, /^export function useAccountValue\(\): number \| null \{\n  return useTrading\(accountValueOf\);\n\}$/m, "every dex and the spot (`accountValueOf` in the store), never a dex's");
  const store = read("lib/trading/store.ts");
  assert.match(store, /accounts: dexes\.accounts, account: mergeAccounts\(dexes\.accounts\)/, "`account` is every dex as one");
  const foot = read("components/trading/AccountFoot.tsx");
  const facts = read("components/trading/parts.tsx");
  for (const [name, source] of [
    ["AccountFoot", foot],
    ["AccountFacts", facts],
  ]) {
    assert.match(source, /const value = useAccountValue\(\);/, name);
    assert.match(source, /\{usd\(value\)\}/, name);
    assert.match(source, /\('account\.value'\)/, name);
  }
  assert.doesNotMatch(foot, /accountFor|useDexAccount|st\.accounts/, "the foot never reads one dex");
  assert.doesNotMatch(facts, /account\?\.accountValue/, "the window's figure comes through the same hook");
});

test("before a wallet the foot says what to do here: the site's wallet button, and «Try Demo» quiet beside it — no line of words", () => {
  const foot = read("components/trading/AccountFoot.tsx");
  const before = foot.slice(foot.indexOf("if (status !== 'connected')"), foot.indexOf("if (access ==="));
  assert.match(before, /<ConnectWallet wide className=\{s\.accountFootMain\} onClick=\{\(\) => useConnectWindow\.getState\(\)\.show\(\)\} \/>/);
  assert.match(before, /<button type="button" className=\{s\.accountFootAct\} onClick=\{enterPractice\}>\n\s+\{w\('connect\.demo'\)\}/);
  assert.doesNotMatch(before, /<p\b/, "no paragraph");
  // The words are the wallet window's own, in every language already: no new line to translate.
  for (const lang of ["en", "uk", "ru", "zh"]) assert.match(read(`i18n/messages/${lang}/wallet.ts`), /^    demo: '.+',$/m, lang);
  for (const lang of ["en", "uk"]) assert.doesNotMatch(read(`i18n/messages/${lang}/desk.ts`), /balanceConnect/, lang);
  // While the panel is itself the step — reading the account, the first deposit, a listed address — the foot is silent.
  assert.match(foot, /if \(access === 'loading' \|\| access === 'unfunded' \|\| access === 'listed'\) return null;/);
});
