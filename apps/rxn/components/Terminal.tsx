'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
// The chart's words in the page's language are asked for as the page opens (a page in English or Ukrainian asks for
// none): the chart need not wait for them once it draws.
import '@/lib/chart/words/load';
import { readDex, startFeed } from '@/lib/market/feed';
import { startSpot } from '@/lib/spot/feed';
import { useSpotShown } from '@/lib/spot/store';
import { coinFromQuery, dexOf, formatPrice } from '@/lib/market/hyperliquid';
import { DEFAULT_COIN, useMarket } from '@/lib/market/store';
import { startMemory } from '@/lib/screener/feed';
import { SECTION_PARAM, sectionOf, useSection } from '@/lib/section';
import { useWindows } from '@/lib/window/store';
import { WINDOWED_FROM } from '@/lib/window/geometry';
import { AssistantDoor } from './ai/door';
import { SettingsRoot } from './bar/SettingsRoot';
import { BotsDoor } from './phone/bots/door';
import { PredictionsDoor } from './predictions/door';
import { useFirstScreen } from './phone/settled';
import { PracticeFrame } from './practice/PracticeFrame';
import { EventAlertsDoor } from './pwa/event-alerts-door';
import { LadderKeepDoor } from './pwa/ladder-keep-door';
import { SentenceStartSlot } from './sentence/door';
import { RadarWatchDoor } from './pwa/radar-watch-door';
import { TerminalPwa } from './pwa/TerminalPwa';
import { ShareHost } from './share/ShareHost';
import { TradingRoot } from './trading/door';
import { WindowLayer } from './window/WindowLayer';
import s from './terminal.module.css';

/**
 * The desk and the phone are two versions, each its own code: a phone never fetches the desk's frames, blocks
 * and Markets page, a desk never the phone's page. The page is drawn in the browser only (`ready`), so nothing is lost
 * on the server.
 */
const loadDesk = () => import('./desk/Desk');
const loadPhone = () => import('./phone/Phone');
const Desk = dynamic(() => loadDesk().then((m) => m.Desk), { ssr: false });
const Phone = dynamic(() => loadPhone().then((m) => m.Phone), { ssr: false });
const MarketsPage = dynamic(() => import('./markets/MarketsPage').then((m) => m.MarketsPage), { ssr: false });

// The version this screen draws is asked for while the page wakes, not after: no extra step before the first screen. A
// phone asks for its chart beside it — the page stands without it, and the chart comes as soon as it can.
if (typeof window !== 'undefined') void (window.innerWidth >= WINDOWED_FROM ? loadDesk() : Promise.all([loadPhone(), import('./chart/SuperChart')])).catch(() => undefined);

/**
 * The link names the market (`?market=ETH`, `?market=xyz:TSLA`), so a shared link opens the same market; a market the
 * venue does not list goes back to BTC. A HIP-3 market is judged once its dex is read.
 */
function useMarketInLink(on: boolean) {
  const coin = useMarket((st) => st.coin);
  const main = useMarket((st) => st.assets);
  const byCoin = useMarket((st) => st.known);
  const dexes = useMarket((st) => st.dexes);
  const waiting = (c: string | null) => {
    const dex = c ? dexOf(c).toLowerCase() : '';
    return dex !== '' && !dexes.includes(dex);
  };
  const assets = useMemo(() => (main ? Object.values(byCoin) : null), [main, byCoin]);

  // What the link asked for: taken at once when it is written as the venue writes it, matched in any case once the
  // list of markets (and a HIP-3 market's dex) is read.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!on) return;
    asked.current = new URLSearchParams(location.search).get('market');
    const early = coinFromQuery(asked.current, null);
    if (early) useMarket.getState().select(early);
    else if (asked.current && dexOf(asked.current)) void readDex(dexOf(asked.current).toLowerCase());
  }, [on]);

  useEffect(() => {
    if (!on || !assets || waiting(asked.current) || waiting(coin)) return;
    if (asked.current !== null) {
      const wanted = coinFromQuery(asked.current, assets);
      asked.current = null;
      if (wanted && wanted !== coin) return useMarket.getState().select(wanted);
    }
    const known = coinFromQuery(coin, assets);
    if (!known) return useMarket.getState().select(DEFAULT_COIN);
    if (known !== coin) return useMarket.getState().select(known);
    const url = new URL(location.href);
    if (url.searchParams.get('market') === coin || (coin === DEFAULT_COIN && !url.searchParams.has('market'))) return;
    url.searchParams.set('market', coin);
    // Null state: the router takes the new address as its own and keeps it.
    history.replaceState(null, '', url);
  }, [on, coin, assets, dexes]);
}

/**
 * The link says the section (`?tab=markets`): opened from a link, the page starts on it; a section chosen is a new step
 * of the history, so Back returns to the one before.
 */
function useSectionInLink(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const inLink = () => sectionOf(new URLSearchParams(location.search).get(SECTION_PARAM));
    const fromLink = () => useSection.getState().go(inLink());
    fromLink();
    // A section chosen on the page — never one read from the link, which the link already says.
    const off = useSection.subscribe((now, before) => {
      if (now.section === before.section || inLink() === now.section) return;
      const url = new URL(location.href);
      if (now.section === 'trade') url.searchParams.delete(SECTION_PARAM);
      else url.searchParams.set(SECTION_PARAM, now.section);
      // The event open on Predictions belongs to that section alone.
      if (now.section !== 'predictions') {
        url.searchParams.delete('event');
        url.searchParams.delete('board');
      }
      history.pushState(null, '', url);
    });
    window.addEventListener('popstate', fromLink);
    return () => {
      off();
      window.removeEventListener('popstate', fromLink);
    };
  }, [on]);
}

/** How often the tab's title takes the price again, at most. */
const TITLE_EVERY_MS = 1_000;

/**
 * The tab says the market and its price: «BTC 76,834 · RXN» — what a trader looks for among the tabs. Only on
 * the trade section; the page's own title comes back when it goes.
 */
function usePriceInTitle(on: boolean) {
  const section = useSection((st) => st.section);
  useEffect(() => {
    if (!on || section !== 'trade') return;
    const kept = document.title;
    const write = () => {
      const st = useMarket.getState();
      const price = st.ctx[st.coin]?.markPx ?? st.mids[st.coin] ?? null;
      const sz = st.known[st.coin]?.szDecimals;
      const name = st.coin.includes(':') ? st.coin.slice(st.coin.indexOf(':') + 1) : st.coin;
      document.title = price !== null && sz !== undefined ? `${name} ${formatPrice(price, sz)} · RXN` : kept;
    };
    write();
    const timer = setInterval(write, TITLE_EVERY_MS);
    return () => {
      clearInterval(timer);
      document.title = kept;
    };
  }, [on, section]);
}

/**
 * RXN's one page. The desk on a computer, the phone's page below 900 px; the blocks in their frames over either, or on
 * a desk the Markets page in their place — the blocks stay where they stand, unseen, and come back as they were. Drawn
 * in the browser only: where the blocks stand and which market is open are the device's and the link's, never the
 * server's.
 *
 * `showcase` — the same desk drawn on the landing's hero, live and out of reach: no wallet and no trading
 * session, the link left as it is, no blocks on other monitors, nothing the device remembers changed by it.
 */
export function Terminal({ showcase = false }: { showcase?: boolean }) {
  const [ready, setReady] = useState(false);
  const desk = useWindows((st) => st.desk);
  const markets = useSection((st) => st.section === 'markets') && desk && !showcase;
  // Predictions stands over the blocks on a desk and over the page on a phone, where the build opens it.
  const predictions = useSection((st) => st.section === 'predictions') && PredictionsDoor !== null && !showcase;
  // Bots: what runs by itself and what can be started, over the blocks on a desk and over the page on a phone.
  const bots = useSection((st) => st.section === 'bots') && !showcase;
  const away = markets || ((predictions || bots) && desk);
  // On a phone the trading code comes once the first screen stands: the market and its chart first. Only for
  // someone with no account yet: with one, the wallet, the position and Panic come at once (`phone/settled.ts`).
  const settled = useFirstScreen((st) => st.stood) || desk;

  useEffect(() => setReady(true), []);
  useEffect(() => startFeed(), []);
  useEffect(() => startSpot(), []);
  useEffect(() => useSpotShown.getState().load(), []);
  useEffect(() => (showcase ? undefined : startMemory()), [showcase]);
  useMarketInLink(!showcase);
  useSectionInLink(!showcase);
  usePriceInTitle(!showcase);
  // The phone's page has no desk: its blocks open one at a time as sheets.
  useEffect(() => {
    if (!desk) useWindows.getState().clear();
  }, [desk]);

  const Root = showcase ? 'div' : 'main';
  return (
    <Root className={s.terminal}>
      {ready && settled && TradingRoot && !showcase && <TradingRoot />}
      {ready && !showcase && <TerminalPwa />}
      {ready && !showcase && EventAlertsDoor && <EventAlertsDoor />}
      {ready && !showcase && RadarWatchDoor && <RadarWatchDoor />}
      {/* A Demo run of the ladder bot moves while this page is open, whichever section is in sight (`RXN_PREDICTIONS_BOTS`). */}
      {ready && !showcase && LadderKeepDoor && <LadderKeepDoor />}
      {ready && !showcase && <SettingsRoot />}
      {ready && (desk ? <Desk /> : <Phone />)}
      {ready && markets && <MarketsPage />}
      {ready && predictions && PredictionsDoor && <PredictionsDoor desk={desk} />}
      {ready && bots && <BotsDoor desk={desk} />}
      {ready && (
        <div className={away ? s.away : undefined} inert={away}>
          <WindowLayer away={away} showcase={showcase} />
        </div>
      )}
      {ready && !showcase && <PracticeFrame />}
      {/* A bot handed over by «Start in Demo» on rxn.gg/autopilot (`RXN_SENTENCE`): nothing without the switch. */}
      {ready && !showcase && <SentenceStartSlot />}
      {ready && !showcase && <ShareHost />}
      {ready && !showcase && AssistantDoor && <AssistantDoor />}
    </Root>
  );
}
