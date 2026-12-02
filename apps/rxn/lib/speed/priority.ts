import { create } from 'zustand';
import { PRIORITY_STEPS_BPS, priorityFor, priorityOfBps, unreadFees, type PriorityMode, type PrioritySpend, type PriorityVerdict } from '../../engine/priority.ts';
import { priorityHold, type AccountRead, type PriorityHold } from '../../engine/priority-hold.ts';

/**
 * Priority on the Scalp desk (`RXN_PRIORITY`): the rate the person chose, and what the desk's switch needs to say
 * its whole price before an order goes — the account's HYPE that may pay it, HYPE's price, and what the ticket's order is
 * worth now. The switch draws it (`components/scalp/Priority.tsx`); the trading code fills in what only it knows and
 * reads the choice back as an order goes (`lib/trading/priority-feed.ts`). The price itself is the engine's
 * (`engine/priority.ts`): the same verdict the desk shows decides whether a priority rides.
 *
 * The choice is for the visit: a page loaded again starts with priority off — a fee is never taken by a switch the person
 * did not set this time. It rides only while the switch is on screen (`shown`): turned on and then out of sight, it
 * waits. What was read — the balance, the stake, the mode — is one owner's: another wallet connected forgets it at once,
 * and until that wallet's own is read no order carries a priority. The fee of every order that went with a priority is
 * taken off the balance read from the moment the order leaves until a read made after it holds it (`spent`): two orders
 * a moment apart never count their cover twice. The fee is written down (`last`) only once Hyperliquid took it — the
 * order went with its priority, stands and filled (`engine/priority.ts`, `priorityTaken`); an order stopped before it
 * left, refused, sent again without its priority or that filled nothing writes no fee, and its cover is given back. When
 * Hyperliquid refuses a priority — the engine has sent the same order again without it — the switch says so in one line
 * and stays off until the balance is read again (`declined`). Whether the whole account is quiet enough for a priority is
 * read from Hyperliquid (`reads`, the last two, `engine/priority-hold.ts`): while it is not seen quiet — or not read —
 * an order goes without one. Not trading code: the trading code calls in, and nothing here reaches it. Relative imports only.
 */

/** What was read of the account that may pay: its staking balance and its mode, all of one owner. */
export type Stake = Readonly<{ undelegated: number; delegated: number; mode: Exclude<PriorityMode, null> }>;

/**
 * The fee of an order that carries a priority, counted as it leaves: the order that went, whatever its size. As the last
 * order's (`last`) — Hyperliquid took it; or `dropped`, it went without one after all: Hyperliquid refused it
 * («REFUSED»), or an action that takes it off was on its way («ACTION»). `px` — the order's price its fee was counted at
 * as it left: a fill Hyperliquid names only by its size is priced at it.
 */
export type Rode = Readonly<{ owner: string; bps: number; usd: number; hype: number; at: number; px?: number | null; dropped?: 'REFUSED' | 'ACTION' }>;

type State = {
  /** The rate chosen, basis points; 0 — off. */
  bps: number;
  /** How many switches are on screen: a priority rides only where the person can see its price. */
  shown: number;
  /** The connected wallet that trades, lowercase; null — none. */
  owner: string | null;
  /** The account's staking balance that is not delegated, HYPE; null — not read for this owner (yet, or no account). */
  undelegated: number | null;
  /** Its HYPE delegated to validators; null — not read for this owner. */
  delegated: number | null;
  /** Its mode on Hyperliquid; null — not read for this owner. */
  mode: PriorityMode;
  /** HYPE's spot price, dollars; null — not known. */
  hypePx: number | null;
  /** What the ticket's order is worth now, dollars; null — the ticket has no size, or sizes by risk. */
  ticketUsd: number | null;
  /** The last order that carried a priority, and its fee. */
  last: Rode | null;
  /** When the stake now held was asked for; null — not read for this owner. */
  readAt: number | null;
  /** The fees of orders that went with a priority, until a read made after them holds them. */
  spent: readonly PrioritySpend[];
  /** When Hyperliquid last refused this owner's priority; null — not since the balance was read. */
  declined: number | null;
  /** The last two reads of the whole account, newest first, all of this owner: what says whether it is quiet. */
  reads: readonly AccountRead[];
  choose: (bps: number) => void;
  show: () => () => void;
  feed: (patch: Partial<Pick<State, 'owner' | 'hypePx' | 'ticketUsd'>>) => void;
  /** What was read for `owner`, asked for at `readAt`: kept only while that owner is still the one connected. */
  staked: (owner: string, stake: Stake, readAt: number) => void;
  /** The account's mode may have changed: until it is read again, no priority rides. */
  unmode: () => void;
  /** A read of the whole account of `owner`: kept only while that owner is still the one connected, the newest two. */
  seen: (owner: string, read: AccountRead) => void;
  /** An order of `ride.owner` leaves with this priority: its fee is counted against the balance while it is out — not written down. */
  going: (ride: Rode) => void;
  /** Hyperliquid took that order's priority: its fee is written down, and counted until a read holds it. */
  taken: (ride: Rode) => void;
  /** That order charged no fee — stopped, refused, or filled nothing: its fee is given back, and nothing is written down. */
  released: (ride: Rode) => void;
  /** That order went without its priority after all: no fee was taken for it, and the desk says why. */
  dropped: (ride: Rode, why: 'REFUSED' | 'ACTION') => void;
};

const NOT_READ = { undelegated: null, delegated: null, mode: null, readAt: null, spent: [], declined: null, reads: [] } as const;

export const usePriority = create<State>((set, get) => ({
  bps: 0,
  shown: 0,
  owner: null,
  ...NOT_READ,
  hypePx: null,
  ticketUsd: null,
  last: null,
  choose: (bps) => set({ bps: priorityOfBps(bps) > 0 ? bps : 0 }),
  show: () => {
    set({ shown: get().shown + 1 });
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      set({ shown: Math.max(0, get().shown - 1) });
    };
  },
  feed: (patch) => {
    const now = get();
    const next = patch.owner === undefined ? patch : { ...patch, owner: patch.owner?.toLowerCase() ?? null };
    if ((Object.keys(next) as (keyof typeof next)[]).every((key) => now[key] === next[key])) return;
    /* Another account — or none — takes the last one's balance, stake and mode with it: the next one's are read, never assumed. */
    set(next.owner !== undefined && next.owner !== now.owner ? { ...next, ...NOT_READ, last: null } : next);
  },
  staked: (owner, stake, readAt) => {
    const now = get();
    if (now.owner !== owner.toLowerCase()) return;
    /* A read asked for before the last one lands late: the newer one stands. */
    if (now.readAt !== null && readAt < now.readAt) return;
    set({
      undelegated: stake.undelegated,
      delegated: stake.delegated,
      mode: stake.mode,
      readAt,
      /* The fees this read surely holds are its own now. */
      spent: now.spent.filter((spend) => unreadFees([spend], readAt) > 0),
      /* A refusal stands until a balance asked for after it. */
      declined: now.declined !== null && readAt <= now.declined ? now.declined : null,
    });
  },
  unmode: () => set({ mode: null }),
  seen: (owner, read) => {
    const now = get();
    if (now.owner !== owner.toLowerCase()) return;
    /* A read asked for before the newest one kept lands late: the newer one stands. */
    if (now.reads[0] && read.askedAt <= now.reads[0].askedAt) return;
    set({ reads: [read, ...now.reads.slice(0, 1)] });
  },
  going: (ride) => {
    const now = get();
    if (now.owner !== ride.owner.toLowerCase()) return;
    set({ spent: [...now.spent, { hype: ride.hype, at: ride.at }] });
  },
  taken: (ride) => {
    const now = get();
    if (now.owner !== ride.owner.toLowerCase()) return;
    set({ last: ride });
  },
  released: (ride) => {
    const now = get();
    if (now.owner !== ride.owner.toLowerCase()) return;
    set({ spent: now.spent.filter((spend) => spend.at !== ride.at) });
  },
  dropped: (ride, why) => {
    const now = get();
    if (now.owner !== ride.owner.toLowerCase()) return;
    set({
      spent: now.spent.filter((spend) => spend.at !== ride.at),
      last: { ...ride, dropped: why },
      ...(why === 'REFUSED' ? { declined: Math.max(ride.at, now.declined ?? ride.at) } : {}),
    });
  },
}));

type Read = Pick<State, 'bps' | 'undelegated' | 'delegated' | 'mode' | 'hypePx'> & Partial<Pick<State, 'readAt' | 'spent' | 'reads'>>;

/** Whether the whole account is seen quiet now, by the last two reads kept (`engine/priority-hold.ts`); none kept — not known. */
export function holdNow(state: Partial<Pick<State, 'reads'>>, now: number = Date.now()): PriorityHold {
  const reads = state.reads ?? [];
  return priorityHold({ now, last: reads[0] ?? null, before: reads[1] ?? null });
}

/**
 * The verdict on a priority for an order worth `notionalUsd`, at the rate chosen and the stake, mode and price last read —
 * less the fees of orders gone since that read — on the account as last read whole (`now` — this machine's clock).
 */
export function priorityVerdict(state: Read, notionalUsd: number | null, now: number = Date.now()): PriorityVerdict {
  return priorityFor({ p: priorityOfBps(state.bps), notionalUsd, hypePx: state.hypePx, undelegated: state.undelegated, delegated: state.delegated, mode: state.mode, pendingHype: unreadFees(state.spent ?? [], state.readAt ?? null), hold: holdNow(state, now) });
}

/**
 * The priority an order of `owner` worth `notionalUsd` goes with now, in Hyperliquid's units; 0 — none: the switch is off
 * or out of sight, what was read is another account's or nobody's, Hyperliquid refused it since the last read, or the
 * engine's verdict says no — the account not seen quiet among its reasons.
 */
export function priorityNow(notionalUsd: number | null, owner: string | null, state: Read & Pick<State, 'shown' | 'owner'> & Partial<Pick<State, 'declined'>> = usePriority.getState(), now: number = Date.now()): number {
  if (state.shown < 1 || owner === null || state.owner !== owner.toLowerCase() || (state.declined ?? null) !== null) return 0;
  const verdict = priorityVerdict(state, notionalUsd, now);
  return verdict.ok ? verdict.p : 0;
}

/** Why the desk's switch cannot be used at all — or null when it can — in the order a person would fix it. */
export type PriorityBlock = 'practice' | 'wallet' | 'reading' | 'refused' | 'mode' | 'stake';

/**
 * Why the switch is off for this account, read from the engine's own verdict (`priorityFor`) on a rate as if one were
 * chosen — never a second list of checks: Demo and no wallet are the page's; what was not read, the account's mode and
 * the stake are the engine's words, in the engine's order; a refusal since the last read stands after «not read». An
 * account not seen quiet, a balance short of one order's fee or a ticket with no size is not a block: the rates stay to
 * choose, and the line says it of the order (`PriorityVerdict`).
 */
export function priorityBlock(state: Pick<State, 'owner' | 'undelegated' | 'delegated' | 'mode' | 'hypePx'> & Partial<Pick<State, 'readAt' | 'spent' | 'declined'>>, practice: boolean): PriorityBlock | null {
  if (practice) return 'practice';
  if (!state.owner) return 'wallet';
  const why = priorityFor({ p: priorityOfBps(PRIORITY_STEPS_BPS[0]), notionalUsd: null, hypePx: state.hypePx, undelegated: state.undelegated, delegated: state.delegated, mode: state.mode, pendingHype: unreadFees(state.spent ?? [], state.readAt ?? null), hold: null });
  if (!why.ok && why.why === 'UNREAD') return 'reading';
  if ((state.declined ?? null) !== null) return 'refused';
  return why.ok ? null : why.why === 'MODE' ? 'mode' : why.why === 'STAKE' ? 'stake' : null;
}
