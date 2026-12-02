'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { onAggAccountAgain } from '@/lib/predictions/agg-again';
import { useAggBalance, useAggStatus } from '@/lib/predictions/agg-feed';
import {
  amountText,
  balanceSame,
  confirmOf,
  ended,
  firstChain,
  keptKey,
  lookAgainIn,
  LOOKS_BEFORE_PAUSE,
  mayRepeat,
  moneyOffers,
  needsOtherChainWord,
  previewAgainIn,
  previewView,
  problemOf,
  readAccount,
  readKept,
  sendView,
  shortAddress,
  unlistedOf,
  withdrawalView,
  type AppMode,
  type KeptWithdrawal,
  type MoneyAccount,
  type MoneyProblem,
  type PreviewView,
  type WithdrawalView,
} from '@/lib/predictions/agg-money';
import { withdrawMostUsd } from '../../../engine/agg-money.ts';
import { ModeTag } from './ModeTag';
import m from './money.module.css';

/**
 * The AGG account's money (`RXN_AGG_MONEY`): the balance, «Add» — the address to send USDC to, on the chains
 * AGG names — and «Withdraw» — the sum, the network, what arrives, the fee and about how long, before the person
 * confirms; then the withdrawal followed to its end. A withdrawal always goes to the wallet signed in (the server holds
 * it to that). No key, no signature: the person's AGG session is their own cookie, sealed by the server; nothing here is
 * trading code.
 *
 * AGG's mode rules what is offered (`appMode`): on real money, «Add» and «Withdraw»; on AGG's «Paper trading», the
 * balance is marked «Paper» (what it means behind «i») and neither is offered; a mode not read offers neither and says
 * so, and «Try again» reads the account and AGG's mode both.
 *
 * «Add» and «Withdraw» open as a sheet over the page, under their own heading. Before a withdrawal goes, its figures are
 * asked again: what arrives fell below what the person saw — the new figure, and they confirm once more. The withdrawal
 * is kept in this browser before it is sent and until its state is read: a lost answer is asked again under the same
 * request id only by the page that sent it and only for a short while; after that, and after a reload, nothing is sent —
 * it is looked for in AGG's own activity, with the balance beside it. While its state is not known, no new withdrawal
 * starts. The card looks less often as time goes, pauses with «Check again», and lets go only of a withdrawal AGG
 * settled or one shown never to have been made.
 *
 * The ticket shows it over the event's buy; «Mine» takes it as it is. A trade that ended anywhere on the page — a buy
 * from the ticket, a sale from «Mine» — reads the balance again at once and a moment later (`agg-again.ts`): the card,
 * and «Max» cut to it, never show the balance from before the trade.
 */

const API = '/api/predictions/agg';
const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Panel = 'add' | 'out' | null;
type Said = Readonly<{ problem: MoneyProblem; words: string | null; mostUsd?: number | null }>;
/** The withdrawal on its way, as the card says it. */
type Phase = 'sending' | 'checking' | 'moving' | 'done' | 'partly' | 'failed' | 'notSent' | 'noRecord' | 'unclear';
type Watch = Readonly<{ phase: Phase; view: WithdrawalView | null; paused: boolean; balance: number | null }>;
/** A figure that moved under the person's click, shown in the sheet to confirm again. */
type Moved = Readonly<{ preview: PreviewView; amount: string; chainId: number }>;

const keep = (wallet: string, kept: KeptWithdrawal | null) => {
  try {
    if (kept) localStorage.setItem(keptKey(wallet), JSON.stringify(kept));
    else localStorage.removeItem(keptKey(wallet));
  } catch {
    /* A browser that keeps nothing: the withdrawal is followed while the page stays open. */
  }
};
const kept0 = (wallet: string): KeptWithdrawal | null => {
  try {
    return readKept(localStorage.getItem(keptKey(wallet)), Date.now());
  } catch {
    return null;
  }
};

async function post(path: string, body: unknown): Promise<Readonly<{ status: number; body: unknown }>> {
  try {
    const res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
}

async function get(path: string): Promise<Readonly<{ status: number; body: unknown }>> {
  try {
    const res = await fetch(`${API}/${path}`, { cache: 'no-store' });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
}

const phaseOfView = (v: WithdrawalView): Phase => (v.phase === 'unknown' ? 'checking' : v.phase);

export function AggMoney({ wallet, trading, mode: statusMode = 'unknown' }: { wallet: string; trading: boolean; mode?: AppMode }) {
  const t = useT('predictMoney');
  const id = useId();
  const [account, setAccount] = useState<MoneyAccount | null>(null);
  const [unread, setUnread] = useState(false);
  const [reread, setReread] = useState(0);
  const [panel, setPanel] = useState<Panel>(null);
  const [kept, setKept] = useState<KeptWithdrawal | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [moved, setMoved] = useState<Moved | null>(null);
  /* «Check again»: the following starts over, looking soon. */
  const [lookAgain, setLookAgain] = useState(0);
  /* The request this page sent itself, and how many answers to it came back here: only it may be sent again. */
  const sentHere = useRef<string | null>(null);
  const tries = useRef(0);

  /* A withdrawal this browser kept for this wallet: its state is read again — never sent again. */
  useEffect(() => {
    sentHere.current = null;
    setKept(kept0(wallet));
  }, [wallet]);

  /* The balance, read; the ticket's quick sums are cut to it. */
  const readBalance = useCallback(async (): Promise<number | null> => {
    const r = await get(`account?wallet=${wallet}`);
    if (r.status < 200 || r.status >= 300) return null;
    const a = readAccount(r.body);
    if (a) {
      setAccount(a);
      useAggBalance.getState().set(wallet, a.availableUsd);
    }
    return a?.availableUsd ?? null;
  }, [wallet]);

  /* A trade ended: the balance read again, with the figures it shows meanwhile kept. */
  useEffect(() => onAggAccountAgain(() => setReread((n) => n + 1)), []);

  useEffect(() => {
    let gone = false;
    setUnread(false);
    void get(`account?wallet=${wallet}`).then((r) => {
      if (gone) return;
      if (r.status < 200 || r.status >= 300) {
        setUnread(true);
        if (r.status === 401 || r.status === 409) setSaid({ ...problemOf(r.status, r.body) });
        return;
      }
      const a = readAccount(r.body);
      setAccount(a);
      setUnread(a === null);
      useAggBalance.getState().set(wallet, a?.availableUsd ?? null);
    });
    return () => {
      gone = true;
    };
  }, [wallet, reread]);

  const forget = useCallback(() => {
    keep(wallet, null);
    sentHere.current = null;
    setKept(null);
    setWatch(null);
  }, [wallet]);

  /*
   * The withdrawal on its way, followed until its state is read. By AGG's id once AGG took it. Without one: the page that
   * sent it sends the same request again for a short while (a refusal then says nothing of the first send); after that,
   * and after a reload, it is looked for in AGG's activity and the balance is read beside it — never sent.
   */
  useEffect(() => {
    if (!kept) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let looks = 0;
    let found: WithdrawalView | null = null;
    const show = (w: Watch) => {
      if (!gone) setWatch(w);
    };
    const next = (w: Watch) => {
      if (gone) return;
      looks += 1;
      if (looks >= LOOKS_BEFORE_PAUSE) return show({ ...w, paused: true });
      show(w);
      timer = setTimeout(() => void tick(), lookAgainIn(looks));
    };
    const end = async (view: WithdrawalView) => {
      /* Ended: the balance read again, so what the card says of it is what it is. */
      const balance = await readBalance();
      show({ phase: phaseOfView(view), view, paused: false, balance });
    };
    const tick = async (): Promise<void> => {
      if (gone) return;
      const now = Date.now();
      if (kept.withdrawalId) {
        const r = await get(`withdrawals/${encodeURIComponent(kept.withdrawalId)}?wallet=${wallet}`);
        const v = r.status >= 200 && r.status < 300 ? withdrawalView((r.body as { withdrawal?: unknown } | null)?.withdrawal) : null;
        if (gone) return;
        if (v && ended(v.phase)) return end(v);
        return next({ phase: v ? phaseOfView(v) : 'checking', view: v, paused: false, balance: null });
      }
      const ours = sentHere.current === kept.requestId;
      if (ours && (tries.current === 0 || mayRepeat(kept, true, now))) {
        const again = tries.current > 0;
        if (!again) show({ phase: 'sending', view: null, paused: false, balance: null });
        const r = await post('withdraw', { amount: kept.amount, chainId: kept.chainId, requestId: kept.requestId, receiveRaw: kept.receiveRaw, otherChain: kept.otherChain, wallet });
        if (gone) return;
        tries.current += 1;
        const s = sendView(r.status, r.body, again);
        if (s.kind === 'taken') {
          const withId = { ...kept, withdrawalId: s.view.id };
          keep(wallet, withId);
          setKept(withId);
          return ended(s.view.phase) ? end(s.view) : show({ phase: phaseOfView(s.view), view: s.view, paused: false, balance: null });
        }
        /* The first send refused before anything was made: nothing went — what to do, and the balance read again. */
        if (s.kind === 'refused') {
          forget();
          setReread((n) => n + 1);
          return setSaid({ problem: s.problem, words: s.words });
        }
        /* What arrives fell under the floor: nothing went — the new figure in the sheet, to confirm again. */
        if (s.kind === 'repriced') {
          const a = account;
          forget();
          setMoved({ preview: previewView({ preview: s.preview }, { availableUsd: a?.availableUsd ?? null, onChainUsd: a?.byChain[String(kept.chainId)] ?? null, amountUsd: Number(kept.amount) }), amount: kept.amount, chainId: kept.chainId });
          return setPanel('out');
        }
        return next({ phase: 'checking', view: null, paused: false, balance: null });
      }
      /* Read only: AGG's activity, then the balance. */
      /* How long ago it was asked for, by this device's own clock: the server counts the window back from its own time. */
      const r = await get(`withdrawals?wallet=${wallet}&amount=${encodeURIComponent(kept.amount)}&chainId=${kept.chainId}&age=${Math.max(0, Date.now() - kept.at)}`);
      if (gone) return;
      const v = r.status >= 200 && r.status < 300 ? withdrawalView((r.body as { withdrawal?: unknown } | null)?.withdrawal) : null;
      if (v) {
        found = v;
        if (ended(v.phase)) return end(v);
        return next({ phase: phaseOfView(v), view: v, paused: false, balance: null });
      }
      if (found) return next({ phase: phaseOfView(found), view: found, paused: false, balance: null });
      const balance = r.status >= 200 && r.status < 300 ? await readBalance() : null;
      if (gone) return;
      const unlisted = r.status >= 200 && r.status < 300 ? unlistedOf(kept, balance, Date.now()) : 'checking';
      if (unlisted === 'notSent' || unlisted === 'noRecord') return show({ phase: unlisted, view: null, paused: false, balance });
      return next({ phase: unlisted, view: null, paused: false, balance });
    };
    void tick();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the following restarts for a new withdrawal, a new id, or «Check again»
  }, [kept?.requestId, kept?.withdrawalId, wallet, lookAgain]);

  const mode: AppMode = account?.mode ?? statusMode;
  const offers = moneyOffers(account, trading);
  const canOut = offers.withdraw;
  const canAdd = offers.add;
  const chainName = (chainId: number) => account?.withdrawTo.find((c) => c.chainId === chainId)?.name ?? `#${chainId}`;
  const open = (p: Exclude<Panel, null>) => {
    setSaid(null);
    setMoved(null);
    setPanel(p);
  };
  const close = () => {
    setPanel(null);
    setMoved(null);
  };

  return (
    <section className={m.card} aria-labelledby={`${id}-balance`} data-testid="agg-money" data-mode={mode}>
      <BalanceRow
        labelId={`${id}-balance`}
        account={account}
        unread={unread}
        mode={mode}
        offers={kept === null ? offers : { add: false, withdraw: false }}
        onOpen={open}
        onReread={() => {
          /* The mode is read again with the account — and in the status, which the ticket's buy goes by. */
          setReread((n) => n + 1);
          void useAggStatus.getState().refresh();
        }}
      />
      {unread && !said && (
        <p className={m.quiet}>
          {t('card.unread')}{' '}
          <button type="button" className={m.link} onClick={() => setReread((n) => n + 1)}>
            {t('card.again')}
          </button>
        </p>
      )}
      {kept && <Following kept={kept} watch={watch} wallet={wallet} chain={chainName(kept.chainId)} onDone={forget} onAgain={() => setLookAgain((n) => n + 1)} />}
      {said && (
        <p className={m.bad} role="alert">
          {problemWords(t, said)}
        </p>
      )}
      {panel === 'add' && account?.deposit && canAdd && (
        <Sheet title={t('sheet.add')} onClose={close}>
          <AddPanel deposit={account.deposit} />
        </Sheet>
      )}
      {panel === 'out' && account && canOut && kept === null && (
        <Sheet title={t('sheet.out')} onClose={close}>
          <OutPanel
            account={account}
            wallet={wallet}
            chainName={chainName}
            moved={moved}
            onBack={close}
            onSend={(k) => {
              /* Kept before it goes: a send whose answer is lost is asked again by this id, never sent anew. */
              keep(wallet, k);
              sentHere.current = k.requestId;
              tries.current = 0;
              setWatch({ phase: 'sending', view: null, paused: false, balance: null });
              setPanel(null);
              setMoved(null);
              setKept(k);
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

/**
 * The balance and what the card offers, as AGG's mode allows: on real money «Add» and «Withdraw»; figures in made-up money
 * (`account.funds`) marked «Paper», what it means behind «i», and neither offered; a mode not read — neither, and a line
 * that says so.
 */
export function BalanceRow({ labelId, account, unread, mode, offers, onOpen, onReread }: { labelId: string; account: MoneyAccount | null; unread: boolean; mode: AppMode; offers: Readonly<{ add: boolean; withdraw: boolean }>; onOpen: (panel: Exclude<Panel, null>) => void; onReread: () => void }) {
  const t = useT('predictMoney');
  const available = account?.availableUsd ?? null;
  return (
    <>
      <div className={m.row}>
        <div className={m.figure}>
          <span id={labelId} className={m.label}>
            {t('card.balance')}
          </span>
          <span className={m.amountLine}>
            <b className={m.amount} aria-busy={account === null && !unread}>
              {account ? (available !== null ? usd(available) : '—') : unread ? '—' : t('card.reading')}
            </b>
            {account && account.funds === 'paper' && <ModeTag mode="paper" testId="agg-paper" />}
          </span>
          {account && account.reservedUsd >= 0.01 && <span className={m.label}>{account.funds === 'paper' ? t('card.heldPaper', { amount: usd(account.reservedUsd) }) : t('card.held', { amount: usd(account.reservedUsd) })}</span>}
        </div>
        {(offers.add || offers.withdraw) && (
          <div className={m.actions}>
            {offers.add && (
              <button type="button" className={m.action} aria-haspopup="dialog" onClick={() => onOpen('add')}>
                {t('card.add')}
              </button>
            )}
            {offers.withdraw && (
              <button type="button" className={m.action} aria-haspopup="dialog" onClick={() => onOpen('out')}>
                {t('card.withdraw')}
              </button>
            )}
          </div>
        )}
      </div>
      {account && mode === 'unknown' && (
        <p className={m.quiet} data-testid="agg-mode-unread">
          {t('card.modeUnread')}{' '}
          <button type="button" className={m.link} onClick={onReread}>
            {t('card.again')}
          </button>
        </p>
      )}
    </>
  );
}

function problemWords(t: T<'predictMoney'>, said: Said): string {
  switch (said.problem) {
    case 'more':
      return said.mostUsd != null && said.mostUsd > 0 ? t('problem.more', { amount: usd(said.mostUsd) }) : t('problem.otherBare');
    case 'other':
      return said.words ? t('problem.other', { why: said.words }) : t('problem.otherBare');
    default:
      return t(`problem.${said.problem}`);
  }
}

/** «Add» and «Withdraw» over the page, under their own heading: Escape, «×» or a tap outside closes it. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT('predictMoney');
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
      data-testid="agg-money-sheet"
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
          <button type="button" className={m.close} aria-label={t('sheet.close')} onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

function AddPanel({ deposit }: { deposit: NonNullable<MoneyAccount['deposit']> }) {
  const t = useT('predictMoney');
  const [copied, setCopied] = useState(false);
  if (deposit.state === 'preparing') return <p className={m.quiet}>{t('add.preparing')}</p>;
  return (
    <div className={m.panel}>
      <p className={m.quiet}>{t('add.how', { chains: deposit.chains.map((c) => c.name).join(', ') })}</p>
      <code className={m.address}>{deposit.address}</code>
      <button
        type="button"
        className={m.go}
        onClick={() => {
          void navigator.clipboard?.writeText(deposit.address).then(
            () => setCopied(true),
            () => undefined,
          );
        }}
      >
        {copied ? t('add.copied') : t('add.copy')}
      </button>
    </div>
  );
}

function OutPanel({ account, wallet, chainName, moved, onBack, onSend }: { account: MoneyAccount; wallet: string; chainName: (id: number) => string; moved: Moved | null; onBack: () => void; onSend: (kept: KeptWithdrawal) => void }) {
  const t = useT('predictMoney');
  const id = useId();
  const most = withdrawMostUsd(account.availableUsd);
  const [amount, setAmount] = useState(() => moved?.amount ?? (most > 0 ? String(most) : ''));
  const [chainId, setChainId] = useState<number>(() => moved?.chainId ?? (account.signer === 'contract' && account.signedChain !== null && account.withdrawTo.some((c) => c.chainId === account.signedChain) ? account.signedChain : (firstChain(account.withdrawTo, account.byChain) ?? account.withdrawTo[0]!.chainId)));
  const [preview, setPreview] = useState<PreviewView | null>(moved?.preview ?? null);
  /* The figure moved under the person's click: said once, beside the new figure. */
  const [changed, setChanged] = useState(moved !== null && moved.preview.kind === 'ready');
  const [reading, setReading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [word, setWord] = useState(false);
  const spend = Number(amount) || 0;
  const ask = useRef(0);
  const ctx = useCallback((chain: number, sum: number) => ({ availableUsd: account.availableUsd, onChainUsd: account.byChain[String(chain)] ?? null, amountUsd: sum }), [account]);
  const readPreview = useCallback(async (sum: string, chain: number): Promise<PreviewView> => {
    const r = await post('withdraw/preview', { amount: sum, chainId: chain, wallet });
    if (r.status >= 200 && r.status < 300) return previewView(r.body, ctx(chain, Number(sum) || 0));
    const p = problemOf(r.status, r.body, account.mode);
    return { kind: 'no', problem: p.problem, mostUsd: null, words: p.words };
  }, [wallet, ctx, account.mode]);

  /*
   * The figures, a moment after the sum or the network stops changing — and again a moment before AGG's figure stops
   * holding, for as long as the sheet stays open. `round` starts the asking over after a figure moved under the click.
   */
  const [round, setRound] = useState(0);
  const shown = useRef<Readonly<{ amount: string; chainId: number; preview: PreviewView | null }>>({ amount, chainId, preview });
  useEffect(() => {
    const same = shown.current.amount === amount && shown.current.chainId === chainId;
    if (!same) {
      setPreview(null);
      setChanged(false);
      shown.current = { amount, chainId, preview: null };
    }
    if (!(spend >= 0.01)) return;
    const n = ++ask.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = (delay: number) => {
      timer = setTimeout(async () => {
        setReading(true);
        const p = await readPreview(amount, chainId);
        if (n !== ask.current) return;
        setReading(false);
        setPreview(p);
        shown.current = { amount, chainId, preview: p };
        if (p.kind === 'ready') run(previewAgainIn(p.expiresAt, Date.now()));
      }, delay);
    };
    const held = same ? shown.current.preview : null;
    run(held?.kind === 'ready' ? previewAgainIn(held.expiresAt, Date.now()) : 400);
    return () => {
      ask.current += 1;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked again for a new sum, a new network, or a new round
  }, [amount, chainId, round]);

  const askWord = needsOtherChainWord(account, chainId);
  const ready = preview?.kind === 'ready' ? preview : null;
  const no = preview?.kind === 'no' ? preview : null;

  /* The person's own click: the figures asked once more; still at least what they saw, it is kept and goes. */
  const send = async () => {
    if (!ready || checking || (askWord && !word)) return;
    setChecking(true);
    ask.current += 1;
    const fresh = await readPreview(amount, chainId);
    setChecking(false);
    const c = confirmOf(ready, fresh);
    if (c.kind === 'again') {
      setPreview(c.preview);
      shown.current = { amount, chainId, preview: c.preview };
      setChanged(c.preview.kind === 'ready');
      setRound((r) => r + 1);
      return;
    }
    onSend({ requestId: crypto.randomUUID(), amount, chainId, withdrawalId: null, receiveUsd: ready.figures.receiveUsd, receiveRaw: c.receiveRaw, etaMinutes: ready.etaMinutes, at: Date.now(), before: account.availableUsd, otherChain: askWord && word });
  };

  const own = account.signedChain !== null ? chainName(account.signedChain) : null;
  return (
    <div className={m.panel}>
      <div className={m.field}>
        <label htmlFor={`${id}-amount`}>{t('out.amount')}</label>
        <input id={`${id}-amount`} inputMode="decimal" autoComplete="off" spellCheck={false} value={amount} placeholder="0" onChange={(e) => setAmount(amountText(e.target.value))} />
        <span>USDC</span>
      </div>
      <div className={m.chips}>
        <button type="button" className={m.chip} aria-pressed={Math.abs(spend - most) < 0.005} onClick={() => setAmount(String(most))}>
          {t('out.max', { amount: usd(most) })}
        </button>
      </div>
      {account.withdrawTo.length > 1 && (
        <div className={m.chips} role="group" aria-label={t('out.network')}>
          {account.withdrawTo.map((c) => (
            <button
              key={c.chainId}
              type="button"
              className={m.chip}
              aria-pressed={c.chainId === chainId}
              onClick={() => {
                setChainId(c.chainId);
                setWord(false);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <p className={m.figures} aria-busy={reading || checking || undefined} data-testid="agg-withdraw-line">
        {ready ? (
          <>
            <b>{t('out.get', { amount: usd(ready.figures.receiveUsd) })}</b>
            <i aria-hidden="true">·</i>
            <span>{t('out.fee', { amount: usd(ready.figures.feeUsd) })}</span>
            <i aria-hidden="true">·</i>
            <span>{t('out.eta', { minutes: ready.etaMinutes })}</span>
          </>
        ) : (
          <span className={m.dim}>{reading ? t('out.reading') : '—'}</span>
        )}
      </p>
      {ready && changed && (
        <p className={m.bad} role="alert" data-testid="agg-withdraw-moved">
          {t('out.moved', { amount: usd(ready.figures.receiveUsd) })}
        </p>
      )}
      {ready && !changed && ready.floorUsd !== null && <p className={m.quiet}>{t('out.floor', { amount: usd(ready.floorUsd) })}</p>}
      <p className={m.quiet}>{t('out.to', { wallet: shortAddress(wallet), chain: chainName(chainId) })}</p>
      {askWord && (
        <div className={m.warn} data-testid="agg-smart-wallet">
          <p>{account.signer === 'contract' && own ? t('out.smartOther', { own, chain: chainName(chainId) }) : t('out.smartUnknown', { chain: chainName(chainId) })}</p>
          <label className={m.check}>
            <input type="checkbox" checked={word} onChange={(e) => setWord(e.target.checked)} />
            <span>{t('out.smartHold', { chain: chainName(chainId) })}</span>
          </label>
        </div>
      )}
      {no && (
        <p className={m.bad} role="alert">
          {problemWords(t, { problem: no.problem, words: no.words, mostUsd: no.mostUsd })}
        </p>
      )}
      <button type="button" className={m.go} disabled={!ready || checking || (askWord && !word)} onClick={() => void send()}>
        {checking ? t('out.checking') : t('out.go', { amount: usd(spend) })}
      </button>
      <button type="button" className={m.back} onClick={onBack}>
        {t('out.back')}
      </button>
    </div>
  );
}

function Following({ kept, watch, wallet, chain, onDone, onAgain }: { kept: KeptWithdrawal; watch: Watch | null; wallet: string; chain: string; onDone: () => void; onAgain: () => void }) {
  const t = useT('predictMoney');
  const phase: Phase = watch?.phase ?? 'checking';
  const view = watch?.view ?? null;
  const amount = usd(view?.receivedUsd ?? kept.receiveUsd ?? Number(kept.amount));
  const balance = watch?.balance ?? null;
  const settled = phase === 'done' || phase === 'partly' || phase === 'failed' || phase === 'notSent' || phase === 'noRecord';
  const looking = phase === 'sending' || phase === 'checking' || phase === 'moving' || phase === 'unclear';
  return (
    <div className={m.panel} role="status" aria-live="polite" data-testid="agg-withdrawal" data-phase={phase}>
      {looking && (
        <p className={m.figures}>
          {!watch?.paused && <span className={m.pulse} aria-hidden="true" />}
          <span className={m.grow}>
            {phase === 'sending'
              ? t('out.sending')
              : phase === 'moving'
                ? t('state.moving', { amount, wallet: shortAddress(wallet), chain })
                : phase === 'unclear'
                  ? t('state.unclear')
                  : t('state.checking')}
          </span>
          {phase === 'moving' && kept.etaMinutes !== null && (
            <>
              <i aria-hidden="true">·</i>
              <span>{t('out.eta', { minutes: kept.etaMinutes })}</span>
            </>
          )}
        </p>
      )}
      {looking && watch?.paused && (
        <p className={m.quiet}>
          {t('state.paused')}{' '}
          <button type="button" className={m.link} onClick={onAgain}>
            {t('card.again')}
          </button>
        </p>
      )}
      {phase === 'done' && <p className={m.good}>{t('state.done', { amount, chain })}</p>}
      {phase === 'partly' && <p className={m.bad}>{t('state.partly', { amount, why: view?.error ?? '—' })}</p>}
      {phase === 'failed' && (
        <p className={m.bad}>
          {view?.error ? t('state.failed', { why: view.error }) : t('state.failedBare')} {balanceSame(kept, balance) ? t('state.same', { amount: usd(balance ?? 0) }) : t('state.check')}
        </p>
      )}
      {phase === 'notSent' && <p className={m.bad}>{t('state.notSent', { amount: usd(balance ?? 0) })}</p>}
      {phase === 'noRecord' && <p className={m.bad}>{t('state.noRecord')}</p>}
      {settled && (
        <button type="button" className={m.back} onClick={onDone}>
          {t('state.close')}
        </button>
      )}
    </div>
  );
}
