/**
 * What rxn.gg/earn reads of the pools, on the server: HLP's own figures (`vaultDetails`), the validators
 * (`validatorSummaries`), and the biggest traders' vaults — their list from the file Hyperliquid's own app reads of
 * every vault, then each one's `vaultDetails`. Each part is read on its own: one that fails or comes in a shape not the
 * venue's is null, and its card says it was not read — never a zero.
 *
 * The list of vaults is not one of Hyperliquid's documented reads (its info API answers only vaults under two hours
 * old): it is read for the addresses and sizes alone, and every figure the page shows of a vault comes from that vault's
 * own documented `vaultDetails` and the engine (`engine/vault.ts`).
 *
 * Weight: one read of HLP, one of the validators, the list, and `CANDIDATES` vaults — about 300 of Hyperliquid's 1 200 a
 * minute, once per `cached.ts` window for the whole site.
 *
 * Pure but for the `fetch` it is handed. Relative imports only: `node --test` imports this module directly.
 */

import { parseVault, type Vault } from '../../engine/vault.ts';
import { parseValidators, type Validator } from '../../engine/stake.ts';

/**
 * HLP's address on each network: Hyperliquid's own vault (app.hyperliquid.xyz/vaults), and on testnet the vault
 * hyperliquid-python-sdk's own example (`basic_vault_transfer.py`) deposits into. The engine names no address; the
 * reads name this one.
 */
export const HLP_VAULTS = {
  mainnet: '0xdfc24b077bc1425ad1dea75bcb6f8158e10df303',
  testnet: '0xa15099a30bbf2e68942d6f4c43d70d04faeab0a0',
} as const;

/** How many of the biggest open traders' vaults are read; every one that clears the bar is listed. */
export const CANDIDATES = 12;

/** How long one read may take: the list and then its vaults, so a page waits at most twice this for Hyperliquid. */
export const READ_TIMEOUT_MS = 6_000;

/** After a round where nothing was read, how long the site says «not read» at once before asking Hyperliquid again. */
export const FAILED_RETRY_MS = 60_000;

/**
 * The memory of a failed round: while Hyperliquid cannot be read, every visitor in the next `FAILED_RETRY_MS` is answered
 * «not read» at once instead of waiting out the timeouts again — the cache keeps no failure of its own (`cached.ts`).
 */
export function failureGate(retryMs: number = FAILED_RETRY_MS) {
  let until = 0;
  return {
    /** True while a failure is fresh: do not ask. */
    shut: (now: number): boolean => now < until,
    failed: (now: number): void => {
      until = now + retryMs;
    },
  };
}

/** The file of every vault Hyperliquid's app reads, on each network. */
export const VAULT_LIST_URL = { mainnet: 'https://stats-data.hyperliquid.xyz/Mainnet/vaults', testnet: 'https://stats-data.hyperliquid.xyz/Testnet/vaults' } as const;

export type PoolsRead = Readonly<{
  /** When the reads were made. */
  at: number;
  hlp: Vault | null;
  validators: readonly Validator[] | null;
  /** The candidates read whole; null when the list itself was not read. */
  traders: readonly Vault[] | null;
}>;

type Fetch = typeof fetch;
export type Sources = Readonly<{ info: string; list: string; hlp: string }>;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/**
 * The list's vaults worth reading: a trader's own (not HLP, not a part of one), open, the biggest first. Each entry is
 * read as `{ summary: { vaultAddress, tvl, isClosed, relationship } }` or those fields bare; an entry not like that is
 * skipped, a list not like that is no list.
 */
export function candidatesOf(raw: unknown, count: number = CANDIDATES): readonly string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: { address: string; tvl: number }[] = [];
  for (const entry of raw) {
    const e = record(entry);
    const s = record(e?.summary) ?? e;
    const address = typeof s?.vaultAddress === 'string' ? s.vaultAddress.toLowerCase() : '';
    const tvl = Number(s?.tvl);
    const kind = record(s?.relationship)?.type;
    if (!ADDRESS.test(address) || !Number.isFinite(tvl) || s?.isClosed !== false || kind !== 'normal') continue;
    out.push({ address, tvl });
  }
  if (raw.length > 0 && out.length === 0 && !raw.some((entry) => record(record(entry)?.summary ?? entry)?.vaultAddress)) return null;
  return out
    .sort((a, b) => b.tvl - a.tvl || a.address.localeCompare(b.address))
    .slice(0, count)
    .map((v) => v.address);
}

async function json(fetchImpl: Fetch, url: string, body?: unknown): Promise<unknown> {
  const response = await fetchImpl(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.json();
}

const settled = async <T>(work: Promise<T>): Promise<T | null> => work.catch(() => null);

/** Everything the page shows of the pools, read now. Never throws: a part not read is null. */
export async function readPools(fetchImpl: Fetch, sources: Sources, now: number): Promise<PoolsRead> {
  const vault = (address: string) => settled(json(fetchImpl, sources.info, { type: 'vaultDetails', vaultAddress: address }).then(parseVault));
  const [hlp, validators, traders] = await Promise.all([
    vault(sources.hlp),
    settled(json(fetchImpl, sources.info, { type: 'validatorSummaries' }).then(parseValidators)),
    settled(
      json(fetchImpl, sources.list).then(async (raw) => {
        const addresses = candidatesOf(raw);
        if (!addresses) return null;
        const read = await Promise.all(addresses.map(vault));
        return read.filter((v): v is Vault => v !== null);
      }),
    ),
  ]);
  return { at: now, hlp, validators, traders };
}
