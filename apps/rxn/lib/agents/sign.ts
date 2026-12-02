/**
 * The words a wallet signs on the agent market — never a transaction, never an approval, no gas. As the
 * partners' (`../partners/sign.ts`): EIP-4361, written by the server and written again from the fields on the way back,
 * good for ten minutes, the address in EIP-55.
 *
 * - **publish** — a creator puts an agent on the market: the words name it and carry the digest of what it says, so the
 *   page cannot publish other words than the ones the wallet saw;
 * - **run** — a person runs an agent on their account: its budget and until when. The run is what lets the weekly job
 *   read the account's fills for that agent; the trading itself is the person's own agent under the mandate they sign;
 * - **view** — a creator opens their own agents' money;
 * - **withdraw** — a creator takes their agent off the market: no new run from then; its page and its record
 *   stay, as every agent's do.
 * - **code** — a creator signs where their agent's code is: a public repository and a commit, the words name
 *   both, and what RXN can and cannot check about them.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isCode } from '../partners/code.ts';
import { AGENT, shareOf } from './rules.ts';
import { commitOf, repoKey, repoOf, SOURCE } from './source.ts';

export type SignedKind = 'publish' | 'run' | 'view' | 'withdraw' | 'code';

export type Ask = Readonly<{
  kind: SignedKind;
  /** The agent's id; empty for a view. */
  agent: string;
  address: string;
  /** A publish: 16 hex of the draft's digest. */
  digest?: string;
  /** A run: dollars at most at risk, and days. */
  lossUsd?: number;
  days?: number;
  /** A code: `github.com/<owner>/<name>` and the full commit hash. */
  repo?: string;
  commit?: string;
}>;

export type Signed = Ask &
  Readonly<{
    host: string;
    nonce: string;
    issuedAt: string;
  }>;

export const SIGNED_TTL_MS = 10 * 60_000;
const AHEAD_MS = 2 * 60_000;

const until = (s: Signed): string => new Date(Date.parse(s.issuedAt) + (s.days ?? 0) * 86_400_000).toISOString().slice(0, 10);

const STATEMENT: Readonly<Record<SignedKind, (s: Signed) => string>> = {
  publish: (s) => `Publish the agent rxn.gg/agents/${s.agent} (content ${s.digest}) from this address. Its creator earns ${shareOf(AGENT.creatorShareBps)} of the RXN fee its runs pay, win or lose. No transaction, no approval, no gas.`,
  run: (s) => `Run the agent rxn.gg/agents/${s.agent} on this account, at most $${s.lossUsd} at risk, until ${until(s)}. My own agent trades with a key that cannot withdraw. No transaction, no approval, no gas.`,
  view: () => 'Open my RXN agents. No transaction, no approval, no gas.',
  withdraw: (s) => `Withdraw the agent rxn.gg/agents/${s.agent} from the market: it takes no new runs, and its record stays on rxn.gg. No transaction, no approval, no gas.`,
  code: (s) => `The code of the agent rxn.gg/agents/${s.agent} is ${s.repo} at commit ${s.commit}. RXN checks that this commit is public, in the history of the repository's default branch, and that its ${SOURCE.file}, and the one on that branch now, name this agent and this address; it cannot check what code a run used. No transaction, no approval, no gas.`,
};

/** The words the wallet shows: EIP-4361, line for line. */
export function messageOf(s: Signed): string {
  return [
    `${s.host} wants you to sign in with your Ethereum account:`,
    s.address,
    '',
    STATEMENT[s.kind](s),
    '',
    `URI: https://${s.host}/agents`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${s.nonce}`,
    `Issued At: ${s.issuedAt}`,
  ].join('\n');
}

/** The ask of a request, or null: a view names no agent; a publish carries a digest; a run its budget and days; a withdraw only its agent; a code its repository and commit. */
export function askOf(body: unknown): Ask | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(b.address)) return null;
  if (b.kind === 'view') return b.agent === undefined || b.agent === '' ? { kind: 'view', agent: '', address: b.address } : null;
  if (!isCode(b.agent)) return null;
  if (b.kind === 'publish') return typeof b.digest === 'string' && /^[0-9a-f]{16}$/.test(b.digest) ? { kind: 'publish', agent: b.agent, address: b.address, digest: b.digest } : null;
  if (b.kind === 'withdraw') return { kind: 'withdraw', agent: b.agent, address: b.address };
  if (b.kind === 'code') {
    const repo = repoOf(b.repo);
    const commit = commitOf(b.commit);
    return repo && commit ? { kind: 'code', agent: b.agent, address: b.address, repo: repoKey(repo), commit } : null;
  }
  if (b.kind === 'run') {
    const loss = b.lossUsd;
    const days = b.days;
    if (typeof loss !== 'number' || !Number.isInteger(loss) || loss < AGENT.minLossUsd || loss > AGENT.maxLossUsd) return null;
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > AGENT.maxDays) return null;
    return { kind: 'run', agent: b.agent, address: b.address, lossUsd: loss, days };
  }
  return null;
}

/** What a page sent with its signature, as words to check — or null when any field is not what it must be. */
export function signedOf(body: unknown, host: string): Signed | null {
  const ask = askOf(body);
  if (!ask) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.nonce !== 'string' || !/^[0-9a-f]{16}$/.test(b.nonce)) return null;
  if (typeof b.issuedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(b.issuedAt) || !Number.isFinite(Date.parse(b.issuedAt))) return null;
  return { ...ask, host, nonce: b.nonce, issuedAt: b.issuedAt };
}

export function freshAt(s: Pick<Signed, 'issuedAt'>, now: number): boolean {
  const at = Date.parse(s.issuedAt);
  return Number.isFinite(at) && at <= now + AHEAD_MS && now - at <= SIGNED_TTL_MS;
}
