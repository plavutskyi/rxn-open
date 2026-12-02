'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocale, useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { FEATURED, HYPERCORE, SOLANA, isAddressOf, type BridgeChain, type Token } from '@/lib/bridge/chains';
import { ELYSIUM } from '@/lib/bridge/elysium';
import { PERPS_USDC, SPOT_USDC, type BridgeStatus } from '@/lib/bridge/check';
import { fetchBalances, fetchChains, fetchHistory, fetchQuote, fetchStatus, fetchTokens, formatUnits, logoUrl, maxText, overPrecise, runSteps, settled, statusKey, trimAmount, unitsOf, withdrawUsdc, type PageQuote, type PageStep, type QuoteError, type StepProblem, type StepState } from '@/lib/bridge/client';
import { SLIPPAGES } from '@/lib/bridge/check';
import type { HistoryItem } from '@/lib/bridge/history';
import { centsText, maxWithdrawCents, type WithdrawFunds } from '../../engine/withdraw.ts';
import { askConnect } from '@/lib/connect';
import { BRIDGE2 } from '@/lib/network';
import { connectSolana, discoverSolanaWallets, type SolanaWallet } from '@/lib/deposit/solana-wallet';
import { useTrading } from '@/lib/trading/store';
import { intoShut, useFundsIn } from '@/lib/wallet/funds-in';
import { shortAddress } from '@/lib/wallet/providers';
import { problemText, useWallet, walletError } from '@/lib/wallet/store';
import { ConnectWallet, useConnectWord } from '../ConnectWallet';
import { Info } from '../Info';
import { usd } from './parts';
import b from './bridge.module.css';

/**
 * rxn.gg/bridge: every chain, token and route Relay offers, in RXN's own design — from and to, the amount,
 * Relay's quote checked by this site's server with every fee on its own line, the steps in the person's own wallets
 * (the site's EVM wallet; a Solana wallet for Solana), the order followed until it lands, and the wallet's transfers.
 */

const QUOTE_AFTER_MS = 600;
const STATUS_EVERY_MS = 3_000;
/** A fresh quote at the press that gives this much less than the one on screen is shown first, not signed. */
const MOVED = 0.005;
/** A price impact worse than this is said in red before the press. */
const IMPACT_WARN = 2;
/** A quote on screen is asked again this often while the person looks at it. */
const REFRESH_MS = 25_000;
/** How many of the wallet's transfers «Move money» lists beside the form; the drawer has them all. */
const RECENT = 3;
/** rxn.gg/bridge laid out as «Move money»: the build's own word, `RXN_BRIDGE2`. */
const MOVE = BRIDGE2;
const MOVE_ACTIONS = ['deposit', 'withdraw', 'swap', 'bridge'] as const;
type MoveAction = (typeof MOVE_ACTIONS)[number];
/** What a route does, by its two networks: into Hyperliquid, out of it, on one network, or between two. */
const actionOf = (from: number, to: number): MoveAction => (to === HYPERCORE && from !== HYPERCORE ? 'deposit' : from === HYPERCORE && to !== HYPERCORE ? 'withdraw' : from === to ? 'swap' : 'bridge');

type Side = Readonly<{ chain: BridgeChain; token: Token }>;
type Picker = Readonly<{ side: 'from' | 'to'; stage: 'chain' | 'token'; chain: BridgeChain }>;
type Run =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'signing'; quote: PageQuote; states: readonly StepState[] }>
  | Readonly<{ kind: 'following'; quote: PageQuote; states: readonly StepState[]; sent: string | null; status: BridgeStatus | null; fromChain: BridgeChain }>;

const key = (t: Pick<Token, 'chainId' | 'address'>) => `${t.chainId}:${t.address}`;

/**
 * The stand-ins a guest's price is asked for — addresses nobody holds a key to, never a party to a transfer: the press
 * asks again for the person's own wallets, and nothing is signed before a wallet is connected.
 */
const GUEST: Readonly<Record<BridgeChain['vm'], string>> = {
  evm: '0x1111111111111111111111111111111111111111',
  hypercore: '0x1111111111111111111111111111111111111111',
  svm: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
  bitcoin: 'bc1qjekhz6tp7hzl8s8fjdgrf2dy4jfmysgcsn6rfx',
};

function useSolanaWallets(): readonly SolanaWallet[] {
  const [wallets, setWallets] = useState<readonly SolanaWallet[]>([]);
  useEffect(() => discoverSolanaWallets(window, setWallets), []);
  return wallets;
}

function Logo({ src, label, size = 28, eager = false }: { src: string | null; label: string; size?: number; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  const url = logoUrl(src);
  if (!url || broken) {
    return (
      <span className={b.logoBlank} style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">
        {label.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- a picture of Relay's lists through this site's route
  return <img className={b.logo} src={url} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} onError={() => setBroken(true)} />;
}

function TokenMark({ token, chain, size = 32 }: { token: Token; chain: BridgeChain; size?: number }) {
  return (
    <span className={b.mark} style={{ width: size, height: size }}>
      <Logo src={token.logo} label={token.symbol} size={size} />
      <span className={b.markChain}>
        <Logo src={chain.icon} label={chain.name} size={Math.round(size * 0.46)} />
      </span>
    </span>
  );
}

/** An amount at the precision a trader reads it: 2 places from a thousand, 4 from one, 6 below. */
const amountText = (units: string, decimals: number) => {
  const whole = units.length - decimals;
  return formatUnits(units, decimals, whole >= 4 ? 2 : whole >= 1 ? 4 : 6);
};

function secondsText(t: T<'bridge'>, s: number | null): string | null {
  if (s === null) return null;
  return s < 90 ? t('quote.seconds', { n: String(Math.max(1, Math.round(s))) }) : t('quote.minutes', { n: String(Math.round(s / 60)) });
}

function runProblem(t: T<'bridge'>, tw: T<'wallet'>, e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === 4001 || code === 'ACTION_REJECTED' || /reject|denied|declined/i.test(String((e as Error)?.message))) return t('problems.declined');
  const step = (e as { step?: StepProblem; chain?: string } | null)?.step;
  if (step) return t(`problems.${step}`, { chain: (e as { chain?: string }).chain ?? '' });
  return e instanceof Error && e.message && !/^bridge step/.test(e.message) ? e.message : problemText(tw, walletError(e));
}

function stepLabel(t: T<'bridge'>, step: PageStep, quote: PageQuote): string {
  switch (step.kind) {
    case 'evm-tx':
      return step.role === 'approve' ? t('steps.approve', { symbol: quote.from.symbol }) : step.role === 'swap' ? t('steps.swap', { from: quote.from.symbol, to: quote.to.symbol }) : t('steps.deposit', { symbol: quote.from.symbol });
    case 'solana-tx':
      return t('steps.solana');
    case 'hl-authorize':
      return t('steps.authorize');
    case 'hl-send':
      return t('steps.send', { symbol: quote.from.symbol });
  }
}

/** Where a transaction is seen: its chain's explorer, by Relay's word for it. */
function txUrl(chain: BridgeChain | undefined, hash: string): string | null {
  if (!chain?.explorer || hash.startsWith('hl:')) return null;
  return `${chain.explorer}/tx/${hash}`;
}

/**
 * rxn.gg/bridge's card. `embedded` is the terminal's window it sits in, one way only, no tabs and no flip:
 * - `deposit`: any token of any network into the person's own Hyperliquid account — no other recipient;
 * - `withdraw`: out of that account — its USDC (Perps, or spot's on a unified account) — to any token of any
 *   other network, to the person's own wallet or another address. `funds` is what the account can send out and all it
 *   holds, so an amount that open positions hold as margin is said as that.
 */
export default function Bridge({ embedded: way, funds = null }: { embedded?: 'deposit' | 'withdraw'; funds?: WithdrawFunds | null } = {}) {
  const embedded = way !== undefined;
  const withdraw = way === 'withdraw';
  const t = useT('bridge');
  const tw = useT('wallet');
  const locale = useLocale();
  const evmAddress = useWallet((st) => st.address);
  const wallet = useWallet((st) => st.wallet);
  const unified = useTrading((st) => st.profile?.mode === 'unified');
  const solanaWallets = useSolanaWallets();
  /* An account opened with a Solana wallet has that wallet already: Solana's side is it — whom a withdrawal to
     Solana pays, and who pays from Solana — with no second connection; another wallet picked here wins over it. */
  const accountSolana = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? (wallet?.solana?.() ?? null) : null;
  const [picked, setSolana] = useState<Readonly<{ wallet: SolanaWallet; address: string }> | null>(null);
  const [ownLeft, setOwnLeft] = useState(false);
  const solana = picked ?? (ownLeft ? null : accountSolana);
  /* Such an account's own address on an EVM network is its key, which no wallet of the person holds: a withdrawal there
     goes to an address typed, as to Bitcoin — never to the key's own address as if it were the person's wallet. */
  const keyOnly = accountSolana !== null;
  /* A wallet opened with an email holds no coin for gas on any network: what a withdrawal left at its own
     address there could not be sent on. Out of the account it pays an address the person types. */
  const gasless = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on' && way !== 'deposit' && wallet?.info.id === 'privy';
  const typedOnly = (chain: BridgeChain): boolean => chain.vm === 'bitcoin' || ((keyOnly || gasless) && chain.vm === 'evm');

  const [chains, setChains] = useState<readonly BridgeChain[] | null>(null);
  const [chainsFailed, setChainsFailed] = useState(false);
  const [from, setFrom] = useState<Side | null>(null);
  const [to, setTo] = useState<Side | null>(null);
  const [text, setText] = useState('');
  const [other, setOther] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [chooser, setChooser] = useState<'evm' | 'svm' | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [gear, setGear] = useState(false);
  const [balances, setBalances] = useState<Readonly<Record<string, string>>>({});
  const [quote, setQuote] = useState<PageQuote | null>(null);
  const [quoteError, setQuoteError] = useState<QuoteError | null>(null);
  const [slippage, setSlippage] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [quoting, setQuoting] = useState(false);
  const [run, setRun] = useState<Run>({ kind: 'idle' });
  const [error, setError] = useState<ReactNode>(null);
  const [history, setHistory] = useState<readonly HistoryItem[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const latest = useRef(0);
  /* «Move money» on a phone: the route under the button, folded until opened. */
  const [routeOpen, setRouteOpen] = useState(false);
  /* «Move money» keeps the transfers and the gear on the title's row, in the page's own slot for them. */
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (MOVE && !embedded) setToolsSlot(document.getElementById('bridge-tools'));
  }, [embedded]);

  /* Relay's chains, then the opening route: Solana's USDC into the Hyperliquid account — or what the link names. */
  useEffect(() => {
    let live = true;
    const load = async (tries: number) => {
      const list = await fetchChains().catch(() => null);
      if (!live) return;
      if (!list || list.length === 0) {
        setChainsFailed(true);
        if (tries > 0) setTimeout(() => void load(tries - 1), 4_000);
        return;
      }
      setChainsFailed(false);
      setChains(list);
      /* The deposit window opens on USDC on Base into Hyperliquid, the withdrawal window on the account's USDC to
         Arbitrum — or, for an account opened with a Solana wallet, to SOL in that wallet; the page reads its link. */
      const params = new URLSearchParams(withdraw ? `from=${HYPERCORE}&to=${keyOnly ? SOLANA : 42161}` : embedded ? 'from=8453&to=hyperliquid' : window.location.search);
      const pick = (id: string | null, fallback: number) => list.find((c) => c.id === Number(id)) ?? list.find((c) => c.id === fallback) ?? list[0]!;
      const fromChain = pick(params.get('from'), SOLANA);
      const toChain = pick(params.get('to') === 'hyperliquid' ? String(HYPERCORE) : params.get('to'), HYPERCORE);
      const usdcOf = (c: BridgeChain) => c.featured.find((tok) => tok.asset === 'usdc' || tok.symbol === 'USDC') ?? c.native;
      const source = fromChain.from ? fromChain : list.find((c) => c.from)!;
      /* Out of Hyperliquid: the USDC that is the account's margin — spot's on a unified account. */
      const own = source.id === HYPERCORE ? source.featured.find((f) => f.address === (useTrading.getState().profile?.mode === 'unified' ? SPOT_USDC : PERPS_USDC)) : undefined;
      setFrom({ chain: source, token: own ?? usdcOf(source) });
      setTo({ chain: toChain, token: withdraw && keyOnly && toChain.id === SOLANA ? toChain.native : usdcOf(toChain) });
    };
    void load(3);
    return () => {
      live = false;
    };
  }, []);

  /* Bitcoin has no wallet here, nor an EVM network for an account opened with a Solana wallet: the recipient there is
     always an address typed. */
  useEffect(() => {
    if (to && typedOnly(to.chain) && other === null) setOther('');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the network's kind and the account's are what matter
  }, [to?.chain.vm, other, keyOnly, gasless]);

  /* «Move money»: the Hyperliquid USDC a withdrawal leaves from was set by the page (the Withdraw action, the flip, the
     link), not picked by hand from the list — so it follows the account as the withdrawal window's does, below. */
  const autoOut = useRef(true);
  /* A unified account keeps its margin in spot: USDC into Hyperliquid goes to spot's USDC there — and a withdrawal
     comes out of it. A standard account's withdrawal comes out of its perps — or of its spot, when the money is there
     and the perps hold none (`withdrawUsdc`: a sale for USDC lands on spot). */
  useEffect(() => {
    if (!chains) return;
    const want = unified ? SPOT_USDC : PERPS_USDC;
    const core = from?.chain.id === HYPERCORE ? from.chain : null;
    const held = (address: string): bigint | null => {
      const tok = core?.featured.find((f) => f.address === address);
      const raw = tok ? balances[key(tok)] : undefined;
      return raw !== undefined && /^\d+$/.test(raw) ? BigInt(raw) : null;
    };
    const out = withdrawUsdc({ unified, perps: held(PERPS_USDC), spot: held(SPOT_USDC) }) === 'spot' ? SPOT_USDC : PERPS_USDC;
    const swap = (side: Side | null, target: string) => (side && side.chain.id === HYPERCORE && (side.token.address === PERPS_USDC || side.token.address === SPOT_USDC) && side.token.address !== target ? side.chain.featured.find((f) => f.address === target) : undefined);
    const toTok = swap(to, want);
    if (to && toTok) setTo({ chain: to.chain, token: toTok });
    const fromTok = withdraw || (MOVE && !embedded && autoOut.current && to?.chain.id !== HYPERCORE) ? swap(from, out) : undefined;
    if (from && fromTok) setFrom({ chain: from.chain, token: fromTok });
  }, [unified, to, from, chains, withdraw, balances]);

  const senderOf = (chain: BridgeChain | undefined): string | null => (!chain ? null : chain.vm === 'svm' ? solana?.address ?? null : evmAddress?.toLowerCase() ?? null);
  const selfOf = (chain: BridgeChain | undefined): string | null => (!chain || typedOnly(chain) ? null : chain.vm === 'svm' ? solana?.address ?? null : evmAddress?.toLowerCase() ?? null);
  const sender = senderOf(from?.chain);
  const self = selfOf(to?.chain);
  const recipient = other !== null ? (to && isAddressOf(to.chain.vm, other.trim()) ? other.trim() : null) : self;
  /* An email wallet before its second step takes no money in (`lib/wallet/funds-in.ts`): its own address — its
     Hyperliquid account, or the wallet itself on an EVM network, typed or not — is no recipient until it is protected. */
  const moneyIn = useFundsIn();
  const intoUnprotected = intoShut({ moneyIn, recipient, own: evmAddress, vm: to?.chain.vm });
  const units = from ? unitsOf(text, from.token.decimals) : null;
  const balance = from ? balances[key(from.token)] ?? null : null;
  const short = units !== null && balance !== null && units > BigInt(balance);
  const busy = run.kind === 'signing';
  const following = run.kind === 'following' && !(run.status && settled(run.status.status));
  const locked = busy || following;

  /* What the wallet holds on the chain it sends from: the featured tokens and whatever the picker lists. */
  const balanceAsk = useRef<string>('');
  const readBalances = async (chain: BridgeChain, owner: string, tokens: readonly Token[]) => {
    const ask = `${chain.id}|${owner}|${tokens.map(key).join(',')}`;
    balanceAsk.current = ask;
    const got = await fetchBalances(chain.id, owner, tokens).catch(() => null);
    if (!got || balanceAsk.current !== ask) return;
    setBalances((now) => {
      const next = { ...now };
      for (const tok of tokens) next[key(tok)] = got[tok.address] ?? '0';
      return next;
    });
  };
  useEffect(() => {
    if (!from) return;
    const owner = senderOf(from.chain);
    if (!owner) return;
    const tokens = [from.token, ...from.chain.featured.filter((f) => f.address !== from.token.address)];
    void readBalances(from.chain, owner, tokens);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the chain, token and sender are what matter
  }, [from?.chain.id, from?.token.address, evmAddress, solana?.address, run.kind === 'following' && run.status?.status === 'success']);

  /* The quote a moment after the amount settles — a guest's price for stand-ins until the wallets are here; a newer ask
     wins over an older answer. */
  const askSender = from ? sender ?? GUEST[from.chain.vm] : null;
  const askRecipient = to ? recipient ?? (other === null || other === '' ? (from && to.chain.vm === from.chain.vm && askSender && from.chain.vm !== 'hypercore' ? askSender : GUEST[to.chain.vm]) : null) : null;
  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    const sender = askSender;
    const recipient = askRecipient;
    if (!from || !to || !sender || !recipient || units === null || locked || intoUnprotected) return;
    if (from.chain.id === to.chain.id && from.token.address === to.token.address) return;
    /* A withdrawal of more than can go out is said as that alone: no price for money the account cannot send. */
    if (withdraw && short) return;
    const ctrl = new AbortController();
    const ask = ++latest.current;
    const timer = setTimeout(async () => {
      setQuoting(true);
      const answer = await fetchQuote({ fromChain: from.chain.id, fromCurrency: from.token.address, toChain: to.chain.id, toCurrency: to.token.address, amount: units.toString(), sender, recipient, slippageBps: slippage }, ctrl.signal).catch(() => null);
      if (ask !== latest.current || !answer) return;
      setQuoting(false);
      if ('code' in answer) setQuoteError(answer);
      else setQuote(answer);
    }, QUOTE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setQuoting(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `units` follows `text`
  }, [from?.chain.id, from?.token.address, to?.chain.id, to?.token.address, text, askSender, askRecipient, locked, slippage, tick, withdraw && short, intoUnprotected]);

  /* The price on screen does not grow old: asked again while nothing is being signed. */
  useEffect(() => {
    if (!quote || locked) return;
    const timer = setTimeout(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearTimeout(timer);
  }, [quote, locked]);

  /* The order followed until it settles. */
  useEffect(() => {
    if (run.kind !== 'following' || (run.status && settled(run.status.status))) return;
    let live = true;
    const timer = setInterval(async () => {
      const status = await fetchStatus(run.quote.requestId);
      if (!live || !status) return;
      setRun((now) => (now.kind === 'following' && now.quote.requestId === run.quote.requestId ? { ...now, status } : now));
    }, STATUS_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [run]);

  /* The wallets' transfers through Relay: the EVM wallet's and the Solana wallet's, newest first. */
  const settledNow = run.kind === 'following' && !!run.status && settled(run.status.status);
  useEffect(() => {
    const users = [evmAddress?.toLowerCase(), solana?.address].filter((u): u is string => !!u);
    if (users.length === 0) {
      setHistory(null);
      return;
    }
    let live = true;
    void Promise.all(users.map((u) => fetchHistory(u).catch(() => null))).then((lists) => {
      if (!live) return;
      setHistoryFailed(lists.every((l) => l === null));
      const seen = new Set<string>();
      setHistory(lists.flatMap((l) => l ?? []).filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true))).sort((x, y) => y.at - x.at).slice(0, 20));
    });
    return () => {
      live = false;
    };
  }, [evmAddress, solana?.address, settledNow]);

  const chainOfId = (id: number) => chains?.find((c) => c.id === id);

  const go = async () => {
    if (!from || !to || !sender || !recipient || units === null || !quote || intoUnprotected) return;
    const shown = quote;
    setError(null);
    const fresh = await fetchQuote({ fromChain: from.chain.id, fromCurrency: from.token.address, toChain: to.chain.id, toCurrency: to.token.address, amount: units.toString(), sender, recipient, slippageBps: slippage, compile: true }).catch(() => null);
    if (!fresh || 'code' in fresh) {
      setError(<ErrorText t={t} error={fresh ?? { code: 'relayDown', error: null }} />);
      return;
    }
    /* The steps signed are for what is on screen now: the recipient and the amount, as the press saw them. */
    if (fresh.recipient.toLowerCase() !== recipient.toLowerCase() || fresh.from.units !== units.toString()) {
      setError(t('noRoute'));
      return;
    }
    const keep = (v: string) => (BigInt(v) * BigInt(Math.round((1 - MOVED) * 10_000))) / 10_000n;
    /* Worse than what the person agreed to — what arrives or the floor — is shown first, signed only on another press. */
    if (BigInt(fresh.to.units) < keep(shown.to.units) || BigInt(fresh.to.min) < keep(shown.to.min)) {
      setQuote(fresh);
      setError(t('moved', { amount: `${amountText(fresh.to.units, fresh.to.decimals)} ${fresh.to.symbol}` }));
      return;
    }
    setQuote(fresh);
    let states: StepState[] = fresh.steps.map(() => 'waiting');
    setRun({ kind: 'signing', quote: fresh, states });
    try {
      const sent = await runSteps(fresh, from.chain, { evm: wallet?.provider ?? null, owner: evmAddress, solana }, (index, state) => {
        states = states.map((s, i) => (i === index ? state : s));
        setRun((now) => (now.kind === 'signing' ? { ...now, states } : now));
      });
      setRun({ kind: 'following', quote: fresh, states, sent, status: null, fromChain: from.chain });
      setText('');
    } catch (e) {
      setRun({ kind: 'idle' });
      setError(runProblem(t, tw, e));
    }
  };

  const flip = () => {
    if (!from || !to || locked || !to.chain.from) return;
    autoOut.current = true;
    setFrom(to);
    setTo(from);
    setOther(null);
    setText('');
  };

  const choose = (side: 'from' | 'to', chain: BridgeChain, token: Token) => {
    const next = { chain, token };
    if (side === 'from') {
      setFrom(next);
      /* USDC after ETH: an amount typed or set by «Max» for 18 places keeps the 6 the new token has. */
      setText((typed) => trimAmount(typed, token.decimals));
    } else {
      setTo(next);
      if (other !== null && !isAddressOf(chain.vm, other.trim())) setOther(typedOnly(chain) ? '' : null);
      if (typedOnly(chain)) setOther((o) => o ?? '');
    }
    setPicker(null);
  };

  /* The withdrawal window speaks of the Hyperliquid account: a list without it shows no card, not another source. */
  if (!chains || !from || !to || (withdraw && from.chain.id !== HYPERCORE)) {
    return (
      <section className={b.card} aria-busy="true">
        <p className={chainsFailed ? b.bad : b.quiet}>{chainsFailed ? t('chainsUnread') : t('asking')}</p>
      </section>
    );
  }

  const kindOf = quote?.kind ?? (to.chain.id === HYPERCORE && from.chain.id !== HYPERCORE ? 'deposit' : from.chain.id === to.chain.id ? 'swap' : from.token.asset && from.token.asset === to.token.asset ? 'bridge' : 'swap');
  const status = run.kind === 'following' ? run.status : null;
  const shownQuote = run.kind === 'idle' ? quote : run.quote;
  const needSolana = (from.chain.vm === 'svm' && !solana) || (to.chain.vm === 'svm' && !solana && other === null);
  const needEvm = (from.chain.vm !== 'svm' && !evmAddress) || (to.chain.vm !== 'svm' && to.chain.vm !== 'bitcoin' && other === null && !evmAddress);
  const strayed = run.kind === 'following' && run.sent && !run.sent.startsWith('hl:') && run.status && run.status.inTxs.length > 0 && !run.status.inTxs.some((h) => h.toLowerCase() === run.sent!.toLowerCase());

  /* The window's funds speak of the margin: the perps' USDC of a standard account, the spot's of a unified one. */
  const marginOut = withdraw && from.token.address === (unified ? SPOT_USDC : PERPS_USDC);
  let action: ReactNode = null;
  let actionOk = false;
  /* No wallet yet for a side: the form's own button gives its place to the site's one wallet button. */
  let asksWallet = false;
  /* The button would press the route's own action: «Move money» says it with the amount. */
  let ready = false;
  if (busy) action = t('action.confirm', { at: String(Math.max(1, run.states.findIndex((s) => s === 'active') + 1)), of: String(run.states.length) });
  else if (following) action = t('action.following');
  /* Too many places for the token is said first, in words: no wallet makes the figure right. */
  else if (overPrecise(text, from.token.decimals)) action = t('action.decimals', { symbol: from.token.symbol, n: String(from.token.decimals) });
  /* Before any other wallet is asked for: whatever pays, it would pay a wallet that takes no money in yet. */
  else if (intoUnprotected) action = t('action.protect');
  else if (needEvm || needSolana) asksWallet = true;
  else if (units === null) action = t('action.amount');
  /* The account holds it, margin holds it: the line under the amount says so, the button only that it cannot go. */
  else if (short && marginOut && funds !== null && Number(text) <= funds.total + 1e-9) action = t('kind.withdraw');
  else if (short) action = t('action.insufficient', { symbol: from.token.symbol });
  else {
    action = withdraw ? t('kind.withdraw') : t(`kind.${kindOf === 'deposit' ? 'deposit' : 'swap'}`);
    actionOk = !!quote && !!recipient;
    ready = true;
  }

  const impactBad = !!shownQuote && (shownQuote.swapImpact ?? shownQuote.impact ?? 0) < -IMPACT_WARN;
  /* A chain's own coin keeps some back for the network's fee — but Hyperliquid's USDC pays none: all of it may go. */
  const maxUnits = balance !== null ? (from.chain.vm !== 'hypercore' && from.token.address === from.chain.native.address ? (BigInt(balance) * 97n) / 100n : BigInt(balance)) : null;
  /* More than can go out, though the account holds it: open positions and orders hold it as margin. */
  const held = marginOut && short && funds !== null && Number(text) <= funds.total + 1e-9;

  /* The mode switch: the same «from», the «to» that mode means — the other coin here, the same coin elsewhere, Hyperliquid. */
  /* Two tabs: Swap — any token, any network (a bridge is a swap whose coin stays the same: the route says which, and
     its fee) — and Deposit to Hyperliquid. */
  const tab: 'swap' | 'deposit' = to.chain.id === HYPERCORE && from.chain.id !== HYPERCORE ? 'deposit' : 'swap';
  const setMode = (mode: 'swap' | 'deposit') => {
    if (locked || mode === tab) return;
    const usdcOn = (c: BridgeChain) => c.featured.find((tok) => tok.asset === 'usdc' || tok.symbol === 'USDC') ?? c.native;
    if (mode === 'deposit') {
      const hl = chains.find((c) => c.id === HYPERCORE);
      if (hl) choose('to', hl, hl.featured.find((f) => f.address === (unified ? SPOT_USDC : PERPS_USDC)) ?? usdcOn(hl));
      return;
    }
    const other = from.chain.featured.find((f) => f.address !== from.token.address && (f.asset === 'usdc' || f.symbol === 'USDC')) ?? (from.token.address !== from.chain.native.address ? from.chain.native : from.chain.featured.find((f) => f.address !== from.token.address));
    if (other) choose('to', from.chain, other);
  };

  /* «Move money»: the action is read from the route, as the two tabs above read it — into Hyperliquid a
     deposit, out of it a withdrawal, one network a swap, two a bridge — and pressing one shapes the route it names, with
     the same choices a pick in the lists makes (`choose`). */
  const actionNow = actionOf(from.chain.id, to.chain.id);
  const chainById = (id: number) => chains.find((c) => c.id === id);
  const usdcOn = (c: BridgeChain) => c.featured.find((tok) => tok.asset === 'usdc' || tok.symbol === 'USDC') ?? c.native;
  /* The same coin as `token` on another network, else that network's USDC. */
  const sameOn = (c: BridgeChain, token: Token) => (token.asset ? c.featured.find((f) => f.asset === token.asset) : undefined) ?? usdcOn(c);
  const core = chainById(HYPERCORE);
  const coreUsdc = core ? (core.featured.find((f) => f.address === (unified ? SPOT_USDC : PERPS_USDC)) ?? usdcOn(core)) : null;
  /* A network money leaves from that is not Hyperliquid: the one on screen, else the other side's, else a main one. */
  const source = (): Side | null => {
    if (from.chain.id !== HYPERCORE) return from;
    if (to.chain.id !== HYPERCORE && to.chain.from) return to;
    const c = [SOLANA, 8453, 42161, 1].map(chainById).find((x) => x?.from);
    return c ? { chain: c, token: usdcOn(c) } : null;
  };
  const canPick = (a: MoveAction) => (a === 'deposit' || a === 'withdraw' ? !!core && !!coreUsdc : true);
  const pickAction = (a: MoveAction) => {
    if (locked || a === actionNow) return;
    const src = source();
    if (a === 'deposit') {
      if (!src || !core || !coreUsdc) return;
      if (src !== from) choose('from', src.chain, src.token);
      choose('to', core, coreUsdc);
      return;
    }
    if (a === 'withdraw') {
      if (!core || !coreUsdc) return;
      autoOut.current = true;
      /* Back to where the money came from, when the screen names a network; else Arbitrum's USDC — or SOL for an
         account opened with a Solana wallet, as the withdrawal window opens. */
      const back = to.chain.id !== HYPERCORE && to.chain.to ? to : from.chain.id !== HYPERCORE && from.chain.to ? from : null;
      const fallback = chainById(keyOnly ? SOLANA : 42161);
      choose('from', core, coreUsdc);
      if (back && back !== to) choose('to', back.chain, back.token);
      else if (!back && fallback) choose('to', fallback, keyOnly && fallback.id === SOLANA ? fallback.native : usdcOn(fallback));
      return;
    }
    if (!src) return;
    if (src !== from) choose('from', src.chain, src.token);
    if (a === 'swap') {
      const other = src.chain.featured.find((f) => f.address !== src.token.address && (f.asset === 'usdc' || f.symbol === 'USDC')) ?? (src.token.address !== src.chain.native.address ? src.chain.native : src.chain.featured.find((f) => f.address !== src.token.address));
      if (other) choose('to', src.chain, other);
      return;
    }
    const dest = to.chain.id !== HYPERCORE && to.chain.id !== src.chain.id && to.chain.to ? to.chain : [42161, 8453, SOLANA, 1].map(chainById).find((c) => !!c && c.to && c.id !== src.chain.id);
    if (dest) choose('to', dest, sameOn(dest, src.token));
  };
  /* A side's row of networks: the main ones but Hyperliquid — the account, which the action names — and the one on
     screen first when a list picked another. Elysium and «More» close the row (`NetRow`). */
  const rowIds = (side: 'from' | 'to'): readonly number[] => {
    const now = side === 'from' ? from.chain.id : to.chain.id;
    const main = FEATURED.filter((id) => id !== HYPERCORE && !!chainById(id)?.[side]);
    return main.includes(now) || now === HYPERCORE || now === ELYSIUM ? main : [now, ...main];
  };
  /* A network pressed in a row: the same coin there, the action kept — a swap stays on one network, a bridge on two. */
  const pickChain = (side: 'from' | 'to', c: BridgeChain) => {
    if (locked) return;
    if (side === 'to') {
      if (c.id === to.chain.id) return;
      choose('to', c, actionNow === 'withdraw' && keyOnly && c.id === SOLANA ? c.native : sameOn(c, actionNow === 'withdraw' ? to.token : from.token));
      return;
    }
    if (c.id === from.chain.id) return;
    const token = sameOn(c, from.token);
    if (actionNow === 'swap') {
      const other = (to.token.asset ? c.featured.find((f) => f.address !== token.address && f.asset === to.token.asset) : undefined) ?? c.featured.find((f) => f.address !== token.address && (f.asset === 'usdc' || f.symbol === 'USDC')) ?? (token.address !== c.native.address ? c.native : c.featured.find((f) => f.address !== token.address));
      choose('from', c, token);
      if (other) choose('to', c, other);
      return;
    }
    /* One network on both sides would be a swap: the other side takes the network this one leaves. */
    if (actionNow === 'bridge' && c.id === to.chain.id && from.chain.to) choose('to', from.chain, sameOn(from.chain, to.token));
    choose('from', c, token);
  };

  const connectFor = (vm: 'evm' | 'svm') => setChooser(vm);
  /* A side's wallet, once there is one: its address, a tap to change it. Before it, the fields ask nothing — the one
     wallet button under the form does (one Connect a screen). */
  const walletChip = (chain: BridgeChain, side: 'from' | 'to') => {
    if (chain.vm === 'bitcoin') return null;
    const vm = chain.vm === 'svm' ? 'svm' : 'evm';
    const address = vm === 'svm' ? solana?.address : evmAddress;
    if ((side === 'to' && other !== null) || !address) return null;
    return (
      <button type="button" className={b.walletChip} disabled={locked} onClick={() => connectFor(vm)}>
        {shortAddress(address)}
      </button>
    );
  };

  /* The parts both layouts draw the same: the transfers, the gear, the recipient, the notes before the press, the
     steps once signing, the line under the button, the modals. */
  const transfersChip = (
    <button type="button" className={b.transfersChip} onClick={() => setDrawer(true)} aria-haspopup="dialog" aria-label={history?.length ? `${t('history.title')} (${history.length})` : t('history.title')}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <path d="M12 7v5l3 2M21 12a9 9 0 1 1-9-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={b.chipLabel}>{t('history.title')}</span>
      {history && history.length > 0 && <span className={b.count}>{history.length}</span>}
    </button>
  );
  const gearTool = (
    <div className={b.gearWrap}>
      <button type="button" className={b.gear} aria-label={t('settings')} title={t('settings')} aria-expanded={gear} onClick={() => setGear((g) => !g)}>
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7.5 7.5 0 0 1-2 1.2l-.3 2h-3.6l-.3-2a7.5 7.5 0 0 1-2-1.2l-1.9.7-1.8-3.1 1.6-1.2a7.6 7.6 0 0 1 0-2.4L3.4 9.8l1.8-3.1 1.9.7a7.5 7.5 0 0 1 2-1.2l.3-2h3.6l.3 2a7.5 7.5 0 0 1 2 1.2l1.9-.7 1.8 3.1-1.6 1.3a7.6 7.6 0 0 1 0 2.4Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        {slippage !== null && <span className={b.gearValue}>{(slippage / 100).toLocaleString(locale)}%</span>}
      </button>
      {gear && (
        <div className={b.popover} role="dialog" aria-label={t('quote.slippage')}>
          <p className={b.label}>{t('quote.slippage')}</p>
          <div className={b.slip}>
            {[null, ...SLIPPAGES].map((bps) => (
              <button
                key={String(bps)}
                type="button"
                aria-pressed={slippage === bps}
                disabled={locked}
                onClick={() => {
                  setSlippage(bps);
                  setGear(false);
                }}
              >
                {bps === null ? t('quote.auto') : `${(bps / 100).toLocaleString(locale)}%`}
              </button>
            ))}
          </div>
          <p className={b.hint}>{t('slippageHint')}</p>
        </div>
      )}
    </div>
  );
  const amountInput = (
    <input
      className={b.amount}
      data-long={text.length > 14 ? 'more' : text.length > 9 ? 'yes' : undefined}
      aria-invalid={overPrecise(text, from.token.decimals) || undefined}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      aria-label={t('amount')}
      value={text}
      disabled={locked}
      onChange={(e) => setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
    />
  );
  const balanceLine =
    balance !== null ? (
      <span className={b.balance}>
        {t('balance', { amount: `${shown(balance, from.token.decimals)} ${from.token.symbol}` })}
        {maxUnits !== null && maxUnits > 0n && (
          <button type="button" className={b.max} disabled={locked} onClick={() => setText(maxText(maxUnits, from.token.decimals))}>
            {t('max')}
          </button>
        )}
      </span>
    ) : null;
  const outFigure = (
    <output className={b.amount} data-empty={!shownQuote} data-long={shownQuote && shown(shownQuote.to.units, shownQuote.to.decimals).length > 7 ? 'yes' : undefined} aria-live="polite">
      {shownQuote ? shown(shownQuote.to.units, shownQuote.to.decimals) : quoting ? '…' : '0'}
    </output>
  );
  /* The recipient, only when it is a choice */
  const whoBlock = (
    <div className={b.who} style={embedded && !withdraw ? { display: 'none' } : undefined}>
      {from.chain.vm === 'bitcoin' && <p className={b.quiet}>{t('noBitcoinSource')}</p>}
      {!typedOnly(to.chain) ? (
        <button type="button" className={b.linkButton} disabled={locked} onClick={() => setOther((o) => (o === null ? '' : null))}>
          {other === null ? (to.chain.id === HYPERCORE ? t('toOtherHl') : t('toOther')) : to.chain.id === HYPERCORE ? t('hlAccount') : t('toSelf')}
        </button>
      ) : (
        <span className={b.label}>{t('recipient')}</span>
      )}
      {other !== null && (
        <>
          <input
            className={b.addressInput}
            value={other}
            disabled={locked}
            spellCheck={false}
            autoComplete="off"
            placeholder={t('otherPlaceholder', { chain: to.chain.name })}
            aria-label={t('otherPlaceholder', { chain: to.chain.name })}
            onChange={(e) => setOther(e.target.value.trim())}
          />
          {other !== '' && !recipient ? <p className={b.bad}>{t('notRecipient', { chain: to.chain.name })}</p> : other === '' ? <p className={b.quiet}>{t('needAddress', { chain: to.chain.name })}</p> : <p className={b.warn}>{t('otherWarn')}</p>}
        </>
      )}
    </div>
  );
  const notes = (
    <>
      {impactBad && <p className={b.bad}>{t('impactHigh', { pct: Math.abs(shownQuote!.swapImpact ?? shownQuote!.impact!).toFixed(1) })}</p>}
      {/* The coin a network's fees are paid in, where the server's quote says the person must know (Elysium: HYPE). */}
      {shownQuote?.gas && <p className={b.hint}>{t('gasIn', { chain: (chainOfId(shownQuote.gas.chainId) ?? from.chain).name, symbol: shownQuote.gas.symbol })}</p>}
      {/* Out of Elysium, both ways before the click — this fast route at its own price, yellow above the line, and Elysium's own bridge. */}
      {shownQuote?.exit && <ExitWays t={t} exit={shownQuote.exit} locale={locale} />}
    </>
  );
  const errorBlock = error && (
    <div className={b.bad} role="alert">
      {error}
    </div>
  );
  const stepsBlock = run.kind !== 'idle' && (
    <div className={b.steps}>
      <p className={b.label}>{t('steps.title')}</p>
      <ol>
        {run.quote.steps.map((step, i) => (
          <li key={`${step.id}-${i}`} data-state={run.states[i]}>
            <span className={b.dot} aria-hidden="true" />
            {stepLabel(t, step, run.quote)}
          </li>
        ))}
      </ol>
      {run.kind === 'following' && (
        <p className={strayed || status?.status === 'failure' ? b.bad : status?.status === 'success' ? b.good : b.quiet} role="status">
          {strayed
            ? t('status.strayed')
            : status?.status === 'success'
              ? t('status.arrived', { amount: `${shown(run.quote.to.units, run.quote.to.decimals)} ${run.quote.to.symbol}` })
              : status
                ? t(`status.${statusKey(status.status)}`)
                : t('status.sent')}{' '}
          {run.sent && txUrl(run.fromChain, run.sent) && (
            <a className={b.link} href={txUrl(run.fromChain, run.sent)!} target="_blank" rel="noopener noreferrer">
              {t('tx')}
            </a>
          )}{' '}
          {status?.outTxs[0] && txUrl(chainOfId(run.quote.to.chainId), status.outTxs[0]) && (
            <a className={b.link} href={txUrl(chainOfId(run.quote.to.chainId), status.outTxs[0])!} target="_blank" rel="noopener noreferrer">
              {to.chain.name} ↗
            </a>
          )}
        </p>
      )}
      {run.kind === 'following' && !following && (
        <button type="button" className={b.ghost} onClick={() => setRun({ kind: 'idle' })}>
          {t('action.again')}
        </button>
      )}
    </div>
  );
  /* Relay refunds to where the money left: out of Hyperliquid, the account there — said on the line itself, as that
     is where the person's money goes back; the rest of the words behind «i». */
  const riskLine = (
    <p className={b.risk} data-testid="bridge-risk">
      <Info label={t('riskLabel')} side="above">
        {from.chain.id === HYPERCORE ? t('riskOut') : t('risk')}
      </Info>
      <span>{from.chain.id === HYPERCORE ? t('riskOutLine') : t('riskLabel')}</span>
    </p>
  );
  const about = !embedded && (
    <details className={b.about}>
      <summary>{t('about.label')}</summary>
      <p>{t('about.how')}</p>
      <p>{t('about.check')}</p>
      <p>{t('about.fee')}</p>
      <p>{t('about.custody')}</p>
    </details>
  );
  const modals = (
    <>
      {picker && (
        <TokenModal
          t={t}
          picker={picker}
          chains={
            withdraw
              ? /* Out of this account only: Hyperliquid from, any other network to. */
                picker.side === 'from'
                ? chains.filter((c) => c.id === HYPERCORE)
                : chains.filter((c) => c.to && c.id !== HYPERCORE)
              : embedded
              ? /* Into this account only: any network from, Hyperliquid to. */
                picker.side === 'from'
                ? chains.filter((c) => c.from && c.id !== HYPERCORE)
                : chains.filter((c) => c.id === HYPERCORE)
              : picker.side === 'from'
                ? chains.filter((c) => c.from)
                : chains.filter((c) => c.to)
          }
          balances={balances}
          owner={senderOf(picker.chain)}
          unified={unified}
          onBalances={(chain, owner, tokens) => void readBalances(chain, owner, tokens)}
          onChain={(chain) => setPicker({ ...picker, chain })}
          onPick={(chain, token) => {
            if (picker.side === 'from') autoOut.current = false;
            choose(picker.side, chain, token);
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {chooser && (
        <WalletChooser
          t={t}
          vm={chooser}
          solanaWallets={solanaWallets}
          solana={solana}
          evmAddress={evmAddress}
          onEvm={() => {
            setChooser(null);
            askConnect();
          }}
          onSolana={async (w) => {
            setError(null);
            try {
              setSolana({ wallet: w, address: await connectSolana(w) });
              setChooser(null);
            } catch (e) {
              setError(problemText(tw, walletError(e)));
            }
          }}
          onDropSolana={() => {
            setSolana(null);
            setOwnLeft(true);
          }}
          onClose={() => setChooser(null)}
        />
      )}
      {drawer && <TransfersDrawer t={t} items={history} failed={historyFailed} connected={!!evmAddress || !!solana} chainOf={chainOfId} onConnect={() => connectFor('evm')} onClose={() => setDrawer(false)} />}
    </>
  );
  const pressButton = asksWallet ? (
    <ConnectWallet wide className={b.connect} onClick={() => connectFor(needEvm ? 'evm' : 'svm')} />
  ) : (
    <button type="button" className={b.act} disabled={!actionOk || locked} onClick={() => void go()}>
      {MOVE && !embedded && ready && units !== null ? t(`move.go.${actionNow}`, { amount: `${trimAmount(text, from.token.decimals)} ${from.token.symbol}` }) : action}
    </button>
  );

  if (MOVE && !embedded) {
    /* rxn.gg/bridge as «Move money»: the four actions on top, the amount on the left, the route with its
       fees and the wallet's transfers on the right — the same quote, checks and steps as the card below draws. */
    const tradingUsdc = isTradingUsdc(to.token) || (!unified && to.chain.id === HYPERCORE && to.token.address === PERPS_USDC);
    const arrives = shownQuote ? secondsText(t, shownQuote.seconds) : null;
    const tools = (
      <div className={`${b.headTools} ${b.moveTools}`}>
        {transfersChip}
        {gearTool}
      </div>
    );
    return (
      <div className={b.move}>
        <div className={b.moveTop}>
          <div className={b.actions} role="group" aria-label={t('mode.label')}>
            {MOVE_ACTIONS.map((a) => (
              <button key={a} type="button" aria-pressed={actionNow === a} disabled={locked || !canPick(a)} onClick={() => pickAction(a)}>
                {t(`move.action.${a}`)}
              </button>
            ))}
          </div>
          {!toolsSlot && tools}
        </div>
        {toolsSlot && createPortal(tools, toolsSlot)}

        <div className={b.moveGrid}>
          <section className={`${b.card} ${b.moveForm}`} aria-labelledby="bridge-form">
            <h2 id="bridge-form" className={b.visuallyHidden}>
              {t('move.title')}
            </h2>
            {/* From */}
            <div className={b.box}>
              <div className={b.panelHead}>
                <span className={b.label}>{t('from')}</span>
                {walletChip(from.chain, 'from')}
              </div>
              {actionNow !== 'withdraw' && <NetRow t={t} side="from" chains={chains} current={from.chain} ids={rowIds('from')} disabledId={null} locked={locked} onPick={(c) => pickChain('from', c)} onMore={() => setPicker({ side: 'from', stage: 'token', chain: from.chain })} />}
              <div className={b.amountLine}>
                {amountInput}
                <TokenButton t={t} side="from" token={from.token} chain={from.chain} unified={unified} disabled={locked} onClick={() => setPicker({ side: 'from', stage: 'token', chain: from.chain })} />
              </div>
              <div className={b.under}>
                <span>{shownQuote?.from.usd ? usd(shownQuote.from.usd) : ' '}</span>
                {balanceLine}
              </div>
              {held && <p className={b.bad}>{tw('withdraw.held', { amount: centsText(maxWithdrawCents(funds)) })}</p>}
            </div>

            <div className={b.flipRow}>
              <button type="button" className={b.flip} aria-label={t('flip')} title={t('flip')} disabled={locked || !to.chain.from} onClick={flip}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M8 4v14m0 0-4-4m4 4 4-4M16 20V6m0 0-4 4m4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            {/* To */}
            <div className={b.box}>
              <div className={b.panelHead}>
                <span className={b.label}>{t('to')}</span>
                {walletChip(to.chain, 'to')}
              </div>
              {(actionNow === 'withdraw' || actionNow === 'bridge') && <NetRow t={t} side="to" chains={chains} current={to.chain} ids={rowIds('to')} disabledId={actionNow === 'bridge' ? from.chain.id : null} locked={locked} onPick={(c) => pickChain('to', c)} onMore={() => setPicker({ side: 'to', stage: 'token', chain: to.chain })} />}
              <div className={b.amountLine}>
                {outFigure}
                <TokenButton t={t} side="to" token={to.token} chain={to.chain} unified={unified} disabled={locked} onClick={() => setPicker({ side: 'to', stage: 'token', chain: to.chain })} />
              </div>
              <div className={b.under}>
                <span>{shownQuote?.to.usd ? usd(shownQuote.to.usd) : tradingUsdc && other === null ? t('move.ready') : ' '}</span>
                {arrives && <span>{t('move.arrives', { time: arrives })}</span>}
              </div>
              {unified && isTradingUsdc(to.token) && <p className={b.unifiedHint}>{t('unifiedHint')}</p>}
            </div>

            {whoBlock}
            {quoteError && (
              <div className={b.bad}>
                <ErrorText t={t} error={quoteError} />
              </div>
            )}
            {notes}
            {pressButton}
            {/* One quiet line: who signs; what happens if the price moves, behind «i» — and, out of Hyperliquid, where a
                refund goes, on view, as the card says it. */}
            <p className={b.signs} data-testid="bridge-risk">
              <span>{t('move.signs')}</span>
              <Info label={t('riskLabel')} side="above">
                {from.chain.id === HYPERCORE ? t('riskOut') : t('risk')}
              </Info>
              {from.chain.id === HYPERCORE && <span className={b.signsOut}>{t('riskOutLine')}</span>}
            </p>
            {errorBlock}
            {stepsBlock}
          </section>

          <div className={b.moveSide}>
            <section className={`${b.sideCard} ${b.routeCard}`} data-open={routeOpen} aria-labelledby="bridge-route">
              {/* A phone: the route under the button, behind one line that says what arrives, what the route costs and
                  the least that arrives — the figures on view without a tap; the steps and the fees one by one under it. */}
              <button type="button" className={b.routeFold} aria-expanded={routeOpen} aria-controls="bridge-route-body" onClick={() => setRouteOpen((o) => !o)}>
                <span className={b.foldMain}>
                  <span>{t('move.route.show')}</span>
                  {shownQuote && <span className={b.foldGet}>{`${shown(shownQuote.to.units, shownQuote.to.decimals)} ${shownQuote.to.symbol}`}</span>}
                </span>
                {shownQuote && (
                  <span className={b.foldSub}>
                    {shownQuote.cost ? <span>{t('move.route.cost', { amount: `${usdOf(shownQuote.cost.lossUsd)} · ${shownQuote.cost.lossPct.toFixed(2)}%` })}</span> : <span />}
                    <span>{t('move.route.min', { amount: `${shown(shownQuote.to.min, shownQuote.to.decimals)} ${shownQuote.to.symbol}` })}</span>
                  </span>
                )}
                <Chevron />
              </button>
              <div id="bridge-route-body" className={b.routeBody}>
                <div className={b.sideHead}>
                  <h2 id="bridge-route" className={b.sideTitle}>
                    {t('move.route.title')}
                  </h2>
                  {shownQuote && <span className={b.viaPill}>{shownQuote.via && shownQuote.via !== 'relay' ? `Relay + ${shownQuote.via}` : 'Relay'}</span>}
                </div>
                <RouteBody t={t} quote={shownQuote} quoting={quoting} from={from} to={to} recipient={other !== null ? recipient : null} typed={other !== null} tradingUsdc={tradingUsdc} slippage={slippage} locale={locale} />
              </div>
            </section>
            <RecentTransfers t={t} items={history} failed={historyFailed} connected={!!evmAddress || !!solana} chainOf={chainOfId} onAll={() => setDrawer(true)} />
          </div>
        </div>
        {about}
        {modals}
      </div>
    );
  }

  return (
    <div className={b.stack} data-embedded={embedded || undefined}>
      <section className={b.card} aria-labelledby="bridge-form">
        <h2 id="bridge-form" className={b.visuallyHidden}>
          {t('title')}
        </h2>
        <div className={b.headRow}>
          {embedded ? (
            /* The window's tab already says «any network»: the row keeps only the transfers and the gear. */
            <span aria-hidden="true" />
          ) : (
          <div className={b.modes} role="group" aria-label={t('mode.label')}>
            {(['swap', 'deposit'] as const).map((mode) => (
              <button key={mode} type="button" aria-pressed={tab === mode} disabled={locked || (mode === 'deposit' && from.chain.id === HYPERCORE)} onClick={() => setMode(mode)}>
                {t(`kind.${mode}`)}
              </button>
            ))}
          </div>
          )}
          <div className={b.headTools}>
          {transfersChip}
          {gearTool}
          </div>
        </div>

        {/* From */}
        <div className={b.panel}>
          <div className={b.panelHead}>
            <span className={b.label}>{t('youPay')}</span>
            {/* The withdrawal window names the account in its head: no chip for it here. */}
            {!withdraw && walletChip(from.chain, 'from')}
          </div>
          <div className={b.panelRow}>
            {amountInput}
            <TokenButton t={t} side="from" token={from.token} chain={from.chain} unified={unified} disabled={locked} fixed={withdraw} onClick={() => setPicker({ side: 'from', stage: 'token', chain: from.chain })} />
          </div>
          <div className={b.panelFoot}>
            <span>{shownQuote?.from.usd ? usd(shownQuote.from.usd) : ' '}</span>
            {balanceLine}
          </div>
          {/* The same words, with what to do, as Hyperliquid's own tab says them. */}
          {held && <p className={b.bad}>{tw('withdraw.held', { amount: centsText(maxWithdrawCents(funds)) })}</p>}
        </div>

        <div className={b.flipRow}>
          {embedded ? (
            /* One way in the deposit window: an arrow, not a switch. */
            <span className={b.flip} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M12 5v14m0 0-5-5m5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          ) : (
            <button type="button" className={b.flip} aria-label={t('flip')} title={t('flip')} disabled={locked || !to.chain.from} onClick={flip}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M8 4v14m0 0-4-4m4 4 4-4M16 20V6m0 0-4 4m4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>

        {/* To */}
        <div className={b.panel}>
          <div className={b.panelHead}>
            <span className={b.label}>{t('youGet')}</span>
            {/* The deposit window names the account in its head: no second chip for it here. */}
            {!embedded && walletChip(to.chain, 'to')}
          </div>
          <div className={b.panelRow}>
            {outFigure}
            <TokenButton t={t} side="to" token={to.token} chain={to.chain} unified={unified} disabled={locked} onClick={() => setPicker({ side: 'to', stage: 'token', chain: to.chain })} />
          </div>
          <div className={b.panelFoot}>
            <span>{shownQuote?.to.usd ? usd(shownQuote.to.usd) : ' '}</span>
          </div>
          {unified && isTradingUsdc(to.token) && <p className={b.unifiedHint}>{t('unifiedHint')}</p>}
          {/* Out of the account to the person's own wallet: its address said, as nothing else on screen shows it. */}
          {withdraw && other === null && self && <p className={b.unifiedHint}>{t('toWallet', { address: shortAddress(self) })}</p>}
        </div>

        {whoBlock}

        <QuoteLines t={t} quote={shownQuote} quoting={quoting} error={quoteError} ready={!!askSender && !!askRecipient && units !== null} slippage={slippage} locale={locale} feeShown={withdraw} />
        {notes}

        {pressButton}
        {shownQuote && run.kind === 'idle' && shownQuote.steps.length > 1 && <p className={b.hint}>{t('steps.signatures', { n: shownQuote.steps.length })}</p>}
        {errorBlock}

        {stepsBlock}
        {riskLine}
      </section>

      {about}
      {modals}
    </div>
  );
}

/* ----------------------------------------------------------------- parts -- */

/**
 * An amount as a trader reads it, by its size and its token's decimals: two places from a thousand, four from one, four
 * significant digits below — never more than the token has. The signed amount keeps full precision; this is display only.
 */
function shown(units: string | bigint, decimals: number): string {
  const value = Number(typeof units === 'bigint' ? units : BigInt(units)) / 10 ** decimals;
  return shownValue(value, decimals);
}
function shownValue(value: number, decimals = 18): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: Math.min(2, decimals) });
  if (value >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: Math.min(4, decimals) });
  return value.toLocaleString('en-US', { maximumSignificantDigits: 4, maximumFractionDigits: Math.min(decimals, 12) });
}

function Chevron() {
  return (
    <svg className={b.chev} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Hyperliquid's USDC that is the account's margin: spot's on a unified account. */
const isTradingUsdc = (token: Token) => token.chainId === HYPERCORE && token.address === SPOT_USDC;

/** What follows the network's name: Perps or Spot — on a unified account its spot USDC is the trading account. */
const flavorText = (t: T<'bridge'>, token: Token, unified: boolean): string | null => (unified && isTradingUsdc(token) ? t('tradingAccount') : flavorOf(token));

/** The token of a side; `fixed` — the side is not a choice (the withdrawal window's account): shown, not pressed. */
function TokenButton({ t, side, token, chain, unified, disabled, fixed = false, onClick }: { t: T<'bridge'>; side: 'from' | 'to'; token: Token; chain: BridgeChain; unified: boolean; disabled: boolean; fixed?: boolean; onClick: () => void }) {
  const label = `${side === 'from' ? t('from') : t('to')}: ${token.symbol}, ${chain.name}`;
  if (fixed) {
    return (
      <span className={b.pick} data-fixed="yes" role="img" aria-label={label}>
        <TokenMark token={token} chain={chain} />
        <span className={b.pickText}>
          <span className={b.pickSymbol}>{token.symbol}</span>
          <span className={b.pickChain} data-flavor={flavorText(t, token, unified) ? 'yes' : undefined}>
            {flavorText(t, token, unified) ? (
              <>
                <span className={b.pickNet}>{chain.name} · </span>
                {flavorText(t, token, unified)}
              </>
            ) : (
              chain.name
            )}
          </span>
        </span>
      </span>
    );
  }
  return (
    <button type="button" className={b.pick} disabled={disabled} onClick={onClick} aria-label={label}>
      <TokenMark token={token} chain={chain} />
      <span className={b.pickText}>
        <span className={b.pickSymbol}>{token.symbol}</span>
        <span className={b.pickChain} data-flavor={flavorText(t, token, unified) ? 'yes' : undefined}>
          {flavorText(t, token, unified) ? (
            <>
              <span className={b.pickNet}>{chain.name} · </span>
              {flavorText(t, token, unified)}
            </>
          ) : (
            chain.name
          )}
        </span>
      </span>
      <Chevron />
    </button>
  );
}

/** One modal for both sides: Solana or EVM wallets, as the route needs; the site's own window connects the EVM one. */
function WalletChooser({
  t,
  vm,
  solanaWallets,
  solana,
  evmAddress,
  onEvm,
  onSolana,
  onDropSolana,
  onClose,
}: {
  t: T<'bridge'>;
  vm: 'evm' | 'svm';
  solanaWallets: readonly SolanaWallet[];
  solana: Readonly<{ wallet: SolanaWallet; address: string }> | null;
  evmAddress: string | null;
  onEvm: () => void;
  onSolana: (w: SolanaWallet) => void;
  onDropSolana: () => void;
  onClose: () => void;
}) {
  useEscape(onClose);
  const connectWord = useConnectWord();
  return (
    <div className={b.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${b.sheet} ${b.sheetSmall}`} role="dialog" aria-modal="true" aria-label={t('wallet.choose')}>
        <div className={b.sheetHead}>
          <h2 className={b.h2}>{t('wallet.choose')}</h2>
          <button type="button" className={b.close} aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        </div>
        <div className={b.sheetBody}>
          <section className={b.walletGroup} data-active={vm === 'svm'}>
            <p className={b.label}>{t('wallet.solana')}</p>
            {solana ? (
              <div className={b.walletRowItem}>
                <span>{solana.wallet.name}</span>
                <span className={b.dim}>{shortAddress(solana.address)}</span>
                <button type="button" className={b.linkButton} onClick={onDropSolana}>
                  {t('change')}
                </button>
              </div>
            ) : solanaWallets.length === 0 ? (
              <p className={b.quiet}>
                {t('noSolana')}{' '}
                <a className={b.link} href="https://phantom.com" target="_blank" rel="noopener noreferrer">
                  {t('getPhantom')}
                </a>
              </p>
            ) : (
              <ul className={b.list}>
                {solanaWallets.map((w) => (
                  <li key={w.id}>
                    <button type="button" className={b.row} onClick={() => onSolana(w)}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- the wallet's own picture, a data: address */}
                      {w.icon ? <img src={w.icon} alt="" width={28} height={28} className={b.walletIcon} /> : <span className={b.logoBlank} style={{ width: 28, height: 28 }} aria-hidden="true" />}
                      <span className={b.rowText}>
                        <span>{w.name}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={b.walletGroup} data-active={vm === 'evm'}>
            <p className={b.label}>{t('wallet.evm')}</p>
            {evmAddress ? (
              <div className={b.walletRowItem}>
                <span className={b.dim}>{shortAddress(evmAddress)}</span>
              </div>
            ) : (
              <button type="button" className={b.row} onClick={onEvm}>
                <span className={b.walletMark} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16">
                    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Zm12 6.5h.01" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className={b.rowText}>
                  <span>{connectWord}</span>
                  <span className={b.dim}>{t('wallet.evmLine')}</span>
                </span>
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

/** The rate the way a trader reads it: in the direction where one unit is worth more than one of the other. */
function rateText(quote: PageQuote): string {
  const rate = quote.rate!;
  const [one, other, value] = rate >= 1 ? [quote.from.symbol, quote.to.symbol, rate] : [quote.to.symbol, quote.from.symbol, 1 / rate];
  return `1 ${one} ≈ ${value.toLocaleString('en-US', { maximumSignificantDigits: 6 })} ${other}`;
}

/** Why there is no route, in the page's words; the server's or Relay's own few words behind «details». */
function ErrorText({ t, error }: { t: T<'bridge'>; error: QuoteError }) {
  return (
    <>
      {t(`errors.${error.code}`, error.values)}
      {error.error && (
        <details className={b.why}>
          <summary>{t('errors.details')}</summary>
          {error.error}
        </details>
      )}
    </>
  );
}

const usdOf = (v: number | null | undefined) => usd(v, v !== null && v !== undefined && Math.abs(v) < 0.01 ? 4 : 2);

/** The two ways out of Elysium, as the server's quote gives them (`lib/bridge/elysium.ts` `exitNote`): the numbers are the engine's. */
function ExitWays({ t, exit, locale }: { t: T<'bridge'>; exit: NonNullable<PageQuote['exit']>; locale: string }) {
  const pct = exit.fast.lossPct.toFixed(2);
  const usdText = usdOf(exit.fast.lossUsd);
  const days = exit.native.days.toLocaleString(locale);
  return (
    <div className={b.exitWays}>
      <p className={b.label}>{t('exitWays.title')}</p>
      <ul className={b.exitList}>
        <li>{t('exitWays.fast', { usd: usdText, pct })}</li>
        <li>{t('exitWays.native', { days })}</li>
      </ul>
      {exit.fast.warn && (
        <p className={b.warn} role="note">
          {t('exitWays.warn', { pct, usd: usdText, limit: exit.warnPct.toLocaleString(locale), days })}
        </p>
      )}
    </div>
  );
}

/** The quote's lines; `feeShown` — RXN's fee among the first lines, not behind «details» (the withdrawal window). */
function QuoteLines({ t, quote, quoting, error, ready, slippage, locale, feeShown = false }: { t: T<'bridge'>; quote: PageQuote | null; quoting: boolean; error: QuoteError | null; ready: boolean; slippage: number | null; locale: string; feeShown?: boolean }) {
  const [open, setOpen] = useState(false);
  if (error)
    return (
      <div className={b.bad}>
        <ErrorText t={t} error={error} />
      </div>
    );
  if (!quote) return ready ? <p className={b.quiet} aria-live="polite">{quoting ? t('asking') : ' '}</p> : null;
  const out = BigInt(quote.to.units);
  const floorPct = out > 0n ? Number(((out - BigInt(quote.to.min)) * 10_000n) / out) / 100 : 0;
  const cost = quote.from.usd !== null && quote.to.usd !== null ? quote.from.usd - quote.to.usd : null;
  const pct = `${floorPct.toLocaleString(locale, { maximumFractionDigits: floorPct < 1 ? 2 : 1 })}%`;
  const head: [string, ReactNode, string?][] = [
    [t('quote.min'), `${shown(quote.to.min, quote.to.decimals)} ${quote.to.symbol}`],
    /* The cost and its share of what goes in: one number, never a price impact beside a fee larger than it. */
    ...(cost !== null ? ([[t('quote.total'), `${usdOf(Math.max(0, cost))}${quote.from.usd ? ` · ${((Math.max(0, cost) / quote.from.usd) * 100).toFixed(2)}%` : ''}`, 'total']] as [string, ReactNode, string?][]) : []),
    ...(secondsText(t, quote.seconds) ? ([[t('quote.time'), secondsText(t, quote.seconds)]] as [string, ReactNode][]) : []),
  ];
  const rxn: [string, ReactNode, string?] = [t('quote.rxn'), quote.bps > 0 && quote.fees.rxnUsd ? `${usdOf(quote.fees.rxnUsd)} · ${(quote.bps / 100).toFixed(2)}%` : t('quote.rxnFree'), quote.bps > 0 && quote.fees.rxnUsd ? undefined : 'rxn'];
  if (feeShown) head.push(rxn);
  const rows: [string, ReactNode, string?][] = [
    [t('quote.slippage'), slippage === null ? `${t('quote.auto')} · ${pct}` : pct],
    /* One coin for the same coin (USDC into USDC) says nothing: the rate shows only between two assets. */
    ...(quote.rate !== null && quote.rate > 0 && quote.from.symbol !== quote.to.symbol ? ([[t('quote.rate'), rateText(quote)]] as [string, ReactNode][]) : []),
    ...(feeShown ? [] : [rxn]),
    [t('quote.relay'), usdOf(quote.fees.relayUsd)],
    [t('quote.gas'), usdOf(quote.fees.gasUsd)],
    ...(quote.fees.fillUsd ? ([[t('quote.fill'), usdOf(quote.fees.fillUsd)]] as [string, ReactNode][]) : []),
    ...(quote.kind === 'swap' && quote.swapImpact !== null && quote.swapImpact !== 0 ? ([[t('quote.impact'), `${quote.swapImpact > 0 ? '+' : ''}${quote.swapImpact.toFixed(2)}%`, quote.swapImpact < -IMPACT_WARN ? 'bad' : undefined]] as [string, ReactNode, string?][]) : []),
    ...(quote.via ? ([[t('quote.via'), quote.via === 'relay' ? 'Relay' : `Relay + ${quote.via}`]] as [string, ReactNode][]) : []),
  ];
  const line = ([label, value, tone]: [string, ReactNode, string?]) => (
    <div key={label} data-tone={tone}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <dl className={b.quote}>
      {head.map(line)}
      <div className={b.quoteToggle}>
        <dt>
          <button type="button" className={b.linkButton} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {t('quote.details')}
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" data-open={open}>
              <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </dt>
      </div>
      {open && rows.map(line)}
    </dl>
  );
}

/* ------------------------------------------------------ «Move money» -- */

/**
 * A side's networks as a row of their marks: the main ones, the one on screen lit with its name, Elysium — a
 * network like the others, only where the deployment serves it (`RXN_BRIDGE_ELYSIUM`: the server's list then names chain
 * 99901) — and «More», the whole list.
 */
function NetRow({ t, side, chains, current, ids, disabledId, locked, onPick, onMore }: { t: T<'bridge'>; side: 'from' | 'to'; chains: readonly BridgeChain[]; current: BridgeChain; ids: readonly number[]; disabledId: number | null; locked: boolean; onPick: (chain: BridgeChain) => void; onMore: () => void }) {
  const list = ids.map((id) => chains.find((c) => c.id === id)).filter((c): c is BridgeChain => !!c);
  const ely = chains.find((c) => c.id === ELYSIUM);
  const chip = (c: BridgeChain) => (
    <button key={c.id} type="button" className={b.net} aria-pressed={c.id === current.id} aria-label={c.name} title={c.name} disabled={locked || c.id === disabledId} onClick={() => onPick(c)}>
      <Logo src={c.icon} label={c.name} size={22} eager />
      <span className={b.netName}>{c.name}</span>
    </button>
  );
  return (
    <div className={b.nets} data-side={side} role="group" aria-label={side === 'from' ? t('move.netsFrom') : t('move.netsTo')}>
      {list.map(chip)}
      {/* Elysium where the deployment serves it; nothing in its place where it does not — never a chip that says «soon». */}
      {ely && ely[side] ? chip(ely) : null}
      <button type="button" className={b.net} data-more="yes" disabled={locked} onClick={onMore}>
        {t('moreChains')}
      </button>
    </div>
  );
}

/** How far under what arrives the slippage floor sits, in percent of it: the quote's two amounts, nothing else. */
function floorPctOf(quote: PageQuote): number {
  const out = BigInt(quote.to.units);
  return out > 0n ? Number(((out - BigInt(quote.to.min)) * 10_000n) / out) / 100 : 0;
}

/**
 * The route before the press: who signs and how many times, the router and Relay's own time for the whole
 * route, where the money lands; the fees, the cost the engine wrote into the quote (`engine/route-cost.ts`) and what
 * arrives with the least that arrives under it; the slippage and the rate behind «Details». Before a quote, the same three steps
 * with nothing priced. No figure here is the page's own: each is the server's checked quote.
 */
function RouteBody({ t, quote, quoting, from, to, recipient, typed, tradingUsdc, slippage, locale }: { t: T<'bridge'>; quote: PageQuote | null; quoting: boolean; from: Side; to: Side; recipient: string | null; typed: boolean; tradingUsdc: boolean; slippage: number | null; locale: string }) {
  const [more, setMore] = useState(false);
  const swaps = (quote?.from.symbol ?? from.token.symbol) !== (quote?.to.symbol ?? to.token.symbol);
  const via = quote?.via && quote.via !== 'relay' ? `Relay + ${quote.via}` : 'Relay';
  /* Where it lands: the address typed — or, until a right one is, that one is to be typed; else the person's own. */
  const lands = recipient ? t('move.route.toOther', { address: shortAddress(recipient) }) : typed ? t('move.route.toTyped') : tradingUsdc ? t('move.route.toAccount') : to.chain.id === HYPERCORE ? t('move.route.toHl') : t('move.route.toWallet');
  const line = ([label, value, tone]: [string, ReactNode, string?]) => (
    <div key={label} data-tone={tone}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  let rows: [string, ReactNode, string?][] = [];
  let details: [string, ReactNode, string?][] = [];
  if (quote) {
    const floorPct = floorPctOf(quote);
    const pct = `${floorPct.toLocaleString(locale, { maximumFractionDigits: floorPct < 1 ? 2 : 1 })}%`;
    const impact = quote.kind === 'swap' && quote.swapImpact !== null && quote.swapImpact !== 0 ? quote.swapImpact : null;
    rows = [
      [t('quote.gas'), usdOf(quote.fees.gasUsd)],
      [t('quote.relay'), usdOf(quote.fees.relayUsd)],
      ...(quote.fees.fillUsd ? ([[t('quote.fill'), usdOf(quote.fees.fillUsd)]] as [string, ReactNode][]) : []),
      [t('quote.rxn'), quote.bps > 0 && quote.fees.rxnUsd ? `${usdOf(quote.fees.rxnUsd)} · ${(quote.bps / 100).toFixed(2)}%` : t('quote.rxnFree'), quote.bps > 0 && quote.fees.rxnUsd ? undefined : 'rxn'],
      /* A price impact past the warning stays in view; a small one waits under «Details». */
      ...(impact !== null && impact < -IMPACT_WARN ? ([[t('quote.impact'), `${impact.toFixed(2)}%`, 'bad']] as [string, ReactNode, string?][]) : []),
      ...(quote.cost ? ([[t('quote.total'), `${usdOf(quote.cost.lossUsd)} · ${quote.cost.lossPct.toFixed(2)}%`, 'total']] as [string, ReactNode, string?][]) : []),
    ];
    details = [
      [t('quote.slippage'), slippage === null ? `${t('quote.auto')} · ${pct}` : pct],
      ...(quote.rate !== null && quote.rate > 0 && swaps ? ([[t('quote.rate'), rateText(quote)]] as [string, ReactNode][]) : []),
      ...(impact !== null && impact >= -IMPACT_WARN ? ([[t('quote.impact'), `${impact > 0 ? '+' : ''}${impact.toFixed(2)}%`]] as [string, ReactNode][]) : []),
    ];
  }
  return (
    <>
      <ol className={b.route} data-priced={!!quote}>
        <li>
          <span className={b.stepMark} aria-hidden="true">
            <Logo src={from.chain.icon} label={from.chain.name} size={20} />
          </span>
          <span className={b.stepText}>
            <b>{from.chain.name}</b>
            {quote && <small>{t('steps.signatures', { n: quote.steps.length })}</small>}
          </span>
          <span className={b.stepTime} />
        </li>
        <li>
          <span className={b.stepMark} data-kind="route" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14">
              <path d="M4 7h11m0 0-3-3m3 3-3 3M20 17H9m0 0 3-3m-3 3 3 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className={b.stepText}>
            <b>{via}</b>
            <small>{swaps ? t('move.route.swaps', { from: quote?.from.symbol ?? from.token.symbol, to: quote?.to.symbol ?? to.token.symbol }) : t('move.route.moves', { symbol: quote?.from.symbol ?? from.token.symbol, chain: to.chain.name })}</small>
          </span>
          <span className={b.stepTime}>{quote ? (secondsText(t, quote.seconds) ?? '') : ''}</span>
        </li>
        <li>
          <span className={b.stepMark} aria-hidden="true">
            <Logo src={to.chain.icon} label={to.chain.name} size={20} />
          </span>
          <span className={b.stepText}>
            <b>{to.chain.name}</b>
            <small>{lands}</small>
          </span>
          <span className={b.stepTime} />
        </li>
      </ol>
      {rows.length > 0 && <dl className={b.costs}>{rows.map(line)}</dl>}
      {/* The form's own figure is the one live region for what arrives: this one is read, not announced twice. */}
      <div className={b.getRow}>
        <span>{t('youGet')}</span>
        <b>{quote ? `${shown(quote.to.units, quote.to.decimals)} ${quote.to.symbol}` : quoting ? '…' : '—'}</b>
      </div>
      {/* The floor the (i) under the button speaks of: on view, not under «Details». */}
      {quote && (
        <p className={b.getMin}>
          <span>{t('quote.min')}</span>
          <span>{`${shown(quote.to.min, quote.to.decimals)} ${quote.to.symbol}`}</span>
        </p>
      )}
      {details.length > 0 && (
        <>
          <button type="button" className={`${b.linkButton} ${b.detailsToggle}`} aria-expanded={more} onClick={() => setMore((m) => !m)}>
            {t('errors.details')}
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" data-open={more}>
              <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {more && <dl className={`${b.costs} ${b.detailRows}`}>{details.map(line)}</dl>}
        </>
      )}
    </>
  );
}

/** «2 minutes ago», «yesterday»: in the page's language, by the browser's own words for time. */
function agoText(locale: string, at: number, now: number): string {
  const s = Math.round((at - now) / 1000);
  const words = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const a = Math.abs(s);
  if (a < 60) return words.format(s, 'second');
  if (a < 3_600) return words.format(Math.round(s / 60), 'minute');
  if (a < 86_400) return words.format(Math.round(s / 3_600), 'hour');
  return words.format(Math.round(s / 86_400), 'day');
}

/** The wallet's last transfers beside the form, each with its state; the rest in the drawer. */
function RecentTransfers({ t, items, failed, connected, chainOf, onAll }: { t: T<'bridge'>; items: readonly HistoryItem[] | null; failed: boolean; connected: boolean; chainOf: (id: number) => BridgeChain | undefined; onAll: () => void }) {
  const locale = useLocale();
  const now = Date.now();
  const list = items ? items.slice(0, RECENT) : null;
  return (
    <section className={b.sideCard} aria-labelledby="bridge-recent">
      <div className={b.sideHead}>
        <h2 id="bridge-recent" className={b.sideTitle}>
          {t('move.recent')}
        </h2>
        {items && items.length > RECENT && (
          <button type="button" className={b.linkButton} onClick={onAll}>
            {t('history.showAll', { n: items.length })}
          </button>
        )}
      </div>
      {!connected ? (
        <p className={b.quiet}>{t('history.connect')}</p>
      ) : failed ? (
        <p className={b.quiet}>{t('history.unread')}</p>
      ) : !list ? (
        <p className={b.quiet}>…</p>
      ) : list.length === 0 ? (
        <p className={b.quiet}>{t('history.empty')}</p>
      ) : (
        <ul className={b.recent}>
          {list.map((item) => {
            const where = [item.from && chainOf(item.from.chainId)?.name, item.to && chainOf(item.to.chainId)?.name].filter(Boolean).join(' → ');
            const what = item.from ? `${item.from.amount ? shownValue(Number(item.from.amount)) : ''} ${item.from.symbol}`.trim() : '';
            return (
              <li key={item.id}>
                <a className={b.recentRow} href={`https://relay.link/transaction/${item.id}`} target="_blank" rel="noopener noreferrer">
                  <span className={b.recentWhat}>
                    {what}
                    {where && <span className={b.dim}>{` · ${where}`}</span>}
                  </span>
                  <span className={b.badge} data-status={item.status}>
                    {t(`history.${item.status}`)}
                  </span>
                  <span className={b.dim}>{item.at ? agoText(locale, item.at, now) : ''}</span>
                  <span className={b.recentGot}>{item.status === 'success' && item.to?.amount ? `+${shownValue(Number(item.to.amount))} ${item.to.symbol}` : ''}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Relay's own word for where USDC lands on Hyperliquid — «USDC (Perps)», «USDC (Spot)». */
const flavorOf = (token: Token): string | null => token.name.match(/\((Perps|Spot)\)/)?.[1] ?? null;

/** The wallet's transfers through Relay: a drawer, the last few first, the rest on «Show all». */
function TransfersDrawer({ t, items, failed, connected, chainOf, onConnect, onClose }: { t: T<'bridge'>; items: readonly HistoryItem[] | null; failed: boolean; connected: boolean; chainOf: (id: number) => BridgeChain | undefined; onConnect: () => void; onClose: () => void }) {
  const locale = useLocale();
  const [all, setAll] = useState(false);
  useEscape(onClose);
  const list = items ? (all ? items : items.slice(0, 5)) : null;
  return (
    <div className={`${b.scrim} ${b.scrimSide}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className={b.drawer} role="dialog" aria-modal="true" aria-label={t('history.title')}>
        <div className={b.sheetHead}>
          <h2 className={b.h2}>{t('history.title')}</h2>
          <button type="button" className={b.close} aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        </div>
        <div className={b.sheetBody}>
          {!connected ? (
            <>
              <p className={b.quiet}>{t('history.connect')}</p>
              <ConnectWallet onClick={onConnect} />
            </>
          ) : failed ? (
            <p className={b.quiet}>{t('history.unread')}</p>
          ) : !list ? (
            <p className={b.quiet}>…</p>
          ) : list.length === 0 ? (
            <p className={b.quiet}>{t('history.empty')}</p>
          ) : (
            <ul className={b.history}>
              {list.map((item) => {
                const fromChain = item.from ? chainOf(item.from.chainId) : undefined;
                const toChain = item.to ? chainOf(item.to.chainId) : undefined;
                const when = item.at ? new Date(item.at).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
                const side = (s: HistoryItem['from'], chain: BridgeChain | undefined) =>
                  s ? (
                    <span className={b.historySide}>
                      {chain && <Logo src={chain.icon} label={chain.name} size={16} />}
                      <span>{s.amount ? shownValue(Number(s.amount)) : ''}</span>
                      <span className={b.dim}>{s.symbol}</span>
                    </span>
                  ) : null;
                return (
                  <li key={item.id}>
                    <a href={`https://relay.link/transaction/${item.id}`} target="_blank" rel="noopener noreferrer" className={b.historyRow}>
                      <span className={b.historyMain}>
                        {side(item.from, fromChain)}
                        <span className={b.arrow} aria-hidden="true">
                          →
                        </span>
                        {side(item.to, toChain)}
                      </span>
                      <span className={b.historyMeta}>
                        <span className={b.badge} data-status={item.status}>
                          {t(`history.${item.status}`)}
                        </span>
                        <span className={b.dim}>{when}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
          {items && items.length > 5 && !all && (
            <button type="button" className={b.ghost} onClick={() => setAll(true)}>
              {t('history.showAll', { n: items.length })}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

/**
 * The token picker, one modal for both sides: networks on the left — search, all networks, the main ones, A–Z — and the
 * tokens on the right: search or an address, the network's main tokens as chips, then the list (Relay's order, by its
 * 24-hour volume) with the network's badge, a short address and the wallet's balance. A full-screen sheet on a phone,
 * the networks a row of chips there.
 */
function TokenModal({
  t,
  picker,
  chains,
  balances,
  owner,
  unified,
  onBalances,
  onChain,
  onPick,
  onClose,
}: {
  t: T<'bridge'>;
  picker: Picker;
  chains: readonly BridgeChain[];
  balances: Readonly<Record<string, string>>;
  owner: string | null;
  unified: boolean;
  onBalances: (chain: BridgeChain, owner: string, tokens: readonly Token[]) => void;
  onChain: (chain: BridgeChain) => void;
  onPick: (chain: BridgeChain, token: Token) => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(false);
  const [chainQ, setChainQ] = useState('');
  const [q, setQ] = useState('');
  const [tokens, setTokens] = useState<readonly Token[] | null>(null);
  const [chainsOpen, setChainsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const chain = picker.chain;
  useEscape(onClose);
  useEffect(() => input.current?.focus(), []);

  useEffect(() => {
    setTokens(null);
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      const list = await fetchTokens(all ? 'all' : chain.id, q, ctrl.signal).catch(() => null);
      if (ctrl.signal.aborted) return;
      const found = list ?? (all ? [] : chain.featured);
      setTokens(found);
      if (!all && owner && picker.side === 'from') onBalances(chain, owner, found.slice(0, 40));
    }, q ? 300 : 0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the network and the search are what matter
  }, [all, chain.id, q]);

  const featured = FEATURED.map((id) => chains.find((c) => c.id === id)).filter((c): c is BridgeChain => !!c);
  const term = chainQ.trim().toLowerCase();
  const az = useMemo(() => [...chains].sort((x, y) => x.name.localeCompare(y.name, 'en')).filter((c) => !term || c.name.toLowerCase().includes(term)), [chains, term]);
  const chainOf = (id: number) => chains.find((c) => c.id === id);
  /* A unified account has one USDC on Hyperliquid — spot's, its margin: Perps' is not offered beside it. */
  const hidden = (tok: Token) => unified && tok.chainId === HYPERCORE && tok.address === PERPS_USDC;
  const sorted = useMemo(() => {
    if (!tokens) return null;
    const held = (tok: Token) => (picker.side === 'from' ? BigInt(balances[key(tok)] ?? '0') : 0n);
    const trust = (tok: Token) => (q || tok.verified ? 1 : 0);
    return [...tokens].filter((tok) => chainOf(tok.chainId) && !hidden(tok)).sort((x, y) => (held(y) > held(x) ? 1 : held(y) < held(x) ? -1 : trust(y) - trust(x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the networks do not change while open
  }, [tokens, balances, picker.side, q, unified]);

  const pickChain = (c: BridgeChain | 'all') => {
    if (c === 'all') setAll(true);
    else {
      setAll(false);
      onChain(c);
    }
    setChainsOpen(false);
  };

  const short = (address: string) => (address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address);

  return (
    <div className={b.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${b.sheet} ${b.sheetWide}`} role="dialog" aria-modal="true" aria-label={t('pickToken')}>
        <div className={b.sheetHead}>
          <h2 className={b.h2}>{t('pickToken')}</h2>
          <button type="button" className={b.close} aria-label={t('close')} onClick={onClose}>
            ×
          </button>
        </div>
        <div className={b.pickerGrid}>
          {/* Networks */}
          <nav className={b.chainCol} data-open={chainsOpen} aria-label={t('pickChain')}>
            <input className={b.search} value={chainQ} onChange={(e) => setChainQ(e.target.value)} placeholder={t('searchChains')} aria-label={t('searchChains')} spellCheck={false} autoComplete="off" />
            <div className={b.chainScroll}>
              {!term && (
                <>
                  <button type="button" className={b.chainRow} aria-pressed={all} onClick={() => pickChain('all')}>
                    <span className={b.allMark} aria-hidden="true">
                      ▦
                    </span>
                    <span>{t('allChains')}</span>
                  </button>
                  <p className={b.groupLabel}>★ {t('featured')}</p>
                  {featured.map((c) => (
                    <button key={c.id} type="button" className={b.chainRow} aria-pressed={!all && c.id === chain.id} onClick={() => pickChain(c)}>
                      <Logo src={c.icon} label={c.name} size={22} eager />
                      <span>{c.name}</span>
                    </button>
                  ))}
                  {chains.length > 1 && <p className={b.groupLabel}>{t('chainsAZ')}</p>}
                </>
              )}
              {/* One network only (the deposit window's Hyperliquid): it stands once, not again under A–Z. */}
              {(chains.length > 1 || term) && az.map((c) => (
                <button key={c.id} type="button" className={b.chainRow} aria-pressed={!all && c.id === chain.id} onClick={() => pickChain(c)}>
                  <Logo src={c.icon} label={c.name} size={22} />
                  <span>{c.name}</span>
                </button>
              ))}
              {az.length === 0 && <p className={b.quiet}>{t('noChains')}</p>}
            </div>
          </nav>

          {/* Tokens */}
          <div className={b.tokenCol}>
            <input ref={input} className={b.search} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} spellCheck={false} autoComplete="off" />
            {/* On a phone: the networks as chips, «More» for the whole list. */}
            <div className={b.chainChips} role="group" aria-label={t('pickChain')}>
              <button type="button" aria-pressed={all} onClick={() => pickChain('all')}>
                {t('allShort')}
              </button>
              {featured.map((c) => (
                <button key={c.id} type="button" aria-pressed={!all && c.id === chain.id} onClick={() => pickChain(c)} aria-label={c.name} title={c.name}>
                  <Logo src={c.icon} label={c.name} size={22} eager />
                </button>
              ))}
              <button type="button" aria-expanded={chainsOpen} onClick={() => setChainsOpen((o) => !o)}>
                {t('moreChains')}
              </button>
            </div>
            {!all && !q && chain.featured.filter((tok) => !hidden(tok)).length > 1 && (
              <div className={b.quickChips} role="group" aria-label={t('popular', { chain: chain.name })}>
                {chain.featured.filter((tok) => !hidden(tok)).slice(0, 6).map((tok) => (
                  <button key={tok.address} type="button" onClick={() => onPick(chain, tok)}>
                    <Logo src={tok.logo} label={tok.symbol} size={18} />
                    {tok.symbol}
                    {/* Two USDC on Hyperliquid (Perps and Spot): the chip says which. */}
                    {chain.featured.filter((x) => !hidden(x) && x.symbol === tok.symbol).length > 1 && flavorText(t, tok, unified) && <span className={b.tokName}>{flavorText(t, tok, unified)}</span>}
                  </button>
                ))}
              </div>
            )}
            <p className={b.groupLabel}>{all ? t('topAll') : t('popular', { chain: chain.name })}</p>
            <div className={b.tokenScroll}>
              {!sorted ? (
                <p className={b.quiet}>{t('loadingTokens')}</p>
              ) : sorted.length === 0 ? (
                <p className={b.quiet}>{t('noTokens', { chain: all ? t('allChains') : chain.name })}</p>
              ) : (
                <ul className={b.list}>
                  {sorted.map((tok) => {
                    const tokChain = chainOf(tok.chainId)!;
                    const held = balances[key(tok)];
                    return (
                      <li key={key(tok)}>
                        <button type="button" className={b.row} onClick={() => onPick(tokChain, tok)}>
                          <TokenMark token={tok} chain={tokChain} size={34} />
                          <span className={b.rowText}>
                            <span>
                              {tok.symbol} {flavorText(t, tok, unified) ? <span className={b.tokName}>{flavorText(t, tok, unified)}</span> : tok.name && tok.name !== tok.symbol && <span className={b.tokName}>{tok.name}</span>} {!tok.verified && <span className={b.unverified}>{t('unverified')}</span>}
                            </span>
                            <span className={b.dim}>
                              {tokChain.name} <span className={b.mono}>{short(tok.address)}</span>
                            </span>
                          </span>
                          {picker.side === 'from' && held && held !== '0' && <span className={b.rowBalance}>{shown(held, tok.decimals)}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
