import { createHash } from 'node:crypto';
import { PRO_DESK } from '../network.ts';
import { recoverSigner } from '../partners/recover.ts';
import { networkOf } from '../portfolio/journal-serve.ts';
import type { DeskCloudDeps } from './cloud-serve.ts';
import { deskStoreOf } from './cloud-store.ts';

/** Runtime dependency wiring for `/api/desk/key` and `/api/desk/sync`. Server only. */
export function deskCloudDepsOf(request: Request): DeskCloudDeps {
  const ip = (process.env.VERCEL ? request.headers.get('x-real-ip') : 'here')?.trim() || 'unknown';
  const caller = createHash('sha256').update(`rxn-desk|${networkOf(ip)}`).digest('hex').slice(0, 32);
  return {
    on: PRO_DESK,
    store: deskStoreOf(process.env),
    recover: recoverSigner,
    host: new URL(request.url).host,
    caller,
    now: Date.now(),
  };
}
