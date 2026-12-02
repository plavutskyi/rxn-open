/**
 * A card's own link, rxn.gg/s/<id>: the picture X shows with the post, and the page a reader lands on. «Post on X»
 * puts the wide card (`draw.ts`, 1.91:1 — the shape X shows a link with, whole) on RXN's store with a few facts of it,
 * and X's post window gets the words and this link; X reads the page's `og:image` and shows the card large. The same
 * picture, the same words, wherever the link goes.
 *
 * - **What goes is what the card shows.** The picture as the person drew it — prices and dollars only when they turned
 *   them on — and the facts the page writes in words: the market, the side, the result as the card rounds it, what it is
 *   of, the day. Dollars only with «Show $». No address, no size, no time finer than the day, no leverage in the words.
 * - **An id no one guesses**: 96 random bits (`newId`), and the store is never listed. The link is the person's to share.
 * - **The person can take it back**: the store keeps only a hash of a delete key (`keyHash`) that only the browser that
 *   made the link holds (`lib/share/mine.ts`).
 * - **A partner's link** carries their code into the page's «Trade» (`via`): the trader who comes by it is theirs.
 *
 * Pure; tested by `link.test.mjs`. Relative imports only: `node --test` imports this module directly.
 */

import { codeOf } from '../partners/code.ts';
import { captionWords, dayWord, ENGLISH, pctWord, SHARE_REF, SITE_URL, symbolOf, dexOf, usdWord, type CardLang, type ShareView } from './card.ts';
import { FORMATS } from './draw.ts';

export const SHARE_PATH = '/s';

/** The one shape a link's picture is: X's large card, 1200 × 630 at ×2. */
export const LINK_FORMAT = 'wide' as const;
export const LINK_SIZE = { width: FORMATS.wide.width * FORMATS.wide.scale, height: FORMATS.wide.height * FORMATS.wide.scale } as const;

/** What one upload may weigh: a request to a Vercel function stops at 4.5 MB, and the form's own parts ride along. */
export const UPLOAD_MOST_BYTES = 4 * 1024 * 1024;
/**
 * What the browser sends: the wide card as a PNG while it stays under 2 MB, else a JPEG of the highest quality that does
 * — a few seconds less on a phone's network, and X shows a large card as a JPEG of its own anyway.
 */
export const LINK_MOST_BYTES = 2 * 1024 * 1024;

export type LinkImage = 'image/png' | 'image/jpeg';

/** A card's facts, as the page writes them. */
export type LinkFacts = Readonly<{
  v: 1;
  /** «BTC», «xyz:NVDA». */
  coin: string;
  side: 'long' | 'short';
  state: 'open' | 'closed' | 'liquidated';
  /** The result in percent, as finely as the card writes it. */
  pct: number;
  basis: 'margin' | 'size';
  afterFees: boolean;
  practice: boolean;
  /** `YYYY-MM-DD`, UTC: the day, never the time. */
  day: string;
  /** Dollars, only when the card shows them. */
  pnl: number | null;
  /** A partner's code, when a partner shared their own trade. */
  via: string | null;
}>;

/** The percent as finely as `pctWord` writes it, and no finer: what is kept is what is shown. */
function rounded(pct: number): number {
  const abs = Math.abs(pct);
  const digits = abs < 10 ? 2 : abs < 100 ? 1 : 0;
  return Number(pct.toFixed(digits));
}

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A card's facts from its trade: the dollars only with `usd`, the partner's code only when there is one. */
export function factsOf(view: ShareView, { usd = false, via = null }: { usd?: boolean; via?: string | null } = {}): LinkFacts {
  return {
    v: 1,
    coin: view.coin,
    side: view.side,
    state: view.state === 'open' ? 'open' : view.liquidated ? 'liquidated' : 'closed',
    pct: rounded(view.pct),
    basis: view.basis,
    afterFees: view.afterFees,
    practice: view.practice,
    day: dayOf(view.at),
    pnl: usd ? Math.round(view.pnl * 10_000) / 10_000 : null,
    via: codeOf(via),
  };
}

const COIN = /^(?:[a-z][a-z0-9]{0,9}:)?[A-Za-z0-9]{1,16}$/;
const DAY = /^20\d\d-\d\d-\d\d$/;
/** A result no trade's card says: past it, the facts are not a card's. */
const MOST_PCT = 1_000_000;
const MOST_USD = 1e12;

/** The facts a browser sent, checked field by field; anything else, or anything more, is null. */
export function parseFacts(raw: unknown, now = Date.now()): LinkFacts | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const f = raw as Record<string, unknown>;
  const keys = ['v', 'coin', 'side', 'state', 'pct', 'basis', 'afterFees', 'practice', 'day', 'pnl', 'via'];
  if (Object.keys(f).some((k) => !keys.includes(k))) return null;
  if (f.v !== 1 || typeof f.coin !== 'string' || !COIN.test(f.coin)) return null;
  if (f.side !== 'long' && f.side !== 'short') return null;
  if (f.state !== 'open' && f.state !== 'closed' && f.state !== 'liquidated') return null;
  if (typeof f.pct !== 'number' || !Number.isFinite(f.pct) || Math.abs(f.pct) > MOST_PCT) return null;
  if (f.basis !== 'margin' && f.basis !== 'size') return null;
  if (typeof f.afterFees !== 'boolean' || typeof f.practice !== 'boolean') return null;
  if (typeof f.day !== 'string' || !DAY.test(f.day)) return null;
  const ms = Date.parse(`${f.day}T00:00:00Z`);
  if (!Number.isFinite(ms) || dayOf(ms) !== f.day || ms > now + 86_400_000 || ms < Date.parse('2023-01-01T00:00:00Z')) return null;
  if (f.pnl !== null && (typeof f.pnl !== 'number' || !Number.isFinite(f.pnl) || Math.abs(f.pnl) > MOST_USD)) return null;
  if (f.via !== null && (typeof f.via !== 'string' || codeOf(f.via) !== f.via)) return null;
  return {
    v: 1,
    coin: f.coin,
    side: f.side,
    state: f.state,
    pct: rounded(f.pct),
    basis: f.basis,
    afterFees: f.afterFees,
    practice: f.practice,
    day: f.day,
    pnl: f.pnl === null ? null : Math.round(f.pnl * 10_000) / 10_000,
    via: f.via,
  };
}

/* -------------------------------------------------------------- words -- */

/** «Return · at the mark, after fees», as the card's caption says it. */
export function captionOf(f: LinkFacts, lang: Pick<CardLang, 't'> = ENGLISH): string {
  return captionWords({ practice: f.practice, basis: f.basis, open: f.state === 'open', afterFees: f.afterFees }, lang);
}

/**
 * The page's title — X writes it over the card's lower left, so it says the result in a few words: «BTC long +13.1% ·
 * RXN». At most 70 characters, as X's card shows it. A practice card says so first.
 */
export function titleOf(f: LinkFacts, { t }: Pick<CardLang, 't'> = ENGLISH): string {
  return t('link.title', { practice: f.practice ? 'yes' : 'no', symbol: symbolOf(f.coin), side: f.side, liquidated: f.state === 'liquidated' ? 'yes' : 'no', pct: pctWord(f.pct, '-') }).slice(0, 70);
}

/** The page's description: what the percent is of, where it came from, the day — and the dollars only when shown. */
export function descriptionOf(f: LinkFacts, lang: CardLang = ENGLISH): string {
  const dex = dexOf(f.coin);
  const { t } = lang;
  const where = t('link.where', { kind: f.practice ? 'practice' : dex ? 'dex' : 'hyperliquid', dex: dex ?? '' });
  const money = f.pnl !== null ? ` ${usdWord(f.pnl, '-')}.` : '';
  // The caption's first « · » as a comma: «Return, at the mark, after fees».
  return t('link.description', { caption: captionOf(f, lang).replace(' · ', ', '), money, where, day: dayWord(Date.parse(`${f.day}T00:00:00Z`), lang), tagline: t('card.tagline') });
}

/** The card's words for a reader who cannot see it. */
export function altOf(f: LinkFacts, { t }: Pick<CardLang, 't'> = ENGLISH): string {
  return t('link.alt', { practice: f.practice ? 'yes' : 'no', symbol: symbolOf(f.coin), side: f.side, state: f.state, pct: pctWord(f.pct, '-'), basis: f.basis, money: f.pnl !== null ? `, ${usdWord(f.pnl, '-')}` : '', fees: f.afterFees ? 'after' : 'before' });
}

/* --------------------------------------------------------------- links -- */

const ID = /^[A-Za-z0-9_-]{16}$/;

/** 96 random bits as 16 letters of base64url: a link no one guesses and no one lists. */
export function newId(random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  return base64url(random(12));
}

/** The key that takes a link back: 256 random bits, held only by the browser that made the link. */
export function newKey(random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  return base64url(random(32));
}

export const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);
export const isKey = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The link a post carries: rxn.gg/s/<id>, on the site that made it. */
export const linkOf = (id: string, site = SITE_URL): string => `${site.replace(/\/+$/, '')}${SHARE_PATH}/${id}`;

/** The picture of a link, at its own address beside the page: what `og:image` names. */
export const imagePathOf = (id: string, type: LinkImage): string => `${SHARE_PATH}/${id}/card.${type === 'image/png' ? 'png' : 'jpg'}`;

/**
 * The page's way into the terminal: the card's market, the card's `ref` mark and, from a partner's card, their
 * code (`via`, kept by the page as a partner's link leaves it).
 */
export function tradeHrefOf(f: LinkFacts): string {
  const q = new URLSearchParams({ market: f.coin, ref: f.practice ? SHARE_REF.practice : SHARE_REF.live });
  if (f.via) q.set('via', f.via);
  return `/trade?${q.toString().replace(/%3A/gi, ':')}`;
}

/* ------------------------------------------------------------- picture -- */

/**
 * What a picture is, from its first bytes: a PNG or a JPEG and its size in pixels; null for anything else. The store
 * takes a card's picture only — the exact size of the wide card — so a link can never carry another picture's shape.
 */
export function imageOf(bytes: Uint8Array): Readonly<{ type: LinkImage; width: number; height: number }> | null {
  const at = (i: number) => bytes[i] ?? 0;
  const u16 = (i: number) => (at(i) << 8) | at(i + 1);
  const u32 = (i: number) => ((at(i) << 24) | (at(i + 1) << 16) | (at(i + 2) << 8) | at(i + 3)) >>> 0;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length > 24 && png.every((b, i) => at(i) === b)) {
    // The first chunk is IHDR: its width and height.
    if (String.fromCharCode(at(12), at(13), at(14), at(15)) !== 'IHDR') return null;
    return { type: 'image/png', width: u32(16), height: u32(20) };
  }
  if (at(0) === 0xff && at(1) === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (at(i) !== 0xff) return null;
      const marker = at(i + 1);
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      // A start of frame — baseline, extended or progressive — says the size.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { type: 'image/jpeg', width: u16(i + 7), height: u16(i + 5) };
      if (marker === 0xd9 || marker === 0xda) return null;
      i += 2 + u16(i + 2);
    }
  }
  return null;
}

/** Whether a picture is a link's card: a PNG or a JPEG of the wide card's very size. */
export function isCardImage(bytes: Uint8Array): LinkImage | null {
  const img = imageOf(bytes);
  return img && img.width === LINK_SIZE.width && img.height === LINK_SIZE.height ? img.type : null;
}
