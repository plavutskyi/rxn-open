/**
 * The radar's event: a new token on Elysium as an alert would carry it — to Telegram, a card or an agent —
 * written once here so every channel says the same. **Only the format**: nothing here sends, and nothing in RXN sends it
 * yet; a channel that sends alerts without a «yes» each time waits on its own switch.
 *
 * - **One event a token and pool**, keyed `elysium:<token>:<pool>` (`radarKey`): a sender keeps the keys it has sent and
 *   sends only the new (`newEvents`), so a token is announced once however often the radar is read.
 * - **Facts with their numbers**: the flags are the engine's (`engine/elysium-radar.ts`), the same the page shows.
 * - **The token's own words are not trusted**: a symbol or a name is chosen by whoever made the token — it may carry a
 *   link, markup or a lookalike of another token. The text line keeps letters, digits and a few signs, cut short
 *   (`plainOf`), and links only to rxn.gg.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { RadarFlag } from '../../../engine/elysium-radar.ts';
import { ELYSIUM_CHAIN } from './chain.ts';
import type { RadarToken } from './hub.ts';

export const RADAR_EVENT = 'elysium.token.new';
export const RADAR_EVENT_VERSION = 1;
export const RADAR_LINK = 'https://rxn.gg/elysium';

export type RadarEvent = Readonly<{
  type: typeof RADAR_EVENT;
  version: typeof RADAR_EVENT_VERSION;
  key: string;
  chainId: number;
  /** When the radar saw it, and when its pool was made. */
  seenAt: string;
  createdAt: string | null;
  token: Readonly<{ address: string; symbol: string | null; name: string | null }>;
  pool: Readonly<{ id: string; dex: string | null; quote: string | null }>;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  holders: Readonly<{ count: number | null; top10Pct: number | null }> | null;
  flags: readonly RadarFlag[];
  /** The block the radar stood on, when the RPC gave one. */
  block: number | null;
  link: string;
}>;

export const radarKey = (token: string, pool: string): string => `elysium:${token.toLowerCase()}:${pool.toLowerCase()}`;

/** A token's own word, safe to put in a message: letters, digits, spaces and `.-_$`, at most `max` characters; null — nothing left. */
export function plainOf(text: string | null, max = 20): string | null {
  if (!text) return null;
  const plain = text
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} ._$-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
  return plain.length > 0 ? plain : null;
}

/** The event of one radar row. */
export function radarEventOf(token: RadarToken, seenAt: number, block: number | null): RadarEvent {
  return {
    type: RADAR_EVENT,
    version: RADAR_EVENT_VERSION,
    key: radarKey(token.address, token.pool),
    chainId: ELYSIUM_CHAIN.chainId,
    seenAt: new Date(seenAt).toISOString(),
    createdAt: token.createdAt,
    token: { address: token.address, symbol: token.symbol, name: token.name },
    pool: { id: token.pool, dex: token.dex, quote: token.quote },
    liquidityUsd: token.liquidityUsd,
    volume24hUsd: token.volume24hUsd,
    holders: token.holders,
    flags: token.flags,
    block,
    link: `${RADAR_LINK}?token=${token.address}`,
  };
}

/** The events a sender has not sent yet, oldest first: `sent` holds the keys it sent. */
export function newEvents(events: readonly RadarEvent[], sent: ReadonlySet<string>): RadarEvent[] {
  return events.filter((e) => !sent.has(e.key)).sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
}

const dollars = (x: number) => `$${x >= 1_000_000 ? `${(x / 1_000_000).toFixed(1)}M` : x >= 1_000 ? `${(x / 1_000).toFixed(1)}K` : x.toFixed(0)}`;

/**
 * The event as one plain line of text — Telegram's or a card's — in English, the product's own language: the token's
 * symbol made safe, its address cut short, liquidity, holders, the flags' facts, and the link to rxn.gg.
 */
export function radarText(event: RadarEvent): string {
  const symbol = plainOf(event.token.symbol, 16) ?? 'A token';
  const short = `${event.token.address.slice(0, 6)}…${event.token.address.slice(-4)}`;
  const parts = [`New on Elysium: ${symbol} (${short})`];
  if (event.liquidityUsd !== null) parts.push(`liquidity ${dollars(event.liquidityUsd)}`);
  if (event.holders?.count !== null && event.holders?.count !== undefined) parts.push(`${event.holders.count} holders`);
  const facts = event.flags.map((f) => f.fact);
  return `${parts.join(' · ')}.${facts.length > 0 ? ` ${facts.join(' ')}` : ''} Not advice: facts as read. ${event.link}`;
}
