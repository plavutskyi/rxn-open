/**
 * `npm publish` stops here unless it is meant. Publishing the package, its name and its licence are never decided by
 * a script; a session, a script or CI that runs `npm publish` by habit is refused. `--ignore-scripts` skips this guard,
 * so the stop nothing skips is `"private": true` in package.json: npm refuses a private package whatever the flags, and
 * `npm pack` goes on working. To publish, the operator takes `private` out and sets RXN_SDK_PUBLISH to the exact name@version
 * being published.
 */

import { readFileSync } from 'node:fs';

const { name, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const meant = `${name}@${version}`;
if (process.env.RXN_SDK_PUBLISH !== meant) {
  process.stderr.write(`publish refused: publishing ${meant} needs an explicit go-ahead. If it is given, take "private" out of package.json and run with RXN_SDK_PUBLISH=${meant}.\n`);
  process.exit(1);
}
