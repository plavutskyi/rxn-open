'use client';

import dynamic from 'next/dynamic';

/**
 * Practice's blocks — the ticket, the account, the chart with its replay — come only once practice is on: rxn.gg's first
 * page carries the way in (`PracticeFrame`), not the practice itself.
 */
export const PracticeTicket = dynamic(() => import('./PracticeTicket').then((m) => m.PracticeTicket), { ssr: false });
export const PracticeAccount = dynamic(() => import('./PracticeAccount').then((m) => m.PracticeAccount), { ssr: false });
export const PracticeChart = dynamic(() => import('./PracticeChart').then((m) => m.PracticeChart), { ssr: false });
