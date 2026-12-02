'use client';

import { useEffect, useId, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { closedHere } from '@/lib/deposit/closed-here';
import { readSpotMeta, unitPair } from '@/lib/deposit/holdings';
import { sell, spotSellPrice, type SaleOutcome } from '@/lib/deposit/sell';
import { useWithdraw } from '@/lib/deposit/store';
import { readFees, readWithdrawals, UnitError, unitAssets, withdrawalAddress, withdrawalLink, type Withdrawal, type WithdrawalAddress } from '@/lib/deposit/unit';
import { isNewAccount, readFeeUsdc, readFreeUnits, sendToUnit, unitTokenOf, type UnitToken } from '@/lib/deposit/unit-out';
import { LEGAL_PATHS } from '@/lib/legal/pages';
import { HL } from '@/lib/network';
import { agentReady } from '@/lib/trading/key';
import { useTrading } from '@/lib/trading/store';
import { refusalWords } from '@/lib/trading/words';
import { shortAddress } from '@/lib/wallet/providers';
import { useWallet } from '@/lib/wallet/store';
import type { SpotRead } from '../../../engine/spot.ts';
import { ACTIVATION_USDC, activationShort, feeSale, unitArrives, unitDust, unitOutProblem, unitsFrom, unitsOf, unitsText } from '../../../engine/unit-money.ts';
import { Honest, isOwner } from '../DepositParts';
import { useTradeT } from '../hooks';
import d from '../deposit.module.css';
import s from '../trading.module.css';

const bold = { b: (words: string) => <strong>{words}</strong> };

/** Read while the window shows this way: the account's free USOL and Unit's withdrawals. */
const READ_MS = 10_000;

type Address = Readonly<{ kind: 'asking' }> | Readonly<{ kind: 'ok'; address: WithdrawalAddress }> | Readonly<{ kind: 'region' }> | Readonly<{ kind: 'unsigned' }> | Readonly<{ kind: 'silent' }>;
type Phase = Readonly<{ kind: 'idle' }> | Readonly<{ kind: 'signing' }> | Readonly<{ kind: 'sent'; units: bigint }> | Readonly<{ kind: 'failed'; text: string }>;

/** A withdrawal's state in the window's words. */
function stateKey(w: Withdrawal): 'confirming' | 'queued' | 'sending' | 'arrived' | 'failed' | 'other' {
  switch (w.state) {
    case 'sourceTxDiscovered':
    case 'waitForSrcTxFinalization':
      return 'confirming';
    case 'readyForWithdrawQueue':
    case 'queuedForWithdraw':
      return 'queued';
    case 'buildingDstTx':
    case 'additionalChecks':
    case 'signTx':
    case 'broadcastTx':
    case 'waitForDstTxFinalization':
      return 'sending';
    case 'done':
      return 'arrived';
    case 'failure':
      return 'failed';
    default:
      return 'other';
  }
}

/**
 * SOL back to the account's own Solana wallet, the withdrawal window's first way for an account opened with a
 * Solana wallet. Unit's withdrawal address for exactly that wallet, checked against the guardians (2 of 3) before it is
 * shown or sent to; the account's free USOL; from Unit's minimum up to all of it; what arrives, Unit's fee and time; one
 * press — the phone's wallet signs the account's text again, the account's key signs the `spotSend`
 * (`lib/deposit/unit-out.ts`). Unit's withdrawals are followed below while the window is open.
 */
export default function SolOut({ owner }: { owner: string }) {
  const t = useT('seeker');
  const tw = useT('wallet');
  const tt = useTradeT();
  const locale = useLocale();
  const wallet = useWallet((st) => st.wallet);
  /* A unified (or portfolio-margin) account sends by `sendAsset`: unread, nothing is sent. */
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const merged = mode === 'unified';
  /* The fee's sale is signed by the RXN key, as every sale (`lib/deposit/sell.ts`): it needs the key on and trading open. */
  const agent = useTrading((st) => st.agent);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const busy = useTrading((st) => st.busy);
  const side = wallet?.solana?.() ?? null;
  const solana = side?.address ?? null;
  const asset = unitAssets(HL.network).find((a) => a.asset === 'sol') ?? null;
  const [address, setAddress] = useState<Address>({ kind: 'asking' });
  const [token, setToken] = useState<UnitToken | null>(null);
  const [free, setFree] = useState<bigint | null>(null);
  const [unread, setUnread] = useState(false);
  const [feeOut, setFeeOut] = useState<number | null>(null);
  const [eta, setEta] = useState<string | null>(null);
  const [list, setList] = useState<readonly Withdrawal[]>([]);
  /* Whether Hyperliquid has not seen Unit's address yet — its first transfer costs the account 1 USDC — and the USDC to pay it from. */
  const [fresh, setFresh] = useState<boolean | null>(null);
  const [feeUsdc, setFeeUsdc] = useState<number | null>(null);
  /* The spot meta, for the pair the fee's sale goes on; the sale's own state and what it came to. */
  const [meta, setMeta] = useState<SpotRead | null>(null);
  const [feeSelling, setFeeSelling] = useState(false);
  const [feeNote, setFeeNote] = useState<Readonly<{ text: string; ok: boolean }> | null>(null);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const [nudge, setNudge] = useState(0);
  const field = useId();

  /* Unit's withdrawal address for this very wallet — asked once more after a moment when Unit is silent, then the
     visitor's place is asked: Unit refuses the US and other places with a page the browser cannot read. */
  useEffect(() => {
    if (!asset || !solana) return;
    const ctrl = new AbortController();
    setAddress({ kind: 'asking' });
    const ask = () => withdrawalAddress(HL.network, asset, solana, fetch, ctrl.signal);
    ask()
      .catch(async (error: unknown) => {
        if (!(error instanceof UnitError) || error.kind !== 'silent' || ctrl.signal.aborted) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1_200));
        return ask();
      })
      .then(
        (found) => !ctrl.signal.aborted && setAddress({ kind: 'ok', address: found }),
        async (error: unknown) => {
          if (ctrl.signal.aborted) return;
          if (error instanceof UnitError && error.kind === 'unsigned') return setAddress({ kind: 'unsigned' });
          setAddress({ kind: (await closedHere(ctrl.signal)) ? 'region' : 'silent' });
        },
      );
    return () => ctrl.abort();
  }, [asset, solana, attempt]);

  const unitAddress = address.kind === 'ok' ? address.address.address : null;
  useEffect(() => {
    if (!unitAddress) return setFresh(null);
    let live = true;
    void isNewAccount(unitAddress).then((known) => live && setFresh(known));
    return () => {
      live = false;
    };
  }, [unitAddress, nudge]);

  /* Unit's fee and time back, once. */
  useEffect(() => {
    const ctrl = new AbortController();
    readFees(HL.network, fetch, ctrl.signal).then(
      (fees) => {
        setFeeOut(fees.solana?.feeOut ?? null);
        setEta(fees.solana?.etaOut ?? null);
      },
      () => undefined,
    );
    return () => ctrl.abort();
  }, []);

  /* The account's free USOL and Unit's withdrawals, every ten seconds while shown. */
  useEffect(() => {
    if (!asset) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let known: UnitToken | null = null;
    const tick = async () => {
      if (!known) {
        const read = await readSpotMeta().catch(() => null);
        known = unitTokenOf(read, asset);
        if (live) {
          setToken(known);
          setMeta(read);
        }
      }
      const [units, outs, usdc] = await Promise.all([known ? readFreeUnits(owner, known) : Promise.resolve(null), readWithdrawals(HL.network, owner).catch(() => null), mode ? readFeeUsdc(owner, merged) : Promise.resolve(null)]);
      if (!live) return;
      if (units !== null) setFree(units);
      setUnread(units === null);
      if (usdc !== null) setFeeUsdc(usdc);
      /* SOL's withdrawals only: Unit sends other Solana tokens the same way, and they are not this window's. */
      if (outs) setList(outs.filter((w) => w.chain === 'solana' && w.asset === 'sol').slice(0, 4));
      timer = setTimeout(tick, READ_MS);
    };
    void tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [owner, asset, nudge, mode, merged]);

  if (!side || !solana || !asset) return null;
  const decimals = token?.decimals ?? 8;
  const min = unitsFrom(asset.min, decimals) ?? 0n;
  const fee = feeOut !== null ? (unitsFrom(feeOut, decimals) ?? 0n) : null;
  const units = unitsOf(text, decimals);
  const problem = units !== null && free !== null ? unitOutProblem(units, { free, min }) : null;
  /* No address from Unit (a place it refuses, its guardians' signatures short, no answer): nothing can go, so nothing
     else is said. Otherwise what the account holds decides what is shown: nothing, less than Unit sends back, or the form. */
  const stopped = address.kind === 'region' || address.kind === 'unsigned' || address.kind === 'silent';
  /* The pair a sale goes on: its lot says what is dust, its middle what the fee's sale may ask. */
  const market = unitPair(HL.network, meta, asset);
  /* Dust — less than a lot of the pair and less than Unit's minimum (`unitDust`): what a sale of all of it left is no SOL
     to send back, never «add SOL to reach» beside a figure no way can take. More than that under the minimum is stuck: said. */
  const dust = free !== null && meta !== null && unitDust({ free, min, decimals, szDecimals: market?.pair.szDecimals ?? null });
  const none = free === 0n || dust;
  const short = free !== null && free > 0n && free < min && !dust;
  /* The first transfer to Unit's address: Hyperliquid takes 1 USDC of the account's, and refuses without it. */
  const activation = !short && free !== null && free >= min && activationShort({ fresh, usdc: feeUsdc });
  const signing = phase.kind === 'signing';
  const ready = address.kind === 'ok' && token !== null && free !== null && free >= min && mode !== null && !activation;
  /* With no USDC for that fee: the least SOL worth Hyperliquid's $10 sale, while what stays can still go back. */
  const limit = market?.mid ? spotSellPrice(market.mid, market.pair.szDecimals) : null;
  const sale = activation && market && limit && free !== null ? feeSale({ free, min, limit: Number(limit), szDecimals: market.pair.szDecimals, decimals }) : null;
  const keyOn = !!profile && agentReady(agent, profile.agents);
  const open = config?.open === true;
  const minutes = eta && /^(\d+)m$/.exec(eta)?.[1];

  const go = async () => {
    if (address.kind !== 'ok' || !wallet || !token || units === null || problem || signing || !ready) return;
    setPhase({ kind: 'signing' });
    useWithdraw.setState({ signing: true });
    let outcome: Awaited<ReturnType<typeof sendToUnit>>;
    try {
      outcome = await sendToUnit({ provider: wallet.provider, owner, to: address.address, token, units, merged });
    } catch {
      outcome = { ok: false, reason: 'SILENT' };
    }
    useWithdraw.setState({ signing: false });
    /* Another account picked meanwhile: nothing said here is about it. */
    if (!isOwner(owner)) return;
    if (outcome.ok) {
      setPhase({ kind: 'sent', units });
      setText('');
    } else setPhase({ kind: 'failed', text: refusalWords(outcome.reason, outcome.detail, tt) });
    setNudge((n) => n + 1);
  };

  const sellForFee = async () => {
    /* Only this account's own key, for this account's own balance: a wallet switched since is never sold for. */
    if (!agent || agent.owner.toLowerCase() !== owner.toLowerCase() || !isOwner(owner) || free === null || feeSelling) return;
    setFeeSelling(true);
    setFeeNote(null);
    /* The book's middle read again: the sale goes at most 2 % under it, never at a price seen minutes ago. */
    const fresh = unitPair(HL.network, await readSpotMeta().catch(() => null), asset);
    const price = fresh?.mid ? spotSellPrice(fresh.mid, fresh.pair.szDecimals) : null;
    const plan = fresh && price ? feeSale({ free, min, limit: Number(price), szDecimals: fresh.pair.szDecimals, decimals }) : null;
    if (!fresh || !price || !plan?.ok) {
      setFeeSelling(false);
      setFeeNote({ text: tw('sell.silent'), ok: false });
      return setNudge((n) => n + 1);
    }
    let outcome: SaleOutcome;
    let keyFailed = false;
    try {
      outcome = await sell(agent, fresh.pair, { ok: true, size: plan.size, price, worth: Number(plan.size) * (fresh.mid ?? 0) });
    } catch {
      outcome = { kind: 'refused', detail: '' };
      keyFailed = true;
    }
    setFeeSelling(false);
    if (!isOwner(owner)) return;
    if (outcome.kind === 'sold') setFeeNote({ text: t('out.feeSold', { size: String(outcome.size), usdc: outcome.usdc.toFixed(2) }), ok: true });
    else if (outcome.kind === 'unmatched') setFeeNote({ text: tw('sell.unmatched'), ok: false });
    else if (outcome.kind === 'silent') setFeeNote({ text: tw('sell.silent'), ok: false });
    else setFeeNote({ text: keyFailed ? tw('sell.keyFailed') : tw('sell.refused', { detail: outcome.detail }), ok: false });
    setNudge((n) => n + 1);
  };

  const rows: [string, string, string?][] = [
    [t('out.arrives'), units !== null && !problem && fee !== null ? `${unitsText(unitArrives(units, fee), decimals)} SOL` : '—'],
    [t('out.fee'), fee !== null ? `${unitsText(fee, decimals)} SOL` : '—'],
    ...(fresh === true ? ([[t('out.opening'), `${ACTIVATION_USDC} USDC`]] as [string, string][]) : []),
    [t('out.rxn'), t('out.rxnFree'), 'good'],
    [t('out.time'), minutes ? t('out.minutes', { n: minutes }) : '—'],
  ];

  return (
    <div className={d.pane}>
      <p className={d.send}>{rich(t('out.intro', { address: shortAddress(solana) }), bold)}</p>
      {address.kind === 'region' ? (
        <p className={s.bad} role="alert">
          {t('out.region')}{' '}
          <a className={d.txLink} href={localePath(locale, LEGAL_PATHS.restricted)}>
            {tw('unit.errors.regionLink')}
          </a>
        </p>
      ) : address.kind === 'unsigned' ? (
        <p className={s.bad} role="alert">
          {t('out.unsigned')}
        </p>
      ) : address.kind === 'silent' ? (
        <p className={s.bad}>
          {t('out.silent')}{' '}
          <button type="button" className={s.textButton} onClick={() => setAttempt((n) => n + 1)}>
            {t('out.again')}
          </button>
        </p>
      ) : null}
      {!stopped && address.kind === 'asking' && <p className={s.quiet}>{t('out.asking')}</p>}
      {!stopped && (none ? <p className={s.quiet}>{t('out.none')}</p> : <p className={d.facts}>{free !== null ? rich(t('out.free', { amount: unitsText(free, decimals) }), bold) : unread ? t('out.unread') : t('out.asking')}</p>)}
      {!stopped && short && (
        <p className={s.bad} role="status">
          {t('out.short', { min: unitsText(min, decimals), free: unitsText(free ?? 0n, decimals) })}
        </p>
      )}
      {!stopped && activation && (
        <>
          <p className={s.bad} role="status">
            {sale && !sale.ok ? t('out.feeNeed', { need: unitsText(sale.need, decimals), free: unitsText(free ?? 0n, decimals), min: unitsText(min, decimals) }) : t('out.activation')}
          </p>
          {sale?.ok &&
            (!open ? (
              <p className={s.quiet}>{tw('sell.paused')}</p>
            ) : !keyOn ? (
              <p className={d.facts}>
                {tw('sell.needsKey')}{' '}
                <button type="button" className={s.textButton} disabled={busy !== null || !wallet} onClick={() => wallet && void useTrading.getState().enable(wallet.provider)}>
                  {busy === 'key' || busy === 'builder' ? tw('common.confirmInWallet') : tw('sell.enable')}
                </button>
              </p>
            ) : (
              <button type="button" className={s.act} disabled={feeSelling} onClick={() => void sellForFee()}>
                {feeSelling ? t('out.feeSelling') : t('out.feeSell', { size: sale.size })}
              </button>
            ))}
        </>
      )}
      {feeNote && (
        <p className={feeNote.ok ? s.good : s.bad} role="status">
          {feeNote.text}
        </p>
      )}
      {!stopped && !none && !short && !activation && (
        <>
          <label className={s.field} htmlFor={field}>
            <span>{t('out.amount')}</span>
            <input id={field} inputMode="decimal" autoComplete="off" placeholder={t('out.placeholder', { min: unitsText(min, decimals) })} value={text} disabled={signing || !ready} onChange={(e) => setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} />
            <span className={s.unit}>SOL</span>
            {free !== null && free >= min && (
              <button type="button" className={s.textButton} disabled={signing || !ready} onClick={() => setText(unitsText(free, decimals))}>
                {t('out.max')}
              </button>
            )}
          </label>
          {text && units === null && <p className={s.bad}>{t('out.notAmount')}</p>}
          {problem === 'minimum' && <p className={s.bad}>{t('out.minimum', { min: unitsText(min, decimals) })}</p>}
          {problem === 'balance' && free !== null && <p className={s.bad}>{t('out.over', { free: unitsText(free, decimals) })}</p>}
          <dl className={d.lines}>
            {rows.map(([label, value, tone]) => (
              <div key={label} data-tone={tone}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className={s.act} disabled={!ready || units === null || !!problem || signing} onClick={() => void go()}>
            {signing ? t('out.signing') : t('out.button')}
          </button>
        </>
      )}
      {phase.kind === 'sent' && (
        <p className={s.good} role="status">
          {fee !== null && minutes ? t('out.sent', { amount: unitsText(unitArrives(phase.units, fee), decimals), n: minutes }) : t('out.sentSoon', { amount: unitsText(phase.units, decimals) })}{' '}
          <a className={d.txLink} href={`${HL.app}/explorer/address/${owner.toLowerCase()}`} target="_blank" rel="noopener noreferrer">
            {t('out.explorer')}
          </a>
        </p>
      )}
      {phase.kind === 'failed' && (
        <p className={s.bad} role="alert">
          {phase.text}
        </p>
      )}
      {list.length > 0 && (
        <>
          <p className={d.sub}>{t('out.list')}</p>
          <ul className={d.list} aria-live="polite">
            {list.map((w) => {
              const key = stateKey(w);
              const link = withdrawalLink(w, HL.network);
              return (
                <li key={w.id}>
                  <span>SOL</span>
                  <span className={key === 'arrived' ? d.done : key === 'failed' ? d.failed : d.state}>{t(`out.state.${key}`)}</span>
                  {link && (
                    <a className={d.txLink} href={link} target="_blank" rel="noopener noreferrer">
                      {t('out.tx')}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Honest label={t('out.aboutLabel')} about={`${t('out.about', { min: unitsText(min, decimals) })} ${t('out.aboutFirst')}`}>
        {t('out.honest')}
      </Honest>
    </div>
  );
}
