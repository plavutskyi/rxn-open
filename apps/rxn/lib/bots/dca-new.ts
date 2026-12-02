/**
 * The new DCA on one screen: its ready DCAs, the fields as typed made into the engine's parameters, and each
 * tested on the market's last 30 days — what it would have put in, held and made, and where each buy filled, for the
 * chart's dots. Every figure is the DCA engine's own (`engine/bots/dca.ts`) run on history (`engine/backtest.ts`): the
 * same steps Demo and RXN's server run. A simulation, never a promise.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { backtest, FRAME_MS, type Bar, type FundingRow } from '../../engine/backtest.ts';
import { DCA, dcaBudget, dcaDefaults, dcaHeld, dcaHours, dcaProblem, dcaRisk, dcaSimBot, dipLevels, type DcaParams, type DcaProblem } from '../../engine/bots/dca.ts';
import type { LaunchRisk } from '../../engine/mandate.ts';
import { wirePrice } from '../../engine/market.ts';
import { gapReserveUsd } from '../../engine/server-bots.ts';

export const DCA_PRESET_IDS = ['daily', 'dips', 'weekly'] as const;
export type DcaPresetId = (typeof DCA_PRESET_IDS)[number];

/** What each ready DCA buys: dollars a buy, how often, how many — and the dips, where it has them. Each fits a $100 loss limit with room, at a high funding too. */
export const DCA_PRESETS: Readonly<Record<DcaPresetId, Readonly<{ amountUsd: number; everyHours: number; buys: number; dipSteps: number; dipShare: number; dipMultiplier: number }>>> = {
  daily: { amountUsd: 10, everyHours: 24, buys: 25, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1 },
  dips: { amountUsd: 10, everyHours: 24, buys: 20, dipSteps: 3, dipShare: 0.05, dipMultiplier: 1.5 },
  weekly: { amountUsd: 25, everyHours: 168, buys: 4, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1 },
};

/** The fields as typed: strings where the person types, the period and dips as picked. */
export type NewDcaFields = Readonly<{
  preset: DcaPresetId | null;
  amount: string;
  everyHours: number;
  buys: string;
  dips: boolean;
  dipSteps: number;
  /** Percent, as typed. */
  dipShare: string;
  dipMultiplier: string;
  /** Empty — the engine's default (`dcaDefaults`): 10 % above the price, 15 % below it. */
  cap: string;
  stopLine: string;
}>;

export const NEW_DCA: NewDcaFields = fieldsOfPreset('daily');

/** A ready DCA's fields. */
export function fieldsOfPreset(id: DcaPresetId): NewDcaFields {
  const p = DCA_PRESETS[id];
  return { preset: id, amount: String(p.amountUsd), everyHours: p.everyHours, buys: String(p.buys), dips: p.dipSteps > 0, dipSteps: Math.max(1, p.dipSteps), dipShare: String(p.dipShare * 100), dipMultiplier: String(p.dipMultiplier), cap: '', stopLine: '' };
}

/** A typed number — a comma or a dot for the decimals — or null while it is not one. */
export function typed(v: string): number | null {
  const s = v.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type NewDca = Readonly<{
  params: DcaParams | null;
  problem: DcaProblem | null;
  /** Every dollar it may put in, the most it may hold (its stop is sized to it) and its horizon in days. */
  budget: number | null;
  holds: number | null;
  days: number | null;
  /** Its worst case at the stop line with every fee, a gap and the funding: the loss limit it starts with. */
  worst: number | null;
  /** That worst case whole, as the engine counts it — what a start's limits are checked against. */
  risk: LaunchRisk | null;
  /** Where the dips would buy under a first buy at the price now. */
  dips: readonly Readonly<{ step: number; price: number; usd: number }>[];
}>;

/** The fields made into the engine's parameters at the price now, with what they come to. */
export function newDcaOf(fields: NewDcaFields, terms: Readonly<{ coin: string; price: number | null; szDecimals: number; rates: Readonly<{ entryRate: number; exitRate: number; fundingPerHour: number }> }>): NewDca {
  const price = terms.price;
  const defaults = price ? dcaDefaults(price, terms.szDecimals) : null;
  const round = (v: number) => Number(wirePrice(v, terms.szDecimals));
  const cap = typed(fields.cap);
  const stop = typed(fields.stopLine);
  const params: DcaParams = {
    coin: terms.coin,
    szDecimals: terms.szDecimals,
    amountUsd: typed(fields.amount) ?? 0,
    everyHours: fields.everyHours,
    buys: Math.round(typed(fields.buys) ?? 0),
    dipSteps: fields.dips ? fields.dipSteps : 0,
    dipShare: (typed(fields.dipShare) ?? 0) / 100,
    dipMultiplier: typed(fields.dipMultiplier) ?? 1,
    priceCap: cap !== null ? round(cap) : (defaults?.priceCap ?? 0),
    stopLine: stop !== null ? round(stop) : (defaults?.stopLine ?? 0),
  };
  const problem = dcaProblem(params, price);
  if (problem) return { params: null, problem, budget: null, holds: null, days: null, worst: null, risk: null, dips: [] };
  const risk = dcaRisk(params, terms.rates);
  return {
    params,
    problem: null,
    budget: dcaBudget(params),
    holds: dcaHeld(params),
    days: dcaHours(params) / 24,
    worst: risk ? risk.usd : null,
    risk,
    dips: price ? dipLevels(params, price) : [],
  };
}

/** Room over the page's own count: the server counts the start at its own rates and the funding of the hour, not the 30 days' average. */
export const DCA_LOSS_ROOM = 1.05;

/**
 * A whole dollar loss limit over the worst case and RXN's server's own reserve for a gap past the stop on what it may
 * hold (`serverBotRefusal`), with a little room for the server's own rates: what the start signs — the same in Demo and
 * 24/7, so the server does not refuse what the page showed.
 */
export const dcaLossLimit = (worst: number | null, holds: number | null): number | null =>
  worst !== null && holds !== null && Number.isFinite(worst) && worst > 0 ? Math.ceil((worst + gapReserveUsd(holds)) * DCA_LOSS_ROOM + 1e-9) : null;

export type DcaTested = Readonly<{
  /** Dollars it put in, what it held at the end at the close, and the result as a share of what it put in. */
  invested: number;
  value: number;
  result: number;
  /** Its average buy price, and buying it all at once at the start instead. */
  average: number | null;
  hold: number;
  buys: number;
  /** Each buy: when and at what price — the chart's dots. */
  fills: readonly Readonly<{ t: number; price: number }>[];
  ended: string | null;
  days: number;
}>;

/**
 * The DCA on the market's last 30 days of hourly candles: its cap and stop line moved with the price to where they would
 * have stood at the start (the same shares of the price), its steps at each hour's open, its fills at the engine's own
 * prices with every fee and the funding. Null — too little history for its first buy.
 */
export function dcaTest(params: DcaParams, price: number, hist: Readonly<{ bars: readonly Bar[]; funding: readonly FundingRow[] }>, days = 30): DcaTested | null {
  if (hist.bars.length === 0 || !(price > 0)) return null;
  const to = hist.bars[hist.bars.length - 1]!.t + FRAME_MS['1h'];
  const from = to - days * 86_400_000;
  const first = hist.bars.find((b) => b.t >= from);
  if (!first) return null;
  const scale = first.o / price;
  const p: DcaParams = { ...params, priceCap: Number(wirePrice(params.priceCap * scale, params.szDecimals)), stopLine: Number(wirePrice(params.stopLine * scale, params.szDecimals)) };
  const bot = dcaSimBot(p);
  const fills: { t: number; price: number }[] = [];
  let invested = 0;
  let coins = 0;
  const inside = {
    onBar: (c: Parameters<typeof bot.onBar>[0]) => c.t >= from && bot.onBar(c),
    onFill: (fill: Parameters<typeof bot.onFill>[0], ctx: Parameters<typeof bot.onFill>[1]) => {
      if (fill.side === 'buy') {
        fills.push({ t: fill.t, price: fill.price });
        invested += fill.price * fill.size;
        coins += fill.size;
      }
      bot.onFill(fill, ctx);
    },
  };
  const report = backtest({ bars: hist.bars, funding: hist.funding, bot: inside, step: FRAME_MS['1h'], from });
  const value = report.endCoins * report.endPrice;
  const result = invested > 0 ? report.net / invested : 0;
  return {
    invested,
    value,
    result,
    average: coins > 0 ? invested / coins : null,
    hold: report.marketMove,
    buys: fills.length,
    fills,
    ended: report.ended,
    days,
  };
}

/** The periods a DCA buys on, in hours: the engine's own list. */
export const DCA_EVERY: readonly number[] = DCA.everyHours;
