/**
 * What `/api/partners` needs for the partner's desk on this deployment, or null while it is off (`RXN_PARTNER_DESK`,
 * `lib/network.ts`): the programme's store, the desk worked out from the daily summaries of the builder file and the count
 * of places, the community pages asked for, and whether a page's word is some competition's already. With
 * `RXN_PARTNERS_STORE=fixtures` off a deployment, the made-up desk (`desk-fixtures.ts`), one for the whole process.
 *
 * One wire a process for the same settings: the route asks for it on every request, and the desk's shared reads are
 * kept a minute per store (`desk-read.ts` `sharedOf`) — a store made anew each time would read the whole log and every
 * day on each sign-in.
 *
 * Server only. Relative imports only.
 */

import { competitionStoreOf } from '../competitions/store.ts';
import { partnerDeskOf } from '../network.ts';
import { refStoreOf } from '../ref-tally.ts';
import { statsStoreOf } from '../stats/stores.ts';
import { clubStoreOf, type ClubStore } from './clubs.ts';
import type { Desk } from './desk.ts';
import { deskWorld, type DeskWorld } from './desk-fixtures.ts';
import { readDesk } from './desk-read.ts';
import type { Partner } from './graph.ts';
import { partners2On } from './rules.ts';
import { partnerStoreOf, type PartnerStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type DeskWire = Readonly<{
  store: PartnerStore;
  desk: (partner: Partner, now: number) => Promise<Desk>;
  clubs: ClubStore | null;
  pageTaken: (code: string) => Promise<boolean>;
}>;

/** Any deployment — production or a preview — where made-up figures must never show. */
const deployed = (env: Env) => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

const WORLD = Symbol.for('rxn-partner-desk-world');

function world(second: boolean): DeskWorld {
  const held = globalThis as unknown as Record<symbol, DeskWorld | undefined>;
  held[WORLD] ??= deskWorld(Date.now(), second);
  return held[WORLD];
}

/** The settings a wire is made from: the same ones give the same wire. */
const WIRE_KEYS = ['RXN_PARTNER_DESK', 'RXN_PARTNERS_STORE', 'VERCEL_ENV', 'KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN', 'RXN_COMPETITIONS', 'NEXT_PUBLIC_RXN_REF_TALLY', 'VERCEL'] as const;

const WIRES = new WeakMap<object, { key: string; wire: DeskWire | null }>();

export function deskWireOf(env: Env = process.env): DeskWire | null {
  const key = JSON.stringify(WIRE_KEYS.map((k) => env[k] ?? null));
  const held = WIRES.get(env);
  if (held && held.key === key) return held.wire;
  const wire = makeWire(env);
  WIRES.set(env, { key, wire });
  return wire;
}

function makeWire(env: Env): DeskWire | null {
  if (!partnerDeskOf(env.RXN_PARTNER_DESK)) return null;
  const competitions = competitionStoreOf(env);
  const pageTaken = async (code: string) => (competitions ? (await competitions.get(code)) !== null : false);
  if (env.RXN_PARTNERS_STORE?.trim() === 'fixtures') {
    if (deployed(env)) return null;
    const made = world(partners2On(env));
    return { store: made.store, desk: (partner, now) => readDesk({ store: made.store, stats: made.stats, tally: made.tally, second: partners2On(env) }, partner, now), clubs: clubStoreOf(env), pageTaken };
  }
  const store = partnerStoreOf(env);
  if (!store) return null;
  const stats = statsStoreOf(env);
  const tally = refStoreOf(env);
  return { store, desk: (partner, now) => readDesk({ store, stats, tally, second: partners2On(env) }, partner, now), clubs: clubStoreOf(env), pageTaken };
}
