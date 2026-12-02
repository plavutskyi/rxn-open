'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { ROUTE_CHAINS, ROUTE_SOURCES, SOLANA_CHAIN, chainOf, baseUnits, type RouteStatus } from '@/lib/deposit/relay';
import { fetchQuote, fetchRoom, readStatus, runSteps, settled, signaturesOf, statusKey, type PageQuote, type Progress, type StepProblem, type StepRefusal, type WalletRoom } from '@/lib/deposit/route';
import { connectSolana, discoverSolanaWallets, type SolanaWallet } from '@/lib/deposit/solana-wallet';
import { readStanding } from '@/lib/trading/account';
import { useTrading } from '@/lib/trading/store';
import { shortAddress } from '@/lib/wallet/providers';
import { solText } from '@/lib/deposit/solana-node';
import { problemText, useWallet, walletError } from '@/lib/wallet/store';
import { Honest, isOwner } from './DepositParts';
import { usd } from './parts';
import d from './deposit.module.css';
import s from './trading.module.css';

/**
 * «Any chain»: Solana or an EVM chain into the account through Relay — the network and the coin, the amount,
 * Relay's quote checked by this site's server, one signature in the person's wallet (a Solana wallet for Solana, the
 * connected wallet for EVM), then the order followed until USDC is on the account. RXN takes no fee.
 */

const QUOTE_AFTER_MS = 600;
const STATUS_EVERY_MS = 3_000;

type Run =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'signing'; progress: Progress }>
  | Readonly<{ kind: 'following'; requestId: string; tx: string | null; receive: number; status: RouteStatus | null; chainId: number }>;

function useSolanaWallets(): readonly SolanaWallet[] {
  const [wallets, setWallets] = useState<readonly SolanaWallet[]>([]);
  useEffect(() => discoverSolanaWallets(window, setWallets), []);
  return wallets;
}

/** The order Relay follows names an incoming transaction other than the one this wallet sent: never said to be filling. */
function strayed(run: Run): boolean {
  if (run.kind !== 'following' || !run.tx || !run.status || run.status.inTxs.length === 0) return false;
  const sent = run.tx;
  const evm = /^0x/.test(sent);
  return !run.status.inTxs.some((tx) => (evm ? tx.toLowerCase() === sent.toLowerCase() : tx === sent));
}

const amountText = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: value >= 1 ? 2 : 6 });

/** A fresh quote at the press that gives this much less than the one on screen is shown first, not signed. */
const MOVED = 0.005;

/** The quote in one line: what arrives, Relay's fee, the networks', the time — each only as Relay said it. */
function quoteLine(t: T<'wallet'>, quote: PageQuote, newAccount: boolean): string {
  const parts = [t('route.quote.get', { amount: amountText(quote.receive) })];
  if (quote.relayFeeUsd !== null) parts.push(t('route.quote.relay', { fee: usd(quote.relayFeeUsd) }));
  if (quote.gasUsd !== null) parts.push(t(newAccount && quote.gasUsd >= 1 ? 'route.quote.networkActivation' : 'route.quote.network', { fee: usd(quote.gasUsd, quote.gasUsd < 0.01 ? 4 : 2) }));
  if (quote.seconds !== null) parts.push(t('deposit.eta', quote.seconds <= 60 ? { n: String(Math.max(1, Math.round(quote.seconds))), unit: 's' } : { n: String(Math.round(quote.seconds / 60)), unit: 'm' }));
  return parts.join(' · ');
}

/** Why the wallet's steps did not go, in the page's words: the person's «no», a step's own problem, the server's or the wallet's words. */
function runProblem(t: T<'wallet'>, e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === 4001 || code === 'ACTION_REJECTED' || /reject|denied|declined/i.test(String((e as Error)?.message))) return t('errors.declined');
  const step = (e as { step?: StepProblem; chain?: string } | null)?.step;
  if (step) return t(`route.steps.${step}`, { chain: (e as { chain?: string }).chain ?? '' });
  return e instanceof Error && e.message ? e.message : problemText(t, walletError(e));
}

export default function DepositRoute({ owner }: { owner: string }) {
  const t = useT('wallet');
  const wallet = useWallet((st) => st.wallet);
  const unified = useTrading((st) => st.profile?.mode === 'unified');
  const newAccount = useTrading((st) => st.profile?.exists === false);
  /* An account opened with a Solana wallet pays from that wallet: Solana and the wallet already picked. */
  const own = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? (wallet?.solana?.() ?? null) : null;
  /* Such an account has no EVM wallet to pay from another chain: Solana alone, and SOL first — what a Seeker holds. */
  const chains = own ? ROUTE_CHAINS.filter((c) => c.vm === 'svm') : ROUTE_CHAINS;
  const [chainId, setChainId] = useState<number>(own ? SOLANA_CHAIN : ROUTE_CHAINS[0]!.chainId);
  const sources = ROUTE_SOURCES.filter((src) => src.chainId === chainId);
  const [sourceId, setSourceId] = useState<string>((own ? sources.find((src) => src.native) : null)?.id ?? sources[0]!.id);
  const source = sources.find((src) => src.id === sourceId) ?? sources[0]!;
  const chain = chainOf(chainId)!;
  const solanaWallets = useSolanaWallets();
  const [solana, setSolana] = useState<Readonly<{ wallet: SolanaWallet; address: string }> | null>(own);
  const [text, setText] = useState('');
  const [quote, setQuote] = useState<PageQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [run, setRun] = useState<Run>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const field = useId();
  const latest = useRef(0);

  const sender = chain.vm === 'svm' ? solana?.address ?? null : owner;
  const units = baseUnits(text, source.decimals);
  /* SOL from a Solana wallet: its balance read first, and no more than it can send — the network's fee and a reserve stay. */
  const roomed = chain.vm === 'svm' && source.native;
  const [room, setRoom] = useState<WalletRoom | 'unread' | null>(null);
  const [roomAsk, setRoomAsk] = useState(0);
  const over = roomed && room !== null && room !== 'unread' && units !== null && units > room.max;
  /* While the wallet is asked or an order is on its way, nothing new is quoted; a settled order leaves the window free. */
  const busy = run.kind === 'signing';
  const following = run.kind === 'following' && !(run.status && settled(run.status.status));
  const locked = busy || following;

  /* The wallet's SOL whenever the wallet or the coin changes, and again after a deposit went or the server found it short. */
  useEffect(() => {
    setRoom(null);
    if (!roomed || !sender) return;
    const ctrl = new AbortController();
    fetchRoom(sender, ctrl.signal).then((read) => setRoom(read ?? 'unread'), () => undefined);
    return () => ctrl.abort();
  }, [roomed, sender, roomAsk]);

  /* A quote a moment after the amount settles; a newer ask wins over an older answer. */
  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    if (!sender || units === null || locked || over) return;
    const ctrl = new AbortController();
    const ask = ++latest.current;
    const timer = setTimeout(async () => {
      setQuoting(true);
      const answer = await fetchQuote({ source: source.id, amount: text.trim(), owner, sender, unified }, ctrl.signal).catch(() => null);
      if (ask !== latest.current || !answer) return;
      setQuoting(false);
      if ('error' in answer) setQuoteError(answer.error ?? t('route.noQuote'));
      else setQuote(answer);
    }, QUOTE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      setQuoting(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `units` follows `text`; `t` follows the page's language
  }, [source.id, text, sender, owner, unified, locked, over]);

  /* The order followed until it settles; the account asked again once USDC arrived. */
  useEffect(() => {
    if (run.kind !== 'following' || (run.status && settled(run.status.status))) return;
    let live = true;
    const timer = setInterval(async () => {
      const status = await readStatus(run.requestId);
      if (!live || !status) return;
      setRun((now) => (now.kind === 'following' && now.requestId === run.requestId ? { ...now, status } : now));
      if (status.status === 'success') {
        const trading = useTrading.getState();
        if (trading.profile && !trading.profile.exists && isOwner(owner))
          void readStanding(owner).then((standing) => {
            const now = useTrading.getState();
            if (isOwner(owner) && now.profile) useTrading.setState({ profile: { ...now.profile, ...standing } });
          }, () => undefined);
      }
    }, STATUS_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [run, owner]);

  const go = async () => {
    if (!sender || units === null) return;
    const shown = quote;
    setError(null);
    setRun({ kind: 'signing', progress: { at: 0, of: 1 } });
    /* A fresh quote at the press — the one on screen may be a minute old — with its Solana transaction compiled now. */
    const fresh = await fetchQuote({ source: source.id, amount: text.trim(), owner, sender, unified, compile: true }).catch(() => null);
    if (!fresh || 'error' in fresh) {
      setRun({ kind: 'idle' });
      const problem = fresh && 'error' in fresh ? fresh.problem : undefined;
      setError(problem ? t(`route.refused.${problem satisfies StepRefusal}`) : ((fresh && 'error' in fresh ? fresh.error : null) ?? t('route.noQuote')));
      if (problem === 'balance') setRoomAsk((n) => n + 1);
      return;
    }
    /* Worse than what the person agreed to: shown first, signed only on another press. */
    if (!shown || fresh.receive < shown.receive * (1 - MOVED)) {
      setRun({ kind: 'idle' });
      setError(t('route.moved', { amount: amountText(fresh.receive) }));
      return;
    }
    setQuote(fresh);
    try {
      const tx = await runSteps(fresh, { evm: wallet?.provider ?? null, owner, solana }, (progress) => setRun({ kind: 'signing', progress }));
      setRun({ kind: 'following', requestId: fresh.requestId, tx, receive: fresh.receive, status: null, chainId: source.chainId });
      setText('');
      setRoomAsk((n) => n + 1);
    } catch (e) {
      setRun({ kind: 'idle' });
      setError(runProblem(t, e));
    }
  };

  const status = run.kind === 'following' ? run.status : null;
  const txLink = run.kind === 'following' && run.tx ? `${chainOf(run.chainId)?.explorer}/tx/${run.tx}` : null;

  return (
    <div className={d.pane}>
      {chains.length > 1 && (
        <div className={d.assets} role="group" aria-label={t('route.fromNetwork')}>
        {chains.map((c) => (
          <button
            key={c.chainId}
            type="button"
            className={d.asset}
            aria-pressed={c.chainId === chainId}
            disabled={busy}
            onClick={() => {
              setChainId(c.chainId);
              setSourceId(ROUTE_SOURCES.find((src) => src.chainId === c.chainId)!.id);
            }}
          >
            {c.name}
          </button>
        ))}
        </div>
      )}
      {sources.length > 1 && (
        <div className={s.seg} role="group" aria-label={t('route.coin')}>
          {sources.map((src) => (
            <button key={src.id} type="button" className={s.segItem} aria-pressed={src.id === source.id} disabled={busy} onClick={() => setSourceId(src.id)}>
              {src.symbol}
            </button>
          ))}
        </div>
      )}
      {chain.vm === 'svm' &&
        (solana ? (
          <p className={d.facts}>
            {t('route.from', { wallet: solana.wallet.name, address: shortAddress(solana.address) })}{' '}
            <button type="button" className={s.textButton} disabled={busy} onClick={() => setSolana(null)}>
              {t('route.change')}
            </button>
          </p>
        ) : solanaWallets.length === 0 ? (
          <p className={s.quiet}>
            {t('route.noSolana')}{' '}
            <a className={s.link} href="https://phantom.com" target="_blank" rel="noopener noreferrer">
              {t('route.getPhantom')}
            </a>
          </p>
        ) : (
          <div className={s.walletList}>
            {solanaWallets.map((w) => (
              <button
                key={w.id}
                type="button"
                className={s.walletItem}
                onClick={async () => {
                  setError(null);
                  try {
                    setSolana({ wallet: w, address: await connectSolana(w) });
                  } catch (e) {
                    setError(problemText(t, walletError(e)));
                  }
                }}
              >
                {w.icon ? <img src={w.icon} alt="" width={22} height={22} /> : <span className={s.walletBlank} aria-hidden="true" />}
                {w.name}
              </button>
            ))}
          </div>
        ))}
      {sender && (
        <>
          <label className={s.field} htmlFor={field}>
            <span>{t('common.amount')}</span>
            <input id={field} inputMode="decimal" autoComplete="off" placeholder="0" value={text} disabled={locked} onChange={(e) => setText(e.target.value.replace(',', '.'))} />
            <span className={s.unit}>{source.symbol}</span>
          </label>
          {roomed && room !== null && (
            <p className={room === 'unread' ? s.bad : d.facts}>
              {room === 'unread' ? (
                <>
                  {t('route.unread')}{' '}
                  <button type="button" className={s.textButton} onClick={() => setRoomAsk((n) => n + 1)}>
                    {t('common.tryAgain')}
                  </button>
                </>
              ) : (
                <>
                  {t('route.walletSol', { balance: solText(room.balance) })}
                  {room.max > 0n && (
                    <>
                      {' · '}
                      <button type="button" className={s.textButton} disabled={locked} onClick={() => setText(solText(room.max))}>
                        {t('route.max')}
                      </button>
                    </>
                  )}
                </>
              )}
            </p>
          )}
          <p className={quoteError || over ? s.bad : d.facts} aria-live="polite">
            {over
              ? room.max > 0n
                ? t('route.over', { max: solText(room.max) })
                : t('route.walletEmpty', { balance: solText(room.balance) })
              : quoteError
              ? quoteError
              : quote
                ? quoteLine(t, quote, newAccount)
                : quoting
                  ? t('route.asking')
                  : t('route.intro', { chain: chain.name })}
          </p>
          <button type="button" className={s.act} disabled={!quote || busy || following} onClick={() => void go()}>
            {busy
              ? run.progress.of > 1
                ? t('route.confirmStep', { at: run.progress.at, of: run.progress.of })
                : t('common.confirmInWallet')
              : quote && signaturesOf(quote) > 1
                ? t('route.depositSignatures', { n: signaturesOf(quote) })
                : t('common.deposit')}
          </button>
        </>
      )}
      {error && <p className={s.bad}>{error}</p>}
      {run.kind === 'following' && (
        <p className={strayed(run) || status?.status === 'failure' ? s.bad : status?.status === 'success' ? s.good : s.quiet} role="status">
          {strayed(run) ? t('route.strayed') : status?.status === 'success' ? t('route.arrived', { amount: amountText(run.receive) }) : status ? t(`route.status.${statusKey(status.status)}`) : t('route.sent')}{' '}
          {txLink && (
            <a className={d.txLink} href={txLink} target="_blank" rel="noopener noreferrer">
              {t('common.tx')}
            </a>
          )}
        </p>
      )}
      <Honest label={t('route.aboutLabel')} about={t('route.about')}>
        {t('route.honest')}
      </Honest>
    </div>
  );
}
