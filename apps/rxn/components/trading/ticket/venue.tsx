'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { BEST_VENUE_APART, bpsDown, bpsSigned, bpsUp, dearer, usdDown, type VenueRow, type VenueVerdict, type VenueWhy } from '../../../engine/best-venue.ts';
import type { FillWay, WayPrice } from '../../../engine/smart-order.ts';
import { useFormat, useT } from '@/i18n/client';
import { isShort, topOverDepth, type Book } from '@/lib/book/book';
import { chartFeed, quietBook } from '@/lib/chart/feed';
import { SMART, TICKET } from '@/lib/docs';
import { formatPrice, formatUsdCompact, oracleOf } from '@/lib/market/hyperliquid';
import { venueOf } from '@/lib/market/names';
import { useMarket } from '@/lib/market/store';
import { readTokenNames, tokenNameOf, type TradeMarket } from '@/lib/trading/account';
import { compareVenues, venuesToRead, type VenueSide } from '@/lib/trading/best-venue';
import { BOOK_STALE_MS } from '@/lib/trading/fill-way';
import { dollars } from '@/lib/trading/form';
import { usdUp } from '@/lib/trading/full-price';
import type { QuoteMarket } from '@/lib/trading/tools/quote';
import type { PersonRates } from '../../../engine/person-rates.ts';
import { useAway } from '../../away';
import { useVenues } from '../../desk/Venues';
import { Info } from '../../Info';
import { wayAllIn } from './ways';
import v from './venue.module.css';

/**
 * The best venue, behind `RXN_BEST_VENUE`: on the ticket's Market tab, for a market that trades on several
 * venues, one line — where entering this size at the market costs the least all in, by how much and why, with funding
 * beside it — and a tap away the venues compared: for the same dollars, from one price (the oracle of the venue the ticket
 * is on), the market order's full price on each, how far its price stands from that one, funding this hour, the depth of
 * its book. A venue of another contract (a price more than 2 % apart) or whose margin is another token (USDH) is said as
 * such, never «cheaper», and has no «Switch». The figures are the engine's (`engine/best-venue.ts`); the ticket's own
 * market order is counted exactly as its row (`lib/trading/best-venue.ts`). It only compares: «Switch» is the person's
 * press, a change of market — the ticket and its Review as always; nothing is moved or sent from here. Words:
 * `i18n/messages/*\/venue.ts`.
 *
 * The other venues' books come from the page's one book feed (`chartFeed().holdBook`, as the book block's and the
 * ticket's own), held quiet (`quietBook`, as the Scalp desk's pinned markets): they follow the socket alone and are never
 * read over the info API — those reads (weight 2, up to one a second a book) stay the market the page is on, beside the
 * orders, cancels and Guard that share Hyperliquid's minute. Only while this line stands — the ticket open on the Market
 * tab with a size, the page in sight — and at most four besides the ticket's own (`BEST_VENUE_MAX`). A book whose whole
 * depth is older than the ticket prices from is said not live.
 */

/** How often another venue's book is taken: a comparison needs far less than every block. */
const BOOK_EVERY_MS = 1_000;

/** A book as the comparison holds it: the book, and when its whole depth was sent. */
type Held = Readonly<{ book: Book; depthAt: number }>;

/** The books of these markets from the page's one book feed, held quiet, a second apart at most; none while the page is away. */
function useVenueBooks(coins: readonly string[]): Readonly<Record<string, Held>> {
  const [books, setBooks] = useState<Readonly<Record<string, Held>>>({});
  const away = useAway();
  const key = coins.join(',');
  useEffect(() => {
    if (away || !key) return;
    const latest: Record<string, Held> = {};
    const whole: Record<string, Book> = {};
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      last = Date.now();
      setBooks({ ...latest });
    };
    const releases = key.split(',').flatMap((coin) => [
      /* Quiet first, so the first message held already asks nothing of the info API; let go together. */
      quietBook(coin),
      chartFeed().holdBook(coin, 'full', (view) => {
        /* A book a fast top has left short gives its top over the last whole one's depth — as the ticket's own (`useLiveBook`). */
        if (!isShort(view.book)) whole[coin] = view.book;
        const held = whole[coin];
        latest[coin] = { book: held && isShort(view.book) ? topOverDepth(held, view.book) : view.book, depthAt: view.depthAt };
        const wait = BOOK_EVERY_MS - (Date.now() - last);
        if (wait <= 0) flush();
        else timer ??= setTimeout(flush, wait);
      }),
    ]);
    return () => {
      for (const release of releases) release();
      if (timer) clearTimeout(timer);
    };
  }, [key, away]);
  return books;
}

/** A venue's dex: `xyz` of `xyz:NVDA`; `''` — Hyperliquid's own. */
const dexOf = (coin: string) => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');

/** The size compared, as a person says it: whole dollars from ten up — «$499», not «$498.87». */
const sizeWord = (usd: number) => (usd >= 10 ? `$${Math.round(usd).toLocaleString('en-US')}` : dollars(usd));

export type VenueLineProps = Readonly<{
  coin: string;
  side: 'long' | 'short';
  /** The order's coins on the ticket's venue; none — nothing to compare. */
  coins: number;
  /** The ticket's market, its fresh book and the person's rates — what the ticket counts its own row from. */
  market: TradeMarket;
  book: Book | null;
  rates: PersonRates;
  /** Whether RXN's builder is counted (`Ticket.tsx`): none of RXN's fee when the server says it is not paid now. */
  counted: boolean;
  /** The way the ticket sends the order: shown beside each venue for reference; the verdict is the market order's. */
  way: FillWay;
}>;

export function VenueLine({ coin, side, coins, market, book, rates, counted, way }: VenueLineProps) {
  const t = useT('venue');
  const tt = useT('trade');
  const ts = useT('smart');
  const f = useFormat();
  const id = useId();
  const [open, setOpen] = useState(false);
  const table = useRef<HTMLDivElement>(null);
  /* The comparison just opened may stand under the ticket's send bar, pinned low: it comes up above it. */
  useEffect(() => {
    const el = table.current;
    if (!open || !el) return;
    const bar = [...(el.parentElement?.parentElement?.children ?? [])].find((n) => getComputedStyle(n).position === 'sticky');
    el.style.scrollMarginBottom = `${(bar?.getBoundingClientRect().height ?? 0) + 8}px`;
    el.scrollIntoView({ block: 'nearest' });
  }, [open]);
  const all = useVenues(coin);
  const dexList = useMarket((st) => st.dexList);
  const collaterals = useMarket((st) => st.collaterals);
  /* The other venues, the busiest first — ordered once for this market and its venues, so no book is let go and asked again as volumes move. */
  const others = useMemo(() => {
    const ctx = useMarket.getState().ctx;
    return venuesToRead(coin, all, (c) => ctx[c]?.dayNtlVlm ?? 0);
  }, [coin, all]);
  const active = others.length > 0 && coins > 0;
  const books = useVenueBooks(active ? others : []);
  /* What the market data holds of each other venue: its list's terms, its day, its live middle. */
  const known = useMarket(useShallow((st) => others.map((c) => st.known[c])));
  const days = useMarket(useShallow((st) => others.map((c) => st.ctx[c])));
  const mids = useMarket(useShallow((st) => others.map((c) => st.mids[c])));
  /* A margin token not named yet (USDH): its name is read once a page, as the ticket's money line reads it. */
  const [, named] = useState(0);
  const tokens = [collaterals[dexOf(coin)], ...others.map((c) => collaterals[dexOf(c)])];
  const unnamed = active && tokens.some((tk) => tk !== undefined && tokenNameOf(tk) === null);
  useEffect(() => {
    if (!unnamed) return;
    let live = true;
    void readTokenNames().then(() => live && named((n) => n + 1));
    return () => {
      live = false;
    };
  }, [unnamed]);
  if (!active) return null;

  /* The ticket's own venue from what the ticket counts its row from: the market as listed (a HIP-3 share in it), its day, its book. */
  const here: VenueSide = { coin, szDecimals: market.szDecimals, growth: market.growth === true, feeScale: (market as QuoteMarket).feeScale ?? null, mid: market.mid, mark: market.mark, oracle: market.oracle, funding: market.fundingHourly, collateral: collaterals[dexOf(coin)] ?? null, book };
  const now = Date.now();
  const sides: VenueSide[] = others.map((c, i) => {
    const asset = known[i];
    const day = days[i];
    const held = books[c];
    /* A book whose whole depth is older than the ticket prices from is no longer live: said so, never priced. */
    const live = held && held.book.coin === c && now - held.depthAt < BOOK_STALE_MS ? held.book : null;
    return { coin: c, szDecimals: asset?.szDecimals ?? 0, growth: asset?.growth === true, feeScale: asset?.feeScale ?? null, mid: mids[i] ?? day?.midPx ?? null, mark: day?.markPx ?? null, oracle: oracleOf(day), funding: day?.funding ?? null, collateral: collaterals[dexOf(c)] ?? null, book: asset ? live : null, stale: Boolean(asset && held && !live) };
  });
  const verdict = compareVenues({ side, coins, way }, here, sides, rates, counted);
  const name = (c: string) => venueOf(dexOf(c), dexList);
  const bps = (n: string) => tt('ticket.details.bps', { n });
  const szOf = (c: string) => (c === coin ? market.szDecimals : (known[others.indexOf(c)]?.szDecimals ?? 2));
  const pct = (share: number, places = 3) => f.percent(share, { maximumFractionDigits: places });
  const pastCap = ts('pastCap', { cap: pct(SMART.chaseCap) });
  const hereToken = collaterals[dexOf(coin)] ?? null;
  /* A margin token not read on either side is said so — never taken for the same one, nor named another. */
  const say: Say = { t, bps, pastCap, margin: (tk) => (tk === null || hereToken === null ? t('tag.marginUnknown') : t('tag.margin', { token: tokenNameOf(tk) ?? t('anotherToken') })) };
  const [line, funding] = lineOf(verdict, say, name);
  return (
    <div className={v.box} data-testid="best-venue" data-best={verdict.best ?? ''}>
      <button type="button" className={v.line} aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)} data-testid="best-venue-line">
        <span className={v.say}>
          <span data-testid="best-venue-say">{line}</span>
          {funding && <small data-testid="best-venue-funding">{funding}</small>}
        </span>
        <span className={v.toggle}>
          {open ? t('hide') : t('compare')}
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </span>
      </button>
      {open && (
        <div ref={table} id={id} className={v.table} role="region" aria-label={t('region')} data-testid="best-venue-table">
          <div className={v.head}>
            <span data-testid="best-venue-head">{verdict.usd === null ? t('headSize') : t('head', { usd: sizeWord(verdict.usd) })}</span>
            <Info label={t('about')} side="above" align="end" wide>
              {t('aboutText', { slip: pct(TICKET.marketSlippage), apart: pct(BEST_VENUE_APART) })} {t('aboutSign')}
            </Info>
          </div>
          <ul className={v.rows}>
            {verdict.rows.map((row) => (
              <Row key={row.coin} row={row} here={row.coin === coin} best={verdict.best === row.coin && verdict.compared > 0} why={verdict.best === row.coin && row.coin !== coin ? (verdict.saving?.why ?? null) : null} venue={name(row.coin)} sz={szOf(row.coin)} ref_={verdict.ref} wayName={way === 'urgent' ? null : ts(way)} say={say} pct={pct} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type VenueT = ReturnType<typeof useT<'venue'>>;
type Say = Readonly<{ t: VenueT; bps: (n: string) => string; pastCap: string; margin: (token: number | null) => string }>;

/** Funding this hour for the order's side, in a few words: what it pays rounded up, what it is paid rounded down. */
function fundingShort(row: VenueRow | undefined, { t, bps }: Say): string {
  if (!row || row.fundingBps === null) return t('fund.unknown');
  if (Math.abs(row.fundingBps) < 1e-9) return t('fund.zero');
  return row.fundingBps > 0 ? t('fund.pays', { bps: bps(bpsUp(row.fundingBps, 2)) }) : t('fund.gets', { bps: bps(bpsDown(row.fundingBps, 2)) });
}

/**
 * The line and the funding beside it: the cheaper entry elsewhere — by how much and why — the ticket's venue the
 * cheapest, its book too thin, its fees not known, nothing to compare on the same terms, or still reading.
 */
function lineOf(verdict: VenueVerdict, say: Say, name: (coin: string) => string): readonly [ReactNode, string | null] {
  const { t, bps } = say;
  const here = verdict.rows[0];
  if (!here || (!here.market.ok && here.market.why === 'NO_BOOK')) return [t('line.reading'), null];
  if (!here.market.ok && here.market.why === 'NO_RATE') return [t('line.noRate'), null];
  if (verdict.compared === 0 && verdict.unread === 0) return [verdict.stale > 0 ? t('line.staleAll') : t('line.alone'), null];
  if (verdict.best === null) return [verdict.unread > 0 ? t('line.reading') : t('line.thinAll'), null];
  const own = fundingShort(here, say);
  if (verdict.best === here.coin) {
    if (verdict.unread > 0) return [t('line.reading'), null];
    /* A venue whose book went old was not compared: the line says how many were. */
    const said = verdict.stale > 0 ? t('line.hereOf', { n: String(verdict.compared + 1), m: String(verdict.compared + verdict.stale + 1) }) : t('line.here');
    return [said, t('line.fundingHere', { here: own })];
  }
  const venue = name(verdict.best);
  const there = fundingShort(verdict.rows.find((r) => r.coin === verdict.best), say);
  const funding = t('line.funding', { there, here: own });
  if (!verdict.saving) return here.market.ok ? [t('line.reading'), null] : [t('line.thinHere', { venue }), funding];
  /* The venue's name stands out of the sentence, wherever the language puts it. */
  const said = t('line.cheaper', { venue: '\u0000', bps: bps(bpsDown(verdict.saving.bps)) }).split('\u0000');
  const rest = [verdict.saving.usd >= 0.001 ? usdDown(verdict.saving.usd) : null, t(`why.${verdict.saving.why}` as `why.${VenueWhy}`)].filter(Boolean);
  return [
    <>
      {said.flatMap((part, i) => (i === 0 ? [part] : [<b key="venue">{venue}</b>, part]))}
      {rest.map((part) => ` · ${part}`).join('')}
    </>,
    funding,
  ];
}

/** A way's full price as the ticket says it — or why there is none. */
function priceWords(price: WayPrice, { t, bps, pastCap }: Say): string {
  if (price.ok) return wayAllIn(bps, price) ?? '—';
  if (price.why === 'THIN') return t('thin');
  if (price.why === 'NO_BOOK') return t('reading');
  if (price.why === 'PAST_CAP') return pastCap;
  if (price.why === 'NO_RATE') return t('noRate');
  return '—';
}

/**
 * The entry against the reference, as said: with its sign — the very figure the verdict stands on, so the line's «by N bps»
 * reads off the table — rounded to the dearer side. Below zero it says the price beats the reference by more than the
 * costs; the fees are said on their own line.
 */
function entryWords(row: VenueRow, say: Say): string {
  if (row.state === 'stale') return say.t('stale');
  /* Another contract: a gap to another thing's price means nothing — its own book's figure only. */
  if (row.state === 'apart' || !row.market.ok || row.entryBps === null || row.entryUsd === null) return priceWords(row.market, say);
  return `≈ ${say.bps(bpsSigned(row.entryBps))} · ${usdUp(row.entryUsd)}`;
}

/** The fees of its market order, rounded up: never said as nothing while they are paid. */
function feesWords(row: VenueRow, { t, bps }: Say): string | null {
  if (row.feesBps === null || row.feesUsd === null) return null;
  return t('fees', { price: `${bps(bpsUp(row.feesBps))} · ${usdUp(row.feesUsd)}` });
}

/** Its price against the reference for this side: dearer, better, or at it. */
function gapWords(row: VenueRow, { t, bps }: Say): string | null {
  if (row.gapBps === null) return null;
  if (Math.abs(row.gapBps) < 0.05) return t('gap.same');
  return row.gapBps > 0 ? t('gap.dearer', { bps: bps(bpsUp(row.gapBps)) }) : t('gap.better', { bps: bps(bpsDown(row.gapBps)) });
}

/** Funding this hour for the order's side, with its dollars: what it pays rounded up, what it is paid rounded down. */
function fundingWords(row: VenueRow, { t, bps }: Say): string {
  if (row.fundingBps === null || row.fundingUsd === null) return t('funding.unknown');
  if (Math.abs(row.fundingBps) < 1e-9) return t('funding.zero');
  if (row.fundingBps > 0) return t('funding.pays', { bps: bps(bpsUp(row.fundingBps, 2)), usd: usdUp(row.fundingUsd) });
  return t('funding.gets', { bps: bps(bpsDown(row.fundingBps, 2)), usd: usdDown(row.fundingUsd) });
}

/**
 * One venue compared: its name and middle, its entry all in from the reference, the market order on its own book and its
 * price against the reference, the way picked for reference, funding this hour, depth — and «Switch», where it is the same
 * contract on the same margin.
 */
function Row({ row, here, best, why, venue, sz, ref_, wayName, say, pct }: { row: VenueRow; here: boolean; best: boolean; why: VenueWhy | null; venue: string; sz: number; ref_: number | null; wayName: string | null; say: Say; pct: (share: number, places?: number) => string }) {
  const { t } = say;
  const gap = gapWords(row, say);
  /* How far apart, as a person reads it: whole percents from ten up — «3,551%», not «3,550.553%». */
  const away = row.mid !== null && ref_ !== null ? Math.abs(row.mid / ref_ - 1) : null;
  const apart = row.state === 'apart' && away !== null ? pct(away, away >= 0.1 ? 0 : 1) : null;
  const switchable = !here && row.state !== 'apart' && row.state !== 'margin';
  return (
    <li className={`${v.row} ${best ? v.best : ''}`} data-testid="best-venue-row" data-coin={row.coin} data-here={here ? 'yes' : 'no'} data-best={best ? 'yes' : 'no'} data-state={row.state} data-market={row.market.ok ? (wayAllIn(say.bps, row.market) ?? '') : ''}>
      <span className={v.name}>
        <b>{venue}</b>
        {row.mid !== null && <small>{formatPrice(row.mid, sz)}</small>}
        {here && <em className={v.tag}>{t('tag.here')}</em>}
        {best && <em className={`${v.tag} ${v.tagBest}`}>{why ? `${t('tag.cheapest')} · ${t(`why.${why}` as `why.${VenueWhy}`)}` : t('tag.cheapest')}</em>}
        {row.state === 'margin' && <em className={`${v.tag} ${v.tagBest}`}>{say.margin(row.collateral)}</em>}
        {apart && <em className={`${v.tag} ${v.tagBest}`}>{t('tag.apart', { pct: apart })}</em>}
      </span>
      <b className={v.all} data-testid="best-venue-all-in">
        {entryWords(row, say)}
      </b>
      {row.market.ok && row.state !== 'apart' && <span className={v.facts}>{feesWords(row, say)}</span>}
      {row.market.ok && row.state !== 'apart' && <span className={v.facts}>{gap ? t('slip', { bps: say.bps(bpsUp(dearer(row.market)!.slippageBps)), gap }) : t('slipOnly', { bps: say.bps(bpsUp(dearer(row.market)!.slippageBps)) })}</span>}
      {row.way && wayName && <span className={v.facts}>{t('wayRef', { way: wayName, price: priceWords(row.way, say) })}</span>}
      <span className={v.facts}>{fundingWords(row, say)}</span>
      <span className={v.facts}>
        <span>{row.depthUsd === null ? t('depth.none') : t('depth.usd', { usd: formatUsdCompact(row.depthUsd) })}</span>
        {switchable && (
          <button type="button" className={v.go} aria-label={t('switchTo', { venue })} onClick={() => useMarket.getState().select(row.coin)} data-testid="best-venue-switch">
            {t('switch')}
          </button>
        )}
      </span>
    </li>
  );
}
