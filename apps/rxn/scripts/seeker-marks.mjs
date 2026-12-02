#!/usr/bin/env node
/**
 * What a build's browser files carry of the Seeker's sign-in: each mark below is a string only that path's code
 * has — Mobile Wallet Adapter's own storage, the relay, Seeker Connect's own storage and UI, the engine's text and formula, this site's own memory of the
 * account. A build without `RXN_SEEKER_CONNECT` must carry none (`tests/seeker.test.mjs` reads `.next` when there is
 * one); a build with it carries them all.
 *
 *   node scripts/seeker-marks.mjs [.next]    — prints each mark and the files that carry it, and the build's flag
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SEEKER_MARKS = [
  'SolanaMobileWalletAdapterDefaultAuthorizationCache',
  'relay.solanamobile.com',
  'SeekerConnectAuthorizationCache',
  'seeker-connect-progress',
  'creates the key of your RXN trading account',
  '/solana-account/v',
  'rxn.seeker.v1',
  'solana:signMessage',
  '/api/seeker/transfer',
];

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(?:js|css|html|json|txt)$/.test(name) ? [path] : [];
  });
}

/** Each mark and the browser files of a build (`.next/static`) that carry it; and the flag the build was made with. */
export function seekerMarks(next) {
  const found = Object.fromEntries(SEEKER_MARKS.map((mark) => [mark, []]));
  const statics = join(next, 'static');
  for (const file of existsSync(statics) ? files(statics) : []) {
    const text = readFileSync(file, 'utf8');
    for (const mark of SEEKER_MARKS) if (text.includes(mark)) found[mark].push(file.slice(next.length + 1));
  }
  let flag = null;
  try {
    flag = JSON.parse(readFileSync(join(next, 'required-server-files.json'), 'utf8')).config?.env?.NEXT_PUBLIC_RXN_SEEKER_CONNECT ?? null;
  } catch {
    /* No build here. */
  }
  return { flag, found, chunks: existsSync(statics) ? files(statics).filter((f) => f.endsWith('.js')).length : 0 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const next = process.argv[2] ?? '.next';
  const { flag, found, chunks } = seekerMarks(next);
  console.log(`build: ${next}, RXN_SEEKER_CONNECT → ${flag}, ${chunks} browser chunks`);
  for (const [mark, where] of Object.entries(found)) console.log(`${where.length ? 'HAS ' : 'none'}  ${mark}${where.length ? `  (${where.length}: ${where.slice(0, 3).join(', ')})` : ''}`);
}
