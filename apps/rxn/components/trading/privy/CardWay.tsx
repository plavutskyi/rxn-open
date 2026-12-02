'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { inAndroidApp } from '@/lib/app-shell';
import { fetchBalances } from '@/lib/bridge/client';
import { openHere } from '@/lib/deposit/closed-here';
import { freshCheck } from '@/lib/deposit/one-tap';
import { CARD_SOURCE, RELAY_EVM } from '@/lib/deposit/relay';
import { fetchQuote, readStatus, runSteps, settled, type PageQuote } from '@/lib/deposit/route';
import { DEPOSITS } from '@/lib/deposits';
import { BRIDGE, HL } from '@/lib/network';
import { agentReady } from '@/lib/trading/key';
import { orderBuilder } from '@/lib/trading/order';
import { accessOf, useTrading, type Access } from '@/lib/trading/store';
import { useFundsIn } from '@/lib/wallet/funds-in';
import { cardProviders, cardSignedIn, cardSignIn, cardUrl, meldUrl } from '@/lib/wallet/privy/card';
import { grantPermit } from '@/lib/wallet/privy/consent';
import { keepPending, pendingCard, type PendingCard } from '@/lib/wallet/privy/pending';
import { protect } from '@/lib/wallet/privy/second';
import { isPrivyWallet, type CardCurrency, type CardProvider } from '@/lib/wallet/privy/shape';
import { problemText, useWallet, walletError } from '@/lib/wallet/store';
import { CARD_AMOUNTS, CARD_FIRST, CARD_MAX, cardLandsUsd, cardLeastUsd, cardMoveUnits, cardProblem, cardUnits, hlUsdcUnits, moveCostUsd, unitsToUsd, usdcText } from '../../../engine/card-deposit.ts';
import { Info } from '../../Info';
import { isOwner } from '../DepositParts';
import { usd } from '../parts';
import { standUp, toTicket } from '../QuickDeposit';
import q from '../quick.module.css';
import s from '../trading.module.css';
import k from './privy.module.css';

/** Bold words inside a sentence of the dictionary (`<b>…</b>`). */
const bold = { b: (words: string) => <strong>{words}</strong> };

const QUOTE_AFTER_MS = 600;
/** How often the wallet's USDC is read while a purchase is waited for. */
const WATCH_EVERY_MS = 8_000;
const STATUS_EVERY_MS = 3_000;
/** Past this, the card says the move is still on its way. */
const SLOW_MS = 180_000;

/** The access steps where turning trading on is what is left. */
const ENABLE_LEFT: readonly Access[] = ['off', 'replaced', 'fee'];

/** A card provider's name, as each language writes it. */
const NAME: Readonly<Record<CardProvider, string>> = { moonpay: 'MoonPay', meld: 'Meld' };
const CURRENCIES: readonly CardCurrency[] = ['USD', 'EUR'];

/** Dollars as the card says them: whole when whole, cents otherwise. */
const dollars = (v: number | null | undefined) => usd(v, v === null || v === undefined || !Number.isInteger(v) ? 2 : 0);

/** Whether this site says the visitor is where RXN is offered: asked once a page. A place it could not read is «no». */
let openOnce: Promise<boolean> | null = null;
const openPlace = (): Promise<boolean> => (openOnce ??= openHere());

/** The wallet's USDC on Arbitrum in whole units, through this site's server; null when it could not be read. */
async function readUsdc(owner: string, signal?: AbortSignal): Promise<bigint | null> {
  const balances = await fetchBalances(CARD_SOURCE.chainId, owner, [{ address: CARD_SOURCE.currency, decimals: CARD_SOURCE.decimals }], signal).catch(() => null);
  if (!balances) return null;
  const raw = balances[CARD_SOURCE.currency] ?? balances[CARD_SOURCE.currency.toLowerCase()] ?? '0';
  return /^\d{1,30}$/.test(raw) ? BigInt(raw) : null;
}

/** A quote of the move as `freshCheck` reads one: whose account, what goes in, what arrives and the least of it. */
const checked = (quote: PageQuote, units: bigint, owner: string): Parameters<typeof freshCheck>[1] => ({ recipient: owner, from: { units: units.toString() }, to: { units: hlUsdcUnits(quote.receive), min: hlUsdcUnits(quote.receiveMin) } }) as Parameters<typeof freshCheck>[1];

type Run =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'signing'; quote: PageQuote }>
  | Readonly<{ kind: 'arriving'; quote: PageQuote }>
  | Readonly<{ kind: 'landing'; quote: PageQuote }>
  | Readonly<{ kind: 'enabling'; quote: PageQuote; arrived: number }>
  | Readonly<{ kind: 'enableFailed'; quote: PageQuote; arrived: number }>;

type StepState = 'waiting' | 'active' | 'done' | 'failed';

/**
 * The deposit window's card way, only in a build with `RXN_PRIVY` (`../Deposit.tsx`): USDC bought by card into
 * the person's own wallet on Arbitrum, then — on the person's press, for the amount on the button — moved to their
 * Hyperliquid account by one signature and no gas, trading turned on in the same flow, and the ticket opened with the
 * money as its margin.
 *
 * - **Before paying** every figure RXN can know is on screen: what is bought, what the move costs (this site's own quote
 *   for this wallet — a new Hyperliquid account's first move carries the venue's one-time dollar), what lands on the
 *   account. The card provider's fee is its own and is shown in its window before the person pays.
 * - **While paying** the provider's window is its own — the phone's browser in RXN for Android — and the card watches the
 *   wallet's USDC, not that window.
 * - **Once the USDC is in the wallet** nothing moves by itself, on this visit or a later one: the card says what arrived
 *   and offers «Move $X and trade». What moves is what was bought — the wallet's growth since the person went to pay —
 *   and never more than one card purchase may be (`cardMoveUnits`); the price is asked again at the press and signed only
 *   when it is no worse than the one on screen (`freshCheck`). The press grants the email wallet one authorization, for
 *   exactly that amount (`lib/wallet/privy/consent.ts`); anything else it is asked to sign is shown in RXN's own window.
 *
 * - **An email wallet not protected yet** buys nothing: the card is «Protect your wallet» — one sentence, one button —
 *   and the window's other first card steps aside for it (`onBusy`); money goes in only once the second step is there.
 *
 * For an account opened with an email this is the window's first card (`first`); for every other wallet a quiet row that
 * opens it. Where the card way cannot work — a testnet build, a build without the route, a place where RXN is not
 * offered or that the site could not read, an account opened with a Solana wallet — it draws nothing and says so to the
 * window (`onShown`). While a move is under way it says that too (`onBusy`), so the window keeps this card where it is.
 */
export default function CardWay({ owner, first, onShown, onBusy }: { owner: string; first: boolean; onShown?: (shown: boolean) => void; onBusy?: (busy: boolean) => void }) {
  const t = useT('privy');
  const w = useT('wallet');
  const tb = useT('bridge');
  const wallet = useWallet((st) => st.wallet);
  const chainId = useWallet((st) => st.chainId);
  const email = isPrivyWallet(wallet?.info.id);
  const solana = typeof wallet?.solana === 'function';
  const unified = useTrading((st) => st.profile?.mode === 'unified');
  const needKey = useTrading((st) => !st.profile || !agentReady(st.agent, st.profile.agents));
  const needFee = useTrading((st) => !!st.config?.builder && orderBuilder(st.config.builder, st.profile?.builderApproved ?? null) === null);
  const enableStep = useTrading((st) => st.step);
  const storeNote = useTrading((st) => st.note);

  const offered = HL.network === 'mainnet' && HL.trading && BRIDGE && DEPOSITS.includes('route') && !solana;
  const [place, setPlace] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    if (offered) void openPlace().then((yes) => live && setPlace(yes));
    return () => {
      live = false;
    };
  }, [offered]);
  const here = offered && place === true;
  /* An email wallet with no second step: protected before any money goes in, wherever the card way stands — the window
     shows nothing else then (`lib/wallet/funds-in.ts`). */
  const unprotected = !useFundsIn();
  /* The card providers Privy's configuration of the app allows: none unless Privy asks the authenticator's code for every
     wallet operation (`lib/wallet/privy/shape.ts` `cardProvidersOf`). Read once the card way is open. */
  const [providers, setProviders] = useState<readonly CardProvider[] | null>(null);
  const closedByPrivy = providers !== null && providers.length === 0;
  useEffect(() => onShown?.(unprotected || (offered && place !== false && !closedByPrivy)), [unprotected, offered, place, closedByPrivy, onShown]);

  const [open, setOpen] = useState(false);
  const [text, setText] = useState(String(CARD_FIRST));
  const [quote, setQuote] = useState<PageQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [pending, setPending] = useState<PendingCard | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [link, setLink] = useState<string | null>(null);
  /* Whether the provider's window was opened for this purchase: until it is, the link to it is the card's one action. */
  const [opened, setOpened] = useState(true);
  /* The person chose to buy more rather than move what the wallet holds. */
  const [more, setMore] = useState(false);
  /* Whose window the purchase opens, and — for Meld — the currency the person pays in. */
  const [chosen, setChosen] = useState<CardProvider>('moonpay');
  const [currency, setCurrency] = useState<CardCurrency>('USD');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<Run>({ kind: 'idle' });
  const [late, setLate] = useState(false);
  const pressing = useRef(false);
  const moving = run.kind !== 'idle';
  useEffect(() => onBusy?.(moving || unprotected), [moving, unprotected, onBusy]);
  /* Whether Privy knows who asks for the card: an email account always; a wallet of the browser once it signed one text. */
  const [known, setKnown] = useState(email);

  /* A purchase this browser waits for, and what the wallet holds now: read when the card comes up. */
  useEffect(() => {
    if (!here) return;
    setPending(pendingCard(owner, Date.now(), localStorage));
    const ctrl = new AbortController();
    void readUsdc(owner, ctrl.signal).then((units) => !ctrl.signal.aborted && setBalance(units));
    return () => ctrl.abort();
  }, [here, owner]);

  /* What a press may move: what was bought — or, with no purchase waited for, what an email account's wallet holds. */
  const held = cardMoveUnits(balance, pending ? BigInt(pending.before) : null, first && !more);
  const typed = cardUnits(text);
  const units = held ?? typed;
  const active = first || open || pending !== null;
  const cost = quote && units !== null ? moveCostUsd(unitsToUsd(units), quote.receive) : null;
  const problem = cardProblem(typed, held === null ? cost : null);
  const waiting = pending !== null && held === null;

  /* The move's cost for the amount on screen — the one typed, or the one that arrived: this site's own quote. */
  const asked = units?.toString() ?? null;
  useEffect(() => {
    setQuote(null);
    if (!here || !active || asked === null || run.kind !== 'idle' || waiting) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setQuoting(true);
      const answer = await fetchQuote({ source: CARD_SOURCE.id, amount: usdcText(BigInt(asked)), owner: owner.toLowerCase(), sender: owner.toLowerCase(), unified }, ctrl.signal).catch(() => null);
      if (ctrl.signal.aborted) return;
      setQuoting(false);
      setQuote(answer && !('error' in answer) ? answer : null);
    }, QUOTE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setQuoting(false);
    };
  }, [here, active, asked, owner, unified, run.kind, waiting]);

  useEffect(() => {
    if (!here || !active || providers !== null) return;
    let live = true;
    void cardProviders().then(
      (allowed) => live && setProviders(allowed),
      () => live && setProviders([]),
    );
    return () => {
      live = false;
    };
  }, [here, active, providers]);
  /* The provider the purchase opens: the one chosen while it is allowed, else the first allowed. */
  const provider: CardProvider | null = providers === null ? null : providers.includes(chosen) ? chosen : (providers[0] ?? null);
  const providerName = NAME[provider ?? 'moonpay'];

  useEffect(() => {
    if (email) return setKnown(true);
    if (!here || !active) return;
    let live = true;
    void cardSignedIn(owner).then(
      (yes) => live && setKnown(yes),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [here, active, email, owner]);

  /** A wallet of the browser makes itself known to Privy: one text signed, nothing sent — the card's window opens on the next press. */
  const signFirst = async () => {
    if (pressing.current) return;
    pressing.current = true;
    setBusy(true);
    setError(null);
    try {
      const provider = useWallet.getState().wallet?.provider;
      if (!provider) throw new Error('No wallet.');
      await cardSignIn(provider, owner, chainId ?? 1);
      setKnown(true);
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      setError(code === 4001 || code === 'ACTION_REJECTED' ? problemText(w, { kind: 'declined' }) : t('card.unavailable'));
    } finally {
      pressing.current = false;
      setBusy(false);
    }
  };

  /** Trading on, in the same flow: as many signatures as are left; then the ticket. */
  const turnOn = async (done: PageQuote, arrived: number) => {
    const provider = useWallet.getState().wallet?.provider;
    if (!provider || !isOwner(owner)) return;
    if (ENABLE_LEFT.includes(accessOf(useTrading.getState()))) {
      setRun({ kind: 'enabling', quote: done, arrived });
      await useTrading.getState().enable(provider);
      if (!isOwner(owner)) return;
      if (accessOf(useTrading.getState()) !== 'ready') return setRun({ kind: 'enableFailed', quote: done, arrived });
    }
    toTicket(arrived, w('quick.inTicket', { usd: dollars(arrived) }));
  };

  /** The money is on the account: Hyperliquid knows it, then trading is turned on. Not the effect's own — it outlives the state that started it. */
  const landed = async (done: PageQuote) => {
    setRun({ kind: 'landing', quote: done });
    keepPending(null, localStorage);
    setPending(null);
    void readUsdc(owner).then((now) => now !== null && setBalance(now));
    await standUp(owner);
    if (isOwner(owner)) await turnOn(done, done.receive);
  };

  /**
   * The person's press on «Move $X and trade»: the amount on the button to the Hyperliquid account — this site's quote
   * asked again and held to the one on screen, one signature and no gas, followed until it lands.
   */
  const move = async (amount: bigint, shown: PageQuote, press: MouseEvent) => {
    if (pressing.current || run.kind !== 'idle' || !press.nativeEvent.isTrusted) return;
    pressing.current = true;
    setError(null);
    try {
      const provider = useWallet.getState().wallet?.provider;
      if (!provider || !isOwner(owner)) return;
      const fresh = await fetchQuote({ source: CARD_SOURCE.id, amount: usdcText(amount), owner: owner.toLowerCase(), sender: owner.toLowerCase(), unified }).catch(() => null);
      if (!fresh || 'error' in fresh) return setError(t('card.noRoute'));
      /* A wallet opened with an email holds no coin for gas: only the one signature goes, never a transaction it cannot pay for. */
      if (email && fresh.steps.some((step) => step.kind !== 'evm-sign')) return setError(t('card.noRoute'));
      /* The price at the press against the price on the button: worse is shown first, and signed only on another press. */
      const check = freshCheck(checked(shown, amount, owner), checked(fresh, amount, owner), amount, owner);
      if (check === 'changed') return setError(t('card.noRoute'));
      if (check === 'moved') {
        setQuote(fresh);
        return setError(tb('moved', { amount: dollars(fresh.receive) }));
      }
      /* The press lets the email wallet sign one authorization: Circle's USDC on Arbitrum, to Relay's own proxies, this
         amount — with the nonce of this very order, the one checked here: the proxy pays whichever order a nonce names. */
      const permitStep = fresh.steps.find((step) => step.kind === 'evm-sign');
      const nonce = permitStep?.kind === 'evm-sign' ? permitStep.typed.message.nonce : null;
      if (email && typeof nonce !== 'string') return setError(t('card.noRoute'));
      if (typeof nonce === 'string') grantPermit({ token: CARD_SOURCE.currency, chainId: CARD_SOURCE.chainId, to: RELAY_EVM[CARD_SOURCE.chainId]?.proxies ?? [], units: amount, nonce }, press.nativeEvent);
      setRun({ kind: 'signing', quote: fresh });
      try {
        await runSteps(fresh, { evm: provider, owner: owner.toLowerCase(), solana: null }, () => {});
        setRun({ kind: 'arriving', quote: fresh });
      } catch (e) {
        setRun({ kind: 'idle' });
        const own = e instanceof Error && e.message && !/^deposit step/.test(e.message) && (e as { code?: unknown }).code === undefined;
        setError(own ? (e as Error).message : problemText(w, walletError(e)));
      }
    } finally {
      pressing.current = false;
    }
  };

  /* A purchase waited for: the wallet's USDC is read until it grows. Nothing moves by itself — the card then offers the move. */
  const watching = here && waiting && run.kind === 'idle';
  useEffect(() => {
    if (!watching) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const now = await readUsdc(owner);
      if (!live) return;
      if (now !== null) setBalance(now);
      timer = setTimeout(look, WATCH_EVERY_MS);
    };
    void look();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [watching, owner]);

  /* Once the move is signed: followed until it lands, the account stood up, trading turned on, the ticket. */
  const following = run.kind === 'arriving' ? run.quote : null;
  useEffect(() => {
    if (!following) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const status = await readStatus(following.requestId);
      if (!live) return;
      if (status && settled(status.status)) {
        if (status.status !== 'success') {
          setRun({ kind: 'idle' });
          setError(t(status.status === 'refund' ? 'card.refunded' : 'card.failed'));
          return;
        }
        void landed(following);
        return;
      }
      timer = setTimeout(look, STATUS_EVERY_MS);
    };
    timer = setTimeout(look, STATUS_EVERY_MS);
    setLate(false);
    const slow = setTimeout(() => setLate(true), SLOW_MS);
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(slow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the order followed is what matters
  }, [following?.requestId]);

  /** To the card provider: its window is opened on the press, and its address — from Privy — put into it. */
  const pay = async () => {
    if (pressing.current || typed === null || problem !== null || provider === null) return;
    pressing.current = true;
    setBusy(true);
    setError(null);
    /* Opened now, while the press still counts as the person's own: a window opened after an answer is blocked. In RXN for
       Android no window is opened ahead: the shell gives another site to the phone's browser from a link pressed. */
    const win = inAndroidApp() ? null : window.open('', '_blank');
    try {
      const before = (await readUsdc(owner)) ?? balance ?? 0n;
      const url = provider === 'meld' ? await meldUrl(owner, typed, currency) : await cardUrl(owner, typed);
      const now: PendingCard = { owner, before: before.toString(), units: typed.toString(), at: Date.now(), ...(provider === 'meld' ? { provider } : {}) };
      keepPending(now, localStorage);
      setBalance(before);
      setPending(now);
      setLink(url);
      setOpened(win !== null);
      if (win) {
        win.opener = null;
        win.location.replace(url);
      }
    } catch (e) {
      win?.close();
      const code = (e as { code?: unknown } | null)?.code;
      setError(code === 4001 || code === 'ACTION_REJECTED' ? problemText(w, { kind: 'declined' }) : t('card.unavailable'));
    } finally {
      pressing.current = false;
      setBusy(false);
    }
  };

  const forget = () => {
    keepPending(null, localStorage);
    setPending(null);
    setLink(null);
  };

  /** «Protect my wallet»: the second step set up in RXN's own window; the card way follows once it is there. */
  const secure = async (press: MouseEvent) => {
    if (pressing.current || !press.nativeEvent.isTrusted) return;
    pressing.current = true;
    setBusy(true);
    try {
      await protect();
    } finally {
      pressing.current = false;
      setBusy(false);
    }
  };

  /* ------------------------------------------------------------ drawing -- */

  if (unprotected) {
    return (
      <section className={q.card} data-card="protect">
        <p className={q.big}>{t('protect.title')}</p>
        <p className={q.line}>{t('protect.cardLead')}</p>
        <button type="button" className={s.act} disabled={busy} data-testid="card-protect" onClick={(e) => void secure(e)}>
          {t('protect.go')}
        </button>
        <details className={k.more}>
          <summary>{t('protect.why')}</summary>
          <p>{t('protect.whyText')}</p>
        </details>
      </section>
    );
  }

  if (!here) return null;

  if (run.kind !== 'idle') {
    const shown = run.quote;
    const sign: StepState = run.kind === 'signing' ? 'active' : 'done';
    const arriving: StepState = run.kind === 'signing' ? 'waiting' : run.kind === 'arriving' || run.kind === 'landing' ? 'active' : 'done';
    const enableLeft = (needKey ? 1 : 0) + (needFee ? 1 : 0);
    const enableState: StepState = run.kind === 'enabling' ? 'active' : run.kind === 'enableFailed' ? 'failed' : 'waiting';
    return (
      <section className={q.card} data-card="run" aria-live="polite">
        <p className={q.have}>
          <span>{rich(t('card.moving', { usd: dollars(shown.receive) }), bold)}</span>
        </p>
        <ol className={q.steps}>
          <li data-state={sign}>
            <span className={q.dot} aria-hidden="true" />
            <span>
              {t('card.steps.sign')}
              {sign === 'active' && !email && <small> · {w('quick.confirmOne')}</small>}
            </span>
          </li>
          <li data-state={arriving}>
            <span className={q.dot} aria-hidden="true" />
            <span>{w('quick.arriving', { usd: dollars(shown.receive) })}</span>
          </li>
          {(enableLeft > 0 || run.kind === 'enabling' || run.kind === 'enableFailed') && (
            <li data-state={enableState}>
              <span className={q.dot} aria-hidden="true" />
              <span>
                {w('quick.enable')}
                {run.kind === 'enabling' && !email && <small> · {enableStep ? w('quick.confirm', { at: String(enableStep.at), of: String(enableStep.of) }) : w('quick.confirmOne')}</small>}
              </span>
            </li>
          )}
        </ol>
        {run.kind === 'arriving' && late && <p className={q.line}>{w('quick.slow')}</p>}
        {run.kind === 'enableFailed' && (
          <>
            {storeNote && !storeNote.ok && <p className={s.bad}>{storeNote.text}</p>}
            <button type="button" className={s.act} onClick={() => void turnOn(run.quote, run.arrived)}>
              {w('quick.enable')}
            </button>
          </>
        )}
      </section>
    );
  }

  /* USDC in the wallet to move: what a purchase brought, or what an email account's wallet holds. One press, the amount on it. */
  if (held !== null) {
    const lands = cardLandsUsd(unitsToUsd(held), cost);
    const signs = (email ? 0 : 1) + (needKey ? 1 : 0) + (needFee ? 1 : 0);
    return (
      <section className={q.card} data-card="have">
        <p className={q.big}>{t('card.have', { amount: unitsToUsd(held).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</p>
        <dl className={k.facts}>
          <div>
            <dt>{t('card.move')}</dt>
            <dd>{cost !== null ? dollars(cost) : quoting ? '…' : '—'}</dd>
          </div>
          <div>
            <dt>{t('card.lands')}</dt>
            <dd>{lands !== null ? dollars(lands) : quoting ? '…' : '—'}</dd>
          </div>
        </dl>
        <button type="button" className={s.act} disabled={!quote} data-testid="card-move" onClick={(e) => quote && void move(held, quote, e)}>
          {t('card.moveGo', { usd: dollars(unitsToUsd(held)) })}
        </button>
        <p className={q.signs}>
          {email ? t('card.noGas') : t('card.afterWallet', { n: signs })}{' '}
          <Info label={t('card.afterInfoLabel')} align="end">
            {t('card.afterInfo')}
          </Info>
        </p>
        {error && <p className={s.bad}>{error}</p>}
        <button
          type="button"
          className={k.quiet}
          onClick={() => {
            forget();
            setMore(true);
            setOpen(true);
            setError(null);
          }}
        >
          {t('card.buyMore')}
        </button>
      </section>
    );
  }

  if (pending) {
    const paying = NAME[pending.provider ?? 'moonpay'];
    return (
      <section className={q.card} data-card="waiting" aria-live="polite">
        <p className={q.big}>{t('card.waitingTitle', { provider: paying })}</p>
        <ol className={q.steps}>
          <li data-state="active">
            <span className={q.dot} aria-hidden="true" />
            <span>{t('card.waiting')}</span>
          </li>
        </ol>
        {link && (
          <a className={opened ? k.out : s.actLink} href={link} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)}>
            {t(opened ? 'card.reopen' : 'card.openProvider', { provider: paying })}
          </a>
        )}
        <p className={q.signs}>{t('card.waitingAway')}</p>
        <button type="button" className={k.quiet} onClick={forget}>
          {t('card.cancel')}
        </button>
      </section>
    );
  }

  if (!active) {
    return (
      <button type="button" className={k.fold} onClick={() => setOpen(true)}>
        <span>{t('card.open')}</span>
        <small>{t('card.openHint')}</small>
      </button>
    );
  }

  /* Privy's configuration of the app opens no card provider: no purchase is offered (what the wallet holds still moves). */
  if (closedByPrivy) return null;

  const meld = provider === 'meld';
  /* Through Meld the amount is what the person pays: what lands is the provider's to say, after its fee. */
  const lands = typed !== null && !meld ? cardLandsUsd(unitsToUsd(typed), cost) : null;
  const least = cardLeastUsd(cost);
  const reason = problem === 'amount' ? t('card.enter') : problem === 'least' ? t('card.least', { usd: dollars(least) }) : problem === 'most' ? t('card.most', { usd: dollars(CARD_MAX) }) : null;
  return (
    <section className={q.card} data-card="form">
      <p className={q.big}>{t('card.title')}</p>
      {providers !== null && providers.length > 1 && (
        <div className={q.shares} role="group" aria-label={t('card.provider')} data-testid="card-providers">
          {providers.map((one) => (
            <button key={one} type="button" aria-pressed={provider === one} disabled={busy} onClick={() => setChosen(one)}>
              {NAME[one]}
            </button>
          ))}
        </div>
      )}
      {meld && (
        <div className={q.shares} role="group" aria-label={t('card.currency')}>
          {CURRENCIES.map((one) => (
            <button key={one} type="button" aria-pressed={currency === one} disabled={busy} onClick={() => setCurrency(one)}>
              {one}
            </button>
          ))}
        </div>
      )}
      <div className={q.amountRow}>
        <label className={`${s.field} ${q.field}`}>
          <span className="sr-only">{meld ? t('card.amountPay') : t('card.amount')}</span>
          <input inputMode="decimal" autoComplete="off" placeholder="0" value={text} disabled={busy} aria-invalid={problem !== null || undefined} onChange={(e) => setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} />
          <span className={s.unit}>{meld ? currency : 'USDC'}</span>
        </label>
        <div className={q.shares} role="group" aria-label={t('card.amount')}>
          {CARD_AMOUNTS.map((amount) => (
            <button key={amount} type="button" aria-pressed={text === String(amount)} disabled={busy} onClick={() => setText(String(amount))}>
              {amount}
            </button>
          ))}
        </div>
      </div>
      <dl className={k.facts}>
        <div>
          <dt>{t('card.fee')}</dt>
          <dd>{t('card.feeBy', { provider: providerName })}</dd>
        </div>
        <div>
          <dt>{t('card.move')}</dt>
          <dd>{cost !== null ? dollars(cost) : quoting ? '…' : '—'}</dd>
        </div>
        {!meld && (
          <div>
            <dt>{t('card.lands')}</dt>
            <dd>{lands !== null ? dollars(lands) : quoting ? '…' : '—'}</dd>
          </div>
        )}
      </dl>
      <button type="button" className={s.act} disabled={reason !== null || busy || (known && provider === null)} onClick={() => void (known ? pay() : signFirst())} data-testid="card-go">
        {reason ?? (busy ? (known ? t('card.opening', { provider: providerName }) : w('quick.confirmOne')) : known ? t('card.go') : t('card.signFirst'))}
      </button>
      <p className={q.signs}>{known ? t('card.after') : t('card.signIn')}</p>
      <p className={k.kyc}>{t('card.kyc', { provider: providerName })}</p>
      {error && <p className={s.bad}>{error}</p>}
    </section>
  );
}
