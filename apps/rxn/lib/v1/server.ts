/**
 * The public REST as this deployment runs it: Hyperliquid's network the build names, the switch `RXN_API`
 * as `next.config.ts` wrote it, and the project's Upstash Redis — when it has one — for the callers' limits, the
 * shared weight budget, the kept answers and the webhooks, under `rxn:v1:` on production and a deployment's own prefix elsewhere.
 * Elysium's reads only while `RXN_ELYSIUM_READS` is on, on the deployment's own RPC (`RXN_ELYSIUM_RPC`) or the
 * public one, each source within its budget shared in the same Redis (`elysium.ts`).
 * Without a Redis (a person's machine, a preview without one) every instance counts and keeps alone. A Redis that fails
 * is never a failed answer: the instance falls back to its own memory for that call — the callers' limits,
 * the kept answers, and Hyperliquid's weight within `V1_LIMITS.localWeightPerMinute` of its own (`budget.ts`); the
 * transport's fuse (`lib/redis/quiet.ts`) stops asking Redis for a while after it fails, so a Redis that is down costs
 * no wait and no command. The verdicts' routes only
 * while the deployment's `RXN_VERDICTS` is on (`lib/verdicts/flag.ts`), on the same reads, budget and kept answers; an
 * agent's skill passport only while `RXN_SKILLS` is on (`lib/skills/flag.ts`), from the agent market's store
 * (its listings and runs) and Hyperliquid's public info, each request's weight reserved from the caller's share. The
 * market wire's route only while the build's `RXN_WIRE` is on, with this deployment's news and editor's filings.
 * The receipts only while the deployment's `RXN_RECEIPTS` is on (`lib/reads/receipts.ts`) and it holds the
 * key that signs them (`RXN_RECEIPT_KEY`, `lib/reads/receipt-key.ts`): their checks ask Hyperliquid directly — never the
 * kept answers — within a budget of weight of their own (`VERIFY_LIMITS`) in the same Redis, counted inside the budget
 * every read shares; the daily check's sample and history (`receipt-audit.ts`) and the whole receipts behind the hosted
 * MCP server's short ones are kept in the same Redis (`receiptsServer`).
 *
 * Server only: it reads the deployment's environment. Relative imports only.
 */

import { createHash } from 'node:crypto';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { MARKET_WIRE, NETWORK, PUBLIC_API } from '../network.ts';
import { createHlReader } from '../reads/hl.ts';
import { createElysiumSources } from '../reads/elysium/sources.ts';
import { elysiumReadsOn } from '../reads/elysium/switch.ts';
import { elysiumShared, halfBudgets, ownRpcOf } from './elysium.ts';
import { createMarketData } from '../reads/market.ts';
import { verdictsOn } from '../verdicts/flag.ts';
import { skillsOn } from '../skills/flag.ts';
import { passportFor } from '../skills/passport.ts';
import { agentStoreOf } from '../agents/store.ts';
import { partedWeight, sharedWeight, type PartBudget } from './budget.ts';
import { memoryCache, sharedCache } from './cache.ts';
import { V1_LIMITS } from './routes.ts';
import { reserve, type V1Deps } from './serve.ts';
import { sharedReader } from './fixed.ts';
import { fallbackWindow, memoryWindow, redisWindow } from './window.ts';
import { redisWebhookStore } from './webhooks/store.ts';
import { wireExtrasOf } from '../wire/server.ts';
import { VERIFY_LIMITS, type VerifyDeps } from '../reads/verify.ts';
import { receiptsOf, type ReceiptKeys, type ReceiptSigner } from '../reads/receipt-key.ts';
import { AUDIT, memoryAuditStore, offerOf, redisAuditStore, type AuditStore } from '../reads/receipt-audit.ts';
import { stampOf, type Receipt, type ReceiptShelf } from '../reads/receipt.ts';
import { traced, type ReadNote } from '../reads/trail.ts';
import { READS } from '../reads/read.ts';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The project's Redis — the variables the Vercel integration writes, or Upstash's own names, as the other stores read
 * them — behind its fuse: down, it fails at once, without a request.
 */
export function v1RedisOf(env: Env): RedisCall | null {
  return projectRedisOf(env, fetch, 3_000);
}

/** The prefix of this deployment's keys: production's own, a preview's or a machine's apart. */
export function v1PrefixOf(env: Env): string {
  return env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`;
}

/** An IPv6 address's first `groups` groups — /64 for a caller's requests, /48 for the webhooks' — one caller, however many addresses of it they use. */
function v6Net(ip: string, groups = 4): string {
  const bare = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  const [head = '', tail] = bare.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, groups).map((g) => g.padStart(4, '0')).join(':');
}

/** An IPv4 address, or one written as IPv6 (`::ffff:a.b.c.d`): its octets; null for anything else. */
function v4Of(ip: string): string[] | null {
  const bare = ip.toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
  const octets = bare.split('.');
  return octets.length === 4 && octets.every((o) => /^\d{1,3}$/.test(o) && Number(o) <= 255) ? octets.map((o) => String(Number(o))) : null;
}

/**
 * On Vercel the edge's `x-real-ip` names the caller; anywhere else a header proves nothing, and every caller is one. The
 * reads count an address — an IPv6 one by its /64; the webhooks' subscriptions a network — an IPv4 /24, an IPv6 /48 —
 * so one block of addresses cannot take many callers' places.
 */
export function callerKeyOf(request: Request, onVercel: boolean, salt: string, scope?: 'webhooks'): string {
  const ip = (onVercel ? request.headers.get('x-real-ip')?.trim() : '') || 'here';
  const v4 = v4Of(ip);
  const net = v4 ? (scope === 'webhooks' ? `${v4.slice(0, 3).join('.')}.0/24` : v4.join('.')) : ip.includes(':') ? v6Net(ip, scope === 'webhooks' ? 3 : 4) : ip;
  return createHash('sha256').update(`${salt}|rxn:v1${scope ? `:${scope}` : ''}|${net}`).digest('hex').slice(0, 32);
}

/** What a passport's miss costs its caller's share of Hyperliquid's weight: one read's. */
const PASSPORT_MISS_WEIGHT = 20;

let deps: V1Deps | null = null;

/** This instance's REST, made once. */
export function v1Deps(env: Env = process.env): V1Deps {
  if (deps) return deps;
  const redis = v1RedisOf(env);
  const prefix = v1PrefixOf(env);
  const local = memoryWindow();
  const window = redis ? fallbackWindow(redisWindow(redis, prefix), local) : local;
  const now = () => Date.now();
  /*
   * Hyperliquid: one budget for all instances in Redis (while it fails, this instance keeps to half of it on its own);
   * with no Redis at all, each instance keeps to half of it. One fixed question per market, kept for every instance (`fixed.ts`).
   */
  const shared = redis ? sharedWeight(redisWindow(redis, prefix), now, V1_LIMITS.weightPerMinute) : null;
  /* A part's ceiling (the terminal's wire): every instance's in Redis; with none, or while it fails, a third of this instance's own. */
  const parts: PartBudget = { shared: redis ? redisWindow(redis, prefix) : null, local, own: shared ? () => shared.own() : () => V1_LIMITS.localWeightPerMinute, alone: shared ? () => shared.alone() : () => true };
  /* The hosted MCP server's calls read inside a part of it, its own ceiling (`lib/mcp/serve.ts`): what is left is the REST's. */
  const base = createHlReader({ network: NETWORK, budget: redis ? V1_LIMITS.weightPerMinute : V1_LIMITS.localWeightPerMinute, reserve: 0, now, shared: partedWeight(shared) });
  /* The receipts' checks: Hyperliquid now, within their own budget — in Redis for every instance, else half of it each — and inside the shared one. */
  const total = partedWeight(shared);
  const checks = redis ? sharedWeight(redisWindow(redis, prefix), now, VERIFY_LIMITS.weightPerMinute, { window: memoryWindow(), limit: VERIFY_LIMITS.weightPerMinute / 2 }, 'verify-weight') : null;
  /* No key, no receipts: with the switch on and no `RXN_RECEIPT_KEY`, every answer is the one the switch off gives. */
  const own = receiptsOf(env);
  const verifyHl = own
    ? createHlReader({
        network: NETWORK,
        budget: redis ? VERIFY_LIMITS.weightPerMinute : VERIFY_LIMITS.weightPerMinute / 2,
        reserve: 0,
        keep: false,
        now,
        shared: {
          async take(weight, after) {
            await checks?.take(weight, after);
            await total.take(weight, after);
          },
        },
      })
    : null;
  const hl = sharedReader({ base, cache: redis ? sharedCache(redis, prefix, memoryCache(300)) : memoryCache(300), now, reserve });
  const onVercel = Boolean(env.VERCEL);
  /* Salted with a secret of the deployment's own, as the links' limits are (`lib/share/serve.ts`): a hash names no address. */
  const origin = env.VERCEL_ENV === 'production' ? 'https://rxn.gg' : env.VERCEL_URL ? `https://${env.VERCEL_URL}` : 'https://rxn.gg';
  const salt = createHash('sha256').update(`rxn-v1|${env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || 'here'}`).digest('hex');
  deps = {
    on: PUBLIC_API,
    reads: { hl, markets: createMarketData(hl, now), now },
    window,
    cache: redis ? sharedCache(redis, `${prefix}answer:`, memoryCache()) : memoryCache(),
    now,
    callerOf: (request, scope) => callerKeyOf(request, onVercel, salt, scope),
    origin,
    /* Webhooks outlive a function: only with the project's Redis. */
    webhooks: redis ? redisWebhookStore(redis, `${prefix}wh:`) : null,
    /* The verdicts: the deployment's own word, read where the REST answers. */
    verdicts: verdictsOn(env),
    /* The skill passports: the same, on the agent market's store and the same Hyperliquid. */
    skills: skillsOn(env),
    /* The market wire: the build's own switch, with this deployment's news and its editor's filings. */
    wire: MARKET_WIRE,
    wireExtras: MARKET_WIRE ? wireExtrasOf(env, origin) : null,
    parts,
    /* The receipts: the deployment's own word and its own key, read where the REST answers. */
    receipts: verifyHl && own ? { verify: { hl: verifyHl, now, keys: own.keys }, signer: own.signer, offer: offerOf(auditStore(redis, prefix), now) } : null,
    passport: async (id) => {
      /*
       * A passport reads accounts' history — no market's: it is kept ten minutes for every caller (`SKILL_ROUTES`), its
       * reads go through the budget all instances share (spent — 503), and a miss costs its caller a read's weight.
       */
      await reserve(PASSPORT_MISS_WEIGHT);
      const store = agentStoreOf(env);
      return passportFor(id, {
        listing: async (agent) => (store ? store.listing(agent) : null),
        runs: async () => (store ? store.runs() : []),
        info: (body) => hl.info(body),
        network: NETWORK,
        now,
      });
    },
    /* Elysium: its sources' budgets shared in Redis — or, with none or while it fails, each instance half of them; each caller's share first (`serve.ts`). The paid own RPC only with Redis (`ownRpcOf`). */
    elysium: elysiumReadsOn(env)
      ? {
          sources: createElysiumSources({ rpcUrl: ownRpcOf(env, redis !== null), shared: redis ? elysiumShared(redisWindow(redis, prefix), now) : null, budgets: redis ? undefined : halfBudgets(), now }),
          hl,
          now,
        }
      : null,
  };
  return deps;
}

let audit: AuditStore | null = null;
/** The daily check's store: the project's Redis under the REST's prefix, or this instance's memory. Made once. */
function auditStore(redis: RedisCall | null, prefix: string): AuditStore {
  return (audit ??= redis ? redisAuditStore(redis, prefix) : memoryAuditStore());
}

/** The receipts as this deployment makes and keeps them — for the hosted MCP server, the daily check and its routes. */
export type ReceiptsServer = Readonly<{
  signer: ReceiptSigner;
  keys: ReceiptKeys;
  verify: VerifyDeps;
  audit: AuditStore;
  offer: (receipt: Receipt) => void;
  /** The whole receipts behind the short ones: kept `AUDIT.shelfMs` in the REST's kept answers, at `/api/receipts/<id>`. */
  shelf: ReceiptShelf & Readonly<{ get: (id: string) => Promise<string | null> }>;
  /** A few answers made now, with their receipts, for the next daily check: BTC's closed hourly candles and its funding. */
  seed: () => Promise<readonly Receipt[]>;
}>;

/** This deployment's receipts, or null — the switch off or no key. */
export function receiptsServer(env: Env = process.env): ReceiptsServer | null {
  const v1 = v1Deps(env);
  const on = v1.receipts;
  if (!on) return null;
  const redis = v1RedisOf(env);
  const store = auditStore(redis, v1PrefixOf(env));
  const key = (id: string) => `receipt:${id}`;
  const shelf = {
    put: (id: string, receipt: Receipt) => v1.cache.set(key(id), JSON.stringify(receipt), AUDIT.shelfMs, v1.now()),
    get: (id: string) => v1.cache.get(key(id), v1.now(), AUDIT.shelfMs),
    url: (id: string) => `${v1.origin}/api/receipts/${id}`,
  };
  const door = { network: v1.reads.hl.network, api: v1.reads.hl.api, verify: `POST ${v1.origin}/v1/verify`, signer: on.signer };
  const seed = async () => {
    const made: Receipt[] = [];
    for (const [tool, args] of [['get_candles', { coin: 'BTC', interval: '1h', count: 3 }], ['get_funding', { coin: 'BTC', hours: 3 }]] as const) {
      const notes: ReadNote[] = [];
      const result = await traced(notes, () => READS[tool](v1.reads, args, null)).catch(() => null);
      if (!result || result.error || typeof result.data !== 'object' || result.data === null) continue;
      made.push((await stampOf({ tool, door, args, data: result.data, notes, now: v1.now() })) as Receipt);
    }
    return made;
  };
  return { signer: on.signer, keys: on.verify.keys, verify: on.verify, audit: store, offer: on.offer ?? (() => undefined), shelf, seed };
}
