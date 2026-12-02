'use client';

import { useEffect } from 'react';
import { localePath, type Locale } from '@/i18n/config';
import { LEGACY_ANCHORS } from '@/lib/docs/sections';

/**
 * The old one-page docs (1.11–5.11) were read by anchor — `/docs#fees`, `/docs#agents`. Their links are out there; this
 * moves such a visit, once, to the chapter that holds those words now (`LEGACY_ANCHORS`). Nothing without a hash moves.
 */
export function LegacyHash({ locale }: { locale: Locale }) {
  useEffect(() => {
    const to = LEGACY_ANCHORS[window.location.hash.slice(1)];
    if (!to) return;
    const [path, hash = ''] = to.split('#');
    window.location.replace(localePath(locale, path) + (hash ? `#${hash}` : ''));
  }, [locale]);
  return null;
}
