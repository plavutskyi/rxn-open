import { DAY_LIMIT_NONE } from '../../engine/day-limit.ts';
import { insightRulesOf, NO_RULES, type InsightRules, type InsightTrade } from '../../engine/journal-insight.ts';
import { DAY_LIMIT, PLAN } from '../network.ts';
import { OWN_RULES_DEFAULT, rulesKept, rulesWith } from '../plan/rules-kept.ts';
import { dayLimitKept } from '../trading/day-limit-kept.ts';
import type { JournalPlace, JournalTradeRow } from './journal-client.ts';
import type { JournalNote } from './journal-kept.ts';

/**
 * The journal's page as «where the money goes» reads it (`RXN_JOURNAL_INSIGHT`): a row of the page as the engine's
 * closed trade (`engine/journal-insight.ts`) — its money with the two fees and the funding apart, its fills, stop and
 * target, plan, the trend at its entry and the reasons the person marked — the rules a person's own account is measured
 * by, and the spreadsheet saved in the browser. No figure is counted here.
 */

/** A row of the page as the engine reads it, with the reasons in and out the person marked on its card. */
export function insightTradeOf(row: JournalTradeRow, note: JournalNote | undefined): InsightTrade {
  return {
    id: row.id,
    coin: row.coin,
    side: row.side,
    openedAt: row.openedAt,
    closedAt: row.closedAt,
    net: row.net,
    price: row.price,
    fees: row.fees,
    feeApp: row.feeRxn,
    funding: row.funded ? row.funding$ : 0,
    funded: row.funded,
    peak: row.peak,
    entry: row.entry,
    exit: row.exit,
    end: row.end,
    plan: row.plan ? { size: row.plan.size, lot: row.plan.lot, riskUsd: row.plan.riskUsd } : null,
    levels: row.levels,
    fills: row.fills,
    tags: note ? [...new Set([...note.enter, ...note.exit])] : [],
    trend: row.market?.trend ?? null,
  };
}

/**
 * The rules a closed trade is measured by: «My rules» this device keeps for the person's own live account, and its day
 * limit, as they stand now — each only in a build that has it (`RXN_PLAN`, `RXN_DAY_LIMIT`). Demo and someone else's
 * account have none: their plans and stops alone are measured.
 */
export function insightRulesFor(place: JournalPlace, address: string | null, own: boolean, now: number = Date.now()): InsightRules {
  if (place !== 'live' || !address || !own || (!PLAN && !DAY_LIMIT)) return NO_RULES;
  try {
    const rules = rulesWith(PLAN ? rulesKept(address, now).rules : OWN_RULES_DEFAULT, DAY_LIMIT ? dayLimitKept(address, now).limit : DAY_LIMIT_NONE);
    return insightRulesOf(rules);
  } catch {
    return NO_RULES;
  }
}

/** The spreadsheet's name: the place and the moment it was made, in the person's own day. */
export const csvNameOf = (place: JournalPlace, now: number, offset: number): string => `rxn-journal-${place}-${new Date(now - offset * 60_000).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`;

/** The byte-order mark that tells Excel on Windows the file is UTF-8: without it, Cyrillic, CJK and «−» come out garbled. */
export const CSV_BOM = '\uFEFF';

/** Saves a spreadsheet in the browser, marked as UTF-8 for Excel: nothing leaves the page. */
export function saveCsv(text: string, name: string): void {
  const blob = new Blob([CSV_BOM, text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
