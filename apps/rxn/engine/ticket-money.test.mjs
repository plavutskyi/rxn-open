import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { MIN_ORDER_USD } from "./market.ts";
import { leverageIn, MIN_ROOM, minimumMoney, minimumPriceOf, moneyOfShare, MONEY_SHARES, MONEY_UNITS, moneyIn, moneyModeOf, moneyThatFits, orderOfCoins, orderOfMoney, orderOfShare, PRICE_ROOM, roomOf, SPOT_UNITS, unitsOf } from "./ticket-money.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

/** BTC at $58,340 with five decimals of lot; the main market's taker 0.045 % and RXN's 0.01 % to open. */
const BTC = { leverage: 10, price: 58_340, szDecimals: 5, openRate: 0.00055, maxLeverage: 40 };

test("the person's money is the margin: $100 at 10× opens a position of $1,000 less the lot's cut, in coins down to the lot", () => {
  const order = orderOfMoney("money", 100, BTC);
  assert.equal(order.coins, 0.01714, "1,000 / 58,340 = 0.017141… cut to five decimals");
  close(order.valueUsd, 0.01714 * 58_340);
  close(order.margin, order.valueUsd / 10);
  assert.ok(order.valueUsd <= 1_000 && order.margin <= 100, "never more than typed");
  assert.ok(order.valueUsd > 1_000 - 58_340 / 1e5, "less than one lot under it");
  close(order.fee, order.valueUsd * 0.00055);
  assert.equal(order.leverage, 10);
  assert.equal(order.belowMinimum, false);
  /* The leverage moves the position, never the money: 1× is the money itself, 20× twenty times it. */
  assert.equal(orderOfMoney("money", 100, { ...BTC, leverage: 1 }).coins, 0.00171);
  assert.equal(orderOfMoney("money", 100, { ...BTC, leverage: 20 }).coins, 0.03428);
});

test("the position's value and the coins are taken as they are: the same order in each unit", () => {
  const usd = orderOfMoney("usd", 1_000, BTC);
  const coin = orderOfMoney("coin", 0.01714, BTC);
  const money = orderOfMoney("money", 100, BTC);
  assert.equal(usd.coins, money.coins);
  assert.equal(coin.coins, money.coins);
  assert.deepEqual([...MONEY_UNITS], ["money", "usd", "coin"], "the person's own money first");
  assert.equal(orderOfMoney("coin", 0.123456, { ...BTC, szDecimals: 4 }).coins, 0.1234, "coins cut to the lot");
});

test("a unit changed says the same order: the figure typed again gives back the same coins", () => {
  for (const leverage of [1, 3, 10, 20, 40])
    for (const typed of [10.5, 17.54, 100, 249.99, 1_234.56]) {
      const at = { ...BTC, leverage };
      const order = orderOfMoney("money", typed, at);
      for (const unit of MONEY_UNITS) {
        const figure = moneyIn(unit, order, at);
        assert.equal(orderOfMoney(unit, figure, at).coins, order.coins, `${typed} at ${leverage}× as ${unit}: ${figure}`);
      }
      assert.ok(Number.isInteger(Math.round(moneyIn("money", order, at) * 100)), "money to the cent");
    }
});

test("25 · 50 · 75 · 100 % are that share of the free dollars as the person's money — 100 % keeps the fee inside", () => {
  assert.deepEqual([...MONEY_SHARES], [25, 50, 75, 100]);
  const free = 1_000;
  /* 25 % of $1,000 is $250 of the person's money: $2,500 of position at 10×, no room taken off where none is needed. */
  const quarter = orderOfShare(25, free, BTC);
  assert.equal(moneyOfShare(25, free, BTC), 250);
  assert.equal(moneyOfShare(75, free, BTC), 750);
  assert.equal(quarter.coins, orderOfMoney("money", 250, BTC).coins);
  for (const pct of MONEY_SHARES) {
    const order = orderOfShare(pct, free, BTC);
    assert.ok(order.margin <= (free * pct) / 100 + 1e-9, `${pct} %: the money is never more than the share`);
    assert.ok(order.margin + order.fee <= free + 1e-9, `${pct} %: never more than is free, the fee with it`);
  }
  /* 100 % at 10× leaves the room for the fee and a fill off the middle: a hundredth of the money at the least room. */
  const all = orderOfShare(100, free, BTC);
  close(moneyThatFits(free, BTC), free / (1 + 10 * MIN_ROOM));
  assert.ok(all.margin <= moneyThatFits(free, BTC) + 1e-9);
  assert.ok(all.margin + all.valueUsd * MIN_ROOM <= free + 1e-9);
  /* The colleague's account: $17.54 free at 10× — 100 % is about $17.36 of their money, about $173 of position. */
  const small = orderOfShare(100, 17.54, BTC);
  assert.ok(small.margin > 17.2 && small.margin < 17.4, `${small.margin}`);
  assert.ok(small.valueUsd > 172 && small.valueUsd < 174, `${small.valueUsd}`);
});

test("a share the market cannot size is no order", () => {
  assert.equal(orderOfShare(25, null, BTC), null, "no balance read");
  assert.equal(orderOfShare(25, 0, BTC), null);
  assert.equal(orderOfShare(120, 1_000, BTC), null, "more than all of it");
  assert.equal(orderOfShare(0, 1_000, BTC), null);
  assert.equal(moneyOfShare(25, null, BTC), null);
  assert.equal(orderOfShare(25, 1_000, { ...BTC, price: null }), null, "no price");
  for (const [unit, value, at] of [
    ["money", null, BTC],
    ["money", 0, BTC],
    ["usd", 50, { ...BTC, price: null }],
    ["coin", 0.000001, BTC],
  ])
    assert.equal(orderOfMoney(unit, value, at), null, `${unit} ${value}`);
});

test("under $10 of position the order is said, never sent — and the ticket says how much of the person's money opens one", () => {
  const tiny = orderOfMoney("money", 0.5, BTC);
  assert.equal(tiny.belowMinimum, true, "$0.50 at 10× is about $5 of position");
  /* At 10× about a dollar of the person's money; at 1× ten dollars and the lot's cent. */
  const least = minimumMoney(BTC);
  assert.ok(least >= 1 && least < 1.1, `${least}`);
  assert.equal(orderOfMoney("money", least, BTC).belowMinimum, false, "the least money opens the least order");
  assert.equal(orderOfMoney("money", least - 0.01, BTC).belowMinimum, true, "a cent less does not");
  const atOne = minimumMoney({ ...BTC, leverage: 1 });
  assert.ok(atOne >= MIN_ORDER_USD && atOne < MIN_ORDER_USD + 0.6, `${atOne}`);
  assert.equal(orderOfMoney("money", atOne, { ...BTC, leverage: 1 }).belowMinimum, false);
  assert.ok(minimumMoney({ ...BTC, leverage: 20 }) < least, "more leverage, less money for the same least order");
  assert.equal(minimumMoney({ ...BTC, price: null }), null);
});

test("the leverage is held at the market's own ceiling, whole and at least 1 — and said when it is", () => {
  assert.equal(leverageIn({ leverage: 50, maxLeverage: 40 }), 40);
  assert.equal(leverageIn({ leverage: 7.9, maxLeverage: 40 }), 7);
  assert.equal(leverageIn({ leverage: 0, maxLeverage: 40 }), 1);
  assert.equal(leverageIn({ leverage: Number.NaN }), 1);
  assert.equal(leverageIn({ leverage: 25 }), 25, "a ceiling not read holds nothing");
  const held = orderOfMoney("money", 100, { ...BTC, leverage: 50 });
  assert.equal(held.leverage, 40);
  assert.equal(held.capped, true);
  close(held.margin, held.valueUsd / 40);
  assert.equal(held.coins, orderOfMoney("money", 100, { ...BTC, leverage: 40 }).coins, "50× asked on a 40× market is 40×");
  assert.equal(orderOfMoney("money", 100, BTC).capped, false);
});

test("isolated and cross take the same money; what the order can lose is its margin, or the account behind it", () => {
  const isolated = orderOfMoney("money", 100, { ...BTC, margin: "isolated" });
  const cross = orderOfMoney("money", 100, { ...BTC, margin: "cross" });
  assert.equal(isolated.coins, cross.coins);
  assert.equal(isolated.margin, cross.margin, "Hyperliquid asks value over leverage of both");
  assert.equal(isolated.mode, "isolated");
  assert.equal(isolated.lossCap, isolated.margin);
  assert.equal(cross.mode, "cross");
  assert.equal(cross.lossCap, null, "cross: the account backs it");
  assert.equal(orderOfMoney("money", 100, BTC).mode, "isolated", "isolated by default");
  assert.equal(moneyModeOf({ margin: "cross", isolatedOnly: true }), "isolated", "a market isolated only is isolated whatever is asked");
});

test("a HIP-3 market: its dearer fee grows the room, its own ceiling holds the leverage, isolated only", () => {
  /* A stock on a HIP-3 dex: the fee to open about twice the main market's, 10× at most, isolated only. */
  const TSLA = { leverage: 20, price: 431.27, szDecimals: 3, openRate: 0.0009 + 0.0001, maxLeverage: 10, margin: "cross", isolatedOnly: true };
  assert.equal(roomOf(TSLA.openRate), 0.001 + PRICE_ROOM, "the room is the fee and the fill, above the least");
  assert.equal(roomOf(null), MIN_ROOM);
  const all = orderOfShare(100, 500, TSLA);
  assert.equal(all.leverage, 10);
  assert.equal(all.capped, true);
  assert.equal(all.mode, "isolated");
  assert.ok(all.margin + all.fee <= 500, "the dearer fee still fits inside 100 %");
  assert.ok(all.margin + all.valueUsd * roomOf(TSLA.openRate) <= 500 + 1e-9);
  const typed = orderOfMoney("money", 50, TSLA);
  assert.equal(typed.coins, Math.floor((500 / 431.27) * 1e3 + 1e-9) / 1e3, "$50 at 10× is $500 of the stock, cut to its lot");
});

test("spot has no leverage: the money is the position, typed as money or as coins", () => {
  const HYPE = { leverage: 10, price: 41.236, szDecimals: 2, openRate: 0.0007, kind: "spot" };
  assert.deepEqual([...unitsOf(HYPE)], [...SPOT_UNITS]);
  assert.deepEqual([...SPOT_UNITS], ["money", "coin"]);
  assert.deepEqual([...unitsOf(BTC)], [...MONEY_UNITS]);
  const order = orderOfMoney("money", 100, HYPE);
  assert.equal(order.leverage, 1, "the leverage asked means nothing on spot");
  assert.equal(order.coins, 2.42);
  close(order.margin, order.valueUsd);
  assert.equal(order.mode, "spot");
  assert.equal(order.lossCap, order.valueUsd);
  assert.equal(orderOfMoney("usd", 100, HYPE).coins, order.coins, "the position's value is the money");
  const all = orderOfShare(100, 100, HYPE);
  assert.ok(all.valueUsd + all.fee <= 100, "a buy of all of it keeps its fee inside");
  assert.equal(minimumMoney(HYPE), 10.31, "the least $10 of coins at 41.236: 0.25 HYPE");
});

test("Hyperliquid weighs its least order at the lower of the price and the mark: the least money said is never a cent short", () => {
  /* A coin at $2.50 on the book, its mark a tenth of a percent under it, a lot of 0.1 coin ($0.25). 4 coins are $10.00 at
     the middle — and $9.99 at the mark, which Hyperliquid refuses. */
  const LOW = { leverage: 10, price: 2.5, mark: 2.4975, szDecimals: 1, openRate: 0.00055, maxLeverage: 20 };
  assert.equal(minimumPriceOf(LOW), 2.4975, "the lower of the two");
  assert.equal(minimumPriceOf({ price: 2.5, mark: 2.6 }), 2.5, "a mark above the price weighs nothing more");
  assert.equal(minimumPriceOf({ price: 2.5, mark: null }), 2.5, "a mark not read: the price alone");
  assert.equal(minimumPriceOf({ price: null, mark: 2.5 }), null);
  assert.equal(orderOfMoney("money", 1, LOW).coins, 4);
  assert.equal(orderOfMoney("money", 1, LOW).belowMinimum, true, "$10.00 at the middle is $9.99 at the mark: under");
  assert.equal(orderOfMoney("money", 1, { ...LOW, mark: null }).belowMinimum, false, "weighed at the middle alone it would pass");
  /* At the middle alone the ticket would say $1.00 — a cent short of what Hyperliquid takes. At the mark it says $1.03:
     4.1 coins, $10.24 at the mark. */
  assert.equal(minimumMoney({ ...LOW, mark: null }), 1);
  const least = minimumMoney(LOW);
  assert.equal(least, 1.03);
  const order = orderOfMoney("money", least, LOW);
  assert.equal(order.coins, 4.1);
  assert.equal(order.belowMinimum, false);
  assert.ok(order.coins * LOW.mark >= MIN_ORDER_USD, "Hyperliquid's own weighing clears it");
  assert.equal(orderOfMoney("money", least - 0.01, LOW).belowMinimum, true, "a cent less does not");
  /* On every leverage and mark under the price, the money said opens the least order at the mark, and a cent less does not. */
  for (const leverage of [1, 3, 10, 20])
    for (const mark of [2.5, 2.4999, 2.4975, 2.49, 2.45]) {
      const at = { ...LOW, leverage, mark };
      const money = minimumMoney(at);
      const opens = orderOfMoney("money", money, at);
      assert.ok(opens.coins * Math.min(at.price, mark) >= MIN_ORDER_USD, `${leverage}× at ${mark}: ${money}`);
      const short = orderOfMoney("money", Math.round(money * 100 - 1) / 100, at);
      assert.ok(short === null || short.belowMinimum, `${leverage}× at ${mark}: a cent under ${money} is short`);
    }
});

test("a position held above a ceiling lowered since keeps its own leverage: the money is the margin an order on it takes", () => {
  /* Opened at 50× while the market allowed it; the market's most is 40× now. An order on that position goes at 50×. */
  const HELD = { ...BTC, leverage: 50, maxLeverage: 40, heldLeverage: 50 };
  assert.equal(leverageIn(HELD), 50, "the position's own leverage is the ceiling");
  assert.equal(leverageIn({ ...HELD, heldLeverage: null }), 40, "with no position the market's ceiling holds it");
  assert.equal(leverageIn({ ...HELD, leverage: 60 }), 50, "never above the position's own either");
  assert.equal(leverageIn({ ...BTC, leverage: 5, heldLeverage: 5 }), 5, "a position under the ceiling changes nothing");
  assert.equal(leverageIn({ leverage: 50, maxLeverage: 40, heldLeverage: 50, kind: "spot" }), 1, "spot has no leverage");
  const order = orderOfMoney("money", 100, HELD);
  assert.equal(order.leverage, 50);
  assert.equal(order.capped, false, "nothing held lower than asked");
  assert.equal(order.coins, Math.floor((5_000 / 58_340) * 1e5 + 1e-9) / 1e5, "$100 at 50× is $5,000 of position");
  close(order.margin, order.valueUsd / 50);
  assert.ok(minimumMoney(HELD) < minimumMoney({ ...HELD, heldLeverage: null }), "the least money at 50×, not 40×");
});

test("the engine's own description names the module of the ticket's money", () => {
  const readme = readFileSync(new URL("./README.md", import.meta.url), "utf8");
  assert.ok(readme.includes("`ticket-money.ts`"), "README.md names ticket-money.ts");
});
