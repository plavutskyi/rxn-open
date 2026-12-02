import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LOCALES } from "../../i18n/config.ts";
import { messagesOf } from "../../i18n/messages/index.ts";
import { translator } from "../../i18n/t.ts";
import { parseMarkets } from "../../engine/info.ts";
import { HYPERLIQUID_BASE_TAKER_RATE, MIN_ORDER_USD } from "../../engine/market.ts";
import { minimumMoney, MONEY_SHARES, moneyIn, moneyOfShare, orderOfMoney, orderOfShare } from "../../engine/ticket-money.ts";
import { dollars } from "./form.ts";
import { amountNow, amountText, AMOUNT_UNITS, REDUCE_UNITS, shareAmountText, SWITCHES_DEFAULT, unitOnReduce, unitsFor } from "./form-switches.ts";
import { openRateOn, quoteOrder } from "./tools/quote.ts";

/**
 * The ticket's amount as the person's own money: the field is the money, the line under it in the same frame the
 * position it opens and its coins; the unit's menu says the same order in the position's size or in coins; 25 · 50 · 75 ·
 * 100 % are shares of the free dollars as that money; the button says both figures. One ticket on the desk and in the
 * phone's sheet, so the rule is one; every figure is the engine's.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const TICKET = read("components/trading/ticket2/Ticket2.tsx");
const PARTS = read("components/trading/ticket2/parts.tsx");
const CSS = read("components/trading/ticket2/ticket2.module.css");

/** BTC as the recorded stand has it: $58,340, five decimals of lot, 40× at most, the main market's fee to open. */
const BTC = { leverage: 10, price: 58_340, szDecimals: 5, openRate: 0.00055, maxLeverage: 40 };
const en = translator("en", messagesOf("en"), "trade");

/** The button and the line under the amount as the ticket puts them together, from the engine's order: one figure (at 1×) is the order's own value, after the lot. */
function said(t, unit, text, at, side = "long") {
  const order = amountNow({ unit, amount: text }, at);
  const money = unit === "money" ? Number(text) : moneyIn("money", order, at);
  const usd = order.leverage > 1 ? t("ticket2.goMoney", { money: dollars(money), position: dollars(order.valueUsd) }) : dollars(unit === "money" ? order.valueUsd : money);
  return { order, go: t("ticket2.go", { side, coin: "BTC", usd }), line: `${t("ticket2.makes.position", { lev: String(order.leverage) })} ${dollars(order.valueUsd)} · ${order.coins} BTC` };
}

test("one ticket on the desk and in the phone's sheet: the amount is drawn in one place", () => {
  assert.match(read("components/phone/sheets.tsx"), /const TradeSheet = dynamic\(\(\) => blocks\(\)\.then\(\(m\) => m\.TradeBlock\)/, "the phone's Long opens the desk's own ticket block");
  assert.match(read("components/blocks/Blocks.tsx"), /<Trade2Door facts=\{<TicketFacts \/>\} \/>/);
  assert.match(read("components/trading/Trade2Panel.tsx"), /<Ticket2 coin=\{coin\}/);
  assert.match(TICKET, /<AmountBlock /);
  assert.doesNotMatch(TICKET, /#b|VARIANT|variantHash/, "the trial «as on Bybit» variant is gone");
});

test("the ticket counts nothing of the money itself: the engine says the order, the share, the least and the unit", () => {
  for (const name of ["amountNow(switches, sizing)", "shareAmountText(pct, switches.unit, free, sizing", "minimumMoney(sizing)", "moneyIn(unit, amount, sizing)"]) assert.ok(TICKET.includes(name), name);
  assert.doesNotMatch(TICKET, /orderOfShare|moneyOfShare|shareOfPosition/, "the share's figure is one function, the same for a press and a new leverage");
  assert.match(TICKET, /maxLeverage: market\.maxLeverage, margin: marginOf\(form, market, heldTerms\(account, coin\)\), isolatedOnly: market\.isolatedOnly/, "the market's ceiling and margin mode go to the engine");
  assert.match(PARTS, /MONEY_SHARES\.map/);
  assert.doesNotMatch(PARTS, /SHARE_STEPS/, "the spot page keeps its own shares; the perp ticket has the engine's 25 · 50 · 75 · 100");
  assert.deepEqual([...MONEY_SHARES], [25, 50, 75, 100]);
  assert.deepEqual([...AMOUNT_UNITS], ["money", "usd", "coin"]);
  assert.equal(SWITCHES_DEFAULT.unit, "money", "the person's own money by default");
  /* The unit picked is kept on this device behind try/catch; the menu lists the three with what each is. */
  assert.match(read("lib/trading/form-switches-store.ts"), /try \{\s+storage\(\)\?\.setItem\(UNIT_KEY, unit\);\s+\} catch/);
  assert.match(TICKET, /rememberUnit\(unit\)/);
  assert.match(PARTS, /data-testid=\{`t2-unit-\$\{id\}`\}/);
  assert.match(PARTS, /data-testid="t2-position"/);
  /* Escape that closes the unit's list (or «More») is taken: the phone's sheet around the ticket stays open. */
  assert.equal(PARTS.match(/if \(event\.key !== 'Escape' \|\| event\.defaultPrevented\) return;\s+event\.preventDefault\(\);/g)?.length, 2);
});

test("$100 at 10× on BTC: the field is $100, under it the position and the coins, the button says both", () => {
  const { order, go, line } = said(en, "money", "100", BTC);
  assert.equal(order.coins, 0.01714);
  assert.equal(go, `Long BTC · $100.00 (position ${dollars(order.valueUsd)})`);
  assert.equal(line, `10× → position ${dollars(order.valueUsd)} · 0.01714 BTC`);
  assert.ok(order.valueUsd > 999 && order.valueUsd <= 1_000, "the position is $1,000 less what the lot cuts");
  /* Short says the same figures; at 1× the money is the position, said once; at 20× twice the position of 10×. */
  assert.equal(said(en, "money", "100", BTC, "short").go, `Short BTC · $100.00 (position ${dollars(order.valueUsd)})`);
  const one = said(en, "money", "100", { ...BTC, leverage: 1 });
  assert.equal(one.go, "Long BTC · $99.76", "at 1× one figure: the order's own value after the lot, as the line under the field says");
  assert.equal(one.order.coins, 0.00171);
  const twenty = said(en, "money", "100", { ...BTC, leverage: 20 });
  assert.equal(twenty.order.coins, 0.03428);
  assert.match(twenty.line, /^20× → position \$1,999\.\d\d · 0\.03428 BTC$/);
});

test("the unit changed says the same order: the trade stays, the figure in the field is counted again", () => {
  const order = amountNow({ unit: "money", amount: "100" }, BTC);
  const asSize = amountText(moneyIn("usd", order, BTC), "usd");
  const asCoins = amountText(moneyIn("coin", order, BTC), "coin");
  assert.equal(asCoins, "0.01714");
  assert.equal(amountNow({ unit: "usd", amount: asSize }, BTC).coins, order.coins);
  assert.equal(amountNow({ unit: "coin", amount: asCoins }, BTC).coins, order.coins);
  assert.equal(amountNow({ unit: "money", amount: amountText(moneyIn("money", amountNow({ unit: "coin", amount: asCoins }, BTC), BTC), "money") }, BTC).coins, order.coins, "and back to money");
  /* A lot worth less than a cent of the money — a whole coin at $0.10, at 40× — keeps its decimals: 4,001 coins stay 4,001. */
  const DOGE = { leverage: 40, price: 0.1, szDecimals: 0, openRate: 0.00055, maxLeverage: 40 };
  for (const coins of [4_000, 4_001, 4_003, 123_457]) {
    const odd = amountNow({ unit: "coin", amount: String(coins) }, DOGE);
    for (const unit of AMOUNT_UNITS) assert.equal(amountNow({ unit, amount: amountText(moneyIn(unit, odd, DOGE), unit) }, DOGE).coins, coins, `${coins} as ${unit}`);
  }
  assert.equal(amountText(moneyIn("money", amountNow({ unit: "coin", amount: "4001" }, DOGE), DOGE), "money"), "10.0025");
});

test("25 · 50 · 75 · 100 % are shares of the free dollars as the person's money, not of the position", () => {
  /* $1,000 free at 10×: 25 % is $250 of money — a $2,500 position — never $25 of money for $250 of position. */
  assert.equal(amountText(moneyOfShare(25, 1_000, BTC), "money"), "250");
  assert.equal(amountText(moneyOfShare(75, 1_000, BTC), "money"), "750");
  const quarter = orderOfShare(25, 1_000, BTC);
  assert.ok(quarter.valueUsd > 2_490 && quarter.valueUsd <= 2_500, `${quarter.valueUsd}`);
  /* The colleague's $17.54 at 10×: 100 % keeps the fee inside — about $17.36 of money, about $173 of position. */
  const all = orderOfShare(100, 17.54, BTC);
  assert.ok(all.margin + all.fee <= 17.54);
  assert.ok(all.valueUsd > 172 && all.valueUsd < 174);
});

test("under $10 of position the ticket says how much of the person's own money opens Hyperliquid's least order", () => {
  const { order } = said(en, "money", "0.5", BTC);
  assert.equal(order.belowMinimum, true);
  const least = minimumMoney(BTC);
  assert.match(TICKET, /problem === 'BELOW_MINIMUM' && minimumWords \? minimumWords/);
  assert.equal(en("ticket2.minimum", { min: dollars(MIN_ORDER_USD), lev: "10", money: dollars(least) }), `The least position on Hyperliquid is $10.00: at 10×, put in at least ${dollars(least)}`);
  const uk = translator("uk", messagesOf("uk"), "trade");
  assert.equal(uk("ticket2.minimum", { min: "$10.00", lev: "1", money: "$10.01" }), "Найменша позиція на Hyperliquid — $10.00: при 1× вкладіть щонайменше $10.01");
});

test("every language says the money, the position and the least: the same parts, none left in English", () => {
  const english = messagesOf("en").trade.ticket2;
  for (const locale of LOCALES) {
    const words = messagesOf(locale).trade.ticket2;
    for (const unit of AMOUNT_UNITS) {
      assert.ok(words.amountLabel[unit] && words.unitPick[unit] && words.unitAbout[unit] && words.unitWord[unit], `${locale} ${unit}`);
    }
    assert.equal(words.amount, undefined, `${locale}: the old «Amount per trade» is gone`);
    assert.equal(words.unitWord.percent, undefined, `${locale}: no percent unit`);
    for (const [key, parts] of [
      ["goMoney", ["{money}", "{position}"]],
      ["minimum", ["{min}", "{lev}", "{money}"]],
    ])
      for (const part of parts) assert.ok(words[key].includes(part), `${locale} ${key} ${part}`);
    assert.ok(words.makes.position.includes("{lev}") && words.makes.money.includes("{lev}"), locale);
    if (locale !== "en") assert.notEqual(words.amountLabel.money, english.amountLabel.money, `${locale}: «Your money» in its own words`);
    const t = translator(locale, messagesOf(locale), "trade");
    const go = t("ticket2.go", { side: "long", coin: "BTC", usd: t("ticket2.goMoney", { money: "$100.00", position: "$999.73" }) });
    assert.ok(go.includes("$100.00") && go.includes("$999.73"), `${locale}: ${go}`);
  }
});

/* The habit of a figure once typed as the position, the fee before the account's rate is read, a share at a new leverage,
   the least at the mark, the one figure at 1×, a position above a lowered ceiling, reduce-only in the position's size. */

test("the habit: the amount is the person's own money — said behind an «i» beside its label, never a box over the field", () => {
  /* While the field is the person's money and the order may open: the «i» stands by the label, nothing above the field. */
  assert.match(TICKET, /const moneyAbout = switches\.unit === 'money' && !reduceOnly \? t\('ticket2\.moneyTip\.text'\) : null;/);
  assert.match(TICKET, /<AmountBlock about=\{moneyAbout\} /);
  assert.doesNotMatch(TICKET, /MoneyTip|tipShown|moneyTipSeen/, "no box that pops in after the first paint");
  assert.doesNotMatch(PARTS, /export function MoneyTip/);
  /* The «i» says it is an explanation, not a second name of the field. */
  assert.match(PARTS, /\{about && \(\s+<Info label=\{t\('ticket2\.moneyTip\.label'\)\}>/);
  /* Every way an order goes from the ticket tells the person's rules: market and limit, Passive, chase, scale, TWAP. */
  assert.match(TICKET, /const wentOut = \(ok: boolean\) => \{\s+planSent\(coin, side, ok\);\s+\};/);
  assert.doesNotMatch(TICKET.slice(TICKET.indexOf("const afterPress")), /planSent\(coin, side,/, "no way past it");
  assert.equal(TICKET.match(/wentOut\(/g).length, 6, "the market or limit fill, the Passive refusal, the chase, the scale, both TWAPs");
  /* The label and its «i» never push the free money off the row. */
  assert.match(CSS, /\.labelWith \{[^}]*min-width: 0;/);
});

test("the tip in every language: short, with the «i»'s own name — none left in English, no word of a box that is gone", () => {
  const english = messagesOf("en").trade.ticket2.moneyTip;
  assert.deepEqual(english, { text: "the amount is your own money. Position = amount × leverage", label: "What this amount means" });
  for (const locale of LOCALES) {
    const tip = messagesOf(locale).trade.ticket2.moneyTip;
    const field = messagesOf(locale).trade.ticket2.amountLabel.money;
    assert.deepEqual(Object.keys(tip).sort(), ["label", "text"], `${locale}: no «New:», no «Hide this tip»`);
    assert.ok(tip.text.includes("×") && tip.text.includes("="), `${locale}: position = amount × leverage`);
    assert.ok(tip.text.length <= 90, `${locale}: short — ${tip.text}`);
    assert.notEqual(tip.label, field, `${locale}: the «i» is named as an explanation, not as the field`);
    if (locale !== "en") for (const key of ["text", "label"]) assert.notEqual(tip[key], english[key], `${locale} ${key}`);
    assert.ok(messagesOf(locale).trade.ticket2.makes.reduce, `${locale}: what a reduce-only order closes`);
  }
  const uk = messagesOf("uk").trade.ticket2.moneyTip;
  assert.equal(uk.text, "сума — це ваші власні гроші. Позиція = сума × плече");
  assert.equal(uk.label, "Що означає ця сума");
});

test("before the account's rate is read, a share keeps room for Hyperliquid's base taker fee — as the quote counts it", () => {
  const [btc] = parseMarkets([{ universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: "58340", midPx: "58340", oraclePx: "58340", funding: "0", openInterest: "1", prevDayPx: "1", dayNtlVlm: "1" }]]);
  const unread = { taker: null, maker: null, builderRides: true };
  /* The base taker rate and RXN's 0.02 % on a market order: 0.065 %, never the least room alone. */
  assert.equal(openRateOn(unread, btc), HYPERLIQUID_BASE_TAKER_RATE + 0.0002);
  assert.equal(openRateOn({ ...unread, builderRides: false }, btc), HYPERLIQUID_BASE_TAKER_RATE);
  assert.equal(openRateOn({ taker: 0.0004, maker: 0.0001, builderRides: true }, btc), 0.0004 + 0.0002, "the person's own once read");
  /* The same rate the quote of a market order counts, Hyperliquid's and RXN's. */
  const quote = quoteOrder({ request: { coin: "BTC", side: "long", type: "market", size: { coins: 0.01 }, leverage: 10, margin: "isolated" }, market: btc, account: null, rates: unread, book: null });
  assert.equal(openRateOn(unread, btc), quote.ticket.hyperliquidRate + quote.ticket.ryntraRate);
  /* A HIP-3 market's dearer fee rides in it too. */
  const hip3 = { ...btc, coin: "xyz:TSLA", growth: false, feeScale: 1 };
  assert.equal(openRateOn(unread, hip3), HYPERLIQUID_BASE_TAKER_RATE * 2 + 0.0002);
  assert.match(TICKET, /const openRate = market \? openRateOn\(rates, market\) : null;/, "no rate not read is a zero fee");
  /* 100 % with the base fee kept inside never asks more than is free once the fee is counted. */
  const at = { ...BTC, openRate: openRateOn(unread, btc) };
  const all = orderOfShare(100, 17.54, at);
  assert.ok(all.margin + all.valueUsd * openRateOn(unread, btc) <= 17.54 + 1e-9);
});

test("a share lit stays the share it says: 100 % at 10×, then 40× — counted again at the new leverage", () => {
  const ten = shareAmountText(100, "money", 1_000, BTC);
  const forty = shareAmountText(100, "money", 1_000, { ...BTC, leverage: 40 });
  assert.equal(ten, amountText(moneyOfShare(100, 1_000, BTC), "money"));
  assert.notEqual(forty, ten, "40× keeps more room for the fee of a larger position");
  const at40 = orderOfMoney("money", Number(forty), { ...BTC, leverage: 40 });
  assert.ok(at40.margin + at40.fee <= 1_000, "at 40× 100 % still never asks more than is free");
  /* In the position's size the figure grows with the leverage: 25 % of $1,000 is $2,500 at 10×, $5,000 at 20×. */
  assert.equal(shareAmountText(25, "money", 1_000, BTC), "250");
  assert.equal(shareAmountText(25, "money", 1_000, { ...BTC, leverage: 20 }), "250", "the money is the same share");
  assert.ok(Number(shareAmountText(25, "usd", 1_000, { ...BTC, leverage: 20 })) > 1.99 * Number(shareAmountText(25, "usd", 1_000, BTC)));
  /* A reduce-only share is of the position against the side, whatever the leverage; nothing held, nothing said. */
  assert.equal(shareAmountText(50, "coin", 1_000, BTC, { position: -0.02 }), "0.01");
  assert.equal(shareAmountText(50, "coin", 1_000, BTC, { position: null }), "");
  assert.equal(shareAmountText(25, "money", null, BTC), "", "no balance read");
  /* The ticket counts the share lit again when the leverage moves, from wherever it moved — and lets go of one it cannot say. */
  assert.match(TICKET, /const leveraged = useRef\(lev\);/);
  assert.match(TICKET, /if \(leveraged\.current === lev\) return;[\s\S]{0,900}setSwitches\(text \? \{ amount: text, share: now\.share \} : \{ share: null \}\);\s+\/\/ eslint-disable-next-line react-hooks\/exhaustive-deps\s+\}, \[lev\]\);/);
});

test("the least money is weighed at the lower of the middle and the mark: the quote never finds it a cent short", () => {
  /* A coin at $2.50 on the book with its mark a tenth of a percent under: $10.00 at the middle is $9.99 at the mark. */
  const [low] = parseMarkets([{ universe: [{ name: "LOW", szDecimals: 1, maxLeverage: 20 }] }, [{ markPx: "2.4975", midPx: "2.5", oraclePx: "2.4975", funding: "0", openInterest: "1", prevDayPx: "1", dayNtlVlm: "1" }]]);
  const at = { leverage: 10, price: low.mid, mark: low.mark, szDecimals: low.szDecimals, openRate: 0.00065, maxLeverage: low.maxLeverage };
  const rates = { taker: 0.00045, maker: 0.00015, builderRides: true };
  const quoted = (money) => quoteOrder({ request: { coin: "LOW", side: "long", type: "market", size: { coins: orderOfMoney("money", money, at).coins }, leverage: 10, margin: "isolated" }, market: low, account: null, rates, book: null });
  const least = minimumMoney(at);
  assert.equal(least, 1.03);
  assert.notEqual(quoted(least).problem, "BELOW_MINIMUM", "what the ticket says to put in, the quote takes");
  assert.equal(quoted(least - 0.01).problem, "BELOW_MINIMUM", "a cent less, it does not");
  assert.equal(quoted(1).problem, "BELOW_MINIMUM", "the middle alone would have said $1.00 — short at the mark");
  assert.equal(orderOfMoney("money", 1, at).belowMinimum, true, "and the line under the field says so in amber");
  assert.match(TICKET, /mark: market\.mark,/, "the ticket hands the engine the mark");
});

test("at 1× the button says the order's own figure after the lot: $12 typed on BTC goes as what the lot allows", () => {
  const one = { ...BTC, leverage: 1 };
  const { order, go } = said(en, "money", "12", one);
  assert.equal(order.coins, 0.0002, "12 / 58,340 = 0.000205… cut to the lot");
  assert.equal(go, `Long BTC · ${dollars(order.valueUsd)}`);
  assert.equal(go, "Long BTC · $11.67", "never the $12.00 typed");
  /* The same figure the line under the field says — never a cent apart on one screen. */
  assert.match(said(en, "money", "12", one).line, /^1× → position \$11\.67 · 0\.0002 BTC$/);
  assert.match(TICKET, /: dollars\(switches\.unit === 'money' \? amount\.valueUsd : moneyNow\);/, "at 1×: the position the line says under money typed, else the money the line says");
  assert.match(TICKET, /reduceOnly \? dollars\(sizeNow\)/, "an order that only reduces: the size it closes, as the field says it");
  /* At 1× in the size or in coins the button says the money the line under the field says — one figure, never a cent apart. */
  const asSize = amountText(moneyIn("usd", order, one), "usd");
  const sized = said(en, "usd", asSize, one);
  assert.equal(sized.order.coins, order.coins);
  assert.equal(sized.go, `Long BTC · ${dollars(moneyIn("money", order, one))}`);
});

test("a position held above the market's lowered ceiling: the money line counts at the position's own leverage", () => {
  assert.match(TICKET, /heldLeverage: heldTerms\(account, coin\)\?\.leverage \?\? null/);
  const held = { ...BTC, leverage: 50, maxLeverage: 40, heldLeverage: 50 };
  const { order, go } = said(en, "money", "100", held);
  assert.equal(order.leverage, 50);
  assert.equal(go, `Long BTC · $100.00 (position ${dollars(order.valueUsd)})`);
  assert.ok(order.valueUsd > 4_990 && order.valueUsd <= 5_000, "$100 of money is $5,000 of position at the held 50×, not $4,000");
});

test("reduce-only says the position's size, never «Your money»: the field turns to the size and back, the trade stays", () => {
  assert.deepEqual([...REDUCE_UNITS], ["usd", "coin"]);
  assert.deepEqual([...unitsFor(true)], ["usd", "coin"], "the menu offers no money to put in");
  assert.deepEqual([...unitsFor(false)], [...AMOUNT_UNITS]);
  /* On: the money turns to the size; coins and a size stay. Off: the size turns back to money unless it is the device's pick. */
  assert.equal(unitOnReduce("money", true, false, null), "usd");
  assert.equal(unitOnReduce("coin", true, false, "money"), "coin");
  assert.equal(unitOnReduce("usd", true, true, null), "usd");
  assert.equal(unitOnReduce("usd", false, true, null), "money", "back to the default");
  assert.equal(unitOnReduce("usd", false, true, "money"), "money");
  assert.equal(unitOnReduce("usd", false, true, "usd"), "usd", "the person's own pick of the size stays");
  assert.equal(unitOnReduce("usd", false, false, null), "usd", "nothing turned unless reduce-only was on");
  assert.equal(unitOnReduce("coin", false, true, null), "coin");
  const en = messagesOf("en").trade.ticket2;
  assert.equal(en.amountLabel[unitOnReduce("money", true, false, null)], "Position size");
  assert.equal(en.makes.reduce, "Closes");
  /* The same order said in the size: the coins stay. */
  const order = amountNow({ unit: "money", amount: "100" }, BTC);
  assert.equal(amountNow({ unit: "usd", amount: amountText(moneyIn("usd", order, BTC), "usd") }, BTC).coins, order.coins);
  /* The ticket turns the unit wherever reduce-only was switched — here, the professional ticket, a link — and hands the menu its units. */
  assert.match(TICKET, /const unit = unitOnReduce\(now\.unit, reduceOnly, was, rememberedUnit\(\)\);/);
  assert.match(TICKET, /\}, \[reduceOnly, sizing !== null\]\);/);
  assert.match(TICKET, /units=\{unitsFor\(reduceOnly\)\}/);
  /* Under the field the other figure of what it closes — its coins for a size typed, its size for coins — never the size twice a cent apart. */
  assert.match(TICKET, /const says = reduceOnly\s+\? \{ label: t\('ticket2\.makes\.reduce'\), main: amount \? \(switches\.unit === 'coin' \? dollars\(amount\.valueUsd\) : coinsShown\) : null, rest: null, low: false \}/);
  assert.match(PARTS, /\{units\.map\(\(id\) => \(/);
});
