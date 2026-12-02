'use client';

import { useEffect, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { DcaParams } from '@/engine/bots/dca';
import { heldByRun, hostProblem, lossUsed, pilotUsage } from '@/engine/pilot';
import { SHADOW as SHADOW_RULES } from '@/engine/shadow';
import { PILOT } from '@/lib/network';
import { useShadow, type ShadowView } from '@/lib/pilot/shadow-store';
import { useMarket } from '@/lib/market/store';
import { money } from '../grid/GridPanel';
import { Info } from '../Info';
import s from '../account/page.module.css';
import p from './pilot.module.css';
import { Journal, Stats } from './parts';
import h from './shadow.module.css';

const DAY = 86_400_000;
/** Days to one decimal, as a count: the language's own plural forms read it — never «0 days» for time that was there. */
const daysOf = (ms: number) => Math.max(0.1, Math.round((ms / DAY) * 10) / 10);

/**
 * The shadows on rxn.gg/autopilot: each bot running on live prices with its orders filled on paper — its paper
 * result after every fee and funding under «Simulation, not results», the loss limit as its mandate counts it, its days
 * in shadow (time away it could not play back left out), its journal (the live run's own, marked), and «Go live» once
 * it ran its days — or its whole course — without a breach. Without the autopilot in the build (`RXN_PILOT`) there is
 * nothing to go live with: no «Go live», only why. A shadow that cannot go live says so, and why as it ended: stopped
 * short (by hand, its loss limit, a gap), a mandate its gaps left too short, a plan done with time missed in it — never
 * that it will. Time not counted is one line under its days; why it is not, under that line for the person to open. One whose time away is not brought to its paper book yet (the page just opened, its stream broken,
 * stopped meanwhile) says it is catching up: no «Go live» until it has. One that ended while the page was catching up,
 * holding something, says under its journal how many seconds before its end were not played back (`endCut`). A shadow in
 * a browser tab says once, by its badge, that it runs while the tab is open; «Go live» opens only where real money
 * runs — the desktop app — and a tab says where.
 */
export function ShadowSection({ onGoLive }: { onGoLive: (runId: string) => void }) {
  const t = useT('shadow');
  const shadows = useShadow((st) => st.shadows);
  const driving = useShadow((st) => st.driving);
  const sorted = [...shadows].sort((a, b) => Number(a.run.status === 'stopped') - Number(b.run.status === 'stopped') || b.run.startedAt - a.run.startedAt);
  /* With the autopilot on the page, its own «Your bots» already invites the first bot: no second empty box here. */
  if (PILOT && sorted.length === 0) return null;
  return (
    <section aria-labelledby="shadow-runs" data-testid="shadow-section">
      <div className={h.head}>
        <h2 id="shadow-runs" className={p.h2}>
          {t('runs')}
        </h2>
        <Info label={t('runs')} align="end">
          {t('runsNote')}
        </Info>
      </div>
      {sorted.length === 0 ? (
        <div className={`${s.card} ${p.empty} ${h.card}`} data-testid="shadow-empty">
          <p>{t('empty', { days: SHADOW_RULES.days })}</p>
        </div>
      ) : (
        <div className={p.runs}>
          {sorted.map((view) => (
            <ShadowCard key={view.run.runId} view={view} driving={driving} onGoLive={onGoLive} />
          ))}
        </div>
      )}
    </section>
  );
}

function ShadowCard({ view, driving, onGoLive }: { view: ShadowView; driving: boolean; onGoLive: (runId: string) => void }) {
  const t = useT('shadow');
  const tp = useT('pilot');
  const tb = useT('bots');
  const f = useFormat();
  const { run, gate, paper, breaches, awayMs } = view;
  const mark = useMarket((st) => st.ctx[run.coin]?.markPx ?? null);
  /* Where this page runs: real money only where live may run (`engine/pilot.ts`, `hostProblem`). */
  const here = useShadow((st) => st.host);
  const liveHere = PILOT && hostProblem(run.bot, here, [run.coin]) === null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);
  /* What its paper book holds; the stop that bounds it, by the run's own count — the loss limit as its mandate counts it. */
  const bound = heldByRun({ dca: run.dca, stopLine: run.bot === 'dca' ? (run.params as DcaParams).stopLine : null, trend: run.trend }).stop;
  const net = run.realised + paper.unrealised;
  const stopped = run.status === 'stopped';
  /* Stopped: nothing of it stands at risk now — what it held was closed on paper, or (over a gap) stands as it last stood. */
  const usage = pilotUsage(run.mandate, { fills: run.fills, funding: run.funding, open: { coins: stopped ? 0 : paper.coins, mark, stop: bound, resting: [], exitRate: 0 }, opens: run.opens, now });
  const loss = lossUsed(usage, run.mandate.maxLossUsd);
  const fundingNet = run.funding.reduce((sum, x) => sum + x.usdc, 0);
  const held = Math.min(gate.heldMs, gate.needMs);
  const share = gate.needMs > 0 ? held / gate.needMs : 0;
  const time = (ms: number) => f.date(ms, { hour: '2-digit', minute: '2-digit' });
  /* How it ended, in shadow's own words where live's would not be true of paper: a gap, a lost book, a DCA's last buy. */
  const endLine = [...run.marks, ...run.journal].reverse().find((l) => l.what === 'end');
  const lost = run.end === 'CLOSED' && endLine?.detail.paper === 'lost';
  /* Over a gap: away too long to catch up, or a shorter time whose candles could not be read whole — never «0.1 days». */
  const away = run.end === 'AWAY' ? (endLine?.detail.cause === 'candles' ? t('endedUncovered') : t('endedAway', { days: daysOf(Number(endLine?.detail.minutes ?? 0) * 60_000) })) : null;
  const ended = !run.end ? null : (away ?? (lost ? t('endedLost') : run.end === 'DONE' ? t('endedDone') : tp('ended', { why: run.end })));
  const course = run.end === 'DONE' && gate.whole ? 'plan' : gate.whole ? 'mandate' : 'days';
  /* Ended while the page was catching up, still holding something: the seconds before its end that no closed minute
     candle covers were not played back (`shadowAway`, `unplayedSec`) — said under its journal, with the number. */
  const cut = stopped ? Number([...run.journal].reverse().find((l) => l.what === 'away' && l.detail.unplayedSec != null)?.detail.unplayedSec ?? 0) : 0;
  return (
    <article className={`${s.card} ${p.run} ${h.card}`} data-testid="shadow-run">
      <div className={p.runHead}>
        <h3 className={p.runName}>
          {tb(run.bot)} · {run.coin}
        </h3>
        <span className={`${p.state} ${run.status === 'running' ? p.running : ''}`}>{tp('state', { state: run.status })}</span>
      </div>
      <div className={h.badges}>
        <span className={h.badge} data-testid="shadow-badge">
          {t('badge')}
        </span>
        {/* In a tab it runs while the tab is open: said once, beside its badge — closed, it opens nothing; its stops catch up on return. */}
        {run.host === 'tab' && !stopped && (
          <span className={h.tab} data-testid="shadow-tab-note">
            {t('tabNote')}
          </span>
        )}
      </div>
      {ended && (
        <p className={p.quiet} data-testid="shadow-ended">
          {ended}
        </p>
      )}
      <div>
        <p className={s.label}>{t('net')}</p>
        <p className={`${s.figure} ${net < 0 ? s.down : net > 0 ? s.up : ''}`} style={{ fontSize: 24 }} data-testid="shadow-net">
          {money(net, true)}
        </p>
      </div>
      <Stats loss={loss} limit={run.mandate.maxLossUsd} fees={run.fees} funding={fundingNet} />
      <div>
        <p className={s.label}>
          {t('progress')} · {t('days', { held: f.number(held / DAY, { maximumFractionDigits: 1 }), need: f.number(gate.needMs / DAY, { maximumFractionDigits: 1 }) })}
        </p>
        <div className={h.days} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={t('progress')}>
          <span style={{ width: `${Math.round(share * 100)}%` }} />
        </div>
        {/* One line on the card — how much was not counted; why is the person's to open: never a wall of text on a phone. */}
        {awayMs > 0 && (
          <details className={h.away} data-testid="shadow-away-note">
            <summary>{t('awayNote', { days: daysOf(awayMs) })}</summary>
            <p className={p.quiet}>{t('awayWhy')}</p>
          </details>
        )}
      </div>
      {gate.why === 'BREACH' ? (
        <p className={p.warn}>{t('breached', { n: breaches.length })}</p>
      ) : gate.ready ? (
        <p className={h.ready} data-testid="shadow-ready">
          {PILOT ? t('ready', { course }) : t('readyClosed', { course })}
        </p>
      ) : gate.why === 'PENDING' ? (
        /* Its time away not brought to its paper book yet — stopped meanwhile or not: no «Go live», whatever its days said before. */
        <p className={p.quiet} data-testid="shadow-catching-up">
          {t('catchingUp')}
        </p>
      ) : gate.why === 'SHORT' && (!stopped || run.end === 'EXPIRED') ? (
        /* Its gaps took days its mandate cannot give back — on, or run to its mandate's end: never «Go live opens after 7 days». */
        <p className={p.quiet} data-testid="shadow-short">
          {t('short', { need: daysOf(gate.needMs) })}
        </p>
      ) : run.end === 'DONE' && awayMs > 0 ? (
        /* Its plan done, with time missed in it: not its whole course, and under its days — not that its mandate was short. */
        <p className={p.quiet} data-testid="shadow-done-gap">
          {t('doneGap', { need: daysOf(gate.needMs) })}
        </p>
      ) : stopped ? (
        /* Over before its days — by hand, its loss limit, a gap, a lost book: it never goes live. */
        <p className={p.quiet} data-testid="shadow-ended-early">
          {t('endedEarly')}
        </p>
      ) : (
        <p className={p.quiet} data-testid="shadow-waiting">
          {t('waiting', { bot: run.bot, need: daysOf(gate.needMs) })}
        </p>
      )}
      {/* The last check that held an order back, in the page's language — the signer's own words stay in the journal. */}
      {run.lastRefusal && run.words && run.status !== 'stopped' && (
        <p className={p.quiet}>{t('refusedLast', { layer: String([...run.journal].reverse().find((l) => l.what === 'refused')?.detail.layer ?? ''), code: run.lastRefusal.code })}</p>
      )}
      <Journal run={run}>
        {cut > 0 && (
          <p className={p.quiet} data-testid="shadow-end-cut">
            {t('endCut', { seconds: cut })}
          </p>
        )}
      </Journal>
      <div className={p.runActions}>
        {/* «Go live» only where it can start: a build with the autopilot's own switch, in the desktop app. */}
        {gate.ready && liveHere && (
          <button type="button" className={s.go} onClick={() => onGoLive(run.runId)} data-testid="shadow-go-live">
            {t('goLive')}
          </button>
        )}
        {gate.ready && PILOT && !liveHere && (
          <p className={p.quiet} data-testid="shadow-live-desktop">
            {tp('liveDesktop')}
          </p>
        )}
        {run.status !== 'stopped' ? (
          <button type="button" className={s.ghost} disabled={!driving} onClick={() => useShadow.getState().stop(run.runId)}>
            {t('stop')}
          </button>
        ) : (
          driving && (
            <button type="button" className={s.ghost} onClick={() => useShadow.getState().dismiss(run.runId)}>
              {t('dismiss')}
            </button>
          )
        )}
      </div>
    </article>
  );
}
