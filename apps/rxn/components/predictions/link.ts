'use client';

import { useEffect } from 'react';
import { HELD_COIN_PARAM } from '@/lib/predictions/held';
import { usePredictions, type Board } from '@/lib/predictions/store';
import { BOTS } from './ladder-door';
import { RADAR } from './radar-door';
import { SCREENER } from './screener-door';

/**
 * The event open is in the link: `?tab=predictions&event=q545`. A link opens the same event; an event opened is
 * a new step of the history, so the browser's Back returns to the grid, and Forward to the event again.
 */
export const EVENT_PARAM = 'event';
/** The board in the link: `board=fast`, `board=screener`, `board=radar`, `board=bot`, `board=journal`; Markets, the first, says nothing. */
export const BOARD_PARAM = 'board';
const boardInLink = (): Board => {
  const board = new URLSearchParams(location.search).get(BOARD_PARAM);
  return board === 'fast'
    ? 'fast'
    : board === 'screener' && SCREENER
      ? 'screener'
      : board === 'radar' && RADAR
        ? 'radar'
        : board === 'bot' && BOTS
          ? 'bot'
          : board === 'journal'
            ? 'journal'
            : 'markets';
};

const inLink = (): string | null => new URLSearchParams(location.search).get(EVENT_PARAM);
/** The held side a link names (`coin=#358931`, the portfolio's rows): its ticket opens on that side. */
const heldInLink = (): string | null => new URLSearchParams(location.search).get(HELD_COIN_PARAM);

/** A step this page made by opening an event: Back from the event's page is then the browser's own. */
const MARK = 'rxnPredictionsEvent';

let replaceNext = false;

/** The event's page left for the grid: the history's own step back where the grid is the step before, else in place. */
export function leaveEvent(): void {
  if ((history.state as Record<string, unknown> | null)?.[MARK]) history.back();
  else {
    replaceNext = true;
    usePredictions.getState().openEvent(null);
  }
}

export function useEventInLink(): void {
  useEffect(() => {
    const fromLink = () => {
      const id = inLink();
      if (usePredictions.getState().open !== id) usePredictions.getState().openEvent(id);
      const coin = heldInLink();
      if (id && coin) {
        usePredictions.getState().setWant({ event: id, coin, held: true });
        /* Used once: a link shared from here opens the event, not someone's held side. */
        const url = new URL(location.href);
        url.searchParams.delete(HELD_COIN_PARAM);
        history.replaceState(history.state, '', url);
      }
      if (usePredictions.getState().board !== boardInLink()) usePredictions.getState().setBoard(boardInLink());
    };
    fromLink();
    /* A board chosen is a step of the history, as an event opened is. */
    const offBoard = usePredictions.subscribe((now, before) => {
      if (now.board === before.board || boardInLink() === now.board) return;
      const url = new URL(location.href);
      if (now.board !== 'markets') url.searchParams.set(BOARD_PARAM, now.board);
      else url.searchParams.delete(BOARD_PARAM);
      history.pushState(null, '', url);
    });
    const off = usePredictions.subscribe((now, before) => {
      if (now.open === before.open || inLink() === now.open) return;
      const url = new URL(location.href);
      if (now.open) url.searchParams.set(EVENT_PARAM, now.open);
      else url.searchParams.delete(EVENT_PARAM);
      if (replaceNext || !now.open) {
        replaceNext = false;
        history.replaceState(null, '', url);
      } else history.pushState({ [MARK]: true }, '', url);
    });
    window.addEventListener('popstate', fromLink);
    return () => {
      off();
      offBoard();
      window.removeEventListener('popstate', fromLink);
    };
  }, []);
}
