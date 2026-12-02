'use client';

import { useEffect } from 'react';
import { coinFromQuery } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { alertPrice, priceNote, priceReached } from '@/lib/pwa/notes';
import { notify, permissionNow, useAlerts } from '@/lib/pwa/notify';

/**
 * RXN as an app on the terminal:
 * - the price alerts set on this device, watched while the terminal is open: each one, once its market reaches the
 *   level, is said — and goes once it was said (an alert says once). With notifications off or blocked nothing is
 *   watched, so no alert goes unsaid;
 * - a tap on a notification, told by the service worker: its market opens here, in place — the desk, the ticket and
 *   the account stay as they were.
 */
export function TerminalPwa() {
  useEffect(() => {
    const saying = new Set<string>();
    const check = () => {
      const { prices, on } = useAlerts.getState();
      if (!on || permissionNow() !== 'granted') return;
      const market = useMarket.getState();
      for (const alert of prices) {
        const price = alertPrice(market, alert.coin);
        if (price === null || !priceReached(alert, price) || saying.has(alert.id)) continue;
        saying.add(alert.id);
        void notify(priceNote({ id: alert.id, coin: alert.coin, op: alert.op, level: alert.level, price }))
          .then((said) => said && useAlerts.getState().removePrice(alert.id))
          .finally(() => saying.delete(alert.id));
      }
    };
    check();
    const offMarket = useMarket.subscribe((now, before) => (now.mids !== before.mids || now.ctx !== before.ctx) && check());
    const offAlerts = useAlerts.subscribe((now, before) => (now.prices !== before.prices || now.on !== before.on) && check());
    return () => {
      offMarket();
      offAlerts();
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const opened = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; path?: unknown } | null;
      if (data?.type !== 'rxn:open' || typeof data.path !== 'string' || !data.path.startsWith('/') || data.path.startsWith('//')) return;
      const wanted = new URL(data.path, location.origin).searchParams.get('market');
      const coin = wanted ? coinFromQuery(wanted, null) : null;
      // The terminal takes the market as from a link: a market the venue does not list goes back to the first one.
      if (coin) useMarket.getState().select(coin);
    };
    navigator.serviceWorker.addEventListener('message', opened);
    return () => navigator.serviceWorker.removeEventListener('message', opened);
  }, []);

  return null;
}
