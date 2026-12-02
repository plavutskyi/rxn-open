'use client';

import dynamic from 'next/dynamic';

/**
 * RXN Assistant's door: written out, not imported — `next.config.ts` always defines the flag («on» or «off»,
 * from `RXN_AI`, `lib/network.ts` `aiOf`), so a build without the Assistant carries none of its code.
 */
export const AssistantDoor = process.env.NEXT_PUBLIC_RXN_AI === 'on' ? dynamic(() => import('./AssistantHost'), { ssr: false }) : null;

export const AssistantButtonDoor = process.env.NEXT_PUBLIC_RXN_AI === 'on' ? dynamic(() => import('./AssistantButton'), { ssr: false }) : null;
