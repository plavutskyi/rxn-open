/**
 * The `fixtures` mode of `RXN_CASHBACK` (`flag.ts`): Hyperliquid's three reads answered with made-up figures, for a
 * machine of one's own — never a deployment (`cashbackModeOf`). Any address is a trader with RXN as its only builder and
 * eight taker fills of $40,000 on BTC through RXN in the first days of November (4.5 bps to Hyperliquid, 2 bps to RXN):
 * $3.60 back each, $28.80 in all — enough to press «Claim». Builder files: none.
 *
 * Pure. Relative imports only.
 */

const DAY_MS = 86_400_000;

/** The made-up fills of any address: oldest first, as `userFillsByTime` answers. */
export function fixtureFills(from: number): unknown[] {
  return Array.from({ length: 8 }, (_, i) => ({
    coin: 'BTC',
    px: '80000.0',
    sz: '0.5',
    side: i % 2 ? 'A' : 'B',
    time: from + (i + 1) * DAY_MS / 2,
    startPosition: '0.0',
    dir: i % 2 ? 'Close Long' : 'Open Long',
    closedPnl: '0.0',
    hash: `0x${String(i).padStart(64, '0')}`,
    oid: 1_000 + i,
    crossed: true,
    fee: '26.0',
    builderFee: '8.0',
    tid: 5_000 + i,
    feeToken: 'USDC',
    twapId: null,
  }));
}

/** A `fetch` that answers the counter's reads with the made-up figures. */
export const fixtureFetchOf =
  (builder: string, from: number) =>
  async (input: string, init?: RequestInit): Promise<Response> => {
    if (!input.includes('/info')) return new Response('', { status: 404 });
    const body = JSON.parse(String(init?.body ?? '{}')) as { type?: string; startTime?: number; endTime?: number };
    const ok = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
    if (body.type === 'approvedBuilders') return ok([builder]);
    if (body.type === 'userFillsByTime') return ok(fixtureFills(from).filter((f) => (f as { time: number }).time >= (body.startTime ?? 0) && (f as { time: number }).time <= (body.endTime ?? Infinity)));
    return ok(null);
  };
