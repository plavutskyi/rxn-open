import { aiOffered, closedRoute, wrongMethod } from '@/lib/ai/config';
import { PANEL_HEADERS, PANEL_HTML } from '@/lib/ai/panel';

/**
 * RXN Assistant's panel: its own document and policy, framed by the terminal in a sandbox (lib/ai/panel.ts).
 * Without `RXN_AI` the address is a 404, as on a site without the Assistant.
 */

export const dynamic = 'force-dynamic';

/* Every method goes to the one handler: off, each is the 404; on, only GET draws the panel. */
const serve = (request: Request) => {
  if (!aiOffered(process.env.NEXT_PUBLIC_RXN_AI, process.env.RXN_AI)) return closedRoute();
  return request.method === 'GET' ? new Response(PANEL_HTML, { status: 200, headers: PANEL_HEADERS }) : wrongMethod('GET');
};

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;
