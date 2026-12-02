import assert from "node:assert/strict";
import test from "node:test";

import { messagesOf } from "../../i18n/messages/index.ts";
import { chapterOf } from "../docs/content/index.ts";
import { translator } from "../../i18n/t.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { modeShort, modeView, readModeOf } from "./mode.ts";

const STANDARD = { kind: "standard", name: "default" };
const UNIFIED = { kind: "unified", name: "unifiedAccount" };
const PORTFOLIO = { kind: "portfolio", name: "portfolioMargin" };
const OTHER = { kind: "other", name: "dexAbstraction" };

test("a unified account: its name, one sentence of where the margin is, its facts, and what the other two would change", () => {
  const v = modeView(UNIFIED);
  assert.equal(v.name, "Unified account");
  assert.match(v.means, /^One balance per token, in spot/);
  assert.deepEqual(v.rows.map((r) => [r.key, r.value]), [
    ["venues", "Venues and predictions in USDC share the one USDC balance; one in another token uses that token."],
    ["actions", "Up to 50,000"],
  ], "no row of liquidation: Hyperliquid's docs leave it unsaid for a unified account");
  assert.deepEqual(v.others, [
    { kind: "standard", name: "Standard", lines: ["Each perp venue keeps its own balance, apart from spot.", "Cross positions on a venue share its balance and are liquidated together; an isolated position stands on its own margin.", "No daily cap on actions."] },
    { kind: "portfolio", name: "Portfolio margin", lines: ["Spot and perps are margined as one portfolio.", "Tokens such as HYPE and BTC count toward margin, at part of their value.", "Past a 95% margin ratio, the account can be liquidated, part by part."] },
  ]);
});

test("a standard account and a portfolio-margin one: each its own facts", () => {
  const s = modeView(STANDARD);
  assert.equal(s.name, "Standard");
  assert.deepEqual(s.rows.map((r) => r.value), ["Each HIP-3 venue keeps its own balance; predictions are bought from spot.", "Cross positions on a venue share its balance and are liquidated together; an isolated position stands on its own margin.", "No daily cap"]);
  assert.deepEqual(s.others.map((o) => o.kind), ["unified", "portfolio"]);
  assert.deepEqual(s.others[0].lines, ["One balance per token, in spot, for every venue in that token.", "Up to 50,000 actions a day."]);
  const p = modeView(PORTFOLIO);
  assert.equal(p.name, "Portfolio margin");
  assert.deepEqual(p.rows.map((r) => [r.key, r.value]), [
    ["venues", "Venues and predictions in USDC share the one USDC balance; one in another token uses that token."],
    ["liquidation", "Part by part, past a 95% margin ratio"],
    ["actions", "Up to 50,000"],
    ["limits", "When Hyperliquid’s caps are hit, the account falls back to margining without portfolio margin."],
  ]);
  assert.ok(!s.rows.some((r) => r.key === "limits") && !modeView(UNIFIED).rows.some((r) => r.key === "limits"), "the limits row is portfolio margin's alone");
  assert.deepEqual(p.others.find((o) => o.kind === "unified").lines, ["One balance per token, in spot, for every venue in that token.", "Only a venue’s own token counts toward its margin."]);
});

test("standard never reads as positions liquidated one by one: a venue's cross positions go together, in every language's facts", () => {
  const lines = [...modeView(STANDARD).rows.map((r) => r.value), ...modeView(UNIFIED).others.flatMap((o) => o.lines), ...modeView(PORTFOLIO).others.flatMap((o) => o.lines)];
  assert.ok(lines.every((line) => !/each position (is liquidated )?at its own price/i.test(line)), "no «each position at its own price»");
  assert.ok(lines.filter((line) => line === "Cross positions on a venue share its balance and are liquidated together; an isolated position stands on its own margin.").length === 3);
  assert.ok(lines.every((line) => !/no limit/i.test(line)), "«no daily cap», never «no limit»: an address's limits on requests hold for every account");
});

test("portfolio margin's limits name no account value, in any language; the docs' standard says the card's «no daily cap»", () => {
  for (const locale of LIVE_LOCALES) {
    const words = messagesOf(locale).mode;
    const lang = { t: translator(locale, messagesOf(locale), "mode"), locale };
    const limits = modeView(PORTFOLIO, lang).rows.find((r) => r.key === "limits");
    assert.ok(limits && !/\d|\$/.test(limits.value), `${locale}: «${limits?.value}» names no figure`);
    const blocks = chapterOf(locale, "portfolio").chapter.blocks;
    const at = blocks.findIndex((b) => b.id === "modes");
    const end = blocks.findIndex((b, i) => i > at && "h2" in b);
    const part = JSON.stringify(blocks.slice(at, end < 0 ? undefined : end));
    assert.ok(at >= 0 && part.includes(words.change.actions.none), `${locale}: the docs say «${words.change.actions.none}»`);
    assert.ok(!/no limit on actions/i.test(part), `${locale}: never «no limit on actions»`);
  }
});

/* What the docs and the card once said and Hyperliquid does not: a standard account's every position with a liquidation
 * price of its own (a venue's cross positions are liquidated together), and a portfolio-margin account liquidated whole
 * past its ratio (it becomes open to liquidation, and Hyperliquid liquidates it part by part). */
const UNTRUE = {
  en: [/own liquidation price/i, /whole account/i],
  uk: [/своя ціна ліквідації/i, /(весь|увесь) рахунок/i],
  ru: [/своя цена ликвидации/i, /весь сч[её]т/i],
  es: [/propio precio de liquidación/i, /toda la cuenta/i],
  fr: [/propre prix de liquidation/i, /tout le compte/i],
  pt: [/próprio preço de liquidação/i, /conta inteira|toda a conta/i],
  tr: [/kendi likidasyon fiyatı/i, /tüm hesap/i],
  id: [/harga likuidasinya sendiri/i, /seluruh akun/i],
  vi: [/giá thanh lý riêng/i, /toàn bộ tài khoản/i],
  zh: [/各自的强平价格/, /整个账户/],
  ja: [/ポジションごとに清算価格/, /口座全体/],
  ko: [/포지션마다 청산가/, /계정 전체/],
};

test("the docs say the card's liquidation in both modes, in every language: a venue's cross positions together, portfolio margin part by part", () => {
  assert.deepEqual(Object.keys(UNTRUE).sort(), [...LIVE_LOCALES].sort(), "every language of the site");
  for (const locale of LIVE_LOCALES) {
    const words = messagesOf(locale).mode;
    const lang = { t: translator(locale, messagesOf(locale), "mode"), locale };
    const [ownPrice, whole] = UNTRUE[locale];
    const blocks = chapterOf(locale, "portfolio").chapter.blocks;
    const at = blocks.findIndex((b) => b.id === "modes");
    const end = blocks.findIndex((b, i) => i > at && "h2" in b);
    const items = JSON.stringify(blocks.slice(at, end < 0 ? undefined : end));
    const bullets = blocks.slice(at, end < 0 ? undefined : end).flatMap((b) => b.body ?? []).flatMap((b) => b.ul ?? []);
    const standard = bullets.find((b) => b.includes(words.change.actions.none));
    const portfolio = bullets.find((b) => b.includes("{pmLiquidation}"));
    assert.ok(at >= 0 && standard && portfolio, `${locale}: the docs' bullets on standard and portfolio margin`);

    // Standard: the card's own sentence, word for word, and nothing of a price per position.
    assert.equal(modeView(STANDARD, lang).rows.find((r) => r.key === "liquidation").value, words.change.liquidation.venue, `${locale}: the card's row is its «how the modes differ» line`);
    assert.ok(standard.includes(words.change.liquidation.venue), `${locale}: the docs' standard says «${words.change.liquidation.venue}»; it says «${standard}»`);
    assert.doesNotMatch(items, ownPrice, `${locale}: no liquidation price of each position's own`);

    // Portfolio margin: the card's sentence with the docs' figure in place of the card's, and never the whole account.
    const sentence = words.change.liquidation.account.replace("{ratio}", "{pmLiquidation}");
    assert.ok(portfolio.includes(sentence), `${locale}: the docs' portfolio margin says «${sentence}»; it says «${portfolio}»`);
    const view = modeView(PORTFOLIO, lang).rows.find((r) => r.key === "liquidation").value;
    const line = modeView(STANDARD, lang).others.find((o) => o.kind === "portfolio").lines.find((l) => /95/.test(l));
    assert.ok(line, `${locale}: the portfolio-margin line names its ratio`);
    for (const text of [portfolio, view, line]) assert.doesNotMatch(text, whole, `${locale}: «${text}» — the account becomes open to liquidation, it is not liquidated whole`);
  }
  // English, said plainly: open to liquidation past the ratio, and part by part.
  assert.match(modeView(PORTFOLIO).rows.find((r) => r.key === "liquidation").value, /^Part by part, past a 95% margin ratio$/);
  assert.match(modeView(STANDARD).others.find((o) => o.kind === "portfolio").lines[2], /^Past a 95% margin ratio, the account can be liquidated, part by part\.$/);
});

test("a mode RXN does not describe: its own name, no facts of its own, the three Hyperliquid modes beside it", () => {
  const v = modeView(OTHER);
  assert.equal(v.name, "dexAbstraction");
  assert.equal(v.means, "Hyperliquid calls this mode “dexAbstraction”. RXN counts its margin as a standard account’s, venue by venue.");
  assert.deepEqual(v.rows, []);
  assert.deepEqual(v.others.map((o) => o.kind), ["standard", "unified", "portfolio"]);
  assert.deepEqual(v.others[0].lines, [modeView(STANDARD).means], "nothing changes against standard: its sentence instead");
  assert.deepEqual(modeShort(UNIFIED), { name: "Unified account", means: modeView(UNIFIED).means });
});

test("no advice and no promise, in any language: the words only say what is", () => {
  const advice = /\b(switch|should|recommend|better|best|profit|earn|free up|no fee)\b/i;
  for (const mode of [STANDARD, UNIFIED, PORTFOLIO, OTHER]) {
    const v = modeView(mode);
    for (const text of [v.means, ...v.rows.map((r) => r.value), ...v.others.flatMap((o) => o.lines)]) assert.doesNotMatch(text, advice, text);
  }
  for (const locale of LIVE_LOCALES) {
    const lang = { t: translator(locale, messagesOf(locale), "mode"), locale };
    for (const mode of [STANDARD, UNIFIED, PORTFOLIO, OTHER]) {
      const v = modeView(mode, lang);
      for (const text of [v.name, v.means, ...v.rows.flatMap((r) => [r.label, r.value]), ...v.others.flatMap((o) => [o.name, ...o.lines])]) assert.ok(text && !text.startsWith("mode."), `${locale}: ${text}`);
      assert.ok(v.rows.every((r) => !/\{|\}/.test(r.value)), `${locale}: every value filled`);
    }
  }
});

test("the ticket's read: once a minute an address, anew when asked; an answer that is not a word says nothing", async () => {
  let asked = 0;
  const answer = (body) => async () => {
    asked += 1;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const user = "0x00000000000000000000000000000000000000a1";
  assert.deepEqual(await readModeOf(user, false, answer("portfolioMargin"), 1_000), PORTFOLIO);
  assert.deepEqual(await readModeOf(user, false, answer("unifiedAccount"), 30_000), PORTFOLIO, "within the minute: kept");
  assert.equal(asked, 1);
  assert.deepEqual(await readModeOf(user, true, answer("unifiedAccount"), 31_000), UNIFIED, "the store's mode changed: read anew");
  assert.deepEqual(await readModeOf(user, false, answer("default"), 92_000), STANDARD, "a minute on: read again");
  const silent = "0x00000000000000000000000000000000000000a2";
  await assert.rejects(readModeOf(silent, false, answer(null), 1_000), /mode/);
  await assert.rejects(readModeOf(silent, false, async () => new Response("{}", { status: 500 }), 2_000), /500/);
  assert.deepEqual(await readModeOf(silent, false, answer("disabled"), 3_000), { kind: "standard", name: "disabled" }, "a failed read is not kept");
});
