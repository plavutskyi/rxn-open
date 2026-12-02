'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import type { T } from '@/i18n/t';
import { ARBITRUM, BRIDGE_MIN_USDC, bridgeProblem, parseLedgerDeposits, readUsdc, receiptOf, sendDeposit, switchToArbitrum, usdcOf, usdcUnits } from '@/lib/deposit/bridge';
import { closedHere } from '@/lib/deposit/closed-here';
import { readSpotMeta, unitHoldings, unitMid, type Holding } from '@/lib/deposit/holdings';
import { salePlan, sell, type SaleOutcome } from '@/lib/deposit/sell';
import { cardOf } from '@/lib/deposit/one-tap';
import { useDeposit } from '@/lib/deposit/store';
import {
  chainName,
  depositAddress,
  etaParts,
  operationStage,
  readFees,
  readOperations,
  txLink,
  underWay,
  unitAssets,
  UnitError,
  type ChainFee,
  type DepositAddress,
  type Operation,
  type UnitAsset,
  type UnitChain,
} from '@/lib/deposit/unit';
import { DEPOSITS, WAYS } from '@/lib/deposits';
import { LEGAL_PATHS } from '@/lib/legal/pages';
import { BRIDGE, HL } from '@/lib/network';
import { BRIDGE_PATH } from '@/lib/places';
import { readSpot, readStanding } from '@/lib/trading/account';
import { agentReady } from '@/lib/trading/key';
import { accessOf, accountValueOf, useTrading } from '@/lib/trading/store';
import { info } from '@/lib/trading/venue';
import { useFundsIn } from '@/lib/wallet/funds-in';
import { shortAddress } from '@/lib/wallet/providers';
import { problemText, useWallet, walletError } from '@/lib/wallet/store';
import type { SpotRead } from '../../engine/spot.ts';
import { advisedDeposit, stepOf } from '../../engine/unit-money.ts';
import { useConnectWindow } from './ConnectWindow';
import { AddressBox, Detail, Honest, isOwner } from './DepositParts';
import type { QuickKind } from './QuickDeposit';
import { usd } from './parts';
import d from './deposit.module.css';
import q from './quick.module.css';
import s from './trading.module.css';

/**
 * The deposit window: the ways money comes into the person's Hyperliquid account — each a tab, each
 * on only where the deployment turned it on (`RXN_DEPOSITS`, `lib/deposits.ts`):
 *
 * - **Crypto** — Unit: real BTC, ETH, SOL and the rest from any wallet or exchange to the person's own Unit address,
 *   shown only once 2 of 3 guardians signed it; the deposit followed live; what arrived sold for USDC in one tap.
 * - **Arbitrum** — USDC through Hyperliquid's own bridge, from the connected wallet (which is the account it credits).
 * - **Any chain** — Solana or EVM through a cross-chain router, USDC on Hyperliquid in one signature.
 * - **Exchange** — straight to the Hyperliquid network where the exchange has it, otherwise the Unit address; never the
 *   bridge contract, which would credit the exchange.
 *
 * Every way says in one line who holds the money on the way, the network's fee and the time; the rest is behind «i».
 * RXN takes no fee on a deposit.
 */

/** Relay's card, the bridge page's own: loaded only when the build offers the bridge and the window opens on it. */
const RelayPane = dynamic(() => import('./Bridge'), { ssr: false, loading: () => <Loading /> });

/** The router's tab, loaded only when the build offers it and the person opens it. */
const RoutePane = dynamic(() => import('./DepositRoute'), { ssr: false, loading: () => <Loading /> });

function Loading() {
  const t = useT('wallet');
  return <p className={s.quiet}>{t('deposit.loading')}</p>;
}

type Words = T<'wallet'>;

/** Bold words inside a sentence of the dictionary (`<b>…</b>`). */
const bold = { b: (words: string) => <strong>{words}</strong> };

/** Polls while the window is open: Unit's operations, the spot balances. */
const POLL_MS = 10_000;

/** A number of a coin as a person reads it: up to 8 decimals, no trailing zeros. */
function amount(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return value.toLocaleString('en-US', { maximumFractionDigits: value >= 1 ? 4 : 8 });
}

/* ------------------------------------------------------------------ Unit -- */

/** Unit's fees and times, read once a window. */
function useFees(): Readonly<Partial<Record<UnitChain, ChainFee>>> | null {
  const [fees, setFees] = useState<Readonly<Partial<Record<UnitChain, ChainFee>>> | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    readFees(HL.network, fetch, ctrl.signal).then(setFees, () => setFees({}));
    return () => ctrl.abort();
  }, []);
  return fees;
}

/**
 * `closed` — Unit gave no address and this site says the visitor is where RXN is not offered (`app/api/region`): the
 * window then says so, not «Unit did not answer».
 */
type AddressState = Readonly<{ loading: boolean; address: DepositAddress | null; error: UnitError | null; closed: boolean }>;

/** A silent Unit is asked once more after this pause before the window says anything. */
const UNIT_AGAIN_MS = 1_200;

/**
 * The person's Unit address for the asset, signed by the guardians — or why it is not shown. What was read is kept
 * with the asset and account it was read for: another asset's address never stands, even for one frame, under this one's
 * name.
 *
 * Unit that does not answer is asked once more after a moment. Still silent, the window asks this site where the visitor
 * is: Unit refuses deposit addresses in the US and other places with a page of its own the browser cannot read (it looks
 * exactly like no answer), and RXN is not offered there either — the window then names that, with the list.
 */
function useUnitAddress(asset: UnitAsset | null, owner: string): AddressState & { retry(): void } {
  const [state, setState] = useState<AddressState & { key: string | null }>({ key: null, loading: false, address: null, error: null, closed: false });
  const [attempt, setAttempt] = useState(0);
  const key = asset ? `${owner.toLowerCase()}|${asset.chain}|${asset.asset}` : null;
  useEffect(() => {
    if (!asset || !key) return;
    const ctrl = new AbortController();
    setState({ key, loading: true, address: null, error: null, closed: false });
    const ask = () => depositAddress(HL.network, asset, owner, fetch, ctrl.signal);
    ask()
      .catch(async (error: unknown) => {
        if (!(error instanceof UnitError) || error.kind !== 'silent' || ctrl.signal.aborted) throw error;
        await new Promise((resolve) => setTimeout(resolve, UNIT_AGAIN_MS));
        if (ctrl.signal.aborted) throw error;
        return ask();
      })
      .then(
        (address) => !ctrl.signal.aborted && setState({ key, loading: false, address, error: null, closed: false }),
        async (error: unknown) => {
          if (ctrl.signal.aborted) return;
          const unit = error instanceof UnitError ? error : new UnitError('silent', 'Unit did not answer.');
          const closed = unit.kind === 'silent' && (await closedHere(ctrl.signal));
          if (ctrl.signal.aborted) return;
          setState({ key, loading: false, address: null, error: unit, closed });
        },
      );
    return () => ctrl.abort();
  }, [asset, owner, key, attempt]);
  const retry = () => setAttempt((n) => n + 1);
  if (!key) return { loading: false, address: null, error: null, closed: false, retry };
  if (state.key !== key) return { loading: true, address: null, error: null, closed: false, retry };
  return { loading: state.loading, address: state.address, error: state.error, closed: state.closed, retry };
}

/** Unit's deposits to this account, read every ten seconds while the window shows them. */
function useOperations(owner: string): readonly Operation[] | null {
  const [ops, setOps] = useState<readonly Operation[] | null>(null);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      const read = await readOperations(HL.network, owner).catch(() => null);
      if (!live) return;
      if (read) setOps(read);
      timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [owner]);
  return ops;
}

/** The spot meta (pairs, tokens, each pair's middle) and the account's Unit tokens — read every ten seconds while shown. */
function useHoldings(owner: string): Readonly<{ holdings: readonly Holding[] | null; meta: SpotRead | null; again(): void }> {
  const [holdings, setHoldings] = useState<readonly Holding[] | null>(null);
  const [meta, setMeta] = useState<SpotRead | null>(null);
  const [nudge, setNudge] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let metaAt = 0;
    let known: SpotRead | null = null;
    const tick = async () => {
      try {
        /* The middles once in half a minute while something is held; the balances every tick. */
        const [spot, fresh] = await Promise.all([readSpot(owner), !known || Date.now() - metaAt > 30_000 ? readSpotMeta() : Promise.resolve(known)]);
        if (fresh !== known) metaAt = Date.now();
        known = fresh;
        if (!live) return;
        setMeta(fresh);
        setHoldings(unitHoldings(HL.network, spot, fresh));
      } catch {
        /* Read again on the next tick; what is on screen stays. */
      }
      if (live) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [owner, nudge]);
  return { holdings, meta, again: () => setNudge((n) => n + 1) };
}

/** The spot meta, read once a window: the names Unit's tokens go by on this network. */
function useSpotMeta(): SpotRead | null {
  const [meta, setMeta] = useState<SpotRead | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    readSpotMeta(ctrl.signal).then(setMeta, () => undefined);
    return () => ctrl.abort();
  }, []);
  return meta;
}

/** An account Hyperliquid did not know yet is asked again once money arrived, so the ticket's steps move on. */
function useArrival(owner: string, arrived: boolean) {
  useEffect(() => {
    const trading = useTrading.getState();
    if (!arrived || !trading.profile || trading.profile.exists || !isOwner(owner)) return;
    void readStanding(owner).then(
      (standing) => {
        const now = useTrading.getState();
        if (isOwner(owner) && now.profile) useTrading.setState({ profile: { ...now.profile, ...standing } });
      },
      () => undefined,
    );
  }, [owner, arrived]);
}

/** Why Unit gave no address, in the page's words. */
function unitProblem(t: Words, error: UnitError | null): string {
  if (error?.kind === 'unsigned') return t('unit.errors.unsigned');
  if (error?.kind === 'refused') return error.said !== null ? t('unit.errors.refused', { detail: error.said }) : t('unit.errors.refusedStatus', { status: String(error.status ?? '') });
  return t('unit.errors.silent');
}

/** Unit's time for a chain in the page's words: «≈ 31 min». */
function etaText(t: Words, eta: string | null): string | null {
  const parts = etaParts(eta);
  return parts && t('deposit.eta', parts);
}

function tokenName(meta: SpotRead | null, asset: UnitAsset): string | null {
  return meta?.tokens.find((t) => t.tokenId?.toLowerCase() === asset.tokenId[HL.network])?.name ?? null;
}

/** The asset picker: the chains' own coins first, the tokens behind «More». */
function AssetPicker({ only }: { only?: readonly string[] }) {
  const t = useT('wallet');
  const assets = unitAssets(HL.network).filter((a) => !only || only.includes(a.asset));
  const picked = useDeposit((st) => st.asset);
  const chosen = assets.find((a) => a.asset === picked) ?? null;
  const [more, setMore] = useState(chosen?.token ?? false);
  const coins = assets.filter((a) => !a.token);
  const tokens = assets.filter((a) => a.token);
  const button = (a: UnitAsset) => (
    <button key={a.asset} type="button" className={d.asset} aria-pressed={chosen?.asset === a.asset} onClick={() => useDeposit.getState().pickAsset(a.asset)}>
      {a.symbol}
    </button>
  );
  return (
    <div className={d.assets} role="group" aria-label={t('unit.whatYouSend')}>
      {coins.map(button)}
      {tokens.length > 0 &&
        (more ? (
          tokens.map(button)
        ) : (
          <button type="button" className={`${d.asset} ${d.more}`} aria-expanded={false} onClick={() => setMore(true)}>
            {t('unit.more')}
          </button>
        ))}
    </div>
  );
}

/** SOL in one signature from the account's own Solana wallet: only in a build that names `RXN_SEEKER_CONNECT`. */
const SeekerSolSend = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? dynamic(() => import('./seeker/SolSend'), { ssr: false }) : null;

/** The picked asset's address, its guardians, its line of facts and its honest line. */
function UnitAddress({ owner, meta, fees, only, holdings = null }: { owner: string; meta: SpotRead | null; fees: Readonly<Partial<Record<UnitChain, ChainFee>>> | null; only?: readonly string[]; holdings?: readonly Holding[] | null }) {
  const t = useT('wallet');
  const locale = useLocale();
  const picked = useDeposit((st) => st.asset);
  const asset = unitAssets(HL.network).find((a) => a.asset === picked && (!only || only.includes(a.asset))) ?? null;
  const { loading, address, error, closed, retry } = useUnitAddress(asset, owner);
  if (!asset) return <p className={s.quiet}>{t('unit.pick')}</p>;
  const chain = chainName(asset.chain, HL.network);
  const token = tokenName(meta, asset) ?? `U${asset.symbol}`;
  const fee = fees?.[asset.chain];
  const eta = etaText(t, fee?.eta ?? null);
  /* The least worth sending (engine `advisedDeposit`): Unit's fee comes out on the way in, so its own minimum alone can
     arrive under the way back and under the $10 sale. Only for a coin whose fee is in its own units. */
  /* What of the token the account already holds counts toward both: a top-up of what got stuck needs only Unit's minimum. */
  const held = holdings?.find((h) => h.asset.asset === asset.asset)?.free ?? 0;
  const advice = !asset.token && fee?.fee != null ? advisedDeposit({ min: asset.min, feeIn: fee.fee, feeOut: fee.feeOut ?? null, price: unitMid(HL.network, meta, asset), step: stepOf(asset.min), held }) : null;
  const least = advice && advice.by !== 'unit' ? advice.min : null;
  const facts = [least !== null ? t('unit.minAdvised', { amount: amount(least), symbol: asset.symbol }) : t('unit.min', { amount: amount(asset.min), symbol: asset.symbol }), eta, !asset.token && fee?.fee != null ? t('unit.fee', { fee: amount(fee.fee), symbol: asset.symbol }) : t('unit.feeOut')].filter(Boolean).join(' · ');
  return (
    <>
      <p className={d.send}>{rich(t('unit.send', { symbol: asset.symbol, chain }), bold)}</p>
      {loading ? (
        <p className={s.quiet}>{t('unit.asking')}</p>
      ) : closed ? (
        <p className={s.bad} role="alert">
          {t('unit.errors.region')}{' '}
          <a className={d.txLink} href={localePath(locale, LEGAL_PATHS.restricted)}>
            {t('unit.errors.regionLink')}
          </a>
        </p>
      ) : error || !address ? (
        <p className={s.bad}>
          {unitProblem(t, error)}{' '}
          <button type="button" className={s.textButton} onClick={retry}>
            {t('common.tryAgain')}
          </button>
        </p>
      ) : (
        <>
          <AddressBox value={address.address} label={t('unit.copyAddress', { symbol: asset.symbol })} />
          {SeekerSolSend && asset.asset === 'sol' && <SeekerSolSend owner={owner} to={address.address} signatures={address.signatures} least={least} />}
          <Detail className={d.signed} label={t('unit.signedLabel')} line={t('unit.signed', { signed: address.verified.signed, of: address.verified.of })}>
            {t('unit.signedText')}
          </Detail>
        </>
      )}
      <p className={d.facts}>{facts}</p>
      {least !== null && <p className={d.facts}>{t('unit.advised', { min: amount(asset.min), least: amount(least), symbol: asset.symbol })}</p>}
      {asset.chain === 'bitcoin' && <p className={d.warn}>{t('unit.taproot', { prefix: HL.network === 'testnet' ? 'tb1p' : 'bc1p' })}</p>}
      {asset.chain === 'zcash' && address?.address.startsWith('tex') && <p className={d.warn}>{t('unit.tex', { prefix: HL.network === 'testnet' ? 'textest1' : 'tex1' })}</p>}
      <Honest label={t('unit.aboutLabel')} about={t('unit.about', { symbol: asset.symbol, token, chain })}>
        {t('unit.honest')}
      </Honest>
    </>
  );
}

/** Unit's deposits under way and the last ones that arrived, with their transactions. */
function Arrivals({ ops }: { ops: readonly Operation[] | null }) {
  const t = useT('wallet');
  if (!ops) return null;
  const day = Date.now() - 86_400_000;
  const shown = ops.filter((op) => underWay(op) || (op.createdAt ?? 0) > day).slice(0, 4);
  if (shown.length === 0) return null;
  return (
    <>
      <p className={d.sub}>{t('unit.deposits')}</p>
      <ul className={d.list} aria-live="polite">
        {shown.map((op) => {
          const asset = unitAssets(HL.network).find((a) => a.asset === op.asset && a.chain === op.chain);
          const link = txLink(op, HL.network);
          const stage = operationStage(op, HL.network);
          return (
            <li key={op.id}>
              <span>
                {op.amount !== null ? amount(op.amount) : ''} {asset?.symbol ?? op.asset.toUpperCase()}
              </span>
              <span className={op.state === 'done' ? d.done : op.state === 'failure' ? d.failed : d.state}>
                {t(`unit.operation.${stage.key}`, stage.values)}
                {op.state === 'failure' && (
                  <>
                    {' '}
                    <a className={d.txLink} href="https://app.hyperunit.xyz/revert" target="_blank" rel="noopener noreferrer">
                      {t('unit.revert')}
                    </a>
                  </>
                )}
              </span>
              {link && (
                <a className={d.txLink} href={link} target="_blank" rel="noopener noreferrer">
                  {t('common.tx')}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** What arrived through Unit, each with «Sell for USDC» — one IOC sell on spot, no RXN fee. */
function Holdings({ owner, holdings, again }: { owner: string; holdings: readonly Holding[] | null; again(): void }) {
  const t = useT('wallet');
  const wallet = useWallet((st) => st.wallet);
  const agent = useTrading((st) => st.agent);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const [selling, setSelling] = useState<string | null>(null);
  const [note, setNote] = useState<Readonly<{ text: string; ok: boolean }> | null>(null);
  if (!holdings || holdings.length === 0) return null;
  const keyOn = !!profile && agentReady(agent, profile.agents);
  const open = config?.open === true;
  const unified = profile?.mode === 'unified';

  const sellOne = async (h: Holding) => {
    /* Only this account's own key, for this account's own balance: a wallet switched since is never sold for. */
    if (!agent || !h.pair || agent.owner.toLowerCase() !== owner.toLowerCase() || !isOwner(owner)) return;
    const plan = salePlan(h.pair, h.free, h.mid);
    if (!plan.ok) return;
    setSelling(h.coin);
    setNote(null);
    let outcome: SaleOutcome;
    /* The RXN key did not sign: said as Hyperliquid's refusal, in the page's words. */
    let keyFailed = false;
    try {
      outcome = await sell(agent, h.pair, plan);
    } catch {
      outcome = { kind: 'refused', detail: '' };
      keyFailed = true;
    }
    setSelling(null);
    if (!isOwner(owner)) return;
    if (outcome.kind === 'sold') {
      setNote({ text: t('sell.sold', { size: amount(outcome.size), coin: h.coin, usdc: usd(outcome.usdc), mode: unified ? 'unified' : 'other', all: outcome.all ? 'all' : 'part' }), ok: true });
    } else if (outcome.kind === 'unmatched') {
      setNote({ text: t('sell.unmatched'), ok: false });
    } else if (outcome.kind === 'silent') {
      setNote({ text: t('sell.silent'), ok: false });
    } else {
      setNote({ text: keyFailed ? t('sell.keyFailed') : t('sell.refused', { detail: outcome.detail }), ok: false });
    }
    again();
  };

  return (
    <>
      <p className={d.sub}>{t('sell.onAccount')}</p>
      <ul className={d.list}>
        {holdings.map((h) => {
          const plan = h.pair ? salePlan(h.pair, h.free, h.mid) : null;
          const worth = h.mid !== null ? h.total * h.mid : null;
          const why = !h.pair ? t('sell.noMarket') : plan && !plan.ok && plan.problem === 'minimum' ? t('sell.underMinimum') : null;
          return (
            <li key={h.coin}>
              <span>
                {amount(h.total)} {h.coin}
                {worth !== null && <span className={d.state}> ≈ {usd(worth)}</span>}
              </span>
              {why ? (
                <span className={d.state}>{why}</span>
              ) : (
                <button type="button" className={d.sell} disabled={!keyOn || !open || selling !== null || !plan?.ok} onClick={() => void sellOne(h)}>
                  {selling === h.coin ? t('sell.selling') : t('sell.sell')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!open ? (
        <p className={s.quiet}>{t('sell.paused')}</p>
      ) : !keyOn ? (
        <p className={d.facts}>
          {t('sell.needsKey')}{' '}
          <button type="button" className={s.textButton} disabled={busy !== null || !wallet} onClick={() => wallet && void useTrading.getState().enable(wallet.provider)}>
            {busy === 'key' || busy === 'builder' ? t('common.confirmInWallet') : t('sell.enable')}
          </button>
        </p>
      ) : (
        <Honest label={t('sell.aboutLabel')} about={t('sell.about', { mode: unified ? 'unified' : 'other' })}>
          {t('sell.honest')}
        </Honest>
      )}
      {note && (
        <p className={note.ok ? s.good : s.bad} role="status">
          {note.text}
        </p>
      )}
    </>
  );
}

function UnitPane({ owner }: { owner: string }) {
  const fees = useFees();
  const ops = useOperations(owner);
  const { holdings, meta, again } = useHoldings(owner);
  useArrival(owner, (holdings?.length ?? 0) > 0 || !!ops?.some((op) => op.state === 'done'));
  return (
    <div className={d.pane}>
      <AssetPicker />
      <UnitAddress owner={owner} meta={meta} fees={fees} holdings={holdings} />
      <Arrivals ops={ops} />
      <Holdings owner={owner} holdings={holdings} again={again} />
    </div>
  );
}

/* -------------------------------------------------------------- Arbitrum -- */

type Phase =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'signing' }>
  | Readonly<{ kind: 'mining'; hash: string; usdc: number; at: number }>
  | Readonly<{ kind: 'crossing'; hash: string; usdc: number; at: number }>
  | Readonly<{ kind: 'arrived'; hash: string; usdc: number }>
  | Readonly<{ kind: 'failed'; hash: string }>;

const ARB = ARBITRUM[HL.network];

function ArbitrumPane({ owner }: { owner: string }) {
  const t = useT('wallet');
  const wallet = useWallet((st) => st.wallet);
  const chainId = useWallet((st) => st.chainId);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const fail = (e: unknown) => setError(problemText(t, walletError(e)));
  const onArbitrum = chainId === ARB.chainId;
  const field = useId();

  const readBalance = useCallback(async () => {
    if (!wallet) return;
    setBalance(await readUsdc(wallet.provider, HL.network, owner).catch(() => null));
  }, [wallet, owner]);

  useEffect(() => {
    setBalance(null);
    if (onArbitrum) void readBalance();
  }, [onArbitrum, readBalance]);

  /* The transaction, then Hyperliquid's ledger: mined on Arbitrum, then credited — followed while the window is open. */
  useEffect(() => {
    if (!wallet || (phase.kind !== 'mining' && phase.kind !== 'crossing')) return;
    let live = true;
    const timer = setInterval(async () => {
      if (phase.kind === 'mining') {
        const receipt = await receiptOf(wallet.provider, phase.hash);
        if (!live) return;
        if (receipt === 'ok') setPhase({ ...phase, kind: 'crossing' });
        if (receipt === 'failed') setPhase({ kind: 'failed', hash: phase.hash });
        return;
      }
      const ledger = await info({ type: 'userNonFundingLedgerUpdates', user: owner.toLowerCase(), startTime: phase.at - 60_000 }).catch(() => null);
      if (!live) return;
      const credited = parseLedgerDeposits(ledger).find((entry) => Math.abs(entry.usdc - phase.usdc) < 0.005);
      if (credited) {
        setPhase({ kind: 'arrived', hash: phase.hash, usdc: credited.usdc });
        void readBalance();
      }
    }, phase.kind === 'mining' ? 3_000 : 6_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [phase, wallet, owner, readBalance]);
  useArrival(owner, phase.kind === 'arrived');

  const units = usdcUnits(text);
  const problem = bridgeProblem(units, balance);

  const go = async () => {
    if (!wallet || units === null || problem) return;
    setError(null);
    setPhase({ kind: 'signing' });
    try {
      const hash = await sendDeposit(wallet.provider, HL.network, owner, units);
      setPhase({ kind: 'mining', hash, usdc: usdcOf(units), at: Date.now() });
      setText('');
    } catch (e) {
      setPhase({ kind: 'idle' });
      if (e instanceof Error && /not on Arbitrum/.test(e.message)) setError(t('arbitrum.offChain'));
      else fail(e);
    }
  };

  const tx = 'hash' in phase ? `${ARB.explorer}/tx/${phase.hash}` : null;
  return (
    <div className={d.pane}>
      {!onArbitrum ? (
        <>
          <p className={d.send}>{rich(t('arbitrum.intro', { chain: ARB.name }), bold)}</p>
          <button
            type="button"
            className={s.act}
            disabled={switching || !wallet}
            onClick={async () => {
              if (!wallet) return;
              setSwitching(true);
              setError(null);
              await switchToArbitrum(wallet.provider, HL.network).catch(fail);
              setSwitching(false);
            }}
          >
            {switching ? t('common.confirmInWallet') : t('arbitrum.switch', { chain: ARB.name })}
          </button>
        </>
      ) : (
        <>
          <p className={d.send}>{rich(t('arbitrum.balance', { chain: ARB.name, balance: balance === null ? '…' : amount(usdcOf(balance)) }), bold)}</p>
          <label className={s.field} htmlFor={field}>
            <span>{t('common.amount')}</span>
            <input id={field} inputMode="decimal" autoComplete="off" placeholder={t('arbitrum.placeholder', { min: String(BRIDGE_MIN_USDC) })} value={text} onChange={(e) => setText(e.target.value.replace(',', '.'))} />
            <span className={s.unit}>USDC</span>
            {balance !== null && balance > 0n && (
              <button type="button" className={s.textButton} onClick={() => setText(String(usdcOf(balance)))}>
                {t('arbitrum.max')}
              </button>
            )}
          </label>
          {text && problem === 'min' && <p className={s.bad}>{t('arbitrum.underMinimum', { min: String(BRIDGE_MIN_USDC) })}</p>}
          {text && problem === 'balance' && <p className={s.bad}>{t('arbitrum.overBalance', { chain: ARB.name })}</p>}
          <button type="button" className={s.act} disabled={!!problem || phase.kind === 'signing' || phase.kind === 'mining' || phase.kind === 'crossing'} onClick={() => void go()}>
            {phase.kind === 'signing' ? t('common.confirmInWallet') : t('common.deposit')}
          </button>
        </>
      )}
      {error && <p className={s.bad}>{error}</p>}
      {phase.kind !== 'idle' && phase.kind !== 'signing' && (
        <p className={phase.kind === 'arrived' ? s.good : phase.kind === 'failed' ? s.bad : s.quiet} role="status">
          {phase.kind === 'mining'
            ? t('arbitrum.mining', { amount: amount(phase.usdc), chain: ARB.name })
            : phase.kind === 'crossing'
              ? t('arbitrum.crossing', { amount: amount(phase.usdc) })
              : phase.kind === 'arrived'
                ? t('arbitrum.arrived', { amount: amount(phase.usdc) })
                : t('arbitrum.failed', { chain: ARB.name })}{' '}
          {tx && (
            <a className={d.txLink} href={tx} target="_blank" rel="noopener noreferrer">
              {t('common.tx')}
            </a>
          )}
        </p>
      )}
      <p className={d.facts}>{t('arbitrum.facts', { min: String(BRIDGE_MIN_USDC) })}</p>
      <Honest label={t('arbitrum.aboutLabel')} about={t('arbitrum.about', { chain: ARB.name, min: String(BRIDGE_MIN_USDC) })}>
        {t('arbitrum.honest')}
      </Honest>
    </div>
  );
}

/* -------------------------------------------------------------- Exchange -- */

/** The coins worth sending from an exchange through Unit: the ones every exchange withdraws. */
const EXCHANGE_COINS = ['btc', 'eth', 'sol', 'zec', 'avax', 'xpl', 'mon'];

function ExchangePane({ owner }: { owner: string }) {
  const t = useT('wallet');
  const [direct, setDirect] = useState<boolean | null>(null);
  const fees = useFees();
  const meta = useSpotMeta();
  const picked = useDeposit((st) => st.asset);
  // «…then deposit it from the Arbitrum tab» is said only to an account that has that tab: one opened with a Solana
  // wallet has no EVM wallet to deposit with, and USDC sent to its address on Arbitrum would lie there out of reach.
  const arbitrum = useDeposit((st) => st.ways.includes('arbitrum'));
  useEffect(() => {
    if (direct === false && (!picked || !EXCHANGE_COINS.includes(picked))) useDeposit.getState().pickAsset('btc');
  }, [direct, picked]);
  return (
    <div className={d.pane}>
      <p className={d.send}>{rich(t('exchange.question'), bold)}</p>
      <div className={d.choices} role="group" aria-label={t('exchange.questionLabel')}>
        <button type="button" className={d.asset} aria-pressed={direct === true} onClick={() => setDirect(true)}>
          {t('exchange.yes')}
        </button>
        <button type="button" className={d.asset} aria-pressed={direct === false} onClick={() => setDirect(false)}>
          {t('exchange.no')}
        </button>
      </div>
      {direct === true && (
        <>
          <p className={d.send}>{rich(t('exchange.direct'), bold)}</p>
          <AddressBox value={owner} label={t('exchange.copyAddress')} />
          <p className={d.facts}>{t('exchange.facts')}</p>
          <Honest label={t('exchange.aboutLabel')} about={t('exchange.about')}>
            {t('exchange.honest')}
          </Honest>
        </>
      )}
      {direct === false && (
        <>
          <p className={d.send}>{t('exchange.throughUnit')}</p>
          <AssetPicker only={EXCHANGE_COINS} />
          <UnitAddress owner={owner} meta={meta} fees={fees} only={EXCHANGE_COINS} />
          {arbitrum && <p className={d.facts}>{t('exchange.arbitrum', { address: shortAddress(owner) })}</p>}
        </>
      )}
      <p className={d.warn}>{t('exchange.never')}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- Window -- */

/** The deposit's one card: its own chunk, only in a build that serves the bridge — its quotes are the bridge's. */
const QuickPane = BRIDGE ? dynamic(() => import('./QuickDeposit'), { ssr: false, loading: () => <Loading /> }) : null;

/** The card way: its own chunk, only in a build that names `RXN_PRIVY`. */
const CardWay = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on' ? dynamic(() => import('./privy/CardWay'), { ssr: false }) : null;

/** How long after a fresh connect the account's first read is waited for before the pick-up card is let go. */
const PICK_UP_WAITS_MS = 30_000;

/**
 * Money already on Hyperliquid: a wallet connected now, in the wallet window, whose account holds money and
 * does not trade through RXN yet — the window opens on «Your $X on Hyperliquid is ready» by itself, once, as soon as the
 * account is read. Never for a wallet that came back on its own, never over a window already open.
 */
function usePickUp(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let watching: (() => void) | null = null;
    const stop = useWallet.subscribe((now, before) => {
      if (now.status !== 'connected' || before.status === 'connected' || !now.address || !useConnectWindow.getState().open) return;
      watching?.();
      const owner = now.address.toLowerCase();
      const until = Date.now() + PICK_UP_WAITS_MS;
      const look = (st: ReturnType<typeof useTrading.getState>): boolean => {
        if (Date.now() > until) return true;
        if (st.owner !== owner) return false;
        const access = accessOf(st);
        const value = accountValueOf(st);
        if (access === 'loading' || value === null) return false;
        if (cardOf({ access, hlUsd: value, holdings: null }).kind === 'ready' && !useDeposit.getState().open) useDeposit.getState().show();
        return true;
      };
      if (look(useTrading.getState())) return;
      const off = useTrading.subscribe((st) => {
        if (!look(st)) return;
        off();
        watching = null;
      });
      watching = off;
    });
    return () => {
      stop();
      watching?.();
    };
  }, [on]);
}

/**
 * The deposit window: a real modal (`showModal`), opened from the ticket and the account; Escape and «×» close it. In a
 * build with the bridge it opens on its one card (`QuickDeposit.tsx`) with the ways in folded under «Other
 * ways»; a way asked for by name opens as it always did.
 */
export default function DepositWindow() {
  const t = useT('wallet');
  const tb = useT('bridge');
  const locale = useLocale();
  const open = useDeposit((st) => st.open);
  const quick = useDeposit((st) => st.quick);
  const path = useDeposit((st) => st.path);
  // The ways this account can use: the build's, or a Solana wallet's own (`lib/deposit/store.ts` `ways`).
  const ways = useDeposit((st) => st.ways);
  const address = useWallet((st) => st.address);
  const solanaAccount = useWallet((st) => typeof st.wallet?.solana === 'function');
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tabsId = useId();
  const shown = open && !!address && !!path;
  const [kind, setKind] = useState<QuickKind | null>(null);
  const [other, setOther] = useState(false);
  const quickOn = QuickPane !== null && quick;
  /* An account opened with an email holds no coin for gas: its first card is the card way, which moves USDC by
     a signature alone — unless money already on Hyperliquid only waits for trading to be turned on (and no move of the card's
     own is under way), or the card way cannot be offered here (`CardWay` says both). Every other wallet keeps the window's own card first. */
  const emailAccount = useWallet((st) => process.env.NEXT_PUBLIC_RXN_PRIVY === 'on' && st.wallet?.info.id === 'privy');
  const readyNow = useTrading((st) => emailAccount && cardOf({ access: accessOf(st), hlUsd: accountValueOf(st), holdings: null }).kind === 'ready');
  const [cardShown, setCardShown] = useState<boolean | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const cardFirst = CardWay !== null && emailAccount && (cardBusy || !readyNow) && cardShown !== false;
  /* An email wallet takes no money in before its second step is set up — on no way of this window: no address, no
     card, no other way, only the card way's «Protect your wallet» (`lib/wallet/funds-in.ts`). */
  const moneyIn = useFundsIn();
  usePickUp(QuickPane !== null && (WAYS.length > 0 || ways.length > 0));

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (shown && !dialog.open) dialog.showModal();
    if (!shown && dialog.open) dialog.close();
    if (!shown) {
      setOther(false);
      setKind(null);
    }
  }, [shown]);

  if (WAYS.length === 0 && ways.length === 0) return null;
  const relay = ways.includes('relay');
  const waysIn = address && path && (
    <>
      {ways.length > 1 && (
        <div className={d.tabs} role="tablist" aria-label={t('deposit.ways')}>
          {ways.map((p) => (
            <button key={p} type="button" role="tab" id={`${tabsId}-${p}`} aria-selected={path === p} aria-controls={`${tabsId}-pane`} className={d.tab} onClick={() => useDeposit.getState().pick(p)}>
              {/* Beside Relay, Arbitrum is named for what it is: Hyperliquid's own bridge; Relay's route for an account
                  opened with a Solana wallet, for where it pays from. */}
              {relay && p === 'arbitrum' ? t('deposit.tabs.arbitrumOfficial') : p === 'route' && solanaAccount ? t('deposit.tabs.routeWallet') : t(`deposit.tabs.${p}`)}
            </button>
          ))}
        </div>
      )}
      <div id={`${tabsId}-pane`} role="tabpanel" aria-labelledby={`${tabsId}-${path}`}>
        {/* Keyed by the account: another account picked in the wallet starts each way afresh — nothing read for one stands for the other. */}
        {path === 'relay' ? <RelayPane key={address} embedded="deposit" /> : path === 'unit' ? <UnitPane key={address} owner={address} /> : path === 'arbitrum' ? <ArbitrumPane key={address} owner={address} /> : path === 'route' ? <RoutePane key={address} owner={address} /> : <ExchangePane key={address} owner={address} />}
      </div>
      {/* rxn.gg/bridge: any token of any chain Relay routes, straight into this account. */}
      {BRIDGE && path === 'relay' && (
        <p className={d.bridgeLink}>
          <a className={d.txLink} href={localePath(locale, `${BRIDGE_PATH}?to=hyperliquid`)}>
            {tb('embeddedPage')} →
          </a>
        </p>
      )}
    </>
  );
  return (
    // The wider window — the whole screen on a phone — holds Relay's card; the one card alone is a sheet of its own height.
    <dialog ref={box} className={relay && (!quickOn || other) ? `${d.window} ${d.wide}` : d.window} aria-labelledby={titleId} onClose={() => useDeposit.getState().hide()}>
      {shown && address && path && (
        <div className={d.body}>
          <div className={d.head}>
            <h2 id={titleId} className={d.title}>
              {quickOn && kind === 'ready' ? t('quick.readyHead') : t('common.deposit')}
            </h2>
            <button type="button" className={d.x} aria-label={t('common.close')} onClick={() => useDeposit.getState().hide()}>
              ×
            </button>
          </div>
          {moneyIn && <p className={d.to}>{rich(t('deposit.to', { address: shortAddress(address), network: HL.network }), bold)}</p>}
          {CardWay && <CardWay key={`card-${address}`} owner={address} first={cardFirst} onShown={setCardShown} onBusy={setCardBusy} />}
          {!moneyIn ? null : quickOn && QuickPane ? (
            <>
              {!cardFirst && <QuickPane key={address} owner={address} onKind={setKind} />}
              {/* The other ways, folded: drawn only once opened — a closed fold asks nothing of the networks. */}
              <details className={q.other} open={other} onToggle={(e) => setOther(e.currentTarget.open)}>
                <summary>
                  <span>{t('quick.other')}</span>
                  <small>{t('quick.otherHint')}</small>
                </summary>
                {other && <div className={q.otherBody}>{waysIn}</div>}
              </details>
            </>
          ) : (
            waysIn
          )}
        </div>
      )}
    </dialog>
  );
}
