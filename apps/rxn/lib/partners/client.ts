/**
 * The page's side of the partner programme: ask `/api/partners`; for a claim, a join or a look at one's own
 * page, have the server write the words (`sign.ts`), the wallet sign them, and send the signature back. The wallet signs
 * words only — no transaction, no approval, no gas. A join taken is a step of the place this browser came by
 * (`lib/ref.ts`, `partner`: counted once, only with the count of places on).
 */

import partnersEn from '../../i18n/messages/en/partners.ts';
import { markRef } from '../ref.ts';
import type { Cabinet } from './cabinet.ts';
import type { ClubView } from './club-view.ts';
import type { CreatorView } from '../creator-program/view.ts';
import type { Source } from './code.ts';
import type { Desk } from './desk.ts';
import type { SignedKind } from './sign.ts';
import type { Counts } from './store.ts';

export type PartnerView = Readonly<{
  open: boolean;
  /** `months` — the term by the rules this deployment counts by (null — no end); absent — the first rules' twelve. */
  partner?: Readonly<{ code: string; link: string; shareBps: number; revoked?: boolean; months?: number | null }> | null;
  counts?: Counts;
  stats?: Readonly<{ through: string; traders: number; volumeMicro: number; feesMicro: number; earnedMicro: number; paidMicro: number; owedMicro: number }> | null;
  /** The partner's own payouts, newest first. */
  payouts?: readonly Readonly<{ at: number; micro: number; tx: string }>[];
  /** «Claim»: the partner's ask to be paid now, while no payout came after it; null — none. */
  asked?: Readonly<{ at: number; micro: number }> | null;
  /** The partner's referrals, weeks and days; null before the first weekly statement. */
  cabinet?: Cabinet | null;
  /** The daily desk, where it is on; null when its read failed. Absent where it is off. */
  desk?: Desk | null;
  /** The community page the partner asked for, beside the desk; null — none yet. */
  club?: ClubView | null;
  /** The creator programme's application, where the programme is on; null — none yet. Absent where it is off. */
  creator?: CreatorView | null;
}>;

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

/**
 * Why a send did not go through, when the page itself knows: the key of `errors` in the `partners` dictionary
 * (`i18n/messages/en/partners.ts`), which a page says in its language. With none, `error` is the server's own refusal.
 */
export type SendError = 'noAnswer' | 'declined' | 'unsigned' | 'notTaken';

/**
 * `error` keeps the English words for a caller that has no dictionary at hand; `code`, when set, is what to say instead;
 * `reason` — the server's own word for why, where it gives one (a community page's request: `noLink`, `pageTaken`, `pageLive`, `pageName`, `stale`;
 * an application to the creator programme: `noLink`, `channel`, `country`, `contact`, `closed`, `xHere`, `accepted`, `stale`).
 */
export type Sent = Readonly<{ ok: true; view?: PartnerView } | { ok: false; error: string; code?: SendError; own?: boolean; reason?: string }>;

/** The English words of each, from the source dictionary: for a caller that says `error` as it is. */
const ENGLISH: Readonly<Record<SendError, string>> = partnersEn.errors;

const failed = (code: SendError): Extract<Sent, { ok: false }> => ({ ok: false, error: ENGLISH[code], code });

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

export async function readPartners(query = ''): Promise<PartnerView & Readonly<{ valid?: boolean; free?: boolean }>> {
  const response = await fetch(`/api/partners${query}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(ENGLISH.noAnswer);
  return (await response.json()) as PartnerView;
}

async function post(body: unknown): Promise<Readonly<{ ok: boolean; value: Record<string, unknown> }>> {
  const response = await fetch('/api/partners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: response.ok, value: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

/**
 * The server writes the words, the wallet signs them, the page sends them: the server's answer, or its refusal in words.
 * A community page's request carries its name and language (`club`), an application to the creator programme its channel,
 * country and contact (`creator`), in the words signed.
 */
export async function signAndSend(
  provider: Signer,
  kind: SignedKind,
  code: string,
  address: string,
  source: Source | null = null,
  club: Readonly<{ name: string; lang: string }> | null = null,
  creator: Readonly<{ channel: string; country: string; contact: string }> | null = null,
): Promise<Sent> {
  const ask = { kind, ...(kind === 'view' ? {} : { code }), address, ...(kind === 'club' && club ? { name: club.name, lang: club.lang } : {}), ...(kind === 'creator' && creator ? { channel: creator.channel, country: creator.country, contact: creator.contact } : {}) };
  let words: Record<string, unknown>;
  try {
    const prepared = await post({ step: 'prepare', ...ask });
    if (!prepared.ok || typeof prepared.value.message !== 'string')
      return typeof prepared.value.error === 'string' ? { ok: false, error: prepared.value.error, ...(typeof prepared.value.reason === 'string' ? { reason: prepared.value.reason } : {}) } : failed('noAnswer');
    words = prepared.value;
  } catch {
    return failed('noAnswer');
  }
  let signature: unknown;
  try {
    signature = await provider.request({ method: 'personal_sign', params: [hexOf(words.message as string), address] });
  } catch (error) {
    const reason = (error as { code?: unknown } | null)?.code;
    return failed(reason === 4001 || reason === 'ACTION_REJECTED' ? 'declined' : 'unsigned');
  }
  try {
    const sent = await post({ ...ask, address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature, ...(kind === 'join' && source ? { source } : {}) });
    const reason = typeof sent.value.reason === 'string' ? { reason: sent.value.reason } : {};
    if (!sent.ok) return typeof sent.value.error === 'string' ? { ok: false, error: sent.value.error, own: sent.value.own === true, ...reason } : { ...failed('notTaken'), own: sent.value.own === true };
    if (kind === 'join') markRef('partner');
    return { ok: true, ...('partner' in sent.value ? { view: sent.value as PartnerView } : {}) };
  } catch {
    return failed('noAnswer');
  }
}
