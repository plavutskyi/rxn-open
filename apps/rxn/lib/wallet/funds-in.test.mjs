// No money into an email wallet before its second step: the deposit window itself rendered to markup with the page's own
// modules (`tests/page-modules.mjs`), in a build with email sign-in and the bridge — for an email wallet that pressed
// «Not now», for one that is protected, for a wallet of the browser — and the bridge's rule for its recipient.
import assert from "node:assert/strict";
import test from "node:test";

process.env.NEXT_PUBLIC_RXN_PRIVY = "on";
process.env.NEXT_PUBLIC_RXN_BRIDGE = "on";

const win = { name: "", localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: "https://rxn.gg/trade", pathname: "/trade", search: "", hostname: "rxn.gg", origin: "https://rxn.gg" } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError("no network in this test");
};

await import("../../tests/page-modules.mjs");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { I18nProvider } = await import("../../i18n/client.tsx");
const { messagesOf } = await import("../../i18n/messages/index.ts");
const { default: DepositWindow } = await import("../../components/trading/Deposit.tsx");
const { useDeposit } = await import("../deposit/store.ts");
const { useWallet } = await import("./store.ts");
const { fundsIn, intoShut, useEmailSecond } = await import("./funds-in.ts");

const ME = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const provider = { request: async () => null };

const draw = () => renderToStaticMarkup(createElement(I18nProvider, { locale: "en", messages: messagesOf("en") }, createElement(DepositWindow)));

/** A server render reads a store's first state (zustand's `getInitialState`): the state each case draws is written there. */
const seed = (store, values) => Object.assign(store.getInitialState(), values);

/** The deposit window open for this wallet: its one card first (`quick`), or the ways themselves. */
function opened({ id, second, quick = true }) {
  seed(useWallet, { status: "connected", address: ME, chainId: 42161, wallet: { info: { id, name: id === "privy" ? "Email" : "MetaMask", icon: null }, provider } });
  seed(useEmailSecond, { second });
  seed(useDeposit, { open: true, quick, path: "exchange", ways: ["unit", "exchange"] });
  return draw();
}

/** What of the window is a way for money to come in: the line naming the account, the fold «Other ways», the tabs, a way's own pane. */
const waysIn = (html) => ({
  to: /To your Hyperliquid account/.test(html),
  other: /Other ways/.test(html),
  tabs: /role="tablist"/.test(html),
  pane: /role="tabpanel"/.test(html),
});

test("«Not now»: an email wallet with no second step opens the deposit window to nothing but «Protect your wallet» — no account line, no other ways, no tab, no pane", () => {
  for (const quick of [true, false]) {
    const html = opened({ id: "privy", second: false, quick });
    assert.match(html, /<dialog/, "the window is there");
    assert.deepEqual(waysIn(html), { to: false, other: false, tabs: false, pane: false }, `quick: ${quick}`);
  }
  // A session whose answer is not known yet is no protected one.
  assert.deepEqual(waysIn(opened({ id: "privy", second: null })), { to: false, other: false, tabs: false, pane: false });
});

test("protected, the same email wallet gets every way of the window back", () => {
  assert.deepEqual(waysIn(opened({ id: "privy", second: true, quick: true })), { to: true, other: true, tabs: false, pane: false }, "the one card, the other ways folded");
  assert.deepEqual(waysIn(opened({ id: "privy", second: true, quick: false })), { to: true, other: false, tabs: true, pane: true }, "a way asked by name: the ways themselves");
});

test("a wallet of the browser is not touched by any of it", () => {
  assert.deepEqual(waysIn(opened({ id: "io.metamask", second: null, quick: false })), { to: true, other: false, tabs: true, pane: true });
  assert.deepEqual(waysIn(opened({ id: "io.metamask", second: false, quick: true })), { to: true, other: true, tabs: false, pane: false });
});

test("the rule itself: money comes in for any wallet but an unprotected email one — and in a build without email sign-in, always", () => {
  assert.equal(fundsIn({ privy: true, walletId: "privy", second: false }), false);
  assert.equal(fundsIn({ privy: true, walletId: "privy", second: null }), false);
  assert.equal(fundsIn({ privy: true, walletId: "privy", second: true }), true);
  assert.equal(fundsIn({ privy: true, walletId: "io.metamask", second: false }), true);
  assert.equal(fundsIn({ privy: false, walletId: "privy", second: false }), true, "the flag off: the site as it is");
});

test("the bridge: the unprotected email wallet's own address is no recipient — its Hyperliquid account, or itself on an EVM network, picked or typed in any case", () => {
  const shut = (over) => intoShut({ moneyIn: false, recipient: ME, own: ME, vm: "hypercore", ...over });
  assert.equal(shut({}), true, "into its own Hyperliquid account");
  assert.equal(shut({ vm: "evm", recipient: ME.toUpperCase().replace("0X", "0x") }), true, "to itself on Arbitrum, typed in capitals");
  assert.equal(shut({ recipient: OTHER, vm: "evm" }), false, "an address the person typed that is not the wallet: a withdrawal, closed by the gate");
  assert.equal(shut({ vm: "svm" }), false);
  assert.equal(shut({ vm: "bitcoin" }), false);
  assert.equal(shut({ moneyIn: true }), false, "protected");
  assert.equal(shut({ recipient: null }), false);
});
