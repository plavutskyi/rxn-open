import { serveJournalAiMemory } from '@/lib/movers/ai-serve';
import { moversAiDepsOf } from '@/lib/movers/ai-server';

/** `POST /api/journal/ai-memory` — plain-language Trader Memory review behind `RXN_SCREENER_AI` / `RXN_AI`. */
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const serve = (request: Request) => serveJournalAiMemory(moversAiDepsOf(), request);

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;
