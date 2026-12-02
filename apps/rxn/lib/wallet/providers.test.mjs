import { test } from "node:test";
import assert from "node:assert/strict";

import { INJECTED_ID, announced, discoverWallets, injected, shortAddress } from "./providers.ts";

const provider = (extra = {}) => ({ request: async () => null, ...extra });
const ICON = "data:image/svg+xml;base64,PHN2Zy8+";

/** A browser window as discovery sees it: events, and a wallet or two that answer when asked. */
function windowWith(answers = [], ethereum = undefined) {
  const target = new EventTarget();
  const win = {
    ethereum,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    announce(detail) {
      target.dispatchEvent(Object.assign(new Event("eip6963:announceProvider"), { detail }));
    },
  };
  target.addEventListener("eip6963:requestProvider", () => answers.forEach((detail) => win.announce(detail)));
  return win;
}

test("a wallet's answer is taken by its rdns, with its own name and only a picture it sends itself", () => {
  const rabby = announced({ info: { rdns: "io.rabby", uuid: "u1", name: "Rabby Wallet", icon: ICON }, provider: provider() });
  assert.deepEqual(rabby.info, { id: "io.rabby", name: "Rabby Wallet", icon: ICON });
  // A picture from a server is not loaded — the page's policy loads none from elsewhere.
  assert.equal(announced({ info: { rdns: "x", name: "X", icon: "https://evil.example/x.png" }, provider: provider() }).info.icon, null);
  assert.equal(announced({ info: { rdns: "x", name: "<b>X</b>", icon: ICON }, provider: provider() }).info.name, "bX/b");
  for (const bad of [null, {}, { info: { rdns: "x", name: "X" } }, { info: { rdns: "x", name: "" }, provider: provider() }, { info: { name: "X" }, provider: provider() }, { info: { rdns: "x", name: "X" }, provider: {} }]) {
    assert.equal(announced(bad), null, JSON.stringify(bad));
  }
});

test("a wallet only on window.ethereum is named by what it says it is", () => {
  assert.equal(injected(provider({ isRabby: true, isMetaMask: true })).info.name, "Rabby");
  assert.equal(injected(provider({ isMetaMask: true })).info.name, "MetaMask");
  assert.deepEqual(injected(provider()).info, { id: INJECTED_ID, name: "Browser wallet", icon: null });
  assert.equal(injected(undefined), null);
  assert.equal(injected({}), null);
});

test("discovery: every wallet that answers, once each — now or later — and window.ethereum only while none has", () => {
  const seen = [];
  const win = windowWith([{ info: { rdns: "io.rabby", name: "Rabby", icon: ICON }, provider: provider() }], provider({ isMetaMask: true }));
  const stop = discoverWallets(win, (list) => seen.push(list.map((w) => w.info.id)));
  assert.deepEqual(seen.at(-1), ["io.rabby"], "the wallet that answered, not the window's fallback");
  win.announce({ info: { rdns: "io.metamask", name: "MetaMask", icon: ICON }, provider: provider() });
  win.announce({ info: { rdns: "io.rabby", name: "Rabby again", icon: ICON }, provider: provider() });
  assert.deepEqual(seen.at(-1), ["io.rabby", "io.metamask"]);
  stop();
  win.announce({ info: { rdns: "late", name: "Late", icon: ICON }, provider: provider() });
  assert.deepEqual(seen.at(-1), ["io.rabby", "io.metamask"], "stopped listening");

  const lone = [];
  const old = windowWith([], provider({ isMetaMask: true }));
  discoverWallets(old, (list) => lone.push(list.map((w) => w.info.name)));
  assert.deepEqual(lone.at(-1), ["MetaMask"], "a wallet that only injects itself stands in");
  old.announce({ info: { rdns: "io.rabby", name: "Rabby", icon: ICON }, provider: provider() });
  assert.deepEqual(lone.at(-1), ["Rabby"], "and gives way once a wallet answers");

  const none = [];
  discoverWallets(windowWith([]), (list) => none.push(list.length));
  assert.deepEqual(none, [0]);
});

test("an address in short: the first six and the last four", () => {
  assert.equal(shortAddress("0xAbCd000000000000000000000000000000001234"), "0xAbCd…1234");
  assert.equal(shortAddress("0x12"), "0x12");
});
