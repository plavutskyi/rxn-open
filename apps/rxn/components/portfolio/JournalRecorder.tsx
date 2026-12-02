'use client';

import { useEffect } from 'react';
import { parseL2BookSnapshot, type BookSnapshot } from '@/engine/dom-snapshot';
import { SECONDS_PAD_MS, SECONDS_TRADE_MS, type BookBar, type BookLevel } from '@/engine/journal-book';
import { chartFeed } from '@/lib/chart/feed';
import { LAST_BASIS } from '@/lib/chart/hyperliquid';
import { HEARD_STORE, trackLevels, type HeardLine, type HeardPlace } from '@/lib/portfolio/journal-heard';
import { keepHeard } from '@/lib/portfolio/journal-db';
import { info } from '@/lib/portfolio/read';
import { useMe } from '@/lib/points/me';
import { parseAccount } from '@/engine/info';

/**
 * The trader journal's ear on the trading pages: while a position is open — live or in Demo — the page holds
 * its market's trades (the same feed the chart and the tape read), so the second bars stay heard; two minutes after the
 * position is flat it reads the market's last second bars from that feed and keeps them in this browser's IndexedDB
 * with the moments it saw the position open and flat — only for a trade short enough to keep seconds; a longer one keeps
 * its Demo stops alone (`lib/portfolio/journal-heard.ts`, `journal-heard-db.ts`). The live account's positions are read as
 * anyone may read them, by its public address; Demo's from the practice account in this browser. In Demo it also keeps the stop and the
 * take-profit with the moments they stood: the practice account writes only the one that filled. Nothing is sent
 * anywhere from here: the journal takes a window when it keeps the trade.
 */

type Held = {
  place: HeardPlace;
  account: string | null;
  coin: string;
  openAt: number;
  release: () => void;
  levels: BookLevel[];
  open: Map<string, BookLevel>;
  entryBook: BookSnapshot | null;
  exitBook: BookSnapshot | null;
  flatAt: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  long: boolean;
  longTimer: ReturnType<typeof setTimeout> | null;
};

/** How often the live account's positions are read while a trading page is in sight. */
const LIVE_EVERY_MS = 15_000;

/** A page of one-second bars: 25 minutes, more than the longest trade kept with seconds and both its margins. */
const PAGE = 1_500;

/** A position held longer than this keeps no seconds: its trade is past the journal's seconds, and the margins it reads. */
const SECONDS_HELD_MS = SECONDS_TRADE_MS + 20_000;

const keep = (held: Held, bars: readonly BookBar[]) =>
  keepHeard({
    coin: held.coin,
    place: held.place,
    account: held.account,
    openAt: held.openAt,
    flatAt: held.flatAt ?? Date.now(),
    bars,
    levels: [...held.levels, ...held.open.values()],
    ...(held.entryBook ? { entryBook: held.entryBook } : {}),
    ...(held.exitBook ? { exitBook: held.exitBook } : {}),
  });

async function snapshotBook(coin: string): Promise<BookSnapshot | null> {
  try {
    const raw = await info({ type: 'l2Book', coin });
    return parseL2BookSnapshot(raw, Date.now());
  } catch {
    return null;
  }
}

async function secondsOf(coin: string): Promise<readonly BookBar[]> {
  try {
    const page = await chartFeed().source.history({ instrument: coin, resolution: { kind: 'time', unit: 'second', span: 1 }, basis: LAST_BASIS, load: 'init', timestamp: null, limit: PAGE });
    return page.bars
      .map((b): BookBar => {
        const bar = [b.t, Number(b.o), Number(b.h), Number(b.l), Number(b.c)] as const;
        const v = b.v === null ? Number.NaN : Number(b.v);
        return Number.isFinite(v) ? [...bar, v] : bar;
      })
      .filter((b) => b.slice(0, 5).every(Number.isFinite));
  } catch {
    return [];
  }
}

export default function JournalRecorder() {
  useEffect(() => {
    /* An earlier build kept the windows in the page storage the terminal keeps its own state in: given back. */
    try {
      localStorage.removeItem(HEARD_STORE);
    } catch {
      /* nothing kept, nothing to give back */
    }
    let gone = false;
    const held = new Map<string, Held>();
    const stops: (() => void)[] = [];
    const keyOf = (place: HeardPlace, coin: string) => `${place}:${coin}`;

    const finish = (key: string) => {
      const h = held.get(key);
      if (!h) return;
      held.delete(key);
      if (h.longTimer) clearTimeout(h.longTimer);
      /* A long position reads no seconds at all: its Demo stops are kept, nothing more. */
      const long = h.long || (h.flatAt ?? Date.now()) - h.openAt > SECONDS_HELD_MS;
      void (long ? Promise.resolve([]) : secondsOf(h.coin)).then((bars) => {
        h.release();
        return keep(h, bars);
      });
    };

    /** The markets now open in one place: a new one is held, one gone flat is finished two minutes later. */
    const seen = (place: HeardPlace, account: string | null, open: ReadonlyMap<string, readonly HeardLine[]>) => {
      if (gone) return;
      const now = Date.now();
      for (const [coin, lines] of open) {
        const key = keyOf(place, coin);
        let h = held.get(key);
        if (h && h.flatAt !== null) {
          /* Open again before its margin ran out: that trade is done, this is another. */
          if (h.timer) clearTimeout(h.timer);
          finish(key);
          h = undefined;
        }
        if (!h) {
          const fresh: Held = { place, account, coin, openAt: now, release: chartFeed().holdTrades(coin, () => {}), levels: [], open: new Map(), entryBook: null, exitBook: null, flatAt: null, timer: null, long: false, longTimer: null };
          void snapshotBook(coin).then((snap) => {
            if (!gone && snap && !fresh.entryBook) fresh.entryBook = snap;
          });
          /* Past the journal's seconds the market's trades are let go: a longer position keeps none. */
          fresh.longTimer = setTimeout(() => {
            fresh.long = true;
            fresh.release();
            fresh.release = () => {};
          }, SECONDS_HELD_MS);
          h = fresh;
          held.set(key, h);
        }
        if (place === 'demo') {
          const tracked = trackLevels(h.levels, h.open, lines, now);
          h.levels = [...tracked.levels];
          h.open = new Map(tracked.open);
        }
      }
      for (const [key, h] of held) {
        if (h.place !== place || open.has(h.coin) || h.flatAt !== null) continue;
        h.flatAt = now;
        h.levels = [...h.levels, ...h.open.values()];
        h.open = new Map();
        void snapshotBook(h.coin).then((snap) => {
          if (!gone && snap && !h.exitBook) h.exitBook = snap;
        });
        h.timer = setTimeout(() => finish(key), SECONDS_PAD_MS + 5_000);
      }
    };

    void import('@/lib/practice/store').then(({ usePractice }) => {
      if (gone) return;
      const read = () => {
        const books = usePractice.getState().books;
        const open = new Map<string, readonly HeardLine[]>();
        for (const [coin, book] of Object.entries(books)) {
          if (book?.position && Number(book.position.size) !== 0) open.set(coin, book.lines.map((l) => ({ id: l.id, role: l.role, trigger: l.trigger })));
        }
        seen('demo', null, open);
      };
      read();
      stops.push(usePractice.subscribe(read));
    });

    /* Live: the account the page has open (its public address), its positions as Hyperliquid answers anyone — read every
       few seconds while the page is in sight; the trading code keeps its own reads. */
    if (process.env.NEXT_PUBLIC_RXN_TRADING === 'on') {
      const read = async () => {
        const who = useMe.getState().address?.toLowerCase() ?? null;
        if (gone || !who || document.hidden) return;
        const account = parseAccount(await info({ type: 'clearinghouseState', user: who }).catch(() => null));
        if (!account || gone) return;
        seen('live', who, new Map(account.positions.filter((p) => p.size !== 0).map((p) => [p.coin, []] as const)));
      };
      void read();
      const timer = setInterval(() => void read(), LIVE_EVERY_MS);
      stops.push(() => clearInterval(timer));
    }

    return () => {
      gone = true;
      for (const stop of stops) stop();
      /* Leaving the page: what was heard so far is kept, as far as it goes. */
      for (const [key, h] of held) {
        if (h.timer) clearTimeout(h.timer);
        if (h.longTimer) clearTimeout(h.longTimer);
        if (h.flatAt !== null) finish(key);
        else h.release();
      }
    };
  }, []);
  return null;
}
