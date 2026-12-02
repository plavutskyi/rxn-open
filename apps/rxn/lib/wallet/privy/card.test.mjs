import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { noteRelayOrder, relayOrder, RELAY_ORDER_MS, unitsText } from "../../bridge/relay-order.ts";
import { meldQuoteAsk, meldSessionAsk } from "./card.ts";
import { keepPending, pendingCard } from "./pending.ts";
import { cardProvidersOf, meldPage, meldRouteOf } from "./shape.ts";

/**
 * The card way's providers: which of them Privy's configuration of the app allows — none without Privy's own
 * code on every wallet operation — Meld's route out of Privy's quotes, the page Meld's session opens, and the withdrawal
 * through Relay a wallet with no window of its own is told about.
 */

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const CONFIG = JSON.parse(read("lib/wallet/privy/fixtures/privy-app.json"));
const ME = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";

test("the card is closed unless Privy asks the authenticator's code for every wallet operation — whatever the funding options say", () => {
  assert.deepEqual(cardProvidersOf(CONFIG), ["moonpay"]);
  for (const [what, config] of [
    ["nothing", null],
    ["not an object", "ALL_WALLET_OPERATIONS"],
    ["another mode", { ...CONFIG, mfa_enforcement_mode: "NONE" }],
    ["the mode in other letters", { ...CONFIG, mfa_enforcement_mode: "all_wallet_operations" }],
    ["no methods", { ...CONFIG, mfa_methods: null }],
    ["passkeys alone", { ...CONFIG, mfa_methods: ["passkey"] }],
  ]) assert.deepEqual(cardProvidersOf(config), [], what);
});

test("each provider only as the app's funding options name it for a card: MoonPay, Meld — nothing else, nothing by another way", () => {
  const options = (list) => ({ ...CONFIG, funding_config: { ...CONFIG.funding_config, options: list } });
  assert.deepEqual(cardProvidersOf(options([{ method: "card", provider: "meld" }, { method: "card", provider: "moonpay" }])), ["moonpay", "meld"], "in the page's own order");
  assert.deepEqual(cardProvidersOf(options([{ method: "card", provider: "meld" }])), ["meld"]);
  assert.deepEqual(cardProvidersOf(options([{ method: "card", provider: "stripe" }, { method: "bank", provider: "meld" }, { method: "card", provider: "meld-sandbox" }, null, "moonpay"])), [], "Stripe needs a script on the page; a bank transfer is not a card; a sandbox is not live");
  assert.deepEqual(cardProvidersOf({ ...CONFIG, funding_config: null }), []);
});

test("Meld's route out of Privy's quotes: Meld itself, by card, through a provider named plainly — never its sandbox", () => {
  const quote = (over = {}) => ({ provider: "meld", sub_provider: "TRANSAK", payment_method: "CREDIT_DEBIT_CARD", payment_method_category: "card", ...over });
  assert.deepEqual(meldRouteOf({ quotes: [quote()] }), { provider: "meld", sub_provider: "TRANSAK", payment_method: "CREDIT_DEBIT_CARD" });
  assert.deepEqual(meldRouteOf({ quotes: [quote({ provider: "moonpay" }), quote({ payment_method_category: "bank_transfer", payment_method: "SEPA" }), quote({ sub_provider: "BANXA" })] }), { provider: "meld", sub_provider: "BANXA", payment_method: "CREDIT_DEBIT_CARD" }, "the first Meld card quote");
  assert.deepEqual(meldRouteOf({ quotes: [quote({ sub_provider: null, payment_method_category: undefined })] }), { provider: "meld", sub_provider: null, payment_method: "CREDIT_DEBIT_CARD" });
  for (const [what, body] of [
    ["no quotes", { quotes: [] }],
    ["not a list", { quotes: "meld" }],
    ["the sandbox", { quotes: [quote({ provider: "meld-sandbox" })] }],
    ["not a card", { quotes: [quote({ payment_method: "APPLE_PAY", payment_method_category: "wallet" })] }],
    ["a provider named with anything in it", { quotes: [quote({ sub_provider: "TRANSAK&walletAddress=0x2222" })] }],
    ["a way to pay with anything in it", { quotes: [quote({ payment_method: "CARD?x=1" })] }],
    ["nothing", null],
  ]) assert.equal(meldRouteOf(body), null, what);
});

test("Meld's page: https on its own port, every wallet it names this one — Meld's own may name none, a provider's must name this wallet", () => {
  const page = (url) => ({ type: "url", session_id: "s", url });
  assert.equal(meldPage(page("https://meldcrypto.com/?token=abc"), ME), "https://meldcrypto.com/?token=abc");
  assert.equal(meldPage(page("https://sb.meldcrypto.com/?token=abc"), ME), "https://sb.meldcrypto.com/?token=abc", "Meld's own sites");
  assert.equal(meldPage(page(`https://global.transak.com/?walletAddress=${ME.toUpperCase().replace("0X", "0x")}&fiatAmount=40`), ME) !== null, true, "a provider's page that names this wallet, in any case");
  for (const [what, session] of [
    ["another wallet on a provider's page", page(`https://global.transak.com/?walletAddress=${OTHER}`)],
    ["this wallet and another", page(`https://global.transak.com/?walletAddress=${ME}&refundAddress=${OTHER}`)],
    ["another wallet on Meld's own page", page(`https://meldcrypto.com/?token=a&walletAddress=${OTHER}`)],
    ["another wallet after the hash", page(`https://meldcrypto.com/?token=a#wallet=${OTHER}`)],
    ["a provider's page that names no wallet", page("https://global.transak.com/?token=abc")],
    ["plain http", page("http://meldcrypto.com/?token=abc")],
    ["another port", page("https://meldcrypto.com:8443/?token=abc")],
    ["a name and a password", page("https://user:pass@meldcrypto.com/?token=abc")],
    ["a look-alike", page("https://meldcrypto.com.example.net/?token=abc")],
    ["a script", page("javascript:alert(1)")],
    ["not a page", { type: "stripe-sdk", session_id: "s", publishable_key: "pk", network: "arbitrum" }],
    ["too long", page(`https://meldcrypto.com/?token=${"a".repeat(4_000)}`)],
    ["nothing", null],
  ]) assert.equal(meldPage(session, ME), null, what);
});

test("what Privy is asked for Meld: the amount the person pays in their currency, USDC on Arbitrum into this wallet, live", () => {
  assert.deepEqual(meldQuoteAsk(ME, 25_500_000n, "USD"), { source: { asset: "USD", amount: "25.5" }, destination: { asset: "USDC", chain: "eip155:42161", address: ME }, environment: "production" });
  const route = { provider: "meld", sub_provider: null, payment_method: "CREDIT_DEBIT_CARD" };
  assert.deepEqual(meldSessionAsk(ME, 100_000_000n, "EUR", route, "https://rxn.gg"), { source: { asset: "EUR", amount: "100" }, destination: { asset: "USDC", chain: "eip155:42161", address: ME }, provider: "meld", payment_method: "CREDIT_DEBIT_CARD", redirect_url: "https://rxn.gg" }, "no provider named: none sent");
});

test("a purchase waited for remembers whose window it was: Meld's when it says so, MoonPay's otherwise", () => {
  const store = new Map();
  const local = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  keepPending({ owner: ME, before: "0", units: "40000000", at: 1_000, provider: "meld" }, local);
  assert.equal(pendingCard(ME, 2_000, local).provider, "meld");
  keepPending({ owner: ME, before: "0", units: "40000000", at: 1_000 }, local);
  assert.equal(pendingCard(ME, 2_000, local).provider, undefined);
  store.set("rxn.card.v1", JSON.stringify({ owner: ME, before: "0", units: "1", at: 1_000, provider: "elsewhere" }));
  assert.equal(pendingCard(ME, 2_000, local).provider, undefined, "a provider the page does not know is MoonPay's way of saying nothing");
});

test("the withdrawal through Relay the page started: noted for its two signatures with the address typed, gone when done or old", () => {
  noteRelayOrder({ nonce: 5, recipient: OTHER, amount: "20 USDC" }, 1_000);
  assert.deepEqual(relayOrder(1_000 + RELAY_ORDER_MS), { nonce: 5, recipient: OTHER, amount: "20 USDC" });
  assert.equal(relayOrder(1_000 + RELAY_ORDER_MS + 1), null, "old");
  assert.equal(relayOrder(999), null, "a clock set back");
  noteRelayOrder(null);
  assert.equal(relayOrder(1_001), null, "done");
  assert.deepEqual([unitsText("25000000", 6, "USDC"), unitsText("1", 8, "USDC"), unitsText("120", 0, "HYPE"), unitsText("x", 6, "USDC")], ["25 USDC", "0.00000001 USDC", "120 HYPE", null]);
  // The bridge notes it at Relay's mapping — from its own checked quote — and lets it go when its steps are done.
  const client = read("lib/bridge/client.ts");
  assert.match(client, /else if \(step\.kind === 'hl-authorize'\) \{\n\s+if \(String\(step\.typed\.message\.wallet\)\.toLowerCase\(\) !== owner\) throw stepError\('notYours'\);\n(?:\s+\/\*[^\n]*\*\/\n)?\s+noteRelayOrder\(\{ nonce: Number\(step\.typed\.message\.nonce\), recipient: quote\.recipient,/);
  assert.equal([...client.matchAll(/noteRelayOrder\(null\)/g)].length, 2, "after the last step, and when a step fails");
  assert.match(read("lib/wallet/privy/session.ts"), /relay: relayOrder\(\),/, "the gate reads it");
});

test("the card way offers a purchase only through providers Privy's configuration allows — what the wallet holds still moves", () => {
  const way = read("components/trading/privy/CardWay.tsx");
  assert.match(way, /void cardProviders\(\)\.then\(\n\s+\(allowed\) => live && setProviders\(allowed\),\n\s+\(\) => live && setProviders\(\[\]\),/, "an answer that did not come allows nothing");
  assert.match(way, /if \(closedByPrivy\) return null;\n/);
  assert.ok(way.indexOf("if (closedByPrivy) return null;") > way.indexOf("if (held !== null) {") && way.indexOf("if (closedByPrivy) return null;") > way.indexOf("if (pending) {"), "USDC that arrived, or a purchase waited for, is not hidden by it");
  assert.match(way, /const url = provider === 'meld' \? await meldUrl\(owner, typed, currency\) : await cardUrl\(owner, typed\);/);
  assert.match(way, /if \(pressing\.current \|\| typed === null \|\| problem !== null \|\| provider === null\) return;/, "no provider allowed: no window");
});
