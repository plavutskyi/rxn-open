import { NextResponse } from 'next/server';
import { PM_V2_CONTRACTS, POLYGON_CHAIN_ID } from '@/engine/polymarket-quote';
import { fetchLiveBuilderFeeRates } from '@/lib/predictions/polymarket/clob';
import { polymarketPublicConfig } from '@/lib/predictions/polymarket/switch';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/**
 * GET /api/predictions/polymarket/config
 * Non-secret runtime configuration for direct Polymarket V2 UI: active mode (`read | trade`),
 * whether server Builder signing keys are ready, dynamic builder fee rates (live from CLOB with
 * RXN Golden Middle 50/10 bps defaults), and published Polygon V2 contract addresses.
 */
export async function GET() {
  const cfg = polymarketPublicConfig(process.env);
  if (cfg.mode === 'off') {
    return NextResponse.json({ ok: false, error: 'disabled' }, { status: 404 });
  }
  const clobBase = process.env.POLYMARKET_CLOB_URL?.trim() || undefined;
  const fees = await fetchLiveBuilderFeeRates(
    cfg.builderCode,
    { takerBps: cfg.takerBps, makerBps: cfg.makerBps },
    clobBase,
  );
  return NextResponse.json(
    {
      ok: true,
      mode: cfg.mode,
      builderReady: cfg.builderReady,
      builderCode: cfg.builderCode,
      takerBps: fees.takerBps,
      makerBps: fees.makerBps,
      feesLive: fees.live,
      chainId: POLYGON_CHAIN_ID,
      contracts: PM_V2_CONTRACTS,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    },
  );
}
