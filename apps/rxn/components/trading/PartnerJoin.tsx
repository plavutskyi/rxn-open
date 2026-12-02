'use client';

import { useEffect, useLayoutEffect } from 'react';
import { create } from 'zustand';
import { useT } from '@/i18n/client';
import { readPartners, signAndSend, type SendError } from '@/lib/partners/client';
import { askJoin, joinedWith, joinSource, loadPartner, savePartner } from '@/lib/partners/keep';
import { useWallet } from '@/lib/wallet/store';
import { Info } from '../Info';
import s from './connect.module.css';

type Ask = Readonly<{
  /** The partner's code in the link this browser came by, while the connected wallet is asked to say so. */
  code: string | null;
  state: 'ask' | 'busy' | 'done' | null;
  /** Why the last send did not go: the page's own reason (`code`), or the server's words. */
  error: Readonly<{ code?: SendError; text: string }> | null;
  /** The lists of steps to a first trade on screen (`StartSteps`): while one stands, the ask is a line of it. */
  lists: number;
}>;

/** One ask a page, wherever it is drawn: the card, or a line of the steps — never both. */
const useAsk = create<Ask>(() => ({ code: null, state: null, error: null, lists: 0 }));

/** Whether a partner's ask stands now: another ask on the same screen waits for it (`HlReferral.tsx`). */
export const usePartnerAsking = (): boolean => useAsk((st) => st.code !== null && st.state !== null);

/** «Not now»: this browser's link asks no wallet again until the next link. */
function later() {
  const memory = loadPartner();
  if (memory) savePartner({ ...memory, dismissed: true });
  useAsk.setState({ state: null, error: null });
}

/** «Confirm»: the wallet signs the words, the page sends them — the partner credited, or the reason said. */
async function confirm() {
  const { wallet, address } = useWallet.getState();
  const { code } = useAsk.getState();
  if (!wallet || !address || !code) return;
  useAsk.setState({ state: 'busy', error: null });
  const result = await signAndSend(wallet.provider, 'join', code, address, joinSource(loadPartner()));
  // Another wallet came meanwhile: its own ask stands, this answer is not its.
  if (useWallet.getState().address !== address) return;
  if (result.ok) {
    const memory = loadPartner();
    if (memory) savePartner(joinedWith(memory, address));
    useAsk.setState({ state: 'done' });
    setTimeout(() => useAsk.getState().state === 'done' && useAsk.setState({ state: null }), 4_000);
    return;
  }
  if (result.own) {
    // The partner's own link in their own browser: nothing to confirm.
    later();
    return;
  }
  useAsk.setState({ state: 'ask', error: { code: result.code, text: result.error } });
}

/**
 * The ask itself, the same words in the card and in the line: what the partner will see stays in sight before the
 * signature, the whole of it behind the «i». `quiet`: both buttons quiet — in the steps the money step's button
 * is the one that stands out.
 */
function JoinAsk({ quiet = false }: { quiet?: boolean }) {
  const t = useT('wallet');
  /* Why a send did not go, when the page knows it: the partner programme's own words (`lib/partners/client.ts` `code`). */
  const tp = useT('partners');
  const code = useAsk((st) => st.code);
  const state = useAsk((st) => st.state);
  const error = useAsk((st) => st.error);
  if (!code || !state) return null;
  if (state === 'done') return <p className={s.joinTitle}>{t('partner.done', { code })}</p>;
  return (
    <>
      <p className={s.joinTitle}>{t('partner.came', { code })}</p>
      {/* What the partner will see stays in sight before the signature; the whole of it behind the «i». */}
      <p className={s.joinSees}>{t('partner.sees')}</p>
      <p className={s.joinLine}>
        <span>{t('partner.short')}</span>
        <Info label={t('partner.whatLabel')} side="above" align="end">
          {t('partner.line')}
        </Info>
      </p>
      {error && (
        <p className={s.problem} role="alert">
          <span>{error.code ? tp(`errors.${error.code}`) : error.text}</span>
        </p>
      )}
      <div className={s.joinActions}>
        <button type="button" className={quiet ? s.second : s.main} onClick={confirm} disabled={state === 'busy'}>
          {state === 'busy' ? t('partner.busy') : t('partner.confirm')}
        </button>
        <button type="button" className={s.second} onClick={later} disabled={state === 'busy'}>
          {t('partner.later')}
        </button>
      </div>
    </>
  );
}

/**
 * In the terminal, once a wallet is connected in a browser that came by a partner's link: one quiet card that
 * asks the wallet to say so with a signature — words only, no transaction — so the partner is credited. Nothing is
 * asked when the programme is not open, when this wallet already said so, or after «Not now» (until the next link).
 * The card says in sight, before the signature, what the partner will see and that the trader pays exactly what
 * anyone pays; the whole of it stands behind its «i» — it promises nothing else. While the steps to a first trade stand
 * in the ticket, the same ask is a line of them (`PartnerStep`) and no card is drawn. Trading code: it lives
 * behind the door with the terminal's wallet.
 */
export function PartnerJoin() {
  const t = useT('wallet');
  const address = useWallet((st) => st.address);
  const asked = useAsk((st) => st.code !== null && st.state !== null);
  const inSteps = useAsk((st) => st.lists > 0);

  useEffect(() => {
    useAsk.setState({ code: null, state: null, error: null });
    const memory = loadPartner();
    if (!address || !askJoin(memory, address)) return;
    let live = true;
    void readPartners()
      .then((view) => {
        if (live && view.open && memory) useAsk.setState({ code: memory.code, state: 'ask' });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [address]);

  if (!asked || !address || inSteps) return null;
  return (
    <aside className={s.join} aria-label={t('partner.label')} role="status">
      <JoinAsk />
    </aside>
  );
}

/**
 * The partner's ask as a line of the steps to a first trade, under «Connect»: the same words and the same
 * signature as the card, quiet beside the money step's button. Counted while it stands, so the card yields to it before
 * the screen is drawn.
 */
export function PartnerStep() {
  const t = useT('wallet');
  const asked = useAsk((st) => st.code !== null && st.state !== null);
  useLayoutEffect(() => {
    useAsk.setState((st) => ({ lists: st.lists + 1 }));
    return () => useAsk.setState((st) => ({ lists: st.lists - 1 }));
  }, []);
  if (!asked) return null;
  return (
    <div className={s.joinRow} aria-label={t('partner.label')} role="status">
      <JoinAsk quiet />
    </div>
  );
}
