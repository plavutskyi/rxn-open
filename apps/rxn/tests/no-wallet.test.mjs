/**
 * A phone with no wallet: the simple ticket's Long and Short would only open the wallets' window, so their
 * place holds Demo first and connecting a wallet second. A wallet connected, or a desk, keeps the two buttons as before.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DICTIONARIES } from "../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("only a phone with no wallet: Demo in the buttons' place; a wallet or a desk keeps Long and Short", () => {
  const view = read("components/trading/SimpleView.tsx");
  assert.match(view, /start=\{connect && phone \? <NoWalletStart \/> : undefined\}/);
  assert.match(view, /const connect = send !== undefined;/, "no wallet: the trading code's own button stands for the send");
  const ticket = read("components/simple/SimpleTicket.tsx");
  assert.match(ticket, /\{start \?\? \(\n\s+<div className=\{c\.acts\}>/, "nothing given: the two buttons, as always");
});

test("Demo first — the one button that stands out — and the wallet second", () => {
  const start = read("components/trading/ticket/no-wallet.tsx");
  const demo = start.indexOf('data-testid="simple-try-demo"');
  const connect = start.indexOf('data-testid="simple-connect"');
  assert.ok(demo > 0 && connect > demo, "Demo, then the wallet");
  assert.match(start, /onClick=\{enterPractice\}/, "the same switch as Demo in the bar");
  assert.match(start, /onClick=\{\(\) => useConnectWindow\.getState\(\)\.show\(\)\}/, "the same wallets' window as Connect");
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].trade.noWallet;
    assert.ok(words.demo && words.demoNote && words.connect, `${locale}: its words`);
    assert.ok(words.demo.includes(DICTIONARIES[locale].demo.demo), `${locale}: names Demo as the switch does («${DICTIONARIES[locale].demo.demo}»)`);
  }
});
