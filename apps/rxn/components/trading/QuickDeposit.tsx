'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import type { T } from '@/i18n/t';
import { HYPERCORE, type BridgeChain } from '@/lib/bridge/chains';
import { fetchBalances, fetchChains, fetchQuote, fetchStatus, formatUnits, logoUrl, maxText, runSteps, settled, unitsOf, type PageQuote, type PageStep, type QuoteError, type QuoteInput, type StepProblem, type StepState } from '@/lib/bridge/client';
import { bestQuoted, cardOf, CARD_CHAINS, dollarsOf, freshCheck, holdingsOf, landingUsdc, midsOf, MIN_MOVE_USD, QUOTED, quoteCostUsd, signaturesOf, tokensToRead, type Candidate, type Card, type Holding, type Quoted } from '@/lib/deposit/one-tap';
import type { SolanaWallet } from '@/lib/deposit/solana-wallet';
import { useDeposit } from '@/lib/deposit/store';
import { useSection } from '@/lib/section';
import { useTicket } from '@/lib/ticket';
import { readStanding } from '@/lib/trading/account';
import { useForm } from '@/lib/trading/form-store';
import { agentReady } from '@/lib/trading/key';
import { orderBuilder } from '@/lib/trading/order';
import { accessOf, accountValueOf, useTrading, type Access } from '@/lib/trading/store';
import { info } from '@/lib/trading/venue';
import { problemText, useWallet, walletError } from '@/lib/wallet/store';
import { MOVE_SHARES, shareUnits, ticketMargin, unitsUsd } from '../../engine/deposit-move.ts';
import { depositFirst } from '../Visit';
import { AddressBox, isOwner } from './DepositParts';
import { usd } from './parts';
import q from './quick.module.css';
import s from './trading.module.css';

/**
 * The deposit window's one card: from «Deposit» to «trading» in as few presses as there can be — what the card
 * says is `lib/deposit/one-tap.ts`'s, every figure the server's quote or the engine's (`engine/deposit-move.ts`):
 *
 * - **Money already on Hyperliquid**, trading not on yet: «Your $X on Hyperliquid is ready» and one button that does only
 *   what is left — the RXN key and RXN's fee, as many signatures as are needed, said on the button's line — then the ticket.
 * - **Money in the wallet**: RXN reads the wallet on the bridge's networks, quotes the best few balances through this
 *   site's server and offers the cheapest — «You have 280.54 USDC on Base», the amount (25 · 50 · 100 % or typed), the
 *   cost, the least that arrives, the time, and how many signatures the press asks: the route's steps and, for an account
 *   not trading yet, turning trading on. One press: the route signed step by step in the person's own wallet
 *   (`lib/bridge/client.ts` `runSteps`, unchanged), followed until it lands, trading turned on in the same flow, and the
 *   ticket opened with the money that arrived as its margin. The quote is asked again at the press and signed only for
 *   the same amount and account, and not worse than shown (`freshCheck`).
 * - **Too little, or nothing**: said plainly, with the address to send USDC to and «Check again».
 *
 * Nothing moves without the press; the amounts and the account are on screen before the wallet asks.
 */

type Words = T<'wallet'>;
type BridgeWords = T<'bridge'>;

/** Bold words inside a sentence of the dictionary (`<b>…</b>`). */
const bold = { b: (words: string) => <strong>{words}</strong> };

const QUOTE_AFTER_MS = 600;
const REFRESH_MS = 25_000;
const STATUS_EVERY_MS = 3_000;
/** Past this, the card says the money is still on its way and the window may be closed. */
const SLOW_MS = 180_000;

/** The access steps where turning trading on is what is left. */
const ENABLE_LEFT: readonly Access[] = ['off', 'replaced', 'fee'];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The bridge's networks, read once a page. */
let chainsOnce: Promise<readonly BridgeChain[] | null> | null = null;
function readChains(): Promise<readonly BridgeChain[] | null> {
  chainsOnce ??= fetchChains().then(
    (list) => {
      if (!list || list.length === 0) chainsOnce = null;
      return list;
    },
    () => {
      chainsOnce = null;
      return null;
    },
  );
  return chainsOnce;
}

type Read = Readonly<{ holdings: readonly Holding[] | null; failed: boolean }>;

/**
 * The wallet on the card's networks: the bridge's list, Hyperliquid's middles for the coins, then each network's balances
 * through this site's server — the EVM networks for the EVM wallet, Solana for the account's Solana wallet. Read again on
 * `nudge` («Check again»); what was read stays on screen meanwhile.
 */
function useWalletRead(evm: string | null, solana: string | null, nudge: number): Read {
  const [read, setRead] = useState<Read>({ holdings: null, failed: false });
  useEffect(() => {
    let live = true;
    const ctrl = new AbortController();
    void (async () => {
      const chains = await readChains();
      if (!live) return;
      if (!chains) return setRead({ holdings: [], failed: true });
      const mids = midsOf(await info({ type: 'allMids' }, ctrl.signal).catch(() => null));
      const asks = CARD_CHAINS.map((id) => chains.find((c) => c.id === id))
        .filter((c): c is BridgeChain => !!c && c.from)
        .map((chain) => ({ chain, sender: chain.vm === 'svm' ? solana : chain.vm === 'evm' ? evm : null }))
        .filter((a): a is { chain: BridgeChain; sender: string } => a.sender !== null);
      const answers = await Promise.all(asks.map((a) => fetchBalances(a.chain.id, a.sender, tokensToRead(a.chain), ctrl.signal).catch(() => null)));
      if (!live) return;
      setRead({ holdings: asks.flatMap((a, i) => holdingsOf(a.chain, answers[i] ?? null, mids)), failed: asks.length > 0 && answers.every((a) => a === null) });
    })();
    return () => {
      live = false;
      ctrl.abort();
    };
  }, [evm, solana, nudge]);
  return read;
}

/** A step of the route as the bridge names it. */
function stepLabel(tb: BridgeWords, step: PageStep, quote: PageQuote): string {
  switch (step.kind) {
    case 'evm-tx':
      return step.role === 'approve' ? tb('steps.approve', { symbol: quote.from.symbol }) : step.role === 'swap' ? tb('steps.swap', { from: quote.from.symbol, to: quote.to.symbol }) : tb('steps.deposit', { symbol: quote.from.symbol });
    case 'solana-tx':
      return tb('steps.solana');
    case 'hl-authorize':
      return tb('steps.authorize');
    case 'hl-send':
      return tb('steps.send', { symbol: quote.from.symbol });
  }
}

/** Why a step did not go, in the bridge's words. */
function runProblem(tb: BridgeWords, t: Words, e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === 4001 || code === 'ACTION_REJECTED' || /reject|denied|declined/i.test(String((e as Error)?.message))) return tb('problems.declined');
  const step = (e as { step?: StepProblem; chain?: string } | null)?.step;
  if (step) return tb(`problems.${step}`, { chain: (e as { chain?: string }).chain ?? '' });
  return e instanceof Error && e.message && !/^bridge step/.test(e.message) ? e.message : problemText(t, walletError(e));
}

const quoteProblem = (tb: BridgeWords, error: QuoteError) => tb(`errors.${error.code}`, error.values);

/** A dollar coin is said and typed in cents, a coin to six places: «280.53 USDC», «0.354910 ETH» — rounded down. */
const isDollar = (asset: string | null) => asset === 'usdc' || asset === 'usdt';
const heldText = (units: bigint, decimals: number, asset: string | null) => (isDollar(asset) ? formatUnits(units, decimals, 2) : formatUnits(units, decimals, 6));
const typedText = (units: bigint, decimals: number, asset: string | null) => (isDollar(asset) ? formatUnits(units, decimals, 2).replace(/,/g, '') : maxText(units, decimals));

/** Dollars as the card says them: whole when whole, cents otherwise, a hair under a cent with four places. */
const dollars = (v: number | null | undefined) => usd(v, v === null || v === undefined ? 2 : Math.abs(v) > 0 && Math.abs(v) < 0.01 ? 4 : Number.isInteger(v) ? 0 : 2);

function secondsText(tb: BridgeWords, seconds: number | null): string {
  if (seconds === null) return '—';
  return seconds < 90 ? tb('quote.seconds', { n: String(Math.max(1, Math.round(seconds))) }) : tb('quote.minutes', { n: String(Math.round(seconds / 60)) });
}

/**
 * The money is on the account: Hyperliquid knows it (the account's standing read again until it says so), the account
 * is read, and the ticket asks for nothing more of it.
 */
export async function standUp(owner: string): Promise<void> {
  for (let i = 0; i < 10 && isOwner(owner); i += 1) {
    if (useTrading.getState().profile?.exists) break;
    const standing = await readStanding(owner).catch(() => null);
    const now = useTrading.getState();
    if (standing?.exists && isOwner(owner) && now.profile) {
      useTrading.setState({ profile: { ...now.profile, ...standing } });
      break;
    }
    await wait(1_500);
  }
  if (isOwner(owner)) await useTrading.getState().reread().catch(() => false);
}

/**
 * Into the ticket: the money that arrived as its margin (whole dollars, a little left for fees — `ticketMargin`), the
 * window closed, the Trade section on screen and, on a phone, its ticket opened (`useTicket.ask`, as a link's trade does).
 */
export function toTicket(arrived: number | null, words: string | null): void {
  const margin = arrived !== null ? ticketMargin(arrived) : null;
  if (margin !== null) useForm.getState().set({ unit: 'margin', amount: String(margin) });
  useDeposit.getState().hide();
  useSection.getState().go('trade');
  useTicket.getState().ask(useTicket.getState().side);
  if (words) useTrading.getState().tell(words, true);
}

type Run =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'signing'; quote: PageQuote; states: readonly StepState[] }>
  | Readonly<{ kind: 'arriving'; quote: PageQuote; since: number }>
  | Readonly<{ kind: 'landing'; quote: PageQuote }>
  | Readonly<{ kind: 'enabling'; quote: PageQuote | null; arrived: number | null }>
  | Readonly<{ kind: 'enableFailed'; quote: PageQuote | null; arrived: number | null }>
  | Readonly<{ kind: 'failed'; text: string }>;

/** The card's kind as the window titles it: «Ready to trade» over money already on Hyperliquid. */
export type QuickKind = Card['kind'] | 'unread';

export default function QuickDeposit({ owner, onKind }: { owner: string; onKind?: (kind: QuickKind) => void }) {
  const t = useT('wallet');
  const tb = useT('bridge');
  const wallet = useWallet((st) => st.wallet);
  const address = useWallet((st) => st.address);
  /* An account opened with a Solana wallet: it pays from that wallet; its EVM address is a key nobody holds. */
  const pair = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? (wallet?.solana?.() ?? null) : null;
  const solana = pair?.address ?? null;
  const evm = pair ? null : owner.toLowerCase();
  const access = useTrading((st) => accessOf(st));
  const hlUsd = useTrading(accountValueOf);
  const unified = useTrading((st) => st.profile?.mode === 'unified');
  const needKey = useTrading((st) => !st.profile || !agentReady(st.agent, st.profile.agents));
  const needFee = useTrading((st) => !!st.config?.builder && orderBuilder(st.config.builder, st.profile?.builderApproved ?? null) === null);
  const enableStep = useTrading((st) => st.step);
  const storeNote = useTrading((st) => st.note);
  const [add, setAdd] = useState(false);
  const [nudge, setNudge] = useState(0);
  const read = useWalletRead(evm, solana, nudge);
  const card = cardOf({ access, hlUsd, holdings: read.holdings, add });
  const kind: QuickKind = card.kind !== 'ready' && read.failed ? 'unread' : card.kind;

  const [picked, setPicked] = useState<Candidate | null>(null);
  const [text, setText] = useState('');
  const [quote, setQuote] = useState<PageQuote | null>(null);
  const [quoteError, setQuoteError] = useState<QuoteError | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<Run>({ kind: 'idle' });
  /* The money is taking longer than a route should: said, and the window may be closed. */
  const [late, setLate] = useState(false);
  /* The amount the quote on screen was asked for, and the refresh it answered. */
  const quoted = useRef<Readonly<{ key: string; tick: number }> | null>(null);
  const latest = useRef(0);

  useEffect(() => onKind?.(kind), [kind, onKind]);

  /* The money the account will trade with, once: said to the funnel when the card shows an offer. */
  const offered = card.kind === 'ready' || (card.kind === 'move' && quote !== null);
  useEffect(() => {
    if (offered) depositFirst('card');
  }, [offered]);

  const enabling = ENABLE_LEFT.includes(access) || access === 'unfunded' ? { key: needKey, fee: needFee } : { key: false, fee: false };
  const askOf = (c: Candidate, units: bigint, compile = false): QuoteInput => ({
    fromChain: c.holding.chain.id,
    fromCurrency: c.holding.token.address,
    toChain: HYPERCORE,
    toCurrency: landingUsdc(unified),
    amount: units.toString(),
    sender: c.holding.chain.vm === 'svm' ? (solana ?? '') : owner.toLowerCase(),
    recipient: owner.toLowerCase(),
    ...(compile ? { compile: true } : {}),
  });

  /* The first amount as the field shows it (a dollar coin in cents): the price on screen is for what is typed there. */
  const firstUnits = (c: Candidate): bigint => unitsOf(typedText(c.offer, c.holding.token.decimals, c.holding.token.asset), c.holding.token.decimals) ?? c.offer;

  /* The card's offer: the best few balances quoted at their first amount, the cheapest kept (`bestQuoted`). */
  const candidates = card.kind === 'move' ? card.candidates : null;
  const candidatesKey = candidates?.map((c) => `${c.holding.chain.id}:${c.holding.token.address}:${c.sendable}`).join('|') ?? '';
  useEffect(() => {
    if (!candidates || candidates.length === 0 || run.kind !== 'idle') return;
    let live = true;
    const ctrl = new AbortController();
    void (async () => {
      const top = candidates.slice(0, QUOTED);
      const answers: Quoted[] = await Promise.all(
        top.map(async (candidate) => {
          const answer = await fetchQuote(askOf(candidate, firstUnits(candidate)), ctrl.signal).catch(() => null);
          return answer && !('code' in answer) ? { candidate, quote: answer, error: null } : { candidate, quote: null, error: answer ?? { code: 'relayDown', error: null } };
        }),
      );
      if (!live) return;
      const best = bestQuoted(answers) ?? answers[0]!;
      const offerText = typedText(best.candidate.offer, best.candidate.holding.token.decimals, best.candidate.holding.token.asset);
      setPicked(best.candidate);
      setText(offerText);
      setQuote(best.quote);
      setQuoteError(best.quote ? null : best.error);
      quoted.current = { key: `${best.candidate.holding.chain.id}:${offerText}`, tick: 0 };
      setTick(0);
    })();
    return () => {
      live = false;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the balances worth moving are what matter
  }, [candidatesKey, unified, nudge]);

  const decimals = picked?.holding.token.decimals ?? 6;
  const units = picked ? unitsOf(text, decimals) : null;
  const over = picked !== null && units !== null && units > picked.sendable;
  const unitsWorth = picked && units !== null ? unitsUsd(units, decimals, picked.holding.price) : null;
  const under = unitsWorth !== null && unitsWorth < MIN_MOVE_USD;
  const locked = run.kind !== 'idle' && run.kind !== 'failed';

  /* A changed amount, or a price grown old: asked again a moment after it settles; a newer ask wins over an older answer. */
  useEffect(() => {
    if (!picked || locked) return;
    const key = `${picked.holding.chain.id}:${text}`;
    const same = quoted.current?.key === key;
    if (same && quoted.current?.tick === tick) return;
    /* Another amount: its old price goes at once. The same amount grown old: its price stays until the new one comes. */
    if (!same) {
      quoted.current = null;
      setQuote(null);
      setQuoteError(null);
    }
    if (units === null || over || under) return;
    const ctrl = new AbortController();
    const ask = ++latest.current;
    const timer = setTimeout(async () => {
      setQuoting(true);
      const answer = await fetchQuote(askOf(picked, units), ctrl.signal).catch(() => null);
      if (ask !== latest.current) return;
      setQuoting(false);
      quoted.current = { key, tick };
      if (answer && !('code' in answer)) setQuote(answer);
      else setQuoteError(answer ?? { code: 'relayDown', error: null });
    }, QUOTE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setQuoting(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `units` follows `text`
  }, [picked, text, tick, locked]);

  /* The price on screen does not grow old while nothing is being signed. */
  useEffect(() => {
    if (!quote || locked) return;
    const timer = setTimeout(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearTimeout(timer);
  }, [quote, locked]);

  /* Once the money is on its way: followed until it lands, then the account stood up, trading turned on, the ticket. */
  const following = run.kind === 'arriving' ? run.quote : null;
  useEffect(() => {
    if (!following) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const status = await fetchStatus(following.requestId);
      if (!live) return;
      if (status && settled(status.status)) {
        if (status.status === 'success') void landed(following);
        else setRun({ kind: 'failed', text: tb(status.status === 'failure' ? 'status.failed' : 'status.refunded') });
        return;
      }
      timer = setTimeout(look, STATUS_EVERY_MS);
    };
    timer = setTimeout(look, STATUS_EVERY_MS);
    setLate(false);
    const slowTimer = setTimeout(() => setLate(true), SLOW_MS);
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(slowTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the order followed is what matters
  }, [following?.requestId]);

  /** Trading on, in the same flow: as many signatures as are left; then the ticket. */
  const turnOn = async (arrived: number | null, from: PageQuote | null) => {
    const provider = useWallet.getState().wallet?.provider;
    if (!provider || !isOwner(owner)) return;
    if (ENABLE_LEFT.includes(accessOf(useTrading.getState()))) {
      setRun({ kind: 'enabling', quote: from, arrived });
      await useTrading.getState().enable(provider);
      if (!isOwner(owner)) return;
      if (accessOf(useTrading.getState()) !== 'ready') return setRun({ kind: 'enableFailed', quote: from, arrived });
    }
    toTicket(arrived, arrived !== null ? t('quick.inTicket', { usd: dollars(arrived) }) : t('quick.readyDone'));
  };

  const landed = async (done: PageQuote) => {
    const arrived = dollarsOf(done.to.units, done.to.decimals);
    setRun({ kind: 'landing', quote: done });
    await standUp(owner);
    if (!isOwner(owner)) return;
    await turnOn(arrived, done);
  };

  /* One press at a time: between the press and the wallet's first window a fresh quote is asked (a second or three), and
     `locked` follows `run`, which changes only after it — a second tap then would start a second transfer of its own. */
  const pressing = useRef(false);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (pressing.current || !picked || !quote || units === null || over || under || locked) return;
    pressing.current = true;
    setBusy(true);
    try {
      depositFirst('tap');
      setError(null);
      const fresh = await fetchQuote(askOf(picked, units, true)).catch(() => null);
      if (!fresh || 'code' in fresh) return setError(quoteProblem(tb, fresh ?? { code: 'relayDown', error: null }));
      const check = freshCheck(quote, fresh, units, owner);
      if (check === 'changed') return setError(tb('noRoute'));
      if (check === 'moved') {
        setQuote(fresh);
        return setError(tb('moved', { amount: dollars(dollarsOf(fresh.to.units, fresh.to.decimals)) }));
      }
      setQuote(fresh);
      let states: StepState[] = fresh.steps.map(() => 'waiting');
      setRun({ kind: 'signing', quote: fresh, states });
      try {
        const solanaWallet: Readonly<{ wallet: SolanaWallet; address: string }> | null = pair;
        await runSteps(fresh, picked.holding.chain, { evm: wallet?.provider ?? null, owner: evm ?? owner.toLowerCase(), solana: solanaWallet }, (index, state) => {
          states = states.map((x, i) => (i === index ? state : x));
          setRun((now) => (now.kind === 'signing' ? { ...now, states } : now));
        });
        setRun({ kind: 'arriving', quote: fresh, since: Date.now() });
      } catch (e) {
        setRun({ kind: 'idle' });
        setError(runProblem(tb, t, e));
      }
    } finally {
      pressing.current = false;
      setBusy(false);
    }
  };

  const again = () => {
    setPicked(null);
    setQuote(null);
    setQuoteError(null);
    setError(null);
    setRun({ kind: 'idle' });
    setNudge((n) => n + 1);
  };

  /* ------------------------------------------------------------ drawing -- */

  /* A move under way keeps its steps on screen, though the money that lands makes the account one with money on it. */
  const moving = run.kind !== 'idle' && run.kind !== 'failed' && run.quote !== null;
  if (!moving && (card.kind === 'ready' || (run.kind !== 'idle' && run.kind !== 'failed'))) {
    const left = (enabling.key ? 1 : 0) + (enabling.fee ? 1 : 0);
    const busy = run.kind === 'enabling';
    return (
      <section className={q.card} data-quick="ready" aria-live="polite">
        <p className={q.big}>{t('quick.readyTitle', { usd: usd(card.kind === 'ready' ? card.usd : hlUsd) })}</p>
        <p className={q.line}>{t('quick.readyLine')}</p>
        <button type="button" className={s.act} disabled={busy || !wallet} onClick={() => void turnOn(null, null)}>
          {busy ? (enableStep ? t('quick.confirm', { at: String(enableStep.at), of: String(enableStep.of) }) : t('quick.confirmOne')) : t('quick.readyGo')}
        </button>
        <p className={q.signs}>{left > 0 ? t('quick.readySigns', { n: left }) : t('quick.readyNone')}</p>
        {run.kind === 'enableFailed' && storeNote && !storeNote.ok && <p className={s.bad}>{storeNote.text}</p>}
        <button type="button" className={q.quietButton} disabled={busy} onClick={() => setAdd(true)}>
          {t('quick.addMore')}
        </button>
      </section>
    );
  }

  if (run.kind !== 'idle' && run.kind !== 'failed' && run.quote) {
    const shown = run.quote;
    const states = run.kind === 'signing' ? run.states : shown.steps.map((): StepState => 'done');
    const arriving: StepState = run.kind === 'signing' ? 'waiting' : run.kind === 'arriving' || run.kind === 'landing' ? 'active' : 'done';
    const enableLeft = signaturesOf(null, enabling).enable;
    const enableState: StepState = run.kind === 'enabling' ? 'active' : run.kind === 'enableFailed' ? 'failed' : 'waiting';
    const slow = run.kind === 'arriving' && late;
    return (
      <section className={q.card} data-quick="run" aria-live="polite">
        <p className={q.have}>
          <span>{rich(t('quick.moving', { amount: `${heldText(BigInt(shown.from.units), shown.from.decimals, picked?.holding.token.asset ?? null)} ${shown.from.symbol}`, chain: picked?.holding.chain.name ?? '' }), bold)}</span>
        </p>
        <ol className={q.steps}>
          {shown.steps.map((step, i) => (
            <li key={step.id} data-state={states[i]}>
              <span className={q.dot} aria-hidden="true" />
              <span>
                {stepLabel(tb, step, shown)}
                {states[i] === 'active' && <small> · {t('quick.confirm', { at: String(i + 1), of: String(shown.steps.length) })}</small>}
              </span>
            </li>
          ))}
          <li data-state={arriving}>
            <span className={q.dot} aria-hidden="true" />
            <span>{t('quick.arriving', { usd: dollars(dollarsOf(shown.to.units, shown.to.decimals)) })}</span>
          </li>
          {(enableLeft > 0 || run.kind === 'enabling' || run.kind === 'enableFailed') && (
            <li data-state={enableState}>
              <span className={q.dot} aria-hidden="true" />
              <span>
                {t('quick.enable')}
                {run.kind === 'enabling' && <small> · {enableStep ? t('quick.confirm', { at: String(enableStep.at), of: String(enableStep.of) }) : t('quick.confirmOne')}</small>}
              </span>
            </li>
          )}
        </ol>
        {slow && <p className={q.line}>{t('quick.slow')}</p>}
        {run.kind === 'enableFailed' && (
          <>
            {storeNote && !storeNote.ok && <p className={s.bad}>{storeNote.text}</p>}
            <button type="button" className={s.act} onClick={() => void turnOn(run.arrived, run.quote)}>
              {t('quick.enable')}
            </button>
          </>
        )}
      </section>
    );
  }

  if (kind === 'reading' || (card.kind === 'move' && !picked)) {
    return (
      <section className={q.card} data-quick="reading" aria-busy="true">
        <p className={q.line}>{t('quick.reading')}</p>
        <span className={q.bar} aria-hidden="true" />
      </section>
    );
  }

  /* Where money for this account is sent: the wallet's own address on the networks the card reads. */
  const home = solana ?? address ?? owner;
  if (kind === 'unread' || card.kind === 'empty' || card.kind === 'short') {
    const list =
      card.kind === 'short'
        ? card.holdings
            .slice(0, 3)
            .map((h) => t('quick.held', { amount: heldText(h.units, h.token.decimals, h.token.asset), symbol: h.token.symbol, chain: h.chain.name }))
            .join(', ')
        : '';
    return (
      <section className={q.card} data-quick={kind}>
        <p className={q.big}>{kind === 'unread' ? t('quick.unread') : card.kind === 'short' ? t('quick.shortTitle') : t('quick.emptyTitle')}</p>
        {card.kind === 'short' && <p className={q.line}>{t('quick.shortLine', { list, min: dollars(MIN_MOVE_USD) })}</p>}
        {kind !== 'unread' && <p className={q.line}>{solana ? t('quick.emptySolana') : t('quick.emptyEvm')}</p>}
        <AddressBox value={home} label={t('quick.copy')} />
        <button type="button" className={q.again} onClick={again}>
          {t('quick.check')}
        </button>
      </section>
    );
  }

  /* The offer. */
  if (!picked) return null;
  const h = picked.holding;
  const logo = logoUrl(h.token.logo);
  const moveUsd = isDollar(h.token.asset) ? unitsWorth : (quote?.from.usd ?? unitsWorth);
  const cost = quote ? quoteCostUsd(quote) : null;
  const least = quote ? dollarsOf(quote.to.min, quote.to.decimals) : null;
  const signs = signaturesOf(quote, enabling);
  const reason = units === null ? tb('action.amount') : over ? tb('action.insufficient', { symbol: h.token.symbol }) : under ? t('quick.least', { usd: dollars(MIN_MOVE_USD) }) : null;
  return (
    <section className={q.card} data-quick="move">
      <p className={q.have}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the token's picture through this site's logo route */}
        {logo && <img className={q.logo} src={logo} alt="" width={28} height={28} />}
        <span>{rich(t('quick.have', { amount: heldText(h.units, h.token.decimals, h.token.asset), symbol: h.token.symbol, chain: h.chain.name }), bold)}</span>
      </p>
      <div className={q.amountRow}>
        <label className={`${s.field} ${q.field}`}>
          <span className="sr-only">{t('quick.amount')}</span>
          <input inputMode="decimal" autoComplete="off" placeholder="0" value={text} disabled={locked} aria-invalid={over || under || undefined} onChange={(e) => setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} />
          <span className={s.unit}>{h.token.symbol}</span>
        </label>
        <div className={q.shares} role="group" aria-label={t('quick.amount')}>
          {MOVE_SHARES.map((pct) => {
            const value = typedText(shareUnits(picked.sendable, pct), h.token.decimals, h.token.asset);
            return (
              <button key={pct} type="button" aria-pressed={text === value} disabled={locked} onClick={() => setText(value)}>
                {pct === 100 ? tb('max') : `${pct}%`}
              </button>
            );
          })}
        </div>
      </div>
      <dl className={q.facts}>
        <div>
          <dt>{tb('quote.total')}</dt>
          <dd>{quote ? dollars(cost) : quoting ? '…' : '—'}</dd>
        </div>
        <div>
          <dt>{tb('quote.min')}</dt>
          <dd>{quote ? dollars(least) : quoting ? '…' : '—'}</dd>
        </div>
        <div>
          <dt>{tb('quote.time')}</dt>
          <dd>{quote ? secondsText(tb, quote.seconds) : quoting ? '…' : '—'}</dd>
        </div>
      </dl>
      <button type="button" className={s.act} disabled={!quote || reason !== null || locked || busy} onClick={() => void go()} data-testid="quick-go">
        {reason ?? t('quick.go', { usd: dollars(moveUsd) })}
      </button>
      <p className={q.signs}>
        {quote ? (signs.enable > 0 ? t('quick.signsSplit', { n: signs.total, move: signs.move, enable: signs.enable }) : tb('steps.signatures', { n: signs.total })) : ' '}
      </p>
      {quoteError && !quote && !quoting && <p className={s.bad}>{quoteProblem(tb, quoteError)}</p>}
      {(error || run.kind === 'failed') && <p className={s.bad}>{error ?? (run.kind === 'failed' ? run.text : '')}</p>}
    </section>
  );
}
