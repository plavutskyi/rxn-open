'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { openNotify, useNotifyOpen } from './notify-open';

// The build's own word, written out in the condition itself: the bundler drops the import of a build without the flag.
const Screen = process.env.NEXT_PUBLIC_RXN_NOTIFY === 'on' ? dynamic(() => import('./NotifyScreen').then((m) => m.NotifyScreen), { ssr: false }) : null;

/**
 * The notifications screen's way in, on every page where the build has it (`RXN_NOTIFY=on`): the gear's
 * «Notifications» row (`data-notify-open`, written by `lib/bar/html.ts`) and the bell open it; its code loads only then.
 * Anything else — and no code of it is loaded.
 */
function NotifyDoorOn() {
  const open = useNotifyOpen((st) => st.open);
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest?.('[data-notify-open]')) return;
      // The gear's panel (on a phone, its sheet) closes: the screen takes its place.
      for (const pop of document.querySelectorAll<HTMLDetailsElement>('details[data-pop][open]')) pop.open = false;
      openNotify();
    };
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, []);
  return open && Screen ? <Screen /> : null;
}

export const NotifyDoor = process.env.NEXT_PUBLIC_RXN_NOTIFY === 'on' ? NotifyDoorOn : null;
