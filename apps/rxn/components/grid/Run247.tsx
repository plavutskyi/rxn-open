'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { ServerDcaTerms, ServerGridTerms, ServerMmTerms } from '@/engine/server-bots';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { finishSteps, retrySteps, SERVER_AGENT_DAY_CHOICES, SERVER_LIMITS, SERVER_MARKETS, startSteps, START_STEPS, stepsDone, stepTo, type ServerGrid, type ServerRead, type StartStep, type StepState, type Steps } from '@/lib/bots/server';
import { rereadServer, serverHands, type Said } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { Info } from '../Info';
import { StepList, useSaid } from '../bots/ServerParts';
import d from '../bots/page.module.css';
import x from '../bots/server.module.css';

/**
 * «24/7 on RXN» on the new grid: where the grid runs — in this tab, as before, or on RXN's server —
 * and, chosen, one honest line before anything is approved: the key «RXN 24/7» only trades, never withdraws; for how many
 * days; and what a break-in at RXN's server could do (trade this account, never withdraw) — the rest behind the «i».
 * Then stage 1's limits held on the form (BTC, ETH, SOL, HYPE; 2× at most; a loss of $100 at most), each said with why.
 * The start's steps — the key, its approval in the wallet, the signed start — go in their own window, one at a time.
 */

/** Where the grid runs: this tab, or RXN's server 24/7. Locked on 24/7 for a change of a server bot. */
export function RunChoice({ on, onChange, locked }: { on: boolean; onChange: (on: boolean) => void; locked: boolean }) {
  const t = useT('grid');
  return (
    <>
      <div className={x.panelRow}>
        <span className={x.worst}>
          {t('new.server.where')}
          <Info label={t('new.about', { what: t('new.server.where') })} wide>
            {t('new.server.whereAbout')}
          </Info>
        </span>
      </div>
      <div className={x.runs} role="radiogroup" aria-label={t('new.server.where')} data-run-choice="">
        <button type="button" role="radio" aria-checked={!on} disabled={locked} onClick={() => onChange(false)}>
          {t('new.server.tab')}
        </button>
        <button type="button" role="radio" aria-checked={on} onClick={() => onChange(true)} data-run-247="">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" />
            <path d="M8 5v3.2l2 1.3" />
          </svg>
          {t('new.server.server')}
        </button>
      </div>
    </>
  );
}

/**
 * 24/7 chosen: the honest line, the key's days, the grid's worst case against $100 — and what stage 1 does not take, said
 * with why: a market off the list (with the four to pick from), more than 2×, a loss over $100, a worst case past it.
 */
export function ServerPanel({ check, days, onDays, edit, coin }: { check: ServerGrid; days: number; onDays: (days: number) => void; edit: boolean; coin: string }) {
  const t = useT('grid');
  const f = useFormat();
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const markets = SERVER_MARKETS.join(', ');
  const problem = check.problem && check.problem !== 'GRID' ? t(`new.server.problem.${check.problem}`, { markets, amount: usd(check.lossUsd ?? SERVER_LIMITS.maxLossUsd) }) : null;
  const over = check.worstUsd !== null && check.worstUsd > SERVER_LIMITS.maxLossUsd;
  return (
    <div className={x.panel} data-server-panel="">
      <p className={x.honest}>
        {t('new.server.line', { days: String(days) })}{' '}
        <Info label={t('new.about', { what: t('new.server.server') })} wide>
          {t('new.server.lineAbout')}
        </Info>
      </p>
      {!edit && (
        <div className={x.panelRow}>
          <span>{t('new.server.days')}</span>
          <span className={x.days} role="radiogroup" aria-label={t('new.server.days')}>
            {SERVER_AGENT_DAY_CHOICES.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={days === n} onClick={() => onDays(n)}>
                {t('new.server.daysValue', { days: String(n) })}
              </button>
            ))}
          </span>
        </div>
      )}
      {check.worstUsd !== null && (
        <div className={x.panelRow}>
          <span className={x.worst}>
            {t('new.server.worst')}
            <Info label={t('new.about', { what: t('new.server.worst') })} wide>
              {t('new.server.worstAbout')}
            </Info>
          </span>
          <b className={x.worst}>
            <b data-over={over ? '' : undefined}>{usd(check.worstUsd)}</b> / {f.usd(SERVER_LIMITS.maxLossUsd, { maximumFractionDigits: 0 })}
          </b>
        </div>
      )}
      {problem ? (
        <>
          <p className={x.problem} role="note">
            {problem}
          </p>
          {check.problem === 'MARKET' && (
            <div className={x.markets}>
              {SERVER_MARKETS.filter((m) => m !== coin).map((m) => (
                <button key={m} type="button" onClick={() => useMarket.getState().select(m)}>
                  {m}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className={x.limits}>{t('new.server.limits')}</p>
      )}
    </div>
  );
}

/**
 * The start's window: the three steps — the key, its approval in the wallet, the signed grid — each skipped when it is not
 * needed, one orange button to begin; each step said while the wallet or the server answers. A refusal says why and
 * offers a try again from where it ended; done, the bot runs on RXN's server and the Bots page shows it.
 */
export function StartDialog({ grid, dca, mm, days, bot, read, onClose }: { grid?: ServerGridTerms; dca?: ServerDcaTerms; mm?: ServerMmTerms; days: number; bot: string | null; read: ServerRead | null; onClose: () => void }) {
  /* A grid, a DCA or a market maker: the same steps, the same key — its own words. */
  const terms = dca ?? mm ?? grid!;
  const t = useT('grid');
  const f = useFormat();
  const href = useHref();
  const say = useSaid();
  const ref = useRef<HTMLDialogElement>(null);
  const [steps, setSteps] = useState<Steps<StartStep>>(() => startSteps(read?.key ?? null, Date.now(), bot ? 'change' : 'start'));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const done = stepsDone(steps, START_STEPS);
  const go = async () => {
    const hands = serverHands.current;
    if (!hands) return setSaid({ code: 'WALLET', words: null });
    setBusy(true);
    setSaid(null);
    setSteps((was) => retrySteps(was));
    const out = await hands.start({ ...(dca ? { dca } : mm ? { mm } : { grid }), days, ...(bot ? { bot } : {}), read, onStep: (step, state) => setSteps((was) => (state === 'todo' || state === 'skip' ? was : stepTo(was, step, state))) });
    setBusy(false);
    if (!out.ok) setSaid(out.said);
    else setSteps((was) => finishSteps(was));
    void rereadServer();
  };
  const note = (step: StartStep, state: StepState): string | null => {
    if (state === 'skip') return t('new.server.steps.skip');
    if (state === 'doing') return step === 'approve' ? t('new.server.steps.approving') : t('new.server.steps.doing');
    if (state === 'done') return t('new.server.steps.done');
    if (state === 'failed') return t('new.server.steps.failed');
    return step === 'key' ? t('new.server.steps.keyNote') : step === 'approve' ? t('new.server.steps.approveNote', { days: String(days) }) : null;
  };
  const label = (step: StartStep) => (step === 'start' && bot ? t('new.server.steps.change') : t(`new.server.steps.${step}`));
  return (
    <dialog
      ref={ref}
      className={d.dialog}
      aria-labelledby="grid-247-title"
      data-server-steps=""
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className={d.dlgBox}>
        <div className={d.dlgHead}>
          <h2 id="grid-247-title" className={d.dlgTitle}>
            {bot ? t('new.server.steps.editTitle') : t('new.server.steps.title')}
          </h2>
          <button type="button" className={d.dlgX} aria-label={t('new.server.steps.close')} disabled={busy} onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
        <p className={d.dlgLead}>{t('new.server.steps.lead', { coin: terms.coin, leverage: String('leverage' in terms ? terms.leverage : 1), loss: f.usd(terms.maxLossUsd, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</p>
        <StepList order={START_STEPS} steps={steps} label={label} note={note} />
        {said && (
          <p className={d.dlgSaid} role="alert">
            {say(said)}
          </p>
        )}
        {done && (
          <p className={x.done} role="status">
            {t('new.server.steps.running')}
          </p>
        )}
        <div className={d.dlgActs}>
          <button type="button" className={d.cancel} disabled={busy} onClick={() => ref.current?.close()}>
            {t('new.server.steps.close')}
          </button>
          {done ? (
            <a className={x.go} href={href(BOTS_PAGE_PATH)}>
              {t('new.server.steps.toBots')}
            </a>
          ) : (
            <button type="button" className={x.go} disabled={busy} onClick={() => void go()} data-going={busy ? '' : undefined}>
              {busy ? t('new.server.steps.doing') : said ? t('new.server.steps.retry') : bot ? t('new.server.steps.goChange') : t('new.server.steps.go')}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
