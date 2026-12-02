/**
 * rxn.gg's company pages: who RXN is, how it stands, how it keeps people safe, what changed, what comes next, its
 * brand and where to get help. Their words are `i18n/messages/*\/company.ts` (12 languages); what they list — the parts
 * the status page checks, the changelog, the roadmap, the colours — is beside this file, the facts read from the code.
 *
 * Only what is true: the operator is «RXN», the contacts are the operator's own (`../legal/pages.ts`
 * `CONTACT`), no person, address, team or figure that is not in the code or in public data.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const COMPANY_DOCS = ['about', 'brand', 'changelog', 'roadmap', 'security', 'status', 'support'] as const;
export type CompanyPage = (typeof COMPANY_DOCS)[number];

export const COMPANY_PATHS: Readonly<Record<CompanyPage, string>> = {
  about: '/about',
  brand: '/brand',
  changelog: '/changelog',
  roadmap: '/roadmap',
  security: '/security',
  status: '/status',
  support: '/support',
};

/** Every company address of the English site, by the alphabet, one a line. */
export const COMPANY_PAGES: readonly string[] = [
  '/about',
  '/brand',
  '/changelog',
  '/roadmap',
  '/security',
  '/status',
  '/support',
];

/** The order a person reads them in: the pages' own row and the footer's two columns. */
export const COMPANY_ORDER: readonly CompanyPage[] = ['about', 'roadmap', 'changelog', 'brand', 'support', 'status', 'security'];

/** The day the pages last changed — moved by hand with them (the sitemap's date). */
export const COMPANY_UPDATED = '2026-11-11';

/** The day trading opened on rxn.gg: what «About» says. */
export const TRADING_SINCE = '2026-11-01';

/** Hyperliquid's own pages the company pages link to. */
export const HYPERLIQUID_LINKS = {
  status: 'https://hyperliquid.statuspage.io/',
  app: 'https://app.hyperliquid.xyz',
  brand: 'https://hyperliquid.gitbook.io/hyperliquid-docs/brand-kit',
  explorer: (address: string) => `https://app.hyperliquid.xyz/explorer/address/${address}`,
} as const;

/** RXN on DefiLlama: its protocol `rxn`. */
export const DEFILLAMA_URL = 'https://defillama.com/protocol/rxn';

/** `/.well-known/security.txt` (RFC 9116). */
export const SECURITY_TXT_PATH = '/.well-known/security.txt';
