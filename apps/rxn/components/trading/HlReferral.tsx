'use client';

import { useEffect, useLayoutEffect, type MouseEvent } from 'react';
import { create } from 'zustand';
import { useFormat, useT } from '@/i18n/client';
import { HL_REFERRAL_TERMS } from '@/engine/hl-referral';
import { accessAsked, keepAsked, loadAsked, shouldAsk } from '@/lib/hl-referral/ask';
import { setReferrerWithKey, type ReferralRefusal } from '@/lib/trading/hl-referral';
import { signReferrerAction } from '@/lib/trading/key';
import { hlFetch } from '@/lib/market/info';
import { HL_REFERRAL_CODE } from '@/lib/network';
import { accessOf, useTrading } from '@/lib/trading/store';
import { info, postExchange, VenueSilentError } from '@/lib/trading/venue';
import { useWallet } from '@/lib/wallet/store';
import { Info } from '../Info';
import { usePartnerAsking } from './PartnerJoin';
import s from './connect.module.css';

type Ask = Readonly<{
  /** The wallet asked, while it is. */
  owner: string | null;
  /** The wallet whose referral answer was read (or is being read): read once, whoever draws the ask. */
  read: string | null;
  state: 'ask' | 'busy' | 'done' | null;
  /** What the step says after a press that set nothing (a press that was not the person's says nothing). */
  error: Readonly<{ reason: Exclude<ReferralRefusal, 'PRESS'>; detail?: string }> | null;
  /** The lists of steps to a first trade on screen: while one stands, the ask is a line of it. */
  lists: number;
  /** Reads of the account's referral answer that did not come back, this page. */
  tries: number;
}>;

/** One ask a page, wherever it is drawn: the card, or a line of the steps — never both. */
const useAsk = create<Ask>(() => ({ owner: null, read: null, state: null, error: null, lists: 0, tries: 0 }));

/** How long the one read may wait its turn; how long before it is read again; how many times. */
const READ_WAIT_MS = 45_000;
const READ_AGAIN_MS = 20_000;
const READ_TRIES = 3;

/** «Not now»: this browser asks this wallet no more. */
function later() {
  const { owner } = useAsk.getState();
  if (owner) keepAsked(owner, 'later');
  useAsk.setState({ state: null, error: null });
}

/**
 * «Set code»: on the person's own press (`isTrusted` — never a script's click), the trading key they approved signs
 * `setReferrer` with the build's code, and nothing else (`lib/trading/hl-referral.ts`). The wallet is asked for nothing.
 */
async function confirm(event: MouseEvent<HTMLButtonElement>) {
  const pressed = event.nativeEvent.isTrusted === true;
  const { address } = useWallet.getState();
  const code = HL_REFERRAL_CODE;
  if (!address || !code || useAsk.getState().state !== 'ask') return;
  const agent = useTrading.getState().agent;
  const owner = address.toLowerCase();
  useAsk.setState({ state: 'busy', error: null });
  const outcome = await setReferrerWithKey({
    pressed,
    code,
    sign: agent && agent.owner.toLowerCase() === owner ? (c) => signReferrerAction(agent, c) : null,
    send: (body) => postExchange(body),
    silent: (error) => error instanceof VenueSilentError,
  });
  // Another wallet came meanwhile: this answer is not its.
  if (useWallet.getState().address !== address) return;
  if (outcome.ok) {
    keepAsked(address, 'set');
    useAsk.setState({ state: 'done' });
    setTimeout(() => useAsk.getState().state === 'done' && useAsk.setState({ state: null }), 5_000);
    return;
  }
  // Not the person's press: as if nothing happened.
  if (outcome.reason === 'PRESS') return useAsk.setState({ state: 'ask', error: null });
  // Hyperliquid's refusal would be the same next time: this browser asks this wallet no more, and says why now.
  if (outcome.reason === 'REFUSED') keepAsked(address, 'refused');
  useAsk.setState({ state: 'ask', error: { reason: outcome.reason, detail: outcome.detail } });
}

/** The ask itself, the same words in the card and in the line; `quiet` — both buttons quiet, as a line of the steps. */
function ReferralAsk({ quiet = false }: { quiet?: boolean }) {
  const t = useT('hlReferral');
  const f = useFormat();
  const state = useAsk((st) => st.state);
  const error = useAsk((st) => st.error);
  const code = HL_REFERRAL_CODE;
  if (!code || !state) return null;
  if (state === 'done') return <p className={s.joinTitle}>{t('step.done', { code })}</p>;
  const discount = f.percent(HL_REFERRAL_TERMS.discountBps / 10_000);
  const upTo = f.usd(HL_REFERRAL_TERMS.discountUpToUsd, { notation: 'compact', maximumFractionDigits: 0 });
  return (
    <>
      <p className={s.joinTitle}>{t('step.title')}</p>
      <p className={s.joinLine}>
        <span>{t('step.line', { code, discount, upTo })}</span>
        <Info label={t('step.whatLabel')} side="above" align="end">
          {t('step.what', { code })}
        </Info>
      </p>
      {/* What happens when the button is pressed, in sight before it: no wallet window — the RXN key signs. */}
      <p className={s.joinSees}>{t('step.sees')}</p>
      {error && (
        <p className={s.problem} role="alert">
          <span>{t(`step.errors.${error.reason}`, { detail: error.detail ?? '' })}</span>
        </p>
      )}
      <div className={s.joinActions}>
        <button type="button" className={quiet ? s.second : s.main} onClick={confirm} disabled={state === 'busy'}>
          {state === 'busy' ? t('step.busy') : t('step.set')}
        </button>
        <button type="button" className={s.second} onClick={later} disabled={state === 'busy'}>
          {t('step.later')}
        </button>
      </div>
    </>
  );
}

/** Whether to ask the connected wallet: read once its account is known; a partner's ask, when one stands, goes first. */
function useReferralAsk(): boolean {
  const address = useWallet((st) => st.address)?.toLowerCase() ?? null;
  const access = useTrading((st) => accessOf(st));
  const partner = usePartnerAsking();
  const tries = useAsk((st) => st.tries);
  useEffect(() => {
    const code = HL_REFERRAL_CODE;
    // Another wallet, or none: the last one's ask is not this one's.
    if (useAsk.getState().owner !== address) useAsk.setState({ owner: null, state: null, error: null });
    if (!code || !address || !accessAsked(access) || loadAsked(address) !== null || useAsk.getState().read === address) return;
    useAsk.setState({ read: address });
    // Once a wallet, through the page's shared reader, with time to wait its turn behind the page's own reads.
    void info({ type: 'referral', user: address }, AbortSignal.timeout(READ_WAIT_MS), hlFetch)
      .then((answer) => {
        if (useWallet.getState().address?.toLowerCase() !== address) return;
        if (shouldAsk({ code, access: accessOf(useTrading.getState()), answer, answered: loadAsked(address) })) useAsk.setState({ owner: address, state: 'ask', error: null });
      })
      // Not read: read again a little later, a few times; then on the next account change or page.
      .catch(() => {
        if (useAsk.getState().tries >= READ_TRIES) return;
        setTimeout(() => useAsk.getState().read === address && useAsk.setState((st) => ({ read: null, tries: st.tries + 1 })), READ_AGAIN_MS);
      });
  }, [address, access, tries]);
  const asked = useAsk((st) => st.owner === address && st.state !== null);
  return asked && !partner;
}

/**
 * In the terminal, for an account with the trading key approved here, no referral code and no volume yet: one
 * quiet card that offers to set RXN's code on Hyperliquid — Hyperliquid's discount on its own fee, said with its terms;
 * that the wallet will not open, the trading key signs; RXN's fee unchanged, no money moved, the whole of it behind the
 * «i». Nothing is asked without a code in the build (`RXN_HL_REFERRAL`), after «Not now», once set, or after Hyperliquid
 * refused it. While the steps to a first trade stand in the ticket, the same ask is a line of them (`HlReferralStep`) and
 * no card is drawn.
 */
export function HlReferralCard() {
  const t = useT('hlReferral');
  const asked = useReferralAsk();
  const inSteps = useAsk((st) => st.lists > 0);
  if (!HL_REFERRAL_CODE || !asked || inSteps) return null;
  return (
    <aside className={s.join} aria-label={t('step.label')} role="status">
      <ReferralAsk />
    </aside>
  );
}

/** The same ask as a line of the steps to a first trade, under «Turn trading on»: quiet beside the step's own button. */
export function HlReferralStep() {
  const t = useT('hlReferral');
  const asked = useReferralAsk();
  useLayoutEffect(() => {
    useAsk.setState((st) => ({ lists: st.lists + 1 }));
    return () => useAsk.setState((st) => ({ lists: st.lists - 1 }));
  }, []);
  if (!HL_REFERRAL_CODE || !asked) return null;
  return (
    <div className={s.joinRow} aria-label={t('step.label')} role="status">
      <ReferralAsk quiet />
    </div>
  );
}
