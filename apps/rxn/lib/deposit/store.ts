import { create } from 'zustand';
import { APP_FIRST_ASSET, inAndroidApp } from '../app-shell.ts';
import { WAYS, WITHDRAW_WAYS, type DepositWay, type WithdrawWay } from '../deposits.ts';

/**
 * The deposit window: open or not, and which way in is on screen. Opened from the ticket's first step (an account that
 * holds nothing yet) and from the account's menu; the path the person last used is the one it opens on. In RXN for
 * Android (`lib/app-shell.ts`) a first opening is Crypto with SOL picked — the Solana wallet on the phone funds
 * the account through Unit; the person's own choice wins after that.
 */

type State = {
  open: boolean;
  /**
   * The window opens on its one card (`components/trading/QuickDeposit.tsx`): money on Hyperliquid picked up, or
   * one move from the wallet — the ways in folded under «Other ways». False when a way was asked for by name
   * (`show(path)`): that way, open.
   */
  quick: boolean;
  path: DepositWay | null;
  /** The Unit asset a person picked — kept when the window closes, so a reopened window shows the same address. */
  asset: string | null;
  /**
   * The ways this account can use: the build's (`WAYS`) — or, for an account opened with a Solana wallet, the ones that
   * need no EVM wallet (`SOLANA_WAYS`, set by the Seeker's sign-in while such an account is connected).
   */
  ways: readonly DepositWay[];
  show(path?: DepositWay): void;
  hide(): void;
  pick(path: DepositWay): void;
  pickAsset(asset: string | null): void;
  /** Another kind of account connected: its ways, and a way on screen that is not among them is let go. */
  setWays(ways: readonly DepositWay[]): void;
};

const REMEMBERED = 'rxn.deposit.v1';

function remembered(ways: readonly DepositWay[]): DepositWay | null {
  try {
    const path = localStorage.getItem(REMEMBERED);
    return ways.find((p) => p === path) ?? null;
  } catch {
    return null;
  }
}

function remember(path: DepositWay): void {
  try {
    localStorage.setItem(REMEMBERED, path);
  } catch {
    /* Opens on the first path next time. */
  }
}

export const useDeposit = create<State>((set, get) => ({
  open: false,
  quick: true,
  path: null,
  asset: null,
  ways: WAYS,
  show(path) {
    const ways = get().ways;
    if (ways.length === 0) return;
    const app = inAndroidApp() && ways.includes('unit');
    const kept = get().path;
    set({
      open: true,
      quick: !(path && ways.includes(path)),
      path: path && ways.includes(path) ? path : ((kept && ways.includes(kept) ? kept : null) ?? remembered(ways) ?? (app ? 'unit' : ways[0]!)),
      asset: get().asset ?? (app ? APP_FIRST_ASSET : null),
    });
  },
  hide() {
    set({ open: false });
  },
  pick(path) {
    if (!get().ways.includes(path)) return;
    remember(path);
    set({ path });
  },
  pickAsset(asset) {
    set({ asset });
  },
  setWays(ways) {
    const path = get().path;
    set({ ways, ...(path && !ways.includes(path) ? { path: null, open: false } : {}) });
  },
}));

/**
 * The withdrawal window: open or not, and which way out is on screen — Relay's card first, the way the person
 * last used after that. Opened from the account's menu, beside «Deposit».
 */
type WithdrawState = {
  open: boolean;
  path: WithdrawWay | null;
  /** The wallet is asked to sign a withdrawal: the window stays open until it answers, so its outcome is seen. */
  signing: boolean;
  /**
   * The ways out this account can use: the build's (`WITHDRAW_WAYS`) — or, for an account opened with a Solana wallet,
   * SOL back to it first (`SOLANA_WITHDRAW_WAYS`, set by the Seeker's sign-in while such an account is connected).
   */
  ways: readonly WithdrawWay[];
  show(path?: WithdrawWay): void;
  hide(): void;
  pick(path: WithdrawWay): void;
  /** Another kind of account connected: its ways, and a way on screen that is not among them is let go. */
  setWays(ways: readonly WithdrawWay[]): void;
};

const REMEMBERED_OUT = 'rxn.withdraw.v1';

function rememberedOut(ways: readonly WithdrawWay[]): WithdrawWay | null {
  try {
    const path = localStorage.getItem(REMEMBERED_OUT);
    return ways.find((p) => p === path) ?? null;
  } catch {
    return null;
  }
}

export const useWithdraw = create<WithdrawState>((set, get) => ({
  open: false,
  path: null,
  signing: false,
  ways: WITHDRAW_WAYS,
  show(path) {
    const ways = get().ways;
    if (ways.length === 0) return;
    const kept = get().path;
    set({ open: true, path: path && ways.includes(path) ? path : ((kept && ways.includes(kept) ? kept : null) ?? rememberedOut(ways) ?? ways[0]!) });
  },
  hide() {
    if (get().signing) return;
    set({ open: false });
  },
  setWays(ways) {
    const path = get().path;
    /* While the wallet signs, the window stays as it is — its answer is still to be seen; the way is let go once it closes. */
    if (get().signing) return set({ ways });
    set({ ways, ...(path && !ways.includes(path) ? { path: null, open: false } : {}) });
  },
  pick(path) {
    if (!get().ways.includes(path) || get().signing) return;
    try {
      localStorage.setItem(REMEMBERED_OUT, path);
    } catch {
      /* Opens on Relay next time. */
    }
    set({ path });
  },
}));
