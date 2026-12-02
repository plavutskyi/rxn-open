/**
 * An alert in words, the same in the terminal's list, in its toast and in the
 * browser's notification: «BTC: mark price above 80,000 and funding above
 * +0.0100% per 8 h». Plain functions with their own two languages, so a
 * notifications server that checks the same rules can say them the same way.
 *
 * What leaves the terminal (the browser's notification) never carries the
 * person's own sums: a line on their P&L or free margin is said as «your
 * line». A key, an address or an amount of theirs is never in a text.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { AlertCondition, AlertRule, FundingShown } from "./alerts.ts";

export type WordsLocale = "en" | "uk";

const HOURS: Readonly<Record<FundingShown, number>> = { hour: 1, "8h": 8, day: 24, year: 8_760 };
const PLACES: Readonly<Record<FundingShown, number>> = { hour: 4, "8h": 4, day: 3, year: 2 };

const tag = (locale: WordsLocale) => (locale === "uk" ? "uk-UA" : "en-US");

/** A price as a trader reads it: whole thousands without cents, small prices with their places. */
export function wordsPrice(value: number, locale: WordsLocale): string {
  const abs = Math.abs(value);
  const places = abs >= 1_000 ? 0 : abs >= 1 ? 4 : Math.min(8, Math.max(2, 1 - Math.floor(Math.log10(abs)) + 3));
  return new Intl.NumberFormat(tag(locale), { maximumFractionDigits: places }).format(value);
}

/** Per cent with its sign: «+0.0100%». */
export function wordsSigned(fraction: number, locale: WordsLocale, places: number): string {
  return new Intl.NumberFormat(tag(locale), { style: "percent", signDisplay: "exceptZero", minimumFractionDigits: places, maximumFractionDigits: places }).format(fraction);
}

/** Per cent without a sign: «70%». */
export function wordsPercent(fraction: number, locale: WordsLocale, places = 0): string {
  return new Intl.NumberFormat(tag(locale), { style: "percent", maximumFractionDigits: places }).format(fraction);
}

/** Dollars: «$2,000,000», «−$500». */
export function wordsUsd(value: number, locale: WordsLocale): string {
  const body = new Intl.NumberFormat(tag(locale), { maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2 }).format(Math.abs(value));
  return `${value < 0 ? "−" : ""}$${body}`;
}

const EN = {
  above: "above",
  below: "below",
  and: " and ",
  or: " or ",
  source: { mark: "mark price", mid: "mid price", oracle: "oracle price" },
  unit: { hour: "per hour", "8h": "per 8 h", day: "per day", year: "per year" },
  price: (coin: string, source: string, op: string, value: string) => `${coin} ${source} ${op} ${value}`,
  funding: (coin: string, op: string, value: string, unit: string) => `${coin} funding ${op} ${value} ${unit}`,
  fundingDue: (minutes: string) => `funding paid in ${minutes} min or less`,
  basis: (coin: string, op: string, value: string) => `${coin} mark ${op} oracle by ${value}`,
  move: { above: (coin: string, value: string, minutes: string) => `${coin} up ${value} or more in ${minutes} min`, below: (coin: string, value: string, minutes: string) => `${coin} down ${value} or more in ${minutes} min` },
  imbalance: (coin: string, op: string, value: string) => `${coin} bids ${op} ${value} of the book`,
  wall: { bid: (coin: string, value: string) => `${coin} bid of ${value} or more in the book`, ask: (coin: string, value: string) => `${coin} ask of ${value} or more in the book`, any: (coin: string, value: string) => `${coin} order of ${value} or more in the book` },
  position: (coin: string | null) => (coin ? `${coin} position` : "any position"),
  pnl: (who: string, op: string, value: string) => `${who} P&L ${op} ${value}`,
  roe: (who: string, op: string, value: string) => `${who} return ${op} ${value}`,
  liq: { below: (who: string, value: string) => `${who} within ${value} of liquidation`, above: (who: string, value: string) => `${who} more than ${value} from liquidation` },
  ratio: (op: string, value: string) => `maintenance margin ${op} ${value} of the account`,
  free: (op: string, value: string) => `free margin ${op} ${value}`,
  yourLine: "your line",
  order: {
    filled: (coin: string | null) => (coin ? `${coin} order filled` : "an order filled"),
    partial: (coin: string | null) => (coin ? `${coin} order partly filled` : "an order partly filled"),
    canceled: (coin: string | null) => (coin ? `${coin} order cancelled` : "an order cancelled"),
    rejected: (coin: string | null) => (coin ? `${coin} order rejected` : "an order rejected"),
    triggered: (coin: string | null) => (coin ? `${coin} stop or take-profit triggered` : "a stop or take-profit triggered"),
  },
};

const UK: typeof EN = {
  above: "вище",
  below: "нижче",
  and: " і ",
  or: " або ",
  source: { mark: "марк-ціна", mid: "середня ціна", oracle: "ціна оракула" },
  unit: { hour: "за год", "8h": "за 8 год", day: "за добу", year: "за рік" },
  price: (coin, source, op, value) => `${coin}: ${source} ${op} ${value}`,
  funding: (coin, op, value, unit) => `${coin}: фандинг ${op} ${value} ${unit}`,
  fundingDue: (minutes) => `до виплати фандингу ${minutes} хв або менше`,
  basis: (coin, op, value) => `${coin}: марк ${op} оракула на ${value}`,
  move: { above: (coin, value, minutes) => `${coin}: зріс на ${value} і більше за ${minutes} хв`, below: (coin, value, minutes) => `${coin}: упав на ${value} і більше за ${minutes} хв` },
  imbalance: (coin, op, value) => `${coin}: частка покупців у стакані ${op} ${value}`,
  wall: { bid: (coin, value) => `${coin}: заявка на купівлю від ${value} у стакані`, ask: (coin, value) => `${coin}: заявка на продаж від ${value} у стакані`, any: (coin, value) => `${coin}: заявка від ${value} у стакані` },
  position: (coin) => (coin ? `${coin}: позиція` : "будь-яка позиція"),
  pnl: (who, op, value) => `${who} — PnL ${op} ${value}`,
  roe: (who, op, value) => `${who} — дохідність ${op} ${value}`,
  liq: { below: (who, value) => `${who} — до ліквідації менше ${value}`, above: (who, value) => `${who} — до ліквідації понад ${value}` },
  ratio: (op, value) => `підтримувальна маржа ${op} ${value} рахунку`,
  free: (op, value) => `вільна маржа ${op} ${value}`,
  yourLine: "вашої межі",
  order: {
    filled: (coin) => (coin ? `${coin}: ордер виконано` : "ордер виконано"),
    partial: (coin) => (coin ? `${coin}: ордер виконано частково` : "ордер виконано частково"),
    canceled: (coin) => (coin ? `${coin}: ордер скасовано` : "ордер скасовано"),
    rejected: (coin) => (coin ? `${coin}: ордер відхилено` : "ордер відхилено"),
    triggered: (coin) => (coin ? `${coin}: спрацював стоп або тейк-профіт` : "спрацював стоп або тейк-профіт"),
  },
};

const WORDS: Readonly<Record<WordsLocale, typeof EN>> = { en: EN, uk: UK };

/**
 * One condition in words. `outside` — for what leaves the terminal (the
 * browser's notification): the person's own sums become «your line».
 */
export function conditionWords(condition: AlertCondition, locale: WordsLocale, outside = false): string {
  const w = WORDS[locale];
  switch (condition.kind) {
    case "price":
      return w.price(condition.coin, w.source[condition.source], w[condition.op], wordsPrice(condition.value, locale));
    case "funding":
      return w.funding(condition.coin, w[condition.op], wordsSigned(condition.value * HOURS[condition.unit], locale, PLACES[condition.unit]), w.unit[condition.unit]);
    case "fundingDue":
      return w.fundingDue(String(condition.minutes));
    case "basis":
      return w.basis(condition.coin, w[condition.op], wordsSigned(condition.value, locale, 3));
    case "move":
      return w.move[condition.op](condition.coin, wordsPercent(Math.abs(condition.value), locale, 2), String(condition.minutes));
    case "imbalance":
      return w.imbalance(condition.coin, w[condition.op], wordsPercent(condition.value, locale));
    case "wall":
      return w.wall[condition.side](condition.coin, wordsUsd(condition.value, locale));
    case "position": {
      const who = w.position(condition.coin);
      if (condition.metric === "pnl") return w.pnl(who, w[condition.op], outside ? w.yourLine : wordsUsd(condition.value, locale));
      if (condition.metric === "roe") return w.roe(who, w[condition.op], wordsSigned(condition.value, locale, 0));
      return w.liq[condition.op](who, wordsPercent(condition.value, locale, 1));
    }
    case "margin":
      return condition.metric === "ratio" ? w.ratio(w[condition.op], wordsPercent(condition.value, locale)) : w.free(w[condition.op], outside ? w.yourLine : wordsUsd(condition.value, locale));
    case "order":
      return w.order[condition.event](condition.coin);
  }
}

/** A whole rule: «A and B», groups joined by «or», a group of several in brackets when there is more than one group. */
export function ruleWords(rule: Pick<AlertRule, "groups">, locale: WordsLocale, outside = false): string {
  const w = WORDS[locale];
  const groups = rule.groups.map((group) => group.map((condition) => conditionWords(condition, locale, outside)).join(w.and));
  return groups.length > 1 ? groups.map((text, i) => (rule.groups[i].length > 1 ? `(${text})` : text)).join(w.or) : (groups[0] ?? "");
}

/** The title of a notification: the product and the market. */
export function alertTitle(coin: string | null): string {
  return coin ? `RXN · ${coin}` : "RXN";
}
