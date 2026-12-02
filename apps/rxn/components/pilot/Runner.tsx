'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { deskWire, stopLeftWords, useDesk } from '@/lib/pilot/desk-state';
import { usePilot } from '@/lib/pilot/store';
import { useShadow } from '@/lib/pilot/shadow-store';
import { useTrading } from '@/lib/trading/store';
import { handCopiesToBotsPage, handRunsToBotsPage } from './bots-page';
import r from './runner.module.css';

/**
 * The autopilot's executor wherever the trading code runs — the terminal too: the desktop app opens rxn.gg/trade,
 * and the bots must keep running there, not only on rxn.gg/autopilot. It follows the connected account (`lib/pilot/store.ts`
 * claims its runs when no other tab or window holds them) and, while a bot runs, keeps a small «Autopilot · Stop all» in
 * the corner of every page of the trading code. Mounted only in a build with `RXN_PILOT` or `RXN_SHADOW`
 * (`components/trading/Root.tsx`); the shadows' executor (`lib/pilot/shadow-store.ts`) follows the account here too.
 *
 * With the terminal closed, only in a build with `RXN_BOTS_AWAY` beside `RXN_PILOT`: the page is wired to the RXN
 * app with the tray once for the whole document (`lib/pilot/desktop-wire.ts`, loaded by `deskWire` as this module loads,
 * wires itself — this component only gives it the tray's words in the page's language), the corner's «Stop all» stops the
 * grids, the chases and RXN's TWAPs too and says what it could not stop, and the copies («Follow») run from here —
 * wherever the autopilot drives, not only on rxn.gg/autopilot — in a build that names `RXN_FOLLOW` too; their store is
 * loaded only there. Without the flag the wire is not in the bundle, and the corner is as before.
 */
export default function PilotRunner() {
  const t = useT('pilot');
  const tw = useT('botsWhere');
  const owner = useTrading((st) => st.owner);
  const live = usePilot((st) => st.runs.filter((x) => x.status === 'running' || x.status === 'paused').length);
  const stopping = usePilot((st) => st.stopping);
  const own = useDesk((st) => st.stopping);
  const left = useDesk((st) => st.left);
  useEffect(() => usePilot.getState().follow(owner), [owner]);
  /* The bots' pages show the runs and stop them through this executor (`bots-page.ts`). */
  useEffect(() => handRunsToBotsPage(), []);
  /* The shadows run here too, on paper: the desktop app keeps them while it is open on any page. */
  useEffect(() => useShadow.getState().follow(owner), [owner]);
  useEffect(() => {
    void deskWire?.then((wire) => wire.setTrayWords((bots) => wire.trayWords((key, vars) => tw(key as never, vars as never), bots)));
  }, [tw]);
  useEffect(() => {
    let gone = false;
    if (process.env.NEXT_PUBLIC_RXN_BOTS_AWAY === 'on' && process.env.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process.env.NEXT_PUBLIC_RXN_PILOT === 'on' && deskWire) {
      void Promise.all([import('@/lib/pilot/follow-store'), deskWire]).then(([{ useFollow }, wire]) => {
        if (gone) return;
        useFollow.getState().follow(owner);
        handCopiesToBotsPage(useFollow);
        /* Followed for the whole document: this component may go with the trading screen, the copies run on. */
        wire.setCopies({ read: () => useFollow.getState().runs, subscribe: (listener) => useFollow.subscribe(listener) });
      });
    }
    return () => {
      gone = true;
    };
  }, [owner]);
  const stopAll = () => void (deskWire ? deskWire.then((wire) => wire.stopEverything(false, 'button')) : usePilot.getState().stopAll(false));
  /* What the last «Stop all» could not stop, said here too — the tray's included: the bots it names may still run. */
  const leftLine = left ? stopLeftWords(left, (key, vars) => tw(key as never, vars as never)) : null;
  if ((live === 0 && !leftLine) || (typeof window !== 'undefined' && window.location.pathname.endsWith('/autopilot'))) return null;
  return (
    <div className={r.chip} role="region" aria-label={t('title')} data-testid="pilot-chip">
      <a href="/autopilot" className={r.name}>
        {live > 0 ? `${t('title')} · ${live}` : t('title')}
      </a>
      <button type="button" className={r.stop} disabled={stopping || own} onClick={stopAll}>
        {stopping || own ? t('stopping') : t('stopAll')}
      </button>
      {leftLine && (
        <p className={r.left} role="alert" data-testid="pilot-chip-left">
          {leftLine}
        </p>
      )}
    </div>
  );
}
