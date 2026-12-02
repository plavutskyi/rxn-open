'use client';

import dynamic from 'next/dynamic';

/**
 * The door to the Bots section: its code comes when the section is first opened — the first screen of a phone
 * never waits for it. Nothing outside `components/phone/bots/` imports the page but through here.
 */
export const BotsDoor = dynamic(() => import('./Bots'), { ssr: false });
