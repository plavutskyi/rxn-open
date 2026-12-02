/**
 * Where an agent key and a mandate live on the person's computer when `connect` made them: `~/.rxn/agent-key` (only the
 * person's own user may read it) and `~/.rxn/mandate.json`. The server reads a key from a file named by
 * `RXN_AGENT_KEY_FILE`, so an MCP client's config holds a path — never the key itself.
 *
 * Relative imports only.
 */

import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const KEY_PATTERN = /^0x[0-9a-fA-F]{64}$/;

export type Places = Readonly<{ dir: string; key: string; mandate: string }>;

export const placesOf = (home: string): Places => {
  const dir = join(home, '.rxn');
  return { dir, key: join(dir, 'agent-key'), mandate: join(dir, 'mandate.json') };
};

/** Why others on this computer could read the file — or null. Windows keeps a user's files to the user by its own rules. */
export function looseProblem(path: string, platform: NodeJS.Platform = process.platform): string | null {
  if (platform === 'win32') return null;
  const mode = statSync(path).mode & 0o777;
  return mode & 0o077 ? `${path} can be read by other users of this computer (mode ${mode.toString(8)}): run chmod 600 ${path}` : null;
}

/** The key in a file, or why there is none. The key itself never goes into a message. */
export function readKeyFile(path: string): Readonly<{ key: string } | { problem: string }> {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return { problem: `no agent key at ${path}` };
  }
  const key = text.replace(/^﻿/, '').trim();
  return KEY_PATTERN.test(key) ? { key } : { problem: `${path} does not hold an agent key (0x and 64 hex characters)` };
}
