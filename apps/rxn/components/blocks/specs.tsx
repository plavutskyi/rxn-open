import type { ReactNode } from 'react';
import { DEFAULT_LOCALE } from '@/i18n/config';
import type { Messages } from '@/i18n/messages';
import desk from '@/i18n/messages/en/desk';
import { translator, type T } from '@/i18n/t';
import { BLOCK_MIN, BLOCK_SIZE, ladderId, type BlockId, type ExtraChartId } from '@/lib/blocks';
import type { ExtraChartSlot } from '@/lib/chart/multi';
import { marketName } from '@/lib/market/hyperliquid';
import { usePinned } from '../scalp/pinned';
import type { WindowSpec } from '@/lib/window/store';
import { BlockGlyph } from './glyphs';
import { BookBlock, ChartBlock, ExtraChartBlock, FundingBlock, JournalBlock, LadderBlock, MarketsBlock, PositionsBlock, TradeBlock } from './Blocks';

/** One drawing function per block, made once: a new title never draws a block's contents again. */
const RENDERS: Readonly<Record<BlockId, () => ReactNode>> = {
  chart: () => <ChartBlock />,
  book: () => <BookBlock />,
  trade: () => <TradeBlock />,
  positions: () => <PositionsBlock />,
  markets: () => <MarketsBlock />,
  funding: () => <FundingBlock />,
  journal: () => <JournalBlock />,
};

const ICONS: Readonly<Record<BlockId, ReactNode>> = {
  chart: <BlockGlyph id="chart" />,
  book: <BlockGlyph id="book" />,
  trade: <BlockGlyph id="trade" />,
  positions: <BlockGlyph id="positions" />,
  markets: <BlockGlyph id="markets" />,
  funding: <BlockGlyph id="funding" />,
  journal: <BlockGlyph id="journal" />,
};

/**
 * The words of a caller that has none of the page's (`useT('desk')`): English, the source — the desk's own words only,
 * so the page's code never carries the whole dictionary (the page's own words come with the page).
 */
const ENGLISH: T<'desk'> = translator(DEFAULT_LOCALE, { desk } as unknown as Messages, 'desk');

/** A block's head in the page's language: its name — the chart and the funding with the market they show. */
export function blockTitle(id: BlockId, market: string, t: T<'desk'> = ENGLISH): string {
  if (id === 'chart' || id === 'funding') return t(`titles.${id}`, { market });
  return t(`blocks.${id}`);
}

/**
 * A block as the frame takes it, for the market on screen (`BTC-USD`); `coin` is what its own page needs (`BTC`). `t` —
 * the page's words (`useT('desk')`) for the block's head.
 */
export function blockSpec(id: BlockId, market: string, coin: string, t: T<'desk'> = ENGLISH): WindowSpec {
  return { id, title: blockTitle(id, market, t), icon: ICONS[id], render: RENDERS[id], min: BLOCK_MIN[id], size: BLOCK_SIZE[id], detach: { market: coin } };
}

/** One drawing function per extra chart slot (`chart:2`..`chart:4`), created once so title updates never remount candles. */
const extraChartRenders: Readonly<Record<ExtraChartSlot, () => ReactNode>> = {
  2: () => <ExtraChartBlock slot={2} />,
  3: () => <ExtraChartBlock slot={3} />,
  4: () => <ExtraChartBlock slot={4} />,
};

/** An additional independent chart window (`chart:2`..`chart:4`) for Multi-chart 2×2 and «+ Add chart». */
export function extraChartSpec(slot: ExtraChartSlot, coin: string, t: T<'desk'> = ENGLISH): WindowSpec {
  const id: ExtraChartId = `chart:${slot}`;
  return {
    id,
    title: t('titles.chart', { market: marketName(coin) }),
    icon: ICONS.chart,
    render: extraChartRenders[slot],
    min: BLOCK_MIN.chart,
    size: BLOCK_SIZE.chart,
    detach: { market: coin },
  };
}

/** One drawing function per pinned market's ladder, made once: its window never draws its contents again for a new title. */
const ladderRenders = new Map<string, () => ReactNode>();

/**
 * A pinned market's ladder as the frame takes it (`book:<coin>`, the desk of trading ladders): a window of its own, as
 * large as the book block, that goes out onto another monitor with its market; closed by its frame, the market is unpinned.
 */
export function ladderSpec(coin: string, t: T<'desk'> = ENGLISH): WindowSpec {
  let render = ladderRenders.get(coin);
  if (!render) ladderRenders.set(coin, (render = () => <LadderBlock coin={coin} />));
  return { id: ladderId(coin), title: t('titles.ladder', { market: marketName(coin) }), icon: ICONS.book, render, min: BLOCK_MIN.book, size: BLOCK_SIZE.book, detach: { market: coin }, onClose: () => usePinned.getState().unpin(coin) };
}
