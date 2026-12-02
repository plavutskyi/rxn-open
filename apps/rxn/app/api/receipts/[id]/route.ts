import { receiptsServer } from '@/lib/v1/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'X-Robots-Tag': 'noindex' };

/**
 * A whole receipt behind the short one the hosted MCP server puts on its answers: its reads with the rest, kept
 * a day (`AUDIT.shelfMs`) under its id — 32 hex digits of SHA-256 over its signature. Its signature is the short one's.
 * Only while receipts are made: else 404; an id not kept, or kept longer ago than a day — 404 in words.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const own = receiptsServer();
  if (!own) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const { id } = await params;
  if (!/^[0-9a-f]{32}$/.test(id)) return new Response(JSON.stringify({ error: 'A receipt’s id is 32 hex digits.' }), { status: 400, headers: { ...HEADERS, 'Cache-Control': 'no-store' } });
  const kept = await own.shelf.get(id).catch(() => null);
  if (kept === null) return new Response(JSON.stringify({ error: 'No receipt kept under this id: a whole receipt is kept a day.' }), { status: 404, headers: { ...HEADERS, 'Cache-Control': 'no-store' } });
  return new Response(kept, { headers: { ...HEADERS, 'Cache-Control': 'public, max-age=86400, immutable' } });
}
