/**
 * The switch of the HIP-3 venues' pages: `RXN_DEX=on` — rxn.gg/dex/<name> answers each venue with a market
 * that trades, and the sitemap lists those a search keeps; anything else — nothing, a typo — and every address under
 * /dex is a 404 and the sitemap names none. Read where the page is drawn, as `RXN_COMPETITIONS` is: the pages
 * are drawn on request, so no build carries it. Off wherever a deployment does not name it: switching it on turns it
 * on. Pure. Relative imports only.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const DEX_FLAG = 'RXN_DEX';

/** Whether rxn.gg/dex/<name> answers on this deployment. */
export const dexOpen = (env: Env = process.env): boolean => env[DEX_FLAG]?.trim().toLowerCase() === 'on';
