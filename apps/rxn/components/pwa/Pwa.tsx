'use client';

import { useEffect } from 'react';
import { NOTIFY } from '@/lib/network';
import { startInstall } from '@/lib/pwa/install';
import { startAlerts } from '@/lib/pwa/notify';
import { startRoutes } from '@/lib/pwa/routes';
import { NotifyDoor } from './notify-door';

/**
 * RXN as an app, started once on every page: the service worker (`public/sw.js`) registered in a production
 * build, the browser's offer to install kept for the account menu, this device's notifications read — and, where the
 * build has it, the notifications screen's choices and its way in. A tap on a notification is the terminal's
 * (`TerminalPwa`).
 */
export function Pwa() {
  useEffect(() => startInstall(), []);
  // The notifications screen's choices are read before the alerts start: their first word to push names them.
  useEffect(() => (NOTIFY ? startRoutes() : undefined), []);
  useEffect(() => startAlerts(), []);
  useEffect(() => {
    // The dev server rebuilds its files on every change: a worker there would keep yesterday's.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => undefined);
    // After the page's own first load, so the worker's install never competes with the terminal for the line.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
  return NotifyDoor ? <NotifyDoor /> : null;
}
