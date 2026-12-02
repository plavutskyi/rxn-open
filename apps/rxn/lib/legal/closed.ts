/**
 * Where RXN's derivatives are not offered ([Restricted Jurisdictions](/restricted)), by the place Vercel's edge gives a
 * request: the US and its territories, Canada, the UK; the sanctioned countries; and the occupied regions of Ukraine by
 * their region codes (Crimea, Sevastopol, Donetsk, Luhansk). The occupied parts of the Zaporizhzhia and Kherson regions
 * cannot be told from the rest by an address; there the Terms' own statement stands.
 *
 * The same list as the Assistant's (`lib/ai/http.ts` `CLOSED_COUNTRIES`, `CLOSED_REGIONS`) — a test holds the two
 * equal — kept here so a page that only asks «is this place closed?» (`app/api/region`) carries none of the Assistant.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const CLOSED_COUNTRIES: ReadonlySet<string> = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'CA', 'GB', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY']);
export const CLOSED_REGIONS: Readonly<Record<string, ReadonlySet<string>>> = { UA: new Set(['43', '40', '14', '09']) };

/**
 * Whether a place is closed: true or false by its country (and region), null when there is no country to read — off
 * Vercel, or an address its edge could not place. Unlike the Assistant's gate, which shuts on not knowing, this only
 * says what is known: a page uses it to name the true reason for a refusal it already met, never to refuse.
 */
export function closedPlace(country: string | null | undefined, region: string | null | undefined): boolean | null {
  const c = country?.trim().toUpperCase() ?? '';
  if (!/^[A-Z]{2}$/.test(c)) return null;
  const r = region?.trim().toUpperCase() ?? '';
  return CLOSED_COUNTRIES.has(c) || (CLOSED_REGIONS[c]?.has(r) ?? false);
}
