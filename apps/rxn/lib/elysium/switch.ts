/**
 * The switch of rxn.gg/elysium, `RXN_ELYSIUM_HUB`: the section — its page and its server route — is served only
 * when the deployment says on (`1`, `true`, `yes` or `on`, in any case); unset, empty or anything else, it is no page
 * (404), as if it were not built. Read on the server on each request: no build carries it to the browser.
 *
 * The section stands on RXN's reads of Elysium (`RXN_ELYSIUM_READS`, `lib/reads/elysium/switch.ts`): with those off it is
 * served and says that its data is not read on this site — never a figure in its place.
 *
 * Pure, no imports: `node --test` imports this module directly, and a page may import it without reaching the reads.
 */

export const ELYSIUM_HUB_SWITCH = 'RXN_ELYSIUM_HUB';

/** The section's address on the site. */
export const ELYSIUM_PATH = '/elysium';

/** The section's tabs, in the order the page shows them: three of them open later and say so. */
export const ELYSIUM_TABS = ['discover', 'swap', 'vaults', 'agents', 'perps', 'leaderboard'] as const;
export type ElysiumTab = (typeof ELYSIUM_TABS)[number];
/** The tabs that are not built yet: each says what it will be, with no figure. */
export const SOON_TABS: readonly ElysiumTab[] = ['vaults', 'agents', 'perps'];

/** A tab from a link's `?tab=`: one of the section's, else Discover. */
export const tabOf = (value: unknown): ElysiumTab => (typeof value === 'string' && (ELYSIUM_TABS as readonly string[]).includes(value) ? (value as ElysiumTab) : 'discover');

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether the deployment serves the section: on only when its word says on. */
export const elysiumHubOn = (env: Readonly<Record<string, string | undefined>>): boolean => ON.has((env[ELYSIUM_HUB_SWITCH] ?? '').trim().toLowerCase());
