/**
 * `rxn-mcp verify-passport`: an agent's skill passport recounted on this computer — the requests to
 * Hyperliquid's public info made again from the passport's own window and runs (never the requests it names: a passport
 * whose requests were narrowed by hand parts), the passport counted again from their answers by the same engine, and
 * compared: the hash it states, the hash of what it states, the recount's, and request by request. A passport is a file, its JSON, or an
 * agent's address on rxn.gg (then read from rxn.gg/v1/agents/<id>/passport).
 *
 *   rxn-mcp verify-passport passport.json
 *   rxn-mcp verify-passport trend-rider
 *
 * Prints the verdict as JSON; exits 0 when it is the same passport, 1 when it parts or cannot be read. Reads only.
 *
 * Relative imports only.
 */

import { readFileSync } from 'node:fs';
import { PASSPORT_FORMAT, verifyPassport, type Passport } from '../../rxn/engine/skill-passport.ts';
import { createHl, type Hl } from './hl.ts';
import { fetchPassport } from './tools/skills.ts';
import { RXN_SITE } from './trading/standing.ts';

export type VerifyIo = Readonly<{
  out: (text: string) => void;
  note: (text: string) => void;
  fetch?: typeof fetch;
  /** Hyperliquid for a network: the real one, or a test's. */
  hlOf?: (network: 'mainnet' | 'testnet') => Hl;
  site?: string;
}>;

export const VERIFY_USAGE = 'usage: verify-passport <passport.json | its JSON | an agent on rxn.gg, e.g. trend-rider>';

export async function verifyPassportCommand(argv: readonly string[], io: VerifyIo): Promise<number> {
  const what = argv[0]?.trim();
  if (!what || argv.length > 1) return (io.note(VERIFY_USAGE), 1);
  let passport: Passport;
  try {
    if (/^[a-z0-9-]{3,20}$/.test(what) && !what.endsWith('.json')) passport = await fetchPassport(what, { fetch: io.fetch, site: io.site ?? RXN_SITE });
    else passport = JSON.parse((what.startsWith('{') ? what : readFileSync(what, 'utf8')).replace(/^﻿/, '')) as Passport;
  } catch (error) {
    return (io.note(`the passport could not be read: ${error instanceof Error ? error.message : String(error)}`), 1);
  }
  if (passport?.format !== PASSPORT_FORMAT || !Array.isArray(passport.requests) || !Array.isArray(passport.runs)) return (io.note(`not a passport: its format is «${PASSPORT_FORMAT}», with its runs and requests.`), 1);
  const hl = (io.hlOf ?? ((network) => createHl({ network, fetch: io.fetch })))(passport.network);
  try {
    const verdict = await verifyPassport(passport, (body) => hl.info(body));
    io.out(`${JSON.stringify({ agent: passport.agent.id, network: passport.network, window: passport.window, ...verdict }, null, 2)}\n`);
    const history = passport.history?.whole === false ? ` ${passport.says.slice(passport.says.indexOf('Part of history'))}` : '';
    io.note(
      verdict.same
        ? `the same passport: ${verdict.requests} requests to Hyperliquid, hash ${verdict.hash.recounted}.${history}`
        : `it parts: ${verdict.differs.join(', ') || 'its hash'}${verdict.requestsDiffer.length > 0 ? `; ${verdict.requestsDiffer.length} requests it names are not the ones its window and runs make` : ''}${verdict.answersDiffer.length > 0 ? `; ${verdict.answersDiffer.length} answers differ from the ones it names` : ''}.`,
    );
    return verdict.same ? 0 : 1;
  } catch (error) {
    return (io.note(`Hyperliquid could not be read: ${error instanceof Error ? error.message : String(error)}`), 1);
  }
}
