/**
 * The children the tests start, the same on Windows as elsewhere.
 *
 * - `childEnv(extra)`: PATH, and on Windows only what Windows needs to start a process at all (its own folder, its shell,
 *   the extensions it runs, a temporary folder) — none of this machine's settings, no home: a test names its own.
 * - `runNpm(tool, args, options)`: npm's `npm` and `npx`. On Windows they are `.cmd` files, which Node starts only through
 *   a shell (and refuses without one): one line, each word in double quotes where cmd needs them — a path with a space.
 */

import { spawnSync } from "node:child_process";

const WINDOWS = ["SystemRoot", "SystemDrive", "windir", "ComSpec", "PATHEXT", "TEMP", "TMP"];

export const childEnv = (extra = {}) => ({
  PATH: process.env.PATH,
  ...(process.platform === "win32" ? Object.fromEntries(WINDOWS.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]])) : {}),
  ...extra,
});

/** A word as cmd takes it. A test's words hold no `"` and no `%`. */
export const cmdWord = (w) => (/^[\w@+=:,./\\-]+$/.test(w) ? w : `"${w}"`);

export function runNpm(tool, args, options = {}, platform = process.platform) {
  return platform === "win32" ? spawnSync([tool, ...args].map(cmdWord).join(" "), { ...options, shell: true }) : spawnSync(tool, args, options);
}
