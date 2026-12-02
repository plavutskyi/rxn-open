'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { startFeed } from '@/lib/market/feed';
import { useMarket } from '@/lib/market/store';
import { useSpotDesk } from '@/lib/spot/desk';
import { startSpot } from '@/lib/spot/feed';
import { labelOf, pairNamed, type ListedPair } from '@/lib/spot/list';
import { useSpot } from '@/lib/spot/store';
import { SPOT_PATH } from '@/lib/spot/switch';
import { useListed, useWide } from './hooks';
import { Mine } from './Mine';
import { PairHead } from './PairHead';
import { PairSearch } from './PairSearch';
import { SpotBook, SpotTrades } from './SpotBook';
import { SpotChart } from './SpotChart';
import { SpotProDoor } from '../../trading/door';
import { SpotTicket } from './Ticket';
import { BlockGlyph } from '../../blocks/glyphs';
import { KindTabs } from '../../kind/KindTabs';
import type { BlockId } from '@/lib/blocks';
import w from '../../window/window.module.css';
import s from './pro.module.css';

/**
 * rxn.gg/spot as a spot market, in the browser: the market's data started as the terminal starts it, the
 * listed pairs, and the pair the address names (`/spot/BTC`) — a pair picked changes the address in place. On a desk it
 * is laid out as the perps terminal: the pair's head over everything, the chart as wide as the book and the ticket leave
 * it, the book and the trades as tabs of one column, the ticket on the right, and the account's tabs under the chart and
 * the book; the pairs open from the pair's name in the terminal's market window (`PairSearch`) — never a column of their
 * own. On a phone: the head, the chart, two big buttons, and the book, the trades and «Mine» as tabs; the ticket opens
 * over the page, the pairs in the same window over the whole screen.
 *
 * The page never waits for the venue's list to draw: the server sends its frame (`Shell`), and the browser opens on the
 * list this device kept last time (`lib/spot/kept.ts`) — the pair, its head, its book and its chart at once — until the
 * venue's own takes its place. Only a pair the kept list does not hold waits for the venue's list: it may be listed since.
 */
export function SpotPro({ market }: { market: string | null }) {
  const t = useT('spot');
  const locale = useLocale();
  const wide = useWide();
  const { list, live } = useListed();
  const read = useSpot((st) => st.read);
  const coin = useSpotDesk((st) => st.coin);
  const asked = useRef(market);

  useEffect(() => {
    useSpotDesk.getState().load();
    const stopFeed = startFeed();
    const stopSpot = startSpot();
    return () => {
      stopSpot();
      stopFeed();
    };
  }, []);

  /* The pair the address asked for, once the list holds it — asked again as the list grows, until the person picks one;
     meanwhile the one on screen, else the most traded. */
  useEffect(() => {
    if (list.length === 0) return;
    const wanted = pairNamed(list, asked.current);
    /* A kept list cannot say the pair the address names is not listed: the venue's own list answers that. */
    if (!wanted && asked.current && !live) return;
    if (wanted) asked.current = null;
    const now = coin ? list.find((p) => p.coin === coin) : null;
    const pick = wanted ?? now ?? list[0]!;
    if (pick.coin !== coin) useSpotDesk.getState().choose(pick.coin);
  }, [list, coin, live]);

  const pair = list.find((p) => p.coin === coin) ?? null;

  /* A pair beside a perp: the perp is the market data's chosen one, so the basis is counted for it. */
  const perp = pair?.perp ?? null;
  useEffect(() => {
    if (perp && useMarket.getState().coin !== perp) useMarket.getState().select(perp);
  }, [perp]);

  const choose = useCallback(
    (next: ListedPair) => {
      asked.current = null;
      useSpotDesk.getState().choose(next.coin);
      window.history.replaceState(null, '', `${localePath(locale, SPOT_PATH)}/${encodeURIComponent(next.name)}`);
    },
    [locale],
  );

  if (!pair && live && read && list.length === 0) return <p className={s.reading}>{t('page.none')}</p>;
  if (!pair || wide === null) return <Shell />;
  return (
    <>
      {SpotProDoor && <SpotProDoor part="runner" pair={pair} />}
      {wide ? <Desk pair={pair} list={list} choose={choose} /> : <Phone pair={pair} list={list} choose={choose} />}
    </>
  );
}

/** Quiet plates where a block's figures will stand. */
function Plates({ rows, className }: { rows: number; className?: string }) {
  return (
    <div className={`${s.shellRows} ${className ?? ''}`} aria-hidden="true">
      {Array.from({ length: rows }, (_, n) => (
        <i key={n} className={s.sk} />
      ))}
    </div>
  );
}

/**
 * The page's frame while its market comes: the desk's own blocks under their names — or the phone's column — with quiet
 * plates where the figures will stand. Drawn by the server, so it is on screen with the page's first bytes; which of the
 * two a screen sees is the stylesheet's word (the desk from `DESK_FROM`), the browser's code not yet awake.
 */
function Shell() {
  const t = useT('spot');
  const td = useT('desk');
  return (
    <div className={s.shell} role="status" aria-busy="true" aria-label={t('page.reading')} data-testid="spot-shell">
      <div className={`${s.desk} ${s.shellDesk}`}>
        <div className={s.deskHead}>
          <div className={`${s.head} ${s.shellHead}`} aria-hidden="true">
            <i className={s.sk} />
            <i className={s.sk} />
            <i className={s.sk} />
            <i className={s.sk} />
          </div>
        </div>
        <div className={`${s.panel} ${s.deskChart}`}>
          <BlockHead id="chart" title={td('blocks.chart')} />
          <div className={s.shellChart} aria-hidden="true" />
        </div>
        <div className={`${s.panel} ${s.deskBook}`}>
          <BlockHead id="book" title={td('blocks.book')} />
          <Plates rows={16} />
        </div>
        <div className={`${s.panel} ${s.deskTicket}`}>
          <BlockHead id="trade" title={td('blocks.trade')} />
          <Plates rows={6} className={s.shellTicket} />
        </div>
        <div className={`${s.panel} ${s.deskMine}`}>
          <BlockHead id="positions" title={t('mine.label')} />
          <Plates rows={2} />
        </div>
      </div>
      <div className={`${s.phone} ${s.shellPhone}`} aria-hidden="true">
        <div className={s.phoneKind} />
        <div className={`${s.headPhone} ${s.shellHeadPhone}`}>
          <i className={s.sk} />
          <i className={s.sk} />
        </div>
        <div className={`${s.phoneChart} ${s.shellChart}`} />
        <div className={s.phoneActs}>
          <i className={`${s.sk} ${s.shellGo}`} />
          <i className={`${s.sk} ${s.shellGo}`} />
        </div>
      </div>
    </div>
  );
}

/** A block's head as the terminal draws it (`components/window`): its glyph and its title. */
function BlockHead({ id, title }: { id: BlockId; title: string }) {
  return (
    <div className={`${w.head} ${s.blockHead}`}>
      <span className={w.icon}>
        <BlockGlyph id={id} />
      </span>
      <h2 className={w.title}>{title}</h2>
    </div>
  );
}

function Desk({ pair, list, choose }: { pair: ListedPair; list: readonly ListedPair[]; choose: (pair: ListedPair) => void }) {
  const t = useT('spot');
  const td = useT('desk');
  const [side, setSide] = useState<'book' | 'trades'>('book');
  /* The market window, open at the pair button's left edge — as the perps terminal opens its own. */
  const [pickAt, setPickAt] = useState<number | null>(null);
  const closePick = useCallback(() => setPickAt(null), []);
  return (
    <div className={s.desk} data-testid="spot-desk">
      <div className={s.deskHead}>
        <PairHead
          pair={pair}
          listOpen={pickAt !== null}
          onList={(left) => setPickAt((now) => (now === null ? left : null))}
          tabs={
            <KindTabs
              here="spot"
              market={pair.perp}
              perp={pair.perp}
              onFollow={(perp) => {
                const next = list.find((p) => p.perp === perp);
                if (next) choose(next);
              }}
            />
          }
        />
      </div>
      {pickAt !== null && <PairSearch list={list} chosen={pair.coin} left={pickAt} onChoose={choose} onClose={closePick} />}
      <div className={`${s.panel} ${s.deskChart}`}>
        <BlockHead id="chart" title={td('titles.chart', { market: labelOf(pair) })} />
        <SpotChart pair={pair} />
      </div>
      <div className={`${s.panel} ${s.deskBook}`} data-side={side}>
        <BlockHead id="book" title={td('blocks.book')} />
        <div className={s.bookTabs} role="tablist" aria-label={t('book.label')}>
          {(['book', 'trades'] as const).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={side === key} className={s.tab} onClick={() => setSide(key)} data-testid={`spot-${key}-tab`}>
              {t(`book.${key}`)}
            </button>
          ))}
        </div>
        <div className={s.bookPane} data-pane="book">
          <SpotBook pair={pair} />
        </div>
        <div className={s.bookPane} data-pane="trades">
          <SpotTrades pair={pair} />
        </div>
      </div>
      <div className={`${s.panel} ${s.deskTicket}`}>
        <BlockHead id="trade" title={td('blocks.trade')} />
        <SpotTicket pair={pair} />
      </div>
      <div className={`${s.panel} ${s.deskMine}`}>
        <BlockHead id="positions" title={t('mine.label')} />
        <Mine list={list} choose={choose} />
      </div>
    </div>
  );
}

/** A sheet over the page: the phone's ticket. Escape or the cross closes it; the page under it stays. */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const t = useT('spot');
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', key);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = before;
    };
  }, [onClose]);
  return (
    <div className={s.sheetBack} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.sheet} role="dialog" aria-modal="true" aria-label={label}>
        <div className={s.sheetHead}>
          <b>{label}</b>
          <button type="button" className={s.sheetClose} aria-label={t('page.close')} onClick={onClose} data-testid="spot-sheet-close">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
        <div className={s.sheetBody}>{children}</div>
      </div>
    </div>
  );
}

const PHONE_TABS = ['book', 'trades', 'mine'] as const;

function Phone({ pair, list, choose }: { pair: ListedPair; list: readonly ListedPair[]; choose: (pair: ListedPair) => void }) {
  const t = useT('spot');
  const sheet = useSpotDesk((st) => st.sheet);
  const [tab, setTab] = useState<(typeof PHONE_TABS)[number]>('book');
  const [pairs, setPairs] = useState(false);
  const closeTicket = useCallback(() => useSpotDesk.getState().setSheet(false), []);
  const closePairs = useCallback(() => setPairs(false), []);
  return (
    <div className={s.phone} data-testid="spot-phone">
      {/* Perpetuals | Spot at the top, as the terminal has it on a phone: one switch, the same place. */}
      <div className={s.phoneKind}>
        <KindTabs
          here="spot"
          wide
          market={pair.perp}
          perp={pair.perp}
          onFollow={(perp) => {
            const next = list.find((p) => p.perp === perp);
            if (next) choose(next);
          }}
        />
      </div>
      <PairHead pair={pair} phone onList={() => setPairs(true)} />
      <div className={s.phoneChart}>
        <SpotChart pair={pair} />
      </div>
      <div className={s.phoneActs}>
        <button type="button" className={`${s.go} ${s.goBuy}`} onClick={() => useSpotDesk.getState().hand({ side: 'buy' }, true)} data-testid="spot-phone-buy">
          {t('ticket.buy')}
        </button>
        <button type="button" className={`${s.go} ${s.goSell}`} onClick={() => useSpotDesk.getState().hand({ side: 'sell' }, true)} data-testid="spot-phone-sell">
          {t('ticket.sell')}
        </button>
      </div>
      <div className={s.tabs} role="tablist" aria-label={t('page.tabs')}>
        {PHONE_TABS.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={s.tab} onClick={() => setTab(key)} data-testid={`spot-phone-tab-${key}`}>
            {t(key === 'mine' ? 'page.mine' : `book.${key}`)}
          </button>
        ))}
      </div>
      <div className={s.phonePane}>
        {tab === 'book' && <SpotBook pair={pair} phone />}
        {tab === 'trades' && <SpotTrades pair={pair} rows={24} />}
        {tab === 'mine' && <Mine list={list} choose={choose} phone />}
      </div>
      {sheet && (
        <Sheet label={t('ticket.label', { name: pair.name })} onClose={closeTicket}>
          <SpotTicket pair={pair} />
        </Sheet>
      )}
      {pairs && <PairSearch list={list} chosen={pair.coin} onChoose={choose} onClose={closePairs} />}
    </div>
  );
}
