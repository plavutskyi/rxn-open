'use client';

import { useEffect, useState } from 'react';
import { useHref, useT } from '@/i18n/client';
import c from './cup.module.css';

/**
 * The bar's cup button: asked once per page (`GET /api/cup`, cached a minute at the edge) and shown only while
 * a Community Cup is on — from a week before its first day until its table is confirmed final. Built in only where the deployment
 * has the cup (`RXN_CUP`, `lib/network.ts` `CUP_BAR`).
 */
export default function CupChip() {
  const t = useT('cup');
  const href = useHref();
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    void fetch('/api/cup')
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { live?: unknown; href?: unknown } | null) => {
        if (!gone && v?.live === true && typeof v.href === 'string') setTo(v.href);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);
  if (!to) return null;
  return (
    <a className={c.chip} href={href(to)}>
      {t('chip')}
    </a>
  );
}
