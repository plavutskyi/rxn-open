'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { heldAfterEnd, heldByRun, lossUsed, pilotUsage, runResult, type CloseRefusal } from '@/engine/pilot';
import type { DcaParams } from '@/engine/bots/dca';
import { deskWire, stopLeftWords, useDesk } from '@/lib/pilot/desk-state';
import { usePilot } from '@/lib/pilot/store';
import type { PilotRun } from '@/lib/pilot/runner';
import { useMarket } from '@/lib/market/store';
import { BOTS_AWAY, PILOT, SHADOW } from '@/lib/network';
import { useShadow } from '@/lib/pilot/shadow-store';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { money } from '../grid/GridPanel';
import s from '../account/page.module.css';
import p from './pilot.module.css';
import { GoLive } from './GoLive';
import { Launch } from './Launch';
import { Journal, LastRefusal, Stats } from './parts';
import { ShadowSection } from './Shadow';
import { whereHere } from '../trading/BotWhere';

/**
 * «Follow»: the copies' cards — and with them the copies' store, which hands the autopilot's signer the copies'
 * gate (`lib/pilot/follow-store.ts`, `setCopyHooks`) — are a chunk loaded only in a build that names `RXN_FOLLOW` beside
 * `RXN_PILOT`. Without the flag nothing of «Follow» is loaded here and the autopilot signs as it did before.
 */
const FollowRuns = process.env.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process.env.NEXT_PUBLIC_RXN_PILOT === 'on' ? dynamic(() => import('./FollowRuns'), { ssr: false }) : null;

/**
 * rxn.gg/autopilot, behind its own flag (`RXN_PILOT`) and the trading door: who runs the bots, one red «Stop all»
 * for every bot of the account — from Hyperliquid's list of orders, so it works on any device with an RXN key — the bots
 * with their result after every fee and funding, the loss limit used, their journal and «Stop», and the five steps that
 * start one. A position «Stop all and close» could not close is said in red, by its market and Hyperliquid's own reason,
 * with the way on; a stopped bot that still holds its position says so on its card, its way to the stop still counted.
 * Figures, plates and chips rather than sentences: a card is a result, a meter and four
 * small figures; its journal reads as what happened, the executor's own record one press deeper (`parts.tsx`); what is
 * rarely needed — the bots of another computer — waits behind its own question. With shadow (`RXN_SHADOW`): the bots in shadow — live prices, paper fills, «Simulation, not results»
 * — and «Go live» with the same mandate; without `RXN_PILOT` the page is shadow alone, and nothing of it trades.
 */
export default function Pilot() {
  const t = useT('pilot');
  const ts = useT('shadow');
  const tw = useT('botsWhere');
  const href = useHref();
  const owner = useTrading((st) => st.owner);
  const agent = useTrading((st) => st.agent);
  const runs = usePilot((st) => st.runs);
  const driving = usePilot((st) => st.driving);
  const host = usePilot((st) => st.host);
  const stopping = usePilot((st) => st.stopping);
  const lastStop = usePilot((st) => st.lastStop);
  const replacing = usePilot((st) => st.replacing);
  const lastKey = usePilot((st) => st.lastKey);
  const wallet = useWallet((st) => st.wallet);
  /* No bot runs here: the bots of another computer stop when the RXN key is replaced by the wallet. */
  const runsHere = runs.some((r) => r.status !== 'stopped') && driving;
  const shadows = useShadow((st) => st.shadows);
  const [going, setGoing] = useState<string | null>(null);
  const goingTo = shadows.find((v) => v.run.runId === going) ?? null;
  useEffect(() => usePilot.getState().follow(owner), [owner]);
  useEffect(() => useShadow.getState().follow(owner), [owner]);
  const ready = Boolean(owner && agent);
  /* «Stop all» from the press: the grids and the chases stopping before the autopilot's own sweep — the buttons wait for it too. */
  const own = useDesk((st) => st.stopping);
  const busy = stopping || own;
  /* What that «Stop all» could not stop — a grid or a chase still running, a TWAP not cancelled: said here, not only in the journal. */
  const left = useDesk((st) => st.left);
  const leftMarkets = useMemo(() => [...new Set([...(left?.grids ?? []), ...(left?.chases ?? [])])], [left]);
  /* With the bots with the terminal closed (`RXN_BOTS_AWAY`), one «Stop all» for every bot of this page, and RXN's TWAPs — the wire loaded only in that build; without it, the autopilot's own, as before. */
  const stopAll = (close: boolean) => void (deskWire ? deskWire.then((wire) => wire.stopEverything(close, 'button')) : usePilot.getState().stopAll(close));
  /* In the app, one line says where the bots run: the first desk's window closed too, with the tray; a tab says DCA and Trend run in the app. Read in the browser: the server cannot know where the page is. */
  const [where, setWhere] = useState<ReturnType<typeof whereHere> | null>(null);
  useEffect(() => setWhere(BOTS_AWAY ? whereHere(driving) : null), [driving, host]);
  const here = !owner ? t('noWallet') : !agent ? t('refused', { code: 'KEY' }) : host === 'desktop' && where ? tw(where) : !driving ? t('elsewhere') : host === 'desktop' ? t('hereDesktop') : t('hereTab');
  const sorted = useMemo(() => [...runs].sort((a, b) => Number(a.status === 'stopped') - Number(b.status === 'stopped') || b.startedAt - a.startedAt), [runs]);
  /* What «…and close» could not close, one line a reason: the markets it names are still open on Hyperliquid. */
  const unclosed = useMemo(() => {
    const by = new Map<CloseRefusal, string[]>();
    for (const u of lastStop?.unclosed ?? []) by.set(u.why, [...(by.get(u.why) ?? []), u.coin]);
    return [...by];
  }, [lastStop]);

  return (
    <div className={p.wrap}>
      {PILOT && (
        <section className={`${s.card} ${p.bar}`} aria-label={t('stopAll')}>
          <p className={p.here} data-testid="pilot-here">
            <span className={`${p.dot} ${ready && driving ? p.on : ''}`} aria-hidden />
            {here}
          </p>
          {/* «Stop all» once there is something it could stop: without a wallet and its key the line above is the whole bar. */}
          {ready && (
            <>
              <div className={p.stopRow}>
                <button type="button" className={p.stopAll} disabled={!ready || busy} onClick={() => stopAll(false)} data-testid="pilot-stop-all">
                  {busy ? t('stopping') : t('stopAll')}
                </button>
                <button type="button" className={p.closeAll} disabled={!ready || busy} onClick={() => stopAll(true)} data-testid="pilot-stop-close">
                  {t('stopAllClose')}
                </button>
              </div>
              {/* «Stop all» in one line, in sight; what it stops exactly — on Hyperliquid, the TWAPs of the app, the
                  positions' stops until they are closed, the shadows that go on — one press deeper, said whole. */}
              <p className={p.barNote} data-testid="pilot-stop-all-line">
                {SHADOW ? tw('stopAllLineShadow') : tw('stopAllLine')}
              </p>
              <details className={p.barMore} data-testid="pilot-stop-all-more">
                <summary>{tw('details')}</summary>
                <p className={p.barNote} data-testid="pilot-stop-all-note">
                  {BOTS_AWAY ? (SHADOW ? tw('stopAllNoteShadow') : tw('stopAllNote')) : SHADOW ? ts('stopAllNote') : t('stopAllNote')}
                </p>
              </details>
            </>
          )}
          {lastStop && (lastStop.ok ? !left : true) && (
            <p className={`${p.said} ${lastStop.ok ? '' : s.down}`} role="status">
              {/* A copy's close left on the book is said: «nothing of the bots is left» would not be true. */}
              {!lastStop.ok
                ? t('stopFailed')
                : (lastStop.books ?? 0) > 0
                  ? t('stopDoneBook', { cancelled: lastStop.cancelled, kept: lastStop.kept, closed: lastStop.closed, books: lastStop.books ?? 0 })
                  : t('stopDone', { cancelled: lastStop.cancelled, kept: lastStop.kept, closed: lastStop.closed })}
            </p>
          )}
          {left && (
            <div className={p.alert} role="alert" data-testid="pilot-stop-left">
              <p className={p.alertText}>
                <b>{stopLeftWords(left, (key, vars) => tw(key as never, vars as never))}</b>
              </p>
              <div className={p.alertActions}>
                <button type="button" className={p.alertGo} disabled={!ready || busy} onClick={() => stopAll(false)} data-testid="pilot-stop-left-retry">
                  {t('stopRetry')}
                </button>
                {leftMarkets.map((coin) => (
                  <a key={coin} className={p.alertLink} href={href(`/trade?market=${encodeURIComponent(coin)}`)}>
                    {t('stopUnclosedOpen', { coin: coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin })}
                  </a>
                ))}
              </div>
            </div>
          )}
          {unclosed.map(([why, coins]) => (
            <div key={why} className={p.alert} role="alert" data-testid="pilot-stop-unclosed">
              <p className={p.alertText}>
                <b>{t('stopUnclosed', { coins: coins.join(', ') })}</b>
                <span>{t('stopUnclosedWhy', { why })}</span>
              </p>
              <div className={p.alertActions}>
                <button type="button" className={p.alertGo} disabled={!ready || busy} onClick={() => stopAll(true)} data-testid="pilot-stop-retry">
                  {t('stopRetry')}
                </button>
                {coins.map((coin) => (
                  <a key={coin} className={p.alertLink} href={href(`/trade?market=${encodeURIComponent(coin)}`)}>
                    {t('stopUnclosedOpen', { coin })}
                  </a>
                ))}
              </div>
            </div>
          ))}
          {owner && !runsHere && (
            /* Rarely needed, so behind its own question: the page stays one button and one line. Open once the key was replaced, to say how it went. */
            <details className={p.other} data-testid="pilot-other-devices" open={lastKey !== null || undefined}>
              <summary>{t('otherDevices')}</summary>
              <div className={p.otherBody}>
                <p className={p.barNote}>{t('replaceKeyNote')}</p>
                <button type="button" className={p.closeAll} disabled={!wallet || replacing} onClick={() => wallet && void usePilot.getState().replaceKey(wallet.provider)} data-testid="pilot-replace-key">
                  {t('replaceKey')}
                </button>
                {lastKey && (
                  <p className={`${p.said} ${lastKey.ok ? '' : s.down}`} role="status">
                    {lastKey.ok ? t('keyDone') : t('keyFailed')}
                  </p>
                )}
              </div>
            </details>
          )}
        </section>
      )}

      {PILOT && (
        <section aria-labelledby="pilot-runs">
          <h2 id="pilot-runs" className={p.h2}>
            {t('runs')}
          </h2>
          {sorted.length === 0 ? (
            <div className={`${s.card} ${p.empty}`} data-testid="pilot-empty">
              <p>{t('empty')}</p>
              <a className={`${s.ghost}`} href="/trade?practice=1">
                {t('emptyPractice')}
              </a>
            </div>
          ) : (
            <div className={p.runs}>
              {sorted.map((run) => (
                <RunCard key={run.runId} run={run} driving={driving} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* «Follow»: the copies run from here, where the autopilot drives — with `RXN_FOLLOW` and `RXN_PILOT`. */}
      {FollowRuns && <FollowRuns />}

      {SHADOW && <ShadowSection onGoLive={setGoing} />}
      {PILOT && goingTo && <GoLive key={goingTo.run.runId} shadow={goingTo} onClose={() => setGoing(null)} />}

      <section className={`${s.card} ${p.launch}`} aria-labelledby="pilot-launch">
        <h2 id="pilot-launch" className={p.h2}>
          {t('launch')}
        </h2>
        <Launch />
      </section>
    </div>
  );
}

function RunCard({ run, driving }: { run: PilotRun; driving: boolean }) {
  const t = useT('pilot');
  const tb = useT('bots');
  const f = useFormat();
  const mark = useMarket((st) => st.ctx[run.coin]?.markPx ?? null);
  /* What Hyperliquid holds on its market, as this page last read the account; undefined — not read here. */
  const venue = usePilot((st) => (st.holds ? (st.holds[run.coin] ?? 0) : undefined));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);
  /* What it holds by its own count: a DCA's coins at their cost, a trend's position at its entry — its stop, what bounds it. */
  const held = heldByRun({ dca: run.dca, stopLine: run.bot === 'dca' ? (run.params as DcaParams).stopLine : null, trend: run.trend });
  /* Ended: what it still holds is Hyperliquid's word, never more than its own count (`engine/pilot.ts`, `heldAfterEnd`) —
     a close the venue refused leaves the position, and its way to the stop still at risk. Settled — its market went flat
     and its last fills are counted (`runner.ts`, `endedMoney`): nothing, and its result is what it realised. */
  const stopped = run.status === 'stopped';
  const coins = stopped ? heldAfterEnd({ settled: Boolean(run.settledAt), own: held.coins, venue }) : held.coins;
  const { net } = runResult({ realised: run.realised, coins, entry: held.entry, mark });
  /* Its colour is the colour of the cents shown: a fifth of a cent of fees reads «$0.00», and is not red. */
  const shown = Math.round(net * 100);
  /* The loss limit used: what was lost, and what stands at risk now to the stops (`engine/pilot.ts`) — each said apart. */
  const usage = pilotUsage(run.mandate, { fills: run.fills, funding: run.funding, open: { coins, mark, stop: held.stop, resting: [], exitRate: 0 }, opens: run.opens, now });
  const loss = lossUsed(usage, run.mandate.maxLossUsd);
  const fundingNet = run.funding.reduce((sum, x) => sum + x.usdc, 0);
  return (
    <article className={`${s.card} ${p.run}`} data-testid="pilot-run">
      <div className={p.runHead}>
        <h3 className={p.runName}>
          {tb(run.bot)} · {run.coin}
        </h3>
        <span className={`${p.state} ${run.status === 'running' ? p.running : ''}`}>{t('state', { state: run.status })}</span>
      </div>
      {run.end && <p className={p.quiet}>{t('ended', { why: run.end })}</p>}
      {stopped && coins !== 0 && (
        <p className={p.chip} data-testid="pilot-still-open">
          {t('stillOpen', { side: coins > 0 ? 'long' : 'short', size: f.number(Math.abs(coins), { maximumFractionDigits: run.szDecimals }), coin: run.coin })}
        </p>
      )}
      <div>
        <p className={s.label}>{t('net')}</p>
        <p className={`${s.figure} ${shown < 0 ? s.down : shown > 0 ? s.up : ''}`} style={{ fontSize: 24 }} data-testid="pilot-net">
          {money(net, true)}
        </p>
      </div>
      <Stats loss={loss} limit={run.mandate.maxLossUsd} fees={run.fees} funding={fundingNet} />
      <LastRefusal run={run} />
      <Journal run={run} />
      <div className={p.runActions}>
        {run.status !== 'stopped' ? (
          <button type="button" className={s.ghost} onClick={() => void usePilot.getState().stop(run.runId)}>
            {t('stop')}
          </button>
        ) : (
          driving && (
            <button type="button" className={s.ghost} onClick={() => usePilot.getState().dismiss(run.runId)}>
              {t('dismiss')}
            </button>
          )
        )}
      </div>
    </article>
  );
}
