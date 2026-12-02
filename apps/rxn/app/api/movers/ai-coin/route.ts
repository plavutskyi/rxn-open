import { serveMoversAiCoin } from '@/lib/movers/ai-serve';
import { moversAiDepsOf } from '@/lib/movers/ai-server';

/** `POST /api/movers/ai-coin` — 4-block AI coin breakdown behind `RXN_AI` & `RXN_SCREENER`. */
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const serve = (request: Request) => serveMoversAiCoin(moversAiDepsOf(), request);

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;
