'use client';

import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useT } from '@/i18n/client';
import { symbolOf } from '@/lib/market/classes';
import { usePractice } from '@/lib/practice/store';
import { usd } from '../practice/hooks';
import { pnlTone } from '@/lib/pnl';
import { Ask } from './Ask';
import { PAPER_CLOSE_MS, PAPER_SAID_MS, paperRejections, practiceFirst, practiceHeld, practiceOpen, type FirstTab } from './strip';
import s from './phone.module.css';

/**
 * A position on the market on screen, as the strip shows it; `pnlText` — the P/L as the place it comes from writes it,
 * `roeText` — its return on the margin, where that place counts one (`+7.38%`).
 */
export type HeldPosition = Readonly<{ size: number; leverage: number | null; pnl: number | null; pnlText?: string; roeText?: string }>;

/**
 * The strip's Close: what a tap on it does (it asks first, always), whether a close is under way (`closing`),
 * whether it can be tapped now (`off`), and, for a few seconds, the words of the last one that did not go (`failed`) and
 * of the last one that went (`done`, for a screen reader).
 */
export type StripClose = Readonly<{ onClose: () => void; closing?: boolean; off?: boolean; failed?: string | null; done?: string | null }>;

/** A position's size as its card in Positions writes it: every figure of it, no float tail — never rounded to fit. */
const wholeSize = (size: number) => String(Number(Math.abs(size).toFixed(8)));

/**
 * The open position on the market on screen, over Long and Short: its side and leverage, its size, its P/L and
 * the P/L's percent — one line, its body a tap to the positions — and at its end its Close: a thumb's 44 px,
 * a quiet outline beside Short's red, one question, then the whole position at the market. Where the RXN key here no
 * longer works, the end holds the way to turn trading on again (`turnOn`) instead. Nothing while nothing is held. The
 * live account's comes through the trading door (`../trading/PhonePosition.tsx`); Demo's from practice's own books
 * (`PracticePosition`).
 *
 * Close never turns `disabled` while it closes — the focus a question hands back to it stays there. What a close says —
 * why it did not go, or that it went — a screen reader hears from a line that outlives the strip; once a close took the
 * position and the strip with it, the focus left on the page goes to `onClosed` (the positions' tab), not the page's top.
 */
export function PositionStrip({ held, coin, market, onOpen, close = null, turnOn = null, onClosed }: { held: HeldPosition | null; coin: string; market: string; szDecimals: number; onOpen: () => void; close?: StripClose | null; turnOn?: (() => void) | null; onClosed?: () => void }) {
  const t = useT('desk');
  const words = useT('phone');
  const shown = held !== null && held.size !== 0;
  const done = close?.done ?? null;
  const handOff = useRef(onClosed);
  handOff.current = onClosed;
  useEffect(() => {
    if (shown || done === null) return;
    const now = document.activeElement;
    if (now === null || now === document.body) handOff.current?.();
  }, [shown, done]);
  const failed = close?.failed ?? null;
  /* One node from the strip's first drawing to its last, at the same place: a live region is heard only when it changes. */
  const said = close ? (
    <span className={s.srOnly} role="status" data-strip-said="">
      {failed ?? done ?? ''}
    </span>
  ) : null;
  if (!held || held.size === 0)
    return (
      <>
        {null}
        {said}
      </>
    );
  const long = held.size > 0;
  const sideWord = long ? t('phone.long') : t('phone.short');
  const size = `${wholeSize(held.size)} ${symbolOf(coin)}`;
  const pnl = held.pnlText ?? (held.pnl === null ? '—' : usd(held.pnl, true));
  /* Positions' own threshold: under half a cent the P/L is neither green nor red. */
  const tone = pnlTone(held.pnl);
  return (
    <>
      <div className={s.held} data-position-strip="" data-coin={coin}>
        <button type="button" className={s.heldBody} onClick={onOpen} aria-label={words('position.label', { market, side: `${sideWord} ${size}`, pnl })}>
          <span className={`${s.heldSide} ${long ? s.up : s.down}`}>
            {sideWord}
            {held.leverage ? ` ${held.leverage}×` : ''}
          </span>
          {/* A close that did not go says why in the line's place for a few seconds; the position stays, and so does Close. */}
          {failed ? (
            <span className={s.heldFailed} data-strip-failed="">
              {failed}
            </span>
          ) : (
            <>
              {/* The figure whole, always; where the line is short the coin's name gives way first — the market is named at the top. */}
              <span className={s.heldSize}>
                <span>{wholeSize(held.size)}</span>
                <span>{symbolOf(coin)}</span>
              </span>
              <b className={`${s.heldPnl} ${tone === 'up' ? s.up : tone === 'down' ? s.down : ''}`}>
                <span data-pnl="">{pnl}</span>
                {held.roeText && <span className={s.heldRoe}>{held.roeText}</span>}
              </b>
            </>
          )}
          {/* The arrow says «more» where the strip's end holds nothing; with a button there, the room is the size's. */}
          {!close && !turnOn && (
            <svg className={s.heldGo} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M6 3.5L10.5 8 6 12.5" />
            </svg>
          )}
        </button>
        {/* While it closes, Close keeps its width — the line does not jump — and turns round in place of its word. */}
        {close && (
          <button type="button" className={s.heldClose} data-strip-close="" aria-disabled={close.off ? true : undefined} aria-busy={close.closing ? true : undefined} onClick={close.off ? undefined : close.onClose} aria-label={close.closing ? words('position.closing') : words('position.closeLabel', { coin: symbolOf(coin) })}>
            <span>{words('position.close')}</span>
          </button>
        )}
        {!close && turnOn && (
          <button type="button" className={`${s.heldClose} ${s.heldTurnOn}`} data-strip-turn-on="" onClick={turnOn}>
            <span>{words('position.turnOn')}</span>
          </button>
        )}
      </div>
      {said}
    </>
  );
}

/** Demo's paper close: practice's engine, here already while Demo is on (`PracticeFrame`) — whether the paper account took it. */
const closePaper = (coin: string): Promise<boolean> =>
  import('@/lib/practice/engine')
    .then((m) => m.closePosition(coin).ok)
    .catch(() => false);

/**
 * Demo's position on the market on screen: its paper book's, the P/L at the mark as every place of practice counts it.
 * Its Close asks as Live's does — in the phone's own question (`Ask.tsx`), for a build that does not trade has Demo too —
 * then closes the paper position at the market, as the position's own Close in Demo's account does. A refusal is said
 * by practice's own line at the foot, and gives Close back at once: the paper account's answer turned it away, or its
 * journal says it turned the close away at its price. A close that went is said for a screen reader, as Live's is.
 */
export function PracticePosition(props: { coin: string; market: string; szDecimals: number; onOpen: () => void; onClosed?: () => void }) {
  const words = useT('phone');
  const book = usePractice((st) => (st.replay?.coin === props.coin ? st.replayState : st.books[props.coin]) ?? null);
  const rejections = usePractice((st) => paperRejections(st.ledger, props.coin));
  const p = book?.position ?? null;
  const [asking, setAsking] = useState(false);
  /* The close out on paper: the size it closes, and how many of this market's orders were turned away when it went. */
  const [out, setOut] = useState<Readonly<{ size: string; rejections: number }> | null>(null);
  const [done, setDone] = useState<string | null>(null);
  /* The position gone — closed here, by its TP or SL, liquidated — takes the question and the wait with it; gone while a
     close from here was out, it is that close's. */
  const gone = p === null;
  useEffect(() => {
    if (!gone) return;
    setAsking(false);
    if (!out) return;
    setDone(words('position.closed', { size: out.size, coin: symbolOf(props.coin) }));
    setOut(null);
  }, [gone, out, words, props.coin]);
  /* The paper fill comes in a moment; one that does not gives Close back. */
  useEffect(() => {
    if (!out) return;
    const timer = setTimeout(() => setOut(null), PAPER_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [out]);
  /* Turned away at its price after it went: Close is back at once. */
  useEffect(() => {
    if (out && rejections > out.rejections) setOut(null);
  }, [out, rejections]);
  useEffect(() => {
    if (done === null) return;
    const timer = setTimeout(() => setDone(null), PAPER_SAID_MS);
    return () => clearTimeout(timer);
  }, [done]);
  const held = p ? { size: Number(p.size), leverage: p.leverage ?? null, pnl: Number(book!.account.unrealised) } : null;
  const sent = out !== null;
  return (
    <>
      <PositionStrip held={held} close={{ onClose: () => setAsking(true), closing: sent, off: sent, done }} {...props} />
      <Ask
        open={asking && !gone}
        title={words('position.ask', { coin: symbolOf(props.coin) })}
        act={words('position.close')}
        back={words('position.back')}
        onClose={() => setAsking(false)}
        onAct={() => {
          if (!p || out) return setAsking(false);
          setAsking(false);
          setDone(null);
          const sending = { size: p.size.replace(/^-/, ''), rejections };
          setOut(sending);
          void closePaper(props.coin).then((took) => {
            /* Turned away at once — no position, a market Demo does not offer, a book catching up: Close is back now. */
            if (!took) setOut((was) => (was === sending ? null : was));
          });
        }}
      >
        {words('position.askNote')}
      </Ask>
    </>
  );
}

/** How many positions Demo holds on every market, beside the positions' tab's word, and what it has open (`strip.ts`). */
export function PracticeCount() {
  return <TabCount n={usePractice(practiceHeld)} open={usePractice(practiceOpen)} first={usePractice(practiceFirst)} />;
}

/**
 * What the account on screen has open — Demo's or the live one's: its positions, orders and running TWAPs, as the
 * positions' tab holds them (`strip.ts`, `openCount`); null while it is not known (no account, or not read yet). The panel
 * opens the positions' tab at rest where nothing is open (`panel.ts`). `first` — which of the account's own tabs the
 * positions open on: the orders where there are orders and no position (`openFirst`).
 */
export const useHeld = create<{ open: number | null; first: FirstTab }>(() => ({ open: null, first: 'positions' }));

/**
 * A tab's count beside its word, as the positions' own tabs write theirs — a space before it, for a screen reader too
 * («Positions 2»); nothing at nought. `n` — the positions it writes; `open` — everything open the panel weighs, the
 * positions alone where not given; `first` — the account's tab the positions open on. `known` — the account is
 * read: until then the panel is told nothing.
 */
export function TabCount({ n, open = n, first = 'positions', known = true }: { n: number; open?: number | null; first?: FirstTab; known?: boolean }) {
  useEffect(() => {
    useHeld.setState({ open: known ? open : null, first: known ? first : 'positions' });
  }, [open, first, known]);
  useEffect(() => () => useHeld.setState({ open: null, first: 'positions' }), []);
  return n > 0 ? (
    <>
      {' '}
      <span className={s.tabCount} data-tab-count="">
        {n}
      </span>
    </>
  ) : null;
}
