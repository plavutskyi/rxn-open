/**
 * An account with no money: where the ticket said only that Hyperliquid wants money first, it walks the way to
 * a first trade — Connect · Add money · Turn on trading · Trade — the step behind ticked, the money step with one plain
 * line and «Deposit», which opens the deposit window already there. The spot ticket and the phone's ticket sheet say the
 * same steps in the same words; a partner link's ask is a line of the list while one stands, the card otherwise. The
 * marks themselves: `lib/trading/start-steps.test.mjs`.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LIVE_LOCALES } from "../i18n/config.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";
import { translator } from "../i18n/t.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("the ticket of an account with no money is the list of steps, the market's facts under it — not the wall", () => {
  const panel = read("components/trading/TradePanel.tsx");
  assert.doesNotMatch(panel, /access === 'unfunded'/, "the money step is the list's, not a branch of its own");
  assert.match(panel, /const steps = useStartShown\(access\);/);
  const branch = panel.slice(panel.indexOf("else if (steps)"), panel.indexOf("else if (access === 'ready')"));
  assert.ok(branch.indexOf("<StartSteps step={steps}>") > 0 && branch.indexOf("<StartSteps step={steps}>") < branch.indexOf("{facts}"), "the steps first, the facts under them");
  assert.match(branch, /\{steps === 'enable' && <Enable replaced=\{access === 'replaced'\} \/>\}/, "money in: turning trading on stands in the list");
});

test("«Deposit» on the money step opens the deposit window that was already there, with this account's own ways", () => {
  const steps = read("components/trading/StartSteps.tsx");
  assert.match(steps, /const ways = useDeposit\(\(st\) => st\.ways\);/, "the account's ways: a Solana wallet's account has its own");
  assert.match(steps, /onClick=\{\(\) => useDeposit\.getState\(\)\.show\(\)\}/);
  assert.match(steps, /\{mark === 'now' && \(id === 'fund' \? <Fund \/> : children\)\}/, "the one button stands on the step the person is on");
  assert.match(read("components/trading/Root.tsx"), /<DepositWindow \/>/, "the one window, drawn by the terminal's root");
});

test("the same steps in the same words on the spot ticket and on a phone's ticket sheet", () => {
  const spot = read("components/trading/SpotTicket.tsx");
  assert.match(spot, /const steps = useStartShown\(access\);/);
  assert.match(spot, /else if \(steps\) body = <StartSteps step=\{steps\}>/);
  assert.doesNotMatch(spot, /panel\.unfunded/);
  // A phone's Long and Short open the ticket sheet: the desk's Trade block, whose ticket is this panel.
  assert.match(read("components/phone/sheets.tsx"), /const TradeSheet = dynamic\(\(\) => blocks\(\)\.then\(\(m\) => m\.TradeBlock\)/);
  assert.match(read("components/blocks/Blocks.tsx"), /<TradeDoor facts=\{<TicketFacts \/>\} \/>/);
  assert.match(read("components/trading/door.tsx"), /export const TradeDoor = [^\n]*import\('\.\/TradePanel'\)/);
});

test("a partner link's ask: a line under «Connect» while the steps stand, quiet beside «Deposit»; the card otherwise", () => {
  const card = read("components/trading/PartnerJoin.tsx");
  assert.match(card, /if \(!asked \|\| !address \|\| inSteps\) return null;/, "no card while a list holds the ask");
  assert.match(card, /useLayoutEffect\(\(\) => \{\n\s+useAsk\.setState\(\(st\) => \(\{ lists: st\.lists \+ 1 \}\)\);\n\s+return \(\) => useAsk\.setState\(\(st\) => \(\{ lists: st\.lists - 1 \}\)\);/, "counted before the screen is drawn");
  assert.match(card, /<JoinAsk quiet \/>/, "the same words and signature in the line");
  assert.match(card, /className=\{quiet \? s\.second : s\.main\}/, "in the list the orange button is the money step's");
  assert.match(read("components/trading/StartSteps.tsx"), /\{id === 'connect' && <PartnerStep \/>\}/);
  assert.match(read("components/trading/connect.module.css"), /\.joinRow \{/);
});

/**
 * The landing's four steps (`landing.start.<step>.title`) and its step-2 line (`landing.start.fund.line`), word
 * for word as the landing says them in each language. The ticket says the same: one way to a first trade, one set of
 * names, from the first screen to the ticket.
 */
const LANDING_STEPS = {
  en: ["Connect", "Add money", "Turn on trading", "Trade"],
  uk: ["Підключіть", "Поповніть рахунок", "Увімкніть торгівлю", "Торгуйте"],
  es: ["Conecta", "Añade dinero", "Activa el trading", "Opera"],
  tr: ["Bağlayın", "Para ekleyin", "Alım satımı etkinleştirin", "İşlem yapın"],
  ru: ["Подключите", "Пополните счёт", "Включите торговлю", "Торгуйте"],
  zh: ["连接钱包", "充值", "开启交易", "交易"],
  ko: ["연결", "입금", "거래 켜기", "거래"],
  pt: ["Conecte", "Adicione dinheiro", "Ative o trading", "Opere"],
  vi: ["Kết nối", "Nạp tiền", "Bật giao dịch", "Giao dịch"],
  ja: ["接続", "入金", "取引を有効化", "取引"],
  id: ["Hubungkan", "Tambah dana", "Aktifkan trading", "Mulai trading"],
  fr: ["Connecter", "Ajouter des fonds", "Activer le trading", "Trader"],
};
const LANDING_FUND_LINE = {
  en: "From any network, in about a minute. It stays in your own Hyperliquid account.",
  uk: "З будь-якої мережі, приблизно за хвилину. Гроші лишаються на вашому власному рахунку Hyperliquid.",
  es: "Desde cualquier red, en un minuto aproximadamente. El dinero queda en tu propia cuenta de Hyperliquid.",
  tr: "Herhangi bir ağdan, yaklaşık bir dakikada. Para kendi Hyperliquid hesabınızda kalır.",
  ru: "Из любой сети, примерно за минуту. Деньги остаются на вашем собственном счёте Hyperliquid.",
  zh: "从任意网络充值，约一分钟到账。资金留在您自己的 Hyperliquid 账户里。",
  ko: "어느 네트워크에서든 1분 정도면 돼요. 돈은 내 Hyperliquid 계정에 그대로 있어요.",
  pt: "De qualquer rede, em cerca de um minuto. O dinheiro fica na sua própria conta da Hyperliquid.",
  vi: "Từ bất kỳ mạng nào, mất khoảng một phút. Tiền vẫn nằm trong chính tài khoản Hyperliquid của bạn.",
  ja: "どのネットワークからでも、1分ほどで入金できます。資金はあなた自身のHyperliquidアカウントに置かれます。",
  id: "Dari jaringan mana pun, sekitar satu menit. Dana tetap berada di akun Hyperliquid milik Anda sendiri.",
  fr: "Depuis n’importe quel réseau, en une minute environ. Les fonds restent sur votre propre compte Hyperliquid.",
};
const STEP_IDS = ["connect", "fund", "enable", "trade"];

test("the ticket's four steps are the landing's four, word for word, in all twelve languages — and so is the docs' sentence", () => {
  assert.deepEqual(Object.keys(LANDING_STEPS).sort(), [...LIVE_LOCALES].sort(), "a row for every live language");
  for (const locale of LIVE_LOCALES) {
    const t = translator(locale, DICTIONARIES[locale], "trade");
    const names = LANDING_STEPS[locale];
    assert.deepEqual(STEP_IDS.map((id) => t(`panel.steps.${id}`)), names, `${locale}: the ticket's steps`);
    // «From any network» only where a way in takes it (`anyNetwork`): there the line is the landing's step-2 line.
    assert.equal(t("panel.unfunded", { any: "yes" }), LANDING_FUND_LINE[locale], `${locale}: the money step's line`);
    // Where this tree's landing already names a step, it names it the same (the money step may come later).
    const start = DICTIONARIES[locale].landing.start;
    STEP_IDS.forEach((id, i) => {
      if (start[id]?.title !== undefined) assert.equal(start[id].title, names[i], `${locale}: landing.start.${id}.title`);
    });
    if (start.fund?.line !== undefined) assert.equal(start.fund.line, LANDING_FUND_LINE[locale], `${locale}: landing.start.fund.line`);
    // /docs/start, «Deposit»: the sentence that names the four steps names them in the ticket's words.
    const docs = read(`lib/docs/content/${locale}.ts`).split("\n").filter((line) => line.includes("/docs/account#deposit") && names.every((name) => line.includes(`**${name}**`)));
    assert.equal(docs.length, 1, `${locale}: the docs name the four steps as the ticket does`);
  }
});

test("words: four short steps and the money step's plain line in every language — the jargon gone, no promise, no fee", () => {
  const en = translator("en", DICTIONARIES.en, "trade");
  assert.deepEqual(["connect", "fund", "enable", "trade"].map((id) => en(`panel.steps.${id}`)), ["Connect", "Add money", "Turn on trading", "Trade"]);
  assert.equal(en("panel.unfunded", { any: "yes" }), "From any network, in about a minute. It stays in your own Hyperliquid account.");
  assert.equal(en("panel.unfunded", { any: "no" }), "It goes to your own Hyperliquid account and stays there.");
  for (const locale of LIVE_LOCALES) {
    const t = translator(locale, DICTIONARIES[locale], "trade");
    for (const id of ["label", "done", "connect", "fund", "enable", "trade"]) assert.ok(t(`panel.steps.${id}`).trim(), `${locale}: panel.steps.${id}`);
    const step = t("panel.steps.step", { n: 2, total: 4 });
    assert.ok(step.includes("2") && step.includes("4"), `${locale}: «${step}»`);
    const any = t("panel.unfunded", { any: "yes" });
    const plain = t("panel.unfunded", { any: "no" });
    assert.notEqual(any, plain, `${locale}: «any network» only where a way takes it`);
    for (const line of [any, plain]) {
      assert.match(line, /Hyperliquid/, `${locale}: where the money goes: «${line}»`);
      assert.ok(line.length <= 110, `${locale}: three lines at most on a phone: «${line}»`);
      assert.doesNotMatch(line, /approv|схвал|одобр|%|\$|fee|free|profit|guarant/i, `${locale}: no jargon, number or promise: «${line}»`);
    }
  }
});
