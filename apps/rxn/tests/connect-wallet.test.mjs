import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { BAR_CSS, barParts } from "../lib/bar/html.ts";
import { getT } from "../i18n/server.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";

/**
 * The site's one wallet button: it had five looks and four words — the bar's violet
 * «Connect», the ticket's orange capitals, Portfolio's «CONNECT», Referrals' «CONNECT A WALLET», an orange link in the
 * positions, and on Bridge four at once. Now one component draws it (`components/ConnectWallet.tsx`), in the bar's own
 * violet and the wallet's own words, and a screen asks once.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");

function sources(dir) {
  const out = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const path = join(ROOT, dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(rel(path)));
    else if (/\.tsx?$/.test(name)) out.push(rel(path));
  }
  return out;
}

test("every page that asks for a wallet asks with the one button", () => {
  for (const file of ["components/trading/TradePanel.tsx", "components/trading/Bridge.tsx", "components/account/Connect.tsx", "components/partners/Cabinet.tsx", "components/trading/AgentConnect.tsx"]) {
    assert.match(read(file), /import \{ ConnectWallet(?:, useConnectWord)? \} from '\.\.\/ConnectWallet';/, file);
    assert.match(read(file), /<ConnectWallet\b/, file);
  }
  // The ticket before a wallet: the one button in the send button's place (an outcome's ticket keeps its named buy).
  assert.match(read("components/trading/TradePanel.tsx"), /if \(label === undefined\) return <ConnectWallet wide onClick=\{show\} \/>;/);
});

test("no page draws a wallet button of its own, or words of its own for it", () => {
  // The words that drew the other four: gone, or (the landing's picture of the terminal) read there alone.
  const own = /t\('(?:panel\.connect|positions\.guest\.connect|connectEvm|action\.connect|connectAny)'\)|\b\w+\('button\.connect'\)/;
  const allowed = new Set(["components/ConnectWallet.tsx", "components/trading/WalletButton.tsx"]);
  for (const file of [...sources("components"), ...sources("app")]) {
    if (allowed.has(file)) continue;
    assert.doesNotMatch(read(file), own, file);
  }
  // The empty positions table says it is empty; the bar and the ticket ask for the wallet.
  assert.doesNotMatch(read("components/trading/Positions.tsx"), /useConnectWindow/);
  // Bridge: a field shows its wallet's address once there is one; before it the fields ask nothing.
  assert.match(read("components/trading/Bridge.tsx"), /if \(\(side === 'to' && other !== null\) \|\| !address\) return null;/);
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale];
    assert.equal(words.bridge.connectEvm, undefined, locale);
    assert.equal(words.bridge.action.connect, undefined, locale);
    assert.equal(words.referrals.connectAny, undefined, locale);
    assert.equal(words.portfolio.connect, undefined, locale);
    assert.equal(words.trade.positions.connect, undefined, locale);
  }
});

test("one look: the bar's violet, in sentence case", () => {
  const css = read("components/connect-wallet.module.css");
  const violet = "linear-gradient(180deg,rgba(153,69,255,.32),rgba(153,69,255,.18))";
  assert.ok(BAR_CSS.includes(`.rb-connect{`) && BAR_CSS.includes(violet), "the bar's own violet");
  assert.match(css.replace(/\s+/g, "").replace(/0\./g, "."), new RegExp(violet.replace(/[().,]/g, (c) => `\\${c}`)));
  assert.match(css, /text-transform: none;/);
  assert.doesNotMatch(css, /uppercase/);
});

test("one word: the bar says the wallet's own words where the build trades, in every language", () => {
  for (const locale of LIVE_LOCALES) {
    const word = DICTIONARIES[locale].wallet.button.connect;
    assert.ok(word && word.length <= 24, `${locale}: «${word}»`);
    const t = getT(locale, "chrome");
    // The whole words first; the short word and the wallet's glyph wait for a bar too narrow for them (tests/bar-room.test.mjs).
    assert.match(barParts({ here: "trade", t, locale, connectWord: word }).connect, new RegExp(`^<a class="rb-connect"[^>]*><span class="rb-cw">${word}</span><span class="rb-cs">${t("connect")}</span><svg class="rb-ci"`), locale);
    // A build that does not trade carries none of the wallet's words: there the bar keeps its own.
    assert.match(barParts({ here: "trade", t, locale }).connect, new RegExp(`><span class="rb-cw">${t("connect")}</span>`), locale);
  }
  assert.match(read("components/ConnectWallet.tsx"), /return TRADING \? w\('button\.connect'\) : c\('connect'\);/);
  assert.match(read("components/bar/Bar.tsx"), /const connectWord = useConnectWord\(\);[\s\S]*barParts\(\{ here, t, tabs, locale, connectWord, (?:back, )?(?:notify: NOTIFY )?\}\)/);
  assert.match(read("lib/chrome.ts"), /connectWord: TRADING \? getT\(locale, 'wallet'\)\('button\.connect'\) : undefined/);
  assert.match(read("components/trading/WalletButton.tsx"), /connectFace\(t\('button\.connect'\), c\('connect'\)\)/);
});

test("the partner's card says in sight, before the signature, what the partner will see, in every language", () => {
  const card = read("components/trading/PartnerJoin.tsx");
  // The line in sight comes before the buttons that sign; the whole text stays behind the «i».
  const sees = card.indexOf("<p className={s.joinSees}>{t('partner.sees')}</p>");
  assert.ok(sees > 0, "the line in sight");
  assert.ok(sees < card.indexOf("onClick={confirm}"), "before the signature");
  assert.match(card, /<Info label=\{t\('partner\.whatLabel'\)\}[^>]*>\s*\{t\('partner\.line'\)\}\s*<\/Info>/);
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].wallet.partner;
    assert.ok(words.sees && words.sees.length <= 80, `${locale}: «${words.sees}»`);
    assert.ok(words.line, locale);
  }
});

test("one action, one name: the positions' ask for a wallet says what the wallet's window says, in every language", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale];
    assert.equal(words.trade.positions.connectHead, words.wallet.connect.title, locale);
  }
});
