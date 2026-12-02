/**
 * `npm publish` stops here unless it is meant. Publishing the package, its name and its licence are never decided by
 * a script; a session, a script or CI that runs `npm publish` by habit is refused. `--ignore-scripts` skips this guard,
 * so the stop nothing skips is `"private": true` in package.json: npm refuses a private package whatever the flags, and
 * `npm pack` goes on working. To publish, the operator takes `private` out and sets RXN_MCP_PUBLISH to the exact name@version
 * being published.
 *
 * And not before rxn.gg reads what this version links to: without a key, a preview links to rxn.gg's ticket with the whole
 * order (type, size, prices, margin mode), and rxn.gg fills a ticket from such a link only with its hosted MCP server on
 * — one switch for both. While rxn.gg/mcp is a 404, the link would open the market and fill nothing, so the publish
 * stops. `RXN_MCP_PUBLISH_SITE` names another site to ask (a test's own).
 */

import { readFileSync } from 'node:fs';

const { name, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const meant = `${name}@${version}`;
if (process.env.RXN_MCP_PUBLISH !== meant) {
  process.stderr.write(`publish refused: publishing ${meant} needs an explicit go-ahead. If it is given, take "private" out of package.json and run with RXN_MCP_PUBLISH=${meant}.\n`);
  process.exit(1);
}

const site = (process.env.RXN_MCP_PUBLISH_SITE || 'https://rxn.gg').replace(/\/+$/, '');
/* The hosted server answers a GET with 405 (it opens no stream); off, the site's own 404. Anything else — not known: no publish. */
const status = await fetch(`${site}/mcp`, { signal: AbortSignal.timeout(10_000), redirect: 'manual' }).then(
  (response) => response.status,
  () => null,
);
if (status !== 405) {
  process.stderr.write(`publish refused: ${site} does not read the whole order a keyless preview links to yet — its /mcp answered ${status ?? 'nothing'}. Publish once ${site}/mcp is on.\n`);
  process.exit(1);
}
