'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import { formatFunding, formatPct, formatPrice, formatUsdCompact, marketName } from '@/lib/market/hyperliquid';
import { useDay, useDelisted, useLastPrice, useMarket } from '@/lib/market/store';
import { watchClose } from '@/lib/close-watcher';
import { EMPTY_LEVELS, useSignalLevels } from '@/lib/desklink/levels';
import { useSection } from '@/lib/section';
import { useTicket } from '@/lib/ticket';
import { closeWindow, openWindow, useWindows } from '@/lib/window/store';
import { PhoneBook, Tape } from '../book/Book';
import { SpotPane } from '../spot/Spot';
import { CapFigure, MeasureSwitch, useMeasure } from '../desk/Measure';
import { MarketTitle, useTitle, VenuePicker } from '../desk/Venues';
import { Info } from '../Info';
import { Delisted } from '../markets/Delisted';
import { AssistantButtonDoor } from '../ai/door';
import { AlertBell } from '../pwa/AlertBell';
import { Bar } from '../bar/Bar';
import { useBarInTerminal } from '../bar/terminal';
import { ChartDoor, PhoneCountDoor, PhoneMoneyDoor, PhonePositionDoor, PositionsDoor, WalletDoor } from '../trading/door';
import { PracticeStrip, PracticeSwitch } from '../practice/PracticeFrame';
import { PracticeAccount, PracticeChart } from '../practice/lazy';
import { NEWCOMER_PATH, SPOT_PAGE } from '@/lib/network';
import { useSpotPageOpen } from '@/lib/spot/page-open';
import { usePractice } from '@/lib/practice/store';
import { useSpotPair } from '@/lib/spot/store';
import { keptMe, useMe } from '@/lib/points/me';
import { FirstSteps, useFirstStep } from './FirstSteps';
import { PathSheetDoor } from '../path/door';
import { phoneRoom, usePathRoom } from '../path/room';
import { PracticeCount, PracticePosition, useHeld } from './PositionStrip';
import { PhoneDayPlanStrip } from './PhoneDayPlanStrip';
import { WireLineDoor } from '../wire/door';
import { flipped, onMarket, openTab, PANEL_START, sizeOf, withSize, type PanelSizes, type PanelTab } from './panel';
import { useStand } from './settled';
import { PHONE_SHEETS, phoneSheet, warmSheets, type PhoneSheet } from './sheets';
import { usePanel } from './usePanel';
import { MONEY_HOLD_CEIL_MS, MONEY_HOLD_MS, moneyHold } from './hold';
import s from './phone.module.css';

/**
 * What the first screen does not show comes when it is asked for: the market search on a tap of the name, the
 * positions' clean state on a build that does not trade.
 */
const MarketSearch = dynamic(() => import('../desk/MarketSearch').then((m) => m.MarketSearch), { ssr: false });
/** Perpetuals | Spot at the top of the page — the same switch the spot's page carries at the same place. */
const KindTabs = dynamic(() => import('../kind/KindTabs').then((m) => m.KindTabs), { ssr: false });
/** A companion window goes to the perp the other window stands on — one the venue lists, or it stays where it is. */
const followPerp = (perp: string) => {
  if (useMarket.getState().known[perp]) useMarket.getState().select(perp);
};
const PhoneLevelsSheet = dynamic(() => import('./PhoneLevelsSheet').then((m) => m.PhoneLevelsSheet), { ssr: false });
const PhoneCloudBridge = dynamic(() => import('./PhoneLevelsSheet').then((m) => m.PhoneCloudBridge), { ssr: false });
/** The chart's engine comes on its own: the market, Long and Short stand without waiting for it, in the chart's room. */
const SuperChart = dynamic(() => import('../chart/SuperChart').then((m) => m.SuperChart), { ssr: false });
const Soon = dynamic(() => import('../blocks/Blocks').then((m) => m.Soon), { ssr: false });

/**
 * The room of the account's money at the top of Me: for an account this device knows, the row's shape stands
 * while the wallet and the account are read again — a few seconds from Me's first opening — so the tiles under it never
 * move down under a thumb aimed at them; a wait over while Me is open keeps it until Me is shut (`hold.ts`). Once the row
 * has come, it is the row; empty after that, it takes no room.
 */
function MoneyRoom({ kept, children }: { kept: boolean; children: ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const [hold, setHold] = useState(kept);
  useEffect(() => {
    const el = room.current;
    if (!hold || !el) return;
    // Me's sheet, which the bar's script opens and shuts by its `hidden`: the room stands at its top.
    const sheet = el.closest<HTMLElement>('[data-sheet-panel]');
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ceil: ReturnType<typeof setTimeout> | null = null;
    let over = false;
    let spent = false;
    const look = () => {
      const now = moneyHold({ filled: el.childElementCount > 0, seen: !sheet || !sheet.hidden, over, spent });
      if (now === 'end') setHold(false);
      else if (now === 'time' && timer === null) {
        timer = setTimeout(() => {
          over = true;
          look();
        }, MONEY_HOLD_MS);
        ceil = setTimeout(() => {
          spent = true;
          look();
        }, MONEY_HOLD_CEIL_MS);
      }
    };
    const watch = new MutationObserver(look);
    watch.observe(el, { childList: true });
    if (sheet) watch.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
    look();
    return () => {
      watch.disconnect();
      if (timer !== null) clearTimeout(timer);
      if (ceil !== null) clearTimeout(ceil);
    };
  }, [hold]);
  return (
    <div ref={room} className={s.moneyRoom} data-hold={hold ? '' : undefined}>
      {children}
    </div>
  );
}

/**
 * The phone — a version of its own, not a smaller desk: RXN's one bar at the top, the market and its
 * day, the chart, the book, the trades and the positions in tabs, Long and Short — the screen's one action — and the
 * bar's five tabs at the foot: Trade, Markets, Predict, Bots and Me. The tabs under the chart are a panel of two sizes
 * (`panel.ts`): at rest a few whole rows under the chart, raised — by a pull on the tabs, the grip at their end,
 * or a tap on the tab already open — a sheet over the chart with the chart's whole room; the positions open raised, so a
 * position's card stands whole with its exits and its Close, and their tab counts the account's open positions. The
 * open position on the market on screen is a strip over Long and Short, its Close at its end. Markets opens the list of markets as a
 * sheet, Predict and Bots their own pages over this one, Me's Portfolio the Account sheet until it has a page of its own;
 * Long and Short open the ticket. On a first
 * visit one sheet stands in the book's room, under the chart and over Long and Short — the market, Long or Short, try
 * Demo, a step at a time (one hint, and none over the chart). The account's money — its value, Deposit and
 * Withdraw — is a tap away, never on the first screen (there it crowded the trade): in the
 * window behind the address in the bar, and at the top of Me's sheet.
 * A perp with a spot
 * on Hyperliquid has a Spot tab: the spot's price, the basis and its day, the spot's book.
 */
export function Phone() {
  const t = useT('desk');
  const words = useT('phone');
  const coin = useMarket((st) => st.coin);
  const day = useDay();
  const front = useWindows((st) => st.layout.windows.at(-1)?.id ?? null);
  const [tab, setTab] = useState<PanelTab>('book');
  const [sizes, setSizes] = useState<PanelSizes>(PANEL_START);
  // The phone keeps its Spot tab a tab away, off the first screen: it has no layout menu to turn it on from.
  const spot = useSpotPair() !== null;
  // Where the spot has a page of its own, the way to it is the switch at the top — the same on both pages —
  // and the room under the chart keeps no Spot tab beside it; while the page is asked for, the switch's room is kept.
  const spotPage = useSpotPageOpen(SPOT_PAGE);
  const kindRow = SPOT_PAGE && spotPage !== false;
  // A market without a spot has no Spot tab: one picked while it was open falls back to the book, and stays there.
  const shown = tab === 'spot' && (!spot || kindRow) ? 'book' : tab;
  useEffect(() => {
    if (!spot) setTab((was) => (was === 'spot' ? 'book' : was));
  }, [spot]);
  const [searching, setSearching] = useState(false);
  const [levelsOpen, setLevelsOpen] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const coinLevelsCount = useSignalLevels((st) => (st.byCoin[coin] ?? EMPTY_LEVELS).length);
  useEffect(() => useSignalLevels.getState().load(), []);
  const c = useT('chrome');
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => setBody(document.body), []);
  const practice = usePractice((st) => st.on);
  const section = useSection((st) => st.section);
  const market = marketName(coin);
  const { name } = useTitle(coin);
  // A market its venue delisted while the page is open: its last price grey, «Delisted — last price» where the day's move stood.
  const gone = useDelisted(coin);
  const last = useLastPrice(coin);
  const price = gone ? (last ? formatPrice(last.price, last.szDecimals) : t('delisted.mark')) : day ? formatPrice(day.price, day.asset.szDecimals) : '—';
  const { cap } = useMeasure(coin);
  const szDecimals = day?.asset.szDecimals ?? 4;

  // An account here: a wallet connected now, or before on this device. Drawn in the browser only (the terminal's
  // `ready`), so the device's memory is read before the first drawing.
  const me = useMe((st) => st.address);
  const [kept] = useState(() => keptMe() !== null);
  const account = me !== null || kept;
  const first = useFirstStep(account);
  // The newcomer's path in Demo stands in the same room once Demo is on — where the first steps lead.
  const path = usePathRoom((st) => st.room);
  const room = phoneRoom(first.step !== null, practice, path);
  const roomTaken = room.taken;
  // What the first screen does not need waits until it stands: the wallet in the bar, and the chart's trading
  // layer until there is an account to draw — a person with none sees the same chart without the trading code. With an
  // account nothing waits: it stands from the start (`settled.ts`).
  const chartBox = useRef<HTMLElement>(null);
  const settled = useStand(chartBox);

  // The panel under the chart: the market's tabs at rest, the positions raised where there is an account to
  // show. A sheet standing in the book's room — the first steps, the path — keeps the room at rest, and the panel is not
  // moved under it.
  const size = roomTaken ? 'rest' : sizeOf(sizes, shown);
  const panel = usePanel({ want: size, onWant: (to) => setSizes((was) => withSize(was, shown, to)), locked: roomTaken });
  // A tab picked; the tab already open, tapped again, turns the panel to its other size. The positions open raised
  // where there is something open to show — a position, an order or a running TWAP: with none, their one line
  // stands under the chart, which stays.
  const open = useHeld((st) => st.open);
  // Which of the account's own tabs they open on: the orders, where there are orders and no position.
  const inner = useHeld((st) => st.first);
  const pick = (id: PanelTab) => {
    if (id === shown) return setSizes((was) => withSize(was, id, flipped(sizeOf(was, id))));
    setSizes((was) => openTab(was, id, (account || practice) && open !== 0));
    setTab(id);
  };
  // Another market shows its chart first.
  useEffect(() => setSizes(onMarket), [coin]);
  // How many positions the account holds on every market, beside the positions' tab's word: Demo's from its
  // own books; the live account's through the trading door, once the first screen stands, as its strip. None at nought.
  const heldCount = practice ? <PracticeCount /> : PhoneCountDoor && account && settled ? <PhoneCountDoor /> : null;
  // A close from the strip took the position, and the strip with it: the focus it held comes here, beside the new count.
  const positionsTab = useRef<HTMLButtonElement>(null);
  const toPositionsTab = () => positionsTab.current?.focus();

  const sheet = (id: PhoneSheet) => {
    for (const other of PHONE_SHEETS) if (other !== id) closeWindow(other);
    // Markets and Account from the foot leave Predictions and Bots for the trade page they open over.
    if (id !== 'trade' && useSection.getState().section !== 'trade' && useSection.getState().section !== 'markets') useSection.getState().go('trade');
    openWindow(phoneSheet(id, coin, t));
  };
  const trade = (side: 'long' | 'short') => {
    // Long or Short tapped: the first steps' second is seen.
    first.seen('sides');
    useTicket.getState().setSide(side);
    sheet('trade');
  };
  // Predictions, where the build opens it: its own page over the trade page, above the foot.
  const predicting = section === 'predictions';
  // Bots: the same way — its own page over the trade page.
  const botting = section === 'bots';
  const closeSheets = () => {
    for (const id of PHONE_SHEETS) closeWindow(id);
  };

  // Android's Back (and Escape) on a raised panel lowers it, as it closes a sheet, and never leaves the page for it.
  // With a sheet or a page over the trade page, Back is theirs.
  useEffect(() => {
    if (size !== 'full' || front !== null || predicting || botting) return;
    return watchClose(() => setSizes((was) => withSize(was, shown, 'rest')));
  }, [size, front, predicting, botting, shown]);

  // The bar's Trade and Predictions stay on this page, Markets opens the list of markets and Portfolio the Account sheet
  //.
  useBarInTerminal({ trade: closeSheets, predictions: closeSheets, bots: closeSheets, markets: () => sheet('markets'), account: () => sheet('positions'), accountHere: () => usePractice.getState().on });

  // The sheets' code comes once the first screen stands: Long, Short, Markets and Portfolio then open at once.
  useEffect(() => (settled ? warmSheets() : undefined), [settled]);

  // «Go live» from practice: the ticket opens, at the wallet step on a build that trades.
  useEffect(() => {
    const live = () => sheet('trade');
    window.addEventListener('rxn:go-live', live);
    return () => window.removeEventListener('rxn:go-live', live);
  });

  // A trade from a link (the Telegram bot) opens the ticket — on the market the page is on now.
  useEffect(
    () =>
      useTicket.subscribe((now, before) => {
        if (now.asked === before.asked) return;
        const on = useMarket.getState().coin;
        for (const other of PHONE_SHEETS) if (other !== 'trade') closeWindow(other);
        openWindow(phoneSheet('trade', on, t));
      }),
    [t],
  );

  // The phone's Markets is a sheet: the section from a link opens it, and closing it goes back to Trade.
  useEffect(() => {
    if (section === 'markets') sheet('markets');
    // Only a new section opens the sheet; the sheet's own closing is the next effect's.
  }, [section]);
  useEffect(() => {
    // The live front: in the same commit as the sheet's opening, the rendered one is still the page.
    const now = useWindows.getState().layout.windows.at(-1)?.id ?? null;
    if (now !== 'markets' && useSection.getState().section === 'markets') useSection.getState().go('trade');
  }, [front]);

  return (
    <div className={s.phone}>
      {/* Under Predictions the trade page stays as it was, unseen and out of reach: no focus, no screen reader. */}
      {/* RXN's one bar stands over the whole page, out of the column's layer, so its panels and More's sheet sit above the
          terminal's own (Predictions, the sheets); the column keeps its room. */}
      <div className={s.bar} aria-hidden="true" />
      {body &&
        createPortal(
          <div className={s.barTop}>
            <Bar
              here={predicting && front === null ? 'predictions' : botting && front === null ? 'bots' : front === 'positions' ? 'portfolio' : front === 'markets' ? 'markets' : 'trade'}
              practice={<PracticeSwitch />}
              wallet={WalletDoor && settled ? <WalletDoor /> : undefined}
              money={PhoneMoneyDoor && !practice ? <MoneyRoom kept={kept}>{settled && <PhoneMoneyDoor />}</MoneyRoom> : undefined}
            />
          </div>,
          body,
        )}
      <div className={s.under} inert={predicting || botting}>
        {kindRow && <div className={s.kindRow}>{spotPage === true && <KindTabs here="perps" wide market={spot ? coin : null} perp={coin} onFollow={followPerp} />}</div>}
        <header className={s.header}>
          <button type="button" className={s.market} onClick={() => setSearching(true)} aria-haspopup="dialog" aria-label={t('phone.market', { market: name })}>
            <MarketTitle coin={coin} size={22} />
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </button>
          <div className={s.quote}>
            <div className={`${s.price}${gone ? ` ${s.gone}` : ''}`} data-testid={gone ? 'phone-delisted' : undefined}>{cap && !gone ? <CapFigure coin={coin} price={day?.price ?? null} bare /> : price}</div>
            {gone ? <div className={`${s.change} ${s.gone}`}>{last ? t('delisted.last') : ' '}</div> : <div className={`${s.change} ${day?.change == null ? '' : day.change < 0 ? s.down : s.up}`}>{day?.change == null ? ' ' : formatPct(day.change)}</div>}
          </div>
          <button
            type="button"
            className={s.lvlBtn}
            onClick={() => setLevelsOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={levelsOpen}
            aria-label={words('levels.button')}
            title={words('levels.button')}
            data-testid="phone-levels-btn"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M2.5 4.5h11M2.5 8h7.5M2.5 11.5h11" />
              <circle cx="12.5" cy="8" r="1.4" fill="currentColor" stroke="none" />
            </svg>
            {coinLevelsCount > 0 && <span className={s.lvlBtnCount}>{coinLevelsCount}</span>}
            {cloudSynced && <span className={s.lvlBtnSync} aria-hidden="true" />}
          </button>
          <AlertBell />
        </header>

        <PhoneDayPlanStrip />

        {practice ? (
          <PracticeStrip onOpen={() => sheet('positions')} />
        ) : (
          <div className={s.stats}>
            <span>
              <span className={s.dim}>{c('row.vol')} </span>
              <b>{day ? formatUsdCompact(day.volume) : '—'}</b>
            </span>
            <span className={s.funding}>
              <span className={s.dim}>{c('row.funding')} </span>
              <b className={day ? (day.funding < 0 ? s.down : s.up) : ''}>{day ? formatFunding(day.funding) : '—'}</b>
              <Info label={c('row.aboutFunding')} align="end">
                {c('row.fundingNote')}
              </Info>
            </span>
            <MeasureSwitch align="end" />
            <VenuePicker coin={coin} align="end" />
          </div>
        )}

        {/* The chart's room: the market wire's line — one line over the chart, in a room that never folds: the
            market's fact, the next event, or the door to its feed — and the chart, with all the height the page has left.
            A raised panel stands over both. */}
        <div ref={panel.upper} className={s.upper}>
          {WireLineDoor && <WireLineDoor coin={coin} place="phone" />}

          <section ref={chartBox} className={s.chart} aria-label={t('phone.chart', { market })}>
            {practice ? <PracticeChart place="phone" /> : ChartDoor && account ? <ChartDoor place="phone" /> : <SuperChart place="phone" />}
          </section>
        </div>

        {/* The book's room, and the panel in it: its tabs are the handle it is pulled by, the grip at their end
            the same move for a tap. On a first visit the first steps' sheet stands in the room: the chart above
            and Long and Short below stay whole, and what the sheet covers is out of reach until it goes. The path folded
            to a line keeps the room's foot: the rows end over it (`data-line`). */}
        <div ref={panel.lower} className={s.lower} data-panel={panel.laid} data-first={roomTaken ? '' : undefined} data-line={room.path && path === 'folded' ? '' : undefined}>
          <div ref={panel.sheet} className={s.sheet}>
            <div className={s.handle} {...panel.handle}>
              <div className={s.tabs} role="tablist" aria-label={t('phone.tabs')} inert={roomTaken}>
                {(
                  [
                    ['book', t('phone.book')],
                    ['trades', t('phone.trades')],
                    ...(spot && !kindRow ? ([['spot', t('phone.spot')]] as const) : []),
                    ['positions', t('phone.positions')],
                  ] as const
                ).map(([id, name]) => (
                  <button key={id} ref={id === 'positions' ? positionsTab : undefined} type="button" role="tab" aria-selected={shown === id} className={s.tab} onClick={() => pick(id)}>
                    {name}
                    {id === 'positions' && heldCount}
                  </button>
                ))}
              </div>
              <button type="button" className={s.lift} data-panel-lift="" aria-expanded={size === 'full'} aria-label={words(size === 'full' ? 'panel.lower' : 'panel.raise')} disabled={roomTaken} onClick={() => pick(shown)}>
                <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3.5 10L8 5.5l4.5 4.5" />
                </svg>
              </button>
            </div>

            <div className={s.pane} inert={roomTaken}>
              {shown === 'book' && <PhoneBook />}
              {shown === 'trades' && <Tape phone />}
              {shown === 'spot' && <SpotPane phone />}
              {shown === 'positions' && (practice ? <PracticeAccount phone tab={inner === 'twap' ? 'positions' : inner} /> : PositionsDoor ? <PositionsDoor tab={inner} /> : <Soon>{t('block.positionsSoon')}</Soon>)}
            </div>
            {first.step && <FirstSteps step={first.step} first={first.first} set={first.set} market={name} />}
            {room.path && PathSheetDoor && <PathSheetDoor onTicket={() => trade(useTicket.getState().side)} onPositions={() => sheet('positions')} />}
          </div>
        </div>

        {/* The open position on this market, over Long and Short: a tap to the positions, which open raised —
            the position's card whole — and its Close at its end, always asked first; where the RXN key here no
            longer works, the way to turn trading on in the ticket instead. The live account's comes with the trading
            code, once the first screen stands. A strip is its market's own (`key`): a close under way on one market, its
            question, or the words of one that did not go never show on another's strip. */}
        {shown !== 'positions' &&
          (practice ? (
            <PracticePosition key={coin} coin={coin} market={market} szDecimals={szDecimals} onOpen={() => pick('positions')} onClosed={toPositionsTab} />
          ) : PhonePositionDoor && account && settled ? (
            <PhonePositionDoor key={coin} coin={coin} market={market} szDecimals={szDecimals} onOpen={() => pick('positions')} onTurnOn={() => sheet('trade')} onClosed={toPositionsTab} />
          ) : null)}

        {/* The Assistant's button keeps off the positions, whose rows reach the foot of their room, and off the first steps'
            card and the newcomer's path while they stand in the room: it would sit on their own button at its right end. */}
        {shown !== 'positions' && !first.step && !roomTaken && AssistantButtonDoor && <AssistantButtonDoor place="phone" />}
        {/* Long and Short stand under every tab — the positions too: a raised panel has the room for its rows. On a market its
            venue delisted neither stands: the ticket's one line says it no longer trades, in their place. */}
        <div className={`${s.actions}${gone ? ` ${s.actionsGone}` : ''}`} data-phone-actions="" data-path={NEWCOMER_PATH ? 'sides' : undefined}>
          {gone ? (
            <Delisted coin={coin} />
          ) : (
            <>
              <button type="button" className={`${s.side} ${s.long}`} onClick={() => trade('long')}>
                {t('phone.long')}
              </button>
              <button type="button" className={`${s.side} ${s.short}`} onClick={() => trade('short')}>
                {t('phone.short')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* The bar's tabs stand fixed at the foot: their room in the column. */}
      <div className={s.foot} data-foot-room="" aria-hidden="true" />

      {searching && <MarketSearch onClose={() => setSearching(false)} />}
      {levelsOpen && <PhoneLevelsSheet onClose={() => setLevelsOpen(false)} />}
      {settled && <PhoneCloudBridge onSyncChange={setCloudSynced} />}
    </div>
  );
}
