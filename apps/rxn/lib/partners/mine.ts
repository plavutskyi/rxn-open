/**
 * A partner's own link, kept in this browser once rxn.gg/partners has shown it: the terminal's menu then
 * offers to copy it for that same wallet, with no signature asked again. Only the link — public anyway, it is what the
 * partner shares — and the address it belongs to; never a figure. Another wallet connected sees «Invite & earn» → /partners.
 */

const KEY = 'rxn.partner.link.v1';

/** Only RXN's own partner links are ever kept or offered: `https://rxn.gg/r/<code>`, or this deployment's own host. */
const LINK = /^https:\/\/([a-z0-9.-]+)\/r\/[a-z0-9-]{3,20}$/;
const ours = (host: string, here: string | null) => host === 'rxn.gg' || (here !== null && host === here);

export type Mine = Readonly<{ address: string; link: string }>;

/** What is kept, checked — RXN's link on rxn.gg or on `here` (this page's host): anything else is nothing. */
export function mineOf(raw: string | null, here: string | null = null): Mine | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const host = typeof v.link === 'string' ? LINK.exec(v.link)?.[1] : undefined;
    if (typeof v.address !== 'string' || !/^0x[0-9a-f]{40}$/.test(v.address) || !host || !ours(host, here)) return null;
    return { address: v.address, link: v.link as string };
  } catch {
    return null;
  }
}

/** Keeps the link of the partner `address` — the page's, once the server showed it. */
export function rememberMine(address: string, link: string): void {
  const mine = { address: address.toLowerCase(), link };
  if (!mineOf(JSON.stringify(mine), location.host)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(mine));
  } catch {
    /* private mode: nothing kept, the menu sends the partner to /partners */
  }
}

/** The link kept for `address`, or null. Browser only. */
export function mineFor(address: string | null): string | null {
  if (!address) return null;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  const mine = mineOf(raw, location.host);
  return mine && mine.address === address.toLowerCase() ? mine.link : null;
}

/** Drops the link kept for `address`: it has none any more, or RXN took it back. */
export function forgetMine(address: string): void {
  try {
    if (mineOf(localStorage.getItem(KEY), location.host)?.address === address.toLowerCase()) localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}
