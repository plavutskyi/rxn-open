/**
 * The partner link a browser came with, kept by this browser alone (`localStorage`, no cookie): the code, when
 * it came, and the wallets that have since said «I came by this link» with their signature (`sign.ts`, join).
 *
 * - **The first link holds** for thirty days: a second partner's link in that time changes nothing. After thirty days
 *   the code is forgotten — joined or not — and the next link is the first again.
 * - The address bar drops the code once read (`via`), so a copied address carries no one's code.
 * - Nothing leaves the browser until the person signs the join in their wallet — then the code and the signature go to
 *   RXN's own `/api/partners`, and only when the programme is open there. One exception: in RXN for Android, «Open in
 *   MetaMask» carries the code as `via` to that wallet's browser (`lib/app-shell.ts` `walletBrowserUrl`).
 *
 * - **The place it came from** (`source`) rides with the code: the link's channel (`ref` `partner-x` → `x`…), or
 *   `card` for a shared card of a trade. A place, never a person; the join says it, so the partner sees which place
 *   brought whom.
 *
 * Pure but for the functions under «the page». Relative imports only: `node --test` imports this module directly.
 */

import { codeOf, isSource, VIA_PARAM, type Source } from './code.ts';
import { PARTNER } from './rules.ts';
import { parseMemory, refOf, REF_KEY, SHARE_REFS } from '../ref.ts';

export const PARTNER_KEY = 'rxn.partner.v1';

const TTL_MS = PARTNER.windowDays * 86_400_000;

export type PartnerMemory = Readonly<{ code: string; at: number; joined: readonly string[]; dismissed?: boolean; source?: Source }>;

/** The place a visit's `ref` tag names, as a partner's source: its link's channel, or a shared card; null for any other. */
export function sourceOfRef(ref: string | null | undefined): Source | null {
  if (!ref) return null;
  if (ref === 'partner') return 'direct';
  if (ref.startsWith('partner-')) {
    const channel = ref.slice('partner-'.length);
    return isSource(channel) && channel !== 'direct' ? channel : null;
  }
  return (SHARE_REFS as readonly string[]).includes(ref) ? 'card' : null;
}

/** What the browser kept, if it is whole and not older than thirty days. */
export function parsePartner(raw: string | null, now: number): PartnerMemory | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as { code?: unknown; at?: unknown; joined?: unknown; dismissed?: unknown; source?: unknown };
    const code = codeOf(m.code);
    if (!code || typeof m.at !== 'number' || !Number.isFinite(m.at) || m.at > now + 60_000) return null;
    const joined = Array.isArray(m.joined) ? m.joined.filter((a): a is string => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a)).slice(0, 8) : [];
    if (now - m.at > TTL_MS) return null;
    return { code, at: m.at, joined, ...(m.dismissed === true ? { dismissed: true } : {}), ...(isSource(m.source) ? { source: m.source } : {}) };
  } catch {
    return null;
  }
}

/**
 * A visit with a partner's code: the first one holds; none or a bad one keeps what was there. The place it came from
 * goes with it — and fills in a code kept without one when the same code comes again with its place (a trade card's
 * page keeps the code first, its «Trade» button then says it was the card).
 */
export function keepFirst(memory: PartnerMemory | null, raw: string | null, now: number, source: Source | null = null): PartnerMemory | null {
  const code = codeOf(raw);
  if (!code) return memory;
  if (memory) return memory.code === code && !memory.source && source ? { ...memory, source } : memory;
  return { code, at: now, joined: [], ...(source ? { source } : {}) };
}

/** The memory once `address` has joined. */
export const joinedWith = (memory: PartnerMemory, address: string): PartnerMemory => ({
  ...memory,
  joined: [...new Set([...memory.joined, address.toLowerCase()])].slice(-8),
});

/** Whether to ask this wallet to join: a code is kept, this wallet has not joined, the person did not say «not now». */
export const askJoin = (memory: PartnerMemory | null, address: string | null): boolean =>
  !!memory && !!address && !memory.dismissed && !memory.joined.includes(address.toLowerCase());

/** The address without the code — what the address bar shows once it is read. */
export function withoutVia(href: string): string {
  const url = new URL(href);
  if (!url.searchParams.has(VIA_PARAM)) return href;
  url.searchParams.delete(VIA_PARAM);
  return url.toString();
}

/* ———— the page ———— */

export function loadPartner(): PartnerMemory | null {
  try {
    return parsePartner(localStorage.getItem(PARTNER_KEY), Date.now());
  } catch {
    return null;
  }
}

export function savePartner(memory: PartnerMemory | null): void {
  try {
    if (memory) localStorage.setItem(PARTNER_KEY, JSON.stringify(memory));
    else localStorage.removeItem(PARTNER_KEY);
  } catch {
    /* private mode or storage full: the link is simply not kept */
  }
}

/** On a page's first load: the link's code kept (the first one holds), the address bar cleaned. */
export function capturePartner(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(location.search);
  if (params.has(VIA_PARAM)) {
    // A moment later, as `captureRef` does: the router wraps `history` in an effect of its own that runs after this one.
    setTimeout(() => history.replaceState(null, '', withoutVia(location.href)), 0);
  }
  const before = loadPartner();
  const after = keepFirst(before, params.get(VIA_PARAM), Date.now(), sourceOfRef(refOf(params)));
  if (after !== before || !before) savePartner(after);
}

/**
 * The place to say with a join: the one kept with the code, or — for a code a trade card's page kept — the card, when
 * that is the tag this browser came with. Null when the browser does not know.
 */
export function joinSource(memory: PartnerMemory | null): Source | null {
  if (!memory) return null;
  if (memory.source) return memory.source;
  try {
    return sourceOfRef(parseMemory(localStorage.getItem(REF_KEY), Date.now())?.ref) === 'card' ? 'card' : null;
  } catch {
    return null;
  }
}
