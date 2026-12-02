'use client';

import { useEffect, useRef } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { useDeskMarks } from '@/lib/desklink/marks';
import { useDeskEvent } from '@/lib/desklink/use';
import { usePractice } from '@/lib/practice/store';
import { heldCoins, useProHand } from '@/lib/prodom/hand';
import { riskWords, startDeskGate, useDeskRisk, watchDayLoss } from '@/lib/prodom/risk';
import { useDesk } from '@/lib/workspace/store';
import { usePaperHand } from '../prodom/hands';
import { ProDomHandDoor } from '../trading/door';

/**
 * What every page of the desk (the desk and each window out on another monitor) keeps running beside its windows: the
 * order books' live hand where the build trades (`ProDomHandDoor`: the books place, move and cancel through it); the
 * markets the person holds a position in, for the lists' dot in the desk's colour of a position — from the same account
 * the books show, Demo's or the live one; and the desk's answer to the quotes' double click — a book and a chart of one
 * market, opened together in a colour of their own on the page in front (the model's `pair`).
 *
 * And the desk's risk limits over every order the page sends (`startDeskGate`): the terminal's ticket in its
 * window, its algorithms and the books and charts alike, Live and Demo — with Demo's paper hand kept running while Demo
 * is on, so its day and its holdings are told even with no book or chart open. Draws nothing.
 */
export function DeskLinks() {
  useDeskEvent('pair', (event) => {
    const st = useDesk.getState();
    if (st.ws) st.dispatch({ t: 'pair', instrument: event.instrument, page: st.ws.active });
  });
  const demo = usePractice((st) => st.on);
  usePaperHand(demo);
  /* The limits' refusals in the person's language, read when said: the gate stands once for the page. */
  const t = useT('prodom');
  const f = useFormat();
  const words = (why: Parameters<typeof riskWords>[2]) => riskWords(t, (usd) => f.usd(usd, { maximumFractionDigits: usd >= 100 ? 0 : 2 }), why, useDeskRisk.getState().limits);
  const say = useRef(words);
  say.current = words;
  useEffect(() => startDeskGate((why) => say.current(why)), []);
  /* The day's loss reached, Live or Demo: every order that could open is taken off by the hand of that account, said. */
  const tookOff = useRef((n: number) => t('risk.tookOff', { n }));
  tookOff.current = (n: number) => t('risk.tookOff', { n });
  useEffect(() => {
    const stops = (['live', 'paper'] as const).map((mode) =>
      watchDayLoss(mode, async () => {
        const hand = mode === 'live' ? useProHand.getState().live : useProHand.getState().paper;
        return hand?.takeOff ? hand.takeOff((n) => tookOff.current(n)) : null;
      }),
    );
    return () => stops.forEach((stop) => stop());
  }, []);
  const holdings = useProHand((st) => (demo ? st.paperHoldings : st.liveHoldings));
  useEffect(() => {
    /* A holding's key is its kind and the venue's coin («perp:BTC», «spot:@142»): the lists name a market by the coin. */
    useDeskMarks.getState().setHeld(heldCoins(holdings));
  }, [holdings]);
  return ProDomHandDoor ? <ProDomHandDoor /> : null;
}
