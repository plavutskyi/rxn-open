/**
 * Made-up competitions for `RXN_COMPETITIONS=fixtures` and the admin on fixtures (never on a deployment,
 * `store.ts`): one running with its table, one that starts soon, one that ended — to look at rxn.gg/c/<code> and the
 * desk on this machine without reaching Hyperliquid. Made-up addresses, made-up figures, the same on every run; each
 * figure is what the engine would say of such an account (`engine/competition.ts`). Pure but for `seedFixtures`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { DEFAULT_COMPETITION_RULES, type Account } from '../../engine/competition.ts';
import type { Competition } from './model.ts';
import type { CompetitionStore, Reading } from './store.ts';

const DAY = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The running one: its link opens with the fixtures' partner (`lib/partners/fixtures.ts` `FIXTURE_CODE`). */
export const FIXTURE_COMPETITION = 'nightdesk-cup';

/** A steady number from an address and a salt: the same on every run. */
function seeded(address: string, salt: number): number {
  let x = (parseInt(address.slice(2, 10), 16) ^ (salt * 0x9e3779b1)) >>> 0 || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return (x >>> 0) / 4_294_967_296;
}

/** A made-up account's period, as the engine would read it: capital, a return either way, a drawdown. Volume apart. */
export function fixtureAccount(address: string): Account {
  const capitalUsd = Math.round(1_500 + seeded(address, 1) * 60_000);
  const returnBps = Math.round(-1_400 + seeded(address, 2) * 3_600);
  const pnlUsd = Math.round(capitalUsd * returnBps) / 10_000;
  const drawdownBps = Math.round(80 + seeded(address, 3) * (returnBps < 0 ? 3_400 : 1_600));
  return { address, closedUsd: pnlUsd, accountUsd: pnlUsd, pnlUsd, capitalUsd, returnBps, drawdownBps, fills: Math.round(4 + seeded(address, 4) * 300), thin: false };
}

/** A made-up account's volume on RXN over a period. */
export const fixtureVolume = (address: string): number => (seeded(address, 5) < 0.12 ? Math.round(seeded(address, 6) * 900) : Math.round(2_000 + seeded(address, 6) ** 2 * 900_000));

/** Made-up wallets: `0x…c0de<n>`. */
export const fixtureWallet = (n: number): string => `0x${(0xa11ce000 + n * 0x10101).toString(16).padStart(8, '0')}${'0'.repeat(28)}${n.toString(16).padStart(4, '0')}`;

/** The three competitions, around `now`. */
export function fixtureCompetitions(now: number): readonly Competition[] {
  const today = Date.parse(`${dayOf(now)}T00:00:00Z`);
  return [
    { code: FIXTURE_COMPETITION, name: 'Night Desk Cup', partner: 'nightdesk', from: dayOf(today - 5 * DAY), to: dayOf(today + 9 * DAY), rules: DEFAULT_COMPETITION_RULES, at: now - 6 * DAY, closedAt: null },
    { code: 'kiyo-volume-week', name: 'Kiyo · Volume week', partner: 'kiyo', from: dayOf(today + 3 * DAY), to: dayOf(today + 9 * DAY), rules: { rank: 'volume', minVolumeUsd: 0, maxDrawdownBps: null }, at: now - DAY, closedAt: null },
    { code: 'delta-sprint', name: 'Delta Flow sprint', partner: null, from: dayOf(today - 6 * DAY), to: dayOf(today - 2 * DAY), rules: { rank: 'pnl', minVolumeUsd: 5_000, maxDrawdownBps: 3_000 }, at: now - 8 * DAY, closedAt: null },
  ];
}

/** The competitions, their people and their readings, into a store. */
export async function seedFixtures(store: CompetitionStore, now: number): Promise<void> {
  const [cup, soon, ended] = fixtureCompetitions(now);
  for (const c of [cup, soon, ended]) await store.create(c);
  const read: Record<string, Reading> = {};
  for (let n = 1; n <= 17; n += 1) {
    const address = fixtureWallet(n);
    await store.join(cup.code, address, now - (6 - (n % 5)) * DAY + n * 60_000);
    // The last one joined a minute ago: not read yet.
    if (n < 17) read[address] = { readAt: now - (n % 7) * 60_000, account: fixtureAccount(address) };
  }
  await store.putReadings(cup.code, read);
  for (let n = 20; n <= 23; n += 1) await store.join(soon.code, fixtureWallet(n), now - n * 3_600_000);
  const done: Record<string, Reading> = {};
  for (let n = 30; n <= 38; n += 1) {
    await store.join(ended.code, fixtureWallet(n), now - 8 * DAY);
    done[fixtureWallet(n)] = { readAt: now - DAY, account: fixtureAccount(fixtureWallet(n)), final: true };
  }
  await store.putReadings(ended.code, done);
}
