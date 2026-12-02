'use client';

import { TrendLights } from '../plan/PlanTicket';

/** The trend's three lights beside Long and Short, for everyone, through the door. */
export default function PlanLights({ coin }: { coin: string }) {
  return <TrendLights coin={coin} />;
}
