import { NextResponse, type NextRequest } from 'next/server';
import { isEvmAddress } from '../../../engine/address.ts';
import { PerpsConfigSource, screenAddress } from '../../../engine/config.ts';
import { agentsOf, HL, switchOf } from '@/lib/network';
import { info } from '@/lib/trading/venue';

/**
 * What only the server knows about trading, for a build that trades — on a build that does not (rxn.gg's preview, a
 * paused mainnet) there is nothing here (404):
 *
 * - `?op=config` — the builder RXN's orders may carry: `RXN_BUILDER`, set in the deployment, and whether Hyperliquid
 *   pays it now (≥ 100 USDC in its perps account, the standard account mode), read on the build's network — the engine's
 *   own rules (`engine/config.ts`); and whether trading is open — `RXN_PAUSED` as the running deployment has it
 *   (`switchOf`): `close` keeps the trading code and says closed, so the page makes no new key and no new order while a
 *   close, «Panic», the Guard and «Turn off» still work; and whether an agent through RXN's MCP server may open
 *   positions — `RXN_AGENTS=open` while trading is open (`agentsOf`), off unless it says so;
 * - `?op=screen&address=0x…` — the OFAC check of an address (an address, never a country).
 */

export const dynamic = 'force-dynamic';

const source = new PerpsConfigSource((body, signal) => info(body, signal));
const NO_STORE = { 'cache-control': 'no-store' } as const;

export async function GET(request: NextRequest) {
  if (!HL.trading) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
  const params = request.nextUrl.searchParams;
  switch (params.get('op')) {
    case 'config': {
      const config = await source.read();
      const open = config.open && switchOf(HL.network, process.env.RXN_PAUSED) === 'open';
      return NextResponse.json({ ...config, open, agents: open && agentsOf(process.env.RXN_AGENTS), network: HL.network }, { headers: NO_STORE });
    }
    case 'screen': {
      const address = params.get('address');
      if (!isEvmAddress(address)) return NextResponse.json({ error: 'Not an address.' }, { status: 400, headers: NO_STORE });
      return NextResponse.json(screenAddress(address), { headers: NO_STORE });
    }
    default:
      return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
  }
}
