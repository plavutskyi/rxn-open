/**
 * Pure Polymarket Protocol V2 order quoting & Builder Program fee math.
 *
 * Zero external dependencies (no viem, no React, no network calls): safe to import from
 * server routes, read-only preview UI, and unit tests without bringing any signing code.
 */

export const POLYGON_CHAIN_ID = 137 as const;
export const PM_TOKEN_DECIMALS = 6 as const;
export const PM_UNIT = 1_000_000n;
export const PM_ZERO_BYTES32 = `0x${'0'.repeat(64)}` as `0x${string}`;

/** Protocol-level caps for Polymarket Builder Program fees (basis points of notional). */
export const PM_MAX_BUILDER_TAKER_BPS = 100 as const; // 1.00%
export const PM_MAX_BUILDER_MAKER_BPS = 50 as const; // 0.50%

/** RXN Golden Middle default builder fees (dynamically overridden by live CLOB profile). */
export const RXN_PM_DEFAULT_TAKER_BPS = 50 as const; // 0.50%
export const RXN_PM_DEFAULT_MAKER_BPS = 10 as const; // 0.10%

/** Minimum marketable order dollar notional & limit share size on Polymarket CLOB. */
export const PM_MIN_MARKET_USD = 1 as const;
export const PM_DEFAULT_MIN_SHARES = 5 as const;

/** Published Polymarket Protocol V2 & legacy CTF contract addresses on Polygon (chainId 137). */
export const PM_V2_CONTRACTS = {
  depositWalletFactory: '0x00000000000Fb5C9ADea0298D729A0CB3823Cc07' as `0x${string}`,
  depositWalletBeacon: '0x7A18EDfe055488A3128f01F563e5B479D92ffc3a' as `0x${string}`,
  depositWalletImplementation: '0x58CA52ebe0DadfdF531Cde7062e76746de4Db1eB' as `0x${string}`,
  pusd: '0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB' as `0x${string}`,
  usdce: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174' as `0x${string}`,
  usdc: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359' as `0x${string}`,
  onramp: '0x93070a847efEf7F70739046A929D47a521F5B8ee' as `0x${string}`,
  offramp: '0x2957922Eb93258b93368531d39fAcCA3B4dC5854' as `0x${string}`,
  ctf: '0x4D97DCd97eC945f40cF65F87097ACe5EA0476045' as `0x${string}`,
  positionManager: '0x006F54F7f9A22e0000CC2AB60031000000ae9fEF' as `0x${string}`,
  standardExchange: '0xE111180000d2663C0091e4f400237545B87B996B' as `0x${string}`,
  negRiskExchange: '0xe2222d279d744050d28e00520010520000310F59' as `0x${string}`,
  negRiskAdapter: '0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296' as `0x${string}`,
  exchangeV3: '0xe3333700cA9d93003F00f0F71f8515005F6c00Aa' as `0x${string}`,
  protocolV2Router: '0x12121212006e4CD160D18e3f00711DA5c3372600' as `0x${string}`,
  autoRedeemOperator: '0xa1200000d0002264C9a1698e001292D00E1b00af' as `0x${string}`,
} as const;

export type PmOrderSide = 'BUY' | 'SELL';
export type PmOrderKind = 'market' | 'limit';
export type PmProtocolVersion = 'v2' | 'ctf';

export function clampBuilderTakerBps(bps: number | null | undefined): number {
  if (typeof bps !== 'number' || !Number.isFinite(bps) || bps < 0) return RXN_PM_DEFAULT_TAKER_BPS;
  return Math.min(PM_MAX_BUILDER_TAKER_BPS, Math.round(bps));
}

export function clampBuilderMakerBps(bps: number | null | undefined): number {
  if (typeof bps !== 'number' || !Number.isFinite(bps) || bps < 0) return RXN_PM_DEFAULT_MAKER_BPS;
  return Math.min(PM_MAX_BUILDER_MAKER_BPS, Math.round(bps));
}

/** Validate & normalize a 32-byte hex builder code (falls back to bytes32(0)). */
export function normalizeBuilderCode(code: string | null | undefined): `0x${string}` {
  if (!code) return PM_ZERO_BYTES32;
  const trimmed = code.trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) return trimmed.toLowerCase() as `0x${string}`;
  return PM_ZERO_BYTES32;
}

/** Snap a 0..1 probability price to the market's tick grid within [tick, 1 - tick]. */
export function snapPriceToTick(price: number, tickSize = 0.01): number | null {
  if (!Number.isFinite(price) || !Number.isFinite(tickSize) || tickSize <= 0 || tickSize >= 0.5) return null;
  const scale = Math.round(1 / tickSize);
  const ticks = Math.round(price * scale);
  const clamped = Math.max(1, Math.min(scale - 1, ticks));
  return Number((clamped / scale).toFixed(6));
}

/**
 * Polymarket protocol taker fee formula (effective Nov 2026):
 *   fee = shares * feeRate * (p * (1 - p))^feeExponent
 * Makers (resting post-only limit orders) pay 0 protocol fee.
 */
export function pmProtocolFeeUsd(
  shares: number,
  price: number,
  feeRate: number,
  feeExponent = 1,
  orderKind: PmOrderKind = 'market',
): number {
  if (orderKind === 'limit') return 0;
  if (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(price) || price <= 0 || price >= 1) return 0;
  if (!Number.isFinite(feeRate) || feeRate <= 0) return 0;
  const exp = Number.isFinite(feeExponent) && feeExponent > 0 ? feeExponent : 1;
  const curve = Math.pow(price * (1 - price), exp);
  return Math.max(0, shares * feeRate * curve);
}

/** Flat builder fee charged by RXN on notional trade value (`notionalUsd * bps / 10_000`). */
export function pmBuilderFeeUsd(notionalUsd: number, bps: number): number {
  if (!Number.isFinite(notionalUsd) || notionalUsd <= 0 || !Number.isFinite(bps) || bps <= 0) return 0;
  return (notionalUsd * bps) / 10_000;
}

export type PmQuoteInput = Readonly<{
  side: PmOrderSide;
  orderKind: PmOrderKind;
  /** Share price in dollars (0..1), e.g. 0.55 for 55c. */
  price: number;
  /** For BUY: USDC notional to spend. Ignored on SELL if shares is given. */
  stakeUsd?: number;
  /** For SELL: number of outcome shares to sell. */
  shares?: number;
  /** Polymarket market protocol fee rate (e.g. 0, 0.01, 0.05). */
  protocolFeeRate?: number;
  /** Polymarket protocol curve exponent (typically 1 or 2). */
  protocolFeeExponent?: number;
  /** Active RXN builder taker fee bps (0..100). */
  builderTakerBps?: number;
  /** Active RXN builder maker fee bps (0..50). */
  builderMakerBps?: number;
  /** Market tick size (default 0.01). */
  tickSize?: number;
  /** Minimum order shares for resting limit orders (default 5). */
  minOrderShares?: number;
}>;

export type PmQuote =
  | Readonly<{
      ok: true;
      side: PmOrderSide;
      orderKind: PmOrderKind;
      price: number;
      shares: number;
      notionalUsd: number;
      protocolFeeUsd: number;
      builderFeeBps: number;
      builderFeeUsd: number;
      totalFeeUsd: number;
      /** Total dollar debit for BUY (notional + fees) or net dollar proceeds for SELL (notional - fees). */
      netUsd: number;
      /** If outcome resolves YES (BUY): max payout ($1 * shares). */
      payoutIfWinUsd: number;
      /** Net profit if outcome resolves in user's favor (BUY). */
      profitIfWinUsd: number;
      /** Max capital at risk on BUY (netUsd). */
      maxLossUsd: number;
      /** Effective gross multiplier (payout / netUsd). */
      effectiveTimes: number;
      /** Base-unit (6 decimals) makerAmount & takerAmount for EIP-712 Order. */
      makerAmountRaw: string;
      takerAmountRaw: string;
      /** How much user saves in USD by using a Maker limit order vs a Market taker order at this size. */
      makerSavingsUsd: number;
    }>
  | Readonly<{
      ok: false;
      reason: 'price' | 'amount' | 'min_notional' | 'min_shares';
      minRequired: number;
    }>;

function toMicro(val: number): bigint {
  return BigInt(Math.max(0, Math.round(val * 1_000_000)));
}

/** Compute exact Polymarket V2 order sizing, protocol fee, RXN builder fee, and EIP-712 base amounts. */
export function quotePolymarketOrder(input: PmQuoteInput): PmQuote {
  const tick = input.tickSize && input.tickSize > 0 ? input.tickSize : 0.01;
  const price = snapPriceToTick(input.price, tick);
  if (price === null) return { ok: false, reason: 'price', minRequired: tick };

  const takerBps = clampBuilderTakerBps(input.builderTakerBps);
  const makerBps = clampBuilderMakerBps(input.builderMakerBps);
  const activeBuilderBps = input.orderKind === 'limit' ? makerBps : takerBps;
  const protoRate = Math.max(0, input.protocolFeeRate ?? 0);
  const protoExp = input.protocolFeeExponent ?? 1;
  const minShares = input.minOrderShares && input.minOrderShares > 0 ? input.minOrderShares : PM_DEFAULT_MIN_SHARES;

  let shares: number;
  let notionalUsd: number;

  if (input.side === 'BUY') {
    const rawUsd = input.stakeUsd ?? 0;
    if (!Number.isFinite(rawUsd) || rawUsd <= 0) return { ok: false, reason: 'amount', minRequired: PM_MIN_MARKET_USD };
    if (input.orderKind === 'market' && rawUsd < PM_MIN_MARKET_USD) {
      return { ok: false, reason: 'min_notional', minRequired: PM_MIN_MARKET_USD };
    }
    shares = Math.floor((rawUsd / price) * 100) / 100;
    if (input.orderKind === 'limit' && shares < minShares) {
      return { ok: false, reason: 'min_shares', minRequired: minShares };
    }
    if (shares <= 0) return { ok: false, reason: 'amount', minRequired: PM_MIN_MARKET_USD };
    notionalUsd = Number((shares * price).toFixed(6));
  } else {
    const rawShares = input.shares ?? 0;
    if (!Number.isFinite(rawShares) || rawShares <= 0) return { ok: false, reason: 'amount', minRequired: 1 };
    shares = Math.floor(rawShares * 100) / 100;
    if (input.orderKind === 'limit' && shares < minShares) {
      return { ok: false, reason: 'min_shares', minRequired: minShares };
    }
    notionalUsd = Number((shares * price).toFixed(6));
  }

  const protocolFeeUsd = Number(pmProtocolFeeUsd(shares, price, protoRate, protoExp, input.orderKind).toFixed(6));
  const builderFeeUsd = Number(pmBuilderFeeUsd(notionalUsd, activeBuilderBps).toFixed(6));
  const totalFeeUsd = Number((protocolFeeUsd + builderFeeUsd).toFixed(6));

  // Compare against a taker order at identical size to transparently show Maker limit savings.
  const takerTotal = pmProtocolFeeUsd(shares, price, protoRate, protoExp, 'market') + pmBuilderFeeUsd(notionalUsd, takerBps);
  const makerTotal = pmBuilderFeeUsd(notionalUsd, makerBps);
  const makerSavingsUsd = Number(Math.max(0, takerTotal - makerTotal).toFixed(4));

  const netUsd = input.side === 'BUY' ? Number((notionalUsd + totalFeeUsd).toFixed(6)) : Number(Math.max(0, notionalUsd - totalFeeUsd).toFixed(6));
  const payoutIfWinUsd = Number(shares.toFixed(6));
  const profitIfWinUsd = Number((payoutIfWinUsd - netUsd).toFixed(6));
  const maxLossUsd = input.side === 'BUY' ? netUsd : 0;
  const effectiveTimes = netUsd > 0 ? Number((payoutIfWinUsd / netUsd).toFixed(3)) : 0;

  const collateralRaw = toMicro(notionalUsd);
  const sharesRaw = toMicro(shares);
  const makerAmountRaw = (input.side === 'BUY' ? collateralRaw : sharesRaw).toString();
  const takerAmountRaw = (input.side === 'BUY' ? sharesRaw : collateralRaw).toString();

  return {
    ok: true,
    side: input.side,
    orderKind: input.orderKind,
    price,
    shares,
    notionalUsd,
    protocolFeeUsd,
    builderFeeBps: activeBuilderBps,
    builderFeeUsd,
    totalFeeUsd,
    netUsd,
    payoutIfWinUsd,
    profitIfWinUsd,
    maxLossUsd,
    effectiveTimes,
    makerAmountRaw,
    takerAmountRaw,
    makerSavingsUsd,
  };
}
