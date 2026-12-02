import { embedDeps } from '@/lib/embed/deps';
import { serveMarketWidget } from '@/lib/embed/serve';

// A partner's widget, written whole by the server with a policy of its own (lib/embed/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/embed/market/<market>: `btc`, `xyz-nvda` — the market's card; another way of writing it leads there. */
export async function GET(request: Request, { params }: { params: Promise<{ market: string }> }) {
  const raw = (await params).market;
  let market = raw;
  try {
    market = decodeURIComponent(raw);
  } catch {
    // Not an address of a market: the widget says so.
  }
  return serveMarketWidget(request, market, embedDeps());
}
