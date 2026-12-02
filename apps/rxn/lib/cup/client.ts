/**
 * The page's side of the Community Cup: a person's place (`/api/cup`, `place`), and a winner's claim —
 * the server writes the words (`sign.ts`), the wallet signs them, the page sends the signature back. Words only: no
 * transaction, no approval, no gas. Joining a team is the competition's own signature (`lib/competitions/client.ts`).
 */

import type { Signer } from '../partners/client.ts';
import type { PlaceView } from './view.ts';

export type CupError = 'closed' | 'bad' | 'busy' | 'venue' | 'stale' | 'signer' | 'notFinal' | 'over' | 'noPrize' | 'declined' | 'unsigned' | 'noAnswer';
const KNOWN: readonly CupError[] = ['closed', 'bad', 'busy', 'venue', 'stale', 'signer', 'notFinal', 'over', 'noPrize'];

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

async function post(body: unknown): Promise<Readonly<{ ok: boolean; value: Record<string, unknown> }>> {
  const response = await fetch('/api/cup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: response.ok, value: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

const refusal = (value: Record<string, unknown>): CupError => (KNOWN.includes(value.code as CupError) ? (value.code as CupError) : 'noAnswer');

/** A wallet's place, worded by the server in the page's language. */
export async function lookPlace(address: string, locale: string): Promise<Readonly<{ ok: true; place: PlaceView } | { ok: false; error: CupError }>> {
  try {
    const sent = await post({ step: 'place', address, locale });
    if (!sent.ok || !sent.value.place) return { ok: false, error: refusal(sent.value) };
    return { ok: true, place: sent.value.place as PlaceView };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}

/** A winner's claim, signed by the winning wallet. */
export async function claimCup(provider: Signer, address: string): Promise<Readonly<{ ok: true } | { ok: false; error: CupError }>> {
  let words: Record<string, unknown>;
  try {
    const prepared = await post({ step: 'prepare', kind: 'claim', address });
    if (!prepared.ok || typeof prepared.value.message !== 'string') return { ok: false, error: refusal(prepared.value) };
    words = prepared.value;
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
  let signature: unknown;
  try {
    signature = await provider.request({ method: 'personal_sign', params: [hexOf(words.message as string), address] });
  } catch (error) {
    const reason = (error as { code?: unknown } | null)?.code;
    return { ok: false, error: reason === 4001 || reason === 'ACTION_REJECTED' ? 'declined' : 'unsigned' };
  }
  try {
    const sent = await post({ kind: 'claim', address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature });
    return sent.ok ? { ok: true } : { ok: false, error: refusal(sent.value) };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}
