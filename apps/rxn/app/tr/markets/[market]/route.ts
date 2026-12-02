// Written by scripts/locales.mjs from app/markets/[market]/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, serveMarket } from '@/lib/markets/serve';

// A market's page is written whole by the server and cached on the CDN with its own policy (lib/markets/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/markets/<market>: `btc`, `xyz-nvda`; `BTC` or `xyz:NVDA` lead there; a market without a real day is 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ market: string }> }) {
  const raw = (await params).market;
  let market = raw;
  try {
    market = decodeURIComponent(raw);
  } catch {
    // Not an address of a market: serveMarket answers 404.
  }
  return serveMarket(market, depsOf(), 'tr');
}
