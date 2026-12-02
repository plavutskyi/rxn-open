'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFormat, useHref } from '@/i18n/client';
import { TERMINAL } from '@/lib/places';
import { backOver, gasFor, keptAfterBuy, roundTripOf } from '@/engine/elysium-sell-check';
import { loadBridge, type BridgeChain, type PageQuote, type QuoteError, type QuoteInput, type Token } from './bridge-door';
import type { AccountState } from '../account/useAccount';
import { INTO_ELYSIUM } from './Balance';
import type { Balance, Move, RadarToken, SellAnswer } from './types';
import type { ReadState } from './useRead';
import { short, useWords } from './words';
import s from './hub.module.css';

/**
 * Swap, checked: before a person buys a token on Elysium with the USDC of their Hyperliquid account, RXN
 *
 * 1. quotes the buy through RXN's bridge (`/api/bridge?op=quote`, every step checked by its server);
 * 2. simulates a sale of exactly what the buy gets on Elysium itself (`/api/elysium?read=sell`: the token from its pool
 *    to a buyer, on to another wallet, back into its pool — taxes measured, a refusal caught);
 * 3. quotes selling what the wallet would then hold back to the same USDC, and counts the whole round trip with the
 *    token's own tax on the sale and the sale's gas in HYPE on Elysium — and whether this wallet's HYPE there covers it.
 *
 * The buy is offered only when all of it was read and passed: a sale that failed, was not simulated, a way back over
 * the bridge's own limit, gas not covered or not read — each says why and offers nothing. The person signs here, in
 * their own wallet, the steps of a quote asked again at the press (`lib/bridge/client.ts` `runSteps`, loaded through
 * `bridge-door.ts` only in a build that trades and serves the bridge): the token and
 * the amount checked are the ones signed — the check keeps them, not the fields. Then the order is followed until it
 * lands.
 */

const ELYSIUM = 99901;
const AMOUNTS = [25, 50, 100, 250] as const;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** A check older than this is asked again before a buy. */
const FRESH_MS = 60_000;
/** How often, and how long, an order is followed after it is sent. */
const FOLLOW = { everyMs: 4_000, forMs: 10 * 60_000 } as const;

type Usdc = Readonly<{ chain: BridgeChain; token: Token }>;
type Sell = Readonly<{ ok: true; data: SellAnswer } | { ok: false; code: string; retryInSec: number }> | null;

/** What a check was asked for: the buy signs exactly this, whatever the fields say by then. */
type Asked = Readonly<{ token: string; units: string; amountText: string; address: string; symbol: string }>;
type Check = Readonly<
  | { state: 'idle' }
  | { state: 'checking'; asked: Asked }
  | { state: 'refused'; asked: Asked; refusal: QuoteError }
  | { state: 'done'; asked: Asked; at: number; buy: PageQuote; sell: Sell; back: PageQuote | QuoteError | null }
>;
type Bridge = Awaited<ReturnType<NonNullable<typeof loadBridge>>>;
type StatusKey = ReturnType<Bridge['statusKey']>;
type Sending = Readonly<
  | { state: 'idle' }
  | { state: 'signing'; step: number; total: number }
  | { state: 'following'; requestId: string; status: StatusKey }
  | { state: 'failed'; words: string }
>;

const isQuote = (q: PageQuote | QuoteError | null): q is PageQuote => !!q && 'steps' in q;

/** An amount in its units as a number to show. */
const amountOf = (a: Readonly<{ units: string; decimals: number }>) => Number(a.units) / 10 ** a.decimals;

/** Dollars typed as USDC's base units, or null. */
function unitsOf(text: string, decimals: number): string | null {
  const m = /^(\d{1,9})(?:[.,](\d*))?$/.exec(text.trim());
  if (!m) return null;
  const fraction = (m[2] ?? '').slice(0, decimals).padEnd(decimals, '0');
  const units = BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt(fraction || '0');
  return units > 0n ? units.toString() : null;
}

/** The sale's simulation for a token and the amount a buy gets (`/api/elysium?read=sell`). */
async function sellCheck(token: string, units: string, signal: AbortSignal): Promise<Sell> {
  try {
    const response = await fetch(`/api/elysium?read=sell&token=${token}&amount=${units}`, { signal, headers: { accept: 'application/json' }, cache: 'no-store' });
    return response.ok ? ((await response.json()) as Sell) : null;
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') throw error;
    return null;
  }
}

const aborted = (error: unknown) => (error as { name?: unknown } | null)?.name === 'AbortError';

export function Swap({ account, move, tokens, picked, balance }: { account: AccountState; move: Move; tokens: readonly RadarToken[]; picked: string | null; balance: ReadState<Balance> }) {
  const t = useWords();
  const f = useFormat();
  const href = useHref();
  const [typed, setTyped] = useState(picked ?? '');
  const [amount, setAmount] = useState('100');
  const [usdc, setUsdc] = useState<Usdc | null | 'closed'>(move.on && loadBridge ? null : 'closed');
  /* The bridge's browser half, once loaded (a build that does not serve it never loads it). */
  const [bridge, setBridge] = useState<Bridge | null>(null);
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const [sending, setSending] = useState<Sending>({ state: 'idle' });
  const result = useRef<HTMLDivElement | null>(null);
  /* The check in flight: a new one, a change of the fields or leaving the page aborts it. */
  const inFlight = useRef<AbortController | null>(null);
  const following = useRef<ReturnType<typeof setTimeout> | null>(null);
  const address = account.whose?.how === 'wallet' || account.whose?.how === 'terminal' ? account.whose.address : null;
  const provider = account.whose?.how === 'wallet' ? (account.whose.wallet?.provider ?? null) : null;

  const reset = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    setCheck({ state: 'idle' });
  }, []);

  useEffect(
    () => () => {
      inFlight.current?.abort();
      if (following.current) clearTimeout(following.current);
    },
    [],
  );

  useEffect(() => {
    if (picked) {
      setTyped(picked);
      reset();
    }
  }, [picked, reset]);

  /* Another wallet: a check made for the last one is not this one's. */
  useEffect(() => reset(), [address, reset]);

  /* The bridge's own list says whether it serves Elysium here, and the USDC of a Hyperliquid account with its decimals. */
  useEffect(() => {
    if (!move.on || !loadBridge) return;
    const controller = new AbortController();
    loadBridge()
      .then(async (loaded) => {
        setBridge(loaded);
        return loaded.fetchChains(controller.signal);
      })
      .then((chains) => {
        const list = chains ?? [];
        const core = list.find((c) => c.vm === 'hypercore' && c.from);
        const ely = list.find((c) => c.id === ELYSIUM && c.to && c.from);
        /* A Hyperliquid account's perps USDC: the zero token of its sixteen bytes. */
        const token = core?.featured.find((x) => /^0x0{32}$/.test(x.address)) ?? core?.featured.find((x) => x.symbol === 'USDC');
        setUsdc(core && ely && token ? { chain: core, token } : 'closed');
      })
      .catch((error: unknown) => {
        if (!aborted(error)) setUsdc('closed');
      });
    return () => controller.abort();
  }, [move.on]);

  const token = typed.trim().toLowerCase();
  const known = useMemo(() => tokens.find((x) => x.address.toLowerCase() === token) ?? null, [tokens, token]);
  const symbol = known?.symbol ?? (ADDRESS.test(token) ? short(token) : '');
  const ready = usdc !== null && usdc !== 'closed' && bridge !== null;
  const units = ready ? unitsOf(amount, usdc.token.decimals) : null;
  const busy = check.state === 'checking' || sending.state === 'signing';
  const canCheck = ready && address !== null && ADDRESS.test(token) && units !== null && !busy;

  const buyInput = (asked: Asked, core: Usdc): QuoteInput => ({ fromChain: core.chain.id, fromCurrency: core.token.address, toChain: ELYSIUM, toCurrency: asked.token, amount: asked.units, sender: asked.address, recipient: asked.address });

  const run = async () => {
    if (!canCheck || !ready || !units || !address || !bridge) return;
    const { fetchQuote } = bridge;
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const asked: Asked = { token, units, amountText: amount, address: address.toLowerCase(), symbol };
    setSending({ state: 'idle' });
    setCheck({ state: 'checking', asked });
    try {
      const buy = await fetchQuote(buyInput(asked, usdc), controller.signal);
      if (controller.signal.aborted) return;
      if (!isQuote(buy)) {
        setCheck({ state: 'refused', asked, refusal: buy });
        return;
      }
      /* The sale of exactly what the buy gets, simulated on Elysium. */
      const sell = await sellCheck(asked.token, buy.to.units, controller.signal);
      if (controller.signal.aborted) return;
      const passed = sell?.ok && sell.data.check.verdict === 'passed' ? sell.data.check : null;
      /* What the wallet would hold after the token's own tax on the buy, quoted back to the same USDC on Hyperliquid. */
      const back = passed ? await fetchQuote({ fromChain: ELYSIUM, fromCurrency: asked.token, toChain: usdc.chain.id, toCurrency: usdc.token.address, amount: keptAfterBuy(BigInt(buy.to.units), passed).toString(), sender: asked.address, recipient: asked.address }, controller.signal) : null;
      if (controller.signal.aborted) return;
      setCheck({ state: 'done', asked, at: Date.now(), buy, sell, back });
      /* On a phone the answer is under the button: brought into view. */
      requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    } catch (error) {
      if (aborted(error) || controller.signal.aborted) return;
      setCheck({ state: 'refused', asked, refusal: { error: null, code: 'relayDown' } });
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
    }
  };

  const errorWords = (r: QuoteError) => {
    const v = r.values ?? {};
    switch (r.code) {
      case 'noRoute':
        return t('swap.errors.noRoute');
      case 'relayDown':
      case 'busy':
        return t('swap.errors.relayDown');
      case 'chainDown':
        return t('swap.errors.chainDown');
      case 'impact':
      case 'slippage':
        return t('swap.errors.impact');
      case 'elysiumCost':
        return t('swap.errors.elysiumCost', { pct: v.pct ?? '?', usd: v.usd ?? '?', limit: v.limit ?? '?' });
      case 'elysiumUnpriced':
        return t('swap.errors.elysiumUnpriced');
      default:
        return t('swap.errors.other');
    }
  };

  /* The sale back refused, said as what it is: no route — no way back; too dear — what it costs; the service silent — only that. */
  const backRefusal = (r: QuoteError, sym: string) => {
    if (r.code === 'elysiumCost' || r.code === 'impact' || r.code === 'slippage') return `${t('swap.back')}: ${errorWords(r)}`;
    if (r.code === 'relayDown' || r.code === 'busy' || r.code === 'chainDown') return errorWords(r);
    return t('swap.noBack', { symbol: sym });
  };

  const done = check.state === 'done' ? check : null;
  const sell = done?.sell ?? null;
  const sim = sell?.ok ? sell.data.check : null;
  const passed = sim?.verdict === 'passed' ? sim : null;
  const back = done && isQuote(done.back) ? done.back : null;
  const backError = done && done.back && !isQuote(done.back) ? done.back : null;
  const sym = done ? done.buy.to.symbol || done.asked.symbol : symbol;
  const pay = done ? (done.buy.from.usd ?? amountOf(done.buy.from)) : null;
  const trip = back && passed ? roundTripOf({ payUsd: pay, backUsd: back.to.usd, gasUsd: back.fees.gasUsd, sellTaxPct: passed.sellTaxPct }) : null;
  const over = back && passed ? backOver({ fromUsd: back.from.usd, backUsd: back.to.usd, gasUsd: back.fees.gasUsd, sellTaxPct: passed.sellTaxPct, limitPct: move.maxLossPct }) : false;
  const hype = balance.data?.holdings.find((h) => h.symbol === 'HYPE') ?? null;
  const gas = back ? gasFor({ gasUsd: back.fees.gasUsd, hypeUsd: hype?.priceUsd ?? null, heldHype: hype?.amount === null || hype?.amount === undefined ? null : Number(hype.amount) }) : null;
  const feesOf = (q: PageQuote) => [q.fees.relayUsd, q.fees.gasUsd, q.fees.fillUsd, q.fees.rxnUsd].reduce<number | null>((sum, x) => (x === null ? sum : (sum ?? 0) + x), null);
  const offered = !!(done && passed && back && trip && !over && gas?.covered === true);
  const stale = done ? Date.now() - done.at > FRESH_MS : false;

  /** Follows the order until it lands; the balance is read again then. */
  const follow = (requestId: string, until: number) => {
    following.current = setTimeout(async () => {
      if (!bridge) return;
      const status = await bridge.fetchStatus(requestId).catch(() => null);
      const key = status ? bridge.statusKey(status.status) : 'other';
      setSending({ state: 'following', requestId, status: key });
      if (status && bridge.settled(status.status)) {
        balance.reload();
        return;
      }
      if (Date.now() < until) follow(requestId, until);
    }, FOLLOW.everyMs);
  };

  /* The press: the same buy asked again — its price held to the floor the check showed — then signed, step by step. */
  const buyNow = async () => {
    if (!done || !offered || !ready || !provider || !bridge) return;
    const { fetchQuote, runSteps } = bridge;
    if (stale) {
      void run();
      return;
    }
    setSending({ state: 'signing', step: 0, total: 0 });
    try {
      const fresh = await fetchQuote(buyInput(done.asked, usdc));
      if (!isQuote(fresh)) {
        setSending({ state: 'failed', words: errorWords(fresh) });
        return;
      }
      if (fresh.to.address.toLowerCase() !== done.asked.token || BigInt(fresh.to.units) < BigInt(done.buy.to.min)) {
        setSending({ state: 'failed', words: t('swap.moved') });
        return;
      }
      const total = fresh.steps.length;
      await runSteps(fresh, usdc.chain, { evm: provider, owner: done.asked.address, solana: null }, (index, state) => {
        if (state === 'active') setSending({ state: 'signing', step: index + 1, total });
      });
      setSending({ state: 'following', requestId: fresh.requestId, status: 'waiting' });
      follow(fresh.requestId, Date.now() + FOLLOW.forMs);
    } catch (error) {
      const words = error instanceof Error && !('step' in error) ? error.message.slice(0, 160) : t('swap.notSent');
      setSending({ state: 'failed', words });
    }
  };

  const pctText = (pct: number) => f.percent(pct / 100, { maximumFractionDigits: 2 });
  const simWords = () => {
    if (!sell) return t('swap.sim.unchecked', { why: t('swap.sim.why.not-read') });
    if (!sell.ok) return t('swap.sim.unchecked', { why: t('swap.sim.why.spent') });
    const c = sell.data.check;
    if (c.verdict === 'failed') return t(c.at === 'buy' ? 'swap.sim.failedBuy' : c.at === 'transfer' ? 'swap.sim.failedTransfer' : 'swap.sim.failedSale');
    if (c.verdict === 'unchecked') return t('swap.sim.unchecked', { why: t(`swap.sim.why.${c.why}`) });
    return t('swap.sim.passed');
  };
  const heldHype = hype?.amount === null || hype?.amount === undefined ? null : Number(hype.amount);
  const hypeText = (n: number | null) => (n === null ? '—' : f.number(n, { maximumSignificantDigits: 3 }));

  /* Why a checked swap is not offered, in one line — the first that holds. */
  const notOffered = (): string | null => {
    if (!done || !passed) return null;
    if (backError) return null;
    if (back && back.fees.gasUsd === null) return t('swap.gasUnpriced');
    if (!back || !trip) return t('swap.errors.elysiumUnpriced');
    if (over) return t('swap.backOver', { limit: f.percent(move.maxLossPct / 100, { maximumFractionDigits: 0 }) });
    if (gas?.covered === null || gas?.needHype === null) return t('swap.gasUnread');
    if (gas?.covered === false) return t('swap.gasShort', { need: hypeText(gas.needHype), held: hypeText(heldHype) });
    return null;
  };
  const why = notOffered();

  return (
    <div className={s.swap}>
      <div className={s.card}>
        <h2 className={s.cardTitle}>{t('swap.title')}</h2>
        <p className={s.dim} style={{ margin: '0 0 14px', fontSize: 13 }}>
          {t('swap.line')}
        </p>
        {usdc === 'closed' && (
          <div className={`${s.state} ${s.warn}`} role="status">
            <span>{t('swap.closed')}</span>
            <span className={s.soon}>{t('tabs.soon')}</span>
          </div>
        )}
        <div className={s.field}>
          <label htmlFor="ely-token">{t('swap.token')}</label>
          <input id="ely-token" className={s.input} value={typed} placeholder={t('swap.tokenPlaceholder')} spellCheck={false} autoComplete="off" autoCapitalize="off" aria-invalid={token !== '' && !ADDRESS.test(token)} onChange={(e) => (setTyped(e.target.value), reset())} />
          <small className={token !== '' && !ADDRESS.test(token) ? s.down : s.faint}>{token !== '' && !ADDRESS.test(token) ? t('swap.notAddress') : known ? `${known.symbol ?? ''} · ${short(known.address)}` : t('swap.pick')}</small>
        </div>
        <div className={s.field}>
          <label htmlFor="ely-amount">{t('swap.amount')}</label>
          <input id="ely-amount" className={s.input} inputMode="decimal" value={amount} onChange={(e) => (setAmount(e.target.value), reset())} />
          <div className={s.chips}>
            {AMOUNTS.map((a) => (
              <button key={a} type="button" className={s.chip} aria-pressed={amount === String(a)} onClick={() => (setAmount(String(a)), reset())}>
                {f.usd(a, { maximumFractionDigits: 0 })}
              </button>
            ))}
          </div>
          <small className={s.faint}>{t('swap.payFrom')}</small>
        </div>
        {usdc !== 'closed' && !address ? (
          <div className={s.block}>
            <span className={s.dim} style={{ fontSize: 13 }}>
              {t('swap.connect')}
            </span>
            {account.wallets.length > 0 ? (
              account.wallets.slice(0, 2).map((w, i) => (
                <button key={w.info.id} type="button" className={i === 0 ? s.go : s.ghost} disabled={account.busy} onClick={() => void account.connect(w)}>
                  {t('swap.connectWith', { name: w.info.name })}
                </button>
              ))
            ) : (
              <a className={s.ghost} href={href(TERMINAL)}>
                {t('swap.noWallet')}
              </a>
            )}
          </div>
        ) : offered && !provider ? (
          <div className={s.block}>
            <span className={s.dim} style={{ fontSize: 13 }}>
              {t('swap.signHere')}
            </span>
            {account.wallets.slice(0, 2).map((w, i) => (
              <button key={w.info.id} type="button" className={i === 0 ? s.go : s.ghost} disabled={account.busy} onClick={() => void account.connect(w)}>
                {t('swap.connectWith', { name: w.info.name })}
              </button>
            ))}
          </div>
        ) : offered ? (
          <button type="button" className={s.go} style={{ width: '100%' }} disabled={sending.state === 'signing' || sending.state === 'following'} onClick={() => void buyNow()}>
            {sending.state === 'signing' ? t('swap.signing', { n: Math.max(1, sending.step), total: Math.max(1, sending.total) }) : stale ? t('swap.again') : t('swap.buy', { symbol: sym })}
          </button>
        ) : (
          <button type="button" className={s.go} style={{ width: '100%' }} disabled={!canCheck} onClick={() => void run()}>
            {check.state === 'checking' ? t('swap.checking') : done ? t('swap.again') : t('swap.check')}
          </button>
        )}
        {offered && sending.state === 'idle' && (
          <>
            <button type="button" className={`${s.ghost} ${s.small}`} style={{ width: '100%', marginTop: 8 }} onClick={() => void run()}>
              {t('swap.again')}
            </button>
            <p className={s.note}>{t('swap.buyLine')}</p>
          </>
        )}
        {sending.state === 'following' && (
          <p className={s.note} role="status">
            {sending.status === 'arrived' ? t('swap.status.arrived', { symbol: sym }) : t(`swap.status.${sending.status}`)}
          </p>
        )}
        {sending.state === 'failed' && (
          <div className={`${s.state} ${s.bad}`} role="alert">
            {sending.words}
          </div>
        )}
      </div>

      <div aria-live="polite" ref={result}>
        {/* Before a check: what it will show, with no figure in place of one. */}
        {!done && check.state !== 'refused' && (
          <div className={s.card}>
            <dl className={s.lines}>
              {(['get', 'route', 'fees', 'sale', 'back', 'roundTrip'] as const).map((key) => (
                <div key={key} className={s.line}>
                  <dt>{t(key === 'sale' ? 'swap.sim.title' : `swap.${key}`)}</dt>
                  <dd className={s.faint}>—</dd>
                </div>
              ))}
            </dl>
            <p className={s.note}>{t('swap.slow', { days: move.exitDays })}</p>
          </div>
        )}
        {check.state === 'refused' && (
          <div className={`${s.state} ${s.bad}`} role="alert">
            {errorWords(check.refusal)}
          </div>
        )}
        {done && (
          <div className={s.card}>
            <div className={s.block}>
              <h4>{t('swap.get')}</h4>
              <span className={s.big}>{`${f.number(amountOf(done.buy.to), { maximumSignificantDigits: 6 })} ${sym}`}</span>
              {passed && passed.buyTaxPct > 0 && <span className={s.dim}>{t('swap.gotAfterTax', { pct: pctText(passed.buyTaxPct), amount: f.number(Number(keptAfterBuy(BigInt(done.buy.to.units), passed)) / 10 ** done.buy.to.decimals, { maximumSignificantDigits: 6 }) })}</span>}
              <dl className={s.lines}>
                <div className={s.line}>
                  <dt>{t('swap.pay')}</dt>
                  <dd>{`${f.number(amountOf(done.buy.from), { maximumFractionDigits: 2 })} ${done.buy.from.symbol}`}</dd>
                </div>
                <div className={s.line}>
                  <dt>{t('swap.route')}</dt>
                  <dd>{[done.buy.via ? t('swap.via', { via: done.buy.via }) : null, done.buy.seconds !== null ? t('swap.seconds', { sec: done.buy.seconds }) : null].filter(Boolean).join(' · ') || '—'}</dd>
                </div>
                <div className={s.line}>
                  <dt>{t('swap.fees')}</dt>
                  <dd>{feesOf(done.buy) === null ? '—' : f.usd(feesOf(done.buy)!)}</dd>
                </div>
              </dl>
            </div>
            <div className={s.block}>
              <h4>{t('swap.sim.title')}</h4>
              <div className={`${s.state} ${passed ? '' : sim?.verdict === 'failed' ? s.bad : s.warn}`} role={passed ? 'status' : 'alert'}>
                {simWords()}
              </div>
              {passed && (
                <ul className={s.checks}>
                  <li data-ok="yes">{t('swap.sim.steps')}</li>
                  <li data-ok={passed.buyTaxPct + passed.transferTaxPct + passed.sellTaxPct > 0 ? 'unknown' : 'yes'}>{t('swap.sim.taxes', { buy: pctText(passed.buyTaxPct), transfer: pctText(passed.transferTaxPct), sale: pctText(passed.sellTaxPct) })}</li>
                </ul>
              )}
            </div>
            {passed && back && (
              <div className={s.block}>
                <h4>{t('swap.back')}</h4>
                <span>{t('swap.backLine', { usd: back.to.usd === null ? `${f.number(amountOf(back.to), { maximumFractionDigits: 2 })} ${back.to.symbol}` : f.usd(back.to.usd) })}</span>
                <dl className={s.lines}>
                  <div className={s.line}>
                    <dt>{t('swap.gasTitle')}</dt>
                    <dd className={gas?.covered === false ? s.down : undefined}>{t('swap.gas', { need: hypeText(gas?.needHype ?? null), held: hypeText(heldHype) })}</dd>
                  </div>
                  {trip && (
                    <div className={s.line}>
                      <dt>{t('swap.roundTrip')}</dt>
                      <dd className={trip.lossUsd > 0 ? s.down : s.dim}>{t('swap.roundLine', { pct: f.percent(-trip.lossPct / 100, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }), usd: f.usd(-trip.lossUsd, { signDisplay: 'exceptZero' }) })}</dd>
                    </div>
                  )}
                </dl>
                <p className={s.note}>{t('swap.roundNote')}</p>
                <p className={s.note}>{t('swap.slow', { days: back.exit?.native.days ?? move.exitDays })}</p>
              </div>
            )}
            {passed && backError && (
              <div className={`${s.state} ${s.bad}`} role="alert">
                <span>{backRefusal(backError, sym)}</span>
              </div>
            )}
            {why && (
              <div className={`${s.state} ${s.warn}`} role="status">
                <span>{why}</span>
                {gas?.covered === false && move.on && (
                  <a className={`${s.ghost} ${s.small}`} href={href(INTO_ELYSIUM)}>
                    {t('swap.moveHype')}
                  </a>
                )}
                {gas?.covered === null && back?.fees.gasUsd !== null && (
                  <button type="button" className={`${s.ghost} ${s.small}`} onClick={balance.reload}>
                    {t('balance.reload')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

