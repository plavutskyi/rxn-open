/**
 * A post of RXN's own on X (the autopilot) behind the same link a trader's card has — rxn.gg/s/<id>:
 * the first comment under the post opens a page whose `og:image` is the very card of the post, so X shows the card under
 * the link too, and the page's one way on is the terminal on the post's market with the post's `ref` mark.
 *
 * - **The id follows the draft**: the first 96 bits of `sha256("rxn-post|" + the draft's id)` — known before the card is
 *   drawn, so the draft carries its link from the start; the same draft always the same page. A post is public, so the
 *   page need not be secret; the store still is never listed.
 * - **What goes is what the card shows**: the post's title, the market, the day — and the card itself. No text the operator
 *   may still edit (the post's words stay on X).
 * - **No delete key**: nobody's browser holds one; the record lives as a trader's does, a year, and the day's sweep takes
 *   its picture after it.
 *
 * Pure; tested by `post.test.mjs`. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { isId } from './link.ts';

/** The facts of a post's page. */
export type PostFacts = Readonly<{
  v: 1;
  kind: 'post';
  /** «Funding · $BTC», «New listing · $PLTR». */
  title: string;
  /** «BTC», «xyz:NVDA»; null — a post of no one market (the week, an exchange). */
  coin: string | null;
  /** Where the page leads: the terminal on the market, with the post's `ref` — only rxn.gg. */
  target: string;
  /** `YYYY-MM-DD`, UTC. */
  day: string;
  /** The card's own size in pixels (16:9, 3200 × 1800). */
  width: number;
  height: number;
}>;

/** A post's page id from its draft's id. */
export function postIdOf(draftId: string): string {
  return createHash('sha256').update(`rxn-post|${draftId}`).digest('base64url').slice(0, 16);
}

const TARGET = /^https:\/\/rxn\.gg\/[A-Za-z0-9/?=&:._%-]*$/;

/** Facts as the store holds them, checked; anything else is none. */
export function parsePostFacts(raw: unknown): PostFacts | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const text = (v: unknown, most: number) => typeof v === 'string' && v.length > 0 && v.length <= most && !/[<>\u0000-\u001f]/.test(v);
  if (o.v !== 1 || o.kind !== 'post' || !text(o.title, 120) || !(o.coin === null || (text(o.coin, 40) && /^[A-Za-z0-9:]+$/.test(o.coin as string)))) return null;
  if (typeof o.target !== 'string' || !TARGET.test(o.target) || typeof o.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.day)) return null;
  if (!Number.isInteger(o.width) || !Number.isInteger(o.height) || (o.width as number) < 600 || (o.width as number) > 4000 || (o.height as number) < 300 || (o.height as number) > 4000) return null;
  return { v: 1, kind: 'post', title: o.title as string, coin: (o.coin as string | null) ?? null, target: o.target, day: o.day, width: o.width as number, height: o.height as number };
}

/** A post's page id is a link id of the same shape: the page and its picture answer at rxn.gg/s/<id>. */
export const isPostId = (draftId: string, id: string): boolean => isId(id) && postIdOf(draftId) === id;
