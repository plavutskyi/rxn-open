/**
 * The outcome shares a person holds (HIP-4), named and valued as the Predictions tab names and prices them: the event's
 * own title and the side's own name from the same reading (`outcomeMeta` with its templates filled — never
 * «template:sportsContestWinner»), what the shares would bring at the best bid now, what they cost (Hyperliquid's own
 * `entryNtl`, the fills' price), the profit or loss between, and the way back to the event, where they are sold.
 *
 * `parseHeld` and `heldViews` are pure; `readHeld` reads Hyperliquid's public info for an address — no wallet, no key,
 * nothing signed.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { heldSaleRate, heldWorth } from '../../engine/outcome-position.ts';
import { eventsOf, marketByCoin, parseOutcomeMeta, sideOfCoin, templatesOf, type PredictionEvent } from './hip4.ts';

/** A side's shares in spot: `+N` there, `#N` on its book; `free` — those not resting in an order (all of them where unread). */
export type HeldShare = Readonly<{ coin: string; shares: number; cost: number | null; free?: number }>;

/** A level of a side's bids, as the cash out walks them. */
export type HeldLevel = Readonly<{ price: number; size: number }>;

export type HeldView = Readonly<{
  coin: string;
  /** The event's id as the tab opens it (`?event=`): «o35893», a question's own id. */
  eventId: string | null;
  /** The market's index in the event, and the side held: what the ticket opens on. */
  leg: number;
  side: 0 | 1;
  title: string;
  /** The side held, named as on the event's page («LAL»); a question's outcome before it («No change — Yes»). */
  sideLabel: string;
  shares: number;
  cost: number | null;
  /** The best bid now, a share; null when no one bids. */
  bid: number | null;
  /** What the shares bring sold at the best bid now, less the sale's fees (the engine's `heldWorth`); null without a bid. */
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
  /** The outcome's number (`#358930` → 35893); null for a coin of another shape. */
  outcome: number | null;
  /** Shares not resting in an order: what a cash out may sell. */
  free: number;
  /** What a share cost on average; null where the cost is unknown. */
  average: number | null;
  /** The event's fee scale, as the ticket prices a sale with it; null where the list names none or the event is gone. */
  feeScale: number | null;
  /** The quote token («USDC»). */
  quote: string;
  /** The side's bids as last read, best first (what a part of the shares would fetch); empty with no bid. */
  bids: readonly HeldLevel[];
}>;

/** `spotClearinghouseState`'s outcome shares; null for any other shape. */
export function parseHeld(body: unknown): readonly HeldShare[] | null {
  const balances = (body as { balances?: unknown } | null)?.balances;
  if (!Array.isArray(balances)) return null;
  const out: HeldShare[] = [];
  for (const raw of balances) {
    const b = raw as { coin?: unknown; total?: unknown; hold?: unknown; entryNtl?: unknown } | null;
    const m = typeof b?.coin === 'string' ? /^\+(\d{1,15})$/.exec(b.coin) : null;
    const shares = Number(b?.total);
    if (!m || !(shares > 0)) continue;
    const cost = Number(b?.entryNtl);
    const hold = Number(b?.hold);
    out.push({ coin: `#${m[1]}`, shares, cost: Number.isFinite(cost) && cost > 0 ? cost : null, free: Number.isFinite(hold) && hold > 0 ? Math.max(0, shares - hold) : shares });
  }
  return out;
}

/**
 * Each share named from the events the tab reads and valued at its bid; a share whose outcome is gone keeps its coin.
 * `books` — each side's bids as read, for what a part of the shares would fetch; none where not given.
 * `buyFee` — the deployment's switch on RXN's outcome fee (`engine/outcome-fee.ts`): which rate a sale pays.
 */
export function heldViews(held: readonly HeldShare[], events: readonly PredictionEvent[], bids: Readonly<Record<string, number | null>>, books: Readonly<Record<string, readonly HeldLevel[]>> = {}, buyFee = false): readonly HeldView[] {
  return held.map((h) => {
    const found = marketByCoin(events, h.coin);
    const at = sideOfCoin(h.coin);
    const bid = bids[h.coin] ?? null;
    const number = /^#(\d{1,15})$/.exec(h.coin);
    /* A sale at the market takes Hyperliquid's fee for this event and RXN's on a sale: the worth is what is left. The
       portfolio does not know the account's builder approval; it counts RXN's fee, so the worth is never more than a sale brings. */
    const worth = heldWorth({ shares: h.shares, cost: h.cost, bid, saleRate: heldSaleRate(found?.market.feeScale ?? null, true, buyFee) });
    const side = found?.side ?? at?.side ?? 0;
    const sideName = found ? (side === 0 ? found.market.yes.label : found.market.no.label) : h.coin;
    return {
      coin: h.coin,
      eventId: found?.event.id ?? null,
      leg: found ? Math.max(0, found.event.markets.indexOf(found.market)) : 0,
      side,
      title: found?.event.title ?? h.coin,
      sideLabel: found && found.event.kind === 'multi' ? `${found.market.label} — ${sideName}` : sideName,
      shares: h.shares,
      cost: h.cost,
      bid,
      value: worth.value,
      pnl: worth.pnl,
      pnlPct: worth.pnlPct,
      outcome: number ? Math.floor(Number(number[1]) / 10) : null,
      free: Math.min(h.shares, h.free ?? h.shares),
      average: h.cost !== null && h.shares > 0 ? h.cost / h.shares : null,
      feeScale: found?.market.feeScale ?? null,
      quote: found?.market.quote ?? 'USDC',
      bids: books[h.coin] ?? (bid !== null ? [{ price: bid, size: h.shares }] : []),
    };
  });
}

/** A side's bids off `l2Book`, best first: the levels that parse, at most `depth` of them. */
export function bidsOf(book: unknown, depth = 20): readonly HeldLevel[] {
  const levels = (book as { levels?: unknown } | null)?.levels;
  const bids = Array.isArray(levels) && Array.isArray(levels[0]) ? (levels[0] as unknown[]) : [];
  const out: HeldLevel[] = [];
  for (const raw of bids) {
    const l = raw as { px?: unknown; sz?: unknown } | null;
    const price = Number(l?.px);
    const size = Number(l?.sz);
    if (Number.isFinite(price) && price > 0 && price < 1 && Number.isFinite(size) && size > 0) out.push({ price, size });
    if (out.length >= depth) break;
  }
  return out;
}

/**
 * The link to the held side on the tab: its event, and the side's own coin (`coin`), so the event opens on that outcome
 * and that side — the one whose shares are held, with its «You hold» and «Sell all» — never on the event's first side.
 * English path: the page writes it in its own language (`useHref`).
 */
export const HELD_COIN_PARAM = 'coin';
export const eventHref = (view: Pick<HeldView, 'eventId' | 'coin'>, base = '/trade'): string | null =>
  view.eventId ? `${base}?tab=predictions&event=${encodeURIComponent(view.eventId)}&${HELD_COIN_PARAM}=${encodeURIComponent(view.coin)}` : null;

/** Of an event, the outcome and side whose coin is `coin` — Yes or No, a lone outcome or a question's; null when not there. */
export function heldLeg(event: Pick<PredictionEvent, 'markets'>, coin: string): Readonly<{ leg: number; side: 0 | 1 }> | null {
  for (let leg = 0; leg < event.markets.length; leg += 1) {
    const m = event.markets[leg]!;
    if (m.yes.coin === coin) return { leg, side: 0 };
    if (m.no.coin === coin) return { leg, side: 1 };
  }
  return null;
}

type Info = (body: unknown) => Promise<unknown>;

/** What an address holds on outcome markets, named and valued: Hyperliquid's public reads only; `buyFee` as `heldViews` takes it. */
export async function readHeld(address: string, info: Info, buyFee = false): Promise<readonly HeldView[] | null> {
  const held = parseHeld(await info({ type: 'spotClearinghouseState', user: address }));
  if (!held) return null;
  if (held.length === 0) return [];
  const [metaBody, templatesBody] = await Promise.all([info({ type: 'outcomeMeta' }), info({ type: 'outcomeTemplates' }).catch(() => null)]);
  const meta = parseOutcomeMeta(metaBody);
  /* Unread names are a read that failed — asked again — never rows named by their coins. */
  if (!meta) throw new Error('outcomeMeta');
  const events = eventsOf(meta, new Map(), {}, templatesBody ? templatesOf(templatesBody) : new Map());
  const bids: Record<string, number | null> = {};
  const books: Record<string, readonly HeldLevel[]> = {};
  await Promise.all(
    held.map(async (h) => {
      const book = (await info({ type: 'l2Book', coin: h.coin }).catch(() => null)) as { levels?: [readonly { px?: string }[], unknown] } | null;
      const px = Number(book?.levels?.[0]?.[0]?.px);
      bids[h.coin] = Number.isFinite(px) && px > 0 ? px : null;
      books[h.coin] = bidsOf(book);
    }),
  );
  return heldViews(held, events, bids, books, buyFee);
}
