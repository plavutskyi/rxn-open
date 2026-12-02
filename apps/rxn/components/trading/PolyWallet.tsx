'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import { onAggAccountAgain } from '@/lib/predictions/agg-again';
import { readBooks, type VenueBook } from '@/lib/predictions/agg-guard';
import { readSignatures } from '@/lib/predictions/agg-custody';
import { isExpired, isRegionRefusal, passCall, readWithdrawPass, WITHDRAW_PATH, WITHDRAW_PREVIEW_PATH, withdrawalSignaturesPath, type PassAnswer, type WithdrawPass } from '@/lib/predictions/agg-pass';
import { readWithdrawal, runWithdrawal, WITHDRAW_LEAST_USD, type WithdrawEnd, type WithdrawIo } from '@/lib/predictions/agg-withdraw';
import { BRIDGE_PATH } from '@/lib/places';
import { useWallet } from '@/lib/wallet/store';
import { answer, declined } from './agg-signer';
import { errorOf, hexOf, post, toPolygon } from './agg-own';

const API = '/api/predictions/agg';
const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** AGG's least withdrawal: one whole token. */
const LEAST = WITHDRAW_LEAST_USD;
/** Dollars to the token's six decimals, cut down to the cent. */
const rawOf = (v: number): string => String(Math.floor(Math.round(v * 100)) * 10_000);
const usdOfRaw = (raw: unknown): number | null => (typeof raw === 'string' && /^\d{1,20}$/.test(raw) ? Number(raw) / 1e6 : null);
const amountText = (value: string) => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

/**
 * One call to AGG for a withdrawal, from this browser, with a pass the server hands after its own checks (the person's
 * own address as the recipient, USDC on Polygon). A token AGG no longer takes is renewed once.
 */
async function viaWithdrawPass(wallet: string, call: (pass: WithdrawPass) => Readonly<{ path: string; body: unknown }>): Promise<Readonly<{ answer: PassAnswer; books: readonly VenueBook[] }>> {
  for (const renew of [false, true]) {
    const r = await post('self/withdraw/pass', { wallet, ...(renew ? { renew: true } : {}) }).catch(() => null);
    if (!r) return { answer: { kind: 'lost' }, books: [] };
    if (!r.ok) return { answer: { kind: 'refused', status: r.status, code: errorOf(r.body, '').code, message: errorOf(r.body, '').message || null }, books: [] };
    const pass = readWithdrawPass(r.body);
    if (!pass) return { answer: { kind: 'refused', status: 0, code: null, message: null }, books: [] };
    const what = call(pass);
    const answered = await passCall(pass, what.path, what.body, (url, init) => fetch(url, init));
    if (!isExpired(answered)) return { answer: answered, books: readBooks(r.body.books) };
  }
  return { answer: { kind: 'refused', status: 401, code: null, message: null }, books: [] };
}

/** The card's and the sheet's own looks, passed in: this file stays out of the Predictions tab's folder (`tests/predictions.test.mjs`). */
export type PolyClasses = Readonly<Record<string, string>>;

/** The figures of a withdrawal before the person confirms: what arrives and the fee — or AGG's reason it cannot. */
type Preview = Readonly<{ state: 'reading' } | { state: 'ready'; receiveUsd: number; feeUsd: number } | { state: 'none'; words: string | null }>;

/** Where the withdrawal stands once the person pressed: signing, on its way, or ended — by AGG's word. */
type Phase = Readonly<{ state: 'idle' } | { state: 'running'; words: string } | { state: 'ended'; end: WithdrawEnd }>;

function Sheet({ title, onClose, children, m }: { title: string; onClose: () => void; children: ReactNode; m: PolyClasses }) {
  const t = useT('predictMine');
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return createPortal(
    <dialog
      ref={box}
      className={m.sheet}
      aria-labelledby={titleId}
      data-testid="poly-withdraw-sheet"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === box.current) onClose();
      }}
    >
      <div className={m.sheetBody}>
        <div className={m.sheetHead}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className={m.close} aria-label={t('wallet.close')} onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

/**
 * The person's own Polymarket wallet: what it holds — where a buy from one's own wallet draws from, and where
 * a sale's money lands — and «Withdraw»: to the person's own wallet on Polygon, as USDC, in one window. The figures come
 * from AGG's preview before the person confirms; on the press the wallet signs here, every step held to that wallet's
 * own batch paying out only to the person's own address, no more than they asked (`agg-guard.ts`
 * `guardWithdrawBatch`), and AGG's state is read to its end. From there, «Move it to Hyperliquid» is the site's bridge.
 *
 * Only for the wallet signed in on Predictions here; nothing when that wallet holds less than AGG's least withdrawal.
 */
export default function PolyWallet({ wallet, classes: m }: { wallet: string; classes: PolyClasses }) {
  const t = useT('predictMine');
  const tp = useT('predictions');
  const id = useId();
  const provider = useWallet((st) => st.wallet?.provider ?? null);
  const connected = useWallet((st) => st.address);
  const [have, setHave] = useState<number | null>(null);
  const [again, setAgain] = useState(0);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [preview, setPreview] = useState<Preview>({ state: 'reading' });
  const [phase, setPhase] = useState<Phase>({ state: 'idle' });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => onAggAccountAgain(() => setAgain((n) => n + 1)), []);
  useEffect(() => {
    let gone = false;
    void fetch(`${API}/self/wallet?wallet=${wallet}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ haveUsd?: unknown }>) : null))
      .then((b) => !gone && setHave(typeof b?.haveUsd === 'number' && Number.isFinite(b.haveUsd) ? b.haveUsd : null))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [wallet, again]);
  const most = have !== null ? Math.floor(have * 100) / 100 : 0;
  const sum = Number(amount);
  const valid = Number.isFinite(sum) && sum >= LEAST && sum <= most + 1e-9;

  /* AGG's figures for the sum typed, read again as it changes: nothing is created by a preview. */
  useEffect(() => {
    if (!open || phase.state !== 'idle') return;
    if (!valid) return setPreview({ state: 'none', words: null });
    let gone = false;
    setPreview({ state: 'reading' });
    const timer = setTimeout(() => {
      void viaWithdrawPass(wallet, (pass) => ({ path: WITHDRAW_PREVIEW_PATH, body: { amountRaw: rawOf(sum), ...pass.withdraw } })).then(({ answer: a }) => {
        if (gone) return;
        if (a.kind !== 'ok') return setPreview({ state: 'none', words: a.kind === 'refused' ? (isRegionRefusal(a) ? tp('self.region') : a.message) : null });
        const b = a.body as { pricingStatus?: unknown; receiveAmountRaw?: unknown; feeRaw?: unknown; unviableReason?: unknown } | null;
        const receive = usdOfRaw(b?.receiveAmountRaw);
        if (b?.pricingStatus === 'unviable' || receive === null) return setPreview({ state: 'none', words: typeof b?.unviableReason === 'string' ? t('wallet.unviable', { why: b.unviableReason.slice(0, 200) }) : null });
        setPreview({ state: 'ready', receiveUsd: receive, feeUsd: usdOfRaw(b?.feeRaw) ?? 0 });
      });
    }, 400);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, amount, wallet, valid, phase.state]);

  /* Nothing to withdraw, nothing drawn — but an open window stays to say how its withdrawal ended. */
  if (!open && (have === null || have < LEAST)) return null;

  const send = async () => {
    if (!provider || !connected || connected.toLowerCase() !== wallet.toLowerCase() || !valid || preview.state !== 'ready') return;
    const me = wallet.toLowerCase();
    const raw = rawOf(sum);
    setPhase({ state: 'running', words: t('wallet.signing') });
    try {
      await toPolygon(provider);
    } catch (error) {
      return setPhase({ state: 'ended', end: declined(error) ? { kind: 'declined' } : { kind: 'cannot' } });
    }
    let books: readonly VenueBook[] = [];
    const requestId = crypto.randomUUID();
    const io: WithdrawIo = {
      start: async () => {
        const sent = await viaWithdrawPass(wallet, (pass) => ({ path: WITHDRAW_PATH, body: { requestId, amountRaw: raw, ...pass.withdraw } }));
        books = sent.books;
        if (sent.answer.kind !== 'ok') return { ok: false, message: sent.answer.kind === 'refused' ? (isRegionRefusal(sent.answer) ? tp('self.region') : sent.answer.message) : null };
        const w = readWithdrawal(sent.answer.body);
        return w ? { ok: true, withdrawal: w } : { ok: false, message: null };
      },
      hand: async (withdrawalId, signatures) => {
        const entries = readSignatures(signatures);
        if (!entries) return { kind: 'refused', message: null };
        const sent = await viaWithdrawPass(wallet, () => ({ path: withdrawalSignaturesPath(withdrawalId), body: { signatures: entries } }));
        if (sent.answer.kind === 'ok') return { kind: 'ok', withdrawal: readWithdrawal(sent.answer.body) };
        return sent.answer.kind === 'lost' ? { kind: 'lost' } : { kind: 'refused', message: sent.answer.message };
      },
      status: async (withdrawalId) => {
        const r = await fetch(`${API}/self/withdrawal/${encodeURIComponent(withdrawalId)}?wallet=${wallet}`, { cache: 'no-store' }).catch(() => null);
        if (mounted.current) setPhase({ state: 'running', words: t('wallet.onWay') });
        return r?.ok ? readWithdrawal(((await r.json()) as { withdrawal?: unknown }).withdrawal) : null;
      },
      sign: (_req, plan) => answer(provider, me, null, plan, hexOf),
      wait: (ms) => new Promise((done) => setTimeout(done, ms)),
      now: () => Date.now(),
      alive: () => mounted.current,
      step: (detail) => mounted.current && setPhase({ state: 'running', words: `${t('wallet.signing')}${detail ? ` ${detail}` : ''}` }),
      held: (record) => void post('self/held', { quoteId: requestId, wallet, held: record }).catch(() => null),
    };
    /* The limits are read as each step is: Polymarket's book comes with the withdrawal's pass. */
    const end = await runWithdrawal(io, {
      wallet: me,
      get limits() {
        return { spendUsd: sum, askedUsd: sum, withdrawRaw: raw, venues: ['polymarket'], books };
      },
    });
    if (!mounted.current) return;
    setPhase({ state: 'ended', end });
    setAgain((n) => n + 1);
  };

  const close = () => {
    if (phase.state === 'running') return;
    setOpen(false);
    setPhase({ state: 'idle' });
  };
  const ended = phase.state === 'ended' ? phase.end : null;
  /*
   * How it ended, as it is: what arrived and as which token — what the signed batches paid, never «USDC» where pUSD or
   * USDC.e came; a withdrawal held back, for the reason it was. The way on to Hyperliquid only for USDC, which the bridge
   * takes, with what moving it from Polygon costs.
   */
  const endWords = (end: WithdrawEnd): Readonly<{ text: string; bad: boolean; onward: boolean }> => {
    const token = 'tokens' in end && end.tokens.length > 0 ? end.tokens.join(' + ') : 'USDC';
    const usdcOnly = 'tokens' in end && end.tokens.length > 0 && end.tokens.every((x) => x === 'USDC');
    switch (end.kind) {
      case 'completed':
        return { text: t('wallet.done', { amount: usd(usdOfRaw(end.completedRaw) ?? sum), token }), bad: false, onward: usdcOnly };
      case 'partial':
        return { text: t('wallet.partial', { amount: usd(usdOfRaw(end.completedRaw) ?? 0), token, why: end.error ?? '' }), bad: true, onward: usdcOnly };
      case 'failed':
        return { text: t('wallet.failed', { why: end.error ?? '—' }), bad: true, onward: false };
      case 'declined':
        return { text: t('wallet.declined'), bad: true, onward: false };
      case 'cannot':
        return { text: end.refusal === 'recipient' ? t('wallet.refused') : end.refusal === 'amount' ? t('wallet.refusedAmount') : end.refusal ? t('wallet.refusedOther') : t('wallet.cannot'), bad: true, onward: false };
      case 'notStarted':
        return { text: t('wallet.failed', { why: end.message ?? '—' }), bad: true, onward: false };
      default:
        return { text: t('wallet.later'), bad: false, onward: false };
    }
  };

  return (
    <section className={m.card} aria-labelledby={`${id}-poly`} data-testid="poly-wallet">
      <div className={m.row}>
        <div className={m.figure}>
          <span id={`${id}-poly`} className={m.label}>
            {t('wallet.title')}
          </span>
          <span className={m.amountLine}>
            <b className={m.amount}>{usd(most)}</b>
          </span>
        </div>
        <div className={m.actions}>
          <button
            type="button"
            className={m.action}
            aria-haspopup="dialog"
            onClick={() => {
              setAmount(String(most));
              setPhase({ state: 'idle' });
              setOpen(true);
            }}
            data-testid="poly-withdraw"
          >
            {t('wallet.withdraw')}
          </button>
        </div>
      </div>
      {open && (
        <Sheet title={t('wallet.sheet')} onClose={close} m={m}>
          <div className={m.panel}>
            {ended ? (
              <>
                <p className={endWords(ended).bad ? m.bad : m.figures} role="status" data-testid="poly-withdraw-end">
                  {endWords(ended).text}
                </p>
                {endWords(ended).onward && (
                  <>
                    <a className={m.go} href={BRIDGE_PATH} data-testid="poly-to-hl" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
                      {t('wallet.toHl')}
                    </a>
                    <p className={m.quiet}>{t('wallet.gas')}</p>
                  </>
                )}
                <button type="button" className={m.back} onClick={close}>
                  {t('wallet.close')}
                </button>
              </>
            ) : (
              <>
                <div className={m.field}>
                  <label htmlFor={`${id}-amount`}>{t('wallet.amount')}</label>
                  <input id={`${id}-amount`} inputMode="decimal" autoComplete="off" spellCheck={false} value={amount} placeholder="0" disabled={phase.state === 'running'} onChange={(e) => setAmount(amountText(e.target.value))} />
                  <span>USDC</span>
                </div>
                <div className={m.chips}>
                  <button type="button" className={m.chip} aria-pressed={Math.abs(sum - most) < 0.005} disabled={phase.state === 'running'} onClick={() => setAmount(String(most))}>
                    {t('wallet.max', { amount: usd(most) })}
                  </button>
                </div>
                <p className={m.figures} aria-busy={preview.state === 'reading' || undefined} data-testid="poly-withdraw-line">
                  {!valid ? (
                    <span className={m.dim}>{sum > most ? t('wallet.most', { amount: usd(most) }) : t('wallet.least')}</span>
                  ) : preview.state === 'ready' ? (
                    <>
                      <b>{t('wallet.get', { amount: usd(preview.receiveUsd) })}</b>
                      <i aria-hidden="true">·</i>
                      <span>{t('wallet.fee', { amount: usd(preview.feeUsd) })}</span>
                    </>
                  ) : preview.state === 'reading' ? (
                    <span className={m.dim}>{t('wallet.reading')}</span>
                  ) : (
                    <span className={m.bad}>{preview.words ?? t('wallet.noPreview')}</span>
                  )}
                </p>
                <p className={m.quiet}>{t('wallet.to', { wallet: short(wallet) })}</p>
                {phase.state === 'running' && (
                  <p className={m.quiet} role="status" data-testid="poly-withdraw-step">
                    {phase.words}
                  </p>
                )}
                <button type="button" className={m.go} disabled={phase.state === 'running' || !valid || preview.state !== 'ready'} onClick={() => void send()} data-testid="poly-withdraw-go">
                  {phase.state === 'running' ? t('wallet.sending') : t('wallet.go', { amount: usd(valid ? sum : most) })}
                </button>
                <button type="button" className={m.back} disabled={phase.state === 'running'} onClick={close}>
                  {t('wallet.back')}
                </button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}
