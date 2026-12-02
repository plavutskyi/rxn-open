/**
 * RXN Assistant's switches and settings, read from the deployment's environment — the one place they are.
 *
 * - `RXN_AI` — the build's flag (`NEXT_PUBLIC_RXN_AI`, `lib/network.ts`) **and** the server's switch: «on», «true» or
 *   «1» opens it; anything else — unset, a typo, «off» — keeps it shut, on the page and on `/api/ai` alike. Off wherever
 *   a deployment does not name it: rxn.gg's Production keeps it off until its live eval passes.
 * - `ANTHROPIC_API_KEY` — RXN's own key; without it no model is asked. `RXN_AI_MODEL=fake` answers from a script
 *   instead (`fake.ts`) — for tests and a look on this machine; refused on Vercel's production.
 * - `RXN_AI_SECRET` — the server's secret (32+ characters) for the sign-in cookie and the HMAC of addresses.
 * - `RXN_AI_REDIS_URL` + `RXN_AI_REDIS_TOKEN` — the credits' own Upstash. Without them the Assistant keeps them in the
 *   site's project store (`KV_REST_API_URL` + `KV_REST_API_TOKEN`, or Upstash's own names) under its own key prefix,
 *   `rxnai:`, which no other feature writes (`aiRedisOf`). `RXN_AI_STORE=memory` keeps them in memory (refused on
 *   Vercel's production).
 * - `RXN_AI_DEEP_MODEL` — the one Deep model, picked by eval: `claude-opus-5-5` (default) or `claude-sonnet-5-5`.
 * - `RXN_AI_QUICK_MODEL` — the model of every other answer, tickets and checks too: `claude-sonnet-5-5` (default) or
 *   `claude-opus-5-5`. The credits follow what it costs; «≈ N answers» (`ANSWER_CREDITS`) is Sonnet's.
 * - `RXN_AI_TRIAL_CREDITS` (150), `RXN_AI_TRIAL_DAYS` (30), `RXN_AI_TRIAL_PER_DAY` (200), `RXN_AI_TRIAL_USD` (300) — the
 *   trial; `RXN_AI_GUEST_PER_DAY` (3) — a guest's Quick answers a day.
 * - `RXN_AI_DAY_USD` (5), `RXN_AI_GUEST_DAY_USD` (1) — dollars of model a day for everyone and for guests: a deployment
 *   that names neither runs on the smallest ceilings, never on larger ones.
 * - `RXN_AI_DEXES` (`xyz`) — the HIP-3 dexes a ticket may be on beside Hyperliquid's own, until the engine's allowlist.
 * - On Vercel at all (production or a preview) the fake model, the memory store, the made-up Hyperliquid and the local
 *   secret are refused.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { DEEP_MODELS, DEFAULT_DEEP_MODEL, MARKUP, CREDIT_USD, QUICK_MODEL, isModel, type AiModel, type DeepModel } from './rates.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** The flag's rule: «on», «true» or «1»; anything else shuts it. */
export function aiOn(value: string | undefined): boolean {
  return ['on', 'true', '1'].includes(value?.trim().toLowerCase() ?? '');
}

/**
 * Whether this deployment offers the Assistant at all: the build drew it (`NEXT_PUBLIC_RXN_AI`, written by
 * `next.config.ts`) and the server's switch (`RXN_AI`) is on now. Off, every address of it answers as a site without
 * the Assistant does — a 404 — before anything of the request is read and before any key is.
 */
export function aiOffered(build: string | undefined, server: string | undefined): boolean {
  return build === 'on' && aiOn(server);
}

const CLOSED_HEADERS = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } as const;

/** The 404 of an address that does not exist — what the Assistant's addresses answer while it is off. */
export const closedRoute = (): Response => new Response('Not found', { status: 404, headers: CLOSED_HEADERS });

/** An address of the Assistant asked with a method it does not take. */
export const wrongMethod = (allow: string): Response => new Response('Method not allowed', { status: 405, headers: { ...CLOSED_HEADERS, Allow: allow } });

/** The languages the Assistant speaks — each only after its own eval: English and Ukrainian first. */
export const AI_LOCALES = ['en', 'uk'] as const;
export type AiLocale = (typeof AI_LOCALES)[number];
export const isAiLocale = (value: unknown): value is AiLocale => (AI_LOCALES as readonly unknown[]).includes(value);

export type AiSettings = Readonly<{
  on: boolean;
  production: boolean;
  apiKey: string | null;
  fake: boolean;
  secret: string | null;
  /** Where the credits live: the Assistant's own Upstash, or the site's project store (`shared`) when it has none. */
  redis: Readonly<{ url: string; token: string; shared: boolean }> | null;
  memory: boolean;
  deepModel: DeepModel;
  quickModel: AiModel;
  trial: Readonly<{ credits: number; days: number; perDay: number; monthUsd: number }>;
  guestPerDay: number;
  /** Dollars of model a day: for everyone, and for guests — checked before every answer. */
  dayUsd: number;
  guestDayUsd: number;
  /** The dexes a ticket may be on until the engine keeps its own allowlist: Hyperliquid's own and these. */
  dexes: readonly string[];
  /**
   * The rollout: invited wallets (`RXN_AI_WALLETS`), then a share of all wallets (`RXN_AI_PERCENT`), then everyone.
   * While either is set, only those wallets ask — no guests; null and 100 — everyone, guests too.
   */
  wallets: readonly string[] | null;
  percent: number;
  /** A Vercel preview: its own keys and day caps, so no guests there. */
  preview: boolean;
  /** The operator's levers: Deep off — Quick only; tickets off — checks instead. */
  deepOn: boolean;
  ticketsOn: boolean;
}>;

const intOf = (value: string | undefined, fallback: number, min: number, max: number): number => {
  const n = Number(value?.trim());
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : fallback;
};

const leverOn = (v: string | undefined) => !v?.trim() || ['on', 'true', '1'].includes(v.trim().toLowerCase());

/** An Upstash REST address and its token, or null: only https, and only with a token. */
const upstashOf = (url: string | undefined, token: string | undefined): { url: string; token: string } | null => {
  const u = url?.trim() ?? '';
  const t = token?.trim() ?? '';
  return u.startsWith('https://') && t ? { url: u, token: t } : null;
};

/**
 * The credits' store: the Assistant's own Upstash when the deployment names one; else the site's project store, under the
 * Assistant's own prefix. The own one always wins — a deployment that gets it moves off the shared store by naming it.
 */
export function aiRedisOf(env: Env): AiSettings['redis'] {
  const own = upstashOf(env.RXN_AI_REDIS_URL, env.RXN_AI_REDIS_TOKEN);
  if (own) return { ...own, shared: false };
  const project = upstashOf(env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN);
  return project ? { ...project, shared: true } : null;
}

/** The root of every key the Assistant writes. No other feature's key starts with it (`store-choice.test.mjs` reads the sources). */
export const AI_KEY_ROOT = 'rxnai:';

/**
 * The prefix of this deployment's keys: Production's are `rxnai:`; a preview or this machine on the same database keeps
 * its own (`rxnai:preview:`, `rxnai:local:`) and never reads or writes Production's credits.
 */
export function aiPrefixOf(vercelEnv: string | undefined): string {
  const where = vercelEnv?.trim();
  return where === 'production' ? AI_KEY_ROOT : `${AI_KEY_ROOT}${where || 'local'}:`;
}

export function aiSettings(env: Env): AiSettings {
  /* Anything on Vercel — production or a preview — is never the local stand: no fake model, no memory, no known secret. */
  /* The local stand is asked for in words (`RXN_AI_LOCAL=1`) and never on Vercel: off it, a server without the word gets none of it. */
  const production = env.VERCEL_ENV === 'production' || Boolean(env.VERCEL) || env.RXN_AI_LOCAL?.trim() !== '1';
  const deep = env.RXN_AI_DEEP_MODEL?.trim() ?? '';
  const secret = env.RXN_AI_SECRET?.trim() ?? '';
  return {
    on: aiOn(env.RXN_AI),
    production,
    apiKey: env.ANTHROPIC_API_KEY?.trim() || null,
    fake: !production && env.RXN_AI_MODEL?.trim() === 'fake',
    secret: secret.length >= 32 ? secret : !production && env.RXN_AI_STORE?.trim() === 'memory' ? 'local-only-secret-not-for-production-use' : null,
    redis: aiRedisOf(env),
    memory: !production && env.RXN_AI_STORE?.trim() === 'memory',
    deepModel: (DEEP_MODELS as readonly string[]).includes(deep) ? (deep as DeepModel) : DEFAULT_DEEP_MODEL,
    quickModel: isModel(env.RXN_AI_QUICK_MODEL?.trim()) ? (env.RXN_AI_QUICK_MODEL!.trim() as AiModel) : QUICK_MODEL,
    trial: {
      credits: intOf(env.RXN_AI_TRIAL_CREDITS, 150, 0, 1_000),
      days: intOf(env.RXN_AI_TRIAL_DAYS, 30, 1, 90),
      perDay: intOf(env.RXN_AI_TRIAL_PER_DAY, 200, 0, 100_000),
      monthUsd: intOf(env.RXN_AI_TRIAL_USD, 300, 0, 100_000),
    },
    guestPerDay: intOf(env.RXN_AI_GUEST_PER_DAY, 3, 0, 50),
    dayUsd: intOf(env.RXN_AI_DAY_USD, 5, 0, 100_000),
    guestDayUsd: intOf(env.RXN_AI_GUEST_DAY_USD, 1, 0, 100_000),
    wallets: env.RXN_AI_WALLETS?.trim() ? env.RXN_AI_WALLETS.split(',').map((a) => a.trim().toLowerCase()).filter((a) => /^0x[0-9a-f]{40}$/.test(a)) : null,
    /* Invited wallets set and no share said: only they — the share starts at 0. */
    /* A share that cannot be read (a typo, «10%») shuts the rollout, never opens it. */
    /* Open to everyone only when the deployment names it (`RXN_AI_PERCENT=100`): `RXN_AI=on` alone opens nothing. */
    percent: env.RXN_AI_PERCENT?.trim() ? intOf(env.RXN_AI_PERCENT, 0, 0, 100) : 0,
    /* The operator's levers fail closed: unset is on; any value but on/true/1 («off», «false», «0», a typo) is off. */
    deepOn: leverOn(env.RXN_AI_DEEP),
    ticketsOn: leverOn(env.RXN_AI_TICKETS),
    preview: Boolean(env.VERCEL_ENV?.trim()) && env.VERCEL_ENV?.trim() !== 'production',
    dexes: ['', ...(env.RXN_AI_DEXES?.split(',').map((d) => d.trim().toLowerCase()).filter((d) => /^[a-z0-9]{1,16}$/.test(d)) ?? ['xyz'])],
  };
}

/** What the server is missing to answer, in a word for the operator's log — or null when it can. */
export function missingOf(s: AiSettings): string | null {
  if (!s.on) return 'off';
  if (!s.apiKey && !s.fake) return 'no ANTHROPIC_API_KEY';
  if (!s.secret) return 'no RXN_AI_SECRET';
  if (!s.redis && !s.memory) return 'no RXN_AI_REDIS_URL nor KV_REST_API_URL';
  return null;
}

/** What a trial can cost RXN at most, in micro-dollars: its credits at the price, less the markup. */
export const trialCostMicro = (credits: number): number => Math.round(((credits * CREDIT_USD) / MARKUP) * 1e6);
