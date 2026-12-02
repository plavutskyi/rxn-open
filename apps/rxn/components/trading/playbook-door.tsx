import dynamic from 'next/dynamic';

/**
 * The playbook behind its own flag, `NEXT_PUBLIC_RXN_PLAYBOOK`: «on» — a HIP-3 position's row shows its card
 * before an event and the fact after it (`Playbook.tsx`); anything else — unset, a typo — and the row keeps the
 * calendar's line, with no code of the card loaded. Off wherever a deployment does not name it, until it is switched on.
 * Trading code itself: reached only from the positions block, behind `door.tsx`.
 */
const ON = process.env.NEXT_PUBLIC_RXN_PLAYBOOK === 'on';

export const PlaybookDoor = ON ? dynamic(() => import('./Playbook').then((m) => m.PlaybookCard), { ssr: false }) : null;

export const PlaybookAfterDoor = ON ? dynamic(() => import('./Playbook').then((m) => m.PlaybookAfter), { ssr: false }) : null;
