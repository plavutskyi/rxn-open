'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { HL } from '@/lib/network';
import { finishSteps, OFF_STEPS, offSteps, retrySteps, serverLive, stepsDone, stepTo, type OffStep, type StepState, type Steps } from '@/lib/bots/server';
import { rereadServer, serverHands, useServerBots, type Said } from '@/lib/bots/server-state';
import { Info } from '../Info';
import { StepList, useSaid } from './ServerParts';
import s from './page.module.css';
import x from './server.module.css';

/**
 * Under the board: the account's key on RXN's server — «RXN 24/7» and when its approval ends — and, behind its
 * «i», what it can do, «Turn off 24/7», and what to do in Hyperliquid's own app when rxn.gg does not answer. A refusal of
 * a bot's act stands under it. Nothing while the server holds no key and runs no bot of the account.
 */
export function ServerKeyLine() {
  const t = useT('bots');
  const f = useFormat();
  const say = useSaid();
  const mode = useServerBots((st) => st.mode);
  const read = useServerBots((st) => st.read);
  const said = useServerBots((st) => st.said);
  if (mode === 'off' || !read) return null;
  const live = [...read.bots, ...read.mms].filter(serverLive);
  if (!read.key && live.length === 0) return said ? <p className={x.said}>{say(said)}</p> : null;
  const until = read.key?.validUntil ?? null;
  return (
    <>
      <div className={x.key} data-server-key="">
        <span className={x.keyName}>
          <i aria-hidden="true" />
          {t('page.server.key')}
        </span>
        <span>{until ? t('page.server.until', { date: f.date(until, { day: 'numeric', month: 'short' }) }) : t('page.server.notApproved')}</span>
        {mode === 'out' && <span>· {t('page.server.switchedOff')}</span>}
        <Info label={t('page.server.key')} wide align="end">
          <span className={x.noteP}>{t('page.server.keyAbout')}</span>
          <span className={x.noteP}>
            {t('page.server.down')}{' '}
            <a href={`${HL.app.replace(/\/$/, '')}/API`} target="_blank" rel="noopener noreferrer">
              {t('page.server.downLink')}
            </a>
          </span>
          <button type="button" className={x.keyOff} onClick={() => useServerBots.setState({ turningOff: true })} data-turn-off="">
            {t('page.server.turnOff')}
          </button>
        </Info>
      </div>
      {said && (
        <p className={x.said} role="alert">
          {say(said)}
        </p>
      )}
    </>
  );
}

/**
 * «Turn off 24/7»'s window, drawn where the board keeps it whatever the board draws: the key it deletes takes the key's
 * line away, and the last bot it stops turns the board into its empty page — the window stays and says how it ended.
 */
export function ServerTurnOff() {
  const open = useServerBots((st) => st.turningOff);
  return open ? <TurnOffDialog onDone={() => useServerBots.setState({ turningOff: false })} /> : null;
}

/**
 * «Turn off 24/7»: what becomes of the bots' positions (closed at the market, or kept with their stops), then three
 * steps — each bot stopped, the key deleted on RXN's server, the key turned off on Hyperliquid by the wallet — in that
 * order: once the key is off on Hyperliquid, the server could not take a line off, and the lines would stay on the book.
 */
function TurnOffDialog({ onDone }: { onDone: () => void }) {
  const t = useT('bots');
  const say = useSaid();
  const ref = useRef<HTMLDialogElement>(null);
  /* The bots and the key as the window opened on them: a read after a step takes them away, the window keeps saying them. */
  const [{ live, key }] = useState(() => {
    const read = useServerBots.getState().read;
    return { live: [...(read?.bots ?? []), ...(read?.mms ?? [])].filter(serverLive), key: Boolean(read?.key) };
  });
  const [close, setClose] = useState(false);
  const [steps, setSteps] = useState<Steps<OffStep>>(() => offSteps(live.length, key));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const done = stepsDone(steps, OFF_STEPS);
  const go = async () => {
    const hands = serverHands.current;
    if (!hands) return setSaid({ code: 'WALLET', words: null });
    setBusy(true);
    setSaid(null);
    setSteps((was) => retrySteps(was));
    const out = await hands.turnOff({ bots: steps.stop === 'done' ? [] : live.map((b) => b.id), close, key: steps.revoke !== 'done' && steps.revoke !== 'skip', onStep: (step, state) => setSteps((was) => (state === 'todo' || state === 'skip' ? was : stepTo(was, step, state))) });
    setBusy(false);
    if (!out.ok) setSaid(out.said);
    else setSteps((was) => finishSteps(was));
    void rereadServer();
  };
  const note = (step: OffStep, state: StepState): string | null => {
    if (state === 'skip') return t('page.server.offSkip');
    if (state === 'doing') return t('page.server.busy');
    if (state === 'done') return t('page.server.offStepDone');
    if (state === 'failed') return t('page.server.offStepFailed');
    return null;
  };
  const label = (step: OffStep) => (step === 'stop' ? t('page.server.steps.stop', { count: live.length }) : t(`page.server.steps.${step}`));
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby="bots-off-title"
      data-turn-off-dialog=""
      onClose={onDone}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className={s.dlgBox}>
        <div className={s.dlgHead}>
          <h2 id="bots-off-title" className={s.dlgTitle}>
            {t('page.server.offTitle')}
          </h2>
          <button type="button" className={s.dlgX} aria-label={t('page.cancel')} disabled={busy} onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
        <p className={s.dlgLead}>{live.length > 0 ? t('page.server.offLead') : t('page.server.offNone')}</p>
        {live.length > 0 && steps.stop !== 'done' && (
          <div className={s.opts} role="radiogroup" aria-label={t('page.stopLead')}>
            <label className={s.opt}>
              <input type="radio" name="bots-off" checked={close} disabled={busy} onChange={() => setClose(true)} />
              <span className={s.optMark} aria-hidden="true" />
              <span className={s.optWords}>
                <b>{t('page.close')}</b>
                <small>{t('page.server.offClose')}</small>
              </span>
            </label>
            <label className={s.opt}>
              <input type="radio" name="bots-off" checked={!close} disabled={busy} onChange={() => setClose(false)} />
              <span className={s.optMark} aria-hidden="true" />
              <span className={s.optWords}>
                <b>{t('page.keep')}</b>
                <small>{t('page.keepLine')}</small>
              </span>
            </label>
          </div>
        )}
        <StepList order={OFF_STEPS} steps={steps} label={label} note={note} />
        {said && (
          <p className={s.dlgSaid} role="alert">
            {say(said)}
          </p>
        )}
        {done && (
          <p className={x.done} role="status">
            {t('page.server.offDone')}
          </p>
        )}
        <div className={s.dlgActs}>
          <button type="button" className={s.cancel} disabled={busy} onClick={() => ref.current?.close()}>
            {done ? t('page.server.close') : t('page.cancel')}
          </button>
          {!done && (
            <button type="button" className={s.dlgStop} disabled={busy} onClick={() => void go()} data-going={busy ? '' : undefined}>
              {busy ? t('page.server.busy') : said ? t('page.server.retry') : t('page.server.offGo')}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
