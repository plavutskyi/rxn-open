/**
 * An agent's skill passport as rxn.gg serves it (`/v1/agents/{id}/passport`): the agent's listing (RXN's own,
 * or the market's), its signed runs as the store keeps them — each account with its own `from` and `until`, the words
 * it signed (a run is the account's own; wallets are public) — the skill files RXN shows for it (`house.ts`; a creator's
 * agent has none yet — its marks still make rows), and a window that ends a minute before the last whole minute: close
 * to when it is read, so an account's fills made after it are few (the room `engine/skill-passport.ts` leaves for them
 * when it says part of history), and late enough that Hyperliquid has every fill before it. The passport itself is the
 * engine's: every request to Hyperliquid and the hash come with it.
 *
 * Pure but for the reads it is handed. Relative imports only: `node --test` imports this module directly.
 */

import { readPassport, type Passport, type PassportBody } from '../../engine/skill-passport.ts';
import { houseById } from '../agents/house.ts';
import type { Listing } from '../agents/listing.ts';
import type { Run } from '../agents/ledger.ts';
import { skillsOfAgent } from './house.ts';

const MINUTE = 60_000;

/** What a passport is read with: the agent's listing and runs, Hyperliquid's info, the network, the clock. */
export type PassportSource = Readonly<{
  listing: (id: string) => Promise<Listing | null>;
  runs: () => Promise<readonly Run[]>;
  info: (body: PassportBody) => Promise<unknown>;
  network: 'mainnet' | 'testnet';
  now: () => number;
}>;

/** An agent's address on rxn.gg: what the route takes. */
export const AGENT_ID = /^[a-z0-9-]{3,20}$/;

/** The window's end for a passport read at `now`: a minute before the last whole minute. */
export const passportEndOf = (now: number): number => Math.floor(now / MINUTE) * MINUTE - MINUTE;

/** The passport of agent `id`, or null — no such agent: its runs, each account within its own. */
export async function passportFor(id: string, source: PassportSource): Promise<Passport | null> {
  if (!AGENT_ID.test(id)) return null;
  const listing = houseById(id) ?? (await source.listing(id));
  if (!listing) return null;
  const runs = (await source.runs()).filter((r) => r.agent === listing.id).map((r) => ({ account: r.account, from: r.from, until: r.until }));
  return readPassport({ agent: { id: listing.id, n: listing.n }, network: source.network, to: passportEndOf(source.now()), runs, skills: skillsOfAgent(listing.id) }, source.info);
}
