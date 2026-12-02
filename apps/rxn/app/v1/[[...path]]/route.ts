import { serveV1 } from '@/lib/v1/serve';
import { v1Deps } from '@/lib/v1/server';

/**
 * RXN's public REST, rxn.gg/v1: every address under `/v1` is answered by `lib/v1/serve.ts` — the routes, the
 * OpenAPI at `/v1/openapi.json`, the limits and the kept answers live there. Read only; off unless the build says
 * `RXN_API=on` (`lib/network.ts`), and then every address here is a 404.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

type Context = { params: Promise<{ path?: string[] }> };

/** The path's parts as written: a market's name keeps its colon (`xyz:TSLA`), whether or not the caller encoded it. */
async function segmentsOf(context: Context): Promise<string[]> {
  const parts = (await context.params).path ?? [];
  return parts.map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
}

const answer = async (request: Request, context: Context) => serveV1(request, await segmentsOf(context), v1Deps());

export const GET = answer;
export const HEAD = answer;
export const OPTIONS = answer;
export const POST = answer;
export const PUT = answer;
export const PATCH = answer;
export const DELETE = answer;
