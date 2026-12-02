'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { isView } from '@/lib/blocks';
import { useMultiChart, type ExtraChartSlot } from '@/lib/chart/multi';
import { formatFunding, formatPrice, fundingOver, fundingYear } from '@/lib/market/hyperliquid';
import { useDay, useDelisted, useMarket } from '@/lib/market/store';
import { useTicket } from '@/lib/ticket';
import { closeWindow, useWindows } from '@/lib/window/store';
import { BookTools, DeskBook, Tape } from '../book/Book';
import { NextFunding } from '../Brief';
import { SuperChart } from '../chart/SuperChart';
import { Info } from '../Info';
import { Mark } from '../Mark';
import { Delisted } from '../markets/Delisted';
import { MarketList } from '../markets/MarketList';
import { DeviceRows } from '../pwa/DeviceRows';
import { useDeskView } from '../scalp/desk';
import { useBookTab, type BookTab } from './book-tab';
import { DomLadder } from '../scalp/DomDesk';
import { ScalpDesk } from '../scalp/ScalpDesk';
import { BasisAlert, BasisChip, SpotPane } from '../spot/Spot';
import { useHasSpot, useSignalOn } from '@/lib/spot/store';
import { useSpotChosen } from '@/lib/spot/ticket-mode';
import { AccountFootDoor, AlertsDoor, ChartDoor, JournalDoor, PositionsDoor, ScalpDoor, SpotSwitchDoor, SpotTicketDoor, Trade2Door, TradeDoor } from '../trading/door';
import { PracticeEnter } from '../practice/PracticeFrame';
import { useSpotPageOpen } from '@/lib/spot/page-open';
import { PracticeAccount, PracticeChart, PracticeTicket } from '../practice/lazy';
import { PathCardDoor } from '../path/door';
import { MULTI, SPOT_PAGE } from '@/lib/network';
import { usePractice } from '@/lib/practice/store';
import { useSimpleShown } from '../simple/view';
import { WireLineDoor } from '../wire/door';
import { ProHead } from '../simple/SimpleTicket';
import s from './blocks.module.css';

/** Practice's receipts, only once the Journal is open in practice. */
const PracticeJournal = dynamic(() => import('../practice/PracticeJournal').then((m) => m.PracticeJournal), { ssr: false });

/**
 * What stands inside the seven blocks. Every block follows the one chosen market. What the venue tells about the
 * market — its price, its day, its candles, book and trades, every market by class, this hour's funding — is live; what
 * comes with trading — positions, orders, fills, the ticket's sizes — waits for it in one clean state: «Trading opens
 * soon» and one line. No grey boxes, no empty tables, no made-up figures. A build that trades (`RXN_PAUSED`) opens
 * the ticket and the positions through the one door to trading code (`../trading/door`).
 */

/** Tabs inside a block: one row, an orange line under the open one; `end` stands at the row's right. */
function Tabs<T extends string>({ tabs, value, onChange, label, end }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (t: T) => void; label: string; end?: ReactNode }) {
  return (
    <div className={s.tabs}>
      <div className={s.tabList} role="tablist" aria-label={label}>
        {tabs.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={value === id} className={s.tab} onClick={() => onChange(id)}>
            {name}
          </button>
        ))}
      </div>
      {end}
    </div>
  );
}

/** A line of quiet words in the middle of what is left of a block. */
function Empty({ children }: { children: string }) {
  return <p className={s.empty}>{children}</p>;
}

/**
 * What waits for trading: a live orange dot (or, in the ticket, the mark), «Trading opens soon» and one line that says
 * what will stand here. Quiet, it is the dot and the line alone — for a block that shares the desk with the ticket.
 */
export function Soon({ children, mark = false, quiet = false }: { children: string; mark?: boolean; quiet?: boolean }) {
  const t = useT('desk');
  return (
    <div className={s.soon}>
      {mark ? (
        <span className={s.soonMark}>
          <Mark size={52} />
        </span>
      ) : (
        <span className={s.soonDot} aria-hidden="true" />
      )}
      {!quiet && <p className={s.soonTitle}>{t('block.soon')}</p>}
      <p className={s.soonLine}>{children}</p>
    </div>
  );
}

// ---------- Chart ----------

/**
 * The super-chart, opened as the view on screen opens it: the tick line on Scalp, candles on Trade and Research; on a
 * build that trades, with its trading layer through the door.
 */
export function ChartBlock() {
  const view = useWindows((st) => st.view);
  const practice = usePractice((st) => st.on);
  const place = isView(view) ? view : 'trade';
  const chart = practice ? <PracticeChart place={place} /> : ChartDoor ? <ChartDoor place={place} /> : <SuperChart place={place} />;
  /* The market wire above the chart, only in a build that has it: one line in a room that never folds. */
  if (!WireLineDoor) return chart;
  return (
    <div className={s.column}>
      <WireSlot />
      <div className={s.fill}>{chart}</div>
    </div>
  );
}

/** The wire's line for the market on the desk. */
function WireSlot() {
  const coin = useMarket((st) => st.coin);
  return WireLineDoor ? <WireLineDoor coin={coin} place="desk" /> : null;
}

const QUICK_MULTI_COINS = ['BTC', 'ETH', 'SOL', 'HYPE', 'XRP', 'DOGE'] as const;

/**
 * Additional independent chart pane (`chart:2`, `chart:3`, `chart:4`) for Multi-chart 2×2 and «+ Add chart» up to 4 charts.
 * Carries a compact coin bar at the top so each pane can watch its own market while 1-click «Trade →» syncs the ticket.
 */
export function ExtraChartBlock({ slot }: { slot: ExtraChartSlot }) {
  const t = useT('desk');
  const view = useWindows((st) => st.view);
  const coin = useMultiChart((st) => st.coins[slot]);
  const known = useMarket((st) => st.assets);
  const place = isView(view) ? view : 'multichart';

  useEffect(() => {
    useMultiChart.getState().load();
  }, []);

  const options = known?.length ? known.slice(0, 60).map((a) => a.coin) : [...QUICK_MULTI_COINS];

  return (
    <div className={s.column}>
      <div className={s.multiHead}>
        <select
          className={s.multiSelect}
          aria-label={t('multiChart.selectCoin', { slot: String(slot) })}
          value={coin}
          onChange={(e) => useMultiChart.getState().setCoin(slot, e.target.value)}
        >
          {!options.includes(coin) && <option value={coin}>{coin}</option>}
          {options.map((c) => (
            <option key={c} value={c}>
              {c.includes(':') ? c.slice(c.indexOf(':') + 1) : c}
            </option>
          ))}
        </select>
        <div className={s.multiPills}>
          {QUICK_MULTI_COINS.slice(0, 4).map((c) => (
            <button
              key={c}
              type="button"
              className={`${s.multiPill} ${coin === c ? s.multiPillOn : ''}`}
              onClick={() => useMultiChart.getState().setCoin(slot, c)}
            >
              {c}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={s.multiSync}
          title={t('multiChart.tradeCoin')}
          onClick={() => useMarket.getState().select(coin)}
        >
          {t('multiChart.tradeCoin')} →
        </button>
      </div>
      <div className={s.fill}>
        <SuperChart place={place} coinOverride={coin} />
      </div>
    </div>
  );
}

// ---------- Order book ----------

/** A pinned market's ladder, a window of its own on the desk of trading ladders (`RXN_DOM`, `ladderSpec`). */
export function LadderBlock({ coin }: { coin: string }) {
  return <DomLadder coin={coin} />;
}

/**
 * The book and the trades of the chosen market, live; the book's price step at the tabs' right. On the desk's Scalp
 * view, the scalper's desk instead — the book on a step with the trades at each price and the densities, over the tape;
 * on a build that trades, with the desk's keys around it (through the door). A perp with a spot on Hyperliquid has it a
 * tab away: its book over its trades and the basis — on Scalp beside the desk, the basis now at the tabs' end.
 */
export function BookBlock() {
  const scalp = useWindows((st) => st.desk && st.view === 'scalp');
  if (scalp) return <ScalpBlock />;
  return <TraderBook />;
}

type TraderTab = BookTab | 'spot';

/** The book and the trades a tab each — the book first, the tab this device chose kept (`useBookTab`) — and Spot. */
function TraderBook() {
  const t = useT('desk');
  const kept = useBookTab((st) => st.tab);
  const [onSpot, setOnSpot] = useState(false);
  const spot = useHasSpot();
  // A market without a spot shows no Spot tab: one picked while it was open falls back to the kept tab.
  const shown: TraderTab = onSpot && spot ? 'spot' : kept;
  useEffect(() => {
    if (!spot) setOnSpot(false);
  }, [spot]);
  const pick = (next: TraderTab) => {
    setOnSpot(next === 'spot');
    if (next !== 'spot') useBookTab.getState().setTab(next);
  };
  const tabs: (readonly [TraderTab, string])[] = [
    ['book', t('block.book')],
    ['trades', t('block.trades')],
  ];
  if (spot) tabs.push(['spot', t('block.spot')]);
  return (
    <div className={s.column}>
      <Tabs label={t('block.bookTabs')} tabs={tabs} value={shown} onChange={pick} end={shown === 'book' ? <BookTools /> : shown === 'trades' ? <BookTools step={false} /> : null} />
      <div className={s.fill}>{shown === 'book' ? <DeskBook /> : shown === 'trades' ? <Tape /> : <SpotPane />}</div>
    </div>
  );
}

type ScalpTab = 'perp' | 'spot' | BookTab;

/**
 * Scalp's book block: the scalper's desk, and — for a perp with a spot — the spot a tab away, the basis now at the end.
 * While the chart draws its ladder, the desk shows one of its two a tab each, as on Trade: the book first, then
 * the tape — the tab this device chose kept (`useBookTab`). The desk stands in the same place whether the tabs are there
 * or not, so a spot arriving or going never remounts it (its keys keep their focus, its store of trades its count).
 */
function ScalpBlock() {
  const t = useT('desk');
  const [tab, setTab] = useState<'perp' | 'spot'>('perp');
  const spot = useHasSpot();
  /* Several markets (`RXN_MULTI`) keep each market's book and tape together, as they were. */
  const ladder = useDeskView((st) => st.ladder) && !MULTI;
  const pane = useBookTab((st) => st.tab);
  // In practice the desk's keys are not money's: the desk reads, the practice ticket and chart trade on paper.
  const practice = usePractice((st) => st.on);
  const desk = spot ? tab : 'perp';
  useEffect(() => {
    if (!spot) setTab('perp');
  }, [spot]);
  const tabs: (readonly [ScalpTab, string])[] = ladder
    ? [
        ['book', t('block.book')],
        ['trades', t('block.trades')],
      ]
    : [['perp', t('block.perp')]];
  if (spot) tabs.push(['spot', t('block.spot')]);
  const value: ScalpTab = desk === 'spot' ? 'spot' : ladder ? pane : 'perp';
  const pick = (next: ScalpTab) => {
    if (next === 'book' || next === 'trades') useBookTab.getState().setTab(next);
    setTab(next === 'spot' ? 'spot' : 'perp');
  };
  return (
    <div className={s.column}>
      {(spot || ladder) && <Tabs label={t(spot ? 'block.perpTabs' : 'block.bookTabs')} tabs={tabs} value={value} onChange={pick} end={spot ? <BasisChip /> : undefined} />}
      <div className={s.fill}>{desk === 'perp' ? ScalpDoor && !practice ? <ScalpDoor /> : <ScalpDesk /> : <SpotPane />}</div>
    </div>
  );
}

// ---------- Trade ----------

/** The facts of the market a ticket stands on, from the venue: its mark, how far it levers, its margin. */
function TicketFacts() {
  const t = useT('desk');
  const coin = useMarket((st) => st.coin);
  const ctx = useMarket((st) => st.ctx[coin]);
  const asset = useMarket((st) => st.known[coin]);
  // A market its venue delisted has no mark: its last one is no price of a market that trades.
  const gone = useMarket((st) => st.delisted[coin] === true);
  const px = (v: number | undefined) => (v !== undefined && asset && !gone ? formatPrice(v, asset.szDecimals) : '—');
  return (
    <dl className={s.facts}>
      <div>
        <dt>{t('block.facts.mark')}</dt>
        <dd>{px(ctx?.markPx)}</dd>
      </div>
      <div>
        <dt>{t('block.facts.maxLeverage')}</dt>
        <dd>{asset ? `${asset.maxLeverage}×` : '—'}</dd>
      </div>
      <div>
        <dt>{t('block.facts.margin')}</dt>
        <dd>{asset ? (asset.onlyIsolated ? t('block.facts.isolated') : t('block.facts.crossIsolated')) : '—'}</dd>
      </div>
    </dl>
  );
}

/**
 * The ticket: the side, the market's facts, and the mark over «Trading opens soon» — or, on a build that trades, the
 * steps to trade and the ticket.
 */
export function TradeBlock() {
  const t = useT('desk');
  const side = useTicket((st) => st.side);
  const practice = usePractice((st) => st.on);
  const coin = useMarket((st) => st.coin);
  const replay = usePractice((st) => st.replay?.coin === coin);
  const gone = useDelisted(coin);
  const desk = useWindows((st) => st.desk);
  /* The simple ticket has a button for each side: the switch above it goes. */
  const simple = useSimpleShown(coin, practice) && !(practice && replay) && (practice || TradeDoor !== null);
  /* Spot in the ticket, behind its flag: «Perp · Spot» over the ticket, and the spot pair's ticket in its place. */
  const spot = useSpotChosen(coin, practice) && SpotTicketDoor !== null;
  /* Whether this deployment serves the spot page: with it, spot trades there — the market's row leads to it
     (`components/kind`) — and no ticket here draws «Perp · Spot» or the spot ticket; without it, here as it did:
     spot is never lost. While the page is asked, nothing of spot is drawn here. */
  const spotPage = useSpotPageOpen(SPOT_PAGE && SpotTicketDoor !== null);
  const spotHere = spotPage === false && SpotSwitchDoor !== null;
  /* The new ticket (`RXN_TICKET2`): one form with its own Long | Short — no Simple / Pro, no card above it. */
  if (Trade2Door && !practice) {
    return (
      <div className={`${s.column} ${s.pad} ${s.scroll}`}>
        {spotHere && SpotSwitchDoor && <SpotSwitchDoor coin={coin} />}
        {spotHere && spot && SpotTicketDoor ? <SpotTicketDoor coin={coin} /> : <Trade2Door facts={<TicketFacts />} />}
      </div>
    );
  }
  const market = spotHere && SpotSwitchDoor && !practice ? <SpotSwitchDoor coin={coin} /> : null;
  if (spotHere && spot && SpotTicketDoor)
    return (
      <div className={`${s.column} ${s.pad} ${s.scroll}`}>
        <SpotTicketDoor coin={coin} />
      </div>
    );
  /* A market its venue delisted: the ticket's one line, and no Long or Short over it — in every build, Demo's too. */
  if (gone)
    return (
      <div className={`${s.column} ${s.pad}`}>
        {market}
        <Delisted coin={coin} />
      </div>
    );
  const ticket = practice ? (
    <PracticeTicket />
  ) : TradeDoor ? (
    <TradeDoor facts={<TicketFacts />} />
  ) : (
    <>
      <TicketFacts />
      <Soon mark>{t('block.ticketSoon')}</Soon>
      <PracticeEnter />
    </>
  );
  /* On the desk the simple ticket's lower half holds the account: its balance and «Deposit», quiet. */
  const foot = simple && desk && !practice && AccountFootDoor ? <AccountFootDoor /> : null;
  return (
    <div className={`${s.column} ${s.pad} ${TradeDoor || practice ? s.scroll : ''}`}>
      {/* The newcomer's path (`RXN_PATH`): a compact card above the ticket on a desk; nothing without the switch. */}
      {PathCardDoor && <PathCardDoor />}
      {market}
      {simple ? (
        <>
          {ticket}
          {foot}
        </>
      ) : (
        /* The professional ticket opens on the simple one's head, over the side: the switch stands where it stood. */
        <ProHead>
          <div className={s.seg} role="radiogroup" aria-label={t('block.side')}>
            <button type="button" role="radio" aria-checked={side === 'long'} className={`${s.segItem} ${side === 'long' ? s.segLong : ''}`} onClick={() => useTicket.getState().setSide('long')}>
              {t('block.long')}
            </button>
            <button type="button" role="radio" aria-checked={side === 'short'} className={`${s.segItem} ${side === 'short' ? s.segShort : ''}`} onClick={() => useTicket.getState().setSide('short')}>
              {t('block.short')}
            </button>
          </div>
          {ticket}
        </ProHead>
      )}
    </div>
  );
}

// ---------- Positions & risk ----------

/**
 * Positions, orders and fills come with trading: until it opens, the ticket's clean state says where they will stand —
 * on the desk quietly, as the ticket beside it already says «Trading opens soon»; on a phone, as the account, in full.
 */
export function PositionsBlock({ account = false }: { account?: boolean }) {
  const t = useT('desk');
  const practice = usePractice((st) => st.on);
  if (practice) return <PracticeAccount phone={account} />;
  if (PositionsDoor) return <PositionsDoor account={account} />;
  return (
    <div className={`${s.column} ${account ? s.pad : ''}`}>
      <Soon quiet={!account}>{t(account ? 'block.positionsSoon' : 'block.positionsSoonDesk')}</Soon>
      {account && <DeviceRows />}
    </div>
  );
}

// ---------- Markets ----------

/** The screener: on a desk a row picks the market every block follows; on a phone it also closes the sheet onto the market. */
export function MarketsBlock() {
  const desk = useWindows((st) => st.desk);
  return <MarketList onPicked={desk ? undefined : () => closeWindow('markets')} />;
}

// ---------- Funding ----------

export function FundingBlock() {
  const t = useT('desk');
  const day = useDay();
  const rate = day?.funding ?? null;
  return (
    <div className={`${s.column} ${s.pad}`}>
      <div className={s.rateRow}>
        <span className={`${s.rate} ${rate === null ? '' : rate < 0 ? s.down : s.up}`}>{rate === null ? '—' : formatFunding(rate)}</span>
        <span className={s.per}>{t('funding.perHour')}</span>
        <Info label={t('funding.about')} align="end">
          {t('funding.note')}
        </Info>
      </div>
      <p className={s.who}>{rate === null ? ' ' : rate >= 0 ? t('funding.longsPay') : t('funding.shortsPay')}</p>
      <dl className={s.facts}>
        <div>
          <dt>{t('funding.hours8')}</dt>
          <dd>{rate === null ? '—' : formatFunding(fundingOver(rate, 8))}</dd>
        </div>
        <div>
          <dt>{t('funding.year')}</dt>
          <dd>{rate === null ? '—' : formatFunding(fundingYear(rate), 2)}</dd>
        </div>
        <div>
          <dt>{t('funding.next')}</dt>
          <dd>
            <NextFunding />
          </dd>
        </div>
      </dl>
    </div>
  );
}

// ---------- Alerts & journal ----------

export function JournalBlock() {
  const t = useT('desk');
  const [tab, setTab] = useState<'alerts' | 'journal'>('alerts');
  return (
    <div className={s.column}>
      <Tabs
        label={t('block.journalTabs')}
        tabs={[
          ['alerts', t('block.alerts')],
          ['journal', t('block.journal')],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'alerts' ? <AlertsPane /> : <JournalPane />}
    </div>
  );
}

/**
 * The Journal: every receipt — what the ticket promised before the press beside what filled — practice's while
 * practice is on, the connected account's on a build that trades; else the line that says what will stand here.
 */
function JournalPane() {
  const t = useT('desk');
  const practice = usePractice((st) => st.on);
  if (!practice && !JournalDoor) return <Empty>{t('block.journalEmpty')}</Empty>;
  return <div className={`${s.column} ${s.scroll} ${s.pad}`}>{practice ? <PracticeJournal /> : JournalDoor && <JournalDoor />}</div>;
}

/** The alerts: the basis signal of the market on the desk while it is on, then the calendar on a build that trades. */
function AlertsPane() {
  const t = useT('desk');
  const signal = useSignalOn();
  if (!signal) return AlertsDoor ? <AlertsDoor /> : <Empty>{t('block.alertsEmpty')}</Empty>;
  return (
    <div className={`${s.column} ${s.scroll}`}>
      <BasisAlert />
      {AlertsDoor && <AlertsDoor />}
    </div>
  );
}
