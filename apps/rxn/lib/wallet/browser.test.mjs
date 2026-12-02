import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { VIA_PARAM } from "../partners/code.ts";
import { WALLET_APPS } from "./apps.ts";
import { VIA, WALLET_BROWSERS, browserLinks, browsersRowOf, noWalletOf, pageOf } from "./browser.ts";

/** A page of the terminal as a phone has it: a market in the path, the page's own words after it, a fragment. */
const PAGE = "https://rxn.gg/uk/trade/xyz:TSLA?side=long&size=25%2B5&note=a b#book";
/** The same as a wallet's browser is to open it: the fragment is this tab's own. */
const OPENED = "https://rxn.gg/uk/trade/xyz:TSLA?side=long&size=25%2B5&note=a%20b";

const linkOf = (id, href = PAGE, via) => browserLinks(href, via).find((l) => l.id === id).href;

test("the list is the wallets whose own documentation writes the link — each with its host and its source", () => {
  assert.deepEqual(
    WALLET_BROWSERS.map((b) => [b.id, b.host, b.source]),
    [
      ["metamask", "link.metamask.io", "https://docs.metamask.io/metamask-connect/evm/guides/metamask-exclusive/use-deeplinks/"],
      ["coinbase", "go.cb-w.com", "https://docs.cloud.coinbase.com/wallet-sdk/docs/deep-link"],
      ["trust", "link.trustwallet.com", "https://developer.trustwallet.com/developer/develop-for-trust/deeplinking"],
      ["bitget", "bkcode.vip", "https://web3.bitget.com/en/docs/reference/deeplink/"],
    ],
  );
  // The source is the wallet's own site, never a third party's page about it.
  const own = { metamask: "metamask.io", coinbase: "coinbase.com", trust: "trustwallet.com", bitget: "bitget.com" };
  for (const b of WALLET_BROWSERS) {
    const source = new URL(b.source);
    assert.equal(source.protocol, "https:", b.id);
    assert.ok(source.hostname.endsWith(`.${own[b.id]}`), `${b.id}: ${source.hostname}`);
  }
});

test("one wallet, one face: the name and the mark are WalletConnect's list's, and the mark is on this site", () => {
  for (const b of WALLET_BROWSERS) {
    const app = WALLET_APPS.find((a) => a.id === b.id);
    assert.ok(app, b.id);
    assert.equal(b.name, app.name);
    assert.equal(b.icon, `/wallets/${b.id}.svg`);
    assert.ok(existsSync(fileURLToPath(new URL(`../../public${b.icon}`, import.meta.url))), b.icon);
  }
  // A wallet without a documented link is not offered: OKX, Rainbow, Zerion and Uniswap stay WalletConnect's alone.
  const offered = new Set(WALLET_BROWSERS.map((b) => b.id));
  for (const id of ["okx", "rainbow", "zerion", "uniswap"]) assert.equal(offered.has(id), false, id);
});

test("MetaMask: the address without its scheme, as the path after /dapp/", () => {
  assert.equal(linkOf("metamask"), "https://link.metamask.io/dapp/rxn.gg/uk/trade/xyz:TSLA?side=long&size=25%2B5&note=a%20b");
  assert.equal(linkOf("metamask", "https://rxn.gg/"), "https://link.metamask.io/dapp/rxn.gg/");
  assert.equal(linkOf("metamask", "https://rxn.gg/trade/BTC"), "https://link.metamask.io/dapp/rxn.gg/trade/BTC");
  // What stands after /dapp/ is the page, whole: its host, its path, its words.
  assert.equal(`https://${linkOf("metamask").slice("https://link.metamask.io/dapp/".length)}`, OPENED);
});

test("Coinbase: the address percent-encoded as cb_url", () => {
  assert.equal(linkOf("coinbase"), "https://go.cb-w.com/dapp?cb_url=https%3A%2F%2Frxn.gg%2Fuk%2Ftrade%2Fxyz%3ATSLA%3Fside%3Dlong%26size%3D25%252B5%26note%3Da%2520b");
  const link = new URL(linkOf("coinbase"));
  assert.equal(link.pathname, "/dapp");
  assert.deepEqual([...link.searchParams.keys()], ["cb_url"]);
  assert.equal(link.searchParams.get("cb_url"), OPENED);
});

test("Trust: open_url on Ethereum's family (coin 60), the address percent-encoded as url", () => {
  assert.equal(linkOf("trust"), "https://link.trustwallet.com/open_url?coin_id=60&url=https%3A%2F%2Frxn.gg%2Fuk%2Ftrade%2Fxyz%3ATSLA%3Fside%3Dlong%26size%3D25%252B5%26note%3Da%2520b");
  const link = new URL(linkOf("trust"));
  assert.equal(link.pathname, "/open_url");
  assert.deepEqual([...link.searchParams.entries()], [["coin_id", "60"], ["url", OPENED]]);
});

test("Bitget: action=dapp on bkcode.vip, written as its documentation writes it, the address percent-encoded as url", () => {
  assert.equal(linkOf("bitget"), "https://bkcode.vip?action=dapp&url=https%3A%2F%2Frxn.gg%2Fuk%2Ftrade%2Fxyz%3ATSLA%3Fside%3Dlong%26size%3D25%252B5%26note%3Da%2520b");
  const link = new URL(linkOf("bitget"));
  assert.equal(link.pathname, "/");
  assert.deepEqual([...link.searchParams.entries()], [["action", "dapp"], ["url", OPENED]]);
});

test("every link: https, on the wallet's one documented host, and no other host but the page's own", () => {
  const pages = [PAGE, "https://rxn.gg/", "https://rxn.gg/trade/BTC?market=ETH&x=https://evil.example/?a=1&b=2", "https://rxn.gg/trade/%E2%82%BF?q=%26%23%3F"];
  for (const page of pages) {
    const opened = pageOf(page);
    for (const b of WALLET_BROWSERS) {
      const href = b.link(opened);
      const link = new URL(href);
      assert.equal(link.protocol, "https:", href);
      assert.equal(link.hostname, b.host, href);
      assert.equal(link.port, "", href);
      assert.equal(link.username + link.password, "", href);
      assert.equal(link.hash, "", href);
      // Nothing of the page reads as a word of the wallet's link: its `&`, `#` and `?` stay inside the address.
      if (b.id !== "metamask") {
        const carried = [...link.searchParams.values()].filter((v) => /^https?:/.test(v));
        assert.deepEqual(carried, [opened.href], href);
        assert.ok(!href.includes("#"), href);
      } else {
        assert.equal(href, `https://${b.host}/dapp/${opened.host}${opened.pathname}${opened.search}`);
      }
      // The only hosts a link names: the wallet's, and the page's.
      const named = [...decodeURIComponent(href).matchAll(/https?:\/\/([^/?#&]+)/g)].map((m) => m[1]);
      const allowed = new Set([b.host, opened.host, "evil.example"]);
      for (const host of named) assert.ok(allowed.has(host), `${href}: ${host}`);
      assert.equal(named[0], b.host, href);
    }
  }
});

test("the page that is opened: this address over http(s), without the fragment and without a name and password", () => {
  assert.equal(pageOf(PAGE).href, OPENED);
  assert.equal(pageOf("https://user:secret@rxn.gg/trade/BTC#k=1").href, "https://rxn.gg/trade/BTC");
  assert.equal(pageOf("http://localhost:3601/trade/BTC?x=1").href, "http://localhost:3601/trade/BTC?x=1");
  for (const bad of ["", "rxn.gg/trade", "/trade/BTC", "javascript:alert(1)", "data:text/html,x", "about:blank", "blob:https://rxn.gg/1", "rxn://wallet", "file:///etc/passwd"]) {
    assert.equal(pageOf(bad), null, bad);
    assert.deepEqual(browserLinks(bad), [], bad);
  }
  // Four links, in the list's order, for a page a wallet's browser can open.
  assert.deepEqual(browserLinks(PAGE).map((l) => l.id), ["metamask", "coinbase", "trust", "bitget"]);
  for (const l of browserLinks(PAGE)) assert.deepEqual(Object.keys(l).sort(), ["href", "icon", "id", "name"]);
});

test("the partner link the person came with goes along as via — once, and never over one the address names", () => {
  assert.equal(VIA, VIA_PARAM);
  assert.equal(pageOf("https://rxn.gg/trade/BTC?side=long", "moon").href, "https://rxn.gg/trade/BTC?side=long&via=moon");
  assert.equal(pageOf("https://rxn.gg/trade/BTC", "moon").href, "https://rxn.gg/trade/BTC?via=moon");
  assert.equal(pageOf("https://rxn.gg/trade/BTC?via=first", "moon").href, "https://rxn.gg/trade/BTC?via=first");
  for (const none of [null, undefined, ""]) assert.equal(pageOf("https://rxn.gg/trade/BTC", none).href, "https://rxn.gg/trade/BTC");
  assert.equal(linkOf("metamask", "https://rxn.gg/trade/BTC", "moon"), "https://link.metamask.io/dapp/rxn.gg/trade/BTC?via=moon");
  assert.equal(new URL(linkOf("trust", "https://rxn.gg/trade/BTC", "moon")).searchParams.get("url"), "https://rxn.gg/trade/BTC?via=moon");
});

test("a phone without a wallet never ends on «Get Rabby»: the wallets' browsers, or WalletConnect with them under it", () => {
  const off = { walletConnect: false, inApp: false };
  const on = { walletConnect: true, inApp: false };
  for (const phone of ["phone", "android"]) {
    assert.equal(noWalletOf(phone, off), "browsers");
    assert.equal(noWalletOf(phone, on), "walletConnect");
    assert.equal(browsersRowOf(phone, { ...on, wallets: 0 }), true);
    // Without WalletConnect the list stands open in the row's place: never twice.
    assert.equal(browsersRowOf(phone, { ...off, wallets: 0 }), false);
    // In a wallet's own browser the wallet is there: nothing to open.
    assert.equal(browsersRowOf(phone, { ...on, wallets: 1 }), false);
  }
  // A desk is as it was: where to get a wallet, or WalletConnect's code — and no row of apps.
  assert.equal(noWalletOf("desk", off), "get");
  assert.equal(noWalletOf("desk", on), "walletConnect");
  assert.equal(browsersRowOf("desk", { ...on, wallets: 0 }), false);
  // Before the device is read, nothing: a desk's words are not drawn on a phone for a moment.
  assert.equal(noWalletOf(null, off), "wait");
  assert.equal(browsersRowOf(null, { ...on, wallets: 0 }), false);
  // RXN for Android keeps its own line (lib/app-shell.ts), and WalletConnect where the build has it.
  assert.equal(noWalletOf("android", { walletConnect: false, inApp: true }), "inApp");
  assert.equal(noWalletOf("android", { walletConnect: true, inApp: true }), "walletConnect");
  assert.equal(browsersRowOf("android", { walletConnect: true, inApp: true, wallets: 0 }), false);
});
