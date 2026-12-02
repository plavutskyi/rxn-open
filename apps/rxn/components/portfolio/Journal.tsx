'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { runFacts, runOfOrder, type AlgoRun } from '../../engine/algo-journal.ts';
import { receiptsOf, type Receipt, type ReceiptFill } from '../../engine/receipt.ts';
import { useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { readReceiptFills } from '@/lib/portfolio/read';
import { useAlgoRuns } from '@/lib/portfolio/algo-runs';
import { useJournalView } from '@/lib/portfolio/journal-view';
import { useReceipts } from '@/lib/portfolio/receipts';
import { priceWord } from '@/lib/portfolio/view';
import { AlgoRunList, JournalTabs } from './AlgoJournal';
import { ReceiptList, type PriceOf } from './Receipt';
import type { ReplayOwner } from '../replay/ReplayButton';
import s from './receipt.module.css';

/**
 * The Journal's «Trades»: the person's own trades with the market at each entry — their own chunk, fetched only
 * where the build names `RXN_JOURNAL`; anywhere else the Journal is as it was.
 */
const TraderJournalList = process.env.NEXT_PUBLIC_RXN_JOURNAL === 'on' ? dynamic(() => import('./TraderJournal').then((m) => m.TraderJournalList), { ssr: false }) : null;

/** A clock for what changes with time alone: an order that only takes, past its moment, filled nothing. */
export function useNow(every = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(tick);
  }, [every]);
  return now;
}

/** A market's price with its own decimals, as the desk writes it. */
export function useDeskPrice(): PriceOf {
  const known = useMarket((st) => st.known);
  return (coin, value) => formatPrice(value, known[coin]?.szDecimals ?? 4);
}

/** Hyperliquid's `userFills` answers at most this many: an account with as many may have older fills unread. */
export const FILLS_SERVED = 2_000;

/** An algorithm's order's run, for its receipt: by its child order, a TWAP's key, its tag. */
export function runOfReceipt(runs: readonly AlgoRun[]): (receipt: Receipt) => string | null {
  return (receipt) => runOfOrder(runs, receipt.key, receipt.coin, receipt.at)?.id ?? null;
}

/**
 * The Journal's two lists for a set of fills: the orders' receipts and the algorithms' runs — a receipt of an
 * algorithm's order opens its run. `runs` — the runs of this account (or of practice); `from` — the fills read start
 * there, when the read was capped.
 */
export function JournalLists({ receipts, runs, fills, place, account = null, from = null, price, practice = false, compact = false, framed = false, trades }: { receipts: readonly Receipt[]; runs: readonly AlgoRun[]; fills: readonly ReceiptFill[]; place: 'live' | 'practice'; account?: string | null; from?: number | null; price: PriceOf; practice?: boolean; compact?: boolean; framed?: boolean; trades?: Readonly<{ label: string; body: ReactNode }> }) {
  const now = useNow();
  const show = useJournalView((st) => st.show);
  const facts = useMemo(() => runFacts({ runs, fills, place, account, now: Math.max(now, Date.now()), from }), [runs, fills, place, account, now, from]);
  const mine = useMemo(() => facts.map((x) => x.run), [facts]);
  return (
    <JournalTabs
      count={facts.length}
      framed={framed}
      trades={trades}
      orders={<ReceiptList receipts={receipts} price={price} practice={practice} compact={compact} framed={framed} runOf={runOfReceipt(mine)} onRun={show} />}
      runs={<AlgoRunList facts={facts} fills={fills} runs={mine} price={price} practice={practice} compact={compact} framed={framed} />}
    />
  );
}

/** A new promise's order is read for again this long after the last read, at the soonest (`userFills` weighs 20). */
const REREAD_MS = 20_000;
/** …and a few seconds after the promise: its fills land on Hyperliquid's record within them. */
const SETTLE_MS = 8_000;

/**
 * rxn.gg/portfolio's Journal: the account's fills set against the promises this device kept at each press —
 * read only, whoever's account it is; a promise kept on another device is not here, and the receipt says so. The fills
 * are read when the tab opens, each one apart (`aggregateByTime` off, as the terminal reads them: the `cloid`, the taker
 * flag and the TWAP of every fill as Hyperliquid answers them); `open` — the `cloid`s of the open orders the page read at
 * `openAt`, null unread. A promise made after a read (another tab's) is never judged by it: it waits, and its fills are
 * read again a moment later.
 */
export function PortfolioJournal({ address, open, openAt, own = null }: { address: string; open: ReadonlySet<string> | null; openAt: number; own?: ReplayOwner | null }) {
  const t = useT('portfolio');
  const tj = useT('journal');
  /* The person's own trades, first, where the build has them: they stand on their own read, not the receipts'. */
  const trades = TraderJournalList ? { label: tj('tab'), body: <TraderJournalList address={address} own={own} /> } : undefined;
  const promises = useReceipts((st) => st.promises);
  const runs = useAlgoRuns((st) => st.runs);
  const now = useNow();
  const [read, setRead] = useState<Readonly<{ fills: readonly ReceiptFill[] | 'unread'; at: number }> | null>(null);
  const [ask, setAsk] = useState(0);
  useEffect(() => setRead(null), [address]);
  useEffect(() => {
    let live = true;
    const at = Date.now();
    void readReceiptFills(address)
      .then((fills) => live && setRead({ fills: fills ?? 'unread', at }))
      .catch(() => live && setRead({ fills: 'unread', at }));
    return () => {
      live = false;
    };
  }, [address, ask]);
  /* The newest promise of this account: one made after the last read asks for the fills again. */
  const newest = useMemo(() => Math.max(0, ...promises.filter((p) => p.place === 'live' && p.account === address.toLowerCase()).map((p) => p.at)), [promises, address]);
  useEffect(() => {
    if (!read || read.fills === 'unread' || newest < read.at) return;
    const timer = setTimeout(() => setAsk((n) => n + 1), Math.max(SETTLE_MS, read.at + REREAD_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [newest, read]);
  const receipts = useMemo(() => {
    if (!read || read.fills === 'unread') return null;
    const fills = read.fills;
    const from = fills.length >= FILLS_SERVED ? Math.min(...fills.map((f) => f.time)) : null;
    return receiptsOf({ promises, fills, place: 'live', account: address, now: Math.max(now, Date.now()), from, open, readAt: Math.min(read.at, openAt || read.at) });
  }, [promises, read, address, now, open, openAt]);
  if (read?.fills === 'unread') {
    const unread = <p className={s.empty}>{t('unread')}</p>;
    return trades ? <JournalTabs count={0} framed orders={unread} runs={unread} trades={trades} /> : unread;
  }
  if (!receipts || !read || typeof read.fills === 'string') {
    const busy = <p className={s.empty} aria-busy="true" />;
    return trades ? <JournalTabs count={0} framed orders={busy} runs={busy} trades={trades} /> : busy;
  }
  const price: PriceOf = (_coin, value) => priceWord(value);
  const fills = read.fills;
  return <JournalLists receipts={receipts} runs={runs} fills={fills} place="live" account={address} from={fills.length >= FILLS_SERVED ? Math.min(...fills.map((f) => f.time)) : null} price={price} framed trades={trades} />;
}
