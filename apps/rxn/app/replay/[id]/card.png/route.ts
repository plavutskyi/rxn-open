import { CARD_CACHE, depsOf, recordOf } from '@/lib/replay/serve';
import { replayCard } from '@/lib/replay/card';

// rxn.gg/replay/<id>/card.png — a replay's card for X and Telegram, drawn from its record on request and kept
// on the CDN a minute, as its page: a replay taken back loses its card too.
export const dynamic = 'force-dynamic';

const lost = (status = 404) => new Response(status === 404 ? 'Not found' : 'Unavailable', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'" } });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const record = await recordOf(depsOf(request), id);
    return record ? replayCard(record.replay, CARD_CACHE) : lost();
  } catch {
    return lost(503);
  }
}
