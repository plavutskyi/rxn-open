'use client';

import { PlanCard, type PlanCardProps } from '../plan/PlanTicket';

/**
 * «Plan first» in the ticket where the ticket asks for it, through the door: the plan, its checks and the
 * person's own rules before the button (`components/plan/PlanTicket.tsx`).
 */
export default function Plan(props: PlanCardProps) {
  return <PlanCard {...props} />;
}
