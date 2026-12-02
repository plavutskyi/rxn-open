/**
 * The page's side of a community competition: the server writes the words (`sign.ts`), the wallet signs them,
 * the page sends the signature back — a join or a leave. The wallet signs words only: no transaction, no approval, no gas.
 * A join taken is a step of the place this browser came by (`lib/ref.ts`, `contest`: counted once, only with the count
 * of places on).
 */

import type { Signer } from '../partners/client.ts';
import { markRef } from '../ref.ts';
import type { CompetitionKind } from './sign.ts';

/**
 * Why it did not go through: a refusal of the server (`http.ts` `REFUSALS`, and the Community Cup's door on a team's join,
 * `lib/cup/gate.ts`) or of the page itself.
 */
export type JoinError = 'closed' | 'bad' | 'stale' | 'signer' | 'unknown' | 'over' | 'full' | 'busy' | 'empty' | 'venue' | 'left' | 'late' | 'region' | 'cupLate' | 'held' | 'team' | 'declined' | 'unsigned' | 'noAnswer';

export type JoinSent = Readonly<{ ok: true; joined: boolean } | { ok: false; error: JoinError }>;

const KNOWN: readonly JoinError[] = ['closed', 'bad', 'stale', 'signer', 'unknown', 'over', 'full', 'busy', 'empty', 'venue', 'left', 'late', 'region', 'cupLate', 'held', 'team'];

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

async function post(body: unknown): Promise<Readonly<{ ok: boolean; value: Record<string, unknown> }>> {
  const response = await fetch('/api/competitions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: response.ok, value: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

const refusal = (value: Record<string, unknown>): JoinError => (KNOWN.includes(value.code as JoinError) ? (value.code as JoinError) : 'noAnswer');

export async function signCompetition(provider: Signer, kind: CompetitionKind, code: string, address: string): Promise<JoinSent> {
  const ask = { kind, code, address };
  let words: Record<string, unknown>;
  try {
    const prepared = await post({ step: 'prepare', ...ask });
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
    const sent = await post({ ...ask, address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature });
    if (!sent.ok) return { ok: false, error: refusal(sent.value) };
    if (kind === 'join' && sent.value.joined === true) markRef('contest');
    return { ok: true, joined: sent.value.joined === true };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}
