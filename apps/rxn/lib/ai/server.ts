/**
 * RXN Assistant's deps on this deployment: the settings, the credits' own store, the model, Hyperliquid's info
 * API on the build's network and RXN News — made once per server. The route handlers only pass requests through.
 *
 * Server only.
 */

import { upstashTransport } from '../vendor/rxn-bot/src/redis-store.ts';
import { networkConfig, NETWORK } from '../network.ts';
import { storeOf } from '../news/store.ts';
import { standing } from '../news/lessons.ts';
import { flagsOf } from '../docs/facts.ts';
import { checksum, recoverSigner } from '../partners/recover.ts';
import { fuseNameOf, quietRedis } from '../redis/quiet.ts';
import { aiPrefixOf, aiSettings } from './config.ts';
import { infoOf } from './data.ts';
import { fakeClient } from './fake.ts';
import { fixtureInfo } from './fixtures.ts';
import type { AiDeps } from './http.ts';
import { anthropicClient } from './model.ts';
import { memoryAiStore, redisAiStore, type AiStore } from './store.ts';
import type { NewsItem } from './tools.ts';

let made: AiDeps | null = null;
let memory: AiStore | null = null;

async function news(): Promise<readonly NewsItem[]> {
  try {
    const now = Date.now();
    /* Never a lesson about a feature switched off here: the assistant leads no one to what they cannot use. */
    const all = standing(await storeOf().articles(), flagsOf(process.env));
    return all
      .filter((a) => a.status === 'published' && !a.fixture && a.published !== null && Date.parse(a.published) <= now)
      .slice(0, 20)
      .map((a) => ({ title: a.title, description: a.description, published: a.published, slug: a.slug, market: a.market }));
  } catch {
    return [];
  }
}

export function aiDeps(): AiDeps {
  if (made) return made;
  const settings = aiSettings(process.env);
  /* A preview on the same database keeps its keys apart: it never reads or writes Production's credits. */
  const prefix = aiPrefixOf(process.env.VERCEL_ENV);
  /* The site's project store is reached as every other store of it is — behind its shared fuse, so an outage there
     fails the Assistant's calls at once instead of each waiting on the network. */
  const transport = settings.redis ? upstashTransport(settings.redis.url, settings.redis.token) : null;
  const call = settings.redis && transport ? (settings.redis.shared ? quietRedis(transport, { name: fuseNameOf(settings.redis.url) }) : transport) : null;
  const store = call ? redisAiStore(call, undefined, prefix) : settings.memory ? (memory ??= memoryAiStore()) : null;
  const client = settings.fake ? fakeClient() : settings.apiKey ? anthropicClient(settings.apiKey) : null;
  const net = networkConfig(NETWORK);
  /* The made-up Hyperliquid: only on a machine of one's own, never on Vercel. */
  const fixtures = process.env.RXN_AI_INFO === 'fixtures' && !process.env.VERCEL && process.env.RXN_AI_LOCAL === '1';
  made = {
    settings,
    store,
    client,
    /* A made-up Hyperliquid, for a machine that cannot reach it — never on production. */
    info: fixtures ? fixtureInfo(Date.now, { anyUser: true }) : infoOf(net.info),
    allDexes: net.allDexes,
    now: Date.now,
    recover: recoverSigner,
    checksum,
    onVercel: Boolean(process.env.VERCEL),
    news,
    /* Trials only on Production's mainnet (a preview keeps its own keys, so its caps would be a second set) or the stand. */
    trialsOn: (NETWORK === 'mainnet' && process.env.VERCEL_ENV === 'production') || fixtures,
    maxMs: 60_000,
  };
  return made;
}
