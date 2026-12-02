/**
 * The hosts RXN News cites as sources: where the editor's facts are read and written (Hyperliquid, its docs, SEC EDGAR,
 * the calendars' official pages) and RXN's own pages. A page that shows an article's sources outside rxn.gg/news — the
 * trader journal's headlines — links to a source only on one of these, over https; any other address is shown as its
 * name alone, never as a link.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const SOURCE_HOSTS: ReadonlySet<string> = new Set([
  'rxn.gg',
  'hyperliquid.xyz',
  'app.hyperliquid.xyz',
  'api.hyperliquid.xyz',
  'hyperliquid.gitbook.io',
  'docs.trade.xyz',
  'modelcontextprotocol.io',
  'www.sec.gov',
  'data.sec.gov',
  'www.bls.gov',
  'www.federalreserve.gov',
  'www.nasdaq.com',
  'api.nasdaq.com',
  'www.nasdaqtrader.com',
  'www.nyse.com',
  'www.eia.gov',
  'www.opec.org',
]);

/**
 * A source's address as a page may link it: a plain `https://` address on `SOURCE_HOSTS`, with no user, password or
 * port; anything else — another scheme, `//host`, a host off the list — null.
 */
export function sourceHref(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('https://') || /[\s"<>\\]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !SOURCE_HOSTS.has(url.hostname)) return null;
  return url.href;
}
