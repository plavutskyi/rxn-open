/**
 * One sentence → a bot: what a model made of a person's words is only a draft — a template of the
 * engine's and a few numbers — and nothing of it is trusted. This module is everything between that draft and a bot:
 *
 * - **`readDraft`** takes whatever came back as the draft and keeps only what the schema names: one of three templates
 *   (DCA, Trend, Grid), a market's name, a handful of numbers and choices. Anything else — another key, a string where a
 *   number goes, a negative, a NaN, prose — is dropped. A draft with no template or no market is a question back to the
 *   person (`ask`), a code the page says in its own language: the model's own words never reach the screen.
 * - **Every number comes from the person's words** (`numbersIn`): a number of the draft that is not among the digits the
 *   person typed is dropped, each typed number used once — the model does not count, round or invent. The market too:
 *   its ticker, or a name the engine knows for it, stands in the sentence, or the answer is a question. What the person
 *   wrote in words («ten dollars») is dropped the same way and becomes the template's own value, named on the page.
 * - **`sentenceBot`** turns the draft into the bot's parameters and its mandate (version 2), or says every reason it
 *   cannot: the market is not on the list (not one of Hyperliquid's own perps the venue lists, or too thin for a bot),
 *   the leverage is above the bot's ceiling or the market's, an order is under Hyperliquid's $10, a parameter is outside
 *   the template (`dcaProblem`, `trendProblem`, the grid's own plan), the worst case does not fit the loss limit
 *   (`launchProblem`). What the person did not say is the template's own value — never a larger risk than the template
 *   starts with — and is listed (`assumed`) so the page names it.
 *
 * It starts nothing and signs nothing: Practice takes its answer as it takes a panel's, and a live run goes the usual way,
 * five steps and the person's signature (`pilot.ts`).
 *
 * The grid's arithmetic lives with the app (`lib/trading/algo/grid.ts`); the engine imports nothing of it, so the caller
 * hands its plan in (`SentenceGridRules`) and the engine counts the worst case and draws the mandate from the lines.
 *
 * Pure: no clock, no network, no model. Relative imports only: `node --test` imports this module directly.
 */

import { dexOf, marketNameAllowed, OWN_PERPS } from "./allow.ts";
import type { BotFrame } from "./backtest.ts";
import { DCA, DCA_START, DCA_VERSION, dcaBudget, dcaDefaults, dcaHeld, dcaHours, dcaProblem, dcaRisk, type DcaParams } from "./bots/dca.ts";
import { TREND, TREND_START, TREND_VERSION, trendNotional, trendProblem, type TrendParams } from "./bots/trend.ts";
import { gridWorst } from "./grid-liquidation.ts";
import { DEFAULT_LEVERAGE, MIN_ORDER_USD, wirePrice } from "./market.ts";
import { BOT_RULES, draftMandate, entriesRisk, fundingAllowance, gridEntries, launchProblem, MANDATE, paramsHash, trendRisk, type ActiveRun, type LaunchRisk, type MandateNetwork, type MandateV2 } from "./mandate.ts";

// ---------- The draft ----------

export const SENTENCE_TEMPLATES = ["dca", "trend", "grid"] as const;
export type SentenceTemplate = (typeof SENTENCE_TEMPLATES)[number];

/** How often a DCA buys, as the draft names it — the template's own periods and no other. */
export const SENTENCE_EVERY = { hour: 1, "4h": 4, "8h": 8, day: 24, week: 168 } as const;
export type SentenceEvery = keyof typeof SENTENCE_EVERY;

export const SENTENCE_SIDES = ["long", "short", "both"] as const;
export type SentenceSide = (typeof SENTENCE_SIDES)[number];
export const SENTENCE_FRAMES = TREND.frames;
export const SENTENCE_SIGNALS = ["breakout", "cross"] as const;
export type SentenceSignal = (typeof SENTENCE_SIGNALS)[number];

/** The one question back to the person, as a code: which market, which bot, or say it another way. */
export const SENTENCE_ASKS = ["MARKET", "TEMPLATE", "OTHER"] as const;
export type SentenceAsk = (typeof SENTENCE_ASKS)[number];

/** The numbers a draft may carry — each must stand among the digits the person typed. */
export const SENTENCE_NUMBERS = ["amountUsd", "buys", "totalUsd", "stopPrice", "stopDropPct", "capPrice", "lower", "upper", "lines", "leverage", "riskPerTradeUsd", "maxLossUsd"] as const;
export type SentenceNumber = (typeof SENTENCE_NUMBERS)[number];

export type SentenceDraft = Readonly<
  { template: SentenceTemplate; market: string } & Partial<Record<SentenceNumber, number>> & { every?: SentenceEvery; side?: SentenceSide; frame?: BotFrame; signal?: SentenceSignal }
>;

export type SentenceReading =
  /** `dropped` — numbers the draft carried that the person never typed. */
  | Readonly<{ kind: "bot"; draft: SentenceDraft; dropped: readonly SentenceNumber[] }>
  | Readonly<{ kind: "ask"; ask: SentenceAsk }>;

export const SENTENCE = {
  /** A sentence is one thought: no longer than this, and the route takes no more. */
  maxChars: 280,
  /** What a DCA buys each time when the person names no amount: the DCA's own start (`DCA_START`). A grid's order is the grid's own (`SentenceGridRules.perOrderUsd`). */
  amountUsd: DCA_START.amountUsd,
  /** A trend's risk a trade and its loss limit when the person names neither (a tenth, `MANDATE.perTradeShare`): the trend's own start (`TREND_START`). */
  riskPerTradeUsd: TREND_START.riskPerTradeUsd,
  /** A trend's and a grid's horizon: the mandate's own 7 days. */
  days: MANDATE.defaultMs / 86_400_000,
  /** A trend's signal when the person names none: a breakout of the last 20 candles, the stop at 2 ATR, trailing. */
  lookback: TREND_START.lookback,
  atrStop: TREND_START.atrStop,
  /** The grid's version as its mandate names it. */
  gridVersion: 1,
  /** The days of history a bot from a sentence is tested on before it starts. */
  testDays: 30,
} as const;

/** Names people use for a market besides its ticker, lower case — only so that «bitcoin» is the person's word for BTC. */
export const MARKET_NAMES: Readonly<Record<string, readonly string[]>> = {
  BTC: ["bitcoin", "біткоїн", "біткоін", "биткоин", "биткойн", "ビットコイン", "비트코인", "比特币"],
  ETH: ["ethereum", "ether", "ефір", "ефіріум", "етеріум", "эфир", "эфириум", "イーサリアム", "이더리움", "以太坊"],
  SOL: ["solana", "солана", "ソラナ", "솔라나"],
  HYPE: ["hyperliquid", "гіперліквід", "гиперликвид"],
  DOGE: ["dogecoin", "доджкоїн", "доджкоин"],
  XRP: ["ripple", "ріпл", "рипл"],
  BNB: ["binance coin"],
};

const TICKER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 1e12;
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined);

/** A typed number as the values it may mean: «3,000» is 3000 to one reader and 3 to another; «1,5» is 1.5. */
function meanings(token: string): number[] {
  const bare = token.replace(/[\s'’]/g, "");
  const out = new Set<number>();
  for (const text of [bare.replace(/,/g, ""), bare.replace(/\./g, "").replace(/,/g, "."), bare.replace(/[.,]/g, "")]) {
    const n = Number(text);
    if (text !== "" && Number.isFinite(n)) out.add(n);
  }
  return [...out];
}

/**
 * The numbers a person typed, each with what it may mean: digits with their separators («3 000», «3,000», «1.5»), and
 * «k» or «m» right after them («3k»). Words that say a number («ten») are not numbers here.
 */
export function numbersIn(sentence: string): readonly (readonly number[])[] {
  return typedIn(sentence).map((t) => t.readings[0]![0]!);
}

/**
 * A typed run of digits and the ways it may be read. «3 000» is three thousand — and «150 180» is written the same way and
 * is two prices: digits, a space, three digits say either. So a run is kept with every reading of it (`readings`): the
 * whole first, then each way of cutting it into numbers. A cut stands only before a group that does not start with 0 —
 * «000» or «050» is the tail of a number, never a number of its own. After a short first group («90 110», «3 500») the cut
 * stands only while the sentence leaves it open: where it writes thousands with a space elsewhere («3 000 and 3 500») or
 * puts a currency sign on the run («$3 500»), the run is one number. So «95 000 105 000» is one number or the two prices,
 * «150 180» and «90 110» one number or two, and «$3 500» only three thousand five hundred. Each number of a reading
 * carries what it may mean (`meanings`).
 */
type Typed = Readonly<{ readings: readonly (readonly (readonly number[])[])[] }>;

const SPACE = /[   ]/u;
/** At most this many cuts are tried in one run: a sentence of 280 characters has few numbers, and a run longer than this is read whole. */
const CUTS_MAX = 4;

/** A currency sign — before the run or right after it, a space between allowed: the run is one amount. */
const CURRENCY_BEFORE = /[$€£¥₴₽]\s?$/u;
const CURRENCY_AFTER = /^\s?[$€£¥₴₽]/u;

function typedIn(sentence: string): Typed[] {
  const out: Typed[] = [];
  const text = sentence.normalize("NFKC");
  /* The sentence writes its thousands with a space somewhere unmistakably — a group that starts with 0 («3 000», «90 050»). */
  const spacedThousands = /\d[   ]0\d{2}(?!\d)/u.test(text);
  for (const m of text.matchAll(/\d+(?:[.,'’]\d+)*(?:[   ]\d{3}(?![\d]))*(?:[.,]\d+)?/gu)) {
    const after = text.slice(m.index + m[0].length);
    const scale = /^\s?(?:k|к|тис|тыс)(?![\p{L}\p{N}])/iu.test(after) ? 1_000 : /^\s?(?:m|млн|mln)(?![\p{L}\p{N}])/iu.test(after) ? 1_000_000 : 1;
    const scaled = (values: number[], by: number) => (by === 1 ? values : [...values, ...values.map((v) => v * by)]);
    const pieces = m[0].split(SPACE);
    const before = text.slice(0, m.index);
    /* A short first group (one or two digits) before a group of three: «90 110» is two numbers or one, «3 500» too —
       unless the sentence says which. A group of 000 in it or anywhere in the sentence (it writes thousands so), or a
       currency sign on it (one amount): then it is one number. Otherwise both readings stand, and the draft decides. */
    const oneNumber = spacedThousands || CURRENCY_BEFORE.test(before) || CURRENCY_AFTER.test(after);
    const cuts = pieces.map((piece, i) => (i > 0 && !piece.startsWith("0") ? i : -1)).filter((i) => i > 0);
    const readings: (readonly number[])[][] = [[scaled(meanings(m[0]), scale)]];
    if (cuts.length > 0 && cuts.length <= CUTS_MAX) {
      for (let mask = 1; mask < 1 << cuts.length; mask += 1) {
        const at = [0, ...cuts.filter((_, i) => mask & (1 << i)), pieces.length];
        if (oneNumber && at[1] === 1 && pieces[0]!.replace(/\D/g, "").length < 3) continue;
        /* The «k» or «m» after the run belongs to its last number. */
        readings.push(at.slice(0, -1).map((from, i) => scaled(meanings(pieces.slice(from, at[i + 1]).join(" ")), i === at.length - 2 ? scale : 1)));
      }
    }
    out.push({ readings });
  }
  return out;
}

/**
 * The draft's numbers held to what the person typed: each typed number once, each run read one way. A run is read apart
 * only when the draft takes every number of that reading — «150 180» is two prices or one number, never a half of it —
 * and of the ways that hold, the one that keeps most of the draft's numbers wins, then the one with fewer cuts.
 */
function heldNumbers(typed: readonly Typed[], asked: readonly (readonly [SentenceNumber, number])[]): ReadonlySet<SentenceNumber> {
  const choices = typed.map((t) => t.readings.length);
  const combos = choices.reduce((n, c) => n * c, 1);
  let best: { held: Set<SentenceNumber>; cuts: number } | null = null;
  for (let index = 0; index < Math.min(combos, 4_096); index += 1) {
    let rest = index;
    const picked = typed.map((t, i) => {
      const reading = rest % choices[i]!;
      rest = Math.floor(rest / choices[i]!);
      return t.readings[reading]!;
    });
    const numbers = picked.flatMap((reading, run) => reading.map((values) => ({ run, values, used: false })));
    const held = new Set<SentenceNumber>();
    for (const [name, value] of asked) {
      const from = numbers.find((n) => !n.used && n.values.some((v) => same(v, value)));
      if (!from) continue;
      from.used = true;
      held.add(name);
    }
    /* A reading cut into several numbers holds only if the draft took each of them. */
    if (picked.some((reading, run) => reading.length > 1 && numbers.some((n) => n.run === run && !n.used))) continue;
    const cuts = picked.reduce((sum, reading) => sum + reading.length - 1, 0);
    if (!best || held.size > best.held.size || (held.size === best.held.size && cuts < best.cuts)) best = { held, cuts };
  }
  return best?.held ?? new Set();
}

const same = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;

/**
 * Letters of the scripts that write without spaces or glue a particle to the word before it — Han, Hiragana, Katakana,
 * Hangul, by script extensions so that «ー» counts too. Beside one, a Latin ticker is still a word of its own: «BTC를»,
 * «ETHで», «买BTC».
 */
const UNSPACED = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]/u;

/** Whether a market's name stands in the person's words: its ticker as a word (a «k» market without its «k» too), or a name the engine knows. */
export function marketInWords(market: string, sentence: string): boolean {
  const text = sentence.normalize("NFKC").toLowerCase();
  const ticker = market.slice(market.indexOf(":") + 1);
  const names = [ticker.toLowerCase(), ...(/^k[A-Z]/.test(ticker) ? [ticker.slice(1).toLowerCase()] : []), ...(MARKET_NAMES[ticker.toUpperCase()] ?? [])];
  return names.some((name) => {
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      const before = at === 0 ? "" : text[at - 1]!;
      const after = text[at + name.length] ?? "";
      /*
       * A word of its own: «eth» in «ethereum» or «sol» in «solo» is not the market. A name in a script without spaces
       * has no such edge; a Latin one has its edge beside a letter of such a script too (`UNSPACED`).
       */
      const edge = (c: string) => c === "" || !/[\p{L}\p{N}]/u.test(c) || UNSPACED.test(c) || /[^\u0000-ɏͰ-ԯ]/u.test(name);
      if (edge(before) && edge(after)) return true;
    }
    return false;
  });
}

/**
 * The draft as the engine takes it, from whatever a model answered and the sentence it answered: only the schema's own
 * fields, every number one the person typed, the market one the person named — or the one question back.
 */
export function readDraft(raw: unknown, sentence: string): SentenceReading {
  if (!isObject(raw) || typeof sentence !== "string") return { kind: "ask", ask: "OTHER" };
  const asked = oneOf(SENTENCE_ASKS, raw.ask);
  const template = oneOf(SENTENCE_TEMPLATES, raw.template);
  if (raw.understood === false) return { kind: "ask", ask: asked ?? "OTHER" };
  if (!template) return { kind: "ask", ask: asked === "MARKET" || asked === "OTHER" ? asked : "TEMPLATE" };
  const market = typeof raw.market === "string" ? raw.market.trim().replace(/^\$/, "") : "";
  if (!TICKER.test(market) || !marketInWords(market, sentence)) return { kind: "ask", ask: "MARKET" };

  /* Each typed number once, each run read one way (`heldNumbers`). */
  const said = SENTENCE_NUMBERS.flatMap((name) => (positive(raw[name]) ? [[name, raw[name] as number] as const] : []));
  const held = heldNumbers(typedIn(sentence), said);
  const numbers: Partial<Record<SentenceNumber, number>> = {};
  const dropped: SentenceNumber[] = [];
  for (const [name, value] of said) {
    if (held.has(name)) numbers[name] = value;
    else dropped.push(name);
  }
  const every = oneOf(Object.keys(SENTENCE_EVERY) as SentenceEvery[], raw.every);
  const side = oneOf(SENTENCE_SIDES, raw.side);
  const frame = oneOf(SENTENCE_FRAMES, raw.frame);
  const signal = oneOf(SENTENCE_SIGNALS, raw.signal);
  return { kind: "bot", draft: { template, market, ...numbers, ...(every ? { every } : {}), ...(side ? { side } : {}), ...(frame ? { frame } : {}), ...(signal ? { signal } : {}) }, dropped };
}

/** What of a draft can be lost on the way: its numbers and its choices, as the card names them. */
export const SENTENCE_CHOICES = ["every", "side", "frame", "signal"] as const;
export type SentenceChoice = (typeof SENTENCE_CHOICES)[number];
export type SentencePart = SentenceNumber | SentenceChoice;

export type SentenceKept =
  /** The draft whole, as it was left. */
  | Readonly<{ ok: true; draft: SentenceDraft }>
  /** Not the draft that was left: `lost` — what of it did not come through; empty — it is no draft at all. */
  | Readonly<{ ok: false; lost: readonly SentencePart[] }>;

/**
 * A draft read again where it arrives (`lib/sentence/handoff.ts`): it was the engine's own (`readDraft`) when it left, so
 * there is no sentence to hold it to — each field is checked by itself against the schema, and nothing is joined into
 * words to be read back (two numbers side by side would read as one: «50 100»). Whatever does not come through as it
 * was — a number that is no number, a choice the schema does not have, a field of another name — is named, and the
 * answer is not a draft: a bot is never started from a part of what the person read.
 */
export function keptDraft(raw: unknown): SentenceKept {
  if (!isObject(raw)) return { ok: false, lost: [] };
  const template = oneOf(SENTENCE_TEMPLATES, raw.template);
  const market = typeof raw.market === "string" ? raw.market : "";
  if (!template || !TICKER.test(market)) return { ok: false, lost: [] };
  const lost: SentencePart[] = [];
  const numbers: Partial<Record<SentenceNumber, number>> = {};
  for (const name of SENTENCE_NUMBERS) {
    const value = raw[name];
    if (value === undefined) continue;
    if (positive(value)) numbers[name] = value;
    else lost.push(name);
  }
  const lists: Readonly<Record<SentenceChoice, readonly string[]>> = { every: Object.keys(SENTENCE_EVERY), side: SENTENCE_SIDES, frame: SENTENCE_FRAMES, signal: SENTENCE_SIGNALS };
  const choices: Partial<Record<SentenceChoice, string>> = {};
  for (const name of SENTENCE_CHOICES) {
    const value = raw[name];
    if (value === undefined) continue;
    const kept = oneOf(lists[name], value);
    if (kept) choices[name] = kept;
    else lost.push(name);
  }
  const known = new Set<string>(["template", "market", ...SENTENCE_NUMBERS, ...SENTENCE_CHOICES]);
  /* A field the schema does not name: what was left is not the engine's draft. */
  if (Object.keys(raw).some((key) => !known.has(key))) return { ok: false, lost };
  if (lost.length > 0) return { ok: false, lost };
  return { ok: true, draft: { template, market, ...numbers, ...(choices as Pick<SentenceDraft, SentenceChoice>) } };
}

// ---------- The draft → a bot ----------

/** A market as the check reads it: the venue's own facts now. */
export type SentenceMarket = Readonly<{
  coin: string;
  szDecimals: number;
  maxLeverage: number;
  /** The mark now; null — not read. */
  price: number | null;
  /** This hour's funding rate (above zero — longs pay); null — not read. */
  fundingPerHour: number | null;
  /** Open interest and the day's volume in dollars, when read: a market too thin for a bot is refused (`allow.ts`). */
  openInterestUsd?: number;
  dayVolumeUsd?: number;
}>;

/** A grid as the app plans it — the fields of `lib/trading/algo/grid.ts`'s plan the engine counts from. */
export type SentenceGridPlan = Readonly<{ side: "long" | "short"; lines: readonly number[]; size: number; cap: number; szDecimals: number; stopBelow: number; stopAbove: number }>;
export type SentenceGridInput = Readonly<{ side: "long" | "short"; lower: number; upper: number; lines: number; spacing: "arithmetic"; perOrderUsd: number; cap: null; szDecimals: number }>;

/** The grid's own arithmetic and its template's values, handed in by the caller (`lib/sentence/grid.ts`). */
export type SentenceGridRules = Readonly<{
  /** The plan, or why there is none — the grid's own codes (`GridProblem`). `makerRate` — one side's whole fee. */
  plan(input: SentenceGridInput, price: number, rates: Readonly<{ makerRate: number; leverage: number; maxLeverage: number }>): Readonly<{ plan: SentenceGridPlan | null; problem: string | null }>;
  /** The range around the price when the person names none. */
  range(price: number, szDecimals: number): Readonly<{ lower: number; upper: number }>;
  lines: Readonly<{ min: number; max: number; default: number }>;
  /** What each order is worth when the person names no amount: the grid's own value. */
  perOrderUsd: number;
}>;

export type SentenceFacts = Readonly<{
  /** The venue's markets, with their facts now. */
  markets: readonly SentenceMarket[];
  /** A bot's whole fee on one order, as fractions: an entry that rests, and one that takes (every exit). */
  rates: Readonly<{ maker: number; taker: number }>;
  /** The market's 30-day average funding an hour, when read: counted instead of this hour's. */
  fundingAvg?: number | null;
  /** Whose run it would be — Practice and the page before a wallet hand in stand-ins. */
  account: string;
  agent: string;
  network: MandateNetwork;
  chainId: number;
  runId: string;
  now: number;
  /** When the bot's key ends; without one — 30 days from now. */
  keyValidUntil?: number;
  /** With the account's value and its other runs the launch is checked whole (`launchProblem`): the key's sum, one market one run. */
  accountValueUsd?: number;
  runs?: readonly ActiveRun[];
  grid?: SentenceGridRules;
}>;

/** What the card names: said by the person, or set by the template. */
export const SENTENCE_FIELDS = ["amount", "every", "buys", "cap", "stop", "maxLoss", "range", "lines", "leverage", "side", "perTrade", "frame", "signal"] as const;
export type SentenceField = (typeof SENTENCE_FIELDS)[number];

/** Every reason the engine gives, as codes: the page has words for each, in every language (`tests/sentence.test.mjs`). */
export const SENTENCE_REFUSALS = [
  "MARKET_UNKNOWN",
  "MARKET_DEX",
  "MARKET_THIN",
  "NO_PRICE",
  "LEVERAGE",
  "BELOW_MINIMUM",
  "EVERY",
  "BUYS",
  "TOTAL",
  "HORIZON",
  "CAP",
  "STOP_LINE",
  "STOP_DROP",
  "PER_TRADE",
  "LOSS_SMALL",
  "RANGE",
  "OUTSIDE",
  "LINES",
  "TOO_DENSE",
  "FEES",
  "NO_GRID",
  "WORST_CASE",
  "HOLDS",
  "ACCOUNT",
  "MARKET_TAKEN",
  "MANDATE",
] as const;
export type SentenceRefusalCode = (typeof SENTENCE_REFUSALS)[number];

/** One reason a bot cannot be made as said — a code and its numbers; the page writes the sentence. */
export type SentenceRefusal = Readonly<{ code: SentenceRefusalCode; values?: Readonly<Record<string, string | number>> }>;

type Common = Readonly<{
  coin: string;
  szDecimals: number;
  /** The price the numbers were counted at. */
  price: number;
  leverage: number;
  mandate: MandateV2;
  risk: LaunchRisk;
  /** Days the mandate lasts. */
  days: number;
  /** What the template set because the person did not say it. */
  assumed: readonly SentenceField[];
}>;

export type SentenceBot =
  | (Common & Readonly<{ template: "dca"; params: DcaParams; budgetUsd: number }>)
  | (Common & Readonly<{ template: "trend"; params: TrendParams }>)
  | (Common & Readonly<{ template: "grid"; params: SentenceGridInput; plan: SentenceGridPlan; stopLine: number }>);

export type SentenceAnswer = Readonly<{ ok: true; bot: SentenceBot }> | Readonly<{ ok: false; refusals: readonly SentenceRefusal[] }>;

const DAY = 86_400_000;
const whole = (v: number) => Number.isInteger(v);
const round2 = (v: number) => Math.round(v * 100) / 100;

/** The venue's market a draft names: by its ticker, any case — or a «k» market by its coin («PEPE» → kPEPE). */
export function marketOf(name: string, markets: readonly SentenceMarket[]): SentenceMarket | null {
  const asked = name.toLowerCase();
  return markets.find((m) => m.coin === name) ?? markets.find((m) => m.coin.toLowerCase() === asked) ?? markets.find((m) => /^k[A-Z]/.test(m.coin) && m.coin.slice(1).toLowerCase() === asked) ?? null;
}

/** Why a bot may not be asked for this market — or the market. */
function marketCheck(name: string, markets: readonly SentenceMarket[]): SentenceMarket | SentenceRefusal {
  /* A HIP-3 market («xyz:TSLA»): DCA, Trend and the grid trade Hyperliquid's own perps only (`BOT_RULES`, `dexes`). */
  if (name.includes(":") || dexOf(name) !== "") return { code: "MARKET_DEX", values: { market: name } };
  const market = marketOf(name, markets);
  if (!market || !marketNameAllowed(market.coin)) return { code: "MARKET_UNKNOWN", values: { market: name } };
  if (dexOf(market.coin) !== "") return { code: "MARKET_DEX", values: { market: market.coin } };
  const thin = (market.openInterestUsd !== undefined && !(market.openInterestUsd >= OWN_PERPS.openInterestUsd)) || (market.dayVolumeUsd !== undefined && !(market.dayVolumeUsd >= OWN_PERPS.dayVolumeUsd));
  return thin ? { code: "MARKET_THIN", values: { market: market.coin } } : market;
}

/**
 * The leverage a run takes: the person's, within the bot's ceiling and the market's — unsaid, the bot's own and never
 * above 2×. A grid's ceiling is the market's own: any whole number up to it.
 */
function leverageOf(template: SentenceTemplate, said: number | undefined, market: SentenceMarket): Readonly<{ leverage: number; refusal: SentenceRefusal | null }> {
  const rule = BOT_RULES[template];
  const max = Math.max(1, Math.min(rule.maxLeverage, Math.floor(market.maxLeverage)));
  if (said === undefined) return { leverage: Math.min(rule.leverage, DEFAULT_LEVERAGE, max), refusal: null };
  if (!whole(said) || said < 1 || said > max) return { leverage: said, refusal: { code: "LEVERAGE", values: { asked: said, max, bot: template } } };
  return { leverage: said, refusal: null };
}

/** The loss limit a run takes when the person names none: its worst case, and no less than lets it hold what it may (a twentieth of it). */
const lossFor = (risk: LaunchRisk | null, holdsUsd: number): number => Math.max(risk ? Math.ceil(risk.usd) : 0, Math.ceil(holdsUsd / MANDATE.notionalPerLoss));

/** The mandate's own check as the page's reasons: the worst case, the key's sum, a market taken — or its code. */
function launchRefusal(mandate: MandateV2, risk: LaunchRisk | null, facts: SentenceFacts): SentenceRefusal | null {
  const problem = launchProblem(mandate, { risk, runs: facts.runs ?? [], revoked: new Set(), accountValueUsd: facts.accountValueUsd ?? Number.POSITIVE_INFINITY, now: facts.now });
  if (!problem) return null;
  if (problem.code === "RISK" && risk) return { code: "WORST_CASE", values: { worst: round2(Math.max(risk.usd, mandate.riskPerTradeUsd + risk.gap)), limit: mandate.maxLossUsd } };
  /* What it may hold is at most 20 × its loss limit (`MANDATE.notionalPerLoss`): a limit the person named too small for it. */
  if (problem.code === "NOTIONAL" && risk) return { code: "HOLDS", values: { holds: Math.ceil(risk.notional), limit: mandate.maxLossUsd, need: lossFor(risk, risk.notional) } };
  if (problem.code === "KEY_LOSS") return { code: "ACCOUNT", values: { limit: mandate.maxLossUsd, account: round2(facts.accountValueUsd ?? 0) } };
  if (problem.code === "MARKET_TAKEN") return { code: "MARKET_TAKEN", values: { market: mandate.markets[0] ?? "" } };
  return { code: "MANDATE", values: { code: problem.code } };
}

const mandateFor = (facts: SentenceFacts, coin: string, input: Readonly<{ bot: SentenceTemplate; version: number; params: unknown; maxLossUsd: number; stopLine: number | null; days: number; maxNotionalUsd: number; maxLeverage: number; riskPerTradeUsd?: number }>): MandateV2 => {
  const days = Math.min(MANDATE.maxMs / DAY, Math.max(1, Math.ceil(input.days)));
  const keyValidUntil = facts.keyValidUntil ?? facts.now + MANDATE.maxMs;
  return draftMandate({
    account: facts.account,
    agent: facts.agent,
    network: facts.network,
    chainId: facts.chainId,
    runId: facts.runId,
    strategy: { id: input.bot, version: input.version, paramsHash: paramsHash(input.params) },
    maxLossUsd: input.maxLossUsd,
    stopLine: input.stopLine,
    markets: [coin],
    now: facts.now,
    keyValidUntil,
    validUntil: facts.now + days * DAY,
    maxNotionalUsd: Math.min(input.maxNotionalUsd, input.maxLossUsd * MANDATE.notionalPerLoss),
    maxLeverage: input.maxLeverage,
    /* Above the bot's own leverage only by the person's word: here, the number they typed. */
    leverageConfirmed: input.maxLeverage > BOT_RULES[input.bot].leverage,
    ...(input.riskPerTradeUsd !== undefined ? { riskPerTradeUsd: input.riskPerTradeUsd } : {}),
  });
};

/**
 * A draft as a bot: its parameters, its worst case and its mandate — or every reason it cannot be one. `facts` — the
 * venue's markets now, a bot's fees, and whose run it would be.
 */
export function sentenceBot(draft: SentenceDraft, facts: SentenceFacts): SentenceAnswer {
  const found = marketCheck(draft.market, facts.markets);
  if ("code" in found) return { ok: false, refusals: [found] };
  const market = found;
  const price = market.price;
  if (price === null || !(price > 0)) return { ok: false, refusals: [{ code: "NO_PRICE", values: { market: market.coin } }] };
  const refusals: SentenceRefusal[] = [];
  const refuse = (code: SentenceRefusalCode, values?: Readonly<Record<string, string | number>>) => void (refusals.some((r) => r.code === code) || refusals.push({ code, ...(values ? { values } : {}) }));
  const assumed: SentenceField[] = [];
  const or = <T>(said: T | undefined, field: SentenceField, fallback: T): T => {
    if (said !== undefined) return said;
    assumed.push(field);
    return fallback;
  };
  const { coin, szDecimals } = market;
  const funding = facts.fundingAvg ?? market.fundingPerHour ?? 0;
  const px = (v: number) => Number(wirePrice(v, szDecimals));

  if (draft.template === "dca") {
    const lev = leverageOf("dca", draft.leverage, market);
    if (lev.refusal) refusals.push(lev.refusal);
    const amountUsd = or(draft.amountUsd, "amount", SENTENCE.amountUsd);
    if (amountUsd < MIN_ORDER_USD - 1e-9) refuse("BELOW_MINIMUM", { asked: amountUsd, min: MIN_ORDER_USD });
    const everyHours = SENTENCE_EVERY[or(draft.every, "every", "day")];
    /* The buys the person said; or as many as the sum they named pays for; or the template's: a month of them at most. */
    let buys: number;
    if (draft.buys !== undefined) buys = draft.buys;
    else if (draft.totalUsd !== undefined) {
      buys = Math.floor(draft.totalUsd / amountUsd + 1e-9);
      if (buys < 1) refuse("TOTAL", { total: draft.totalUsd, amount: amountUsd });
    } else {
      assumed.push("buys");
      buys = Math.max(1, Math.min(DCA_START.buys, Math.floor((DCA.horizonDaysMax * 24) / everyHours)));
    }
    const preset = dcaDefaults(price, szDecimals);
    const priceCap = or(draft.capPrice, "cap", preset.priceCap);
    let stopLine = preset.stopLine;
    if (draft.stopPrice !== undefined) stopLine = draft.stopPrice;
    else if (draft.stopDropPct !== undefined) {
      if (draft.stopDropPct >= 100) refuse("STOP_DROP", { asked: draft.stopDropPct });
      else stopLine = px(price * (1 - draft.stopDropPct / 100));
    } else assumed.push("stop");
    const params: DcaParams = { coin, szDecimals, amountUsd, everyHours, buys, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap, stopLine };
    const own = refusals.some((r) => r.code === "TOTAL") ? null : dcaProblem(params, price);
    if (own === "BUYS") refuse("BUYS", { asked: buys, max: DCA.buysMax });
    else if (own === "HORIZON") refuse("HORIZON", { days: DCA.horizonDaysMax, asked: Math.ceil((buys * everyHours) / 24) });
    else if (own === "STOP_LINE") refuse("STOP_LINE", { stop: stopLine, price: px(price) });
    else if (own === "BELOW_MINIMUM" || own === "AMOUNT") refuse("BELOW_MINIMUM", { asked: amountUsd, min: MIN_ORDER_USD });
    else if (own) refuse(own === "NO_PRICE" ? "NO_PRICE" : own === "CAP" ? "CAP" : own === "EVERY" ? "EVERY" : "MANDATE", own === "DIPS" ? { code: own } : undefined);
    if (refusals.length) return { ok: false, refusals };
    const risk = dcaRisk(params, { entryRate: facts.rates.maker, exitRate: facts.rates.taker, fundingPerHour: funding });
    const maxLossUsd = or(draft.maxLossUsd, "maxLoss", lossFor(risk, dcaHeld(params)));
    const days = dcaHours(params) / 24 + 1;
    const mandate = mandateFor(facts, coin, { bot: "dca", version: DCA_VERSION, params, maxLossUsd, stopLine, days, maxNotionalUsd: dcaHeld(params), maxLeverage: lev.leverage });
    const launch = launchRefusal(mandate, risk, facts);
    if (launch || !risk) return { ok: false, refusals: [launch ?? { code: "STOP_LINE", values: { stop: stopLine, price: px(price) } }] };
    return { ok: true, bot: { template: "dca", coin, szDecimals, price, leverage: lev.leverage, params, budgetUsd: dcaBudget(params), mandate, risk, days: Math.ceil(days), assumed } };
  }

  if (draft.template === "trend") {
    const lev = leverageOf("trend", draft.leverage, market);
    if (lev.refusal) refusals.push(lev.refusal);
    else if (draft.leverage === undefined) assumed.push("leverage");
    /* One of the two said gives the other by the mandate's own share (a tenth); neither — the template's $5 and $50. */
    const riskPerTradeUsd = draft.riskPerTradeUsd ?? (draft.maxLossUsd !== undefined ? round2(draft.maxLossUsd * MANDATE.perTradeShare) : SENTENCE.riskPerTradeUsd);
    const maxLossUsd = draft.maxLossUsd ?? round2(riskPerTradeUsd / MANDATE.perTradeShare);
    if (draft.riskPerTradeUsd === undefined) assumed.push("perTrade");
    if (draft.maxLossUsd === undefined) assumed.push("maxLoss");
    if (riskPerTradeUsd > maxLossUsd + 1e-9) refuse("PER_TRADE", { risk: riskPerTradeUsd, limit: maxLossUsd });
    const params: TrendParams = {
      coin,
      szDecimals,
      frame: or(draft.frame, "frame", TREND_START.frame),
      mode: or(draft.signal, "signal", TREND_START.mode),
      lookback: SENTENCE.lookback,
      atrStop: SENTENCE.atrStop,
      trail: TREND_START.trail,
      sides: or(draft.side, "side", TREND_START.sides),
      riskPerTradeUsd,
      leverage: lev.leverage,
      maxNotionalUsd: trendNotional(maxLossUsd),
      takerRate: facts.rates.taker,
    };
    if (!lev.refusal) {
      const own = trendProblem(params);
      /* Its loss limit lets it hold less than one $10 order: it could never trade. */
      if (own === "NOTIONAL" || own === "RISK") refuse("LOSS_SMALL", { limit: maxLossUsd, min: MIN_ORDER_USD / MANDATE.notionalPerLoss });
      else if (own) refuse("MANDATE", { code: own });
    }
    if (refusals.length) return { ok: false, refusals };
    const days = SENTENCE.days;
    const risk = trendRisk({ riskPerTradeUsd, maxNotionalUsd: params.maxNotionalUsd, fundingUsd: fundingAllowance({ side: "long", ratePerHour: Math.abs(funding), hours: days * 24, notional: params.maxNotionalUsd }) });
    const mandate = mandateFor(facts, coin, { bot: "trend", version: TREND_VERSION, params, maxLossUsd, stopLine: null, days, maxNotionalUsd: params.maxNotionalUsd, maxLeverage: lev.leverage, riskPerTradeUsd });
    const launch = launchRefusal(mandate, risk, facts);
    if (launch) return { ok: false, refusals: [launch] };
    return { ok: true, bot: { template: "trend", coin, szDecimals, price, leverage: lev.leverage, params, mandate, risk, days, assumed } };
  }

  const rules = facts.grid;
  if (!rules) return { ok: false, refusals: [{ code: "NO_GRID" }] };
  const lev = leverageOf("grid", draft.leverage, market);
  if (lev.refusal) refusals.push(lev.refusal);
  else if (draft.leverage === undefined) assumed.push("leverage");
  /* A grid goes one way; «both» is a trend's word. */
  const side = draft.side === "long" || draft.side === "short" ? draft.side : (assumed.push("side"), "long" as const);
  const perOrderUsd = or(draft.amountUsd, "amount", rules.perOrderUsd);
  if (perOrderUsd < MIN_ORDER_USD - 1e-9) refuse("BELOW_MINIMUM", { asked: perOrderUsd, min: MIN_ORDER_USD });
  let range = rules.range(price, szDecimals);
  if (draft.lower !== undefined && draft.upper !== undefined) range = { lower: Math.min(draft.lower, draft.upper), upper: Math.max(draft.lower, draft.upper) };
  else if (draft.lower !== undefined || draft.upper !== undefined) refuse("RANGE");
  else assumed.push("range");
  const lines = or(draft.lines, "lines", rules.lines.default);
  if (!whole(lines) || lines < rules.lines.min || lines > rules.lines.max) refuse("LINES", { asked: lines, min: rules.lines.min, max: rules.lines.max });
  if (refusals.length) return { ok: false, refusals };
  const params: SentenceGridInput = { side, lower: range.lower, upper: range.upper, lines, spacing: "arithmetic", perOrderUsd, cap: null, szDecimals };
  const planned = rules.plan(params, price, { makerRate: facts.rates.maker, leverage: lev.leverage, maxLeverage: market.maxLeverage });
  if (!planned.plan || planned.problem) {
    const p = planned.problem;
    if (p === "OUTSIDE") refuse("OUTSIDE", { price: px(price), lower: range.lower, upper: range.upper });
    else if (p === "BELOW_MINIMUM" || p === "NO_AMOUNT") refuse("BELOW_MINIMUM", { asked: perOrderUsd, min: MIN_ORDER_USD });
    else if (p === "LINES") refuse("LINES", { asked: lines, min: rules.lines.min, max: rules.lines.max });
    else if (p === "RANGE" || p === "TOO_DENSE" || p === "FEES" || p === "NO_PRICE") refuse(p);
    else refuse("MANDATE", { code: p ?? "PLAN" });
    return { ok: false, refusals };
  }
  const plan = planned.plan;
  const stopLine = side === "long" ? plan.stopBelow : plan.stopAbove;
  const entries = gridEntries({ side, lines: plan.lines, size: plan.size, cap: plan.cap });
  const days = SENTENCE.days;
  const notional = entries.reduce((sum, e) => sum + e.price * e.size, 0);
  const toStop = entriesRisk({ side, entries, stopLine, entryRate: facts.rates.maker, exitRate: facts.rates.taker, fundingUsd: fundingAllowance({ side, ratePerHour: funding, hours: days * 24, notional }) });
  /*
   * At a leverage whose liquidation comes before the stop line the stop never fires: the margin of the orders
   * filled by then, the fees to open in and the funding go — of every way the price can run through the range from where
   * it is, the one that loses the most (`gridWorst`). The mandate checks each order to the stop line, so its worst never
   * counts less than that either: the larger of the two.
   */
  const fundingOf = (worth: number) => fundingAllowance({ side, ratePerHour: funding, hours: days * 24, notional: worth });
  const ways = toStop ? gridWorst({ side, lines: plan.lines, size: plan.size, held: entries.length, price, stopLine, leverage: lev.leverage, maxLeverage: market.maxLeverage, entryRate: facts.rates.maker, fundingShare: fundingOf(1) }) : null;
  const lost = ways?.liquidated?.loss ?? 0;
  const risk = toStop && lost > toStop.usd ? { ...toStop, usd: lost } : toStop;
  /* What a grid may hold: every slot filled, each order raised to the lot (2 %), and one $10 order more. */
  const holdsUsd = Math.ceil(notional * 1.02 + MIN_ORDER_USD);
  const maxLossUsd = or(draft.maxLossUsd, "maxLoss", lossFor(risk, holdsUsd));
  const mandate = mandateFor(facts, coin, { bot: "grid", version: SENTENCE.gridVersion, params, maxLossUsd, stopLine, days, maxNotionalUsd: holdsUsd, maxLeverage: lev.leverage });
  const launch = launchRefusal(mandate, risk, facts);
  if (launch || !risk) return { ok: false, refusals: [launch ?? { code: "RANGE" }] };
  return { ok: true, bot: { template: "grid", coin, szDecimals, price, leverage: lev.leverage, params, plan, stopLine, mandate, risk, days, assumed } };
}
