'use client';

import dynamic from 'next/dynamic';

/**
 * The newcomer's path in Demo only in a build that names `RXN_PATH=on` (`lib/network.ts`). The condition is
 * written out in place, so in any other build each door is the constant `null` and the bundler drops the path, its
 * words' reader and its style sheet together.
 */
export const PathCardDoor = process.env.NEXT_PUBLIC_RXN_PATH === 'on' ? dynamic(() => import('./Path').then((m) => m.PathCard), { ssr: false }) : null;
export const PathSheetDoor = process.env.NEXT_PUBLIC_RXN_PATH === 'on' ? dynamic(() => import('./Path').then((m) => m.PathSheet), { ssr: false }) : null;
