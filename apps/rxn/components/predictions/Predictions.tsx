'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { create } from 'zustand';
import { useT } from '@/i18n/client';
import { PREDICT_POLYMARKET, SHELF2 } from '@/lib/network';
import { oneEach, onShelf } from '@/lib/predict-browse/feed';
import { usePractice } from '@/lib/practice/store';
import { askCents } from '@/lib/predictions/chance';
import { isAggEvent } from '@/lib/predictions/agg-event';
import { readAggEvent } from '@/lib/predictions/agg-feed';
import { startPredictions } from '@/lib/predictions/feed';
import { isPolymarketEvent, namedSides, type PredictionEvent, type PredictionMarket } from '@/lib/predictions/hip4';
import { usePolymarket } from '@/lib/predictions/polymarket/feed';
import { heldLeg } from '@/lib/predictions/held';
import { wantedLeg } from '@/lib/predictions/radar';
import { usePredictDayPlan } from '@/lib/predictions/day-plan';
import { usePredictPrefs } from '@/lib/predictions/prefs';
import { hasBook, listChance, rankedMarkets, settledLead, usePredictions } from '@/lib/predictions/store';
import { useSection } from '@/lib/section';
import { Soon } from '../blocks/Blocks';
import { PolymarketTicketDoor, PredictionTicketDoor } from '../trading/door';
import { AggTicket } from './AggTicket';
import { BeginnerStrip } from './BeginnerStrip';
import { Boards, Browse } from './Browse';
import { BriefDoor } from './brief-door';
import { Fast } from './Fast';
import { FastRail } from './FastRail';
import { EventPage, SettledBy, TicketHead } from './EventPage';
import { LadderDoor } from './ladder-door';
import { leaveEvent, useEventInLink } from './link';
import { LiveFlowDrawer } from './LiveFlowDrawer';
import { PaperTicket } from './PaperTicket';
import { PredictFocusStrip } from './PredictFocusStrip';
import { PredictJournal } from './PredictJournal';
import { RadarDoor } from './radar-door';
import { ScreenerDoor } from './screener-door';
import { EventAiDoor } from './ai/ai-door';
import { asksOf, readOf, SideButton, sidesOf, useMounted, useNow } from './parts';
import { buttonName, useSideName } from './sideName';
import { isViewOnly, Tile, useBuyVenues, ViewOnly, type Open } from './Tile';
import b from './browse.module.css';
import s from './predictions.module.css';

/**
 * Opens an event, Yes on the ticket: a question on the likeliest outcome the list shows — settled on the books' own
 * reading once they all answer, unless the person chose or touched the ticket first (`settleLeg`, `hold`).
 */
function openOn(event: PredictionEvent) {
  const state = usePredictions.getState();
  const leg = settledLead(event, state) ?? (event.kind === 'multi' ? (rankedMarkets(event, state, true)[0]?.index ?? 0) : 0);
  state.openEvent(event.id, leg, 0, false);
}

/** The side buttons' tone: green and red for Yes and No; plain for two names — a team is never «against». */
const sideTone = (market: PredictionMarket, n: 0 | 1) => (namedSides(market) ? s.priceNamed : n === 0 ? s.priceYes : s.priceNo);

/** The event open, and its outcome picked. */
function useOpen(): Readonly<{ event: PredictionEvent | null; market: PredictionMarket | null }> {
  const events = usePredictions((st) => st.events);
  const open = usePredictions((st) => st.open);
  const leg = usePredictions((st) => st.leg);
  const event = useMemo(() => events.find((e) => e.id === open) ?? null, [events, open]);
  /* An AGG event opened is read whole — every market — once: the list holds its lead market only. */
  const whole = event?.agg?.whole ?? false;
  useEffect(() => {
    if (!open || !open.startsWith('agg:') || whole) return;
    /* A read that failed is asked again, a little later each time; only AGG's own «no such event» ends the wait. */
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ask = (tries: number) =>
      void readAggEvent(open).then((read) => {
        if (gone) return;
        if (read === 'gone' || (read === 'error' && tries >= 4)) useAggMissing.getState().add(open);
        else if (read === 'error') timer = setTimeout(() => ask(tries + 1), 3_000 * 2 ** tries);
      });
    ask(0);
    return () => {
      gone = true;
      if (timer) clearTimeout(timer);
    };
  }, [open, whole]);
  /* An outcome asked for by the radar: set once the event that holds it is here — read whole for AGG's. */
  const want = usePredictions((st) => st.want);
  useEffect(() => {
    if (!want || !event || event.id !== want.event) return;
    /* A held side (a portfolio row): that outcome and that side, its ticket open — a phone's sheet too. */
    if (want.held) {
      const at = heldLeg(event, want.coin);
      if (at) usePredictions.getState().openTicket(event.id, at.leg, at.side);
      usePredictions.getState().setWant(null);
      return;
    }
    const found = wantedLeg(event, want);
    if (found !== null) usePredictions.getState().openEvent(event.id, found, 0, true);
    if (found !== null || !isAggEvent(event) || event.agg?.whole) usePredictions.getState().setWant(null);
  }, [want, event]);
  return { event, market: event ? (event.markets[Math.min(leg, event.markets.length - 1)] ?? null) : null };
}

/**
 * Where the ticket stands on a build whose Predictions tab only reads (`RXN_PREDICTIONS=read`): the outcome's Yes and No
 * prices and «Trading opens soon» — no wallet, no trading code.
 */
function ReadTicket({ market }: { market: PredictionMarket }) {
  const tops = usePredictions((st) => st.tops);
  const yes = tops[market.yes.coin];
  const noAsk = tops[market.no.coin]?.ask ?? (yes?.bid != null ? 1 - yes.bid : null);
  const t = useT('predictions');
  const named = useSideName();
  return (
    <div className={s.readTicket}>
      <div className={s.sides}>
        <span className={`${s.price} ${sideTone(market, 0)}`}>
          <small>{named(market.yes.label)}</small>
          <span className={s.num}>{yes?.ask != null ? askCents(yes.ask) : '—'}</span>
        </span>
        <span className={`${s.price} ${sideTone(market, 1)}`}>
          <small>{named(market.no.label)}</small>
          <span className={s.num}>{noAsk !== null ? askCents(noAsk) : '—'}</span>
        </span>
      </div>
      <Soon mark>{t('tab.readSoon')}</Soon>
    </div>
  );
}

/**
 * An AGG event a link still opens while the second shelf is not listed: no buy on it here; a share already
 * held is sold or withdrawn from «Mine», one press away.
 */
function ShelfClosed() {
  const t = useT('predictions');
  const mine = () => {
    usePredictions.getState().setView('mine');
    leaveEvent();
  };
  return (
    <div className={s.shelfClosed} data-shelf-closed="">
      <p>{t('shelf.closed')}</p>
      <button type="button" className={s.more} onClick={mine}>
        {t('shelf.toMine')}
      </button>
    </div>
  );
}

/** AGG events a link named that AGG no longer lists: their page says so instead of waiting. */
const useAggMissing = create<{ ids: ReadonlySet<string>; add: (id: string) => void }>((set, get) => ({ ids: new Set(), add: (id) => set({ ids: new Set([...get().ids, id]) }) }));

/**
 * The ticket: an AGG event's own (its price, payout and fees from AGG, the order behind the trading door);
 * else practice where practice is on (no wallet), else the live one where the build trades, else the prices and «soon».
 */
function Ticket({ event, market }: { event: PredictionEvent; market: PredictionMarket }) {
  const side = usePredictions((st) => st.side);
  const practice = usePractice((st) => st.on);
  const onSide = (n: 0 | 1) => usePredictions.getState().setSide(n);
  /* The live ticket says the sides in the page's language, as the cards do. */
  const say = useSideName(event.title);
  /* Direct Polymarket V2 event (`RXN_PREDICT_POLYMARKET`): dedicated non-custodial V2 ticket behind the trading door. */
  if (isPolymarketEvent(event)) {
    return PolymarketTicketDoor ? <PolymarketTicketDoor event={event} market={market} side={side} onSide={onSide} /> : <ReadTicket market={market} />;
  }
  /* The second shelf not listed here: no new buy on it — what a person holds there is sold from «Mine». */
  if (isAggEvent(event) && !SHELF2) return <ShelfClosed />;
  if (isAggEvent(event)) return <AggTicket event={event} market={market} side={side} onSide={onSide} />;
  return (
    <>
      {practice ? (
        <PaperTicket event={event} market={market} side={side} onSide={onSide} />
      ) : PredictionTicketDoor ? (
        <PredictionTicketDoor event={event} market={market} side={side} onSide={onSide} say={say} />
      ) : (
        <ReadTicket market={market} />
      )}
    </>
  );
}

/**
 * The event's page while the venue's list is read; for a link to an event that is gone, what to do next — the busiest
 * events as cards, never a bare page.
 */
function Missing({ reading: hipReading, now }: { reading: boolean; now: number }) {
  const events = usePredictions((st) => st.events);
  const openId = usePredictions((st) => st.open);
  const aggGone = useAggMissing((st) => (openId ? st.ids.has(openId) : false));
  const pmStatus = usePolymarket((st) => st.status);
  /* An AGG or Polymarket event is read on its own: its page waits for that read, not for Hyperliquid's list. */
  const reading = openId?.startsWith('pm:') ? pmStatus === 'idle' || pmStatus === 'loading' : openId?.startsWith('agg:') ? !aggGone : hipReading;
  const down = usePredictions((st) => st.status === 'down' && st.hip.length === 0);
  const top = useMemo(() => [...oneEach(onShelf(events, SHELF2))].filter(hasBook).sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1)).slice(0, 4), [events]);
  const t = useT('predictions');
  if (down) return <p className={s.empty}>{t('tab.down')}</p>;
  return reading ? (
    <div className={s.skeletonCard} aria-hidden="true">
      <i className={s.skeleton} style={{ height: 68, width: 68, borderRadius: 16 }} />
      <i className={s.skeleton} style={{ height: 28, width: '60%' }} />
      <i className={s.skeleton} style={{ height: 280 }} />
    </div>
  ) : (
    <div className={s.gone}>
      <div className={s.goneHead}>
        <b className={s.display}>{t('tab.goneTitle')}</b>
        <span className={s.dim}>{t('tab.goneLine')}</span>
        <button type="button" className={s.more} onClick={leaveEvent}>
          {t('tab.allEvents')}
        </button>
      </div>
      <div className={s.grid}>
        {top.map((e) => (
          <div key={e.id} className={s.gridItem}>
            <Tile event={e} now={now} onOpen={open} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Opens an event's page from the grid: on the side pressed, its ticket asked for; else on its likeliest outcome. */
const open: Open = (event, choice) => (choice ? usePredictions.getState().openTicket(event.id, choice.leg, choice.side) : openOn(event));

/** The page scrolled to its top whenever another event, or the grid, comes: its own box, or on the site's page the window. */
function useTopOnOpen(box: RefObject<HTMLElement | null>, id: string | null, site = false) {
  const first = useRef(true);
  // In braces: a browser's scrollTo may answer with a promise, and an effect gives back only its clean-up.
  useEffect(() => {
    /* The page as it came: where the browser put it (a reload keeps its place). */
    if (first.current) {
      first.current = false;
      if (site) return;
    }
    if (site) window.scrollTo({ top: 0 });
    else box.current?.scrollTo({ top: 0 });
  }, [box, id, site]);
}

/**
 * What the site's page draws before the browser takes it over: the grid of events, as the server read them.
 * An event, a board or the person's own list a link asks for is the browser's to draw — until then the grid's place.
 */
export type SiteFace = Readonly<{ site?: boolean; start?: number }>;

/**
 * Fast under the boards' tabs, as the grid is under them. On a phone (`onSide`) its cards go side by side for a thumb, and
 * a side pressed asks for the ticket over them.
 */
function FastBoard({ onSide }: { onSide?: (event: PredictionEvent, side: 0 | 1) => void }) {
  const practice = usePractice((st) => st.on);
  return (
    <div className={s.browse}>
      <div className={s.navBoards}>
        <Boards />
      </div>
      <PredictFocusStrip />
      {onSide ? <FastRail paper={practice} onOpen={open} onSide={onSide} /> : <Fast onOpen={open} />}
    </div>
  );
}

/** The odds radar under the boards' tabs, where the build has it. */
function RadarBoard({ desk }: { desk: boolean }) {
  return (
    <div className={s.browse}>
      <div className={s.navBoards}>
        <Boards />
      </div>
      <PredictFocusStrip />
      {RadarDoor && <RadarDoor desk={desk} />}
    </div>
  );
}

/** The prediction screener under the boards' tabs, where the build has it. */
function ScreenerBoard() {
  return (
    <div className={s.browse}>
      <div className={s.navBoards}>
        <Boards />
      </div>
      <PredictFocusStrip />
      {ScreenerDoor && (
        <ScreenerDoor
          embedded
          onOpenRow={(eventId, coin) => {
            const st = usePredictions.getState();
            st.setWant({ event: eventId, coin });
            st.openEvent(eventId);
          }}
        />
      )}
    </div>
  );
}

/** The ladder bot in Demo and Live on Hyperliquid under the boards' tabs, where the build has it (`RXN_PREDICTIONS_BOTS`). */
function BotBoard() {
  return (
    <div className={s.browse}>
      <div className={s.navBoards}>
        <Boards />
      </div>
      <PredictFocusStrip />
      {LadderDoor && <LadderDoor />}
    </div>
  );
}

/** The Predictions Journal & Edge Lab under the boards' tabs. */
function JournalBoard() {
  return (
    <div className={s.browse}>
      <div className={s.navBoards}>
        <Boards />
      </div>
      <PredictFocusStrip />
      <PredictJournal />
    </div>
  );
}

/** Event breakdown + on-demand AI Event Research (`RXN_PREDICT_AI`), synced to the live ticket amount. */
function DefaultBrief({ event }: { event: PredictionEvent }) {
  const usd = usePredictions((st) => st.ticketUsd);
  if (event.agg) return null;
  if (!BriefDoor && !EventAiDoor) return null;
  return (
    <>
      {EventAiDoor && <EventAiDoor event={event} amount={usd} />}
      {BriefDoor && <BriefDoor event={event} amount={usd} />}
    </>
  );
}

/** On a desk: the grid of events under the header, or an event's own page with its ticket beside it. */
export function DeskPage({ site = false, start, brief }: SiteFace & { brief?: (event: PredictionEvent) => ReactNode }) {
  useEffect(() => {
    usePredictPrefs.getState().hydrate();
    usePredictDayPlan.getState().hydrate();
    if (PREDICT_POLYMARKET !== 'off') void usePolymarket.getState().load();
  }, []);
  const mounted = useMounted();
  const now = useNow(30_000, start);
  const { event, market } = useOpen();
  const id = usePredictions((st) => st.open);
  const board = usePredictions((st) => st.board);
  const flowOpen = usePredictPrefs((st) => st.liveFlowOpen) && mounted;
  /* Hyperliquid's own list not read yet: AGG's cards may come first, a link to a HIP-4 event still waits for it. */
  const reading = usePredictions((st) => st.hip.length === 0);
  const box = useRef<HTMLElement>(null);
  useTopOnOpen(box, id, site);
  const t = useT('predictions');
  const eventBrief = (e: PredictionEvent) => (brief ? brief(e) : <DefaultBrief event={e} />);
  return (
    <section ref={box} className={site ? s.sitePage : s.page} aria-label={t('tab.name')}>
      <div className={site ? s.siteInner : s.pageInner}>
        <div className={flowOpen ? s.workspaceSplit : s.workspaceSingle}>
          <div className={s.workspaceMain}>
            {id === null ? (
              board === 'fast' ? (
                <FastBoard />
              ) : board === 'screener' && ScreenerDoor ? (
                <ScreenerBoard />
              ) : board === 'radar' && RadarDoor ? (
                <RadarBoard desk />
              ) : board === 'bot' && LadderDoor ? (
                <BotBoard />
              ) : board === 'journal' ? (
                <JournalBoard />
              ) : (
                <Browse now={now} onOpen={open} desk lead={<BeginnerStrip desk />} />
              )
            ) : event && market ? (
              <EventPage key={event.id} event={event} now={now} onOpen={open} ticket={<Ticket event={event} market={market} />} brief={eventBrief(event)} />
            ) : (
              <Missing reading={reading} now={now} />
            )}
          </div>
          {flowOpen && <LiveFlowDrawer />}
        </div>
      </div>
    </section>
  );
}

/**
 * The phone's ticket as a sheet from the foot: a real modal dialog (`showModal`) — the keyboard and a screen reader stay
 * inside it, Escape and a tap beside it close it.
 */
function TicketSheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  const t = useT('predictions');
  return (
    // Only its own close: the Review inside it is a dialog too, and React hands its close to every dialog around it.
    <dialog ref={box} className={s.sheet} aria-label={t('tab.ticket')} onClose={(e) => e.target === e.currentTarget && onClose()} onClick={(e) => e.target === e.currentTarget && onClose()}>
      {open && (
        <div>
          <div className={s.sheetGrip}>
            <b className={s.display}>{title}</b>
            <button type="button" className={s.iconButton} aria-label={t('tab.close')} onClick={onClose}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
          <div style={{ padding: '8px 16px 20px' }}>{children}</div>
        </div>
      )}
    </dialog>
  );
}

/**
 * On a phone: the grid under the header; an event opens as its own page — its chart and outcomes, then its Yes and No
 * at the foot; a side pressed opens the ticket as a sheet, named as on a desk («Buy Yes · Barcelona»).
 */
export function PhonePage({ site = false, start, brief }: SiteFace & { brief?: (event: PredictionEvent) => ReactNode }) {
  useEffect(() => {
    usePredictPrefs.getState().hydrate();
    usePredictDayPlan.getState().hydrate();
    if (PREDICT_POLYMARKET !== 'off') void usePolymarket.getState().load();
  }, []);
  const mounted = useMounted();
  const now = useNow(30_000, start);
  const flowOpen = usePredictPrefs((st) => st.liveFlowOpen) && mounted;
  const { event, market } = useOpen();
  const id = usePredictions((st) => st.open);
  const board = usePredictions((st) => st.board);
  const side = usePredictions((st) => st.side);
  const reading = usePredictions((st) => st.hip.length === 0);
  const tops = usePredictions((st) => st.tops);
  const asked = usePredictions((st) => st.sheet);
  const practice = usePractice((st) => st.on);
  /* A sheet opens where there is a ticket to fill: practice, a build that trades, a direct Polymarket event, or an AGG event. */
  const sheet = practice || PredictionTicketDoor !== null || (event !== null && (isPolymarketEvent(event) || isAggEvent(event)));
  const box = useRef<HTMLDivElement>(null);
  useTopOnOpen(box, id, site);
  const back = () => (id !== null ? leaveEvent() : useSection.getState().go('trade'));
  const lasts = usePredictions((st) => st.lasts);
  const asks = market ? asksOf(tops, market) : null;
  const sides = asks ? sidesOf(asks) : null;
  /* The page above says a thin market already — its chance and its outcome's row: the bar's buttons do not say it again. */
  const said = market !== null && listChance({ tops, lasts }, market).kind === 'thin';
  const pick = (n: 0 | 1) => {
    usePredictions.getState().setSide(n);
    if (sheet) usePredictions.getState().setSheet(true);
  };
  /*
   * A side pressed on one of Fast's cards: its ticket rises over the cards, the event's page never opened —
   * closing the sheet leaves the person on the card. Where there is no ticket to fill, the side opens the event instead.
   */
  const events = usePredictions((st) => st.events);
  const [quickId, setQuickId] = useState<string | null>(null);
  const quick = useMemo(() => (quickId !== null && id === null ? (events.find((e) => e.id === quickId) ?? null) : null), [events, quickId, id]);
  const canFill = practice || PredictionTicketDoor !== null;
  const onSide = (e: PredictionEvent, n: 0 | 1) => {
    if (!canFill && !isAggEvent(e)) return open(e, { leg: 0, side: n });
    usePredictions.getState().setSide(n);
    setQuickId(e.id);
  };
  const tone = (n: 0 | 1) => (market && namedSides(market) ? 'named' : n === 0 ? 'yes' : 'no');
  const t = useT('predictions');
  /* Names in the page's language: «Draw», «Yes», «Over» are words, not names. */
  const named = useSideName(event?.title);
  const outcome = named(market?.label ?? '');
  const yesName = market ? named(market.yes.label) : '';
  const noName = market ? named(market.no.label) : '';
  /* On the bar's buttons, beside the price: a long name as its team's letters, never cut with «…». */
  const yesShort = market && event ? buttonName(event, market.yes.label, named) : '';
  const noShort = market && event ? buttonName(event, market.no.label, named) : '';
  /* No venue here lets RXN buy it: the bar says so quietly, as the card does — nothing to press. */
  const buyVenues = useBuyVenues();
  const look = event !== null && isViewOnly(event, buyVenues);
  return (
    <section className={site ? s.phoneSite : s.phone} aria-label={t('tab.name')}>
      {/* RXN's one bar stands above: the grid needs no head of its own; an event's page has its way back. */}
      {id !== null ? (
        <header className={s.phoneHead}>
          <button type="button" className={s.iconButton} aria-label={t('tab.allEvents')} onClick={back}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M10 3L5 8l5 5" />
            </svg>
          </button>
          <h2 className={s.display}>{t('tab.event')}</h2>
        </header>
      ) : (
        <h2 className="sr-only">{t('tab.name')}</h2>
      )}
      <div ref={box} className={s.phoneList}>
        {flowOpen && <LiveFlowDrawer />}
        {id === null ? (
          /* Events first and alone: the questions due within a day stand on Fast, one tap away — not over the cards. */
          board === 'fast' ? (
            <FastBoard onSide={onSide} />
          ) : board === 'screener' && ScreenerDoor ? (
            <ScreenerBoard />
          ) : board === 'radar' && RadarDoor ? (
            <RadarBoard desk={false} />
          ) : board === 'bot' && LadderDoor ? (
            <BotBoard />
          ) : board === 'journal' ? (
            <JournalBoard />
          ) : (
            <Browse now={now} onOpen={open} desk={false} lead={<BeginnerStrip desk={false} />} />
          )
        ) : event && market ? (
          <EventPage key={event.id} event={event} now={now} phone onOpen={open} ticket={null} brief={brief ? brief(event) : <DefaultBrief event={event} />} />
        ) : (
          <Missing reading={reading} now={now} />
        )}
      </div>
      {event && market && asks && sides && (
        <>
          <div className={`${s.phoneBar} ${site ? s.phoneBarSite : ''}`}>
            {event.kind === 'multi' && <p className={s.phoneFor}>{outcome}</p>}
            {look ? (
              <ViewOnly event={event} className={b.barViewOnly} />
            ) : (
              <>
                <SideButton read={readOf(tops, market)} name={yesShort} spoken={yesName} price={asks.yes} state={sides.yes} said={said} tone={tone(0)} big disabled={!sheet} label={event.kind === 'multi' ? `${outcome} — ${yesName}` : undefined} onPick={() => pick(0)} />
                <SideButton read={readOf(tops, market)} name={noShort} spoken={noName} price={asks.no} state={sides.no} said={said} tone={tone(1)} big disabled={!sheet} label={event.kind === 'multi' ? `${outcome} — ${noName}` : undefined} onPick={() => pick(1)} />
                {!sheet && <p className={s.phoneSoon}>{t('tab.tradingSoon')}</p>}
              </>
            )}
          </div>
          {sheet && !look && (
            <TicketSheet open={asked} title={practice ? t('tab.sheetPractice') : t('tab.sheetTrade')} onClose={() => usePredictions.getState().setSheet(false)}>
              <TicketHead event={event} market={market} side={side} />
              <Ticket event={event} market={market} />
              <SettledBy event={event} />
            </TicketSheet>
          )}
        </>
      )}
      <TicketSheet open={quick !== null} title={practice ? t('tab.sheetPractice') : t('tab.sheetTrade')} onClose={() => setQuickId(null)}>
        {quick && quick.markets[0] && (
          <>
            <TicketHead event={quick} market={quick.markets[0]} side={side} />
            <Ticket event={quick} market={quick.markets[0]} />
            <SettledBy event={quick} />
          </>
        )}
      </TicketSheet>
    </section>
  );
}

/**
 * The Predictions tab — Hyperliquid's outcome markets (HIP-4): every event by class, each with its chance (the
 * market's price, read by one honest rule), its river of chances, its book Yes and No, and its ticket — through the same
 * RXN key and engine as every order, where the build trades. Behind its door (`door.tsx`): a build that keeps the tab
 * «soon» carries none of it.
 */
export default function Predictions({ desk }: { desk: boolean }) {
  useEffect(() => startPredictions(), []);
  useEventInLink();
  return desk ? <DeskPage /> : <PhonePage />;
}
