'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import type { ScreenWords } from '@/lib/landing-screen';
import { BoardFrame, CountsFrame, PredictionsFrame, RiskFrame, TickerFrame } from './frames';
import { HeroScreen, ScreenWordsContext } from './Screen';

/**
 * Where the front page's live parts stand (the landing 3): the frame the server drew, then — once the part is within a
 * screen or so and the browser is idle — the live code (`live.tsx`, one chunk, `ssr: false`). The first paint carries
 * none of the market's code: the hero desk's figures come a moment after the words.
 */

function later<P extends object>(pick: (m: typeof import('./live')) => ComponentType<P>, frame: () => ReactNode) {
  return dynamic(() => import('./live').then(pick), { ssr: false, loading: frame });
}

const HeroDeskLive = later((m) => m.HeroDesk, () => <HeroScreen data={null} />);
const TickerLive = later((m) => m.Ticker, () => <TickerFrame items={null} />);
const CountsLive = later((m) => m.Counts, () => <CountsFrame counts={null} />);
const BoardLive = later((m) => m.Board, () => <BoardFrame rows={null} />);
const RiskLive = later((m) => m.Risk, () => <RiskFrame quote={null} />);
// The Predictions card's event: the tab's read, a chunk of its own — the market's code never rides with it.
const PredictionsLive = dynamic(() => import('./live-predictions').then((m) => m.PredictionsMini), { ssr: false, loading: () => <PredictionsFrame state={{ kind: 'loading' }} /> });

/** Whether the box has come near and the browser has had an idle moment since. */
function useNear(margin: string) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let idle: number | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || idle !== null) return;
        io.disconnect();
        const go = () => setNear(true);
        idle = typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 600);
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (idle !== null) (typeof window.cancelIdleCallback === 'function' ? window.cancelIdleCallback : window.clearTimeout)(idle);
    };
  }, [margin]);
  return { box, near };
}

function Slot({ live: Live, frame, margin = '600px 0px', style }: { live: ComponentType; frame: ReactNode; margin?: string; style?: CSSProperties }) {
  const { box, near } = useNear(margin);
  return (
    <div ref={box} style={style}>
      {near ? <Live /> : frame}
    </div>
  );
}

/** The hero's screen: its words from the server, handed to the frame and to the live screen alike. */
export const HeroDeskSlot = ({ words }: { words: ScreenWords }) => (
  <ScreenWordsContext.Provider value={words}>
    <Slot live={HeroDeskLive} frame={<HeroScreen data={null} />} margin="0px" />
  </ScreenWordsContext.Provider>
);
export const TickerSlot = () => <Slot live={TickerLive} frame={<TickerFrame items={null} />} margin="0px" />;
export const CountsSlot = () => <Slot live={CountsLive} frame={<CountsFrame counts={null} />} />;
export const BoardSlot = () => <Slot live={BoardLive} frame={<BoardFrame rows={null} />} />;
/** The risk card's buttons and figures stand at the card's foot, as the frame's own column. */
export const RiskSlot = () => <Slot live={RiskLive} frame={<RiskFrame quote={null} />} style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }} />;
/** The Predictions card's live event at the card's foot, over its link. */
export const PredictionsSlot = () => <Slot live={PredictionsLive} frame={<PredictionsFrame state={{ kind: 'loading' }} />} style={{ marginTop: 'auto' }} />;
