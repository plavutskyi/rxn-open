/**
 * The page's side of the agent market: the server writes the words (`sign.ts`), the wallet signs them, the page
 * sends the signature back. Words only — no transaction, no approval, no gas. As the partners' (`../partners/client.ts`).
 */

import type { AgentMode, Draft } from './listing.ts';
import type { AgentRecord, Run } from './ledger.ts';
import type { Version } from './source.ts';

export type PublicAgent = Readonly<{ id: string; n: number; name: string; pitch: string; strategy: string; markets: readonly string[] | '*'; maxLeverage: number; lossUsd: number; days: number; house: boolean; mode?: AgentMode; withdrawnAt?: number | null }>;

export type Mine = Readonly<{
  open: boolean;
  agents: readonly (PublicAgent & Readonly<{ runs: number; record: AgentRecord | null; versions?: readonly Version[] }>)[];
  earnedMicro: number;
  wallet: Readonly<{ earnedMicro: number; paidMicro: number; owedMicro: number }> | null;
}>;

export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

export type AskOf =
  | Readonly<{ kind: 'publish'; draft: Draft }>
  | Readonly<{ kind: 'run'; agent: string; lossUsd: number; days: number }>
  | Readonly<{ kind: 'view' }>
  | Readonly<{ kind: 'withdraw'; agent: string }>
  | Readonly<{ kind: 'code'; agent: string; repo: string; commit: string }>;

/**
 * The page's words for what goes wrong, in its language: the way there (`agents.wallet`), and a refusal of the server,
 * which comes as a code and its numbers (`agents.errors`).
 */
export type Say = Readonly<{ noAnswer: string; declined: string; silent: string; refusal: (code: string, values?: Readonly<Record<string, number>>) => string | null }>;

export type Sent = Readonly<{ ok: true; value: Record<string, unknown> } | { ok: false; error: string }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

async function post(body: unknown): Promise<Readonly<{ ok: boolean; value: Record<string, unknown> }>> {
  const response = await fetch('/api/agents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return { ok: response.ok, value: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

const said = (value: Record<string, unknown>, say: Say): string => {
  const values = value.values && typeof value.values === 'object' ? (value.values as Record<string, number>) : undefined;
  return (typeof value.code === 'string' ? say.refusal(value.code, values) : null) ?? say.noAnswer;
};

/** The server writes the words, the wallet signs them, the page sends them: the server's answer, or its refusal in words. */
export async function signAndSend(provider: Signer, ask: AskOf, address: string, say: Say): Promise<Sent> {
  const base = { ...ask, address };
  let words: Record<string, unknown>;
  try {
    const prepared = await post({ step: 'prepare', ...base });
    if (!prepared.ok || typeof prepared.value.message !== 'string') return { ok: false, error: said(prepared.value, say) };
    words = prepared.value;
  } catch {
    return { ok: false, error: say.noAnswer };
  }
  let signature: unknown;
  try {
    signature = await provider.request({ method: 'personal_sign', params: [hexOf(words.message as string), address] });
  } catch (error) {
    const reason = (error as { code?: unknown } | null)?.code;
    return { ok: false, error: reason === 4001 || reason === 'ACTION_REJECTED' ? say.declined : say.silent };
  }
  try {
    const sent = await post({ ...base, address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature });
    if (!sent.ok) return { ok: false, error: said(sent.value, say) };
    return { ok: true, value: sent.value };
  } catch {
    return { ok: false, error: say.noAnswer };
  }
}

export type { Run };
