/**
 * RXN's real MCP server (`apps/rxn-mcp/src/cli.ts`) with Hyperliquid answered from the record — for the tests and the
 * examples in CI, with no network and no key. The server is the one people run; only its `fetch` is the record's
 * (`apps/rxn-mcp/tests/venue.mjs`: the engine's fixtures of Hyperliquid's public answers). Anything else it asks for —
 * `/exchange`, rxn.gg, any other address — is refused and written to stderr as `offline: refused <url>` (and to the file
 * `RXN_SDK_OFFLINE_LOG` names, for a server another program starts), so a test can hold that nothing was sent.
 *
 *   node --no-warnings test/fixtures/paper-server.mjs --paper       what `serverCommand` starts in the tests
 *
 * A developer's tool: it reads RXN's MCP package beside this one in the repository; the SDK itself never does.
 */

import { appendFileSync } from 'node:fs';

const MCP = new URL('../../../rxn-mcp/', import.meta.url);
const { recordedVenue } = await import(new URL('tests/venue.mjs', MCP).href);
const venue = recordedVenue({ now: () => Date.now() });
const INFO = /^https:\/\/api\.hyperliquid(-testnet)?\.xyz\/info$/;

globalThis.fetch = async (url, init = {}) => {
  if (!INFO.test(String(url))) {
    process.stderr.write(`offline: refused ${String(url)}\n`);
    if (process.env.RXN_SDK_OFFLINE_LOG) appendFileSync(process.env.RXN_SDK_OFFLINE_LOG, `offline: refused ${String(url)}\n`);
    return new Response('offline', { status: 599 });
  }
  return venue.fetch(url, init);
};

const { main } = await import(new URL('src/cli.ts', MCP).href);
process.exitCode = await main(process.argv.slice(2), process.env);
