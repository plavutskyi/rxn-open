'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { splitLocale } from '@/i18n/config';
import { keptBots } from '@/lib/bar/count';
import { keptView, VIEW_KEY, viewFor } from '@/lib/bar/desk';
import { GROUP_MORE_LIT, itemIsHere, moreLitOfGroups } from '@/lib/bar/groups';
import { BAR_CSS, barParts, MORE_LIT, moreLitOf } from '@/lib/bar/html';
import { placeOf, ROUTES, TRADE_PLACES, type Place } from '@/lib/bar/nav';
import dynamic from 'next/dynamic';
import { CUP_BAR, NOTIFY } from '@/lib/network';
import { TERMINAL } from '@/lib/places';
import { usePractice } from '@/lib/practice/store';
import { BAR_SCRIPT } from '@/lib/bar/script';
import { useConnectWord } from '../ConnectWallet';
import { RulesDoor } from '../trading/door';
import { SeasonFigures } from './Figures';
import { useBarRoom } from './room';
import { WalletChip } from './WalletChip';
import { AccountMenu, WalletMenu } from './WalletMenu';

/** The Community Cup's button, built in only where the deployment has the cup. */
const CupChip = CUP_BAR ? dynamic(() => import('../cup/CupChip'), { ssr: false }) : null;

/** The bar by sections: its own More lights, and the account's menu beside whichever wallet the page has. */
const GROUPED = ROUTES.groups === true;

/**
 * The place a page of the bar by sections stands under where it names none: its address's (`placeOf`) — the sections'
 * own pages (Earn, Elysium, the Rewards page) hand the bar no place. Read in the browser, after the server's markup.
 */
const placeHere = (): Place | null => {
  const { path } = splitLocale(location.pathname);
  return placeOf(path, location.search);
};

const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * RXN's one bar on a Next page: the markup of `lib/bar/html.ts` as it is — the same string the pages the server
 * writes carry — in the page's language, with its slots filled live: the wallet (the terminal's own, or the person's
 * address once known), the Live / Demo switch on the terminal, and the person's points, place and referrals at the top of
 * the phone's Me. The markup is written once; a new place (the terminal's sections) only moves the lit link — the lit
 * tab of a phone's five, each lit on every place it holds (`data-holds`), and More's light (`moreLitOf`) — so the slots and an open menu stay. The script that opens the menus and flips the switches is the page's (`BarScript.tsx`).
 * Where the row is too narrow for all it holds, the wallet's button steps down (`./room.ts`); the mark and the gear stay.
 */
export function Bar({ here, wallet, practice, money, back }: { here: Place | null; wallet?: ReactNode; practice?: ReactNode; money?: ReactNode; back?: string }) {
  const t = useT('chrome');
  // The phone's own words for its tabs: Predict, Bots, Me.
  const phone = useT('phone');
  const locale = useLocale();
  // Connect says what every page's wallet button says: the wallet's own words in a build that trades.
  const connectWord = useConnectWord();
  // The markup's objects made once: React writes `innerHTML` again whenever the object is a new one, which would close an
  // open menu on every render of the page around the bar (the terminal's, many times a second).
  const [html] = useState(() => {
    const tabs = { predict: phone('tabs.predict'), bots: phone('tabs.bots'), me: phone('tabs.me'), account: phone('tabs.account') };
    const parts = barParts({ here, t, tabs, locale, connectWord, back, notify: NOTIFY });
    return {
      start: { __html: parts.start },
      deposit: { __html: parts.deposit },
      lang: parts.lang,
      connect: parts.connect,
      account: parts.account,
      walletRows: parts.walletRows,
      end: { __html: parts.end },
      tabs: { __html: parts.tabs },
      head: { __html: parts.head },
      rows: { __html: parts.rows },
    };
  });

  const row = useRef<HTMLDivElement>(null);
  useBarRoom(row);

  useIsoLayout(() => {
    // The bar by sections lights the place of a page that names none by its address.
    const place = here ?? (GROUPED ? placeHere() : null);
    for (const link of document.querySelectorAll<HTMLElement>('.rb [data-place], .rb-tabs [data-place], .rb-sheet [data-place]')) {
      if (link.dataset.place === place) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    // A tab — and the desk's Bots — lit under a place it holds but does not open: Bots on the agents' pages, Me on the portfolio.
    for (const tab of document.querySelectorAll<HTMLElement>('.rb [data-holds], .rb-tabs [data-holds]')) {
      tab.classList.toggle('rb-lit', place !== null && tab.dataset.place !== place && (tab.dataset.holds ?? '').split(' ').includes(place));
    }
    // More, lit for the place it holds or the link folded into it: written once with the markup, so said again here —
    // the terminal's Predictions folds into More on a narrow desk, and switching to it in place lights More as opening it does.
    if (GROUPED) {
      // The bar by sections: More's own light and its fold tiers.
      const lit = moreLitOfGroups(place);
      for (const more of document.querySelectorAll<HTMLElement>('.rb .rb-more > summary')) {
        for (const name of GROUP_MORE_LIT) more.classList.toggle(name, name === lit);
      }
      // A section's item is «you are here» on its own page only: off the terminal, the items that lead to this very
      // address where there are such — on /agents/arena Top agents, not My agents; on /elysium?tab=swap Swap — else
      // the item of the page's place, as before. On the terminal its section decides: its address stays /trade.
      if (place !== null && !TRADE_PLACES.includes(place)) {
        const { path } = splitLocale(location.pathname);
        const items = [...document.querySelectorAll<HTMLAnchorElement>('.rb a.rb-di[href]')];
        const exact = items.filter((item) => {
          const to = new URL(item.href, location.href);
          return to.origin === location.origin && itemIsHere(splitLocale(to.pathname).path, to.search, to.hash, path, location.search);
        });
        if (exact.length > 0) {
          for (const item of items) {
            if (exact.includes(item)) item.setAttribute('aria-current', 'page');
            else item.removeAttribute('aria-current');
          }
        }
      }
      return;
    }
    const lit = moreLitOf(here);
    for (const more of document.querySelectorAll<HTMLElement>('.rb .rb-more > summary')) {
      for (const name of MORE_LIT) more.classList.toggle(name, name === lit);
    }
  }, [here]);

  // The terminal's desks by their address (Perpetuals and the Scalp desk in the Trade menu): the desk opens on
  // the view this device keeps, so the view is kept before the desk reads it — a layout effect runs before any page's
  // own — and the address is left clean. Only in the bar by sections: without it no address asks for a view.
  useIsoLayout(() => {
    if (!GROUPED) return;
    const url = new URL(location.href);
    const asked = url.searchParams.get('view');
    if (asked === null || !url.pathname.replace(/\/+$/, '').endsWith(TERMINAL)) return;
    const view = viewFor(asked, keptView());
    if (view !== null) {
      try {
        localStorage.setItem(VIEW_KEY, view);
      } catch {
        /* private mode: the desk opens on its first view */
      }
    }
    url.searchParams.delete('view');
    history.replaceState(history.state, '', url);
  }, []);

  // «My bots» counts the Demo bots this browser runs, and only while Demo is on: a live bot is counted on its own page.
  // Read when the page comes, when Demo turns on or off, and each time the Bots menu opens.
  useEffect(() => {
    if (!GROUPED) return;
    const paint = () => {
      let n = 0;
      if (usePractice.getState().on) {
        try {
          n = keptBots((key) => localStorage.getItem(key));
        } catch {
          /* no storage: no count */
        }
      }
      for (const badge of document.querySelectorAll<HTMLElement>('.rb [data-count="bots"]')) {
        badge.textContent = n > 0 ? String(n) : '';
        badge.hidden = n === 0;
      }
    };
    const toggle = (event: Event) => {
      if ((event.target as Element | null)?.matches?.('details[data-menu="bots"][open]')) paint();
    };
    paint();
    const demo = usePractice.subscribe((now, before) => {
      if (now.on !== before.on) paint();
    });
    document.addEventListener('toggle', toggle, true);
    window.addEventListener('storage', paint);
    return () => {
      demo();
      document.removeEventListener('toggle', toggle, true);
      window.removeEventListener('storage', paint);
    };
  }, []);

  // A page drawn in the browser (the 404 under its boundary) never ran the script the server wrote: it is put in here,
  // the same text, which every page's policy names by its hash.
  useEffect(() => {
    if ((window as { __rxnBar?: number }).__rxnBar) return;
    const script = document.createElement('script');
    script.textContent = BAR_SCRIPT;
    document.body.appendChild(script);
  }, []);

  return (
    <>
      <style>{BAR_CSS}</style>
      <header className="rb" data-rb="" data-lang={html.lang ?? undefined}>
        <div className="rb-in" ref={row}>
          <div style={{ display: 'contents' }} dangerouslySetInnerHTML={html.start} />
          <div className="rb-end">
            {CupChip && <CupChip />}
            {practice}
            {/* Deposit: the bar's one orange action, by sections, in a build that trades. */}
            {GROUPED && <div style={{ display: 'contents' }} dangerouslySetInnerHTML={html.deposit} />}
            {GROUPED ? (
              // The bar by sections: the account's menu beside whichever wallet the page has.
              wallet ? (
                <>
                  {wallet}
                  <AccountMenu markup={html.account} />
                </>
              ) : ROUTES.trading ? (
                <WalletMenu connect={html.connect} account={html.account} rows={html.walletRows} />
              ) : (
                <>
                  <WalletChip connect={html.connect} />
                  <AccountMenu markup={html.account} />
                </>
              )
            ) : (
              (wallet ?? <WalletChip connect={html.connect} />)
            )}
            <div style={{ display: 'contents' }} dangerouslySetInnerHTML={html.end} />
          </div>
        </div>
      </header>
      <div style={{ display: 'contents' }} dangerouslySetInnerHTML={html.tabs} />
      {/* Me's sheet (the script opens it by its `hidden`): the account's money where the page gives it (the phone's
          terminal, its value, Deposit and Withdraw), the account's row, the person's figures live, the rows as the markup has them. */}
      <div className="rb-sheet" id="rb-sheet" data-sheet-panel="" hidden>
        <div className="rb-sheet-in">
          {money}
          <div style={{ display: 'contents' }} dangerouslySetInnerHTML={html.head} />
          <div className="rb-me">
            <SeasonFigures here={here} />
            {/* «My rules»: a tile beside the person's own figures, through the trading door, only with `RXN_PLAN`. */}
            {RulesDoor && <RulesDoor at="me" />}
          </div>
          <div style={{ display: 'contents' }} dangerouslySetInnerHTML={html.rows} />
        </div>
      </div>
    </>
  );
}
