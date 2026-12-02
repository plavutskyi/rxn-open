import { MCP_HOSTED } from '@/lib/network';
import { hostedRoute } from '@/lib/mcp/serve';
import { mcpDeps } from '@/lib/mcp/server';

/**
 * RXN's hosted MCP server, rxn.gg/mcp: MCP over Streamable HTTP, answered by `lib/mcp/serve.ts` — the read
 * tools and `preview_order`, its limits and its words live there. No key, no session, nothing signed or sent; off unless
 * the build says `RXN_MCP_HOSTED=on` (`lib/network.ts`) — and off, `/mcp` is a 404 before the server, its reader or its
 * counters are built.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const answer = hostedRoute(MCP_HOSTED, mcpDeps);

export const GET = answer;
export const HEAD = answer;
export const OPTIONS = answer;
export const POST = answer;
export const PUT = answer;
export const PATCH = answer;
export const DELETE = answer;
