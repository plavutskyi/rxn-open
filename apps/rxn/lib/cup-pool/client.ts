/**
 * The page's side of joining the RXN Cup: the server writes the words (`join.ts`), the wallet signs them, the
 * page sends the signature back. The wallet signs words only: no transaction, no approval, no gas.
 */

import type { Signer } from '../partners/client.ts';

/** Why it did not go through: a refusal of the server (`join.ts` `JOIN_REFUSALS`) or of the page itself. */
export type CupJoinError = 'closed' | 'bad' | 'busy' | 'over' | 'full' | 'region' | 'sanctioned' | 'unknown' | 'stale' | 'signer' | 'other' | 'declined' | 'noAnswer';

const KNOWN: readonly CupJoinError[] = ['closed', 'bad', 'busy', 'over', 'full', 'region', 'sanctioned', 'unknown', 'stale', 'signer', 'other'];

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;
const refusal = (value: Record<string, unknown>): CupJoinError => (KNOWN.includes(value.code as CupJoinError) ? (value.code as CupJoinError) : 'noAnswer');

async function post(body: unknown): Promise<Readonly<{ ok: boolean; value: Record<string, unknown> }>> {
  const response = await fetch('/api/cup-pool', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: response.ok, value: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

/** Whether a wallet is in this season, and in which cup (null — RXN's own); null — the answer did not come. */
export async function joinedOf(address: string): Promise<Readonly<{ joined: boolean; cup: string | null }> | null> {
  try {
    const response = await fetch(`/api/cup-pool?address=${address}`, { cache: 'no-store' });
    const body = (await response.json().catch(() => null)) as { joined?: unknown; cup?: unknown } | null;
    if (!response.ok || !body || typeof body.joined !== 'boolean') return null;
    return { joined: body.joined, cup: typeof body.cup === 'string' ? body.cup : null };
  } catch {
    return null;
  }
}

/** Join with one signature; `lang` — the page's language, the words the wallet shows are in. */
export async function signJoin(provider: Signer, address: string, cup: string | null, lang: string): Promise<Readonly<{ ok: true } | { ok: false; error: CupJoinError }>> {
  let words: Record<string, unknown>;
  try {
    const prepared = await post({ step: 'prepare', address, cup, lang });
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
    return { ok: false, error: reason === 4001 || reason === 'ACTION_REJECTED' ? 'declined' : 'noAnswer' };
  }
  try {
    const sent = await post({ address: words.address, cup, lang, nonce: words.nonce, issuedAt: words.issuedAt, signature });
    return sent.ok ? { ok: true } : { ok: false, error: refusal(sent.value) };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}
