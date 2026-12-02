'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { capturePartner } from '@/lib/partners/keep';
import { captureRef, markRef } from '@/lib/ref';
import { TERMINAL_PATH } from '@/lib/route';

/**
 * The `ref` tag of the link this page was opened with, kept in this browser, and the terminal's opening counted for it
 * (`lib/ref.ts`) — on the landing and the terminal alike. Draws nothing; sends nothing unless the build turns
 * the count on. A partner's link (`rxn.gg/r/<code>`) leaves its code here too, kept the same way
 * (`lib/partners/keep.ts`).
 */
export function RefMark() {
  const path = usePathname();
  useEffect(() => {
    captureRef();
    capturePartner();
  }, []);
  useEffect(() => {
    if (path === TERMINAL_PATH || path?.startsWith(`${TERMINAL_PATH}/`)) markRef('terminal');
  }, [path]);
  return null;
}
