import { useEffect, useState } from 'react';
import { hlFetch } from '../market/info.ts';
import { HL, OUTCOME_BUY_FEE } from '../network.ts';
import { onAggAccountAgain } from './agg-again.ts';
import { readHeld, type HeldView } from './held.ts';
import { readAggHeld, type AggAccount, type AggSession } from './held-agg.ts';
import { BACK_PAGES, mergeFills, readSettledFills, settledViews, type HeldName, type SettledView } from './held-settled.ts';

/**
 * What an address holds on outcome markets, named and valued (`held.ts`): read on mount and every half minute while the
 * page is in sight. Hyperliquid's public reads only — the address is the one on screen, never a wallet asked for.
 *
 * One read at a time: a read still out (the page's reader keeps the venue's lists for their turn on a busy page) is never
 * joined by another. A read that fails is asked again in seconds, a few times; past them the page says so (`failed`)
 * and names the shares as it can, never a bar that waits forever.
 */

const EVERY_MS = 30_000;
const RETRY_MS = 4_000;
const RETRIES = 3;

async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

export type Held = Readonly<{
  /** The shares held: null until a read answered (or with no address), an empty list when there are none. */
  rows: readonly HeldView[] | null;
  /** The reads failed, again and again: no names are coming for now. */
  failed: boolean;
}>;

/** Asked to read again now (after a cash out), whoever holds a read. */
const again = new Set<() => void>();
export function heldAgain(): void {
  for (const read of again) read();
}

export function useHeld(address: string | null): Held {
  const [held, setHeld] = useState<Held>({ rows: null, failed: false });
  useEffect(() => {
    setHeld({ rows: null, failed: false });
    if (!address) return;
    let gone = false;
    let out = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const read = (tries = 0) => {
      if (gone || out || document.visibilityState === 'hidden') return;
      out = true;
      void readHeld(address, info, OUTCOME_BUY_FEE)
        .then((rows) => {
          if (gone) return;
          if (!rows) throw new Error('shape');
          setHeld({ rows, failed: false });
        })
        .catch(() => {
          if (gone) return;
          if (tries < RETRIES) retry = setTimeout(() => read(tries + 1), RETRY_MS);
          else setHeld((now) => (now.rows ? now : { rows: null, failed: true }));
        })
        .finally(() => {
          out = false;
        });
    };
    read();
    const id = setInterval(() => read(), EVERY_MS);
    const now = () => read();
    again.add(now);
    return () => {
      gone = true;
      again.delete(now);
      clearInterval(id);
      if (retry) clearTimeout(retry);
    };
  }, [address]);
  return held;
}

export type AggHeldRead = Readonly<{
  /** The AGG account read: null until it answers, or where this browser holds no session of this address's. */
  account: (AggAccount & Readonly<{ session: AggSession }>) | null;
  /** Whether the first read answered (with an account or with none). */
  read: boolean;
}>;

/**
 * The AGG positions of the address on screen (`held-agg.ts`), when its wallet is signed in on Predictions here: read on
 * mount, every half minute in sight, when asked again (`heldAgain`), and when a trade through AGG ended anywhere on the
 * page (`agg-again.ts`). Nothing is asked without an address.
 */
export function useAggHeld(address: string | null): AggHeldRead {
  const [state, setState] = useState<AggHeldRead>({ account: null, read: false });
  useEffect(() => {
    setState({ account: null, read: false });
    if (!address) return;
    let gone = false;
    let out = false;
    const read = () => {
      if (gone || out || document.visibilityState === 'hidden') return;
      out = true;
      void readAggHeld(address)
        .then((account) => !gone && setState({ account, read: true }))
        .finally(() => {
          out = false;
        });
    };
    read();
    const id = setInterval(read, EVERY_MS);
    again.add(read);
    const traded = onAggAccountAgain(read);
    return () => {
      gone = true;
      again.delete(read);
      traded();
      clearInterval(id);
    };
  }, [address]);
  return state;
}

/* ------------------------------------------------------------- what ended */

const NAMES_KEY = 'rxn.predictions.heldNames';
const NAMES_MOST = 200;

/** The names this device last showed for held sides: a settled outcome may be gone from the venue's list. */
export function keptNames(): Readonly<Record<string, HeldName>> {
  try {
    const raw = JSON.parse(localStorage.getItem(NAMES_KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, HeldName>) : {};
  } catch {
    return {};
  }
}

/** Kept: the names of the sides on screen, the newest last; the oldest go past a couple of hundred. */
export function keepNames(rows: readonly Pick<HeldView, 'coin' | 'title' | 'sideLabel' | 'eventId'>[]): void {
  const named = rows.filter((r) => r.eventId !== null);
  if (named.length === 0) return;
  try {
    const kept = { ...keptNames() };
    for (const r of named) {
      delete kept[r.coin];
      kept[r.coin] = { title: r.title, side: r.sideLabel, eventId: r.eventId };
    }
    const keys = Object.keys(kept);
    for (const key of keys.slice(0, Math.max(0, keys.length - NAMES_MOST))) delete kept[key];
    localStorage.setItem(NAMES_KEY, JSON.stringify(kept));
  } catch {
    /* A browser that keeps nothing names a settled side by its number. */
  }
}

/**
 * The sides that settled while the address held them (`held-settled.ts`), off its fills: read once for the address —
 * with the fills before Hyperliquid's window where a side's buys are not in it, those pages once — and when asked again
 * (the window alone, kept with what was read before); `heldCoins` — the sides still held, never «ended». Null until
 * read; empty when the read fails.
 */
export function useSettled(address: string | null, heldCoins: ReadonlySet<string> | null): readonly SettledView[] | null {
  const [fills, setFills] = useState<readonly unknown[] | null>(null);
  useEffect(() => {
    setFills(null);
    if (!address) return;
    let gone = false;
    let kept: readonly unknown[] = [];
    let back = true;
    const read = () =>
      void readSettledFills(address, info, back ? BACK_PAGES : 0).then(
        (rows) => {
          if (gone) return;
          back = false;
          kept = mergeFills(kept, rows);
          setFills(kept);
        },
        () => !gone && setFills((now) => now ?? []),
      );
    read();
    again.add(read);
    return () => {
      gone = true;
      again.delete(read);
    };
  }, [address]);
  if (fills === null || heldCoins === null) return null;
  return settledViews(fills, heldCoins, keptNames());
}
