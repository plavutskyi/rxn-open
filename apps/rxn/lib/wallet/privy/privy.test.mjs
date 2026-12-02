import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { browserMessages, DICTIONARIES } from "../../../i18n/messages/index.ts";
import { connectOrigins, pageCsp, PRIVY_AUTH, PRIVY_CSP, PRIVY_RPC, staticCsp } from "../../csp.ts";
import { CARD_SOURCE, ROUTE_SOURCES, sourceOf } from "../../deposit/relay.ts";
import { buildEnv, PRIVY, privyAppIdOf, privyOf } from "../../network.ts";
import { keepPending, pendingCard, PENDING_MS } from "./pending.ts";
import { cardPage, codeOf, codeTyped, emailOf, isPrivyWallet, maskedEmail, oauthReturn, PRIVY_ID, problemOf, withoutOAuth } from "./shape.ts";
import { sourceFiles, specifiersOf } from "../../../tests/guard.mjs";

/**
 * Sign in with an email and pay by card behind `RXN_PRIVY`, off by default: without it the build carries not
 * one line of the path. Its code lives in its own folders and is reached only through conditions written out in place —
 * the bundler drops each, with its chunks and Privy's package, from a build without the flag; its words ride only with
 * the flag; the page's policy names Privy's sites only with it; and the card's source is no source without it.
 */

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const rel = (file) => relative(ROOT, file).split(sep).join("/");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** The path's own folders. */
const OWN = ["lib/wallet/privy/", "components/trading/privy/"];
const PACKAGE = "@privy-io/js-sdk-core";
/** The only doors: a constant condition on the flag, written out, then a dynamic import. */
const DOOR = /process\.env\.NEXT_PUBLIC_RXN_PRIVY === 'on' \? dynamic\(\(\) => import\('\.\/privy\/(\w+)'\), \{ ssr: false \}\) : null;/g;
const APP = "cmwmk0gia001v0gjulymxp4lp";
const BUILDER = "0x1234567890abcdef1234567890abcdef12345678";

test("RXN_PRIVY: off unless a deployment that trades names it «on» and names the app — never by a typo, never without the app's id", () => {
  for (const word of [undefined, "", "true", "1", "yes", "privy", "onn", "off"]) assert.equal(privyOf(word, true, APP), false, String(word));
  assert.equal(privyOf("on", true, APP), true);
  assert.equal(privyOf(" ON ", true, ` ${APP} `), true);
  assert.equal(privyOf("on", false, APP), false, "no trading code: no master action to sign");
  for (const id of [undefined, "", "abc", APP.toUpperCase(), `${APP}x`, APP.slice(1), "c".padEnd(25, "-")]) assert.equal(privyOf("on", true, id), false, String(id));
  assert.equal(privyAppIdOf(APP), APP);
  assert.equal(privyAppIdOf("<script>"), null);
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PRIVY, "off", "rxn.gg's build names nothing: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_PRIVY, "off", "trading on, the sign-in still off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PRIVY: "on" }).NEXT_PUBLIC_RXN_PRIVY, "off", "named, but no app: off");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, NEXT_PUBLIC_PRIVY_APP_ID: APP }).NEXT_PUBLIC_RXN_PRIVY, "off", "the app alone turns nothing on");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PRIVY: "on", NEXT_PUBLIC_PRIVY_APP_ID: APP }).NEXT_PUBLIC_RXN_PRIVY, "on");
  assert.equal(buildEnv({ RXN_PRIVY: "on", NEXT_PUBLIC_PRIVY_APP_ID: APP }).NEXT_PUBLIC_RXN_PRIVY, "off", "a preview without trading: off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_PRIVY: "on", NEXT_PUBLIC_PRIVY_APP_ID: APP }).NEXT_PUBLIC_RXN_PRIVY, "off", "the environment's own NEXT_PUBLIC_RXN_PRIVY says nothing");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: BUILDER, RXN_PRIVY: "on", NEXT_PUBLIC_PRIVY_APP_ID: APP }).NEXT_PUBLIC_RXN_SEEKER_CONNECT, "off", "one flag never opens another");
  assert.equal(PRIVY, false, "this test's build: off");
});

test("the path is reached only through doors written out on the flag: four, in trading code", () => {
  const doors = [];
  const offenders = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (OWN.some((dir) => file.startsWith(dir)) || file.startsWith("tests/")) continue;
    const text = readFileSync(path, "utf8");
    const here = [...text.matchAll(DOOR)].map((m) => `./privy/${m[1]}`);
    for (const spec of here) doors.push(`${file} → ${spec.slice(8)}`);
    for (const spec of specifiersOf(text)) {
      const reaches = /(?:^|\/)privy(?:\/|$)/.test(spec) || spec.startsWith("@privy-io/");
      // The words' own files are named `privy.ts`: a dictionary's index imports its own, and nothing else is let by.
      const words = /^i18n\/messages\/[a-z]{2}\/index\.ts$/.test(file) && spec === "./privy.ts";
      if (reaches && !words && !here.includes(spec)) offenders.push(`${file} → ${spec}`);
    }
  }
  assert.deepEqual(offenders, []);
  assert.deepEqual(doors.sort(), ["components/trading/Deposit.tsx → CardWay", "components/trading/Root.tsx → PrivyRoot", "components/trading/parts.tsx → KeyRow", "components/trading/parts.tsx → Rows"].sort());
});

test("Privy's package is imported in its own folder alone, and only as a client started on the first ask", () => {
  const importers = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    // Tests never ship; one drives Privy's own client to check what the page hands it (`sdk.test.mjs`).
    if (file.startsWith("tests/") || file.endsWith(".test.mjs")) continue;
    if (specifiersOf(readFileSync(path, "utf8")).some((spec) => spec.startsWith("@privy-io/"))) importers.push(file);
  }
  assert.deepEqual(importers.sort(), ["lib/wallet/privy/client.ts", "lib/wallet/privy/session.ts"]);
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.dependencies[PACKAGE], /^\d+\.\d+\.\d+$/, "pinned to one version: a low-level client whose shape may change between releases");
  assert.deepEqual(Object.keys(pkg.dependencies).filter((name) => name.startsWith("@privy-io/")), [PACKAGE], "Privy's React kit, with its own windows and other sites' scripts, is not taken");
  // Its code comes with the first press, never with the page: a value import at the top of a file would ride in the chunk.
  for (const file of ["lib/wallet/privy/client.ts", "lib/wallet/privy/session.ts"]) {
    const text = read(file);
    assert.doesNotMatch(text, /^import (?!type )[^;]*from '@privy-io\//m, `${file}: types only at the top`);
    assert.match(text, /await import\('@privy-io\/js-sdk-core'\)/, `${file}: the code on the ask`);
  }
});

test("the shared code says the flag in place where it touches the path: the window's first card, the words, the policy, the card's source", () => {
  const deposit = read("components/trading/Deposit.tsx");
  assert.match(deposit, /const emailAccount = useWallet\(\(st\) => process\.env\.NEXT_PUBLIC_RXN_PRIVY === 'on' && st\.wallet\?\.info\.id === 'privy'\);/);
  assert.match(deposit, /const cardFirst = CardWay !== null && emailAccount && \(cardBusy \|\| !readyNow\) && cardShown !== false;/);
  assert.match(deposit, /\{!cardFirst && <QuickPane key=\{address\} owner=\{address\} onKind=\{setKind\} \/>\}/, "the window's own card steps aside only for the card way");
  assert.equal(PRIVY_ID, "privy", "the id the window names is the wallet's");
  assert.match(read("lib/csp.ts"), /export const PRIVY_CSP: boolean = process\.env\.NEXT_PUBLIC_RXN_PRIVY === 'on';/);
  assert.match(read("lib/deposit/relay.ts"), /const CARD_ON: boolean = process\.env\.NEXT_PUBLIC_RXN_PRIVY === 'on';/);
  assert.match(read("components/Root.tsx"), /browserMessages\(locale, HL\.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT\)/);
});

test("its words ride only with the flag — and only with the trading code; every language says every one", () => {
  const args = (trading, privy) => [trading, false, true, false, false, false, false, false, false, false, privy];
  for (const locale of Object.keys(DICTIONARIES)) {
    assert.deepEqual(browserMessages(locale, true).privy, {}, `${locale}: the default build`);
    assert.deepEqual(browserMessages(locale, ...args(true, false)).privy, {}, `${locale}: flag off`);
    assert.deepEqual(browserMessages(locale, ...args(false, true)).privy, {}, `${locale}: no trading code`);
    const on = browserMessages(locale, ...args(true, true)).privy;
    assert.ok(on.row.email && on.card.go && on.account.exportKey, `${locale}: on`);
    assert.ok(on.email.inbox && on.sign.confirm && on.sign.kinds.withdraw && on.second.setupLead && on.account.exportShared, `${locale}: the window, the second step and the plain words about the inbox`);
    assert.equal(on.card.waitingAwayWallet, undefined, `${locale}: no promise of a move by itself`);
    assert.match(on.email.codeSent, /\{email\}/, `${locale}: the inbox named`);
    assert.match(on.card.moving, /<b>\{usd\}<\/b>/, `${locale}: the amount in bold`);
  }
});

test("the page's policy names Privy's sites only in a build with the sign-in: its API, its nodes and its one frame", () => {
  assert.equal(PRIVY_AUTH, "https://auth.privy.io");
  assert.equal(PRIVY_RPC, "https://*.rpc.privy.systems");
  assert.equal(PRIVY_CSP, false, "this test's build names nothing");
  const directives = (csp) => Object.fromEntries(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
  for (const policy of [(reach) => pageCsp({ nonce: "abc", dev: false, ...reach }), (reach) => staticCsp(reach)]) {
    const off = directives(policy({ network: "mainnet" }));
    const on = directives(policy({ network: "mainnet", privy: true }));
    assert.ok(!JSON.stringify(off).includes("privy"), "off: not a word of it");
    assert.deepEqual(off["frame-src"], ["'none'"]);
    assert.deepEqual(on["frame-src"], [PRIVY_AUTH], "the signer's hidden frame, and no other");
    assert.deepEqual(on["connect-src"].filter((o) => !off["connect-src"].includes(o)), [PRIVY_AUTH, PRIVY_RPC]);
    for (const name of Object.keys(off)) if (name !== "frame-src" && name !== "connect-src") assert.deepEqual(on[name], off[name], `${name}: untouched — no script, style, picture or form of another site`);
    assert.deepEqual(directives(policy({ network: "mainnet", privy: true, walletConnect: true }))["frame-src"], ["https://verify.walletconnect.org", PRIVY_AUTH], "beside WalletConnect's");
  }
  assert.deepEqual(connectOrigins("mainnet"), connectOrigins("mainnet", [], false, false, false, false), "a caller that says nothing of it gets none");
  assert.match(read("next.config.ts"), /privy: ENV\.NEXT_PUBLIC_RXN_PRIVY === 'on'[,}]/, "the pages built once follow the build's word");
});

test("the card's source — USDC on Arbitrum by its permit — is a source only in a build with the card way", () => {
  assert.equal(CARD_SOURCE.id, "arbitrum-usdc");
  assert.equal(CARD_SOURCE.chainId, 42161);
  assert.equal(CARD_SOURCE.currency, "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", "Circle's own USDC on Arbitrum");
  assert.ok(!ROUTE_SOURCES.some((s) => s.id === CARD_SOURCE.id), "not among the window's sources: the route's list is as it was");
  assert.equal(sourceOf("arbitrum-usdc"), null, "this test's build: no card way, no such source");
  assert.equal(sourceOf("arbitrum-usdc", false), null);
  assert.equal(sourceOf("arbitrum-usdc", true), CARD_SOURCE);
  assert.equal(sourceOf("base-usdc", true), sourceOf("base-usdc", false), "every other source as it was");
});

test("an email and its code as a person types them", () => {
  assert.equal(emailOf("  Dmytro@Example.COM "), "dmytro@example.com");
  assert.equal(emailOf("a.b+c@mail.example.co"), "a.b+c@mail.example.co");
  for (const bad of ["", "a", "a@", "@b.co", "a@b", "a b@c.de", "a@b..co", "a@-b.co", "a@b.co ; x", `${"x".repeat(65)}@b.co`, null, 5]) assert.equal(emailOf(bad), null, String(bad));
  assert.equal(codeOf("123456"), "123456");
  assert.equal(codeOf(" 123 456 "), "123456");
  assert.equal(codeOf("123-456"), "123456");
  for (const bad of ["12345", "1234567", "12345a", "", null]) assert.equal(codeOf(bad), null, String(bad));
  assert.equal(codeTyped("12a3 45-67"), "123456", "digits only, six at most");
  assert.equal(maskedEmail("dmytro@example.com"), "d•••@example.com");
  assert.equal(isPrivyWallet("privy"), true);
  for (const id of [null, undefined, "", "injected", "Privy", "io.metamask"]) assert.equal(isPrivyWallet(id), false, String(id));
});

test("Google's sign-in comes back with its words in the address — read once, then taken off, the rest as it was", () => {
  assert.deepEqual(oauthReturn("?privy_oauth_code=abc&privy_oauth_state=xyz&privy_oauth_provider=google"), { code: "abc", state: "xyz" });
  assert.equal(oauthReturn("?privy_oauth_code=abc"), null);
  assert.equal(oauthReturn("?market=BTC"), null);
  assert.equal(oauthReturn(`?privy_oauth_code=${"a".repeat(2001)}&privy_oauth_state=x`), null, "not a code");
  assert.equal(withoutOAuth("https://rxn.gg/trade?market=ETH&privy_oauth_code=abc&privy_oauth_state=xyz&privy_oauth_provider=google#x"), "https://rxn.gg/trade?market=ETH#x");
  assert.equal(withoutOAuth("https://rxn.gg/uk/trade"), "https://rxn.gg/uk/trade");
});

test("Privy's refusal in the page's words: a wrong code, too many tries, no line — never Privy's own text", () => {
  assert.equal(problemOf({ status: 429 }), "tooMany");
  assert.equal(problemOf({ code: "too_many_requests" }), "tooMany");
  assert.equal(problemOf({ status: 422, message: "Invalid email and code combination" }), "badCode");
  assert.equal(problemOf({ code: "invalid_credentials" }), "badCode");
  assert.equal(problemOf({ status: 403, message: "Origin not allowed" }), "closedHere");
  assert.equal(problemOf(new TypeError("Failed to fetch")), "offline");
  assert.equal(problemOf(new Error("boom")), "other");
  assert.equal(problemOf(null), "other");
});

test("a purchase waited for is kept for this wallet alone, for three hours, and never read from a broken note", () => {
  const box = new Map();
  const store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v), removeItem: (k) => void box.delete(k) };
  const owner = "0xAbCd000000000000000000000000000000000001";
  const at = 1_800_000_000_000;
  assert.equal(pendingCard(owner, at, store), null);
  keepPending({ owner, before: "0", units: "50000000", at }, store);
  assert.deepEqual(pendingCard(owner.toLowerCase(), at + 60_000, store), { owner, before: "0", units: "50000000", at }, "the same wallet, whatever its letters");
  assert.equal(pendingCard("0x0000000000000000000000000000000000000002", at, store), null, "another wallet's is not this one's");
  assert.equal(pendingCard(owner, at + PENDING_MS + 1, store), null, "grown old");
  assert.equal(pendingCard(owner, at - 120_000, store), null, "a note from the future is no note");
  for (const broken of ["{", "[]", JSON.stringify({ owner, before: "-1", units: "5", at }), JSON.stringify({ owner, before: "0", units: "1e6", at }), JSON.stringify({ owner, before: "0", units: "5" })]) {
    box.set("rxn.card.v1", broken);
    assert.equal(pendingCard(owner, at, store), null, broken);
  }
  keepPending({ owner, before: "0", units: "5", at }, store);
  keepPending(null, store);
  assert.equal(box.size, 0, "let go");
  const refusing = { getItem: () => { throw new Error("no storage"); }, setItem: () => { throw new Error("no storage"); }, removeItem: () => {} };
  assert.equal(pendingCard(owner, at, refusing), null);
  assert.doesNotThrow(() => keepPending({ owner, before: "0", units: "5", at }, refusing));
});

test("only the card provider's own page is ever opened, in a window of its own — never a frame, never another site", () => {
  const card = read("lib/wallet/privy/card.ts");
  assert.match(card, /const page = cardPage\(signedUrl, address, units\);\n\s+if \(page === null\) throw new Error\('Not the card provider\.'\);\n\s+return page;/, "what Privy signed is opened only once it is checked");
  const mine = "0x1111111111111111111111111111111111111111";
  const other = "0x2222222222222222222222222222222222222222";
  const FIFTY = 50_000_000n;
  const page = (query, host = "buy.moonpay.com") => `https://${host}/?apiKey=pk_live_x&${query}${query.includes("quoteCurrencyAmount") ? "" : "&quoteCurrencyAmount=50"}&signature=abc`;
  const good = page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=50`);
  assert.equal(cardPage(good, mine, FIFTY), good);
  assert.equal(cardPage(good, mine.replace("0x1", "0X1").replace("0X", "0x"), FIFTY), good);
  assert.equal(cardPage(page(`currencyCode=USDC_ARBITRUM&walletAddress=${mine}`, "buy-sandbox.moonpay.com"), mine, FIFTY) !== null, true, "the provider's own test page");
  assert.equal(cardPage(`https://buy.moonpay.com?currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=50`, mine, FIFTY) !== null, true, "with or without the slash");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddresses=${encodeURIComponent(JSON.stringify({ usdc_arbitrum: mine }))}`), mine, FIFTY) !== null, true, "the wallet named per coin");
  // Every refusal: another wallet, none, two, another coin, another site, another scheme, a port, a name before the host.
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${other}`), mine, FIFTY), null, "USDC bought into someone else's wallet");
  assert.equal(cardPage(page("currencyCode=usdc_arbitrum"), mine, FIFTY), null, "no wallet named: the provider would ask for one");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&walletAddress=${other}`), mine, FIFTY), null);
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&walletAddresses=${encodeURIComponent(JSON.stringify({ eth: other }))}`), mine, FIFTY), null);
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddresses=${encodeURIComponent(JSON.stringify({ usdc_arbitrum: mine, eth: other }))}`), mine, FIFTY), null);
  assert.equal(cardPage(page("currencyCode=usdc_arbitrum&walletAddresses=%7B%7D"), mine, FIFTY), null);
  assert.equal(cardPage(page("currencyCode=usdc_arbitrum&walletAddresses=nonsense"), mine, FIFTY), null);
  assert.equal(cardPage(page(`currencyCode=eth&walletAddress=${mine}`), mine, FIFTY), null, "another coin");
  assert.equal(cardPage(page(`walletAddress=${mine}`), mine, FIFTY), null, "no coin named");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}`, "buy.moonpay.com.evil.example"), mine, FIFTY), null);
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}`, "evil.example/buy.moonpay.com"), mine, FIFTY), null);
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}`, "user@buy.moonpay.com"), mine, FIFTY), null);
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}`, "buy.moonpay.com:8443"), mine, FIFTY), null);
  assert.equal(cardPage(good.replace("https:", "http:"), mine, FIFTY), null);
  assert.equal(cardPage("javascript:alert(1)", mine, FIFTY), null);
  // The amount: exactly the one on the person's screen, written once.
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=50.00`), mine, FIFTY) !== null, true, "the same amount, written another way");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=500`), mine, FIFTY), null, "ten times the amount on screen");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=50.000001`), mine, FIFTY), null, "a unit more");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=50&quoteCurrencyAmount=500`), mine, FIFTY), null, "two amounts");
  assert.equal(cardPage(`https://buy.moonpay.com/?currencyCode=usdc_arbitrum&walletAddress=${mine}`, mine, FIFTY), null, "no amount: the provider would let any be picked");
  assert.equal(cardPage(page(`currencyCode=usdc_arbitrum&walletAddress=${mine}&quoteCurrencyAmount=-50`), mine, FIFTY), null);
  assert.equal(cardPage(null, mine, FIFTY), null);
  assert.equal(cardPage("not an address", mine, FIFTY), null);
  const way = read("components/trading/privy/CardWay.tsx");
  assert.doesNotMatch(way, /<iframe/, "no frame of the provider on the page");
  assert.match(way, /win\.opener = null;\n\s+win\.location\.replace\(url\);/, "the window is cut loose from the page before it leaves for the provider");
  assert.match(way, /const win = inAndroidApp\(\) \? null : window\.open\('', '_blank'\);/, "in RXN for Android the provider opens from a link pressed, in the phone's browser");
  assert.match(way, /if \(email && fresh\.steps\.some\(\(step\) => step\.kind !== 'evm-sign'\)\) return setError\(t\('card\.noRoute'\)\);/, "an email account is never handed a transaction it has no gas for");
  const files = readdirSync(join(ROOT, "components/trading/privy")).concat(readdirSync(join(ROOT, "lib/wallet/privy")));
  assert.ok(files.includes("CardWay.tsx") && files.includes("client.ts"));
  assert.ok(existsSync(join(ROOT, "engine/card-deposit.ts")), "the card's arithmetic is the engine's");
});

test("USDC that arrived moves only on the person's press, for the amount on the button, at a price no worse than shown", () => {
  const way = read("components/trading/privy/CardWay.tsx");
  // One caller of the move: the button. No effect, no timer, no arrival starts it.
  assert.deepEqual([...way.matchAll(/\bmove\(/g)].length, 1, "one call of the move");
  assert.match(way, /data-testid="card-move" onClick=\{\(e\) => quote && void move\(held, quote, e\)\}/, "…and it is the button's own press, with the amount and the price on screen");
  assert.match(way, /if \(pressing\.current \|\| run\.kind !== 'idle' \|\| !press\.nativeEvent\.isTrusted\) return;/, "a press a script made moves nothing");
  assert.match(way, /const held = cardMoveUnits\(balance, pending \? BigInt\(pending\.before\) : null, first && !more\);/, "what was bought, by the engine's rule — never simply what the wallet holds");
  assert.doesNotMatch(way, /move\((?:now|balance)\b/, "never the wallet's whole balance");
  assert.match(way, /const check = freshCheck\(checked\(shown, amount, owner\), checked\(fresh, amount, owner\), amount, owner\);\n\s+if \(check === 'changed'\) return setError\(t\('card\.noRoute'\)\);\n\s+if \(check === 'moved'\) \{/, "the price at the press is held to the price on the button");
  // The order matters: the grant is made only after every check passed, and only for the amount pressed.
  const order = ["const check = freshCheck(", "grantPermit({ token: CARD_SOURCE.currency, chainId: CARD_SOURCE.chainId, to: RELAY_EVM[CARD_SOURCE.chainId]?.proxies ?? [], units: amount, nonce }, press.nativeEvent);", "await runSteps(fresh,"].map((piece) => way.indexOf(piece));
  assert.ok(order.every((at) => at > 0) && order[0] < order[1] && order[1] < order[2], "checked, then granted, then signed");
  // The grant names the nonce of this very order — the one just checked — and an email wallet without one moves nothing.
  assert.match(way, /const permitStep = fresh\.steps\.find\(\(step\) => step\.kind === 'evm-sign'\);\n\s+const nonce = permitStep\?\.kind === 'evm-sign' \? permitStep\.typed\.message\.nonce : null;\n\s+if \(email && typeof nonce !== 'string'\) return setError\(t\('card\.noRoute'\)\);/);
  // Where the site could not say the place, the card way is not shown.
  assert.match(way, /const here = offered && place === true;/);
  assert.match(read("lib/deposit/closed-here.ts"), /\?\.closed === false;/, "only the site's own «not closed» is a yes");
});

test("the email wallet signs through the closed list, and money out waits for the second step", () => {
  const gated = read("lib/wallet/privy/gated.ts");
  // One reading of the ask, before anything is awaited — judged, shown and sent (`gated.test.mjs` walks it through).
  assert.match(gated, /async request\(args\) \{\n(?:\s+\/\/[^\n]*\n)*\s+const read = snapshotOf\(args\);/);
  assert.match(gated, /const ask = read\.method === 'eth_sendTransaction' \? await withNetwork\(read, inner\) : read;/, "a transaction's network is written into the copy, never read again");
  assert.match(gated, /const verdict = verdictOf\(ask, own\);\n\s+if \(verdict\.kind === 'never'\) throw refusal\(4200, verdict\.why\);/);
  assert.match(gated, /if \(!\(await hooks\.askSign\(verdict\.shown\)\)\) throw refusal\(4001, 'Declined\.'\);/, "nothing shown is signed before the person confirms it");
  assert.match(gated, /if \(verdict\.shown\.moves\) await hooks\.secondStep\(verdict\.party, false, verdict\.shown\);/);
  assert.match(gated, /if \(verdict\.code\) await hooks\.secondStep\(verdict\.party, true, verdict\.shown\);\n\s+if \(verdict\.permit\) hooks\.dropPermit\(\);/, "a protected wallet's own key after its code; the card way's grant signs once");
  assert.match(gated, /if \(verdict\.kind === 'pass'\) return inner\.request\(ask\);/, "Privy gets the copy, never the page's own object");
  assert.match(gated, /hooks\.signing\?\.\(verdict\.shown\);\n\s+try \{\n\s+return await inner\.request\(ask\);\n\s+\} finally \{\n\s+hooks\.signing\?\.\(null\);/, "what Privy signs is noted while it signs — a code it asks for says what for");
  // Privy's own provider is reached only inside the gate: one `inner.request` for what signs nothing, one after the
  // verdict, one to switch the network, one to read the network a transaction did not name.
  assert.equal([...gated.matchAll(/inner\.request\(/g)].length, 4);
  const session = read("lib/wallet/privy/session.ts");
  assert.doesNotMatch(session, /inner\.request\(/, "the session hands Privy's provider to the gate and asks it nothing itself");
  assert.match(session, /return gatedProvider\(address, inner, \{/);
  const asks = read("components/trading/privy/Asks.tsx");
  assert.match(asks, /data-testid="ask-confirm" onClick=\{\(e\) => own\(e\) && asked\.answer\(true\)\}/, "Confirm is the person's own press");
  assert.match(asks, /const own = \(event: MouseEvent\): boolean => event\.nativeEvent\.isTrusted;/);
  assert.match(read("components/trading/privy/PrivyRoot.tsx"), /<KeyWindow \/>\n\s+<Asks \/>/, "the windows are on the page wherever the wallet is, whatever panel opened them");
  assert.match(asks, /onCancel=\{\(event\) => \{\n\s+event\.preventDefault\(\);\n\s+no\(useAsks\.getState\(\)\.asked\);/, "Escape is the person's «no»");
  assert.doesNotMatch(asks, /onClose=/, "the window's own closing answers nothing: the next question may already stand");
});

test("the key: asked only after the second step, sealed to a key the browser will not hand out, and not kept on screen", () => {
  const out = read("lib/wallet/privy/export.ts");
  assert.match(out, /crypto\.subtle\.generateKey\(\{ name: 'ECDH', namedCurve: 'P-256' \}, false, \['deriveBits'\]\)/, "the one-time key is not extractable");
  const order = ["await proveAgain(code)", "await secondStep({ always: true });", "crypto.subtle.generateKey(", "signWithUserSigner("].map((piece) => out.indexOf(piece));
  assert.ok(order.every((at) => at > 0) && order[0] < order[1] && order[1] < order[2] && order[2] < order[3], "the inbox's fresh code, the second step, and only then the ask");
  const row = read("components/trading/privy/KeyRow.tsx");
  assert.match(row, /const SHOWN_MS = 60_000;/);
  assert.match(row, /const CLIPBOARD_MS = 30_000;/);
  assert.match(row, /document\.addEventListener\('visibilitychange', hidden\);\n\s+window\.addEventListener\('pagehide', gone\);/, "a page that left the person's eyes shows no key");
  assert.match(row, /clear\.current = setTimeout\(wipeClipboard, CLIPBOARD_MS\);/, "a copied key does not stay in the clipboard");
  // A browser lets only a page in focus write to the clipboard: on another tab by then, it is cleared on the way back.
  assert.match(row, /if \(document\.hasFocus\(\)\) void navigator\.clipboard\?\.writeText\(''\)\.catch\(\(\) => window\.addEventListener\('focus', wipe, \{ once: true \}\)\);\n\s+else window\.addEventListener\('focus', wipe, \{ once: true \}\);/);
  assert.doesNotMatch(row + out, /localStorage|sessionStorage|indexedDB/, "the key is never written anywhere");
});

test("an email wallet's money goes out only to an address the person types — never to its own, where no gas could send it on", () => {
  const root = read("components/trading/privy/PrivyRoot.tsx");
  assert.match(root, /const EMAIL_WITHDRAW_WAYS = WITHDRAW_WAYS\.some\(\(way\) => way !== 'arbitrum'\) \? WITHDRAW_WAYS\.filter\(\(way\) => way !== 'arbitrum'\) : WITHDRAW_WAYS;/);
  assert.match(root, /useWithdraw\.getState\(\)\.setWays\(EMAIL_WITHDRAW_WAYS\);\n\s+return \(\) => useWithdraw\.getState\(\)\.setWays\(WITHDRAW_WAYS\);/);
  const bridge = read("components/trading/Bridge.tsx");
  assert.match(bridge, /const gasless = process\.env\.NEXT_PUBLIC_RXN_PRIVY === 'on' && way !== 'deposit' && wallet\?\.info\.id === 'privy';/);
  assert.match(bridge, /const typedOnly = \(chain: BridgeChain\): boolean => chain\.vm === 'bitcoin' \|\| \(\(keyOnly \|\| gasless\) && chain\.vm === 'evm'\);/);
  // A wallet of the browser that left takes its card sign-in with it.
  assert.match(root, /if \(!was && !is && before\.address && before\.address\.toLowerCase\(\) !== now\.address\?\.toLowerCase\(\) && privySession\(\) === null && !privyMarked\(\)\) void cardSignOut\(\);/);
  assert.match(read("lib/wallet/privy/card.ts"), /account\.type === 'wallet' && typeof account\.address === 'string' && account\.address\.toLowerCase\(\) === address\.toLowerCase\(\)/, "Privy signs a card address only for the very wallet connected");
});
