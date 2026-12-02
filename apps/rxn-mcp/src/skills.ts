/**
 * `rxn-mcp skills` — copies RXN's Skills (`skills/rxn-*`, each a folder with its `SKILL.md`) to where AI apps read them:
 * `~/.agents/skills` (Codex, Cursor, Gemini CLI and others that follow agentskills.io) and `~/.claude/skills` (Claude
 * Code) — or to one folder, `--to <dir>`. It writes only RXN's own folders and leaves everything else as it is.
 *
 * Relative imports only.
 */

import { cpSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The package's own `skills/` — one folder up from `src/` and from `dist/` alike. */
export const SKILLS_DIR = fileURLToPath(new URL('../skills/', import.meta.url));

export const skillNames = (dir: string = SKILLS_DIR): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith('rxn-') && existsSync(join(dir, d.name, 'SKILL.md')))
    .map((d) => d.name)
    .sort();

export function skillsCommand(argv: readonly string[], io: Readonly<{ home: string; out: (text: string) => void; note: (text: string) => void }>): number {
  const at = argv.indexOf('--to');
  const to = at >= 0 ? argv[at + 1] : undefined;
  if (at >= 0 && (!to || to.startsWith('--'))) return (io.note('--to names the folder to copy the Skills into.'), 1);
  const targets = to ? [resolve(to)] : [join(io.home, '.agents', 'skills'), join(io.home, '.claude', 'skills')];
  const names = skillNames();
  for (const target of targets) for (const name of names) cpSync(join(SKILLS_DIR, name), join(target, name), { recursive: true, force: true });
  io.out(`${[`RXN Skills: ${names.join(', ')}`, ...targets.map((t) => `  → ${t}`), 'Your AI app picks them up when it starts next.'].join('\n')}\n`);
  return 0;
}
