/**
 * The switch of the bots page, `RXN_BOTS_PAGE`: on — `1`, `true`, `yes` or `on` in any case — rxn.gg/bots and
 * rxn.gg/bots/new/grid are pages of their own; off — unset, empty, `0`, `false`, `no`, `off` — or any other word: they
 * answer 404, and the short address /bots keeps moving to the terminal's Bots (`lib/aliases.ts`). Off wherever a
 * deployment does not name it.
 *
 * Read on the server: the pages are drawn per request, and the move is the build's (`next.config.ts`), so a deployment
 * turns both together.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const BOTS_PAGE_SWITCH = 'RXN_BOTS_PAGE';

const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['', '0', 'false', 'no', 'off']);

/** The switch's word: true, false, or null — a word that is neither, read as off. */
export function botsPageSwitchOf(value: string | undefined): boolean | null {
  const word = (value ?? '').trim().toLowerCase();
  return ON.has(word) ? true : OFF.has(word) ? false : null;
}

/** Whether a deployment serves the bots page: on only when its word says on. */
export const botsPageOn = (env: Readonly<Record<string, string | undefined>>): boolean => botsPageSwitchOf(env[BOTS_PAGE_SWITCH]) === true;

/** The short address of Bots in English (`/bots`) or a language's (`/uk/bots`). */
const BOTS_SHORT = /^(?:\/[a-z]{2})?\/bots$/;

/**
 * The site's moves with the bots page in mind: while the page is on, /bots (and `/uk/bots`…) is the page itself, so
 * its move to the terminal goes; every other move stays as it is. Off, the list is the same list.
 */
export function aliasesWithBotsPage<A extends Readonly<{ source: string }>>(aliases: readonly A[], env: Readonly<Record<string, string | undefined>>): A[] {
  return botsPageOn(env) ? aliases.filter((alias) => !BOTS_SHORT.test(alias.source)) : [...aliases];
}

/**
 * The market maker's page, `RXN_MM`: `on` — the server's own word, read the same there — with the bots page on, rxn.gg/bots/new/mm is a page of its own and
 * the bots page offers it; off — unset or any word but on — it answers 404 and nothing names it. Off wherever a
 * deployment does not name it: the market maker runs only on RXN's server, and the page alone starts nothing.
 */
export const MM_PAGE_SWITCH = 'RXN_MM';

/** Whether a deployment serves the market maker's page: the bots page on, and its own switch on. */
export const mmPageOn = (env: Readonly<Record<string, string | undefined>>): boolean => botsPageOn(env) && (env[MM_PAGE_SWITCH] ?? '').trim().toLowerCase() === 'on';
