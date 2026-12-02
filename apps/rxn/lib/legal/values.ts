/**
 * The figures the legal texts state, read from the code that charges them — never written by hand in a text, so
 * a fee changed in the engine or the deployment changes in the Terms with it. The bridge's rates are the deployment's
 * (`RXN_BRIDGE_*`, read as the page is built: 0 without a fee recipient), the AGG rate on a buy the deployment's preview
 * rate (AGG's live quote states the one charged). Formatted in the page's language.
 *
 * The bridge's and AGG's own modules stay behind their doors (`tests/door.test.mjs`, the AGG route test): the few lines
 * that read their settings are repeated here, and `legal.test.mjs` holds them to `lib/bridge/fees.ts` and
 * `lib/predictions/agg/settings.ts` for every kind of value.
 *
 * Server only (it reads the deployment). Relative imports only.
 */
import type { Locale } from '../../i18n/config.ts';
import { formatOf } from '../../i18n/format.ts';
import { AGENT } from '../agents/rules.ts';
import { BUILDER_ADDRESS, BUILDER_CEILING_BPS, HYPERLIQUID_BASE, KEY_DAYS, LEVERAGE, PRACTICE_BALANCE } from '../docs.ts';
import { FEE_TENTHS } from '../landing.ts';
import { PARTNER, termMonthsOf } from '../partners/rules.ts';
import { CONTACT, MIN_AGE } from './pages.ts';

/** Every name a text may put in braces besides the operator's facts (`OWNER`). */
export const VALUE_NAMES = [
  'builderFee',
  'growthFee',
  'algoFee',
  'postOnlyFee',
  'builderCeiling',
  'builderAddress',
  'hlTaker',
  'hlMaker',
  'keyDaysMax',
  'consentAbove',
  'swapFee',
  'bridgeFee',
  'aggFee',
  'aggMax',
  'aggVenues',
  'partnerShare',
  'partnerMonths',
  'creatorShare',
  'practiceBalance',
  'email',
  'x',
  'xName',
  'channel',
  'channelName',
  'chat',
  'chatName',
  'minAge',
] as const;
export type ValueName = (typeof VALUE_NAMES)[number];

/** `lib/predictions/agg/ticket.ts` `FEE_BIPS_DEFAULT` and `settings.ts` `MAX_USD_DEFAULT`, `MAX_USD_CEILING`. */
export const AGG_FEE_DEFAULT_BIPS = 50;
export const AGG_MAX_DEFAULT_USD = 25;
const AGG_MAX_CEILING_USD = 10_000;

const clean = (value: string | undefined): string | null => {
  const text = value?.trim();
  return text ? text : null;
};

/** The most one AGG order may spend through RXN on this deployment (`RXN_AGG_MAX_USD`), as `aggSettings` reads it. */
export function aggMaxOf(env: Readonly<Record<string, string | undefined>>): number {
  const raw = clean(env.RXN_AGG_MAX_USD);
  const n = Number(raw);
  return raw === null ? AGG_MAX_DEFAULT_USD : Number.isFinite(n) && n >= 1 ? Math.min(n, AGG_MAX_CEILING_USD) : 0;
}

/** RXN's preview rate on an AGG buy (`RXN_AGG_FEE_BIPS`), as `aggSettings` reads it. */
export function aggFeeOf(env: Readonly<Record<string, string | undefined>>): number {
  const raw = Number(clean(env.RXN_AGG_FEE_BIPS) ?? NaN);
  return Number.isInteger(raw) && raw >= 0 && raw <= 500 ? raw : AGG_FEE_DEFAULT_BIPS;
}

/** `lib/predictions/agg/settings.ts` `DEFAULT_VENUES`: every venue AGG lists as active, Hyperliquid aside. */
export const AGG_DEFAULT_VENUES = ['kalshi', 'polymarket', 'limitless', 'opinion', 'predict', 'pred', 'tiprun', 'probable', 'myriad', 'novig', 'prophetx', 'betdex'] as const;
const VENUE = /^[a-z][a-z0-9_.-]{1,31}$/;
/** How a venue's id reads as a name. */
const VENUE_NAMES: Readonly<Record<string, string>> = { kalshi: 'Kalshi', polymarket: 'Polymarket', limitless: 'Limitless', opinion: 'Opinion', predict: 'Predict', pred: 'Pred', tiprun: 'Tiprun', probable: 'Probable', myriad: 'Myriad', novig: 'Novig', prophetx: 'ProphetX', betdex: 'BetDEX' };

/** The venues a live AGG order may fill on (`RXN_AGG_VENUES`), as `readAggSettings` reads them: none when the list is bad. */
export function aggVenuesOf(env: Readonly<Record<string, string | undefined>>): readonly string[] {
  const given = clean(env.RXN_AGG_VENUES);
  if (given === null) return [...AGG_DEFAULT_VENUES];
  const asked = given.split(',').map((v) => v.trim().toLowerCase());
  return asked.length === 0 || asked.some((v) => !VENUE.test(v)) ? [] : [...new Set(asked)];
}

/** The bridge's rates (`RXN_BRIDGE_*`) as `lib/bridge/fees.ts` `feeConfig` and `feeBps` read them: 0 without a recipient. */
export function bridgeRatesOf(env: Readonly<Record<string, string | undefined>>): Readonly<{ swapBps: number; bridgeBps: number }> {
  const bps = (value: string | undefined) => {
    const text = (value ?? '').trim();
    if (!/^\d{1,3}$/.test(text)) return 0;
    const n = Number(text);
    return n <= 100 ? n : 0;
  };
  const recipient = /^0x[0-9a-fA-F]{40}$/.test(env.RXN_BRIDGE_FEE_RECIPIENT?.trim() ?? '');
  return recipient ? { swapBps: bps(env.RXN_BRIDGE_SWAP_BPS), bridgeBps: bps(env.RXN_BRIDGE_BRIDGE_BPS) } : { swapBps: 0, bridgeBps: 0 };
}

export function legalValues(locale: Locale, env: Readonly<Record<string, string | undefined>> = process.env): Readonly<Record<ValueName, string>> {
  const f = formatOf(locale);
  const pct = (fraction: number) => f.percent(fraction, { maximumFractionDigits: 3 });
  const bridge = bridgeRatesOf(env);
  return {
    builderFee: pct(FEE_TENTHS.standard / 100_000),
    growthFee: pct(FEE_TENTHS.growth / 100_000),
    algoFee: pct(FEE_TENTHS.algo / 100_000),
    postOnlyFee: pct(FEE_TENTHS.postOnly / 100_000),
    builderCeiling: pct(BUILDER_CEILING_BPS / 10_000),
    builderAddress: BUILDER_ADDRESS,
    hlTaker: pct(HYPERLIQUID_BASE.taker / 100),
    hlMaker: pct(HYPERLIQUID_BASE.maker / 100),
    keyDaysMax: f.number(Math.max(...KEY_DAYS.choices)),
    consentAbove: `${f.number(LEVERAGE.consentAbove)}×`,
    swapFee: pct(bridge.swapBps / 10_000),
    bridgeFee: pct(bridge.bridgeBps / 10_000),
    aggFee: pct(aggFeeOf(env) / 10_000),
    aggMax: f.usd(aggMaxOf(env), { maximumFractionDigits: 0 }),
    aggVenues: aggVenuesOf(env).map((v) => VENUE_NAMES[v] ?? v.charAt(0).toUpperCase() + v.slice(1)).join(', ') || '—',
    partnerShare: pct(PARTNER.shareBps / 10_000),
    partnerMonths: f.number(termMonthsOf(env)),
    creatorShare: pct(AGENT.creatorShareBps / 10_000),
    practiceBalance: f.usd(PRACTICE_BALANCE, { maximumFractionDigits: 0 }),
    email: CONTACT.email,
    x: CONTACT.x,
    xName: CONTACT.xName,
    channel: CONTACT.channel,
    channelName: CONTACT.channelName,
    chat: CONTACT.chat,
    chatName: CONTACT.chatName,
    minAge: f.number(MIN_AGE),
  };
}
