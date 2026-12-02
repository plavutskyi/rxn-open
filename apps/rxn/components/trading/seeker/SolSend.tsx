'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { base58Encode } from '@/lib/deposit/solana-tx';
import { HL } from '@/lib/network';
import { MWA_NAME } from '@/lib/wallet/solana/mwa';
import { SEEKER_CONNECT_NAME } from '@/lib/wallet/solana/seeker';
import { amountProblem, atLeast, solText, tooLittle, type Limits } from '@/lib/wallet/solana/send';
import { isTransfer, lamportsOf, sendTransfer, walletRefusal, type WalletRefusal } from '@/lib/wallet/solana/transfer';
import { useWallet } from '@/lib/wallet/store';
import { unitsFrom } from '../../../engine/unit-money.ts';
import s from '../trading.module.css';
import k from './seeker.module.css';

/** Why nothing went (or what became of it), as the server, the wallet or Solana said it — each a sentence of `seeker.sol.stop`. */
type Stop = 'failed' | 'mismatch' | 'refused' | 'minimum' | 'balance' | 'landFailed' | 'expired' | WalletRefusal;

type Run =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'checking' }>
  | Readonly<{ kind: 'wallet' }>
  | Readonly<{ kind: 'landing'; tx: string }>
  | Readonly<{ kind: 'confirmed'; tx: string }>
  | Readonly<{ kind: 'stopped'; why: Stop; tx?: string }>;

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));

/** The route's limits, lamports as decimal strings, back into numbers the page compares — or null. */
function limitsOf(raw: unknown): Limits | null {
  const r = raw as Record<string, unknown> | null;
  const big = (v: unknown) => (typeof v === 'string' && /^\d{1,20}$/.test(v) ? BigInt(v) : null);
  const [balance, fee, reserve, min, max] = [big(r?.balance), big(r?.fee), big(r?.reserve), big(r?.min), big(r?.max)];
  return balance === null || fee === null || reserve === null || min === null || max === null ? null : { balance, fee, reserve, min, max };
}

const ask = (body: unknown) => fetch('/api/seeker/transfer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** The route's answer to «build» — read field by field, trusted for nothing until checked. */
type BuiltAnswer = Readonly<{ transaction?: unknown; to?: unknown; minContextSlot?: unknown; lastValidBlockHeight?: unknown; problem?: unknown; limits?: unknown }>;

/** While a sent transfer lands: Solana is asked every two seconds, for two minutes at most. */
const CHECK_MS = 2_000;
const CHECK_FOR_MS = 120_000;
/** A transfer's blockhash lives some 60–90 seconds: after a wallet error that proves nothing, «Send» waits this long. */
const HOLD_MS = 90_000;

/**
 * SOL into the account in one signature, under Unit's address in the deposit window: only for an account
 * opened with a Solana wallet, which pays from that same wallet. Nothing the wallet is asked to sign may fail — the
 * Solana dApp Store's own rule: no prompt to sign a transaction expected to fail.
 *
 * - the wallet's balance is read first, and only an amount between Unit's minimum and all but the fee and a small reserve
 *   may go — the button stays shut otherwise, with the reason under the field;
 * - the server checks the address with Unit's guardians' signatures, compiles the transfer with a fresh blockhash and
 *   simulates it on a Solana node (`app/api/seeker/transfer/route.ts`); the page checks the bytes are exactly the
 *   transfer to the address shown and the amount typed; only then does the wallet open, told the blockhash's slot;
 * - once the wallet sent it, the page follows it on Solana until it is confirmed, failed, or expired — a signature is
 *   not yet money on its way. Unit's own list of arrivals then takes over.
 */
export default function SolSend({ owner, to, signatures, least = null }: { owner: string; to: string; signatures: Readonly<Record<string, string>>; least?: number | null }) {
  const t = useT('seeker');
  const wallet = useWallet((st) => st.wallet);
  const side = wallet?.solana?.() ?? null;
  const from = side?.address ?? null;
  const [text, setText] = useState('');
  const [run, setRun] = useState<Run>({ kind: 'idle' });
  /* The route's own limits, as the server read them; the page raises their least to the deposit's advice (`least`). */
  const [route, setRoute] = useState<Limits | null>(null);
  const [unread, setUnread] = useState(false);
  const [nudge, setNudge] = useState(0);
  /* After a wallet error that proves nothing, «Send» waits out a transfer's lifetime: no second one at once. */
  const [held, setHeld] = useState(false);
  const field = useId();
  const live = useRef(true);
  const readFor = useRef<string | null>(null);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => {
      setHeld(false);
      setNudge((n) => n + 1);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [held]);

  /* The wallet's balance and what may go: read when the window shows this address, and again after each transfer.
     Another wallet account's limits never stand under this one, even while its own are read. */
  useEffect(() => {
    if (!from) return;
    let on = true;
    setUnread(false);
    if (readFor.current !== from) {
      readFor.current = from;
      setRoute(null);
      setRun({ kind: 'idle' });
    }
    void ask({ owner, from })
      .then(async (response) => {
        const read = response.ok ? limitsOf(((await response.json().catch(() => null)) as { limits?: unknown } | null)?.limits) : null;
        if (!on) return;
        setRoute(read);
        setUnread(read === null);
      })
      .catch(() => on && setUnread(true));
    return () => {
      on = false;
    };
  }, [owner, from, to, nudge]);

  const follow = useCallback(async (tx: string, until: number) => {
    const started = Date.now();
    let pastExpiry = false;
    while (live.current && Date.now() - started < CHECK_FOR_MS) {
      await new Promise((resolve) => setTimeout(resolve, CHECK_MS));
      if (!live.current) return;
      const response = await ask({ check: tx, until }).catch(() => null);
      const landing = response?.ok ? ((await response.json().catch(() => null)) as { landing?: unknown } | null)?.landing : null;
      if (landing === 'confirmed') {
        setRun({ kind: 'confirmed', tx });
        setNudge((n) => n + 1);
        return;
      }
      if (landing === 'failed') {
        setRun({ kind: 'stopped', why: 'landFailed', tx });
        setNudge((n) => n + 1);
        return;
      }
      /* Past the blockhash's last valid height nothing takes it any more — read once more, then say so. */
      if (landing === 'expired') {
        if (pastExpiry) {
          setRun({ kind: 'stopped', why: 'expired', tx });
          setNudge((n) => n + 1);
          return;
        }
        pastExpiry = true;
      }
    }
    /* Two minutes without a last word (Solana not answering, or the tab asleep): the page cannot tell — it says so with
       the transaction to look at, and the form opens again; Unit's list below shows the deposit if it arrives. */
    if (live.current) {
      setRun({ kind: 'stopped', why: 'unsure', tx });
      setNudge((n) => n + 1);
    }
  }, []);

  if (!side || !from) return null;
  const limits = atLeast(route, least !== null ? unitsFrom(least, 9) : null);
  const lamports = lamportsOf(text);
  const problem = lamports !== null && limits ? amountProblem(lamports, limits) : null;
  const short = limits !== null && tooLittle(limits);
  const busy = run.kind === 'checking' || run.kind === 'wallet' || run.kind === 'landing' || held;

  const go = async () => {
    if (lamports === null || !limits || problem || busy) return;
    setRun({ kind: 'checking' });
    /* The server's transaction, simulated there; then checked here byte for byte before the wallet sees it. */
    let ready: Readonly<{ tx: Uint8Array; slot: number | undefined; until: number }>;
    try {
      const response = await ask({ owner, from, lamports: lamports.toString(), to, signatures });
      const built = (await response.json().catch(() => null)) as BuiltAnswer | null;
      if (response.status === 422) {
        const fresh = limitsOf(built?.limits);
        if (fresh) setRoute(fresh);
        const why = built?.problem;
        return setRun({ kind: 'stopped', why: why === 'minimum' || why === 'balance' || why === 'stale' ? why : 'refused' });
      }
      const transaction = built?.transaction;
      const until = built?.lastValidBlockHeight;
      if (!response.ok || typeof transaction !== 'string' || typeof until !== 'number') return setRun({ kind: 'stopped', why: 'failed' });
      const tx = bytesOf(transaction);
      if (built?.to !== to || !isTransfer(tx, { from, to, lamports })) return setRun({ kind: 'stopped', why: 'mismatch' });
      ready = { tx, slot: typeof built.minContextSlot === 'number' ? built.minContextSlot : undefined, until };
    } catch {
      return setRun({ kind: 'stopped', why: 'failed' });
    }
    setRun({ kind: 'wallet' });
    let signature: Uint8Array;
    try {
      signature = await sendTransfer(side.wallet, from, HL.network, ready.tx, ready.slot);
    } catch (error) {
      const why = walletRefusal(error);
      if (why === 'unsure') setHeld(true);
      return setRun({ kind: 'stopped', why });
    }
    const sent = base58Encode(signature);
    setText('');
    setRun({ kind: 'landing', tx: sent });
    void follow(sent, ready.until);
  };

  const explorer = (tx: string) => `https://solscan.io/tx/${tx}${HL.network === 'testnet' ? '?cluster=devnet' : ''}`;
  const txLink = (tx: string) => (
    <a href={explorer(tx)} target="_blank" rel="noopener noreferrer">
      {t('sol.tx')}
    </a>
  );
  /* A phone's wallets are reached through the phone, under a name that is the protocol's, not a wallet's («Mobile
     Wallet Adapter»): the button says «your wallet» there, a wallet's own name at a desk. */
  const label = side.wallet.name === MWA_NAME || side.wallet.name === SEEKER_CONNECT_NAME ? t('sol.sendPhone') : t('sol.send', { wallet: side.wallet.name });
  const hint = !limits ? null : short ? t('sol.empty', { balance: solText(limits.balance), min: solText(limits.min) }) : problem === 'minimum' ? t('sol.minimum', { min: solText(limits.min) }) : problem === 'balance' ? t('sol.over', { max: solText(limits.max) }) : null;

  return (
    <div className={k.send}>
      {limits && (
        <p className={k.sendNote}>
          {t('sol.wallet', { balance: solText(limits.balance) })}
          {!short && limits.max > 0n && (
            <>
              {' · '}
              <button type="button" className={s.textButton} disabled={busy} onClick={() => setText(solText(limits.max))}>
                {t('sol.max')}
              </button>
            </>
          )}
        </p>
      )}
      <div className={k.sendRow}>
        <input id={field} aria-label={`${t('sol.amount')} · SOL`} aria-invalid={hint !== null && text !== '' ? true : undefined} inputMode="decimal" autoComplete="off" placeholder={`${t('sol.amount')} · SOL`} value={text} disabled={busy || short} onChange={(e) => setText(e.target.value.replace(',', '.'))} />
        <button type="button" className={s.act} disabled={busy || lamports === null || !limits || problem !== null || short} onClick={() => void go()}>
          {run.kind === 'checking' ? t('sol.checking') : run.kind === 'wallet' ? t('sol.sending') : label}
        </button>
      </div>
      {hint && (text !== '' || short) && (
        <p className={k.sendNote} data-bad="">
          {hint}
        </p>
      )}
      {unread && (
        <p className={k.sendNote} data-bad="" role="alert">
          {t('sol.unread')}{' '}
          <button type="button" className={s.textButton} onClick={() => setNudge((n) => n + 1)}>
            {t('sol.again')}
          </button>
        </p>
      )}
      {run.kind === 'landing' && (
        <p className={k.sendNote} role="status">
          {t('sol.sent')} {txLink(run.tx)}
        </p>
      )}
      {run.kind === 'confirmed' && (
        <p className={k.sendNote} data-good="" role="status">
          {t('sol.confirmed')} {txLink(run.tx)}
        </p>
      )}
      {/* The server's fresh balance says the wallet holds too little: the line under the field already says so, once. */}
      {run.kind === 'stopped' && !(short && (run.why === 'balance' || run.why === 'minimum')) && (
        <p className={k.sendNote} data-bad={run.why === 'declined' ? undefined : ''} role="alert">
          {t(`sol.stop.${run.why}`)} {run.tx && txLink(run.tx)}
        </p>
      )}
    </div>
  );
}
