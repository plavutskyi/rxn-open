/**
 * The bot's settings — the one place to change them — and how a deployment's environment sets the few that differ
 * between deployments. Secrets (the BotFather token, the webhook's secret, the tick's secret) are not settings: the
 * server hands them to the Telegram client and the HTTP handler directly (`server.mjs`), and nothing here reads them.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { perpsBuilderAddress } from '../../../../engine/config.ts';
import type { Address } from './address.ts';

export type Network = 'mainnet' | 'testnet';

/** Hyperliquid's public read endpoint of each network — the only Hyperliquid address the bot talks to. */
export const INFO_URLS: Readonly<Record<Network, string>> = {
  mainnet: 'https://api.hyperliquid.xyz/info',
  testnet: 'https://api.hyperliquid-testnet.xyz/info',
};

export type BotConfig = Readonly<{
  network: Network;
  infoUrl: string;
  /** rxn.gg: where «Open in RXN» and a trade from the chat land. */
  siteUrl: string;
  /**
   * The terminal's path on the site: `/` — the terminal today, and later the landing that sends `?market=` links on
   * to the terminal; `/trade` (RXN_TRADE_PATH) once the landing is live, one hop shorter.
   */
  tradePath: string;
  /** The bot's username, for `t.me/<bot>?start=<code>`; null until the operator names the bot. */
  botUsername: string | null;
  /** How long a code from «Connect Telegram» binds a chat. */
  codeTtlMs: number;
  risk: Readonly<{
    /** A position this close to its liquidation price (percent of the mark) is said once. */
    defaultPct: number;
    minPct: number;
    maxPct: number;
    /** Said again only after the distance is back above this many times the threshold, or the position changed side. */
    rearm: number;
  }>;
  maxAlerts: number;
  pace: Readonly<{
    /**
     * Weight a tick may spend on Hyperliquid's reads. Hyperliquid allows 1 200 a minute from one internet address; the
     * bot keeps to half, so a shared address (a serverless host) still has room.
     */
    weightPerTick: number;
    /** Reads in flight at once. */
    concurrency: number;
    /** An address holding a position is read this often; one without, less often. */
    heldEveryMs: number;
    idleEveryMs: number;
    /** Every dex is looked at for an address's positions this often (the dexes it holds are read every time). */
    sweepEveryMs: number;
    /** Every dex's list of markets is read for new listings this often (Hyperliquid's own list — every tick). */
    listingsEveryMs: number;
    /** Above this many dexes listed (a testnet lists hundreds) no sweep: Hyperliquid's own perps and the dexes known. */
    sweepDexes: number;
  }>;
  outbox: Readonly<{
    /** Messages a tick sends at most; the rest wait for the next tick. */
    perTick: number;
    /** Telegram's pace for a bot: about thirty a second; the bot keeps under it. */
    perSecond: number;
  }>;
  /** Spot basis alerts — on once spot beside perps is in RXN, so a basis alert lands on a terminal that shows it. */
  basis: boolean;
  /**
   * The Monitor (`RXN_MONITOR=on`): funding against a position, move watches, the calendar, a stalled grid,
   * quiet hours, the chat's language, the pace by load and the signed binding. Off — the bot only alerts, word for word as before.
   */
  monitor: boolean;
  /**
   * rxn.gg's notifications screen (`RXN_NOTIFY=on`, with the Monitor): a binding made there carries what the chat
   * gets — liquidation risk, fills, funding, news of the markets held, the bots' and agents' actions, the bell's price
   * alerts — and a settings key the page keeps to change it later. Off — none of it: no key, no fills, no price from the page.
   */
  notify: boolean;
  /**
   * Daily Call (`RXN_DAILY_CALL=on` with `RXN_DAILY_BOT_KEY`): `/daily` and the morning question, asked of
   * rxn.gg's `/api/daily` with this key — the same key rxn.gg takes from the bot. Null — the bot does not know `/daily`.
   */
  daily: Readonly<{ key: string }> | null;
  /** Move watches a chat may keep. */
  maxWatches: number;
  /**
   * The builder watch (`RXN_BUILDER_WATCH=on`): RXN's builder account, DefiLlama's listing of RXN and the weekly
   * ladder, told to the operator's own chat (`builder.ts`). Null — off. On without the builder's address (`RXN_BUILDER`, read
   * by the engine's own `perpsBuilderAddress`) or the operator's chat (`RXN_AUTOPILOT_OWNER_CHAT`, which rxn.gg fills with the
   * chat bound at rxn.gg/admin) — it reads nothing and the tick's report says what is missing.
   */
  builderWatch: Readonly<{ address: Address | null; ownerChat: number | null }> | null;
  /**
   * RXN's chat and channel (`RXN_TG_COMMUNITY=on`): the bot answers questions from rxn.gg/docs in the chat, bans
   * impostors and takes down newcomers' links (`community.ts`). Null — off: the bot stays silent in every group, as before.
   * On without the chat (`RXN_TG_CHAT`) it acts nowhere; without the admins (`RXN_TG_ADMINS`, Telegram ids) everyone but
   * the bot is checked as a member. The channel (`RXN_TG_CHANNEL`) is rxn.gg/admin's «To Telegram», not the bot's tick.
   */
  community: CommunityConfig | null;
}>;

export type CommunityConfig = Readonly<{
  /** The chat's id (`-100…`) or its public name without @ (`rxn_gg_chat`); null — no chat named. */
  chat: number | string | null;
  /** The admins' Telegram ids — ids, never names: a name can be taken by anyone. */
  admins: readonly number[];
  /** The bot's own id (the first part of its token): its replies are what a reply to it means. */
  botId: number | null;
  /** The operator's chat, told of each ban (with a button that lifts it); null — the journal only. */
  ownerChat: number | null;
  /**
   * RXN's channel (`RXN_TG_CHANNEL`, its id or public name): its posts in the chat are RXN's own; any other channel a
   * member writes as is checked as a member is. Null — none named.
   */
  channel: number | string | null;
  /**
   * Whether Claude Sonnet 5.5 writes the answers (`RXN_TG_MODEL=on`, with `ANTHROPIC_API_KEY`): a switch of its own — a key
   * in the environment for something else never turns it on. Off — the docs' own sentences.
   */
  model: boolean;
  /** A member first seen this recently is new: a link from them must lead to rxn.gg. */
  newcomerMs: number;
  /** Answers a person may get, and the chat — per window. */
  perPerson: number;
  perChat: number;
  windowMs: number;
}>;

export const DEFAULTS: BotConfig = {
  network: 'mainnet',
  infoUrl: INFO_URLS.mainnet,
  siteUrl: 'https://rxn.gg',
  tradePath: '/',
  botUsername: null,
  codeTtlMs: 15 * 60_000,
  risk: { defaultPct: 5, minPct: 1, maxPct: 50, rearm: 1.5 },
  maxAlerts: 20,
  pace: {
    weightPerTick: 600,
    concurrency: 4,
    heldEveryMs: 60_000,
    idleEveryMs: 5 * 60_000,
    sweepEveryMs: 10 * 60_000,
    listingsEveryMs: 15 * 60_000,
    sweepDexes: 32,
  },
  outbox: { perTick: 200, perSecond: 20 },
  basis: false,
  monitor: false,
  notify: false,
  daily: null,
  maxWatches: 10,
  builderWatch: null,
  community: null,
};

/** The chat's limits when RXN_TG_COMMUNITY is on. */
export const COMMUNITY_DEFAULTS = { newcomerMs: 72 * 3_600_000, perPerson: 3, perChat: 20, windowMs: 10 * 60_000 } as const;

const USERNAME = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;

/** The site's origin as written, without a trailing slash; the default when it is not an https address. */
function siteOf(value: string | undefined): string {
  const text = value?.trim();
  if (!text) return DEFAULTS.siteUrl;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.search && !url.hash ? `${url.origin}${url.pathname.replace(/\/+$/, '')}` : DEFAULTS.siteUrl;
  } catch {
    return DEFAULTS.siteUrl;
  }
}

/** A path on the site: `/trade`, `/`, … — the default when it is not a plain path. */
function pathOf(value: string | undefined): string {
  const text = value?.trim();
  return text && /^\/[A-Za-z0-9/_-]*$/.test(text) ? text : DEFAULTS.tradePath;
}

/** A private chat's id as Telegram numbers it (a person's chat is above zero); null for anything else. */
function chatOf(value: string | undefined): number | null {
  const text = value?.trim() ?? '';
  if (!/^\d{1,15}$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** A group's id (`-100…`) or its public name (`@rxn_gg_chat`, `t.me/rxn_gg_chat`) as written; null for anything else. */
export function groupOf(value: string | undefined): number | string | null {
  const text = value?.trim().replace(/^https:\/\/t\.me\//, '').replace(/^@/, '') ?? '';
  if (/^-\d{5,20}$/.test(text)) return Number(text);
  return USERNAME.test(text) ? text.toLowerCase() : null;
}

/** Telegram ids, comma or space between them; anything that is not a person's id is left out. */
export function idsOf(value: string | undefined): number[] {
  return [...new Set((value ?? '').split(/[\s,;]+/).map((v) => chatOf(v)).filter((v): v is number => v !== null))];
}

/**
 * A deployment's settings from its environment: `RXN_BOT_NETWORK` (testnet, else mainnet), `RXN_SITE_URL`,
 * `RXN_TRADE_PATH`, `TELEGRAM_BOT_USERNAME`, `RXN_BOT_BASIS` (`1` — basis alerts on), `RXN_MONITOR` (`on` — the
 * Monitor), `RXN_NOTIFY` (`on`, with the Monitor — rxn.gg's notifications screen), `RXN_BUILDER_WATCH` (`on` — the builder watch, with `RXN_BUILDER` and `RXN_AUTOPILOT_OWNER_CHAT`) and
 * `RXN_TG_COMMUNITY` (`on` — RXN's chat, with `RXN_TG_CHAT`, `RXN_TG_ADMINS`, `RXN_TG_CHANNEL` and `RXN_TG_MODEL`) and
 * `RXN_DAILY_CALL` (`on` — Daily Call, with `RXN_DAILY_BOT_KEY`). Anything else is the default.
 */
export function configFromEnv(env: Readonly<Record<string, string | undefined>>): BotConfig {
  const network: Network = env.RXN_BOT_NETWORK?.trim() === 'testnet' ? 'testnet' : 'mainnet';
  const username = env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '') ?? '';
  return {
    ...DEFAULTS,
    network,
    infoUrl: INFO_URLS[network],
    siteUrl: siteOf(env.RXN_SITE_URL),
    tradePath: pathOf(env.RXN_TRADE_PATH),
    botUsername: USERNAME.test(username) ? username : null,
    basis: env.RXN_BOT_BASIS?.trim() === '1',
    monitor: env.RXN_MONITOR?.trim() === 'on',
    // The screen's switch reads as rxn.gg reads it (`notifyOf` in `apps/rxn/lib/network.ts`): «on» in any case.
    notify: env.RXN_MONITOR?.trim() === 'on' && env.RXN_NOTIFY?.trim().toLowerCase() === 'on',
    daily: env.RXN_DAILY_CALL?.trim().toLowerCase() === 'on' && (env.RXN_DAILY_BOT_KEY?.trim().length ?? 0) >= 16 ? { key: env.RXN_DAILY_BOT_KEY!.trim() } : null,
    builderWatch: env.RXN_BUILDER_WATCH?.trim() === 'on' ? { address: perpsBuilderAddress(env) as Address | null, ownerChat: chatOf(env.RXN_AUTOPILOT_OWNER_CHAT) } : null,
    community:
      env.RXN_TG_COMMUNITY?.trim() === 'on'
        ? {
            chat: groupOf(env.RXN_TG_CHAT),
            admins: idsOf(env.RXN_TG_ADMINS),
            botId: chatOf(/^(\d{3,20}):/.exec(env.TELEGRAM_BOT_TOKEN?.trim() ?? '')?.[1]),
            ownerChat: chatOf(env.RXN_AUTOPILOT_OWNER_CHAT),
            channel: groupOf(env.RXN_TG_CHANNEL),
            model: env.RXN_TG_MODEL?.trim() === 'on',
            ...COMMUNITY_DEFAULTS,
          }
        : null,
  };
}
