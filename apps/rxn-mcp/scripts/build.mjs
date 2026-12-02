/**
 * The package's one file: `dist/rxn-mcp.js` — the server, its command line and every layer of RXN it runs on (the
 * engine, the trade tools, the parsers and the practice book under `apps/rxn`, the core's paper executor), bundled into plain JavaScript Node runs from `node_modules`
 * (Node does not strip types there). viem is bundled too, from this package's own lock: the published package has no
 * dependency to resolve at install time, so what runs with a person's key is exactly what was built and tested here.
 *
 * Not minified, so anyone can read what they run. Source comments do not go in; legal notices of bundled code do,
 * at the end. Paths in the module markers are the open copy's own (`rxn/engine/…`, `rxn-mcp/src/…`), never this machine's.
 *
 *   node scripts/build.mjs           build
 *   node scripts/build.mjs --check   build into memory and print what went in, write nothing
 */

import { build } from 'esbuild';
import ts from 'typescript';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apps = resolve(here, '..');
export const OUT = resolve(here, 'dist/rxn-mcp.js');

/** viem from this package's lock, whoever imports it — the engine under `apps/rxn` too. */
const ownViem = {
  name: 'own-viem',
  setup(b) {
    b.onResolve({ filter: /^viem(\/.*)?$/ }, (args) => (args.pluginData === 'own' ? undefined : b.resolve(args.path, { kind: args.kind, resolveDir: here, pluginData: 'own' })));
  },
};

/**
 * The paper executor alone from RXN's core (`--paper`): the practice book imports it from the core's replay entry, which
 * also carries the replay's React controls a server never draws. The bundle takes the one module the book uses,
 * `chart/replay/paper.js`, with what it imports (the core's decimals and its trade model) — never React.
 */
const corePaper = {
  name: 'core-paper',
  setup(b) {
    b.onResolve({ filter: /^@ryntra\/core\/chart\/replay$/ }, async (args) => {
      if (args.pluginData === 'core-paper') return undefined;
      const entry = await b.resolve(args.path, { kind: args.kind, resolveDir: args.resolveDir, pluginData: 'core-paper' });
      if (entry.errors.length > 0) return { errors: entry.errors };
      return { path: resolve(dirname(entry.path), 'paper.js') };
    });
  },
};

/**
 * The bundle without the sources' comments: they are notes for this repository's own work (task numbers and
 * working notes), not for a person running the package. esbuild keeps some of them; TypeScript's printer drops
 * them all, and keeps the code and the licence notices (`/*!`) as they are.
 */
function withoutComments(code) {
  const [hashbang] = /^#!.*\n/.exec(code) ?? [''];
  const source = ts.createSourceFile('rxn-mcp.js', code.slice(hashbang.length), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const printed = ts.createPrinter({ removeComments: true }).printFile(source);
  const licences = /\/\*! Bundled license information:[\s\S]*?\*\/\s*$/.exec(code)?.[0] ?? '';
  return `${hashbang}${printed}${printed.includes('Bundled license information') ? '' : `\n${licences}`}`;
}

export async function bundle({ write = true } = {}) {
  const result = await build({
    absWorkingDir: apps,
    entryPoints: [resolve(here, 'src/cli.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    write: false,
    outfile: OUT,
    minify: false,
    legalComments: 'eof',
    charset: 'utf8',
    metafile: true,
    logLevel: 'warning',
    plugins: [ownViem, corePaper],
  });
  const [file] = result.outputFiles;
  const text = withoutComments(file.text);
  if (write) {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, text, { mode: 0o755 });
  }
  /* What is in the file: an input tree-shaken to nothing (viem's websocket, say) is not. */
  const inputs = Object.entries(Object.values(result.metafile.outputs)[0].inputs).filter(([, v]) => v.bytesInOutput > 0).map(([path]) => path);
  return { text, inputs };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const { text, inputs } = await bundle({ write: !check });
  const own = inputs.filter((i) => !i.includes('node_modules/'));
  const deps = [...new Set(inputs.filter((i) => i.includes('node_modules/')).map((i) => i.replace(/^.*node_modules\/((@[^/]+\/)?[^/]+).*$/, '$1')))];
  process.stderr.write(`${check ? 'would build' : 'built'} dist/rxn-mcp.js: ${(text.length / 1024).toFixed(0)} KiB · ${own.length} RXN files · bundled ${deps.join(', ') || 'nothing else'}\n`);
}
