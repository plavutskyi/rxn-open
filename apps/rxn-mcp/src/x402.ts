/**
 * x402 — paid data calls: history past the free window and the screener with depth. **Off** unless the
 * server is started with `RXN_MCP_X402=1` and a receiving address; the prices below are proposed, not live.
 * Paid calls never touch trading.
 *
 * The MCP form of x402 as the SDKs carry it (Coinbase CDP «MCP payments», the x402 Foundation's MCP transport): a call
 * without payment answers `isError: true` with the payment required (`x402Version`, `accepts` — scheme, network,
 * amount, asset, payee); the client calls again with the signed payment in `_meta["x402/payment"]`; the server verifies
 * it with a facilitator, does the work, settles only when the work succeeded, and answers with the settlement in
 * `_meta["x402/payment-response"]`. A failed call is never charged.
 *
 * The exact field names follow x402 v2 as the SDKs publish them; check them against the x402 Foundation's spec before
 * this is switched on (the docs were not reachable when it was written).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { CallContext, ToolResult } from './protocol.ts';

export const PAYMENT_META = 'x402/payment';
export const PAYMENT_RESPONSE_META = 'x402/payment-response';

/** What a paid call is. */
export type PaidCall = 'history' | 'screener-depth';

/**
 * Proposed prices (USD per call): history — candles past 500 or funding past 7 days, up to 90; the
 * screener with depth — the top 10 rows with their last hour and the dollars resting within 1%. Not active.
 */
export const PROPOSED_PRICES_USD: Readonly<Record<PaidCall, string>> = { history: '0.002', 'screener-depth': '0.005' };

const DESCRIPTIONS: Readonly<Record<PaidCall, string>> = {
  history: 'RXN history: candles past 500 or funding past 7 days',
  'screener-depth': 'RXN screener with depth: last hour and liquidity for the top rows',
};

/** USDC on the networks x402 settles on (Circle's addresses). */
export const USDC: Readonly<Record<string, string>> = {
  'eip155:8453': '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  'eip155:84532': '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
};

export type PaywallConfig = Readonly<{
  /** Where payments go — the operator's address; nothing is enabled without it. */
  payTo: string;
  /** CAIP-2 network: Base (eip155:8453) or Base Sepolia for a test (eip155:84532). */
  network: string;
  facilitator: string;
  prices: Readonly<Record<PaidCall, string>>;
}>;

export type Paywall = Readonly<{
  config: PaywallConfig;
  /** Run `work` once paid: no payment — the payment required; a payment the facilitator refuses — the same, with why. */
  gate(call: PaidCall, context: CallContext, work: () => Promise<ToolResult>): Promise<ToolResult>;
}>;

/** USD as USDC's smallest unit (6 decimals), as a string — never a float on the wire. */
export function atomic(usd: string): string {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(usd);
  if (!match) throw new Error(`Not a price: ${usd}`);
  return (BigInt(match[1]!) * 1_000_000n + BigInt((match[2] ?? '').padEnd(6, '0'))).toString();
}

export function requirementFor(config: PaywallConfig, call: PaidCall) {
  const asset = USDC[config.network];
  if (!asset) throw new Error(`No USDC known on ${config.network}.`);
  return {
    scheme: 'exact',
    network: config.network,
    amount: atomic(config.prices[call]),
    asset,
    payTo: config.payTo,
    maxTimeoutSeconds: 120,
    extra: { name: 'USD Coin', version: '2' },
  };
}

export function paymentRequired(config: PaywallConfig, call: PaidCall, error = 'Payment required') {
  return {
    x402Version: 2,
    error,
    resource: { url: `mcp://rxn/${call}`, description: DESCRIPTIONS[call], mimeType: 'application/json' },
    accepts: [requirementFor(config, call)],
  };
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

export function createPaywall(config: PaywallConfig, fetchImpl: typeof fetch = fetch): Paywall {
  if (!/^0x[0-9a-fA-F]{40}$/.test(config.payTo)) throw new Error('x402 needs the operator’s receiving address (RXN_MCP_X402_PAY_TO).');
  const post = async (path: 'verify' | 'settle', body: unknown) => {
    const response = await fetchImpl(`${config.facilitator.replace(/\/$/, '')}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    return record(await response.json().catch(() => null)) ?? {};
  };
  return {
    config,
    async gate(call, context, work) {
      const payment = context.meta[PAYMENT_META];
      if (payment === undefined) return { data: paymentRequired(config, call), error: true };
      const body = { x402Version: 2, paymentPayload: payment, paymentRequirements: requirementFor(config, call) };
      const verified = await post('verify', body).catch(() => ({ isValid: false, invalidReason: 'facilitator unreachable' }) as Record<string, unknown>);
      if (verified.isValid !== true) return { data: paymentRequired(config, call, `Payment not accepted: ${String(verified.invalidReason ?? 'invalid')}`), error: true };
      const result = await work();
      /* Charged only for what was served. */
      if (result.error) return result;
      const settled = await post('settle', body).catch(() => ({ success: false, errorReason: 'facilitator unreachable' }) as Record<string, unknown>);
      if (settled.success !== true) return { data: paymentRequired(config, call, `Payment not settled: ${String(settled.errorReason ?? 'failed')}`), error: true };
      return { ...result, meta: { ...result.meta, [PAYMENT_RESPONSE_META]: settled } };
    },
  };
}
