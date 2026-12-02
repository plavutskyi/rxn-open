/**
 * What a copy of a bot holds of its own on its market, from the venue's fills since its grid began — never from what its
 * orders' sizes say: Hyperliquid shrinks a resting reduce-only order when the position shrinks beneath it, with no fill,
 * and a size read as a fill would count coins twice.
 *
 * - **Its own orders**: every fill of them counts, signed — its lines, and its own closes. An order is its own by its id
 *   on the venue (`oids`), or by the id it was sent with (`prefix`): every order of a grid carries its grid's key in it,
 *   so the copy's fills are found from the venue alone — after a reload, or from another tab, with no list of ids kept.
 * - **A fill not its own against its side** — a close by hand, the Guard, a liquidation — takes from the copy's coins
 *   first: no fill says whose coins it closed, and leaving the copy's past its end is the loss its limit is there to stop.
 * - **A fill not its own on its side** — the person's own buy beside a long copy — is not the copy's.
 * - Never more than its market holds now, on its side (`held`): what is past that is not there to close.
 *
 * Then the copy's part of what its market holds (`copyPart`) and, after a close of it, what is left of it (`copyLeft`).
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

export type HeldFill = Readonly<{ side: "buy" | "sell"; size: number; orderId: number; time: number; cloid?: string | null }>;

const round = (v: number): number => Number(v.toFixed(10));

/** Whether a fill is of one of the copy's own orders: its id among the copy's, or its own id under the copy's prefix. */
const ownFill = (f: HeldFill, oids: ReadonlySet<number>, prefix: string | null): boolean =>
  oids.has(f.orderId) || (prefix !== null && typeof f.cloid === "string" && f.cloid.toLowerCase().startsWith(prefix));

/** The copy's own coins, signed: its orders' fills since `since`, less closes against its side, within `held`. */
export function copyHeld(
  fills: readonly HeldFill[],
  copy: Readonly<{ side: "long" | "short"; oids?: ReadonlySet<number>; prefix?: string | null; since: number; held: number }>,
): number {
  const way = copy.side === "long" ? 1 : -1;
  const oids = copy.oids ?? new Set<number>();
  const prefix = typeof copy.prefix === "string" && /^0x[0-9a-f]{2,32}$/.test(copy.prefix.toLowerCase()) ? copy.prefix.toLowerCase() : null;
  let own = 0;
  for (const f of [...fills].sort((a, b) => a.time - b.time)) {
    if (!(f.time >= copy.since) || !(f.size > 0) || !Number.isFinite(f.size)) continue;
    const signed = f.side === "buy" ? f.size : -f.size;
    if (ownFill(f, oids, prefix)) {
      own += way * signed;
    } else if (way * signed < 0) {
      /* Against its side and not its own: a close of the copy's coins first, never below none. */
      own = Math.max(0, own + way * signed);
    }
  }
  const room = Math.sign(copy.held) === way ? Math.abs(copy.held) : 0;
  return round(way * Math.min(Math.max(0, own), room));
}

/** The copy's part of what its market holds (`mine`) and the rest (`other`), signed; null — its own coins not known. */
export type CopyPart = Readonly<{ mine: number; other: number }>;

/**
 * The copy's part of what its market holds: its own coins, no more than the market holds and only on the same side —
 * and the rest, which is not the copy's to close. Own not known: null — nothing of it is taken for the copy's.
 */
export function copyPart(held: number, own: number | null): CopyPart | null {
  if (own === null || !Number.isFinite(own) || !Number.isFinite(held)) return null;
  const same = Math.sign(held) !== 0 && Math.sign(held) === Math.sign(own);
  const mine = same ? Math.sign(held) * Math.min(Math.abs(held), Math.abs(own)) : 0;
  return { mine: round(mine), other: round(held - mine) };
}

/**
 * After the copy's part was closed: what is left of it in what the market holds now — what is past the rest, on the
 * copy's side — and the rest as it stands. `now` not read: null for both.
 */
export function copyLeft(now: number | null, part: CopyPart): Readonly<{ left: number | null; other: number | null }> {
  if (now === null || !Number.isFinite(now)) return { left: null, other: null };
  const left = Math.sign(now) !== 0 && Math.sign(now) === Math.sign(part.mine) ? round(Math.sign(now) * Math.max(0, Math.abs(now) - Math.abs(part.other))) : 0;
  return { left, other: round(now - left) };
}
