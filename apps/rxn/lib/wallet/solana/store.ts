import { create } from 'zustand';
import { HL } from '../../network.ts';
import { browserMemory, solanaAccountSession, type Hooks, type Problem, type SolanaAccountSession, type Why } from './account.ts';
import { MWA_NAME } from './mwa.ts';
import { SEEKER_CONNECT_NAME } from './seeker.ts';
import type { Signer } from './standard.ts';

/**
 * What the page shows of an account opened with a Solana wallet, and the one session of this tab: the
 * session asks (`account.ts` `Hooks`), this store holds the ask until the person answers on the page
 * (`components/trading/seeker/Steps.tsx`).
 *
 * Three asks of the wallet before the first trade, each on its own press: connect, the text that makes the account's
 * key, the deposit. A later master action whose key is no longer held asks the text again, on its own press.
 */

/**
 * The id the wallet store keeps for the account: the phone's wallets are one row (Android asks which app), and every
 * Solana wallet of a desk's browser is a row of its own — `solana-account:phantom` — so the person sees their wallet
 * by its name and mark.
 */
export const SOLANA_ACCOUNT_ID = 'solana-account';
/** A row's id: the one row of a phone, or a wallet's own. */
export const rowId = (signer?: Pick<Signer, 'id'> | null): string => (signer ? `${SOLANA_ACCOUNT_ID}:${signer.id}` : SOLANA_ACCOUNT_ID);
/** Whether a wallet of the wallets' store is an account opened with a Solana wallet. */
export const isSolanaAccount = (id: string | null | undefined): boolean => id === SOLANA_ACCOUNT_ID || (typeof id === 'string' && id.startsWith(`${SOLANA_ACCOUNT_ID}:`));

/** Where the person is in the three steps: connect, the key, money. */
export type Phase = 'connect' | 'key' | 'money';

type State = {
  /** The sheet is shown. */
  open: boolean;
  /** The three steps, or one signature for a master action. */
  flow: 'setup' | 'action';
  phase: Phase;
  /** The wallet is asked right now. */
  busy: boolean;
  /** The text the person is asked to sign, and why — until they press. */
  ask: Readonly<{ why: Why; text: string }> | null;
  /** The Solana wallets to choose from, while the person chooses. */
  choose: readonly Signer[] | null;
  problem: Problem | null;
  /** A Seeker: the row says «Seeker wallet». */
  seeker: boolean;
  /** The Solana wallets of this browser, as found. */
  signers: readonly Signer[];
  /** The wallet whose row the person pressed: the session asks that one, no second choice. */
  want: string | null;
  answer(ok: boolean): void;
  pick(signer: Signer | null): void;
  close(): void;
};

let answerAsk: ((ok: boolean) => void) | null = null;
let answerPick: ((signer: Signer | null) => void) | null = null;

export const useSeeker = create<State>((set, get) => ({
  open: false,
  flow: 'setup',
  phase: 'connect',
  busy: false,
  ask: null,
  choose: null,
  problem: null,
  seeker: false,
  signers: [],
  want: null,
  answer(ok) {
    const done = answerAsk;
    answerAsk = null;
    set({ ask: null, ...(ok ? {} : { busy: false, open: false }) });
    done?.(ok);
  },
  pick(signer) {
    const done = answerPick;
    answerPick = null;
    set({ choose: null, ...(signer ? {} : { open: false, busy: false }) });
    done?.(signer);
  },
  close() {
    // A question still open is a «no»: the session stops there, nothing signed.
    if (answerAsk) get().answer(false);
    if (answerPick) get().pick(null);
    set({ open: false, busy: false });
  },
}));

/**
 * The wallet whose row was pressed; else the Seeker's own wallet when the phone is a Seeker — Seeker Connect where the
 * build offers it, the phone's wallets otherwise; the only wallet; otherwise the person's pick.
 */
export function preferred(signers: readonly Signer[], seeker: boolean, want: string | null = null): Signer | null | 'choose' {
  if (signers.length === 0) return null;
  const wanted = want ? signers.find((s) => s.id === want) : undefined;
  if (wanted) return wanted;
  const own = signers.find((s) => s.name === SEEKER_CONNECT_NAME) ?? signers.find((s) => s.name === MWA_NAME);
  if (seeker && own) return own;
  return signers.length === 1 ? signers[0]! : 'choose';
}

const hooks: Hooks = {
  pick(signers) {
    const choice = preferred(signers, useSeeker.getState().seeker, useSeeker.getState().want);
    if (choice !== 'choose') return Promise.resolve(choice);
    useSeeker.setState({ open: true, choose: signers, busy: false });
    return new Promise((resolve) => (answerPick = resolve));
  },
  confirm(why, text) {
    // Export is asked on its own window, after its own warning and the person's press there.
    if (why === 'export') return Promise.resolve(true);
    useSeeker.setState(why === 'create' ? { open: true, flow: 'setup', phase: 'key', ask: { why, text }, busy: false, problem: null } : { open: true, flow: 'action', ask: { why, text }, busy: false, problem: null });
    return new Promise((resolve) => (answerAsk = resolve));
  },
  tell(moment) {
    switch (moment.kind) {
      case 'connecting':
        return useSeeker.setState({ open: true, flow: 'setup', phase: 'connect', busy: true, problem: null, ask: null });
      case 'signing':
        // A master action's one signature: the wallet has it now, the sheet steps aside.
        return useSeeker.setState(useSeeker.getState().flow === 'action' ? { open: false, busy: true } : { busy: true });
      case 'ready':
        return useSeeker.setState({ phase: 'money', busy: false });
      case 'dropped':
        return;
      case 'stopped':
        // The wallet said no or went quiet: the sheet steps aside — the wallets' window under it says so and offers «Try again».
        return useSeeker.setState({ open: false, busy: false, ask: null });
      case 'problem':
        return useSeeker.setState({ open: true, problem: moment.problem, busy: false, ask: null });
    }
  },
};

let session: SolanaAccountSession | null = null;

/** The tab's one session, made at its first use. */
export function seekerSession(): SolanaAccountSession {
  session ??= solanaAccountSession({ signers: () => useSeeker.getState().signers, memory: browserMemory(), network: HL.network, hooks });
  return session;
}
