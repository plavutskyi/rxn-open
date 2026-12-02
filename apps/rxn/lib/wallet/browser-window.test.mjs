import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { LIVE_LOCALES, LOCALES } = await import("../../i18n/config.ts");
const { DICTIONARIES, TRADING_NAMESPACES, browserMessages } = await import("../../i18n/messages/index.ts");
const { translator } = await import("../../i18n/t.ts");
const { connectOrigins, pageCsp, staticCsp } = await import("../csp.ts");
const { WALLET_BROWSERS } = await import("./browser.ts");

/**
 * The wallets' window on a phone: in a phone's own browser it said «No wallet in this browser. Get Rabby»
 * and ended there — people could not connect from a phone at all. Now a phone whose browser has no wallet is offered
 * the wallet apps that open this page in their own browser (`browser.ts`, each link tested in `browser.test.mjs`); a desk's window is as it was.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("the window asks the one rule what to offer: «Get Rabby» is a desk's alone", () => {
  const list = read("components/trading/parts.tsx");
  assert.match(list, /const none = wallets\.length === 0 \? noWalletOf\(device, at\) : null;/);
  assert.match(list, /const at = \{ walletConnect: WALLET_CONNECT, inApp: app !== null, wallets: wallets\.length \};/);
  // The wallets' browsers on a phone; where to get a wallet only where the rule says a desk.
  assert.match(list, /none === 'browsers' \? \(\s*<WalletBrowsers \/>/);
  assert.match(list, /\) : none === 'get' \? \(\s*<div className=\{c\.none\}>\s*<p className=\{c\.noneLine\}>\s*\{WALLET\}\s*\{w\('connect\.none'\)\}/);
  assert.match(list, /\{GET\.map\(\(get\) => \(/);
  assert.equal(list.match(/rabby\.io/g).length, 1);
  assert.equal(list.match(/metamask\.io/g).length, 1);
  // No wallet here at all — RXN for Android too, whose line says Demo needs none: Demo is the way on, unless the
  // person is in it already.
  assert.match(list, /\{wallets\.length === 0 && none !== 'wait' && <TryDemo onPicked=\{onPicked\} \/>\}/);
  assert.match(list, /const practice = usePractice\(\(st\) => st\.on\);\s*if \(practice\) return null;/);
  // WalletConnect stays first, as it was; the wallets' browsers stand under it as one row.
  assert.match(list, /<WalletConnectChoice browserWallets=\{wallets\.length\} \/>\s*\{browsersRowOf\(device, at\) && <WalletBrowsers folded \/>\}/);
});

test("the list: one line, each app's mark as a link to this page in its browser, and the address for any other wallet", () => {
  const box = read("components/trading/WalletBrowsers.tsx");
  // The address the person is on, and the partner link they came with — read in the browser, after the first draw.
  assert.match(box, /setPage\(pageOf\(location\.href, partner && !partner\.dismissed \? partner\.code : null\)\);/);
  assert.match(box, /WALLET_BROWSERS\.map\(\(wallet\) => \(/);
  assert.match(box, /<a className=\{s\.wcApp\} href=\{page \? wallet\.link\(page\) : undefined\} aria-disabled=\{!page\} aria-label=\{t\('openIn', \{ wallet: wallet\.name \}\)\} rel="noopener noreferrer">/);
  assert.match(box, /<img src=\{wallet\.icon\} alt="" width=\{48\} height=\{48\} \/>/);
  assert.match(box, /<p className=\{s\.wbLine\}>\{t\('line'\)\}<\/p>/);
  assert.match(box, /<span>\{t\('other'\)\}<\/span>\s*<CopyLink uri=\{page \? page\.href : null\} \/>/);
  // Folded under WalletConnect: a row that opens the same list.
  assert.match(box, /<button type="button" className=\{s\.row\} aria-expanded=\{false\} onClick=\{\(\) => setOpen\(true\)\}>[\s\S]*?<span className=\{s\.name\}>\{t\('row'\)\}<\/span>/);
  // No request of the page's own: the links are the phone's to open, nothing is fetched.
  assert.doesNotMatch(box, /fetch\(|window\.open|location\.(?:assign|replace)|location\.href =/);
});

test("a thumb's room: the apps' marks and the folded row are 44 px and more", () => {
  const css = read("components/trading/connect.module.css");
  assert.match(css, /\.wcApp \{[^}]*min-height: 84px;/);
  // The folded row is one of the window's rows: 56 px at a desk, 60 px on a phone.
  assert.match(css, /\.row \{[^}]*min-height: 56px;/);
  assert.match(css, /@media \(max-width: 899px\) \{[\s\S]*?\.row \{\s*min-height: 60px;/);
  // «Copy link» is never folded in two, however long the words beside it.
  assert.match(css, /\.wcFoot > :last-child \{\s*flex: none;\s*white-space: nowrap;\s*\}/);
  assert.match(read("components/trading/WalletBrowsers.tsx"), /<p className=\{s\.wcFoot\}>/);
});

test("the page's policy is not widened: these are addresses a phone opens, not requests", () => {
  const hosts = WALLET_BROWSERS.map((b) => b.host);
  assert.deepEqual(hosts, ["link.metamask.io", "go.cb-w.com", "link.trustwallet.com", "bkcode.vip"]);
  const policies = [
    ...["mainnet", "testnet"].flatMap((network) => [true, false].map((walletConnect) => connectOrigins(network, [], walletConnect).join(" "))),
    pageCsp({ nonce: "n", dev: false, walletConnect: true }),
    pageCsp({ nonce: "n", dev: false, walletConnect: false }),
    staticCsp({}),
    read("lib/csp.ts"),
    read("next.config.ts"),
    read("middleware.ts"),
  ];
  for (const policy of policies) for (const host of hosts) assert.ok(!policy.includes(host), host);
});

test("the words: a section of their own, said by the trading code alone, short in every language", () => {
  assert.ok(TRADING_NAMESPACES.includes("walletBrowser"));
  assert.deepEqual(browserMessages("en", false).walletBrowser, {});
  assert.deepEqual(Object.keys(DICTIONARIES.en.walletBrowser), ["line", "row", "openIn", "other"]);
  assert.deepEqual([...LIVE_LOCALES].sort(), [...LOCALES].sort());
  for (const locale of LOCALES) {
    const words = DICTIONARIES[locale].walletBrowser;
    const t = translator(locale, DICTIONARIES[locale], "walletBrowser");
    // One line each on a phone 390 wide: the line over the marks, the row, and the foot beside «Copy link».
    assert.ok(words.line.length <= 48, `${locale} line: ${words.line.length}`);
    assert.ok(words.row.length <= 36, `${locale} row: ${words.row.length}`);
    assert.ok(words.other.length <= 56, `${locale} other: ${words.other.length}`);
    for (const key of ["line", "row", "openIn"]) assert.match(words[key], /RXN/, `${locale}.${key}`);
    for (const b of WALLET_BROWSERS) assert.ok(t("openIn", { wallet: b.name }).includes(b.name), `${locale}: ${b.name}`);
    // Not a desk's dead end in other words: nothing here sends a phone to install an extension.
    assert.doesNotMatch(JSON.stringify(words), /Rabby/, locale);
  }
});

test("the docs say the same: on a phone the window opens the page in the wallet app's own browser", () => {
  for (const locale of LOCALES) {
    const text = read(`lib/docs/content/${locale}.ts`);
    const said = text.split("\n").find((line) => line.includes("MetaMask, Coinbase, Trust") || line.includes("MetaMask、Coinbase、Trust"));
    assert.ok(said, locale);
    assert.match(said, /Bitget/, locale);
    assert.match(said, new RegExp(`\\*\\*${DICTIONARIES[locale].wallet.button.connect}\\*\\*`), locale);
    assert.doesNotMatch(said, /Rabby/, locale);
  }
});
