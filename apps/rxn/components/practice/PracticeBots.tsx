'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { dropBot, usePracticeBots } from '@/lib/practice/bot-store';
import { botTotals, botUsed, runBots, startPracticeBot, stopPracticeBot } from '@/lib/practice/bots';
import { startPracticeGuard, startPracticeLegs, stopPracticeLegs } from '@/lib/practice/bots-next';
import { funding30 } from '@/lib/practice/history';
import { HYPERLIQUID_BASE_MAKER_RATE, practiceFees, practiceOpens, RXN_PRACTICE_ALGO_RATE, RXN_PRACTICE_RATE } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import { usePaperAlgos } from '@/lib/practice/algo-store';
import { DcaPanel, Seg, TrendPanel, type BotStart } from '../bots/BotPanels';
import { GuardPanel, LegsPanel } from '../bots/NextPanels';
import { useBotForm, type Algo } from '../bots/form';
import { PracticePaperAlgo } from './PracticeAlgos';
import { PracticeGrid } from './PracticeGrid';
import { usePracticeMarket } from './hooks';

/* The runner comes with practice's own code: a bot kept from the last visit goes on as soon as practice is back. */
runBots();

const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * «Algo» in the practice ticket: the grid, DCA and Trend on the market's live paper book — no money,
 * Hyperliquid's live prices, Hyperliquid's fees and RXN's on each fill, and the limits a live run would sign.
 */
export function PracticeAlgo() {
  const t = useT('bots');
  const ta = useT('algos');
  const tn = useT('botsNext');
  const algo = useBotForm((st) => st.algo);
  const coin = useMarket((st) => st.coin);
  const gridHere = usePracticeGrid((st) => st.grids[coin] ?? null);
  const botHere = usePracticeBots((st) => st.bots[coin] ?? null);
  const paperHere = usePaperAlgos((st) => st.algos[coin] ?? null);
  /* What runs here is what the tab shows first. */
  const shown: Algo = gridHere ? 'grid' : botHere ? botHere.kind : paperHere ? paperHere.kind : algo;
  return (
    <>
      <Seg<Algo>
        label={t('choose')}
        items={[
          ['grid', t('grid')],
          ['dca', t('dca')],
          ['trend', t('trend')],
          ['earnings', tn('earnings')],
          ['legs', tn('legs')],
          ['chase', ta('kind.chase')],
          ['twap', ta('kind.twap')],
        ]}
        value={shown}
        onChange={(next) => useBotForm.getState().pick(next)}
      />
      {shown === 'grid' ? <PracticeGrid /> : shown === 'chase' || shown === 'twap' ? <PracticePaperAlgo kind={shown} /> : shown === 'earnings' || shown === 'legs' ? <PracticeNext kind={shown} /> : <PracticeBot kind={shown} />}
    </>
  );
}

/**
 * What runs on this market in practice, out of «Algo»: on a phone, where «Algo» starts nothing, the panel of
 * the grid, the bot or the algorithm that runs here — its figures and its Stop, or, once over, its result until it is
 * dismissed. The same panels as «Algo»'s, without the choice that starts one. Nothing while nothing is here.
 */
export function PracticeRunning() {
  const coin = useMarket((st) => st.coin);
  const gridHere = usePracticeGrid((st) => st.grids[coin] ?? null);
  const botHere = usePracticeBots((st) => st.bots[coin] ?? Object.values(st.bots).find((b) => b.kind === 'legs' && b.other === coin) ?? null);
  const paperHere = usePaperAlgos((st) => st.algos[coin] ?? null);
  if (gridHere) return <PracticeGrid />;
  if (botHere) return botHere.kind === 'dca' || botHere.kind === 'trend' ? <PracticeBot kind={botHere.kind} /> : <PracticeNext kind={botHere.kind} />;
  if (paperHere) return <PracticePaperAlgo kind={paperHere.kind} />;
  return null;
}

function PracticeBot({ kind }: { kind: 'dca' | 'trend' }) {
  const coin = useMarket((st) => st.coin);
  const market = usePracticeMarket(coin);
  const price = useMarket((st) => st.ctx[coin]?.midPx ?? st.ctx[coin]?.markPx ?? st.mids[coin] ?? null);
  const mark = useMarket((st) => st.ctx[coin]?.markPx ?? null);
  const fundingNow = useMarket((st) => st.ctx[coin]?.funding ?? null);
  const replay = usePractice((st) => st.replay?.coin === coin);
  const equity = usePractice((st) => st.account.equity);
  const paper = usePractice((st) => st.books[coin] ?? null);
  const bots = usePracticeBots((st) => st.bots);
  const gridHere = usePracticeGrid((st) => st.grids[coin] ?? null);
  const [avg, setAvg] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    setAvg(null);
    void funding30(coin).then((v) => on && setAvg(v));
    return () => {
      on = false;
    };
  }, [coin]);
  if (!market) return null;
  const here = bots[coin];
  const bot = here && (here.kind === 'dca' || here.kind === 'trend') && here.kind === kind ? here : null;
  const px = (v: number | null) => (v === null || !Number.isFinite(v) || v <= 0 ? '—' : formatPrice(v, market.szDecimals));
  const fees = practiceFees();
  const runs = Object.values(bots)
    .filter((b) => b.status !== 'stopped')
    .map((b) => ({ mandate: b.mandate }));
  const blocked = !practiceOpens(coin) ? 'MARKET' : replay ? 'REPLAY' : !paper ? 'NO_BOOK' : gridHere && gridHere.state !== 'stopped' ? 'RUNNING' : !paper.flat && !bot ? 'NOT_FLAT' : null;
  const props = {
    coin,
    name: coinName(coin),
    szDecimals: market.szDecimals,
    price,
    rates: { maker: fees.grid, taker: fees.taker, venueMaker: HYPERLIQUID_BASE_MAKER_RATE, venueTaker: fees.hyperliquidTaker, rxnMaker: RXN_PRACTICE_ALGO_RATE, rxnTaker: RXN_PRACTICE_RATE },
    funding30: avg,
    fundingNow,
    equity,
    runs,
    bot,
    totals: bot ? { ...botTotals(bot, paper, bot.status === 'stopped' ? (bot.final?.mark ?? null) : mark), used: botUsed(bot, paper, mark) } : null,
    blocked,
    px,
    onStart: (start: BotStart) => startPracticeBot(start),
    onStop: () => stopPracticeBot(coin),
    onDismiss: () => dropBot(coin),
  };
  return kind === 'dca' ? <DcaPanel key={coin} {...props} /> : <TrendPanel key={coin} {...props} />;
}

/**
 * Earnings Guard and two legs in practice: a guard on a stock's HIP-3 perp — a rehearsal position of its own —
 * and a pair on two of Hyperliquid's own perps, the first leg the ticket's market.
 */
function PracticeNext({ kind }: { kind: 'earnings' | 'legs' }) {
  const coin = useMarket((st) => st.coin);
  const known = useMarket((st) => st.known[coin] ?? null);
  const replay = usePractice((st) => st.replay?.coin === coin);
  const equity = usePractice((st) => st.account.equity);
  const paper = usePractice((st) => st.books[coin] ?? null);
  const bots = usePracticeBots((st) => st.bots);
  const gridHere = usePracticeGrid((st) => st.grids[coin] ?? null);
  if (!known) return null;
  const here = bots[coin] ?? Object.values(bots).find((b) => b.kind === 'legs' && b.other === coin) ?? null;
  const px = (v: number | null, c: string = coin) => (v === null || !Number.isFinite(v) || v <= 0 ? '—' : formatPrice(v, useMarket.getState().known[c]?.szDecimals ?? known.szDecimals));
  const dismiss = () => here && dropBot(here.coin);
  if (kind === 'earnings') {
    const bot = here && here.kind === 'earnings' ? here : null;
    const blocked = gridHere && gridHere.state !== 'stopped' ? 'RUNNING' : here && here.kind !== 'earnings' && here.status !== 'stopped' ? 'RUNNING' : null;
    return <GuardPanel key={coin} coin={coin} szDecimals={known.szDecimals} equity={equity} bot={bot} blocked={blocked} px={px} onStart={(start) => startPracticeGuard(start)} onStop={() => bot && stopPracticeBot(bot.coin)} onDismiss={dismiss} />;
  }
  const bot = here && here.kind === 'legs' ? here : null;
  const blocked = !practiceOpens(coin) ? 'MARKET' : replay ? 'REPLAY' : !paper ? 'NO_BOOK' : gridHere && gridHere.state !== 'stopped' ? 'RUNNING' : here && here.kind !== 'legs' && here.status !== 'stopped' ? 'RUNNING' : !paper.flat && !bot ? 'NOT_FLAT' : null;
  return <LegsPanel key={coin} coin={coin} szDecimals={known.szDecimals} equity={equity} bot={bot} blocked={blocked} px={px} onStart={(start) => startPracticeLegs(start)} onStop={() => bot && stopPracticeLegs(bot.coin)} onDismiss={dismiss} />;
}
