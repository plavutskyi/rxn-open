/**
 * A made-up season of the RXN Cup for a machine of one's own (`RXN_CUP_POOL=fixtures`): made-up wallets that
 * joined, with made-up fills counted through the engine, one made-up community. Never on a deployment — the switch reads
 * as off there (`flag.ts`) — and the page says on its face that the figures are made up.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { cupTallyOn, emptyCupTally, seasonOf, type CupFill } from '../../engine/cup-pool.ts';
import type { CommunityCup } from './communities.ts';
import type { CupPoolSetup } from './flag.ts';
import { termsOf, type Named } from './read.ts';
import type { CupPoolStore } from './store.ts';

const DAY_MS = 86_400_000;

/** The made-up community: its page is rxn.gg/cup/demo-desk on this machine only. */
export const FIXTURE_COMMUNITY: CommunityCup = { code: 'demo-desk', name: 'Demo Desk', lang: 'en', region: 'Made up', telegram: null };

/** A made-up wallet: a run of one letter nobody would take for a real address. */
export const fixtureAddress = (i: number): string => `0x${'f'.repeat(30)}${i.toString(16).padStart(10, '0')}`;

const COUNT = 26;
/** The first so many made-up wallets joined the made-up community's cup. */
const COMMUNITY_SIZE = 7;
const indexOf = (a: string) => Number.parseInt(a.slice(-10), 16);

export const fixtureNamed: Named = (a) => indexOf(a) < COMMUNITY_SIZE;

let seeded: string | null = null;

/** Seeds the store with the made-up season once: each wallet joined, its fills counted by the engine as any wallet's would be. */
export async function seedFixtures(store: CupPoolStore, setup: CupPoolSetup, now: number): Promise<void> {
  if (seeded === setup.from) return;
  seeded = setup.from;
  const { start, end } = seasonOf(setup.from);
  const until = Math.min(end, Math.floor(now / DAY_MS) * DAY_MS - DAY_MS);
  let seed = 3;
  const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  for (let i = 0; i < COUNT; i += 1) {
    const address = fixtureAddress(i);
    const cup = i < COMMUNITY_SIZE ? FIXTURE_COMMUNITY.code : null;
    await store.join({ address, cup, at: start });
    const scale = 0.4 + 3 * rand() ** 2;
    const days = 1 + Math.floor(rand() * Math.max(1, (until - start) / DAY_MS));
    const fills: CupFill[] = Array.from({ length: 6 + Math.floor(rand() * 30) }, (_, k) => {
      const px = 50_000 + Math.floor(rand() * 20_000);
      const sz = (0.05 + rand() * scale).toFixed(4);
      const notional = px * Number(sz);
      const rxn = Math.round(notional * 200);
      return { at: start + Math.floor(rand() * days) * DAY_MS + 3_600_000 + k, coin: k % 5 === 0 ? 'ETH' : 'BTC', side: k % 2 ? 'A' : 'B', px: String(px), sz, tid: k + 1, feeMicro: rxn + Math.round(notional * 450), builderFeeMicro: rxn, feeToken: 'USDC', pnlMicro: k % 2 ? Math.round((rand() - 0.42) * notional * 15_000) : 0, oid: k + 1, hash: `0x${k}`, crossed: true };
    });
    const terms = termsOf(setup, { cup }, fixtureNamed(address));
    // A few wallets have a fill or two no placing transaction proved — their orders placed before the window —, as the
    // page shows them.
    const prelim = (f: CupFill) => i % 7 === 3 && f.tid % 4 === 0;
    const tally = cupTallyOn(emptyCupTally(address, start), fills, until, (f) => (prelim(f) ? 'preliminary' : 'rxn'), terms);
    const why = i % 7 === 3 ? { window: tally.unprovenMicro } : {};
    const readAt = now - Math.floor(rand() * 10) * 60_000;
    await store.keep(address, { tally, terms, readAt, triedAt: readAt, failAt: null, anchor: null, orders: {}, why, busy: i % 7 === 3, complete: i !== 11 });
  }
}
