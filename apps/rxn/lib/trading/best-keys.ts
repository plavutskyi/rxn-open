import type { BookView } from '../book/feed.ts';
import { chartFeed } from '../chart/feed.ts';
import { useMarket } from '../market/store.ts';
import { useForm } from './form-store.ts';
import { bestOrderOf, type TopHeard } from './hotkeys.ts';
import { useTrading } from './store.ts';
import { heldTerms, type DepthBook } from './tools/quote.ts';
import type { OrderRequest, ToolOutcome } from './tools/types.ts';
import { say } from './words.ts';

/**
 * The keys at the best price (`RXN_SPEED`): a buy at the best bid, a sell at the best ask, on the market on
 * screen — one post-only limit of the ticket's size a press (`bestOrderOf` in `hotkeys.ts` says what goes or why not).
 * The terminal's keys (`components/trading/Hotkeys.tsx`) call it only with one-click on, as every key of theirs.
 *
 * The order goes the way the smart order's Passive goes: `useTrading.place` with the top it was pressed on
 * (`rest`), so the tools price it from that top and the very middle their own check reads — the engine's `passivePrice`
 * — and the receipt is priced the same. Nothing of the order's path is changed here.
 *
 * The top is the book's as this page hears it: the first press on a market starts following that market's book (the
 * one every block of the market holds already — the press reads it at once) and keeps following it while the keys are
 * pressed; a minute after the last press, or on another market, it lets it go.
 */

/** How long after the last press the market's book is still followed. */
const FOLLOW_MS = 60_000;

type Followed = { coin: string; top: TopHeard | null; view: BookView | null; release: () => void; idle: ReturnType<typeof setTimeout> | null };
let followed: Followed | null = null;

function letGo(): void {
  if (!followed) return;
  if (followed.idle !== null) clearTimeout(followed.idle);
  followed.release();
  followed = null;
}

/** The market's top as the page hears it now, following its book from this press on. */
function topOf(coin: string): Followed {
  if (followed?.coin !== coin) {
    letGo();
    const entry: Followed = { coin, top: null, view: null, release: () => {}, idle: null };
    followed = entry;
    /* The book every block of the market holds: the last one comes at once when there is one, then every change. The one
       that comes at once was heard before: it is as old as the venue stamped it, never newer than now. */
    let first = true;
    entry.release = chartFeed().holdBook(coin, 'full', (view) => {
      const now = Date.now();
      entry.view = view;
      entry.top = { bid: view.top?.bid?.price ?? view.book.bids[0]?.price ?? null, ask: view.top?.ask?.price ?? view.book.asks[0]?.price ?? null, at: first ? Math.min(now, Math.max(view.top?.time ?? 0, view.depthAt)) : now };
    });
    first = false;
  }
  const entry = followed!;
  if (entry.idle !== null) clearTimeout(entry.idle);
  entry.idle = setTimeout(letGo, FOLLOW_MS);
  return entry;
}

const REFUSED = { RISK: 'hotkeys.bestRisk', NO_PRICE: 'problem.NO_PRICE', STALE: 'problem.STALE', NO_AMOUNT: 'hotkeys.noAmount' } as const;

/**
 * What an order asks before it goes, and hears once it came back: the person's own rules where the ticket keeps them
 * — passed in by the terminal's keys; none — it goes.
 */
export type OrderAsk = Readonly<{ lets: (request: OrderRequest, book: DepthBook | null) => boolean; sent: (request: OrderRequest, ok: boolean) => void }>;
const NO_ASK: OrderAsk = { lets: () => true, sent: () => {} };

/** One press of a key at the best price: a buy at the best bid (`long`) or a sell at the best ask (`short`). */
export function bestFromKey(side: 'long' | 'short', ask: OrderAsk = NO_ASK): void {
  const trading = useTrading.getState();
  const coin = useMarket.getState().coin;
  const market = trading.markets?.find((m) => m.coin === coin);
  const seen = topOf(coin);
  if (!market) return trading.tell(say('problem.NO_PRICE'));
  const verdict = bestOrderOf({ side, coin, form: useForm.getState().form, market, held: heldTerms(trading.account, coin), top: seen.top, live: chartFeed().socketUp(), now: Date.now() });
  if (!verdict.ok) return trading.tell(say(REFUSED[verdict.why]));
  const book = seen.view?.book ?? null;
  if (!ask.lets(verdict.request, book)) return;
  void trading.place(verdict.request, { book, rest: verdict.rest }).then((outcome: ToolOutcome | null) => ask.sent(verdict.request, outcome?.ok === true));
}
