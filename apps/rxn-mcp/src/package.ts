/**
 * The package's own name and version, read from its `package.json` — in the repository (`src/`) and in the published
 * bundle (`dist/`) alike, one folder up — and how a person runs this server, which every command it prints is built from.
 *
 * - **Published** (no `"private": true` in `package.json`): `npx -y <name>`. The final name is chosen before
 *   publishing, and changes it there only.
 * - **Until then**: the build this process runs from, `node <its file>`. npm refuses a private package, so nothing RXN
 *   made is on npm under the name: what npm serves under it is someone else's, and a command that ran it would hand
 *   their code the path to the person's agent key with trading on. So no command this server prints runs `npx` then.
 */

import { readFileSync, realpathSync } from 'node:fs';
import { extname } from 'node:path';

const own = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { name: string; version: string; private?: boolean };

export const PACKAGE: Readonly<{ name: string; version: string }> = { name: own.name, version: own.version };

/** Whether the package is on npm under its name: never while `package.json` says `"private": true`. */
export const PUBLISHED = own.private !== true;

/** How an app starts the server: the published package through npx, or a build of it on this computer through node. */
export type Launch = Readonly<{ npx: string }> | Readonly<{ node: string; flags?: readonly string[] }>;

/** The flags of Node's own that a `.ts` entry may need to run again as it runs now; nothing else of `execArgv` is carried. */
const CARRIED = new Set(['--experimental-strip-types', '--experimental-transform-types', '--no-warnings']);

/**
 * How this server runs: published — the package by its name; until then — the file this process runs (`dist/rxn-mcp.js`,
 * or `src/cli.ts` in the repository), as an absolute path with symlinks resolved.
 */
export function launchOf(input: Readonly<{ published?: boolean; script?: string | undefined; execArgv?: readonly string[] }> = {}): Launch {
  if (input.published ?? PUBLISHED) return { npx: PACKAGE.name };
  const script = input.script ?? process.argv[1] ?? '';
  let file = script;
  try {
    file = realpathSync(script);
  } catch {
    /* Not on disk (a test's name for it): as given. */
  }
  const flags = extname(file) === '.ts' ? (input.execArgv ?? process.execArgv).filter((f) => CARRIED.has(f)) : [];
  return { node: file, ...(flags.length ? { flags } : {}) };
}

/** The words that start this server in a shell, before its own arguments. */
export function runWords(launch: Launch = launchOf()): readonly string[] {
  return 'npx' in launch ? ['npx', '-y', launch.npx] : ['node', ...(launch.flags ?? []), launch.node];
}

/** A word a shell takes as it is: quoted only when it must be — in single quotes for sh, double for cmd and PowerShell. */
export function shellWord(w: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return /^[\w@%+=:,./\\-]+$/.test(w) ? w : `"${w.replace(/"/g, '\\"')}"`;
  return /^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`;
}

/** The command line that starts this server, as one string. */
export const runLine = (launch: Launch = launchOf(), platform: NodeJS.Platform = process.platform): string => runWords(launch).map((w) => shellWord(w, platform)).join(' ');

/** How a person runs this server, as this process runs it: `npx -y <name>` once published, `node <this file>` until then. */
export const RUN = runLine();
