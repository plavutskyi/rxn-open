'use client';

import { useMemo } from 'react';
import { practiceRunRates } from '../../engine/algo-journal.ts';
import { receiptsOf, type Receipt, type ReceiptFill } from '../../engine/receipt.ts';
import { useAlgoRuns } from '@/lib/portfolio/algo-runs';
import { practiceReceiptFills, useReceipts } from '@/lib/portfolio/receipts';
import { openOrderKeys } from '@/lib/practice/engine';
import { practiceFees, RXN_PRACTICE_ALGO_RATE } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { JournalLists, useDeskPrice, useNow } from '../portfolio/Journal';

/**
 * Practice's fills in the receipts' form, each split by what its order pays RXN — an algorithm's own rate where
 * an algorithm placed it, and said as an algorithm's.
 */
export function usePracticeFills(): readonly ReceiptFill[] {
  const ledger = usePractice((st) => st.ledger);
  const runs = useAlgoRuns((st) => st.runs);
  return useMemo(() => {
    const { rateOf, algo } = practiceRunRates(runs, { rxn: practiceFees().rxn, algo: RXN_PRACTICE_ALGO_RATE });
    return practiceReceiptFills(ledger, rateOf, algo);
  }, [ledger, runs]);
}

/**
 * The receipts of practice: the practice journal's fills set against the promises its tickets kept on this
 * device — the history's lines and the terminal's Journal read the same list. The account's start (or its last reset)
 * bounds it: a promise from before has no fill here to be known by. A resting order is in the book while its line stands.
 */
export function usePracticeReceipts(): readonly Receipt[] {
  const fills = usePracticeFills();
  const since = usePractice((st) => st.since);
  const books = usePractice((st) => st.books);
  const promises = useReceipts((st) => st.promises);
  const now = useNow();
  return useMemo(() => receiptsOf({ promises, fills, place: 'practice', now: Math.max(now, Date.now()), from: since, open: openOrderKeys(books) }), [promises, fills, since, books, now]);
}

/**
 * The terminal's Journal in practice: every practice receipt, newest first — and every run of practice's algorithms and
 * bots since the account began.
 */
export function PracticeJournal() {
  const receipts = usePracticeReceipts();
  const fills = usePracticeFills();
  const since = usePractice((st) => st.since);
  const all = useAlgoRuns((st) => st.runs);
  const runs = useMemo(() => all.filter((r) => r.place === 'practice' && r.at >= since), [all, since]);
  const price = useDeskPrice();
  return <JournalLists receipts={receipts} runs={runs} fills={fills} place="practice" price={price} practice compact />;
}
