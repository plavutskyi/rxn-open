'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { appKeepsBots, botWhere, whereHostOf, type BotWhere } from '@/lib/bots-where';
import { BOTS_AWAY } from '@/lib/network';
import w from './bot-where.module.css';

/** Where this page runs bots, as the line says it: the first desk of the app with the tray keeps them running with its window closed — with the bots with the terminal closed on (`RXN_BOTS_AWAY`, beside the autopilot), whose executor tells the app so. */
export function whereHere(driving: boolean): BotWhere {
  return botWhere({ host: whereHostOf(window), driving, offScreen: BOTS_AWAY && appKeepsBots(window) });
}

/**
 * One line on a bot's page: where it runs now — «in the RXN app on this computer, also with its
 * window closed», «while this tab is open», «while this window is open» (an app without the tray), «in another tab or
 * window». Drawn by the browser: the server cannot know where the page is.
 */
export function BotWhereLine({ driving }: { driving: boolean }) {
  const t = useT('botsWhere');
  const [where, setWhere] = useState<BotWhere | null>(null);
  useEffect(() => setWhere(whereHere(driving)), [driving]);
  if (!where) return null;
  return (
    <p className={w.where} data-testid="bot-where" data-where={where}>
      <span className={`${w.dot} ${where === 'app' ? w.app : ''}`} aria-hidden />
      {t(where)}
    </p>
  );
}
