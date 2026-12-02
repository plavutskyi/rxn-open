'use client';

import { RulesCard } from '../plan/RulesCard';
import { MakeRule, type MakeRuleTrade } from '../plan/MakeRule';
import { RulesDesk } from '../plan/RulesDesk';
import { RulesLine } from '../plan/RulesLine';
import { RulesMe } from '../plan/RulesMe';
import { RulesToday } from '../plan/RulesToday';

/**
 * «My rules» where a page asks for it, through the door: the ticket's line, the portfolio's card for one's own
 * account, a phone's Me, the desk's own row, the journal's «Make it a rule» and Today's block. One
 * screen behind them all (`components/plan/RulesDialog.tsx`).
 */
export default function Rules({ at, owner = null, trades = [] }: { at: 'ticket' | 'portfolio' | 'me' | 'desk' | 'journal' | 'today'; owner?: string | null; trades?: readonly MakeRuleTrade[] }) {
  if (at === 'ticket') return <RulesLine />;
  if (at === 'today') return <RulesToday />;
  if (at === 'desk') return <RulesDesk />;
  if (at === 'journal') return owner ? <MakeRule owner={owner} trades={trades} /> : null;
  if (at === 'portfolio') return owner ? <RulesCard owner={owner} /> : null;
  return <RulesMe />;
}
