'use client';

import { useEffect, useRef } from 'react';
import { leavesScalp } from '@/lib/bar/desk';
import { askStart } from '@/lib/bar/start';
import { askConnect } from '@/lib/connect';
import { NAV_GROUPS } from '@/lib/network';
import { PORTFOLIO_PATH } from '@/lib/places';
import { keptMe, useMe } from '@/lib/points/me';
import { useSection } from '@/lib/section';

/**
 * The deposit and withdrawal windows' own switches (`lib/deposit/store.ts`), in a build that trades only — the condition
 * written out in place, as the door's are, so a build that does not carries none of it; loaded on the first ask.
 */
const money = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? () => import('@/lib/deposit/store') : null;

/** How long a Deposit or Withdraw asked for waits for the wallet: the wallet coming back by itself, or one the person connects. */
const MONEY_WAITS_MS = 120_000;
/** How long the wallet this browser keeps has to come back by itself before the wallet's window is asked for. */
const KEPT_WAITS_MS = 4_000;

/**
 * The deposit or withdrawal window, once a wallet is connected (the bar's Deposit and the wallet's menu): at once
 * where one is; else when the wallet this browser keeps comes back, or — with none kept — once the person connects one,
 * whose window is asked for here. Gives back how to stop waiting.
 */
function openMoney(which: 'deposit' | 'withdraw'): () => void {
  const show = () => void money?.().then(({ useDeposit, useWithdraw }) => (which === 'deposit' ? useDeposit : useWithdraw).getState().show());
  if (useMe.getState().address) {
    show();
    return () => {};
  }
  // A wallet this browser keeps comes back by itself in a moment; one that does not is asked for, as none kept is at once
  // — for a deposit, the window says so.
  const ask = setTimeout(() => askConnect(which === 'deposit' ? 'deposit' : null), keptMe() ? KEPT_WAITS_MS : 0);
  const stop = useMe.subscribe((st) => {
    if (!st.address) return;
    done();
    show();
  });
  const timer = setTimeout(() => done(), MONEY_WAITS_MS);
  function done() {
    stop();
    clearTimeout(ask);
    clearTimeout(timer);
  }
  return done;
}

/**
 * `accountHere`: the account stays on this page now (practice's account lives in the terminal only). `markets`: the
 * page's own list of markets (the phone's sheet) in place of rxn.gg/markets.
 */
type Ways = Readonly<{ trade?: () => void; predictions?: () => void; bots?: () => void; markets?: () => void; account: () => void; accountHere?: () => boolean }>;

/**
 * The bar inside the terminal: its Trade and Bots switch the section in place — Predictions is a page of its own
 * now, its link goes there — and Portfolio — until it
 * has a page of its own — opens the account here (the positions block on a desk, the Account sheet on a phone). A link
 * opened with a modifier key or the middle button goes as a link. An address that asks for the account
 * (`/trade?sheet=account`, the bar's Portfolio on another page) opens it once and leaves the address clean.
 *
 * The bar by sections (`RXN_NAV_GROUPS`) adds, and only with it: Deposit and Withdraw open their windows in place
 * here, and from another page by the address (`?sheet=deposit`, `?sheet=withdraw`), once a wallet is connected; a bot's
 * start in the Bots menu (Grid, DCA) opens the Bots section with that start; Perpetuals leaves the Scalp desk by its
 * address (a new look at the desk), and is the section in place on any other view.
 */
export function useBarInTerminal(ways: Ways) {
  const now = useRef(ways);
  now.current = ways;

  useEffect(() => {
    let waiting: (() => void) | null = null;
    const money = (which: 'deposit' | 'withdraw') => {
      waiting?.();
      waiting = openMoney(which);
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      if (NAV_GROUPS) {
        // Deposit — the bar's own button — and Withdraw from the account's menu: the terminal's windows, in place.
        const sheet = target?.closest?.<HTMLAnchorElement>('.rb a[data-sheet-money]')?.dataset.sheetMoney;
        if (sheet === 'deposit' || sheet === 'withdraw') {
          event.preventDefault();
          money(sheet);
          target?.closest('details')?.removeAttribute('open');
          return;
        }
        // A bot's start (Grid, DCA): the Bots section, which opens it (`components/phone/bots/Bots.tsx`).
        const started = target?.closest?.<HTMLAnchorElement>('.rb a[data-start], .rb-sheet a[data-start]');
        if (started?.dataset.start) {
          event.preventDefault();
          askStart(started.dataset.start);
          useSection.getState().go('bots');
          now.current.bots?.();
          started.closest('details')?.removeAttribute('open');
          return;
        }
      }
      const link = target?.closest?.<HTMLAnchorElement>('.rb a[data-place], .rb-tabs a[data-place], .rb-sheet a[data-place]');
      const place = link?.dataset.place;
      // The bar by sections: My bots on the bots' own page leads there, and Perpetuals from the Scalp desk
      // opens the desk anew on its view (`components/bar/Bar.tsx`) — both as links.
      if (NAV_GROUPS && link && ((place === 'bots' && !inTerminal(link)) || (place === 'trade' && leavesScalp(link)))) return;
      if (place === 'trade') {
        event.preventDefault();
        useSection.getState().go('trade');
        now.current.trade?.();
      } else if (place === 'bots') {
        event.preventDefault();
        useSection.getState().go('bots');
        now.current.bots?.();
      } else if (place === 'markets' && now.current.markets) {
        event.preventDefault();
        now.current.markets();
      } else if (place === 'portfolio' && (PORTFOLIO_PATH === null || now.current.accountHere?.() === true)) {
        event.preventDefault();
        now.current.account();
      } else return;
      // A menu the link stood in closes behind it.
      link?.closest('details')?.removeAttribute('open');
    };
    document.addEventListener('click', click);

    const url = new URL(location.href);
    const sheet = url.searchParams.get('sheet');
    if (sheet === 'account') {
      url.searchParams.delete('sheet');
      history.replaceState(null, '', url);
      now.current.account();
    } else if (NAV_GROUPS && (sheet === 'deposit' || sheet === 'withdraw')) {
      // The bar's Deposit and the account's Withdraw on another page: the window opens here, once.
      url.searchParams.delete('sheet');
      history.replaceState(null, '', url);
      money(sheet);
    }
    return () => {
      document.removeEventListener('click', click);
      waiting?.();
    };
  }, []);
}

/** Whether a link of the bar leads into the terminal: `/trade` in any language, whatever it asks of it. */
function inTerminal(link: HTMLAnchorElement): boolean {
  try {
    return /^(?:\/[a-z]{2})?\/trade\/?$/.test(new URL(link.href, location.href).pathname);
  } catch {
    return false;
  }
}
