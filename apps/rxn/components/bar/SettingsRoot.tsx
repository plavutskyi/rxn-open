'use client';

import { useEffect } from 'react';
import { useSettings } from '@/lib/bar/use-settings';
import { useTheme } from '@/lib/theme/themes';

/**
 * What the gear's settings and theme picker change on the whole page, as marks on `<html>` the
 * styles read: the book still (`data-book-still`), PnL hidden (`data-pnl-hidden`), and active theme (`data-theme`).
 */
export function SettingsRoot() {
  const bookAnimate = useSettings((st) => st.bookAnimate);
  const showPnl = useSettings((st) => st.showPnl);
  useEffect(() => {
    useTheme.getState().load();
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-book-still', !bookAnimate);
    root.toggleAttribute('data-pnl-hidden', !showPnl);
  }, [bookAnimate, showPnl]);
  return null;
}
