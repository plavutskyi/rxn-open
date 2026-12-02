/**
 * The bots that have a public page — rxn.gg/bots/<id>: each a grid on one market, run on a Hyperliquid account by its own
 * orders, which Hyperliquid writes back on the account's fills with their id (`cloid`: the grid's tag and the grid's key,
 * `lib/trading/algo/grid.ts`). Its record is read from those fills alone (`record.ts`), never from what its author says.
 *
 * - **A listing** (`BotListing`): the page's id, the author (an address; null — a bot of RXN's own), the account it runs
 *   on, the keys its grids ran under (a grid started again gets a new key; a bot of RXN's server keeps one), its market,
 *   the money it runs with, the day it was listed, and its rule — what a copy runs: the side, how far under and over
 *   the price its range reaches (shares of the price when the copy starts), the lines and their spacing, the leverage,
 *   and whether the range moves with the price.
 * - **Where listings come from** (`botListingsOf`, `listedOf`): the deployment's `RXN_BOT_LISTINGS` — a JSON array of
 *   listings, read on the server on each request and kept beside the deployment, never in its code, so a listing whose
 *   page is not public yet is in no file anyone can read — RXN's own once they trade on accounts of their own, then the
 *   ones their authors ask for; a listing whose fields are not whole is left out, never shown half. An author's bot runs on the author's own account, and its page is public only once the author signed
 *   for it — and down once they sign it down (`consent.ts`): a listing alone shows nothing of anyone. Off any deployment, `RXN_FOLLOW_STORE=fixtures` lists made-up bots to look at the pages on this machine
 *   (`bot-fixtures.ts`): refused on every deployment, as the leaders' are.
 * - **The account is the bot's**: its record counts every fill of the account from its first, on every market
 *   (`record.ts`) — a second market, or a grid before the listing, is in the bot's result, never beside it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { fixtureBots } from './bot-fixtures.ts';
import { isSignature, isSignedAt, type Signed } from './consent.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type BotNetwork = 'mainnet' | 'testnet';

export type BotRule = Readonly<{
  side: 'long' | 'short';
  /** How far under and over the price the range reaches when a copy starts: shares of the price, above zero. */
  below: number;
  above: number;
  lines: number;
  spacing: 'arithmetic' | 'geometric';
  leverage: number;
  /** The range moves with the price; off, the grid stops a step past either end. */
  follows: boolean;
}>;

export type BotListing = Readonly<{
  /** Its page: rxn.gg/bots/<id>. */
  id: string;
  /** The author's address, lower case; null — a bot of RXN's own. */
  author: string | null;
  /** The account it runs on, lower case. */
  account: string;
  /** The grids' keys its orders carried: three bytes in hex each. */
  keys: readonly string[];
  /** Its market, as Hyperliquid names it. */
  coin: string;
  rule: BotRule;
  /** The money it runs with, as listed: shown nowhere as a base — its shares are of what its fills tied up (`engine/bot-record.ts`). */
  capitalUsd: number;
  /** The day it was listed, ms: its record begins there, or at its account's first fill if that is earlier. */
  since: number;
  network: BotNetwork;
  /** The author's signature on its page's consent words (`consent.ts`), when it rides in the listing; the server may keep one too. */
  consent?: Signed | null;
}>;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const KEY = /^[0-9a-f]{6}$/;
/** A page's id: lower case letters, digits and dashes — never a word the bots' own pages take («new»). */
const ID = /^[a-z0-9][a-z0-9-]{1,47}$/;
const RESERVED = new Set(['new']);

/** The rule's bounds: the grid's own in the tab — lines 3 to 41, a range of at least half a percent each way and at most 50 %, leverage 1× to 50×. */
export const BOT_RULE = { minLines: 3, maxLines: 41, minShare: 0.005, maxShare: 0.5, maxLeverage: 50 } as const;

const share = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= BOT_RULE.minShare && n <= BOT_RULE.maxShare;

/** Why a listing cannot be shown; null — it can. */
export function listingProblem(l: BotListing): string | null {
  if (!l || typeof l !== 'object') return 'LISTING';
  if (typeof l.id !== 'string' || !ID.test(l.id) || RESERVED.has(l.id)) return 'ID';
  if (l.author !== null && (typeof l.author !== 'string' || !ADDRESS.test(l.author))) return 'AUTHOR';
  if (typeof l.account !== 'string' || !ADDRESS.test(l.account)) return 'ACCOUNT';
  /* An author signs for the page with the account it shows: their bot runs on their own account. */
  if (l.author !== null && l.author !== l.account) return 'AUTHOR';
  if (l.consent !== undefined && l.consent !== null && (!isSignedAt(l.consent.signedAt) || !isSignature(l.consent.signature))) return 'CONSENT';
  if (!Array.isArray(l.keys) || l.keys.length === 0 || !l.keys.every((k) => typeof k === 'string' && KEY.test(k))) return 'KEYS';
  if (typeof l.coin !== 'string' || !/^[A-Za-z0-9:]{1,24}$/.test(l.coin)) return 'COIN';
  const r = l.rule;
  if (!r || (r.side !== 'long' && r.side !== 'short') || !share(r.below) || !share(r.above)) return 'RULE';
  if (!Number.isInteger(r.lines) || r.lines < BOT_RULE.minLines || r.lines > BOT_RULE.maxLines) return 'RULE';
  if (r.spacing !== 'arithmetic' && r.spacing !== 'geometric') return 'RULE';
  if (!Number.isInteger(r.leverage) || r.leverage < 1 || r.leverage > BOT_RULE.maxLeverage || typeof r.follows !== 'boolean') return 'RULE';
  if (typeof l.capitalUsd !== 'number' || !Number.isFinite(l.capitalUsd) || l.capitalUsd <= 0) return 'CAPITAL';
  if (!Number.isSafeInteger(l.since) || l.since <= 0) return 'SINCE';
  if (l.network !== 'mainnet' && l.network !== 'testnet') return 'NETWORK';
  return null;
}

/* The last variable read, and what it listed: a request reads it again only when it changed. */
let parsed: { raw: string; listed: readonly BotListing[] } = { raw: '', listed: [] };

/**
 * The bots listed for this deployment: `RXN_BOT_LISTINGS`, a JSON array of listings (RXN's own once each trades on an
 * account of its own, then the ones authors publish). Not set, or not a JSON array — none. Each listing is checked by
 * `botListingsOf`, never here.
 */
export function listedOf(env: Env = process.env): readonly BotListing[] {
  const raw = env.RXN_BOT_LISTINGS?.trim() ?? '';
  if (raw === parsed.raw) return parsed.listed;
  let listed: readonly BotListing[] = [];
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    listed = Array.isArray(v) ? (v as BotListing[]) : [];
  } catch {
    listed = [];
  }
  parsed = { raw, listed };
  return listed;
}

const deployed = (env: Env) => Boolean(env.VERCEL_ENV?.trim());

/** Whether this machine shows the made-up bots: `RXN_FOLLOW_STORE=fixtures`, and never on a deployment. */
export const fixturesOn = (env: Env): boolean => env.RXN_FOLLOW_STORE?.trim() === 'fixtures' && !deployed(env);

/** The bots with a page in this build: of its network, whole, each id once — the made-up ones on this machine when asked. */
export function botListingsOf(network: BotNetwork, env: Env = process.env, now: number = Date.now(), listed: readonly BotListing[] = listedOf(env)): readonly BotListing[] {
  const from = fixturesOn(env) ? fixtureBots(now, network).map((b) => b.listing) : listed;
  const seen = new Set<string>();
  return from.filter((l) => {
    if (!l || typeof l !== 'object' || listingProblem(l) !== null || l.network !== network || seen.has(l.id)) return false;
    seen.add(l.id);
    return true;
  });
}

/** One bot by its page's id, or null. */
export function botOf(id: string, network: BotNetwork, env: Env = process.env, now: number = Date.now(), listed: readonly BotListing[] = listedOf(env)): BotListing | null {
  return botListingsOf(network, env, now, listed).find((l) => l.id === id) ?? null;
}
