import type { SafetyFinding, SafetyVerdict } from '../../engine/safety.ts';
import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';

/**
 * The safety catch in words: each finding of the engine's check (`engine/safety.ts`) in one line, in the page's
 * language (`i18n/messages/*\/safety.ts`) — every figure the engine's, only written here. A held order is the first finding
 * with «Strict» before it and the way out after it; the rest stay in the engine's verdict, not on the screen at once.
 */

const money = (f: Format) => (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moment = (f: Format, at: number) => f.date(at, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });

/** One finding in one line. */
export function findingWords(ts: T<'safety'>, finding: SafetyFinding, f: Format): string {
  const usd = money(f);
  switch (finding.code) {
    case 'RISK_OVER':
      if (finding.kind === 'account') return ts('find.RISK_OVER_ACCOUNT', { limit: usd(finding.limitUsd) });
      if (finding.kind === 'margin') return ts('find.RISK_OVER_MARGIN', { risk: usd(finding.riskUsd ?? 0), limit: usd(finding.limitUsd) });
      return ts('find.RISK_OVER', { risk: usd(finding.riskUsd ?? 0), limit: usd(finding.limitUsd) });
    case 'TRADES_DAY':
      return ts('find.TRADES_DAY', { n: finding.count, limit: finding.limit, when: moment(f, finding.resetsAt) });
    case 'LOSS_STREAK':
      return ts('find.LOSS_STREAK', { n: finding.losses, when: moment(f, finding.resetsAt) });
    case 'SIZE_UP':
      return ts('find.SIZE_UP', { usd: usd(finding.valueUsd), last: usd(finding.lastUsd) });
    case 'ADD_TO_LOSER':
      return ts('find.ADD_TO_LOSER', { side: finding.side, usd: usd(finding.pnlUsd) });
    case 'UNREAD':
      return finding.what === 'position' ? ts('find.UNREAD_POSITION') : finding.what === 'price' ? ts('find.UNREAD_PRICE') : ts('find.UNREAD');
  }
}

/** Why «Strict» holds an order, in one sentence; null — it goes. */
export function safetyHeldWords(ts: T<'safety'>, verdict: SafetyVerdict | null, f: Format): string | null {
  if (!verdict || verdict.ok || verdict.findings.length === 0) return null;
  const first = verdict.findings[0]!;
  return first.code === 'UNREAD' ? findingWords(ts, first, f) : ts('held', { say: findingWords(ts, first, f) });
}

/** What the safety catch says of an order that goes, in one line: its findings joined; null — nothing to say. */
export function safetyNoteWords(ts: T<'safety'>, verdict: SafetyVerdict | null, f: Format): string | null {
  if (!verdict || !verdict.ok || verdict.findings.length === 0) return null;
  return verdict.findings.map((x) => findingWords(ts, x, f)).join(' · ');
}
