/**
 * What the tests share: the recorded answers, RXN's real MCP server offline (`fixtures/paper-server.mjs`) in a folder of
 * its own, and a small JSON Schema check — the parts of 2020-12 RXN's document uses — so answers are held to their
 * schemas with no package.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REST = JSON.parse(readFileSync(new URL('./fixtures/rest.json', import.meta.url), 'utf8'));
export const WEBHOOK = JSON.parse(readFileSync(new URL('./fixtures/webhook.json', import.meta.url), 'utf8'));
export const DOC = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'));

/** Whether RXN's MCP package and site sit beside this one (the repository, or its public copy). */
export const REPO = existsSync(new URL('../../rxn-mcp/src/cli.ts', import.meta.url)) && existsSync(new URL('../../rxn/node_modules/', import.meta.url));
export const SKIP_REPO = REPO ? false : 'RXN’s MCP package is not beside this one';
/** A paper order runs on the chart core’s paper executor (`@ryntra/core`, installed with the site); a tree without it skips. */
export const SKIP_PAPER = SKIP_REPO || (existsSync(new URL('../../rxn/node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'a paper order runs on the chart core (@ryntra/core), which is not in this tree');

export const PAPER_SERVER = fileURLToPath(new URL('./fixtures/paper-server.mjs', import.meta.url));

/** The command and environment of RXN's MCP server offline, with a home and a paper file of its own. */
export function offlineServer() {
  const home = mkdtempSync(join(tmpdir(), 'rxn-sdk-'));
  const refused = [];
  return {
    home,
    command: process.execPath,
    args: ['--no-warnings', PAPER_SERVER],
    env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, RXN_MCP_PAPER_FILE: join(home, 'paper.json'), RXN_SDK_OFFLINE_LOG: join(home, 'offline.log') },
    refused,
    onStderr: (line) => {
      if (line.startsWith('offline: refused')) refused.push(line);
    },
    /** Every request the server made that was not Hyperliquid's public info, from its stderr and its log. */
    sent: () => [...refused, ...(existsSync(join(home, 'offline.log')) ? readFileSync(join(home, 'offline.log'), 'utf8').split('\n').filter(Boolean) : [])],
    paperFile: () => JSON.parse(readFileSync(join(home, 'paper.json'), 'utf8')),
    done: () => rmSync(home, { recursive: true, force: true }),
  };
}

/** A `fetch` that answers the recorded REST by path; every request is written down. */
export function recordedFetch(answers = REST.answers, base = 'https://rxn.gg') {
  const asked = [];
  const byPath = new Map(Object.values(answers).map((a) => [a.path, a]));
  const fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    asked.push({ url: String(url), method: init.method ?? 'GET', headers: Object.fromEntries(new Headers(init.headers).entries()), body: init.body ?? null });
    const said = byPath.get(`${u.pathname}${u.search}`) ?? byPath.get(decodeURIComponent(`${u.pathname}${u.search}`));
    if (!said || u.origin !== base) return new Response(JSON.stringify({ error: `not recorded: ${u.pathname}${u.search}` }), { status: 599 });
    return new Response(JSON.stringify(said.body), { status: said.status, headers: said.headers });
  };
  return { fetch, asked };
}

/** A value against a schema of RXN's document: null — it fits; else where it does not. */
export function check(schema, value, path = '$', root = DOC) {
  if (schema.$ref) return check(root.components.schemas[schema.$ref.split('/').pop()], value, path, root);
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => check(s, value, path, root) === null);
    return fits.length === 1 ? null : `${path}: fits ${fits.length} of oneOf`;
  }
  if ('const' in schema && value !== schema.const) return `${path}: not ${JSON.stringify(schema.const)}`;
  const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
  const types = schema.type === undefined ? null : [schema.type].flat();
  if (types && !types.some((t) => t === kind || (t === 'number' && kind === 'integer'))) return `${path}: ${kind} is not ${types.join('|')}`;
  if (schema.enum && !schema.enum.includes(value)) return `${path}: ${JSON.stringify(value)} not in enum`;
  if (kind === 'object') {
    for (const key of schema.required ?? []) if (!(key in value)) return `${path}.${key}: missing`;
    for (const [key, item] of Object.entries(value)) {
      const sub = schema.properties?.[key] ?? (typeof schema.additionalProperties === 'object' ? schema.additionalProperties : undefined);
      if (!sub) {
        if (schema.additionalProperties === false) return `${path}.${key}: not in the schema`;
        continue;
      }
      const problem = check(sub, item, `${path}.${key}`, root);
      if (problem) return problem;
    }
  }
  if (kind === 'array') {
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path}: more than ${schema.maxItems}`;
    if (schema.items) for (const [i, item] of value.entries()) {
      const problem = check(schema.items, item, `${path}[${i}]`, root);
      if (problem) return problem;
    }
  }
  return null;
}
