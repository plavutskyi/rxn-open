'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { aggAccountAgain, onAggAccountAgain } from '@/lib/predictions/agg-again';
import { useAggBalance, useAggStatus } from '@/lib/predictions/agg-feed';
import { aggOrderHeld, aggOrderSettled, checkAggOrder, clearAggOrder, ownFillEnded, ownFillStarted, refusalWhy, sendAggOrder, useAggOrder, type AggOrder } from '@/lib/predictions/agg-order';
import { useAggOrderLine } from '@/lib/predictions/agg-order-line';
import { quoteLine, venueName, type AggQuote } from '@/lib/predictions/agg-event';
import { filledOf, readOrders, type Custody, type StepKind } from '@/lib/predictions/agg-custody';
import { readBooks, type VenueBook } from '@/lib/predictions/agg-guard';
import { heldLine } from '@/lib/predictions/agg-held';
import { paysFromOwnWallet } from '@/lib/predictions/agg-money';
import { downToCent } from '@/engine/agg-fit';
import { cents } from '@/lib/predictions/chance';
import { usePredictions } from '@/lib/predictions/store';
import { HL } from '@/lib/network';
import { useWallet } from '@/lib/wallet/store';
import { errorOf, fillOwn, hexOf, post, toPolygon } from './agg-own';
import { agentNeeded, declined, ensureAgent, heldAgent, turnOffAgent, type Agent } from './agg-signer';

/** The ticket's own looks, passed in: this file stays out of the Predictions tab's folder (`tests/predictions.test.mjs`). */
export type AggClasses = Readonly<{ act: string; note: string; done: string; more: string }>;

/**
 * An AGG event's account and order, behind the trading door:
 *
 * - **Sign in** — the wallet signs AGG's sign-in (SIWE) for this site: words only, no transaction, no approval. Past
 *   AGG's threshold of sign-ins at once, AGG asks for its check first: «Quick check» opens it in a window of its own
 *   (`/agg-check`), the only page with a script from another site, and its token starts the sign-in again.
 * - **Review** — the live quote for the signed-in wallet, its line and fees; **Confirm** is the person's own click, and
 *   only then is the order sent; how it fills is read until it ends (`lib/predictions/agg-order.ts`), outside this
 *   component: drawn again meanwhile, the ticket shows the same order. While its state is not known, no buy is offered,
 *   only «Check again»; once it ends, the account is read again everywhere it shows (`lib/predictions/agg-again.ts`).
 * - **The account** — the balance at AGG, and while trading is open the address to send USDC to, on the chains AGG names.
 *
 * Nothing here holds a key: the session is the person's own cookie, sealed by the server.
 *
 * **From the person's own wallet** (where the deployment says `selfCustody`): the quote is priced against the
 * wallet's own balances — its Hyperliquid account, its EVM chains — and on Confirm the fill asks the wallet to sign each
 * step, here, one by one, until it ends (`lib/predictions/agg-custody.ts`). Each prompt is named for what it asks (the
 * order, a fee, an approval). Hyperliquid orders, which browser wallets cannot sign, are signed by an agent key named
 * `agg` the wallet approves once for 90 days — said in full before the person confirms; it is kept sealed in this
 * browser, can trade the whole account and cannot move money, and the account line turns it off. Once anything was
 * handed to AGG the page never says «not sent»: it reads AGG's state until the run ends and says that. A managed
 * balance that covers the order is spent first, so money already there is never stuck.
 */

const NETWORK: 'mainnet' | 'testnet' = HL.network === 'testnet' ? 'testnet' : 'mainnet';

const API = '/api/predictions/agg';
const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** The server's `fit` read whole, or nothing: what the Polymarket wallet holds and the sum that fits, each a figure or null. */
const readFit = (raw: unknown): Readonly<{ haveUsd: number | null; spendUsd: number | null }> | null => {
  const f = raw as { haveUsd?: unknown; spendUsd?: unknown } | null | undefined;
  if (!f || typeof f !== 'object') return null;
  const figure = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1_000_000 ? v : null);
  return { haveUsd: figure(f.haveUsd), spendUsd: figure(f.spendUsd) };
};

/** AGG's check in a window of its own; its token, or null if the window closed without one. */
function runCheck(siteKey: string): Promise<string | null> {
  return new Promise((resolve) => {
    const popup = window.open(`/agg-check?k=${encodeURIComponent(siteKey)}`, 'rxn-agg-check', 'popup,width=420,height=560');
    if (!popup) return resolve(null);
    const done = (token: string | null) => {
      window.removeEventListener('message', heard);
      clearInterval(closed);
      resolve(token);
    };
    const heard = (e: MessageEvent) => {
      const data = e.data as { type?: unknown; token?: unknown } | null;
      if (e.origin === location.origin && e.source === popup && data?.type === 'rxn-agg-check' && typeof data.token === 'string') done(data.token);
    };
    const closed = setInterval(() => popup.closed && done(null), 500);
    window.addEventListener('message', heard);
  });
}

type Account = Readonly<{ balance?: { availableUsd?: number; cashUsd?: number }; deposit?: { state?: string; address?: string; chains?: readonly { chainId: number; name: string }[] } | null }>;

/** The `agg` agent this browser holds, and its «Turn off»: the person sees it can trade and ends it in one signature. */
function AgentLine({ wallet, s, reread }: { wallet: string; s: AggClasses; reread: number }) {
  const t = useT('predictions');
  const provider = useWallet((st) => st.wallet?.provider ?? null);
  const [held, setHeld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    void heldAgent(wallet, NETWORK).then((a) => !gone && setHeld(a !== null));
    return () => {
      gone = true;
    };
  }, [wallet, reread]);
  if (!held && !said) return null;
  const off = async () => {
    if (!provider || busy) return;
    setBusy(true);
    try {
      await turnOffAgent(provider, wallet, { api: HL.api, network: NETWORK });
      setHeld(false);
      setSaid(t('self.turnedOff'));
    } catch (error) {
      void error;
      setSaid(t('self.notTurnedOff'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.note}>
      {held && <span>{t('self.agentOn')}</span>}
      {held && (
        <button type="button" className={s.more} style={{ whiteSpace: 'nowrap', flex: 'none' }} disabled={busy} onClick={() => void off()}>
          {t('self.turnOff')}
        </button>
      )}
      {said && <span role="status">{said}</span>}
    </div>
  );
}

function AccountLine({ wallet, trading, s, reread, ownWallet = false }: { wallet: string; trading: boolean; s: AggClasses; reread: number; ownWallet?: boolean }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [copied, setCopied] = useState(false);
  const t = useT('predictions');
  /* A trade that ended anywhere on the page: the balance read again, at once and a moment later. */
  const [again, setAgain] = useState(0);
  useEffect(() => onAggAccountAgain(() => setAgain((n) => n + 1)), []);
  useEffect(() => {
    let gone = false;
    void fetch(`${API}/account?wallet=${wallet}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<Account>) : null))
      .then((a) => {
        if (gone) return;
        setAccount(a);
        /* The ticket's quick sums are cut to this balance. */
        const free = a?.balance?.availableUsd;
        useAggBalance.getState().set(wallet, typeof free === 'number' && Number.isFinite(free) ? free : null);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [wallet, reread, again]);
  const available = account?.balance?.availableUsd;
  const deposit = account?.deposit;
  /* Trading from the wallet itself: the old balance is shown only while money is in it, to take out; nothing new goes in. */
  if (ownWallet && !(typeof available === 'number' && available >= 0.01)) return null;
  return (
    <div className={s.note}>
      <span>{t('agg.balance', { amount: typeof available === 'number' ? usd(available) : '—' })}</span>
      {trading && !ownWallet && deposit?.state === 'ready' && deposit.address && (
        <button
          type="button"
          className={s.more}
          onClick={() => {
            void navigator.clipboard?.writeText(deposit.address!).then(() => setCopied(true));
          }}
          title={t('agg.sendTo', { chains: (deposit.chains ?? []).map((c) => c.name).join(', '), address: deposit.address })}
        >
          {copied ? t('agg.copied') : t('agg.deposit', { chains: (deposit.chains ?? []).map((c) => c.name).join(', ') })}
        </button>
      )}
    </div>
  );
}

/**
 * `money` — with the account's money on the page, the mode the ticket shows (`appMode`): the managed quote and the order
 * carry it, and the server sends nothing in another; a quote priced in another mode stops at Review with `changed`. The
 * confirm button keeps the ticket's `tag` («Paper»). `cardShowsBalance` — the money card above says the balance: the old
 * account line is neither drawn nor read.
 */
type AggMoneyMode = Readonly<{ appMode: 'live' | 'paper'; tag: string | null; changed: string; cardShowsBalance?: boolean }>;

/** An order out whose end is not known yet, in place of the buy: filling, or not known — with «Check again». */
function HeldOrder({ order, s }: { order: AggOrder; s: AggClasses }) {
  const tm = useT('predictMoney');
  if (order.state !== 'unknown') {
    return (
      <button type="button" className={s.act} disabled data-testid="agg-order-filling">
        {tm('ticket.filling')}
      </button>
    );
  }
  return (
    <>
      <p className={s.done} role="status" data-testid="agg-order-unknown">
        {tm('ticket.open')}
      </p>
      <button type="button" className={s.more} disabled={order.checking} onClick={() => void checkAggOrder()}>
        {order.checking ? tm('ticket.checking') : tm('ticket.checkAgain')}
      </button>
    </>
  );
}

/**
 * A buy from the person's own wallet that filled, as the ticket says it: the shares, what they took, the average a share
 * — each by AGG's word on the fill where it states it, and marked an estimate (`≈`, from the quote) where it does not.
 */
type Bought = Readonly<{ shares: number; usd: number; average: number | null; sharesSaid: boolean; usdSaid: boolean }>;

/**
 * `onSum` — the ticket's own sum set from here: a buy its wallets do not cover is offered the sum that fits what the
 * person's Polymarket wallet holds, and one tap sets it and asks again. `eventId` — AGG's id of the event on screen:
 * the server reads in it the venue's own token of the outcome bought, and the guard holds every order to it. `side` —
 * the side bought, as the ticket names it, and `onPosition` — the way to the position, for the card a filled buy shows.
 */
export default function AggTrade({ outcomeId, eventId = null, spendUsd, quote, label, classes: s, money, onSum, side = null, onPosition }: { outcomeId: string; eventId?: string | null; spendUsd: number; quote: AggQuote | null; label: string; classes: AggClasses; money?: AggMoneyMode; onSum?: (usd: number) => void; side?: string | null; onPosition?: () => void }) {
  const status = useAggStatus((st) => st.status);
  const t = useT('predictions');
  const tm = useT('predictMoney');
  const wallet = useWallet((st) => st.wallet);
  const address = useWallet((st) => st.address);
  const chainId = useWallet((st) => st.chainId);
  const [step, setStep] = useState<'idle' | 'signing' | 'check' | 'review' | 'sending'>('idle');
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [words, setWords] = useState<string | null>(null);
  const [live, setLive] = useState<AggQuote | null>(null);
  /* From the person's own wallet: the quote's warnings, and which step of the signing the fill is on. A
     managed balance that covers the order is spent first: money already at AGG is never stuck behind the switch. */
  const managed = useAggBalance((st) => (address && st.wallet === address.toLowerCase() ? st.usd : null));
  const ownWallet = paysFromOwnWallet(status, managed, spendUsd);
  const [custody, setCustody] = useState<Custody | null>(null);
  /* A buy its wallets do not cover: what the person's Polymarket wallet holds, and the sum that fits it (`engine/agg-fit.ts`). */
  const [fit, setFit] = useState<Readonly<{ haveUsd: number | null; spendUsd: number | null }> | null>(null);
  const [signingStep, setSigningStep] = useState<'agent' | 'venue' | StepKind | null>(null);
  /* What the step in sight moves and to whom, as the wallet will show it: «→ 0x12ab…cd34 · ≤ $5.04». */
  const [stepDetail, setStepDetail] = useState<string | null>(null);
  /* Before Confirm: whether this fill asks the wallet to approve the `agg` agent first — said in full, not on a button. */
  const [agentAsk, setAgentAsk] = useState(false);
  /* The route's venues' published contracts, as the quote brought them: every step is held to them. */
  const [books, setBooks] = useState<readonly VenueBook[]>([]);
  /* A buy from the wallet that filled: said on the ticket at once, with the way to the position, before any list catches up. */
  const [bought, setBought] = useState<Bought | null>(null);
  const signed = status?.wallet && address ? status.wallet === address.toLowerCase() : false;
  /*
   * This wallet's managed order, as the order's own store follows it: one not known holds the buy; one that ended says
   * how on the ticket of its outcome.
   */
  const order = useAggOrder((st) => st.order);
  const mine = order && address && order.wallet === address.toLowerCase() ? order : null;
  const held = aggOrderHeld(mine, address);
  const orderLine = useAggOrderLine(mine && aggOrderSettled(mine) && mine.outcomeId === outcomeId ? mine : null);
  /* A refusal in the page's language where the route marks it (AGG's mode); otherwise the route's own words. */
  const refusal = (body: Record<string, unknown>, fallback: string) => {
    const why = refusalWhy(body);
    return why === 'mode-changed' ? tm('ticket.changed') : why === 'mode-unknown' ? tm('ticket.unread') : errorOf(body, fallback).message;
  };
  /* An order out keeps its words on screen whatever is typed meanwhile; the status read stops with the ticket. */
  const sending = useRef(false);
  const mounted = useRef(true);
  const [reread, setReread] = useState(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (sending.current) return;
    setStep('idle');
    setLive(null);
    setFit(null);
  }, [outcomeId, spendUsd]);
  /* The card of a buy belongs to its outcome: another outcome on the ticket, and it is gone. */
  useEffect(() => setBought(null), [outcomeId]);

  if (!status?.account) return <button type="button" className={s.act} disabled>{t('tab.tradingSoon')}</button>;
  if (!wallet || !address) return <p className={s.note}>{t('agg.connect')}</p>;

  const signIn = async (token?: string) => {
    setWords(null);
    setStep('signing');
    const started = await post('auth/start', { address, chainId: chainId ?? 1, ...(token ? { turnstileToken: token } : {}) }).catch(() => null);
    if (!started) return setStep('idle'), setWords(t('agg.noAnswer'));
    if (!started.ok) {
      const e = errorOf(started.body, t('agg.notStarted'));
      if (e.code === 'CHALLENGE_REQUIRED' && (e.siteKey || process.env.NEXT_PUBLIC_AGG_TURNSTILE_SITE_KEY)) {
        setSiteKey(process.env.NEXT_PUBLIC_AGG_TURNSTILE_SITE_KEY || e.siteKey!);
        return setStep('check');
      }
      setStep('idle');
      return setWords(e.message);
    }
    let signature: unknown;
    try {
      signature = await wallet.provider.request({ method: 'personal_sign', params: [hexOf(String(started.body.message)), address] });
    } catch (error) {
      const reason = (error as { code?: unknown } | null)?.code;
      setStep('idle');
      return setWords(reason === 4001 || reason === 'ACTION_REJECTED' ? t('agg.declined') : t('agg.notSigned'));
    }
    const verified = await post('auth/verify', { message: started.body.message, signature }).catch(() => null);
    setStep('idle');
    if (!verified?.ok) return setWords(verified ? errorOf(verified.body, t('agg.notTaken')).message : t('agg.noAnswer'));
    await useAggStatus.getState().refresh();
  };

  const check = async () => {
    if (!siteKey) return;
    const token = await runCheck(siteKey);
    if (!token) return setStep('idle'), setWords(t('agg.checkClosed'));
    await signIn(token);
  };

  /** `sum` — a sum the ticket was just set to from here (`fit`): asked for at once, before the ticket's own figure catches up. */
  const review = async (sum: number = spendUsd) => {
    setWords(null);
    setFit(null);
    setBought(null);
    clearAggOrder();
    setStep('sending');
    setCustody(null);
    const q = await post(ownWallet ? 'self/quote' : 'quote', { outcomeId, side: 'buy', spendUsd: sum, wallet: address, ...(ownWallet && eventId ? { eventId } : {}), ...(money && !ownWallet ? { appMode: money.appMode } : {}) }).catch(() => null);
    const ticket = q?.ok ? (q.body.ticket as AggQuote | undefined) : undefined;
    /* More than the wallets hold: the sum that fits what the Polymarket wallet holds, offered in the person's words. */
    const short = q?.ok && ownWallet ? readFit(q.body.fit) : null;
    if (short) {
      setStep('idle');
      return setFit(short);
    }
    /* A route on a venue not yet walked from one's own wallet, or a market that could not be checked: said, nothing signed. */
    const stop = q?.ok && ownWallet ? (q.body.stop as { why?: unknown; venues?: unknown } | undefined) : undefined;
    if (stop) {
      setStep('idle');
      const where = Array.isArray(stop.venues) ? stop.venues.filter((v): v is string => typeof v === 'string').map(venueName).join(', ') : '';
      return setWords(stop.why === 'elsewhere' ? t('self.elsewhere', { venues: where || t('agg.theVenues') }) : t('self.unchecked'));
    }
    if (ownWallet && ticket && q?.body.mode === 'self') {
      /* AGG's own word on a route that cannot fill, and a balance short of it, before anything is signed. */
      if (ticket.error) {
        setStep('idle');
        return setWords(t('self.cannotFill', { why: ticket.error }));
      }
      if (ticket.short) {
        setStep('idle');
        return setWords(t('self.short'));
      }
      const read = (q.body.custody as Custody | undefined) ?? { blocking: [], feeWaived: false };
      /* What will not fill from this wallet is said before anything is signed: our words, AGG's reason after them. */
      if (read.blocking.length > 0) {
        setStep('idle');
        return setWords(t('self.blocked', { why: read.blocking.map((w) => w.message).join(' ') }));
      }
      setCustody(read);
      /* The key asked for — the first time or again (renewed, or approved in another browser): said before Confirm either way. */
      setBooks(readBooks(q.body.books));
      setAgentAsk(ticket.venues.includes('hyperliquid') && (await agentNeeded(address.toLowerCase(), { api: HL.api, network: NETWORK })));
      setLive(ticket);
      return setStep('review');
    }
    if (money && q?.ok && q.body.appMode !== undefined && q.body.appMode !== money.appMode) {
      setStep('idle');
      void useAggStatus.getState().refresh();
      return setWords(money.changed);
    }
    if (!ticket || q?.body.mode !== 'live' || ticket.error) {
      setStep('idle');
      return setWords(q && !q.ok ? refusal(q.body, t('agg.noLive')) : t('agg.noLiveAgain'));
    }
    /* Priced, but the balance is below it: the deposit comes first (the address is in the account line above). */
    if (ticket.short) {
      setStep('idle');
      return setWords(t('agg.short'));
    }
    setLive(ticket);
    setStep('review');
  };

  const confirm = async () => {
    if (!live || sending.current || held) return;
    usePredictions.getState().hold();
    sending.current = true;
    /* A fill from the wallet itself runs here: the ticket keeps this drawn until it ends. */
    if (ownWallet) ownFillStarted();
    try {
      await (ownWallet ? sendOwn(live) : send(live));
    } finally {
      sending.current = false;
      if (ownWallet) {
        ownFillEnded();
        aggAccountAgain();
      }
      if (mounted.current) setReread((n) => n + 1);
    }
  };

  /*
   * The managed order: sent and followed by the order's own store, which outlives this drawing of the ticket — what
   * comes of it is drawn from there (`held`, `orderLine`), and the account is read again when it ends.
   */
  const send = async (live: AggQuote) => {
    setStep('sending');
    await sendAggOrder({ quoteId: live.quoteId, wallet: address, outcomeId, venues: live.venues, appMode: money?.appMode ?? null });
    if (!mounted.current) return;
    setStep('idle');
    setLive(null);
  };

  /**
   * The fill from the person's own wallet: the agent first where Hyperliquid may be traded, then AGG's run, driven by
   * the loop that holds every step to the trade and never says «not sent» once anything went (`lib/predictions/agg-fill.ts`).
   */
  const sendOwn = async (live: AggQuote) => {
    if (!wallet || !address) return;
    const me = address.toLowerCase();
    setStep('sending');
    let agent: Agent | null = await heldAgent(me, NETWORK);
    if (live.venues.includes('hyperliquid')) {
      setSigningStep('agent');
      try {
        agent = await ensureAgent(wallet.provider, me, { api: HL.api, network: NETWORK });
      } catch (error) {
        setSigningStep(null);
        setStep('idle');
        return setWords(declined(error) ? t('self.declined') : t('self.agentNot'));
      }
    }
    /*
     * The wallet on Polymarket's chain before the fill starts: AGG gives the order pair 90 seconds, and a wallet asked
     * to switch, or to add Polygon, in the middle of them would spend them on that.
     */
    if (live.venues.includes('polymarket')) {
      setSigningStep('venue');
      try {
        await toPolygon(wallet.provider);
      } catch (error) {
        setSigningStep(null);
        setStep('idle');
        return setWords(declined(error) ? t('self.declined') : t('self.addChain'));
      }
    }
    /* The fill and its signatures leave from this browser, not from the server (`agg-own.ts`). */
    const run = await fillOwn({
      provider: wallet.provider,
      address,
      quoteId: live.quoteId,
      agent,
      limits: { spendUsd: live.totalUsd, askedUsd: spendUsd, ...(typeof status?.maxOrderUsd === 'number' ? { maxUsd: status.maxOrderUsd } : {}), ...(typeof status?.feeBips === 'number' ? { feeBips: status.feeBips } : {}), venues: live.venues, books },
      words: { region: t('self.region'), notTaken: t('agg.orderNotTaken') },
      alive: () => mounted.current,
      step: (kind, detail) => {
        setSigningStep(kind);
        setStepDetail(detail ?? null);
      },
    });
    const ended = run.end;
    const heldStep = run.held;
    setSigningStep(null);
    setStepDetail(null);
    setStep('idle');
    setLive(null);
    /*
     * Filled: what was bought, by what the fill did — the shares AGG says filled, what they took and the average a share
     * from them; where AGG states none, the quote's figures, marked as estimates.
     */
    if (ended.kind === 'filled' && mounted.current) {
      const got = filledOf(readOrders(run.last?.orders));
      const shares = got.shares ?? live.shares;
      const forShares = got.usd ?? live.details.find((d) => d.id === 'contracts')?.usd ?? null;
      setBought({ shares, usd: got.usd ?? live.totalUsd, average: shares > 0 && forShares !== null ? forShares / shares : null, sharesSaid: got.shares !== null, usdSaid: got.shares !== null && got.usd !== null });
      return setWords(null);
    }
    const venues = live.venues.map(venueName).join(', ') || t('agg.theVenue');
    const moved = 'fundsMoved' in ended && ended.fundsMoved ? ` ${t('self.fundsMoved')}` : '';
    setWords(
      ended.kind === 'filled'
        ? t('agg.filled', { venues })
        : ended.kind === 'partly'
          ? `${t('agg.partly')}${moved}`
          : ended.kind === 'notFilled'
            ? `${ended.error ? t('agg.notFilledWhy', { error: ended.error }) : t('agg.notFilled')}${moved}`
            : ended.kind === 'declined'
              ? ended.onChain ? t('self.declinedOnChain') : t('self.declined')
              : ended.kind === 'addChain'
                ? t('self.addChain')
                : ended.kind === 'cannot'
                  ? ended.refusal ? `${t('self.refused')}${heldStep ? ` (${heldLine(heldStep)})` : ''}` : t('self.cannot')
                  : ended.kind === 'notStarted' || ended.kind === 'refused'
                    ? (ended.message ?? t('agg.orderUnknown'))
                    : `${t('self.unknownEnd')}${moved}`,
    );
  };

  return (
    <>
      {!signed ? (
        step === 'check' ? (
          <button type="button" className={s.act} onClick={() => void check()}>
            {t('agg.quickCheck')}
          </button>
        ) : (
          <button type="button" className={s.act} disabled={step === 'signing'} onClick={() => void signIn()}>
            {step === 'signing' ? t('agg.signing') : t('agg.signIn')}
          </button>
        )
      ) : held && mine ? (
        <HeldOrder order={mine} s={s} />
      ) : !status.trading ? (
        <button type="button" className={s.act} disabled>
          {t('tab.tradingSoon')}
        </button>
      ) : step === 'review' && live ? (
        <>
          <p className={s.note}>{quoteLine(live, { t })}</p>
          {/* From the person's own wallet: where it is paid from, and RXN's fee only where it is taken. */}
          {ownWallet && <p className={s.note}>{custody?.feeWaived ? `${t('self.from')} · ${t('self.feeWaived')}` : t('self.from')}</p>}
          {/* The agent the wallet is about to approve, in full, before the person confirms. */}
          {ownWallet && agentAsk && <p className={s.note}>{t('self.agentAsk')}</p>}
          <button type="button" className={s.act} onClick={() => void confirm()}>
            {t('agg.confirm', { total: usd(live.totalUsd) })}
            {money?.tag ? ` · ${money.tag}` : ''}
          </button>
          <button type="button" className={s.more} onClick={() => (setStep('idle'), setLive(null))}>
            {t('agg.back')}
          </button>
        </>
      ) : fit && step === 'idle' ? (
        <>
          <p className={s.note} role="status" data-testid="agg-fit">
            {fit.spendUsd !== null && fit.haveUsd !== null ? t('self.fit', { have: usd(downToCent(fit.haveUsd)), fit: usd(fit.spendUsd) }) : fit.haveUsd !== null ? t('self.fitNone', { have: usd(downToCent(fit.haveUsd)) }) : t('self.short')}
          </p>
          {fit.spendUsd !== null && onSum ? (
            <button
              type="button"
              className={s.act}
              onClick={() => {
                const sum = fit.spendUsd!;
                onSum(sum);
                void review(sum);
              }}
            >
              {t('self.fitBuy', { fit: usd(fit.spendUsd) })}
            </button>
          ) : (
            <button type="button" className={s.more} onClick={() => setFit(null)}>
              {t('agg.back')}
            </button>
          )}
        </>
      ) : (
        <button type="button" className={s.act} disabled={step === 'sending' || !quote} onClick={() => void review()}>
          {step === 'sending' ? (signingStep === 'agent' ? t('self.agent') : signingStep === 'venue' ? t('self.waiting') : signingStep ? `${t(`self.step.${signingStep}`)}${stepDetail ? ` ${stepDetail}` : ''}` : t('agg.reading')) : label}
        </button>
      )}
      {step === 'check' && <p className={s.note}>{t('agg.checkFirst')}</p>}
      {bought && (
        <div className={s.done} role="status" data-testid="agg-bought" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span>
            <b>{t('self.bought', { shares: `${bought.sharesSaid ? '' : '≈'}${bought.shares.toLocaleString('en-US', { maximumFractionDigits: 2 })}`, side: side ?? '' })}</b>
            {` · ${bought.usdSaid ? '' : '≈'}${usd(bought.usd)}`}
            {bought.average !== null && bought.average > 0 && bought.average < 1 ? ` · ${t('self.boughtAverage', { price: `${bought.usdSaid ? '' : '≈'}${cents(bought.average)}` })}` : ''}
          </span>
          {onPosition && (
            <button type="button" className={s.more} style={{ whiteSpace: 'nowrap', flex: 'none' }} onClick={onPosition}>
              {t('self.toPosition')}
            </button>
          )}
        </div>
      )}
      {(words ?? orderLine) && (
        <p className={s.done} role="status" data-testid={words ? undefined : 'agg-order-line'}>
          {words ?? orderLine}
        </p>
      )}
      {signed && !money?.cardShowsBalance && <AccountLine wallet={address.toLowerCase()} trading={status.trading} s={s} reread={reread} ownWallet={ownWallet} />}
      {signed && status.selfCustody === true && <AgentLine wallet={address.toLowerCase()} s={s} reread={reread} />}
    </>
  );
}
