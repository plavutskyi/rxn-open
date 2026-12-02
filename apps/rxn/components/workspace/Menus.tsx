'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { JOURNAL_PAGE, PILOT, SCREENER, SENTENCE, SHADOW } from '@/lib/network';
import { useProDomGlobal } from '@/lib/prodom/global';
import { DOM_THEMES, customColorsOf, paletteCssVars, resolvePalette, resolveThemeId, type DomThemeId } from '@/lib/prodom/themes';
import { ACCOUNT_WINDOWS, LINK_COLORS, WINDOW_TYPES, type Instrument, type InstrumentKind, type WindowType } from '@/lib/workspace/contract';
import { DESK_KEYS } from '@/lib/workspace/keys';
import { searchChoices, usePerpChoices, useSpotChoices } from '@/lib/workspace/market';
import { useMarket } from '@/lib/market/store';
import { useSpot } from '@/lib/spot/store';
import { hasSpot, perpCoin } from '@/lib/workspace/wire';
import { marketKey, windowsOfPage, type Side, type Workspace } from '@/lib/workspace/model';
import { desktopWindows } from '@/lib/workspace/network';
import { PRESETS, type PresetId } from '@/lib/workspace/presets';
import { windowDef } from '@/lib/workspace/registry';
import { pagesFull, useDesk } from '@/lib/workspace/store';
import { ChartGlyph, CloseGlyph, DomGlyph, EyeGlyph, FloatGlyph, LockGlyph, MaxGlyph, OutGlyph, PlusGlyph, PositionsGlyph, SearchGlyph, SplitGlyph } from './glyphs';
import { boardApi, useUi, type Menu } from './ui';
import s from './workspace.module.css';

export const GUIDE_KEY = 'rxn.desk.guide.v1';
export const GUIDE_EVENT = 'rxn-desk-guide';

/**
 * The desk's menus, one open at a time, all drawn here over the windows: a window's market and colour, a
 * tab's own menu, «+» a window, the pages' ready layouts, the saved layouts, and the settings with every desk key.
 * Esc or a click outside closes the one open.
 */
export function Menus({ popOutOne, desktop = false }: { popOutOne: (id: string) => void; desktop?: boolean }) {
  const menu = useUi((st) => st.menu);
  const close = useUi((st) => st.close);
  const ws = useDesk((st) => st.ws);
  if (!menu || !ws) return null;
  return (
    <Pop x={menu.x} y={menu.y} wide={menu.kind === 'market' || menu.kind === 'settings' || menu.kind === 'layouts'} onClose={close}>
      <Body menu={menu} ws={ws} close={close} popOutOne={popOutOne} desktop={desktop} />
    </Pop>
  );
}

function Body({ menu, ws, close, popOutOne, desktop }: { menu: Menu; ws: Workspace; close: () => void; popOutOne: (id: string) => void; desktop: boolean }) {
  switch (menu.kind) {
    case 'market':
      return <MarketMenu id={menu.window} ws={ws} text={menu.text} ticker={menu.ticker === true} initialKind={menu.initialKind} close={close} />;
    case 'link':
      return <LinkMenu id={menu.window} ws={ws} close={close} />;
    case 'tab':
      return <TabMenu id={menu.window} ws={ws} close={close} popOutOne={popOutOne} at={{ x: menu.x, y: menu.y }} />;
    case 'split':
      return <SplitMenu id={menu.window} ws={ws} close={close} at={{ x: menu.x, y: menu.y }} />;
    case 'add':
      return <AddMenu near={menu.near} ws={ws} close={close} />;
    case 'layouts':
      return <LayoutsMenu ws={ws} close={close} />;
    case 'pageAdd':
      return <PageAddMenu close={close} />;
    case 'settings':
      return <SettingsMenu ws={ws} />;
    case 'popouts':
      return <PopoutsMenu ws={ws} close={close} />;
    case 'theme':
      return <ThemeMenu close={close} />;
    case 'tools':
      return <ToolsMenu close={close} desktop={desktop} />;
  }
}

/** A menu at a place, kept inside the screen, closed by Esc or a click outside. */
function Pop({ x, y, wide, onClose, children }: { x: number; y: number; wide: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });
  const rawGlobal = useProDomGlobal((st) => st.raw);
  const palette = useMemo(() => resolvePalette(resolveThemeId(rawGlobal.theme), customColorsOf(rawGlobal.customColors)), [rawGlobal.theme, rawGlobal.customColors]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = Math.max(8, Math.min(x, window.innerWidth - r.width - 8));
    const ny = y + r.height > window.innerHeight - 8 ? Math.max(8, window.innerHeight - r.height - 8) : y;
    setAt({ x: nx, y: ny });
  }, [x, y]);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    // A beat later: the click that opened the menu does not close it.
    const timer = setTimeout(() => document.addEventListener('pointerdown', down, true), 0);
    document.addEventListener('keydown', key, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [onClose]);
  return createPortal(
    <div
      ref={box}
      className={`${s.menu} ${wide ? s.menuWide : ''}`}
      style={{ ...paletteCssVars(palette), left: at.x, top: at.y }}
      data-desk-light={palette.light ? 'on' : 'off'}
      role="dialog"
    >
      {children}
    </div>,
    document.body,
  );
}

// ---------- A window's market ----------

/**
 * A window's market search — the desk's one way to a coin. From the window's tab it moves the window's colour to the coin
 * picked; typed on the desk (a letter pressed anywhere outside a field), it is the ticker: the colour moves, and the
 * coin's perp and spot books and charts the colour misses open beside it (the model's `ticker`). The person may turn the
 * opening off for the ticker here; it stays so on this device.
 */
const OPEN_SET_KEY = 'rxn.desk.ticker-opens.v1';
const readOpenSet = (): boolean => {
  try {
    return localStorage.getItem(OPEN_SET_KEY) !== 'off';
  } catch {
    return true;
  }
};

function MarketMenu({ id, ws, text, ticker, initialKind, close }: { id: string; ws: Workspace; text: string; ticker: boolean; initialKind?: InstrumentKind; close: () => void }) {
  const t = useT('workspace');
  const win = ws.windows[id];
  const [openSet, setOpenSet] = useState(() => ticker && readOpenSet());
  const [query, setQuery] = useState(text);
  const [kind, setKind] = useState<InstrumentKind>(initialKind ?? win?.instrument.kind ?? 'perp');
  const [at, setAt] = useState(0);
  const perps = usePerpChoices();
  const spots = useSpotChoices();
  const found = useMemo(() => searchChoices(kind === 'spot' ? spots : perps, query, 40), [kind, perps, spots, query]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => setAt(0), [query, kind]);
  if (!win) return null;
  const pick = (instrument: Instrument) => {
    if (openSet) {
      /* The ticker: the coin by its perp's name, and which of its perp and spot the venue lists. */
      const perp = instrument.kind === 'perp' ? instrument : { coin: instrument.coin, kind: 'perp' as const };
      const listed = Boolean(useMarket.getState().known[perpCoin(perp)]);
      const spot = hasSpot(instrument.coin, useSpot.getState());
      useDesk.getState().dispatch({ t: 'ticker', instrument: perp, perp: listed, spot, from: id, page: ws.active });
    } else useDesk.getState().dispatch({ t: 'instrument', id, instrument });
    close();
  };
  const color = win.link ? t(`link.colors.${win.link}`) : null;
  return (
    <div className={s.marketMenu}>
      <div className={s.searchRow}>
        <SearchGlyph className={s.searchIcon} />
        <input
          ref={input}
          className={s.search}
          value={query}
          placeholder={t('market.placeholder')}
          aria-label={t('market.search')}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setAt((n) => Math.min(found.length - 1, n + 1));
            else if (e.key === 'ArrowUp') setAt((n) => Math.max(0, n - 1));
            else if (e.key === 'Enter' && found[at]) pick(found[at]!.instrument);
            else if (e.key === 'Tab') {
              e.preventDefault();
              setKind((k) => (k === 'perp' ? 'spot' : 'perp'));
            } else return;
            e.preventDefault();
          }}
        />
        <div className={s.seg} role="radiogroup" aria-label={t('market.search')}>
          {(['perp', 'spot'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={s.segItem} onClick={() => setKind(k)}>
              {t(k === 'perp' ? 'market.perps' : 'market.spot')}
            </button>
          ))}
        </div>
      </div>
      {(color || ticker) && (
        <p className={s.menuNote} data-testid="ticker-note">
          {win.link ? <span className={s.dot} data-link={win.link} aria-hidden="true" /> : null}
          {openSet ? (color ? t('market.ticker', { color }) : t('market.tickerNew')) : color ? t('link.is', { color }) : null}
        </p>
      )}
      <div className={s.results} role="listbox" aria-label={t('market.search')}>
        {found.length === 0 && <p className={s.menuEmpty}>{(kind === 'spot' ? spots : perps).length === 0 ? t('market.reading') : t('market.none')}</p>}
        {found.map((c, i) => (
          <button key={`${c.instrument.kind}:${marketKey(c.instrument)}`} type="button" role="option" aria-selected={i === at} className={s.result} data-at={i === at ? '' : undefined} onMouseEnter={() => setAt(i)} onClick={() => pick(c.instrument)}>
            <span className={s.resultName}>
              {c.instrument.dex ? <span className={s.dex}>{c.instrument.dex}</span> : null}
              {c.instrument.kind === 'spot' ? c.name : c.instrument.coin}
            </span>
            <span className={`${s.resultMove} ${c.change === null ? '' : c.change >= 0 ? s.up : s.down}`}>{c.change === null ? '' : `${c.change >= 0 ? '+' : ''}${c.change.toFixed(2)}%`}</span>
          </button>
        ))}
      </div>
      {ticker && (
        <label className={s.check}>
          <input
            type="checkbox"
            checked={openSet}
            onChange={(e) => {
              setOpenSet(e.target.checked);
              try {
                localStorage.setItem(OPEN_SET_KEY, e.target.checked ? 'on' : 'off');
              } catch {
                /* Kept for this visit only. */
              }
            }}
            data-testid="ticker-open-set"
          />
          {t('market.openSet')}
        </label>
      )}
      <p className={s.menuFoot}>{t('market.hint')}</p>
    </div>
  );
}

// ---------- A window's colour ----------

function LinkMenu({ id, ws, close }: { id: string; ws: Workspace; close: () => void }) {
  const t = useT('workspace');
  const win = ws.windows[id];
  if (!win) return null;
  const set = (link: (typeof LINK_COLORS)[number] | null) => {
    useDesk.getState().dispatch({ t: 'link', id, link });
    close();
  };
  return (
    <div className={s.linkMenu}>
      <p className={s.menuHead}>{t('link.label')}</p>
      <div className={s.swatches} role="radiogroup" aria-label={t('link.label')}>
        {LINK_COLORS.map((c, i) => {
          const market = ws.links[c];
          return (
            <button key={c} type="button" role="radio" aria-checked={win.link === c} className={s.swatch} data-link={c} onClick={() => set(c)} title={t(`link.colors.${c}`)}>
              <span className={s.swatchDot} aria-hidden="true" />
              <span className={s.swatchName}>{t(`link.colors.${c}`)}</span>
              <span className={s.swatchCoin}>{market ? marketKey(market) : ''}</span>
              <kbd className={s.kbd}>Alt {i + 1}</kbd>
            </button>
          );
        })}
        <button type="button" role="radio" aria-checked={win.link === null} className={s.swatch} onClick={() => set(null)}>
          <span className={s.swatchDot} data-none="" aria-hidden="true" />
          <span className={s.swatchName}>{t('link.none')}</span>
          <span className={s.swatchCoin} />
          <kbd className={s.kbd}>Alt 0</kbd>
        </button>
      </div>
      {!ACCOUNT_WINDOWS.includes(win.type) && (
        <label className={s.check} title={t('link.lockLine')}>
          <input type="checkbox" checked={win.lockKind} onChange={(e) => useDesk.getState().dispatch({ t: 'lockKind', id, lock: e.target.checked })} data-testid="link-lock" />
          {t('link.lock')}
        </label>
      )}
      <p className={s.menuNote}>{t('link.about')}</p>
    </div>
  );
}

// ---------- A tab's own menu ----------

function TabMenu({ id, ws, close, popOutOne, at: lastAt }: { id: string; ws: Workspace; close: () => void; popOutOne: (id: string) => void; at: { x: number; y: number } }) {
  const t = useT('workspace');
  const win = ws.windows[id];
  if (!win) return null;
  const panel = boardApi()?.getPanel(id);
  const inPage = windowsOfPage(ws.pages.find((p) => p.id === ws.active) ?? ws.pages[0]!).includes(id);
  const floating = panel?.group.api.location.type === 'floating';
  const item = (icon: ReactNode, label: string, run: () => void, keys?: string) => (
    <button
      type="button"
      className={s.item}
      onClick={() => {
        run();
        close();
      }}
    >
      {icon}
      <span>{label}</span>
      {keys && <kbd className={s.kbd}>{keys}</kbd>}
    </button>
  );
  return (
    <div className={s.list}>
      <div className={s.swatchRow} role="radiogroup" aria-label={t('link.label')}>
        {LINK_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={win.link === c} className={s.swatchMini} data-link={c} title={t(`link.colors.${c}`)} aria-label={t(`link.colors.${c}`)} onClick={() => (useDesk.getState().dispatch({ t: 'link', id, link: c }), close())} />
        ))}
        <button type="button" role="radio" aria-checked={win.link === null} className={s.swatchMini} data-none="" title={t('link.none')} aria-label={t('link.none')} onClick={() => (useDesk.getState().dispatch({ t: 'link', id, link: null }), close())} />
      </div>
      <button type="button" className={s.item} onClick={() => useUi.getState().open({ kind: 'split', window: id, x: lastAt.x, y: lastAt.y })}>
        <SplitGlyph />
        <span>{t('split.button')}</span>
      </button>
      <button type="button" className={s.item} onClick={() => useUi.getState().open({ kind: 'add', near: id, x: lastAt.x, y: lastAt.y })}>
        <PlusGlyph />
        <span>{t('add.here')}</span>
        <kbd className={s.kbd}>Alt N</kbd>
      </button>
      {inPage && panel && item(<OutGlyph />, t('group.popout'), () => popOutOne(id), 'Alt O')}
      {inPage && panel && item(<FloatGlyph />, floating ? t('group.dock') : t('group.float'), () => (floating ? panel.group.api.moveTo({ position: 'right' }) : boardApi()?.addFloatingGroup(panel)), 'Alt F')}
      {panel && !floating && item(<MaxGlyph />, panel.group.api.isMaximized() ? t('group.restore') : t('group.maximize'), () => (panel.group.api.isMaximized() ? panel.group.api.exitMaximized() : panel.group.api.maximize()), 'Alt M')}
      {item(<CloseGlyph />, t('group.close'), () => useDesk.getState().dispatch({ t: 'close', id }), 'Alt W')}
    </div>
  );
}

// ---------- «+» a window ----------

/** The market a new window opens on: the window it goes beside, the one in front, or BTC. */
function startOf(ws: Workspace, near: string | null): { instrument: Instrument; link: Workspace['windows'][string]['link'] } {
  const base = (near && ws.windows[near]) || (useDesk.getState().focused && ws.windows[useDesk.getState().focused!]) || null;
  if (base && base.type !== 'positions' && base.type !== 'orders') return { instrument: { ...base.instrument, kind: 'perp' }, link: base.link };
  return { instrument: { coin: 'BTC', kind: 'perp' }, link: 'orange' };
}

function AddMenu({ near, ws, close }: { near: string | null; ws: Workspace; close: () => void }) {
  const t = useT('workspace');
  const page = ws.pages.find((p) => p.id === ws.active);
  const onPage = new Set((page ? windowsOfPage(page) : []).map((id) => ws.windows[id]?.type));
  const add = (type: WindowType) => {
    const start = startOf(ws, near);
    const account = type === 'positions' || type === 'orders';
    useDesk.getState().dispatch({ t: 'add', type, instrument: start.instrument, link: account ? null : start.link, place: { page: ws.active, near, side: near ? 'within' : 'right' } });
    close();
  };
  return (
    <div className={s.list}>
      <p className={s.menuHead}>{t('add.label')}</p>
      {WINDOW_TYPES.map((type) => {
        const def = windowDef(type);
        const Icon = def.icon;
        const taken = Boolean(def.single) && onPage.has(type);
        return (
          <button key={type} type="button" className={s.item} disabled={taken} title={taken ? t('add.one', { type: t(def.title) }) : undefined} onClick={() => add(type)}>
            <Icon />
            <span>{t(def.title)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Layouts ----------

function presetNames(t: ReturnType<typeof useT<'workspace'>>): Record<PresetId, string> {
  return Object.fromEntries(PRESETS.map((p) => [p, t(`presets.${p}`)])) as Record<PresetId, string>;
}

function LayoutsMenu({ ws, close }: { ws: Workspace; close: () => void }) {
  const t = useT('workspace');
  const saved = useDesk((st) => st.saved);
  const [name, setName] = useState('');
  const [asking, setAsking] = useState(false);
  const names = presetNames(t);
  const page = ws.pages.find((p) => p.id === ws.active);
  return (
    <div className={s.layouts}>
      <p className={s.menuHead}>{t('layouts.ready')}</p>
      {PRESETS.map((p) => (
        <div key={p} className={s.preset}>
          <PresetMap id={p} />
          <div className={s.presetText}>
            <span className={s.presetName}>{names[p]}</span>
            <span className={s.presetLine}>{t(`presetLines.${p}`)}</span>
          </div>
          <button type="button" className={s.chip} aria-label={t('layouts.pageLabel', { name: names[p] })} onClick={() => (pagesFull() ? useUi.getState().say(t('pages.full')) : useDesk.getState().openPreset(p, names[p], false), close())}>
            {t('layouts.asPage')}
          </button>
          <button type="button" className={s.chip} aria-label={t('layouts.hereLabel', { name: names[p] })} onClick={() => (useDesk.getState().openPreset(p, names[p], true), close())}>
            {t('layouts.here')}
          </button>
        </div>
      ))}
      <p className={s.menuHead}>{t('layouts.saved')}</p>
      {saved.length === 0 && <p className={s.menuNote}>{t('layouts.none')}</p>}
      {saved.map((item) => (
        <div key={item.id} className={s.savedRow}>
          <button type="button" className={s.savedName} aria-label={t('layouts.open', { name: item.snap.name })} onClick={() => (pagesFull() ? useUi.getState().say(t('pages.full')) : useDesk.getState().dispatch({ t: 'open', snap: item.snap, replace: null }), close())}>
            {item.snap.name}
          </button>
          <button type="button" className={s.iconButton} aria-label={t('layouts.delete', { name: item.snap.name })} title={t('layouts.delete', { name: item.snap.name })} onClick={() => useDesk.getState().deleteSaved(item.id)}>
            <CloseGlyph />
          </button>
        </div>
      ))}
      <form
        className={s.saveRow}
        onSubmit={(e) => {
          e.preventDefault();
          useDesk.getState().saveLayout(name || page?.name || t('pages.blankName'));
          setName('');
        }}
      >
        <input className={s.field} value={name} maxLength={40} placeholder={page?.name ?? t('layouts.name')} aria-label={t('layouts.name')} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className={s.primary}>
          {t('layouts.save')}
        </button>
      </form>
      <div className={s.resetRow}>
        {/* Only a ready layout's page goes back to it: a page of the person's own (renamed, saved, built by hand) has no
            ready layout to return to, and is never wiped to another. */}
        {page && presetOf(page.name, names) ? (
          <button type="button" className={s.quiet} onClick={() => (useDesk.getState().openPreset(presetOf(page.name, names)!, page.name, true), close())}>
            {t('layouts.resetPage')}
          </button>
        ) : null}
        {asking ? (
          <span className={s.ask}>
            <span>{t('layouts.resetAsk')}</span>
            <button type="button" className={s.danger} onClick={() => (useDesk.getState().resetDesk(), close())}>
              {t('layouts.confirm')}
            </button>
            <button type="button" className={s.quiet} onClick={() => setAsking(false)}>
              {t('layouts.cancel')}
            </button>
          </span>
        ) : (
          <button type="button" className={s.quiet} onClick={() => setAsking(true)}>
            {t('layouts.resetDesk')}
          </button>
        )}
      </div>
    </div>
  );
}

/** The ready layout a page came from, by its name; none for a page of the person's own. */
function presetOf(name: string, names: Record<PresetId, string>): PresetId | null {
  return PRESETS.find((p) => names[p] === name) ?? null;
}

/** A ready layout drawn small: its windows as blocks where they stand. */
function PresetMap({ id }: { id: PresetId }) {
  return <span className={s.map} data-preset={id} aria-hidden="true" />;
}

function PageAddMenu({ close }: { close: () => void }) {
  const t = useT('workspace');
  const names = presetNames(t);
  return (
    <div className={s.list}>
      <p className={s.menuHead}>{t('pages.add')}</p>
      {PRESETS.map((p) => (
        <button key={p} type="button" className={s.item} onClick={() => (pagesFull() ? useUi.getState().say(t('pages.full')) : useDesk.getState().openPreset(p, names[p], false), close())}>
          <PresetMap id={p} />
          <span>{names[p]}</span>
        </button>
      ))}
      <button type="button" className={s.item} onClick={() => (pagesFull() ? useUi.getState().say(t('pages.full')) : useDesk.getState().dispatch({ t: 'open', snap: { name: t('pages.blankName'), root: null, floats: [], windows: [] }, replace: null }), close())}>
        <span className={s.map} data-preset="blank" aria-hidden="true" />
        <span>{t('pages.blank')}</span>
      </button>
    </div>
  );
}

// ---------- Settings: one place ----------

function SettingsMenu({ ws }: { ws: Workspace }) {
  const t = useT('workspace');
  const [showGuide, setShowGuide] = useState(() => {
    try {
      return localStorage.getItem(GUIDE_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const toggleGuide = (next: boolean) => {
    setShowGuide(next);
    try {
      localStorage.setItem(GUIDE_KEY, next ? 'on' : 'off');
    } catch {
      /* Storage unavailable. */
    }
    window.dispatchEvent(new CustomEvent(GUIDE_EVENT, { detail: next }));
  };
  return (
    <div className={s.settings}>
      <p className={s.menuHead}>{t('settings.layout')}</p>
      <label className={s.toggle}>
        <input type="checkbox" checked={ws.locked} onChange={(e) => useDesk.getState().dispatch({ t: 'lock', locked: e.target.checked })} />
        <span className={s.toggleTrack} aria-hidden="true" />
        <span className={s.toggleText}>
          <span>
            <LockGlyph /> {t('settings.lock')}
          </span>
          <span className={s.dim}>{t('settings.lockLine')}</span>
        </span>
        <kbd className={s.kbd}>Alt L</kbd>
      </label>
      <label className={s.toggle}>
        <input type="checkbox" checked={showGuide} onChange={(e) => toggleGuide(e.target.checked)} data-testid="desk-guide-toggle" />
        <span className={s.toggleTrack} aria-hidden="true" />
        <span className={s.toggleText}>
          <span>{t('guide.toggle')}</span>
          <span className={s.dim}>{t('guide.toggleLine')}</span>
        </span>
      </label>
      <p className={s.menuHead}>{t('settings.keys')}</p>
      <p className={s.menuNote}>{t('settings.keysLine')}</p>
      <dl className={s.keys}>
        {DESK_KEYS.map((k) => (
          <div key={k.does} className={s.keyRow}>
            <dt>
              <kbd className={s.kbd}>{k.keys}</kbd>
            </dt>
            <dd>{t(`keys.${k.does}` as 'keys.search')}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------- Quick Split & Attach (1-click pane layout builder) ----------

function SplitMenu({ id, ws, close, at }: { id: string; ws: Workspace; close: () => void; at: { x: number; y: number } }) {
  const t = useT('workspace');
  const win = ws.windows[id];
  if (!win) return null;
  const baseInstrument: Instrument = ACCOUNT_WINDOWS.includes(win.type) ? { coin: 'BTC', kind: 'perp' } : win.instrument;
  const link = ACCOUNT_WINDOWS.includes(win.type) ? 'orange' : win.link;
  const spotState = useSpot.getState();
  /* A coin without a spot pair offers no spot window: never another coin's in its place. */
  const coinHasSpot = baseInstrument.kind === 'spot' || !spotState.read || hasSpot(baseInstrument.coin, spotState);
  const spotInstrument: Instrument = { coin: baseInstrument.coin, kind: 'spot' };
  const spotLink = link;
  /* One positions table a page: the strip is offered only while the page has none. */
  const page = ws.pages.find((p) => p.id === ws.active);
  const hasPositions = page ? windowsOfPage(page).some((w) => ws.windows[w]?.type === 'positions') : false;

  const spawn = (type: WindowType, instrument: Instrument, useLink: Workspace['windows'][string]['link'], near: string | null, side: Side, settings?: Record<string, unknown>) => {
    useDesk.getState().dispatch({
      t: 'add',
      type,
      instrument,
      link: ACCOUNT_WINDOWS.includes(type) ? null : useLink,
      /* «This pane»: the pane itself splits in two; «Whole page»: an edge of the page. */
      place: { page: ws.active, near, side, own: near !== null },
      ...(settings ? { settings } : {}),
    });
    close();
  };

  return (
    <div className={s.list} data-testid="split-menu">
      <p className={s.menuHead}>{t('split.local')}</p>
      {win.type === 'chart' ? (
        <>
          <button type="button" className={s.item} onClick={() => spawn('dom', baseInstrument, link, id, 'right')} data-testid="split-dom-right">
            <DomGlyph />
            <span>{t('split.domRight')}</span>
          </button>
          <button type="button" className={s.item} onClick={() => spawn('dom', baseInstrument, link, id, 'below')} data-testid="split-dom-below">
            <DomGlyph />
            <span>{t('split.domBelow')}</span>
          </button>
          {coinHasSpot ? (
            <>
              <button type="button" className={s.item} onClick={() => spawn('dom', spotInstrument, spotLink, id, 'right', { watchOnly: true })} data-testid="split-spot-watch">
                <EyeGlyph />
                <span>{t('split.spotWatch')}</span>
              </button>
              <button type="button" className={s.item} onClick={() => spawn('chart', spotInstrument, spotLink, id, 'below', { frame: '1m' })} data-testid="split-spot-chart">
                <ChartGlyph />
                <span>{t('split.spotChartBelow')}</span>
              </button>
            </>
          ) : null}
        </>
      ) : (
        <>
          <button type="button" className={s.item} onClick={() => spawn('chart', baseInstrument, link, id, 'below', { frame: '1m' })} data-testid="split-chart-below">
            <ChartGlyph />
            <span>{t('split.chartBelow')}</span>
          </button>
          <button type="button" className={s.item} onClick={() => spawn('chart', baseInstrument, link, id, 'above', { frame: '1m' })} data-testid="split-chart-above">
            <ChartGlyph />
            <span>{t('split.chartAbove')}</span>
          </button>
          {coinHasSpot && baseInstrument.kind !== 'spot' ? (
            <button type="button" className={s.item} onClick={() => spawn('dom', spotInstrument, spotLink, id, 'right', { watchOnly: true })} data-testid="split-spot-watch">
              <EyeGlyph />
              <span>{t('split.spotWatch')}</span>
            </button>
          ) : null}
          <button type="button" className={s.item} onClick={() => spawn('dom', baseInstrument, link, id, 'right')} data-testid="split-dom-right">
            <DomGlyph />
            <span>{t('split.domRight')}</span>
          </button>
        </>
      )}
      <p className={s.menuHead}>{t('split.shared')}</p>
      <button type="button" className={s.item} onClick={() => spawn('chart', baseInstrument, link, null, 'above', { frame: '1m' })} data-testid="split-shared-top">
        <ChartGlyph />
        <span>{t('split.sharedChartTop')}</span>
      </button>
      <button type="button" className={s.item} onClick={() => spawn('chart', baseInstrument, link, null, 'below', { frame: '1m' })} data-testid="split-shared-bottom">
        <ChartGlyph />
        <span>{t('split.sharedChartBottom')}</span>
      </button>
      {!hasPositions ? (
        <button type="button" className={s.item} onClick={() => spawn('positions', baseInstrument, null, null, 'below')} data-testid="split-positions-bottom">
          <PositionsGlyph />
          <span>{t('split.positionsBottom')}</span>
        </button>
      ) : null}
      <button type="button" className={s.item} onClick={() => useUi.getState().open({ kind: 'add', near: id, x: at.x, y: at.y })}>
        <PlusGlyph />
        <span>{t('split.moreWindows')}</span>
      </button>
    </div>
  );
}

// ---------- Instant Global Theme Picker ----------

function ThemeMenu({ close }: { close: () => void }) {
  const t = useT('workspace');
  const tp = useT('prodom');
  const current = useProDomGlobal((st) => st.raw.theme) ?? 'obsidian';
  const pick = (id: DomThemeId) => {
    useProDomGlobal.getState().set({ theme: id });
    useDesk.getState().dispatch({ t: 'clearDomSetting', keys: ['theme'] });
    close();
  };
  return (
    <div className={s.list} data-testid="desk-theme-menu">
      <p className={s.menuHead}>{t('theme.title')}</p>
      {DOM_THEMES.map((id) => {
        const th = resolvePalette(id);
        const active = current === id;
        return (
          <button
            key={id}
            type="button"
            className={`${s.item} ${active ? s.itemActive : ''}`}
            aria-pressed={active}
            onClick={() => pick(id)}
            data-testid={`desk-theme-${id}`}
          >
            <span className={s.themeSwatch} style={{ background: th.bg }} aria-hidden="true">
              <i style={{ background: th.accent }} />
              <i style={{ background: th.buy }} />
              <i style={{ background: th.sell }} />
            </span>
            <span>{tp(`panel.themes.${id}` as 'panel.themes.obsidian')}</span>
            {active ? <span className={s.themeCheck}>✓</span> : null}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Companion Windows / Tools Menu (replaces mystery left icon rail) ----------

function ToolsMenu({ close, desktop }: { close: () => void; desktop: boolean }) {
  const t = useT('workspace');
  const locale = useLocale();
  const openTool = (href: string, reuse: boolean) => {
    close();
    const winBridge = desktopWindows();
    const full = href === '/desk' ? `${localePath(locale, '/desk')}?desktop=1` : localePath(locale, href);
    if (winBridge) {
      void winBridge.open(full, reuse).catch(() => undefined);
    } else {
      window.open(full, '_blank', 'noopener');
    }
  };
  return (
    <div className={s.list} data-testid="desk-tools-menu">
      <a className={s.item} href={localePath(locale, '/trade')} onClick={close} data-testid="tool-main-terminal">
        <ChartGlyph />
        <span>← {t('nav.backTerminal')}</span>
      </a>
      <p className={s.menuHead}>{desktop ? t('tools.desktopTitle') : t('tools.webTitle')}</p>
      {/* A second desk is RXN Desktop's: in a browser one tab holds the desk, and a second would only ask to take it. */}
      {desktop ? (
        <button type="button" className={s.item} onClick={() => openTool('/desk', false)} data-testid="tool-new-desk">
          <SplitGlyph />
          <span>{t('rail.newDesk')}</span>
          <kbd className={s.kbd}>Ctrl+N</kbd>
        </button>
      ) : null}
      {/* A page this build does not serve is not offered: it would open on «not found». */}
      {SCREENER ? (
        <button type="button" className={s.item} onClick={() => openTool('/screener', true)} data-testid="tool-screener">
          <SearchGlyph />
          <span>{t('rail.screener')}</span>
          {desktop ? <kbd className={s.kbd}>Ctrl+⇧+S</kbd> : null}
        </button>
      ) : null}
      {JOURNAL_PAGE ? (
        <button type="button" className={s.item} onClick={() => openTool('/journal', true)} data-testid="tool-journal">
          <OutGlyph />
          <span>{t('rail.journal')}</span>
          {desktop ? <kbd className={s.kbd}>Ctrl+⇧+J</kbd> : null}
        </button>
      ) : null}
      <button type="button" className={s.item} onClick={() => openTool('/portfolio', true)} data-testid="tool-portfolio">
        <PositionsGlyph />
        <span>{t('rail.portfolio')}</span>
      </button>
      {PILOT || SHADOW || SENTENCE ? (
        <button type="button" className={s.item} onClick={() => openTool('/autopilot', true)} data-testid="tool-autopilot">
          <OutGlyph />
          <span>{t('rail.bots')}</span>
        </button>
      ) : null}
      <button type="button" className={s.item} onClick={() => openTool('/markets', true)} data-testid="tool-markets">
        <OutGlyph />
        <span>{t('rail.markets')}</span>
      </button>
      <p className={s.menuFoot}>{t('tools.note')}</p>
    </div>
  );
}

// ---------- Windows out on other monitors ----------

function PopoutsMenu({ ws, close }: { ws: Workspace; close: () => void }) {
  const t = useT('workspace');
  return (
    <div className={s.list}>
      <p className={s.menuHead}>{t('group.popout')}</p>
      {Object.values(ws.popouts).map((pop) => {
        const names = windowsInPop(ws, pop.id)
          .map((id) => ws.windows[id])
          .filter(Boolean)
          .map((w) => `${t(windowDef(w!.type).title)}${w!.type === 'positions' || w!.type === 'orders' ? '' : ` · ${marketKey(w!.instrument)}`}`);
        return (
          <button key={pop.id} type="button" className={s.item} onClick={() => (useDesk.getState().dispatch({ t: 'popin', pop: pop.id }), close())}>
            <OutGlyph />
            <span>{names.join(', ')}</span>
            <span className={s.dim}>{t('group.popin')}</span>
          </button>
        );
      })}
    </div>
  );
}

const windowsInPop = (ws: Workspace, pop: string): string[] => {
  const p = ws.popouts[pop];
  if (!p) return [];
  const walk = (n: typeof p.root): string[] => (n.kind === 'tabs' ? [...n.windows] : n.children.flatMap(walk));
  return walk(p.root);
};
