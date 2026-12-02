/**
 * Cashback's readers on this server: the switch and its day, RXN's builder, Hyperliquid's public `/info` and
 * builder files on mainnet — or, in `fixtures`, the made-up answers (`fixtures.ts`) —, and a trader's time in the RXN Cup,
 * which earns no cashback (`lib/cup-pool/pause.ts`). Null — cashback is off here.
 *
 * Server only. Relative imports only.
 */

import { URLS } from '../vendor/rxn-report/src/config.ts';
import { cupTimeOf } from '../cup-pool/pause.ts';
import type { CountDeps } from './count.ts';
import { fixtureFetchOf } from './fixtures.ts';
import { cashbackSetupOf } from './flag.ts';

type Env = Readonly<Record<string, string | undefined>>;

export function countReadersOf(env: Env = process.env): Omit<CountDeps, 'store' | 'now' | 'fresh'> | null {
  const setup = cashbackSetupOf(env);
  if (!setup) return null;
  const paused = cupTimeOf(env);
  return {
    infoUrl: URLS.info,
    filesUrl: URLS.builderFills,
    builder: setup.builder,
    from: setup.from,
    // A trader's time in the RXN Cup earns no cashback: the cup's pool takes that share instead.
    ...(paused ? { paused } : {}),
    ...(setup.mode === 'fixtures' ? { fetch: fixtureFetchOf(setup.builder, setup.from) } : {}),
  };
}
