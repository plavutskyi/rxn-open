/**
 * What a caller of RXN's public REST and the server itself may spend — said once, here, so the server
 * (`serve.ts`), its OpenAPI document and rxn.gg/docs (`lib/docs/facts.ts`) name the same numbers. Pure, no imports.
 *
 * - `perMinute` — requests a minute per caller's address, without a key.
 * - `weightPerMinute` — the weight of Hyperliquid's API a minute all of the server's instances share: 600, half of the
 *   1 200 Hyperliquid gives one address of the internet.
 * - `callerWeightPerMinute` — of that, what one caller's misses may cost a minute (`fixed.ts` says each miss's weight):
 *   a sixth, so no one address spends what everyone shares.
 * - `localWeightPerMinute` — what one instance may spend on a deployment with no Redis to share the budget: half — one
 *   reading of every dex's list fits (about 262 live, 01.11), two instances stay inside the budget. While a Redis that
 *   is there fails, each instance keeps in its own memory to its share — this half, or the 600 over the instances the
 *   shared window last said spent in its minute, whichever is less, and never below one close's reads (`budget.ts`) — and the fuse keeps such a while short (`lib/redis/quiet.ts`). A deployment with no Redis at all
 *   is a machine of one's own: one instance.
 *
 * And the webhooks' (`webhooks/http.ts`): subscriptions per caller's address, in all, made an hour by one address,
 * events in one subscription, the size of a request that makes one, and the test pings one subscription may ask for an hour.
 */
export const V1_LIMITS = { perMinute: 60, weightPerMinute: 600, callerWeightPerMinute: 100, localWeightPerMinute: 300 } as const;

export const WEBHOOK_LIMITS = { perCaller: 5, total: 2_000, createdPerHour: 10, events: 10, bodyBytes: 4_096, pingsPerHour: 5 } as const;
