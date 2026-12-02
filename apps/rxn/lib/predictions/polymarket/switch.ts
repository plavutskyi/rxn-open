/**
 * Direct Polymarket Protocol V2 feature switch & server-only Builder Program config.
 *
 * `RXN_PREDICT_POLYMARKET`:
 * - `off`   (default): no Polymarket direct catalog, routes return 404, zero extra CSP origins.
 * - `read`  : live Polymarket catalog, books, Screener, AI Copilot, Cross-Venue Radar (`HL <-> PM`),
 *             and fee-transparent ticket preview (zero browser connect-src needed).
 * - `trade` : full direct non-custodial trading via DepositWallet + Gasless Relayer + Remote Builder Signer
 *             + 0-POL Relay HyperCore <-> Polygon round-trip (only when trading is open on the build).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import {
  clampBuilderMakerBps,
  clampBuilderTakerBps,
  normalizeBuilderCode,
  PM_ZERO_BYTES32,
  RXN_PM_DEFAULT_MAKER_BPS,
  RXN_PM_DEFAULT_TAKER_BPS,
} from '../../../engine/polymarket-quote.ts';

export const PREDICT_POLYMARKET_FLAG = 'RXN_PREDICT_POLYMARKET' as const;

export type PolymarketMode = 'off' | 'read' | 'trade';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Direct Polymarket opens on no build until its proof run shows four things on real money: the same wallet,
 * gas for the way out, a way back without POL, and the right to charge a fee. Until then every word of
 * `RXN_PREDICT_POLYMARKET` reads as `off`: no Polymarket events in the feed, every route 404, no builder signing.
 */
export const DIRECT_POLYMARKET_PROVEN = false;

/** The switch's word as written, before the proof gate: `trade` only where trading is open. */
export function polymarketModeWord(value: string | undefined, trading: boolean): PolymarketMode {
  const word = value?.trim().toLowerCase() ?? '';
  if (word === 'trade') return trading ? 'trade' : 'read';
  if (word === 'read' || word === 'on' || word === 'true' || word === '1') return 'read';
  return 'off';
}

export function polymarketModeOf(value: string | undefined, trading: boolean): PolymarketMode {
  return DIRECT_POLYMARKET_PROVEN ? polymarketModeWord(value, trading) : 'off';
}

export function polymarketServerMode(env: Env): PolymarketMode {
  const trading = env.RXN_PAUSED?.trim().toLowerCase() === 'false';
  return polymarketModeOf(env[PREDICT_POLYMARKET_FLAG], trading);
}

export type PolymarketBuilderCreds = Readonly<{
  apiKey: string;
  secret: string;
  passphrase: string;
  builderCode: string;
}>;

export type PolymarketPublicConfig = Readonly<{
  mode: PolymarketMode;
  builderReady: boolean;
  builderCode: string | null;
  takerBps: number;
  makerBps: number;
}>;

function parseBps(raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) return fallback;
  const n = Number(raw.trim());
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Read server-only Polymarket Builder API credentials; returns null if incomplete. */
export function polymarketBuilderCreds(env: Env): PolymarketBuilderCreds | null {
  const apiKey = env.POLY_BUILDER_API_KEY?.trim() ?? '';
  const secret = env.POLY_BUILDER_SECRET?.trim() ?? '';
  const passphrase = env.POLY_BUILDER_PASSPHRASE?.trim() ?? '';
  const code = normalizeBuilderCode(env.POLY_BUILDER_CODE);
  if (!apiKey || !secret || !passphrase) return null;
  return {
    apiKey,
    secret,
    passphrase,
    builderCode: code === PM_ZERO_BYTES32 ? '' : code,
  };
}

/** Safe, non-secret public configuration sent to the browser ticket and UI. */
export function polymarketPublicConfig(env: Env): PolymarketPublicConfig {
  const mode = polymarketServerMode(env);
  const creds = polymarketBuilderCreds(env);
  const code = normalizeBuilderCode(env.POLY_BUILDER_CODE);
  return {
    mode,
    builderReady: Boolean(creds),
    builderCode: code === PM_ZERO_BYTES32 ? null : code,
    takerBps: clampBuilderTakerBps(parseBps(env.POLY_BUILDER_TAKER_BPS, RXN_PM_DEFAULT_TAKER_BPS)),
    makerBps: clampBuilderMakerBps(parseBps(env.POLY_BUILDER_MAKER_BPS, RXN_PM_DEFAULT_MAKER_BPS)),
  };
}
