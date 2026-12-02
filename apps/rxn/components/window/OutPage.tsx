'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { BLOCKS, isBlock, isLadderId, ladderCoinOf, ladderId } from '@/lib/blocks';
import { startFeed } from '@/lib/market/feed';
import { marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { startMemory } from '@/lib/screener/feed';
import { startSpot } from '@/lib/spot/feed';
import { useSpotShown } from '@/lib/spot/store';
import { cameFromDesk, DETACH_CHANNEL, OUT_MARK, parseDetachUrl, parseMessage, type Message } from '@/lib/window/detach';
import { openWindow, standAlone, useWindows } from '@/lib/window/store';
import { blockSpec, ladderSpec } from '../blocks/specs';
import { OutWindow } from './OutWindow';
import s from './window.module.css';
import { TERMINAL_PATH } from '@/lib/route';

/** Whether this tab was opened by the desk (or already was its block); the desk's handle on this tab stays, this tab's on the desk goes. */
function fromDesk(): boolean {
  let openerOrigin: string | null = null;
  try {
    openerOrigin = window.opener && !window.opener.closed ? (window.opener as Window).location.origin : null;
  } catch {
    // Another site's window: its address cannot be read.
  }
  let marked = false;
  try {
    marked = sessionStorage.getItem(OUT_MARK) === '1';
  } catch {
    // No session storage: only the opener counts.
  }
  if (!cameFromDesk({ openerOrigin, origin: location.origin, marked })) return false;
  try {
    sessionStorage.setItem(OUT_MARK, '1');
  } catch {
    // Its own reload goes to the desk then.
  }
  try {
    window.opener = null;
  } catch {
    // Kept by the browser: nothing here reads it.
  }
  return true;
}

/**
 * One block of the desk on a page of its own (`/window?id=book&market=BTC`, or a pinned market's ladder window
 * `/window?id=book:BTC&market=BTC`): the way onto another monitor where the
 * browser has no Document Picture-in-Picture (Firefox, Safari). Only the block, reading the market itself, as on the
 * desk. It tells the desk it is here and when it closes, follows the desk when another market is picked, and closes
 * when the desk takes it back — over a `BroadcastChannel`. «Back to the desk» closes it; its contents come back where
 * they stood.
 */
export function OutPage() {
  // The address is read in the browser: the server's page is the same for every block.
  const [route, setRoute] = useState<{ id: string; market: string } | null | undefined>(undefined);

  useEffect(() => {
    standAlone();
    /* A pinned market's ladder goes out with its own market: its window's id names it. */
    const market = new URLSearchParams(location.search).get('market');
    const known = market ? [...BLOCKS, ladderId(market)] : [...BLOCKS];
    const parsed = fromDesk() ? parseDetachUrl(location.search, known) : null;
    setRoute(parsed && (isBlock(parsed.id) || isLadderId(parsed.id)) && parsed.params.market ? { id: parsed.id, market: parsed.params.market } : null);
  }, []);

  useEffect(() => {
    if (!route) return;
    useMarket.getState().select(route.market);
    const stopFeed = startFeed();
    // The screener's memory too, as on the desk: the Markets block reads its hours and listings here.
    const stopMemory = startMemory();
    // The spot beside the perp too: the book block's Spot tab, the alerts' signal.
    const stopSpot = startSpot();
    useSpotShown.getState().load();
    return () => {
      stopSpot();
      stopMemory();
      stopFeed();
    };
  }, [route]);

  if (route === undefined) return <main className={s.outPage} />;
  if (!route) return <Gone />;
  return <Alone id={route.id} market={route.market} />;
}

/** The block itself, filling the page; and the channel to the desk. */
function Alone({ id, market }: { id: string; market: string }) {
  const t = useT('pwa');
  const spec = useWindows((st) => st.specs[id]);
  const coin = useMarket((st) => st.coin);
  const leaving = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const held = useRef(false);
  const returnAsked = useRef(false);

  // The block opens through the same store as on the desk; its title follows the market.
  useEffect(() => {
    const ladder = ladderCoinOf(id);
    if (ladder) openWindow(ladderSpec(ladder));
    else if (isBlock(id)) openWindow(blockSpec(id, marketName(coin), coin));
  }, [id, coin]);

  const say = (message: Message) => {
    try {
      channel.current?.postMessage(message);
    } catch {
      // No desk to tell.
    }
  };

  /** Back to the desk: the desk takes the contents back; this page closes, or goes to the desk if it cannot. */
  const back = () => {
    if (!leaving.current) say({ t: 'gone', id, size: { width: window.innerWidth, height: window.innerHeight } });
    leaving.current = true;
    window.close();
    setTimeout(() => location.assign(TERMINAL_PATH), 250);
  };

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(DETACH_CHANNEL);
    channel.current = ch;
    const here = () => ch.postMessage({ t: 'here', id, params: { market: useMarket.getState().coin } });
    ch.onmessage = (event) => {
      const message = parseMessage(event.data);
      if (!message) return;
      if (message.t === 'hello') return here();
      if (message.id !== id) return;
      if (message.t === 'return') {
        if (held.current) returnAsked.current = true;
        else back();
      } else if (message.t === 'follow' && message.params.market) {
        useMarket.getState().select(message.params.market);
      }
    };
    here();
    const bye = () => {
      if (leaving.current) return;
      leaving.current = true;
      ch.postMessage({ t: 'gone', id, size: { width: window.innerWidth, height: window.innerHeight } });
    };
    window.addEventListener('pagehide', bye);
    return () => {
      window.removeEventListener('pagehide', bye);
      ch.close();
      channel.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `back` reads only refs and the id
  }, [id, market]);

  useEffect(() => {
    if (spec) document.title = `${spec.title} · RXN`;
  }, [spec]);

  // The signature is done: a «back» the desk asked for meanwhile happens now.
  const holding = Boolean(spec?.held);
  useEffect(() => {
    held.current = holding;
    if (!holding && returnAsked.current) back();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `back` is the same every draw
  }, [holding]);

  return <main className={s.outPage}>{spec ? <OutWindow spec={spec} pip={false} onBack={back} /> : <div className={s.outWait} role="status" aria-label={t('window.loading')} />}</main>;
}

/** An address that is not a block: the desk instead. */
function Gone() {
  useEffect(() => location.replace(TERMINAL_PATH), []);
  return <main className={s.outPage} />;
}
