/**
 * What a perp hedge on an event's page is sized against — never a bet that is not there:
 *
 * - **held** — the person's own shares on this outcome: Hyperliquid's (`held.ts`, read from the address known here) or,
 *   where the person signed in on Predictions, AGG's account; the larger side if both are held.
 * - **ticket** — no shares yet, and buying is open here: the hedge for a stake the person types, on the ticket's side.
 * - nothing — in Demo (practice money: the perp would be real), in a build that does not trade perps (its ticket cannot
 *   open one), for an AGG event while AGG is not live (`appMode` other than `live`: its Paper trading moves no real money),
 *   wherever there is neither shares nor an open buy — and unless the person's account was read and holds no position in
 *   the hedge's perp (`perpHeld`): an order on a perp already held joins that position, in its margin mode and at its
 *   leverage (a cross long is cut down, not hedged beside), so the card's «most the perp can lose» would not hold.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { parseAccount } from '../../../engine/info.ts';

export type AggMode = 'live' | 'paper' | 'unknown';

/** AGG's mode from its `status` answer: `live` or `paper` as it says; anything else, or no field, is `unknown`. */
export function aggModeOf(status: unknown): AggMode {
  const mode = status && typeof status === 'object' ? (status as { appMode?: unknown }).appMode : undefined;
  return mode === 'live' || mode === 'paper' ? mode : 'unknown';
}

/** Shares the person holds on one side of the outcome on screen. */
export type HeldSide = Readonly<{ side: 0 | 1; shares: number }>;

export type HedgeBasis = Readonly<{ kind: 'held'; side: 0 | 1; shares: number }> | Readonly<{ kind: 'ticket'; side: 0 | 1 }>;

/** The person's position in the hedge's perp: `none` — read, and none; `held` — one is open; `unknown` — not read. */
export type PerpHeld = 'none' | 'held' | 'unknown';

/**
 * Whether the account (`clearinghouseState` of the perp's dex) holds `coin`: any size, long or short, cross or isolated.
 * An answer that is not an account — no address, a failed read — is `unknown`.
 */
export function perpHeld(body: unknown, coin: string): PerpHeld {
  const account = parseAccount(body);
  if (!account) return 'unknown';
  return account.positions.some((p) => p.coin === coin && p.size !== 0) ? 'held' : 'none';
}

export function hedgeBasis(input: Readonly<{
  /** Whether the event is read through AGG. */
  agg: boolean;
  aggMode: AggMode;
  /** AGG's `status.trading`: buying open through RXN. */
  aggTrading: boolean;
  /** The tab in Demo. */
  practice: boolean;
  /** The build trades perps: the terminal's ticket can open the hedge. */
  perpsTrade: boolean;
  /** The build buys Hyperliquid's outcomes (`RXN_PREDICTIONS=trade`). */
  hipBuys: boolean;
  held: readonly HeldSide[];
  /** The side the ticket stands on. */
  side: 0 | 1;
  /** The person's position in the hedge's perp (`perpHeld`): only `none` lets the card promise its worst case. */
  perp: PerpHeld;
}>): HedgeBasis | null {
  if (!input.perpsTrade || input.practice || input.perp !== 'none') return null;
  if (input.agg && input.aggMode !== 'live') return null;
  const held = input.held.filter((h) => Number.isFinite(h.shares) && h.shares > 0).sort((a, b) => b.shares - a.shares)[0];
  if (held) return { kind: 'held', side: held.side, shares: held.shares };
  const buys = input.agg ? input.aggTrading : input.hipBuys;
  return buys ? { kind: 'ticket', side: input.side } : null;
}

/** Hyperliquid's shares of the outcome on screen: the rows `held.ts` names whose coin is its Yes or its No. */
export function heldOnHip(rows: readonly Readonly<{ coin: string; shares: number }>[] | null, market: Readonly<{ yes: { coin: string }; no: { coin: string } }>): readonly HeldSide[] {
  if (!rows) return [];
  return rows.flatMap((r): HeldSide[] => (r.coin === market.yes.coin ? [{ side: 0 as const, shares: r.shares }] : r.coin === market.no.coin ? [{ side: 1 as const, shares: r.shares }] : []));
}

const plain = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * AGG's shares of a lone outcome on screen: the account's rows (`parseAgg`) whose question is the event's title and whose
 * outcome is named as its Yes or its No. A question of several outcomes is not matched by name: its rows name the question
 * and the account does not say which of its markets — no hedge is sized on a guess.
 */
export function heldOnAgg(rows: readonly Readonly<{ question: string; outcome: string; shares: number }>[], event: Readonly<{ kind: 'binary' | 'multi'; title: string }>, market: Readonly<{ yes: { label: string }; no: { label: string } }>): readonly HeldSide[] {
  if (event.kind !== 'binary') return [];
  const title = plain(event.title);
  return rows.flatMap((r): HeldSide[] => {
    if (plain(r.question) !== title) return [];
    const name = plain(r.outcome);
    return name === plain(market.yes.label) ? [{ side: 0 as const, shares: r.shares }] : name === plain(market.no.label) ? [{ side: 1 as const, shares: r.shares }] : [];
  });
}
