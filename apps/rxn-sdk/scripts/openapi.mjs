/**
 * The SDK's copy of RXN's API document and the types drawn from it.
 *
 *   node scripts/openapi.mjs                    src/openapi.ts from openapi.json
 *   node scripts/openapi.mjs --check            fail if src/openapi.ts is not what openapi.json gives
 *   node scripts/openapi.mjs --from <url|file>  take a new copy (https://rxn.gg/v1/openapi.json), then the types
 *   node scripts/openapi.mjs --from-repo        take the copy from RXN's own code in this repository (a developer's tool:
 *                                               it reads apps/rxn/lib/v1/openapi.ts; the package itself never does)
 *
 * The copy is always the production document — servers `https://rxn.gg/v1` — so the SDK's default address is the one the
 * document names.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { moduleOf } from './openapi-ts.mjs';

const ROOT = new URL('../', import.meta.url);
const DOC = new URL('openapi.json', ROOT);
const OUT = new URL('src/openapi.ts', ROOT);
const argv = process.argv.slice(2);
const flag = (name) => {
  const at = argv.indexOf(name);
  return at >= 0 ? (argv[at + 1] ?? '') : null;
};

const json = (doc) => `${JSON.stringify(doc, null, 2)}\n`;

async function take(source) {
  if (/^https?:\/\//.test(source)) {
    const response = await fetch(source, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`${source} answered ${response.status}`);
    return response.json();
  }
  return JSON.parse(readFileSync(source, 'utf8'));
}

if (argv.includes('--from-repo')) {
  const { openApiOf } = await import(new URL('../../rxn/lib/v1/openapi.ts', import.meta.url).href);
  writeFileSync(DOC, json(openApiOf('https://rxn.gg')));
} else if (flag('--from') !== null) {
  const doc = await take(flag('--from'));
  if (doc?.openapi !== '3.1.0' || !doc.paths) throw new Error('not an OpenAPI 3.1 document');
  writeFileSync(DOC, json(doc));
}

const made = moduleOf(JSON.parse(readFileSync(DOC, 'utf8')));
if (argv.includes('--check')) {
  let kept = '';
  try {
    kept = readFileSync(OUT, 'utf8');
  } catch {}
  if (kept !== made) {
    process.stderr.write('src/openapi.ts is not what openapi.json gives: run `npm run openapi`.\n');
    process.exit(1);
  }
} else {
  writeFileSync(OUT, made);
}
