import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedBuilderSignRequest, signPolymarketBuilderHeaders } from '@/lib/predictions/polymarket/builder-sign';
import { polymarketBuilderCreds, polymarketServerMode } from '@/lib/predictions/polymarket/switch';

export const dynamic = 'force-dynamic';

/** Simple in-memory per-IP rate guard (60 signs / minute) to protect Builder API quotas. */
const hits = new Map<string, { count: number; resetAt: number }>();

function rateOk(ip: string, now: number): boolean {
  const cur = hits.get(ip);
  if (!cur || now >= cur.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (cur.count >= 60) return false;
  cur.count += 1;
  return true;
}

/**
 * POST /api/predictions/polymarket/sign
 * Official Polymarket `RemoteBuilderConfig` signing endpoint.
 * Signs strictly allowlisted CLOB/Relayer paths using server-only `POLY_BUILDER_*` credentials so
 * secrets never reach the browser while users submit signed EIP-712 orders directly from their own IP.
 */
export async function POST(req: NextRequest) {
  const mode = polymarketServerMode(process.env);
  if (mode !== 'trade') {
    return NextResponse.json({ ok: false, error: 'trading_disabled' }, { status: 404 });
  }
  const creds = polymarketBuilderCreds(process.env);
  if (!creds) {
    return NextResponse.json({ ok: false, error: 'builder_unconfigured' }, { status: 503 });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (!rateOk(ip, Date.now())) {
    return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429 });
  }

  const raw = (await req.json().catch(() => null)) as { method?: unknown; path?: unknown; body?: unknown } | null;
  if (!raw || typeof raw.method !== 'string' || typeof raw.path !== 'string') {
    return NextResponse.json({ ok: false, error: 'invalid_payload' }, { status: 400 });
  }
  const body = typeof raw.body === 'string' ? raw.body : raw.body != null ? JSON.stringify(raw.body) : '';
  if (body.length > 64_000) {
    return NextResponse.json({ ok: false, error: 'payload_too_large' }, { status: 413 });
  }

  const signReq = { method: raw.method, path: raw.path, body };
  if (!isAllowedBuilderSignRequest(signReq)) {
    return NextResponse.json({ ok: false, error: 'path_not_allowed' }, { status: 403 });
  }

  const headers = signPolymarketBuilderHeaders(creds, signReq);
  return NextResponse.json(
    { ok: true, headers, builderCode: creds.builderCode || null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
