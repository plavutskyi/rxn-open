'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { startFeed } from '@/lib/market/feed';
import { useProDomGlobal } from '@/lib/prodom/global';
import { customColorsOf, paletteCssVars, resolvePalette, resolveThemeId } from '@/lib/prodom/themes';
import { startSpot } from '@/lib/spot/feed';
import { shareSockets } from '@/lib/workspace/socket';
import { windowsIn } from '@/lib/workspace/model';
import { startPopout, useDesk } from '@/lib/workspace/store';
import { windowDef } from '@/lib/workspace/registry';
import { Mark } from '../Mark';
import { TradingRoot } from '../trading/door';
import { Board } from './Board';
import { useDeskKeys } from './Desk';
import { OutGlyph } from './glyphs';
import { DeskLinks } from './DeskLinks';
import { Menus } from './Menus';
import s from './workspace.module.css';

const POP = /^o[0-9]{1,6}$/;
const EMPTY_FLOATS: readonly never[] = [];
const NOOP = () => undefined;

/**
 * Windows of the desk out on another monitor (rxn.gg/desk/popout?p=…): the stack the desk let go, drawn here
 * with its tabs, splits and seams, its market and colour the desk's own — a coin picked here moves the colour on the
 * desk, and the other way. One socket to Hyperliquid for both pages. «Back to the desk» or closing this window puts the
 * windows back where they stood; the desk closing closes this window.
 */
export function PopoutDesk() {
  const t = useT('workspace');
  const locale = useLocale();
  const [pop, setPop] = useState<string | null | undefined>(undefined);
  const [gone, setGone] = useState(false);
  const ws = useDesk((st) => st.ws);
  const globalDom = useProDomGlobal((st) => st.raw);
  useEffect(() => useProDomGlobal.getState().load(), []);
  const activePalette = useMemo(() => resolvePalette(resolveThemeId(globalDom.theme), customColorsOf(globalDom.customColors)), [globalDom.theme, globalDom.customColors]);

  useEffect(() => {
    const p = new URLSearchParams(location.search).get('p');
    setPop(p && POP.test(p) ? p : null);
  }, []);

  useEffect(() => {
    if (!pop) return;
    shareSockets();
    const stopFeed = startFeed();
    const stopSpot = startSpot();
    const stop = startPopout(pop, () => {
      setGone(true);
      window.close();
    });
    return () => {
      stop();
      stopSpot();
      stopFeed();
    };
  }, [pop]);

  // Where this window stands on the screens, so the next one opens there.
  useEffect(() => {
    if (!pop) return;
    let last = '';
    const timer = setInterval(() => {
      const rect = { left: window.screenX, top: window.screenY, width: window.outerWidth, height: window.outerHeight };
      const key = JSON.stringify(rect);
      if (key === last) return;
      last = key;
      useDesk.getState().dispatch({ t: 'popRect', pop, rect });
    }, 2_000);
    return () => clearInterval(timer);
  }, [pop]);

  const back = useCallback(() => {
    if (!pop) return;
    useDesk.getState().dispatch({ t: 'popin', pop });
    setGone(true);
    setTimeout(() => window.close(), 50);
  }, [pop]);

  useDeskKeys(() => undefined, true);

  const out = pop && ws ? ws.popouts[pop] : undefined;
  const boardScope = useMemo(() => (out ? { pop: out.id } : null), [out]);
  const names = out ? windowsIn(out.root).map((id) => ws!.windows[id]).filter(Boolean) : [];
  useEffect(() => {
    if (names.length) document.title = `${names.map((w) => (w!.type === 'positions' || w!.type === 'orders' ? t(windowDef(w!.type).title) : `${w!.instrument.coin} ${t(windowDef(w!.type).title)}`)).join(' · ')} · RXN`;
  });

  if (pop === null || gone)
    return (
      <main className={s.gate}>
        <Mark size={40} />
        <p className={s.gateTitle}>{t('popout.gone')}</p>
        <a className={s.primary} href={localePath(locale, '/desk')}>
          {t('group.popin')}
        </a>
      </main>
    );
  if (!out || !ws)
    return (
      <main className={s.gate}>
        <span className={s.pulse} aria-hidden="true" />
        <p className={s.gateLine}>{t('popout.waiting')}</p>
      </main>
    );
  return (
    <div className={s.desk} style={paletteCssVars(activePalette)} data-desk-theme={activePalette.id} data-desk-light={activePalette.light ? 'on' : 'off'} data-pop="">
      {TradingRoot && <TradingRoot />}
      <header className={s.head}>
        <span className={s.brand}>
          <Mark size={18} />
        </span>
        <span className={s.popTitle}>{t('heading')}</span>
        <div className={s.headEnd}>
          <button type="button" className={s.headButton} onClick={back}>
            <OutGlyph />
            <span>{t('group.popin')}</span>
          </button>
        </div>
      </header>
      <main className={s.main}>
        {boardScope && <Board scope={boardScope} root={out.root} floats={EMPTY_FLOATS} build={0} locked={ws.locked} popOut={NOOP} popIn={back} />}
      </main>
      <Menus popOutOne={NOOP} />
      <DeskLinks />
    </div>
  );
}
