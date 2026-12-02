/**
 * A stream overlay's address: rxn.gg/stream/<id> — one address in every language, the overlay speaking the one
 * its link was made in. An id is 96 random bits written as 16 letters of base64url, as a replay's: it names no account,
 * and the account's address is never in the link — the server keeps which account an id shows.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

import type { StreamFrame } from '../../engine/stream.ts';

export const STREAM_PATH = '/stream';

const ID = /^[A-Za-z0-9_-]{16}$/;
export const isStreamId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);

/** The key that changes or turns off a link: 256 random bits, held only by the browser that made it. */
const KEY = /^[A-Za-z0-9_-]{43}$/;
export const isStreamKey = (value: unknown): value is string => typeof value === 'string' && KEY.test(value);

/** The overlay's link on the site that made it. */
export const streamLinkOf = (id: string, site: string): string => `${site.replace(/\/+$/, '')}${STREAM_PATH}/${id}`;

/** The link as the terminal's window writes it while its field has no focus: the site and the path, the id as dots. */
export const maskedLink = (link: string): string => link.replace(/[^/]+$/, (id) => '•'.repeat(id.length));

/** How often an open overlay asks for its link's language and partner link. */
export const STATUS_EVERY_MS = 15_000;

/**
 * How often an open overlay asks the server for its frame (`GET /api/stream/<id>/frame`): the switch, a link turned off
 * and every move of the account reach it within this and the edge's two seconds.
 */
export const FRAME_EVERY_MS = 2_000;

/** Landscape (1920 × 1080) or vertical (1080 × 1920): what the source's own size is, and so how much the frame holds. */
export type FrameShape = 'wide' | 'tall';
export const FRAME_SIZES: Readonly<Record<FrameShape, Readonly<{ trades: number; depth: number }>>> = { wide: { trades: 6, depth: 8 }, tall: { trades: 5, depth: 7 } };
export const frameShapeOf = (value: unknown): FrameShape => (value === 'tall' ? 'tall' : 'wide');

/**
 * What the server answers an overlay: `live` — the account as read within seconds; `busy` — read slower than full pace,
 * because many overlays read at once (`live.ts`, `weight.ts`) or RXN's server has spent its minute of Hyperliquid's
 * weight: the frame is the last one read and moves on at that pace; `stale` — Hyperliquid has not answered for a while,
 * the frame is the last one read; `connecting` — not read yet, no frame. `{ gone: true }` instead once the link is gone.
 */
export type FrameState = 'live' | 'busy' | 'stale' | 'connecting';
export type FrameView = Readonly<{ state: FrameState; frame: StreamFrame | null }>;
