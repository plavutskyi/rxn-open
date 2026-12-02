/**
 * HTTP handlers for RXN Scalp Desk Cloud Sync:
 * - `POST /api/desk/key` — opens a per-device sync key using one EIP-191 `personal_sign` signature (never stores raw key);
 * - `GET /api/desk/sync` — reads the wallet's synced signal levels, global DOM defaults, and saved layouts;
 * - `PUT /api/desk/sync` — conflict-free LWW merge of incoming state with stored state, returning the merged result.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import type { DeskCloudStore } from './cloud-store.ts';
import { DESK_CLOUD_LIMITS, DESK_DEVICE_KEY, deskKeyMessageOf, deskKeySignedFresh, mergeDeskCloud, parseDeskCloud } from './cloud-wire.ts';

export type DeskCloudDeps = Readonly<{
  on: boolean;
  store: DeskCloudStore | null;
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  host: string;
  caller: string;
  now: number;
}>;

export const DESK_PACE = { read: 180, write: 120, tries: 30, keys: 12 } as const;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;

export const deskHashOf = (text: string): string => createHash('sha256').update(text).digest('hex');
export const newDeskDeviceKey = (): string => randomBytes(32).toString('base64url');

const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });

async function bodyOf(request: Request): Promise<unknown> {
  const text = await request.text().catch(() => '');
  if (!text || text.length > DESK_CLOUD_LIMITS.jsonMost + 4_096) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function ownerOf(deps: DeskCloudDeps, request: Request): Promise<{ account: string; keyHash: string } | Response> {
  if (!deps.on) return answer(404, { error: 'off' });
  if (!deps.store) return answer(503, { error: 'store' });
  const key = request.headers.get('x-desk-key')?.trim() ?? '';
  if (!DESK_DEVICE_KEY.test(key)) return answer(401, { error: 'key' });
  const keyHash = deskHashOf(key);
  const account = await deps.store.owner(keyHash);
  return account ? { account, keyHash } : answer(401, { error: 'key' });
}

export async function deskKeyRoute(deps: DeskCloudDeps, request: Request): Promise<Response> {
  if (!deps.on) return answer(404, { error: 'off' });
  if (!deps.store) return answer(503, { error: 'store' });
  const raw = (await bodyOf(request)) as Record<string, unknown> | null;
  const address = typeof raw?.address === 'string' ? raw.address.toLowerCase() : '';
  const key = typeof raw?.key === 'string' ? raw.key : '';
  const signedAt = typeof raw?.signedAt === 'string' ? raw.signedAt : '';
  const signature = typeof raw?.signature === 'string' ? raw.signature : '';
  if (!ADDRESS.test(address) || !DESK_DEVICE_KEY.test(key) || !SIGNATURE.test(signature)) return answer(400, { error: 'bad' });
  if (!deskKeySignedFresh(signedAt, deps.now)) return answer(400, { error: 'stale' });
  if (!(await deps.store.hit(`tries:${deps.caller}`, DESK_PACE.tries, 3_600_000, deps.now))) return answer(429, { error: 'busy' });
  const keyHash = deskHashOf(key);
  const words = deskKeyMessageOf({ host: deps.host, address, keyId: keyHash.slice(0, 16), signedAt });
  const signer = await deps.recover(words, signature as `0x${string}`);
  if (!signer || signer.toLowerCase() !== address) return answer(401, { error: 'signature' });
  if (!(await deps.store.hit(`keys:${address}`, DESK_PACE.keys, 3_600_000, deps.now))) return answer(429, { error: 'busy' });
  await deps.store.open(keyHash, address);
  return answer(201, { ok: true, account: address });
}

export async function deskSyncGetRoute(deps: DeskCloudDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`read:${who.keyHash}`, DESK_PACE.read, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const state = await deps.store!.get(who.account);
  return answer(200, { account: who.account, state });
}

export async function deskSyncPutRoute(deps: DeskCloudDeps, request: Request): Promise<Response> {
  const who = await ownerOf(deps, request);
  if (who instanceof Response) return who;
  if (!(await deps.store!.hit(`write:${who.keyHash}`, DESK_PACE.write, 60_000, deps.now))) return answer(429, { error: 'busy' });
  const raw = (await bodyOf(request)) as Record<string, unknown> | null;
  const incoming = parseDeskCloud(raw?.state ?? raw);
  if (!incoming) return answer(400, { error: 'bad' });
  const current = await deps.store!.get(who.account);
  const merged = mergeDeskCloud(current, incoming);
  await deps.store!.put(who.account, merged);
  return answer(200, { ok: true, account: who.account, state: merged });
}
