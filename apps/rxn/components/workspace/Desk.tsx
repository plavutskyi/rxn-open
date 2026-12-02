'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { JOURNAL_PAGE, SAFETY } from '@/lib/network';
import { startPractice, stopPractice } from '@/lib/practice/engine';
import { usePractice } from '@/lib/practice/store';
import { useProDomGlobal } from '@/lib/prodom/global';
import { dayClosed, useRisk } from '@/lib/prodom/risk';
import { customColorsOf, paletteCssVars, resolvePalette, resolveThemeId } from '@/lib/prodom/themes';
import { commandOf, isTyping, type DeskCommand } from '@/lib/workspace/keys';
import { windowsIn, windowsOfPage, type Popout, type ScreenRect, type Workspace } from '@/lib/workspace/model';
import { desktopWindows, probeHyperliquidPing, speedOf, type PingResult } from '@/lib/workspace/network';
import type { PresetId } from '@/lib/workspace/presets';
import { pagesFull, useDesk } from '@/lib/workspace/store';
import { Info } from '../Info';
import { Mark } from '../Mark';
import { RulesDoor } from '../trading/door';
import { Board } from './Board';
import { CloseGlyph, DesktopGlyph, GearGlyph, LayoutGlyph, LockGlyph, OutGlyph, PaletteGlyph, PlusGlyph, WindowsGlyph } from './glyphs';
import { CloudSyncPill } from './CloudSyncPill';
import { DeskDayPlanPill } from './DeskDayPlanPill';
import { DeskLinks } from './DeskLinks';
import { GUIDE_EVENT, GUIDE_KEY, Menus } from './Menus';
import { NetworkDialog } from './NetworkDialog';
import { below, boardApi, useUi } from './ui';
import s from './workspace.module.css';

const GUIDE_PRESETS: readonly PresetId[] = ['scalp', 'two-dom-chart', 'doms-charts', 'perp-spot-watch', 'six'];
const NOOP = () => undefined;

/** The route a window out on another monitor opens on. */
export const POPOUT_PATH = '/desk/popout';

const DEFAULT_OUT = { w: 900, h: 720 };

/** The browser windows this page opened, by the id of the windows out in each: watched for their close. */
const handles = new Map<string, Window>();

function features(rect: ScreenRect | null, size: { w: number; h: number }): string {
  const sx = (screen as Screen & { availLeft?: number }).availLeft ?? 0;
  const sy = (screen as Screen & { availTop?: number }).availTop ?? 0;
  const width = Math.round(rect?.width ?? Math.max(420, Math.min(size.w + 40, screen.availWidth - 40)));
  const height = Math.round(rect?.height ?? Math.max(360, Math.min(size.h + 80, screen.availHeight - 40)));
  // Where it stood last time; else the right edge of this screen, where a second monitor usually is.
  const left = Math.round(rect?.left ?? sx + Math.max(0, screen.availWidth - width - 24));
  const top = Math.round(rect?.top ?? sy + Math.max(0, (screen.availHeight - height) / 4));
  return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
}

/**
 * The professional desk: pages of layouts as tabs on top; under them the page in front — windows split,
 * docked, tabbed, floating, linked by colour; «Window» adds any kind; Layouts holds the ready and the saved ones;
 * the gear holds the settings and every key. A stack goes out to a browser window of its own and comes back where it
 * stood when that window closes.
 */
export function Desk({
  focus = false,
  desktop = false,
  onToggleFocus,
  wallet,
}: {
  focus?: boolean;
  desktop?: boolean;
  onToggleFocus?: () => void;
  wallet?: ReactNode;
} = {}) {
  const t = useT('workspace');
  const tp = useT('prodom');
  const f = useFormat();
  const locale = useLocale();
  const ws = useDesk((st) => st.ws);
  const open = useUi((st) => st.open);
  const note = useUi((st) => st.note);
  const demo = usePractice((st) => st.on);
  const risk = useRisk(demo ? 'paper' : 'live');
  const [netOpen, setNetOpen] = useState(false);
  const [ping, setPing] = useState<PingResult | null>(null);
  const globalDom = useProDomGlobal((st) => st.raw);
  useEffect(() => useProDomGlobal.getState().load(), []);
  const activePalette = useMemo(() => resolvePalette(resolveThemeId(globalDom.theme), customColorsOf(globalDom.customColors)), [globalDom.theme, globalDom.customColors]);
  const themeName = tp(`panel.themes.${activePalette.id}` as 'panel.themes.obsidian');
  const [showGuide, setShowGuide] = useState(false);
  useEffect(() => {
    try {
      setShowGuide(window.localStorage.getItem(GUIDE_KEY) !== 'off');
    } catch {
      setShowGuide(true);
    }
    const onToggle = (ev: Event) => {
      const next = (ev as CustomEvent<boolean>).detail;
      if (typeof next === 'boolean') setShowGuide(next);
    };
    window.addEventListener(GUIDE_EVENT, onToggle);
    return () => window.removeEventListener(GUIDE_EVENT, onToggle);
  }, []);
  const dismissGuide = () => {
    setShowGuide(false);
    try {
      window.localStorage.setItem(GUIDE_KEY, 'off');
    } catch {
      /* Storage unavailable. */
    }
  };

  useEffect(() => {
    let alive = true;
    const probe = () => {
      void probeHyperliquidPing().then((res) => alive && setPing(res));
    };
    // The first measure waits for the desk's first screen: its reads go first, and they share the venue's minute.
    const first = setTimeout(probe, 4_000);
    const timer = setInterval(probe, 45_000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  /** A stack out to a new browser window: the desk lets it go first, then the window opens on it — in the same click. */
  const popOut = useCallback(
    (windows: readonly string[], active: string | null, size: { w: number; h: number } = DEFAULT_OUT) => {
      const st = useDesk.getState();
      const now = st.ws;
      if (!now || st.role !== 'owner') return;
      const before = new Set(Object.keys(now.popouts));
      st.dispatch({ t: 'popout', page: now.active, windows, active, rect: null });
      const after = useDesk.getState().ws!;
      const pop = Object.keys(after.popouts).find((k) => !before.has(k));
      if (!pop) return;
      const win = window.open(localePath(locale, `${POPOUT_PATH}?p=${pop}`), `rxn-desk-${pop}`, features(null, size));
      if (!win) {
        /* Inside RXN Desktop, Tauri intercepts window.open to create a native OS window and returns null to JS. */
        if (desktop) return;
        useDesk.getState().dispatch({ t: 'popin', pop });
        useUi.getState().say(t('group.blocked'));
        return;
      }
      handles.set(pop, win);
    },
    [desktop, locale, t],
  );

  const popOutOne = useCallback((id: string) => {
    const panel = boardApi()?.getPanel(id);
    popOut([id], id, panel ? { w: panel.api.width, h: panel.api.height } : DEFAULT_OUT);
  }, [popOut]);

  // A browser window this page opened, closed by the person: its windows come back at once (the window out there says
  // so too, and the desk notices by itself if it cannot).
  useEffect(() => {
    const timer = setInterval(() => {
      const st = useDesk.getState();
      for (const [pop, win] of handles) {
        if (!win.closed) continue;
        handles.delete(pop);
        if (st.ws?.popouts[pop]) st.dispatch({ t: 'popin', pop });
      }
      // Windows the desk took back (from the tray, a page closed): their browser windows close.
      for (const [pop, win] of handles) {
        if (st.ws && !st.ws.popouts[pop]) {
          handles.delete(pop);
          try {
            win.close();
          } catch {
            // Closing already.
          }
        }
      }
    }, 600);
    return () => clearInterval(timer);
  }, []);

  useDeskKeys(popOutOne);

  const activePageId = ws ? (ws.pages.find((p) => p.id === ws.active)?.id ?? ws.pages[0]?.id ?? null) : null;
  const boardScope = useMemo(() => (activePageId ? { page: activePageId } : null), [activePageId]);

  if (!ws) return null;
  const page = ws.pages.find((p) => p.id === ws.active) ?? ws.pages[0]!;
  const out = Object.values(ws.popouts);
  const dayPnl = risk.state.day ? risk.state.day.result : null;
  const speed = speedOf(ping);
  /* A good or fair line needs no word: the green dot says it. */
  const netWord = speed === 'slow' || speed === 'limited' || speed === 'off';
  const tradesToday = dayClosed(demo ? 'paper' : 'live').length;
  const openJournal = (e: ReactMouseEvent<HTMLAnchorElement>) => {
    if (!desktop) return;
    e.preventDefault();
    const winBridge = desktopWindows();
    const full = localePath(locale, '/journal');
    if (winBridge) void winBridge.open(full, true).catch(() => undefined);
    else window.open(full, '_blank', 'noopener');
  };
  return (
    <div
      className={`${s.desk} ${showGuide ? s.deskWithGuide : ''}`}
      style={paletteCssVars(activePalette)}
      data-desk-theme={activePalette.id}
      data-desk-light={activePalette.light ? 'on' : 'off'}
    >
      <header className={s.head}>
        {focus ? (
          desktop ? (
            <a className={s.backBtn} href={localePath(locale, '/trade')} title={t('nav.backTerminal')} data-testid="desk-back-terminal">
              <Mark size={16} />
              <span>← {t('nav.terminal')}</span>
            </a>
          ) : (
            <button type="button" className={s.backBtn} onClick={onToggleFocus} title={t('focus.exit')} aria-label={t('focus.exit')} data-testid="desk-exit-focus">
              <Mark size={16} />
              <span>← {t('nav.menu')}</span>
            </button>
          )
        ) : null}
        <Pages ws={ws} />
        <div className={s.headEnd}>
          {/* Clear Live | Demo segmented switcher — always defaults to Live, 1 click exits Demo from anywhere */}
          <div className={`${s.modeSeg} ${demo ? s.modeSegDemo : ''}`} role="group" aria-label={tp('mode.label')} data-testid="desk-mode-switch" data-mode={demo ? 'demo' : 'live'}>
            <button
              type="button"
              className={!demo ? s.modeLiveOn : ''}
              aria-pressed={!demo}
              onClick={() => demo && stopPractice()}
              title={tp('mode.liveAbout')}
              data-testid="desk-mode-live"
            >
              {tp('mode.live')}
            </button>
            <button
              type="button"
              className={demo ? s.modeDemoOn : ''}
              aria-pressed={demo}
              onClick={() => !demo && void startPractice()}
              title={tp('mode.demoAbout')}
              data-testid="desk-mode-demo"
            >
              {tp('mode.demo')}
            </button>
          </div>

          {/* The day's result of this mode's account: a click opens the journal beside the desk (a tab of its own, or RXN
              Desktop's window) — the desk itself never navigates away; a build without the journal shows the figure alone. */}
          {(() => {
            const body = (
              <>
                <span className={s.finrezLbl}>{t('finrez.day')}</span>
                <b className={dayPnl === null ? '' : dayPnl > 0 ? s.finrezPos : dayPnl < 0 ? s.finrezNeg : ''}>
                  {dayPnl !== null ? f.usd(dayPnl, { signDisplay: 'exceptZero', maximumFractionDigits: 2, minimumFractionDigits: 2 }) : '—'}
                </b>
                {tradesToday > 0 ? <span className={s.finrezTrades}>· {tradesToday}</span> : null}
              </>
            );
            return JOURNAL_PAGE ? (
              <a className={s.finrez} href={localePath(locale, '/journal')} target="_blank" rel="noopener" onClick={openJournal} title={t('finrez.about')} data-testid="desk-finrez">
                {body}
              </a>
            ) : (
              <span className={s.finrez} title={t('finrez.about')} data-testid="desk-finrez">
                {body}
              </span>
            );
          })()}

          {/* The desk's colours: the palette's swatch alone, its name in the hint. */}
          <button
            type="button"
            className={s.themePill}
            onClick={(e) => open({ kind: 'theme', ...below(e.currentTarget, true) })}
            title={`${t('theme.title')}: ${themeName}`}
            aria-label={`${t('theme.title')}: ${themeName}`}
            data-testid="desk-theme-btn"
          >
            <span className={s.themeSwatch} style={{ background: activePalette.bg }} aria-hidden="true">
              <i style={{ background: activePalette.accent }} />
              <i style={{ background: activePalette.buy }} />
              <i style={{ background: activePalette.sell }} />
            </span>
            <PaletteGlyph className={s.themeGlyph} />
          </button>

          {/* Pinned Day Plan (`★`) switcher & 1-click multi-DOM launcher */}
          <DeskDayPlanPill />

          {/* The sync across devices: a cloud with its state's dot, the words in its hint. */}
          <CloudSyncPill />

          {/* The line to Hyperliquid as a coloured dot; a word beside it only when the line is slow, limited or down. The
              milliseconds stay in its hint and the network window. */}
          <button
            type="button"
            className={`${s.netPill} ${netWord ? '' : s.netDot} ${speed === 'good' ? s.netFast : speed === 'fair' || speed === 'limited' ? s.netMid : speed ? s.netSlow : ''}`}
            onClick={() => setNetOpen(true)}
            title={speed === 'limited' ? t('net.pillLimited') : speed === 'off' ? t('net.pillOff') : ping?.ms ? t('net.pillAbout', { ms: String(ping.ms) }) : t('net.title')}
            aria-label={`${t('net.title')}: ${t(`net.speed.${speed ?? 'wait'}` as 'net.speed.good')}`}
            data-testid="desk-net-pill"
            data-speed={speed ?? 'wait'}
          >
            <i aria-hidden="true" />
            {netWord ? <span>{t(`net.speed.${speed}` as 'net.speed.good')}</span> : null}
          </button>

          {ws.locked && (
            <button type="button" className={s.lockChip} onClick={() => useDesk.getState().dispatch({ t: 'lock', locked: false })} title={t('settings.lock')}>
              <LockGlyph />
              {t('settings.locked')}
            </button>
          )}
          {out.length > 0 && (
            <button type="button" className={s.headButton} onClick={(e) => open({ kind: 'popouts', ...below(e.currentTarget, true) })} aria-label={t('group.popout')}>
              <OutGlyph />
              <span className={s.count}>{out.length}</span>
            </button>
          )}
          <button type="button" className={s.headButton} onClick={(e) => open({ kind: 'add', near: null, ...below(e.currentTarget, true) })} aria-label={t('add.label')} data-testid="desk-add-btn">
            <PlusGlyph />
            <span>{t('add.button')}</span>
          </button>
          {/* «My rules» on the desk comes with the safety catch: a build without it loads and reads nothing here. */}
          {SAFETY && RulesDoor && <RulesDoor at="desk" />}
          <button type="button" className={s.headButton} onClick={(e) => open({ kind: 'layouts', ...below(e.currentTarget, true) })} data-testid="desk-layouts-btn">
            <LayoutGlyph />
            <span>{t('layouts.button')}</span>
          </button>
          {/* Labeled companion Windows / Tools dropdown — replaces the confusing mystery left icon rail! */}
          <button
            type="button"
            className={s.headButton}
            onClick={(e) => open({ kind: 'tools', ...below(e.currentTarget, true) })}
            aria-label={t('tools.button')}
            title={t('tools.button')}
            data-testid="desk-tools-btn"
          >
            <WindowsGlyph />
            <span>{t('tools.button')}</span>
          </button>
          {!desktop ? (
            <a className={s.headIcon} href={localePath(locale, '/apps')} title={t('net.downloadDesktop')} aria-label={t('net.downloadDesktop')} data-testid="desk-download-cta">
              <DesktopGlyph />
            </a>
          ) : null}
          {onToggleFocus ? (
            <button
              type="button"
              className={`${s.headIcon} ${focus ? s.headIconOn : ''}`}
              onClick={onToggleFocus}
              aria-label={focus ? t('focus.exit') : t('focus.enter')}
              title={focus ? t('focus.exit') : t('focus.enter')}
              data-testid="desk-focus-toggle"
            >
              <span aria-hidden="true">{focus ? '⤡' : '⤢'}</span>
            </button>
          ) : null}
          <button type="button" className={s.headIcon} onClick={(e) => open({ kind: 'settings', ...below(e.currentTarget, true) })} aria-label={t('settings.button')} title={t('settings.button')} data-testid="desk-settings-btn">
            <GearGlyph />
          </button>
          {wallet ? <div className={s.headWallet}>{wallet}</div> : null}
        </div>
      </header>
      {showGuide ? (
        <div className={s.guideBar} role="region" aria-label={t('guide.label')} data-testid="desk-guide">
          <Info label={t('guide.about')}>{t('guide.tip')}</Info>
          <span className={s.guideTip}>{t('layouts.ready')}</span>
          <div className={s.guidePresets}>
            {GUIDE_PRESETS.map((p) => {
              const name = t(`presets.${p}`);
              return (
                <button
                  key={p}
                  type="button"
                  className={s.guideChip}
                  onClick={() => {
                    /* A ready layout opens as a page of its own — the page in front is never wiped — or, when it is open
                       already, comes to the front. */
                    const st = useDesk.getState();
                    const open = st.ws?.pages.find((pg) => pg.name === name);
                    if (open) st.dispatch({ t: 'page', id: open.id });
                    else if (pagesFull()) useUi.getState().say(t('pages.full'));
                    else st.openPreset(p, name, false);
                  }}
                  data-testid={`guide-preset-${p}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <button type="button" className={s.guideClose} onClick={dismissGuide} aria-label={t('guide.hide')} title={t('guide.hide')} data-testid="desk-guide-close">
            <CloseGlyph />
          </button>
        </div>
      ) : null}
      <main className={s.main}>
        <h1 className="sr-only">{t('heading')}</h1>
        {boardScope && <Board key={page.id} scope={boardScope} root={page.root} floats={page.floats} build={page.build} locked={ws.locked} popOut={popOut} popIn={NOOP} />}
      </main>
      <Menus popOutOne={popOutOne} desktop={desktop} />
      <DeskLinks />
      {netOpen ? <NetworkDialog onClose={() => setNetOpen(false)} onPing={setPing} /> : null}
      {note && (
        <p className={s.note} role="status">
          {note}
        </p>
      )}
    </div>
  );
}

/** The pages as tabs: a click opens one, a double click renames it, a drag moves it, × closes it, + adds one. */
function Pages({ ws }: { ws: Workspace }) {
  const t = useT('workspace');
  const open = useUi((st) => st.open);
  const [editing, setEditing] = useState<string | null>(null);
  const dragging = useRef<string | null>(null);
  const dispatch = useDesk((st) => st.dispatch);
  return (
    <nav className={s.pages} aria-label={t('pages.label')}>
      <div className={s.pageList} role="tablist">
        {ws.pages.map((p, i) => {
          const on = p.id === ws.active;
          const count = windowsOfPage(p).length;
          return (
            <div
              key={p.id}
              className={s.page}
              data-on={on ? '' : undefined}
              draggable={editing !== p.id}
              onDragStart={(e) => {
                dragging.current = p.id;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', p.name);
              }}
              onDragOver={(e) => dragging.current && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging.current && dragging.current !== p.id) dispatch({ t: 'movePage', id: dragging.current, to: i });
                dragging.current = null;
              }}
            >
              {editing === p.id ? (
                <input
                  className={s.pageInput}
                  defaultValue={p.name}
                  maxLength={40}
                  aria-label={t('pages.rename')}
                  autoFocus
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => {
                    dispatch({ t: 'rename', id: p.id, name: e.currentTarget.value });
                    setEditing(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') setEditing(null);
                  }}
                />
              ) : (
                <button type="button" role="tab" aria-selected={on} className={s.pageButton} onClick={() => dispatch({ t: 'page', id: p.id })} onDoubleClick={() => setEditing(p.id)} title={t('pages.rename')}>
                  <span className={s.pageName}>{p.name}</span>
                  <span className={s.pageCount}>{count}</span>
                </button>
              )}
              {ws.pages.length > 1 && editing !== p.id && (
                <button type="button" className={s.pageClose} aria-label={t('pages.close', { name: p.name })} onClick={() => dispatch({ t: 'closePage', id: p.id })}>
                  <CloseGlyph />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button type="button" className={s.pageAdd} aria-label={t('pages.add')} title={t('pages.add')} onClick={(e) => open({ kind: 'pageAdd', ...below(e.currentTarget) })}>
        <PlusGlyph />
      </button>
    </nav>
  );
}

/** The desk's keys (`lib/workspace/keys.ts`), on the window in front. A key a window took for itself is its own. */
export function useDeskKeys(popOutOne: (id: string) => void, inPop = false) {
  useEffect(() => {
    const run = (cmd: DeskCommand) => {
      const st = useDesk.getState();
      const ws = st.ws;
      if (!ws) return false;
      const ui = useUi.getState();
      const api = boardApi();
      const id = st.focused && ws.windows[st.focused] ? st.focused : (api?.activePanel?.id ?? null);
      const panel = id ? api?.getPanel(id) : undefined;
      switch (cmd.do) {
        case 'escape':
          if (ui.menu) return ui.close(), true;
          if (api?.hasMaximizedGroup()) return api.exitMaximizedGroup(), true;
          return false;
        case 'search': {
          if (!id || ws.windows[id]!.type === 'positions' || ws.windows[id]!.type === 'orders') return false;
          const tab = document.querySelector(`[data-tab-window="${id}"]`);
          const r = tab?.getBoundingClientRect();
          ui.open({ kind: 'market', window: id, text: cmd.text, ticker: true, x: r ? r.left : window.innerWidth / 2 - 180, y: r ? r.bottom + 4 : 96 });
          return true;
        }
        case 'link':
          if (!id) return false;
          st.dispatch({ t: 'link', id, link: cmd.link });
          return true;
        case 'maximize':
          if (!panel || panel.group.api.location.type !== 'grid') return false;
          if (panel.group.api.isMaximized()) panel.group.api.exitMaximized();
          else panel.group.api.maximize();
          return true;
        case 'float':
          if (!panel || inPop) return false;
          if (panel.group.api.location.type === 'floating') panel.group.api.moveTo({ position: 'right' });
          else api?.addFloatingGroup(panel);
          return true;
        case 'popout':
          if (!id || inPop) return false;
          popOutOne(id);
          return true;
        case 'add':
          ui.open({ kind: 'add', near: id, x: window.innerWidth - 300, y: 44 });
          return true;
        case 'close':
          if (!id) return false;
          st.dispatch({ t: 'close', id });
          return true;
        case 'lock':
          st.dispatch({ t: 'lock', locked: !ws.locked });
          return true;
        case 'page': {
          if (inPop) return false;
          const i = ws.pages.findIndex((p) => p.id === ws.active);
          const next = ws.pages[(i + cmd.step + ws.pages.length) % ws.pages.length];
          if (next) st.dispatch({ t: 'page', id: next.id });
          return true;
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      // A menu open takes its own keys, Esc aside.
      if (useUi.getState().menu && e.key !== 'Escape') return;
      const cmd = commandOf(e, isTyping(e.target));
      if (cmd && run(cmd)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popOutOne, inPop]);
}

/** The windows out in a browser window, in order. */
export const windowsOfPop = (pop: Popout): string[] => windowsIn(pop.root);
