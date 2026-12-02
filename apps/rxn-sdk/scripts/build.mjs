/**
 * The published package's code: `src/*.ts` compiled to `dist/*.js` with its types (`dist/*.d.ts`), each import's `.ts`
 * written as `.js` — TypeScript's own compiler, nothing bundled, nothing added. `dist/` is made fresh each time.
 *
 * `npm ci` here runs it too (`prepare`), so a project that takes this folder as `file:` — the examples — finds `dist/`.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
// The package's own TypeScript and Node types, as its lock pins them — never one found elsewhere on the machine.
const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url));
if (!existsSync(tsc) || !existsSync(new URL('../node_modules/@types/node/', import.meta.url))) {
  process.stderr.write(`The SDK is built with its own TypeScript, not installed yet: run \`npm ci\` in ${root} first.\n`);
  process.exit(1);
}
rmSync(new URL('../dist/', import.meta.url), { recursive: true, force: true });
execFileSync(process.execPath, [tsc, '-p', 'tsconfig.build.json'], { cwd: root, stdio: 'inherit' });
