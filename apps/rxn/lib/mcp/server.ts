/**
 * The hosted MCP server as this deployment runs it: the switch `RXN_MCP_HOSTED` as `next.config.ts` wrote it,
 * and the public REST's own reads, counters and caller keys (`lib/v1/server.ts`) — one reader of Hyperliquid's weight in
 * the project's Redis for both, one cache of its answers, one window of the callers' limits under the REST's prefix — so
 * the REST, this server and every instance of either spend one budget, the hosted server within its own part of it
 * (`MCP_LIMITS.weightPerMinute`). Without a Redis (a person's machine, a preview without one) every instance counts and
 * keeps alone — the hosted server's part then half of the instance's own budget; a Redis that fails is never a failed
 * answer (`lib/v1/window.ts`, `lib/v1/budget.ts`).
 *
 * With `RXN_RECEIPTS` on and the deployment's key, its answers carry short signed receipts — the whole ones kept behind
 * their links — and `verify_receipt` checks one on the REST's checks.
 *
 * The links its previews give lead to the deployment's own site: rxn.gg on production, a preview's own address there.
 *
 * Server only: it reads the deployment's environment. Relative imports only.
 */

import { MCP_HOSTED } from '../network.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import { VERIFY_LIMITS } from '../reads/verify.ts';
import { receiptsServer, v1Deps, v1RedisOf } from '../v1/server.ts';
import { buildHostedServer } from './hosted.ts';
import { MCP_LIMITS } from './limits.ts';
import { chargedReader, type McpDeps } from './serve.ts';

type Env = Readonly<Record<string, string | undefined>>;

let deps: McpDeps | null = null;

/** This instance's hosted server, made once. */
export function mcpDeps(env: Env = process.env): McpDeps {
  if (deps) return deps;
  const v1 = v1Deps(env);
  /* An account's reading is counted against the caller's share — on every dex the venue lists: the REST never makes it, this server does. */
  const reads = { ...v1.reads, hl: chargedReader(v1.reads.hl, () => v1.reads.markets.known()?.dexes.length ?? 12) };
  /* The hosted server's ceiling: its part of the budget every instance shares — or, with no Redis, half of this instance's own. */
  const limits = v1RedisOf(env) ? MCP_LIMITS : { ...MCP_LIMITS, weightPerMinute: Math.floor(V1_LIMITS.localWeightPerMinute / 2) };
  /* The receipts: the REST's own checks — their reader and budget — paced per address in the same window. */
  const own = receiptsServer(env);
  const receipts = own ? { verify: own.verify, signer: own.signer, shelf: own.shelf, offer: own.offer, pace: (key: string) => v1.window.take(key, 1, VERIFY_LIMITS.perCallerPerMinute, 60_000, v1.now()).then((t) => (t.ok ? 0 : t.waitMs)) } : null;
  deps = { on: MCP_HOSTED, server: buildHostedServer(reads, v1.origin, receipts), window: v1.window, now: v1.now, callerOf: (request) => v1.callerOf(request), limits };
  return deps;
}
