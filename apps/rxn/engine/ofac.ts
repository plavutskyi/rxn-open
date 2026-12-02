/**
 * Whether an address is on the OFAC SDN list — looked up here, locally: no
 * provider learns who trades. An address, never a country (the country is
 * the person's own confirmation, `country.ts`).
 *
 * The same lookup as Ryntra's screening before signing (`ofacSdnEntry`),
 * over a copy of the same list (`ofac-list.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { OFAC_SDN_EVM_ADDRESSES, OFAC_SDN_SOURCE } from "./ofac-list.ts";

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

const OFAC_INDEX: ReadonlyMap<string, { sdnUid: number; chains: string }> = new Map(
  OFAC_SDN_EVM_ADDRESSES.map(([address, sdnUid, chains]) => [address, { sdnUid, chains }]),
);

/** The list's own date: what a refusal names. */
export const OFAC_LIST_DATE = OFAC_SDN_SOURCE.publishDate;

/** The SDN entry that lists this EVM address, or null. */
export function ofacSdnEntry(address: string): { sdnUid: number; chains: string } | null {
  if (!EVM_ADDRESS.test(address)) return null;
  return OFAC_INDEX.get(address.toLowerCase()) ?? null;
}
