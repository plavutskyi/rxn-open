/**
 * The bots' server's switch: `RXN_BOTS_SERVER`, read by the server on every request and every pass — never
 * by a build.
 *
 * - `on` — the server makes keys, starts bots and runs them every minute (`app/api/cron/bots`), with
 *   `RXN_BOTS_KEY_SECRET` (32 bytes in base64: the secret every key is sealed under) and the project's Redis. Without
 *   either, nothing of it runs, whatever the switch says.
 * - the deployment's trading switch (`RXN_PAUSED`, `lib/network.ts`) stands above it: trading not open, the server's
 *   bots are off as well (`pass.ts` `botsOn`).
 * - anything else — nothing new: no key, no start, no resume; the routes answer 404 but for a person's ways out
 *   (pause, stop, revoke), which go while the server still holds their key. And the operator's off switch: at the next pass
 *   every bot still live pauses — every order that could open taken off, its stop at the stop line left on the
 *   exchange while it holds a position (`pass.ts`).
 *
 * Pure: the docs read it too (`lib/docs/facts.ts`). Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type BotsSwitch = 'on' | 'off';

/** The switch: «on» only when the deployment says exactly that. */
export function botsSwitchOf(value: string | undefined): BotsSwitch {
  return value?.trim().toLowerCase() === 'on' ? 'on' : 'off';
}

/** Whether a sealing secret is 32 bytes in standard base64 — said without decoding it, so the docs can ask too. */
export function botsSecretOk(value: string | undefined): boolean {
  return /^[A-Za-z0-9+/]{43}=$/.test(value?.trim() ?? '');
}

/** The project's Redis over REST, as every server store here reads it. */
export function botsRedisOk(env: Env): boolean {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  return Boolean(url && token);
}

/**
 * A store in memory instead of Redis (`RXN_BOTS_STORE=memory`): only on a person's own machine — a stand of the pages and
 * a testnet run through them — on a testnet build only (`NEXT_PUBLIC_RXN_NETWORK=testnet`), and never on a deployment of
 * any kind (`VERCEL`): elsewhere it is no store at all.
 */
export function botsMemoryOk(env: Env): boolean {
  /* Testnet only, whatever else the environment says: keys and bots in memory are never mainnet's. */
  return env.RXN_BOTS_STORE?.trim() === 'memory' && env.NEXT_PUBLIC_RXN_NETWORK?.trim() === 'testnet' && !env.VERCEL?.trim() && !env.VERCEL_ENV?.trim();
}

/** Whether the server holds keys at all here: its secret and its store. Ways out need nothing more. */
export const botsServerHolds = (env: Env): boolean => botsSecretOk(env.RXN_BOTS_KEY_SECRET) && (botsRedisOk(env) || botsMemoryOk(env));

/**
 * The accounts in the closed beta (`RXN_BOTS_ALLOW`: addresses by comma, or `*` for anyone): none named — nobody. They may
 * make a key, start, change or resume a bot; a bot of an account taken off the list stops at the next pass. The ways out
 * (pause, stop, revoke) are anyone's own.
 */
export function betaAllows(value: string | undefined, account: string): boolean {
  const words = (value ?? '').split(/[\s,]+/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  return words.includes('*') || words.includes(account.toLowerCase());
}

/** Whether the bots' server is open: the switch on, its secret and its store. */
export const botsServerOpen = (env: Env): boolean => botsSwitchOf(env.RXN_BOTS_SERVER) === 'on' && botsServerHolds(env);

/**
 * The market maker's own switch on the server, `RXN_MM` — the same word the page reads (`lib/bots/switch.ts`
 * `mmPageOn`): a start of a market maker goes only while it says on, whatever the server's own switch says of grids and
 * DCAs. Off, the server starts none, one already running pauses at its next pass (its orders off, its stop kept) and
 * none resumes until it says on again; its ways out go whatever it says.
 */
export const mmServerOn = (env: Env): boolean => botsSwitchOf(env.RXN_MM) === 'on';
