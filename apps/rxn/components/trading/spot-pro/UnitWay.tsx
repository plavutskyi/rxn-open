'use client';

import { useEffect, useId, useState } from 'react';
import { unitArrives, unitsFrom, unitsOf, unitsText } from '../../../engine/unit-money.ts';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { closedHere } from '@/lib/deposit/closed-here';
import { readSpotMeta } from '@/lib/deposit/holdings';
import { chainName, depositAddress, etaParts, UnitError, withdrawalAddress, type ChainFee, type DepositAddress, type UnitAsset, type WithdrawalAddress } from '@/lib/deposit/unit';
import { isNewAccount, readFeeUsdc, readFreeUnits, sendToUnit, unitTokenOf, type UnitToken } from '@/lib/deposit/unit-out';
import { LEGAL_PATHS } from '@/lib/legal/pages';
import { HL } from '@/lib/network';
import { destinationOk, outState } from '@/lib/deposit/spot-unit';
import { useTrading } from '@/lib/trading/store';
import { refusalWords } from '@/lib/trading/words';
import { useWallet } from '@/lib/wallet/store';
import { AddressBox, Detail, isOwner } from '../DepositParts';
import { useTradeT } from '../hooks';
import s from '../../spot/pro/pro.module.css';

/**
 * One coin's way in and out through Unit, opened under its row on the spot page's transfers (`lib/deposit/spot-unit.ts`):
 *
 * - **In** — the person's own Unit address for that coin, signed by Unit's guardians (2 of 3, checked in this browser
 *   before it is shown), with the coin's minimum, Unit's time and network fee right under it, and Bitcoin's Taproot word.
 * - **Out** — the coin from the account's spot to the person's own address on its chain: the address typed and checked
 *   for its chain, Unit's withdrawal address for it (the guardians' signatures checked again), the coin free on spot,
 *   from Unit's minimum up, what arrives, and one signature of the wallet (`lib/deposit/unit-out.ts` `sendToUnit`).
 */

const bold = { b: (words: string) => <strong>{words}</strong> };

/** Unit that does not answer is asked once more after this long. */
const AGAIN_MS = 1_200;

type Asked<T> = Readonly<{ kind: 'asking' }> | Readonly<{ kind: 'ok'; value: T }> | Readonly<{ kind: 'region' }> | Readonly<{ kind: 'failed'; error: UnitError }>;

/** Asks Unit once more when it is silent; still silent, asks where the visitor is: Unit refuses some places with no answer. */
function useAsk<T>(ask: ((signal: AbortSignal) => Promise<T>) | null, key: string): Asked<T> & { retry(): void } {
  const [state, setState] = useState<Readonly<{ key: string; asked: Asked<T> }>>({ key: '', asked: { kind: 'asking' } });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ask) return;
    const ctrl = new AbortController();
    setState({ key, asked: { kind: 'asking' } });
    ask(ctrl.signal)
      .catch(async (error: unknown) => {
        if (!(error instanceof UnitError) || error.kind !== 'silent' || ctrl.signal.aborted) throw error;
        await new Promise((resolve) => setTimeout(resolve, AGAIN_MS));
        return ask(ctrl.signal);
      })
      .then(
        (value) => !ctrl.signal.aborted && setState({ key, asked: { kind: 'ok', value } }),
        async (error: unknown) => {
          if (ctrl.signal.aborted) return;
          const unit = error instanceof UnitError ? error : new UnitError('silent', 'Unit did not answer.');
          const region = unit.kind === 'silent' && (await closedHere(ctrl.signal));
          if (!ctrl.signal.aborted) setState({ key, asked: region ? { kind: 'region' } : { kind: 'failed', error: unit } });
        },
      );
    return () => ctrl.abort();
  }, [key, attempt]);
  const asked: Asked<T> = state.key === key ? state.asked : { kind: 'asking' };
  return { ...asked, retry: () => setAttempt((n) => n + 1) };
}

/** Why Unit gave no address, in the wallet window's own words. */
function Refused({ asked, retry }: { asked: Readonly<{ kind: 'region' }> | Readonly<{ kind: 'failed'; error: UnitError }>; retry(): void }) {
  const w = useT('wallet');
  const locale = useLocale();
  if (asked.kind === 'region')
    return (
      <p className={s.bad} role="alert">
        {w('unit.errors.region')}{' '}
        <a className={s.textButton} href={localePath(locale, LEGAL_PATHS.restricted)}>
          {w('unit.errors.regionLink')}
        </a>
      </p>
    );
  const e = asked.error;
  const words = e.kind === 'unsigned' ? w('unit.errors.unsigned') : e.kind === 'refused' ? (e.said !== null ? w('unit.errors.refused', { detail: e.said }) : w('unit.errors.refusedStatus', { status: String(e.status ?? '') })) : w('unit.errors.silent');
  return (
    <p className={s.bad} role="alert">
      {words}{' '}
      <button type="button" className={s.textButton} onClick={retry}>
        {w('common.tryAgain')}
      </button>
    </p>
  );
}

const amount = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 8 });

/** The person's Unit address for this coin, its minimum beside it. */
export function UnitIn({ owner, asset, fee }: { owner: string; asset: UnitAsset; fee: ChainFee | null }) {
  const w = useT('wallet');
  const asked = useAsk<DepositAddress>((signal) => depositAddress(HL.network, asset, owner, fetch, signal), `${owner.toLowerCase()}|${asset.asset}`);
  const chain = chainName(asset.chain, HL.network);
  const eta = etaParts(fee?.eta ?? null);
  const facts = [w('unit.min', { amount: amount(asset.min), symbol: asset.symbol }), eta ? w('deposit.eta', eta) : null, !asset.token && fee?.fee != null ? w('unit.fee', { fee: amount(fee.fee), symbol: asset.symbol }) : w('unit.feeOut')].filter(Boolean).join(' · ');
  return (
    <div className={s.unitPanel} data-testid={`spot-unit-in-${asset.symbol}`}>
      <p className={s.moveLine}>{rich(w('unit.send', { symbol: asset.symbol, chain }), bold)}</p>
      {asked.kind === 'asking' ? (
        <p className={s.quiet}>{w('unit.asking')}</p>
      ) : asked.kind === 'ok' ? (
        <>
          <AddressBox value={asked.value.address} label={w('unit.copyAddress', { symbol: asset.symbol })} />
          <p className={s.unitMin} data-testid="spot-unit-min">
            {facts}
          </p>
          <Detail label={w('unit.signedLabel')} line={w('unit.signed', { signed: asked.value.verified.signed, of: asked.value.verified.of })}>
            {w('unit.signedText')}
          </Detail>
        </>
      ) : (
        <>
          <Refused asked={asked} retry={asked.retry} />
          <p className={s.unitMin}>{facts}</p>
        </>
      )}
      {asset.chain === 'bitcoin' && <p className={s.minLine}>{w('unit.taproot', { prefix: HL.network === 'testnet' ? 'tb1p' : 'bc1p' })}</p>}
    </div>
  );
}

type Phase = Readonly<{ kind: 'idle' }> | Readonly<{ kind: 'signing' }> | Readonly<{ kind: 'sent'; units: bigint }> | Readonly<{ kind: 'failed'; text: string }>;

/** This coin from the account's spot to the person's own address on its chain. */
export function UnitOut({ owner, asset, fee }: { owner: string; asset: UnitAsset; fee: ChainFee | null }) {
  const t = useT('spot');
  const w = useT('wallet');
  const tt = useTradeT();
  const provider = useWallet((st) => st.wallet?.provider ?? null);
  const mode = useTrading((st) => st.profile?.mode ?? null);
  const merged = mode === 'unified';
  const field = useId();
  const toField = useId();
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const [token, setToken] = useState<UnitToken | null>(null);
  const [free, setFree] = useState<bigint | null>(null);
  const [fresh, setFresh] = useState<boolean | null>(null);
  const [usdc, setUsdc] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [nudge, setNudge] = useState(0);
  const destination = to.trim();
  const shaped = destinationOk(asset, destination, HL.network);
  const chain = chainName(asset.chain, HL.network);
  /* Unit's withdrawal address for exactly the address typed, once it is one of the coin's chain. */
  const asked = useAsk<WithdrawalAddress>(shaped ? (signal) => withdrawalAddress(HL.network, asset, destination, fetch, signal) : null, shaped ? `${asset.asset}|${destination}` : '');

  /* The coin free on the account's spot and the USDC for a new address's fee: now, after a send, and every 15 s while open. */
  useEffect(() => {
    let live = true;
    let known: UnitToken | null = token;
    const tick = async () => {
      if (!known) {
        known = unitTokenOf(await readSpotMeta().catch(() => null), asset);
        if (live) setToken(known);
      }
      const [units, cash] = await Promise.all([known ? readFreeUnits(owner, known) : Promise.resolve(null), mode ? readFeeUsdc(owner, merged) : Promise.resolve(null)]);
      if (!live) return;
      if (units !== null) setFree(units);
      if (cash !== null) setUsdc(cash);
    };
    void tick();
    const timer = setInterval(() => void tick(), 15_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [owner, asset, mode, merged, nudge]);

  const unitAddress = asked.kind === 'ok' ? asked.value.address : null;
  useEffect(() => {
    if (!unitAddress) return setFresh(null);
    let live = true;
    void isNewAccount(unitAddress).then((known) => live && setFresh(known));
    return () => {
      live = false;
    };
  }, [unitAddress, nudge]);

  const decimals = token?.decimals ?? 8;
  const min = unitsFrom(asset.min, decimals) ?? 0n;
  const units = unitsOf(text, decimals);
  const feeOut = fee?.feeOut != null ? unitsFrom(fee.feeOut, decimals) : null;
  const state = outState({ free, min, units, fresh, usdc });
  const minutes = fee?.etaOut ? /^(\d+)m$/.exec(fee.etaOut)?.[1] : undefined;
  const signing = phase.kind === 'signing';
  const ready = state === 'ready' && asked.kind === 'ok' && token !== null && provider !== null && mode !== null && !signing;

  const go = async () => {
    if (!ready || asked.kind !== 'ok' || !provider || !token || units === null) return;
    setPhase({ kind: 'signing' });
    let outcome: Awaited<ReturnType<typeof sendToUnit>>;
    try {
      outcome = await sendToUnit({ provider, owner, to: asked.value, token, units, merged });
    } catch {
      outcome = { ok: false, reason: 'SILENT' };
    }
    /* Another account picked meanwhile: nothing said here is about it. */
    if (!isOwner(owner)) return;
    if (outcome.ok) {
      setPhase({ kind: 'sent', units });
      setText('');
    } else setPhase({ kind: 'failed', text: refusalWords(outcome.reason, outcome.detail, tt) });
    setNudge((n) => n + 1);
  };

  return (
    <div className={s.unitPanel} data-testid={`spot-unit-out-${asset.symbol}`}>
      <p className={s.moveLine}>{t('unitOut.intro', { symbol: asset.symbol, chain })}</p>
      <p className={s.unitMin} data-testid="spot-unit-min">
        {t('unitOut.minimum', { min: amount(asset.min), symbol: asset.symbol })}
        {free !== null && <> · {rich(t('unitOut.free', { amount: unitsText(free, decimals), symbol: asset.symbol }), bold)}</>}
      </p>
      <label className={s.field}>
        <span className={s.fieldLabel}>{t('unitOut.to', { symbol: asset.symbol, chain })}</span>
        <input id={toField} autoComplete="off" spellCheck={false} value={to} disabled={signing} onChange={(e) => setTo(e.target.value)} data-testid="spot-unit-to" />
      </label>
      {destination !== '' && !shaped && <p className={s.bad}>{t('unitOut.badAddress', { chain })}</p>}
      {shaped && asked.kind === 'asking' && <p className={s.quiet}>{w('unit.asking')}</p>}
      {shaped && (asked.kind === 'region' || asked.kind === 'failed') && <Refused asked={asked} retry={asked.retry} />}
      {shaped && asked.kind === 'ok' && <p className={s.minLine}>{w('unit.signed', { signed: asked.value.verified.signed, of: asked.value.verified.of })}</p>}
      {state === 'none' && <p className={s.quiet}>{t('unitOut.none', { symbol: asset.symbol })}</p>}
      {state === 'short' && <p className={s.bad}>{t('unitOut.short', { min: amount(asset.min), symbol: asset.symbol })}</p>}
      {state === 'activation' && <p className={s.bad} role="status">{t('unitOut.activation')}</p>}
      {free !== null && free >= min && (
        <>
          <div className={s.field}>
            <input id={field} inputMode="decimal" autoComplete="off" placeholder={t('unitOut.placeholder', { min: amount(asset.min) })} aria-label={t('unitOut.amount', { symbol: asset.symbol })} value={text} disabled={signing} onChange={(e) => setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} data-testid="spot-unit-amount" />
            <button type="button" className={s.fieldEnd} disabled={signing} onClick={() => setText(unitsText(free, decimals))}>
              {t('move.max')}
            </button>
            <span className={s.fieldUnit}>{asset.symbol}</span>
          </div>
          {text !== '' && units === null && <p className={s.bad}>{t('unitOut.notAmount', { symbol: asset.symbol })}</p>}
          {state === 'minimum' && <p className={s.bad}>{t('unitOut.minimum', { min: amount(asset.min), symbol: asset.symbol })}</p>}
          {state === 'balance' && <p className={s.bad}>{t('move.over')}</p>}
          {state === 'ready' && units !== null && (
            <p className={s.minLine}>
              {feeOut !== null ? t('unitOut.arrives', { amount: unitsText(unitArrives(units, feeOut), decimals), symbol: asset.symbol }) : t('unitOut.lessFee')}
              {minutes ? ` · ${w('deposit.eta', { n: minutes, unit: 'm' })}` : ''}
            </p>
          )}
          <button type="button" className={s.act} disabled={!ready} onClick={() => void go()} data-testid="spot-unit-send">
            {signing ? t('move.confirm') : t('unitOut.button', { symbol: asset.symbol })}
          </button>
        </>
      )}
      {phase.kind === 'sent' && (
        <p className={s.good} role="status">
          {t('unitOut.sent', { amount: unitsText(phase.units, decimals), symbol: asset.symbol })}
        </p>
      )}
      {phase.kind === 'failed' && (
        <p className={s.bad} role="alert">
          {phase.text}
        </p>
      )}
    </div>
  );
}
