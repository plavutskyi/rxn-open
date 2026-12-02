/**
 * The email wallet's provider as the page's own: one account, and Privy's own provider reached only through the closed
 * list (`gate.ts`). Whatever asks — the page's own code or any other script on it — gets the same answers:
 *
 * - **never** — refused at once (`4200`), and Privy is not asked;
 * - **confirm** — RXN's own window first (`hooks.askSign`); what moves money out, or hands the account to someone, also
 *   waits for the second step. A wallet that is not protected by one yet signs none of that: the person is told to
 *   protect it first (`hooks.protectFirst`), the ask is refused, and no second step is set up on the way — protecting
 *   the wallet is a step of its own, never a part of a withdrawal;
 * - **silent** — Privy signs; on a protected wallet RXN's own trading key after the second step's code; the card way's
 *   one authorization is spent.
 *
 * The ask is read once, the moment it comes (`snapshotOf`): RXN's window and Privy get the same frozen copy, so what the
 * person sees is what is signed — a field changed while the window stands, or a getter that answers twice, changes
 * nothing.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Ask, Own, Party, Shown } from './gate.ts';
import { snapshotOf, verdictOf } from './gate.ts';

/** EIP-1193 as the page uses it. */
export type Provider = Readonly<{
  request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown>;
  on?(event: string, listener: (...args: never[]) => void): void;
  removeListener?(event: string, listener: (...args: never[]) => void): void;
}>;

/** A refusal as a wallet says one: `4001` — the person said no; `4100` — not signed in; `4200` — this wallet does not do that. */
export const refusal = (code: number, message: string): Error => Object.assign(new Error(message), { code });

/** What the gate's answers need from the page. */
export type Hooks = Readonly<{
  /** What is the page's own right now: the key this browser keeps, RXN's fee, the card way's grant, the last real press, the second step. */
  own(): Promise<Own>;
  /** RXN's window: true only once the person confirmed what it shows. */
  askSign(shown: Shown): Promise<boolean>;
  /** Said to the person: protect the wallet first. Nothing is set up here. */
  protectFirst(): Promise<void>;
  /**
   * The second step's code, asked and checked — unless one passed a moment ago for the same party, or, for this browser's
   * own trading key pressed for a moment ago (`ownKey`), any code passed in this browser a moment ago; throws when it is
   * not passed. `shown` — what the code is for, said in its window.
   */
  secondStep(party: Party, ownKey?: boolean, shown?: Shown): Promise<void>;
  /** The card way's one authorization is spent. */
  dropPermit(): void;
  /**
   * What Privy is asked to sign now, or null once it answered: Privy may ask for a code of its own while it signs, and
   * its window says what that code is for.
   */
  signing?(shown: Shown | null): void;
}>;

/**
 * A transaction that names no network is signed by Privy's client for the network it is on: that network is written
 * into the copy, so the window shows it and Privy signs for it — the one Privy was on when it was read.
 */
async function withNetwork(ask: Ask, inner: Provider): Promise<Ask> {
  const tx = ask.params?.[0];
  if (!tx || typeof tx !== 'object' || Array.isArray(tx) || 'chainId' in tx) return ask;
  const chainId = await inner.request({ method: 'eth_chainId' });
  if (typeof chainId !== 'string') return ask;
  return Object.freeze({ method: ask.method, params: Object.freeze([Object.freeze({ ...(tx as Record<string, unknown>), chainId }), ...(ask.params ?? []).slice(1)]) });
}

/** The provider the page holds for the email wallet: `inner` is Privy's, asked only after the gate let the ask by. */
export function gatedProvider(address: string, inner: Provider, hooks: Hooks): Provider {
  return {
    async request(args) {
      // Read once, before anything is awaited: from here on only this copy is judged, shown and sent.
      const read = snapshotOf(args);
      if (!read) throw refusal(4200, 'Not a request this wallet reads.');
      if (read.method === 'eth_requestAccounts' || read.method === 'eth_accounts') return [address];
      const ask = read.method === 'eth_sendTransaction' ? await withNetwork(read, inner) : read;
      const own = await hooks.own();
      const verdict = verdictOf(ask, own);
      if (verdict.kind === 'never') throw refusal(4200, verdict.why);
      if (verdict.kind === 'confirm') {
        // Money out of an unprotected wallet: not shown to be confirmed, since it could not go — the wallet is protected first.
        if (verdict.shown.moves && !own.second) {
          await hooks.protectFirst();
          throw refusal(4001, 'Not protected.');
        }
        if (!(await hooks.askSign(verdict.shown))) throw refusal(4001, 'Declined.');
        // Whatever moves money out waits for the second step too: the person's inbox alone is never enough for it.
        if (verdict.shown.moves) await hooks.secondStep(verdict.party, false, verdict.shown);
      }
      if (verdict.kind === 'silent') {
        if (verdict.code) await hooks.secondStep(verdict.party, true, verdict.shown);
        if (verdict.permit) hooks.dropPermit();
      }
      if (ask.method === 'wallet_addEthereumChain') {
        const chainId = (ask.params?.[0] as { chainId?: unknown } | undefined)?.chainId;
        return inner.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
      }
      if (verdict.kind === 'pass') return inner.request(ask);
      hooks.signing?.(verdict.shown);
      try {
        return await inner.request(ask);
      } finally {
        hooks.signing?.(null);
      }
    },
    on: (event, listener) => inner.on?.(event, listener),
    removeListener: (event, listener) => inner.removeListener?.(event, listener),
  };
}
