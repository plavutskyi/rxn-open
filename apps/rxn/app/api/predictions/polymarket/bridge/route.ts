import { NextResponse, type NextRequest } from 'next/server';
import { PM_V2_CONTRACTS, POLYGON_CHAIN_ID } from '@/engine/polymarket-quote';
import { polymarketServerMode } from '@/lib/predictions/polymarket/switch';

const HYPERCORE = 1337 as const;
const RELAY_API = 'https://api.relay.link';
const RELAY_REFERRER = 'rxn.gg';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const EVM_RE = /^0x[0-9a-fA-F]{40}$/;

const ORIGIN_USDC: Readonly<Record<number, Readonly<{ address: string; decimals: number; label: string }>>> = {
  [HYPERCORE]: { address: '0x00000000000000000000000000000000', decimals: 8, label: 'Hyperliquid' },
  42161: { address: '0xaf88d065e77c8cc2239327c5edb3a432268e5831', decimals: 6, label: 'Arbitrum' },
  8453: { address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', decimals: 6, label: 'Base' },
  137: { address: PM_V2_CONTRACTS.usdc, decimals: 6, label: 'Polygon' },
  1: { address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', decimals: 6, label: 'Ethereum' },
};

/**
 * POST /api/predictions/polymarket/bridge
 * Quotes 1-click Relay routes for Polymarket DepositWallet:
 * - `direction: 'to-hl'` (0-POL exit!): Polygon USDC.e -> HyperCore USDC using `useDepositAddress: true`
 *   so the user's DepositWallet unwraps pUSD directly to Relay's deposit address via gasless relayer-v2.
 * - `direction: 'to-pm'`: HyperCore / Arbitrum / Base / Polygon / Ethereum USDC -> Polygon USDC.e
 *   straight into the user's DepositWallet address.
 */
export async function POST(req: NextRequest) {
  const mode = polymarketServerMode(process.env);
  if (mode === 'off') {
    return NextResponse.json({ ok: false, error: 'disabled' }, { status: 404 });
  }

  const raw = (await req.json().catch(() => null)) as {
    direction?: unknown;
    user?: unknown;
    depositWallet?: unknown;
    amountUsd?: unknown;
    originChainId?: unknown;
  } | null;

  const direction = raw?.direction === 'to-hl' ? 'to-hl' : raw?.direction === 'to-pm' ? 'to-pm' : null;
  const user = typeof raw?.user === 'string' && EVM_RE.test(raw.user) ? raw.user : null;
  const depositWallet = typeof raw?.depositWallet === 'string' && EVM_RE.test(raw.depositWallet) ? raw.depositWallet : null;
  const amountUsd = typeof raw?.amountUsd === 'number' && Number.isFinite(raw.amountUsd) ? raw.amountUsd : Number(raw?.amountUsd);

  if (!direction || !user || !depositWallet || !Number.isFinite(amountUsd) || amountUsd < 2 || amountUsd > 100_000) {
    return NextResponse.json({ ok: false, error: 'invalid_request' }, { status: 400 });
  }

  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json' };
  const relayKey = process.env.RELAY_API_KEY?.trim();
  if (relayKey) headers['x-api-key'] = relayKey;

  let quoteBody: Record<string, unknown>;
  if (direction === 'to-hl') {
    const rawMicro = BigInt(Math.round(amountUsd * 1_000_000)).toString();
    quoteBody = {
      user: depositWallet,
      recipient: user,
      originChainId: POLYGON_CHAIN_ID,
      destinationChainId: HYPERCORE,
      originCurrency: PM_V2_CONTRACTS.usdce,
      destinationCurrency: ORIGIN_USDC[HYPERCORE]!.address,
      amount: rawMicro,
      tradeType: 'EXACT_INPUT',
      useDepositAddress: true,
      referrer: RELAY_REFERRER,
    };
  } else {
    const originId = typeof raw?.originChainId === 'number' && ORIGIN_USDC[raw.originChainId] ? raw.originChainId : 42161;
    const origin = ORIGIN_USDC[originId]!;
    const rawAmt = BigInt(Math.round(amountUsd * 10 ** origin.decimals)).toString();
    quoteBody = {
      user,
      recipient: depositWallet,
      originChainId: originId,
      destinationChainId: POLYGON_CHAIN_ID,
      originCurrency: origin.address,
      destinationCurrency: PM_V2_CONTRACTS.usdce,
      amount: rawAmt,
      tradeType: 'EXACT_INPUT',
      referrer: RELAY_REFERRER,
    };
  }

  try {
    const res = await fetch(`${RELAY_API}/quote/v2`, {
      method: 'POST',
      headers,
      body: JSON.stringify(quoteBody),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !data) {
      return NextResponse.json({ ok: false, error: 'relay_quote_failed' }, { status: 502 });
    }
    const steps = Array.isArray(data.steps) ? (data.steps as Record<string, unknown>[]) : [];
    const details = (data.details ?? {}) as Record<string, unknown>;
    const currencyOut = (details.currencyOut ?? {}) as Record<string, unknown>;
    const fees = (data.fees ?? {}) as Record<string, unknown>;
    const relayerFee = (fees.relayer ?? {}) as Record<string, unknown>;
    const depositAddress =
      typeof steps[0]?.depositAddress === 'string' && EVM_RE.test(steps[0].depositAddress) ? steps[0].depositAddress : null;

    return NextResponse.json(
      {
        ok: true,
        direction,
        depositAddress,
        expectedOutUsd: Number(currencyOut.amountUsd ?? 0),
        feeUsd: Number(relayerFee.amountUsd ?? 0),
        timeEstimateSec: Number(details.timeEstimate ?? 2),
        requestId: typeof steps[0]?.requestId === 'string' ? steps[0].requestId : null,
        steps: direction === 'to-pm' ? steps : undefined,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: 'relay_unreachable' }, { status: 502 });
  }
}
