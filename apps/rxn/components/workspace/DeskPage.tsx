'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
// The chart's words in the page's language are asked for as the page opens (a page in English or Ukrainian asks for
// none): the chart need not wait for them once it draws.
import '@/lib/chart/words/load';
import { startFeed } from '@/lib/market/feed';
import { applyAddressSetup } from '@/lib/desklink/apply-setup';
import { openAddressMarket } from '@/lib/movers/desk-open';
import { useProDomGlobal } from '@/lib/prodom/global';
import { customColorsOf, paletteCssVars, resolvePalette, resolveThemeId } from '@/lib/prodom/themes';
import { startSpot } from '@/lib/spot/feed';
import { WINDOWED_FROM } from '@/lib/window/geometry';
import { isDesktopShell } from '@/lib/workspace/network';
import { PRESETS, type PresetId } from '@/lib/workspace/presets';
import { connectDeskScreenerSync } from '@/lib/workspace/screener-sync';
import { shareSockets } from '@/lib/workspace/socket';
import { startDesk, takeDesk, useDesk } from '@/lib/workspace/store';
import { useUi } from './ui';
import { Bar } from '../bar/Bar';
import { Mark } from '../Mark';
import { TradingRoot, WalletDoor } from '../trading/door';
import { Desk } from './Desk';
import s from './workspace.module.css';

const FOCUS_KEY = 'rxn.desk.focus.v1';

/* The two windows nearly every desk opens with — the order book and the chart — asked for together with the page's own
   code, on a computer's screen: not one step later, once the desk has drawn its frames and each window asks for its code
   (`windows/lazy.ts` takes the same chunks then, already on their way or here). */
if (typeof window !== 'undefined' && window.innerWidth >= WINDOWED_FROM) {
  void import('../prodom/ProDom').catch(() => undefined);
  void import('./windows/ChartWindow').catch(() => undefined);
}

/** Whether the screen is a computer's: the desk needs one; a phone gets one line and the way to the terminal. */
function useWide(): boolean | null {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const read = () => setWide(window.innerWidth >= WINDOWED_FROM);
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  return wide;
}

/**
 * rxn.gg/desk (RXN Pro Desk v3):
 * - Full-bleed scalping terminal with zero mystery side rails: 100% horizontal room belongs to DOMs and Charts.
 * - Live workspace-wide theme system synced instantaneously from the active ProDom palette.
 * - RXN Desktop (`?desktop=1` or Tauri bridge): clean native terminal top bar with labeled companion Tools menu
 *   (Screener, Journal, Portfolio, Autopilot, New Desk) that always open in separate native OS windows without
 *   ever navigating away from the active scalping workspace.
 */
export function DeskPage() {
  const t = useT('workspace');
  const locale = useLocale();
  const wide = useWide();
  const role = useDesk((st) => st.role);
  const [desktop, setDesktop] = useState(false);
  const [focus, setFocus] = useState(false);

  const globalDom = useProDomGlobal((st) => st.raw);
  useEffect(() => useProDomGlobal.getState().load(), []);
  const activePalette = useMemo(() => resolvePalette(resolveThemeId(globalDom.theme), customColorsOf(globalDom.customColors)), [globalDom.theme, globalDom.customColors]);

  useEffect(() => {
    const isApp = isDesktopShell();
    setDesktop(isApp);
    if (isApp) {
      setFocus(true);
      return;
    }
    try {
      setFocus(window.localStorage.getItem(FOCUS_KEY) === 'on');
    } catch {
      /* Storage unavailable. */
    }
  }, []);

  const toggleFocus = () => {
    setFocus((was) => {
      const next = !was;
      if (!desktop) {
        try {
          window.localStorage.setItem(FOCUS_KEY, next ? 'on' : 'off');
        } catch {
          /* Ignore. */
        }
      }
      return next;
    });
  };

  useEffect(() => {
    if (!wide) return;
    // Before any feed or window asks for data: every socket of this page goes through the shared one.
    shareSockets();
    const names = Object.fromEntries(PRESETS.map((p) => [p, t(`presets.${p}`)])) as Record<PresetId, string>;
    return startDesk(names);
    // The words are the page's language, which a page never changes; the desk starts once a computer's screen is known.
  }, [wide]);

  const owner = role === 'owner';
  useEffect(() => {
    if (!owner) return;
    const stopFeed = startFeed();
    const stopSpot = startSpot();
    return () => {
      stopSpot();
      stopFeed();
    };
  }, [owner]);

  // Shared Squad Alert («Рупор») link (`?market=SOL&tag=breakout&levels=184.5,186.2`) draws exact levels on DOM & Chart.
  useEffect(
    () =>
      owner
        ? applyAddressSetup(({ coin, count }) => {
            useUi.getState().say(t('shout.loaded', { coin, n: count }));
          })
        : undefined,
    [owner, t],
  );
  // A market the address names (`?market=`, a screener tile's «Desk»): the front chart's group moves to it once.
  useEffect(() => (owner ? openAddressMarket() : undefined), [owner]);
  // Live multi-monitor coin sync with /screener (`BroadcastChannel('rxn.screener.sync')`).
  useEffect(() => (owner ? connectDeskScreenerSync() : undefined), [owner]);

  const gate = (body: ReactNode) => <main className={s.gate}>{body}</main>;
  const content =
    wide === null
      ? gate(null)
      : !wide
        ? gate(
            <>
              <Mark size={44} />
              <h1 className={s.gateTitle}>{t('phone.title')}</h1>
              <p className={s.gateLine}>{t('phone.line')}</p>
              <a className={s.primary} href={localePath(locale, '/trade')}>
                {t('phone.open')}
              </a>
            </>,
          )
        : role === 'elsewhere' || role === 'taken'
          ? gate(
              <>
                <Mark size={44} />
                <h1 className={s.gateTitle}>{t(`${role}.title`)}</h1>
                <p className={s.gateLine}>{t(`${role}.line`)}</p>
                <button type="button" className={s.primary} onClick={takeDesk}>
                  {t(`${role}.take`)}
                </button>
              </>,
            )
          : !owner
            ? gate(null)
            : null;

  const compactChrome = focus || desktop;
  return (
    <div
      className={`${s.shell} ${compactChrome ? s.shellFocus : ''}`}
      style={paletteCssVars(activePalette)}
      data-desk-theme={activePalette.id}
      data-desk-light={activePalette.light ? 'on' : 'off'}
      data-focus={compactChrome ? 'on' : 'off'}
      data-desktop={desktop ? 'on' : 'off'}
    >
      {!compactChrome ? <Bar here="trade" wallet={owner && WalletDoor ? <WalletDoor /> : undefined} /> : null}
      <div className={s.shellBody}>
        <div className={s.shellMain}>
          {content ?? (
            <>
              {TradingRoot && <TradingRoot />}
              <Desk
                focus={compactChrome}
                desktop={desktop}
                onToggleFocus={desktop ? undefined : toggleFocus}
                wallet={compactChrome && owner && WalletDoor ? <WalletDoor /> : undefined}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
