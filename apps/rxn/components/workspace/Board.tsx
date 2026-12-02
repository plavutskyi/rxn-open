'use client';

import 'dockview-react/dist/styles/dockview.css';
import { DockviewReact, type DockviewApi, type DockviewReadyEvent, type IDockviewHeaderActionsProps, type IDockviewPanelHeaderProps, type IDockviewPanelProps, type IWatermarkPanelProps } from 'dockview-react';
import { Component, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { ACCOUNT_WINDOWS, type Instrument, type WindowSettings } from '@/lib/workspace/contract';
import { fromDockview, PANEL, toDockview } from '@/lib/workspace/dock';
import { useWire } from '@/lib/workspace/market';
import { useMarket } from '@/lib/market/store';
import { useSpot } from '@/lib/spot/store';
import { hasSpot, perpCoin } from '@/lib/workspace/wire';
import { placeFor, windowsIn, type Float, type LayoutNode } from '@/lib/workspace/model';
import { windowDef } from '@/lib/workspace/registry';
import { useDesk } from '@/lib/workspace/store';
import { DockCross } from './DockCross';
import { CloseGlyph, FloatGlyph, GripGlyph, LayoutGlyph, LinkGlyph, MaxGlyph, MoreGlyph, OutGlyph, PlusGlyph, RestoreGlyph, SplitGlyph } from './glyphs';
import { below, setBoard, useUi } from './ui';
import s from './workspace.module.css';

/** Which part of the desk a board draws: a page of the desk, or the windows out in this browser window. */
export type Scope = Readonly<{ page: string }> | Readonly<{ pop: string }>;

type BoardCtx = Readonly<{
  scope: Scope;
  /** Windows of a stack out to a new browser window (the desk only). */
  popOut: (windows: readonly string[], active: string | null, size: { w: number; h: number }) => void;
  /** The windows out in this browser window back to the desk (a window out there only). */
  popIn: () => void;
}>;

const Ctx = createContext<BoardCtx | null>(null);
const useBoard = () => useContext(Ctx)!;

/** Module-level constant so DockviewReact never sees a fresh `theme` reference on re-renders (which would trigger `updateOptions` + `layout(w,h,true)` mid-sash-drag and snap panes back!). */
const DOCK_THEME = { name: 'rxn', className: s.theme };

/** When a newly added window is a full-span root edge (e.g. shared Chart across top/bottom of 2+ panes), place a root Dockview group. */
function rootEdgeFor(root: LayoutNode | null, id: string, shown: ReadonlySet<string>): 'above' | 'below' | 'left' | 'right' | null {
  if (!root || root.kind !== 'split' || shown.size < 2) return null;
  const first = root.children[0];
  const last = root.children[root.children.length - 1];
  if (first?.kind === 'tabs' && first.windows.length === 1 && first.windows[0] === id) return root.dir === 'column' ? 'above' : 'left';
  if (last?.kind === 'tabs' && last.windows.length === 1 && last.windows[0] === id) return root.dir === 'column' ? 'below' : 'right';
  return null;
}

/**
 * One board of the desk: the layout library (dockview) drawing a page's tree — or the windows out in this
 * browser window — and every change of it by hand (a drag, a split, a seam, a float) told to the desk as the tree it now
 * is. The desk's state is the truth: windows it adds or takes away (from a menu, another page, a window coming back)
 * are put in or taken out here, beside the windows they stood with; a page laid out anew (`build`) is drawn whole.
 */
export function Board({ scope, root, floats, build, locked, popOut, popIn }: { scope: Scope; root: LayoutNode | null; floats: readonly Float[]; build: number; locked: boolean } & Omit<BoardCtx, 'scope'>) {
  const t = useT('workspace');
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<DockviewApi | null>(null);
  /* The same, as the cross a carried window is docked by hears it: once the board is drawn. */
  const [dock, setDock] = useState<DockviewApi | null>(null);
  const applying = useRef(0);
  const sashDragging = useRef(false);
  const reported = useRef('');
  const built = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const tree = useRef({ root, floats });
  tree.current = { root, floats };

  const title = useCallback((id: string) => {
    const w = useDesk.getState().ws?.windows[id];
    return w ? t(windowDef(w.type).title) : id;
  }, [t]);

  const report = useCallback(() => {
    frame.current = null;
    const a = api.current;
    if (!a || applying.current || sashDragging.current) return;
    const now = fromDockview(a.toJSON());
    const text = JSON.stringify(now);
    if (text === reported.current) return;
    reported.current = text;
    const { dispatch } = useDesk.getState();
    if ('page' in scope) dispatch({ t: 'layout', page: scope.page, root: now.root, floats: now.floats });
    else dispatch({ t: 'popLayout', pop: scope.pop, root: now.root });
  }, [scope]);

  const reportSoon = useCallback(() => {
    if (sashDragging.current) return;
    if (frame.current === null) frame.current = requestAnimationFrame(report);
  }, [report]);

  useEffect(() => {
    const finishSash = () => {
      if (!sashDragging.current) return;
      sashDragging.current = false;
      /* Wait one frame after pointerup so Dockview's own saveProportions() completes before persisting the final split ratios. */
      if (frame.current === null) frame.current = requestAnimationFrame(report);
    };
    window.addEventListener('pointerup', finishSash);
    window.addEventListener('pointercancel', finishSash);
    return () => {
      window.removeEventListener('pointerup', finishSash);
      window.removeEventListener('pointercancel', finishSash);
    };
  }, [report]);

  /** The tree drawn whole: a page opened, laid out anew, or first drawn. */
  const drawAll = useCallback(() => {
    const a = api.current;
    const box = host.current;
    if (!a || !box) return;
    const { root: r, floats: f } = tree.current;
    applying.current += 1;
    try {
      if (!r && !f.length) a.clear();
      else a.fromJSON(toDockview(r, f, Math.max(320, box.clientWidth), Math.max(240, box.clientHeight), title) as never);
    } catch {
      a.clear();
    } finally {
      applying.current -= 1;
    }
    reported.current = JSON.stringify(fromDockview(a.toJSON()));
  }, [title]);

  /** What the desk holds and the board does not, put in beside its neighbours; what the board holds and the desk does not, out. */
  const reconcile = useCallback(() => {
    const a = api.current;
    if (!a) return;
    const { root: r, floats: f } = tree.current;
    const want = new Set([...windowsIn(r), ...f.flatMap((x) => x.tabs.windows)]);
    const ws = useDesk.getState().ws;
    let changed = false;
    applying.current += 1;
    try {
      for (const panel of [...a.panels]) {
        if (want.has(panel.id)) continue;
        a.removePanel(panel);
        changed = true;
      }
      const shown = new Set(a.panels.map((p) => p.id));
      const add = (id: string, position: Record<string, unknown>) => {
        if (!ws?.windows[id]) return;
        a.addPanel({ id, component: PANEL.content, tabComponent: PANEL.tab, title: title(id), ...position } as never);
        shown.add(id);
        changed = true;
      };
      for (const id of windowsIn(r)) {
        if (shown.has(id)) continue;
        const edgeSide = rootEdgeFor(r, id, shown);
        if (edgeSide) {
          const fresh = a.addGroup({ direction: edgeSide });
          add(id, { position: { referenceGroup: fresh } });
          continue;
        }
        const at = placeFor(r, id, shown);
        add(id, at ? { position: { referencePanel: at.near, direction: at.side } } : shown.size ? { position: { direction: 'right' } } : {});
      }
      for (const fl of f) {
        for (const id of fl.tabs.windows) {
          if (shown.has(id)) continue;
          const mate = fl.tabs.windows.find((w) => shown.has(w));
          add(id, mate ? { position: { referencePanel: mate, direction: 'within' } } : { floating: { x: fl.box.x, y: fl.box.y, width: fl.box.w, height: fl.box.h } });
        }
      }
    } finally {
      applying.current -= 1;
    }
    if (changed) reportSoon();
  }, [title, reportSoon]);

  const onReady = useCallback(
    (event: DockviewReadyEvent) => {
      api.current = event.api;
      setDock(event.api);
      setBoard(event.api);
      drawAll();
      built.current = build;
      event.api.onDidLayoutChange(() => {
        if (!applying.current) reportSoon();
      });
      event.api.onDidActivePanelChange(({ panel }) => {
        if (panel) useDesk.getState().focus(panel.id);
      });
    },
    // The board is drawn once per page and scope; later changes come through `build` and the tree.
    [],
  );

  useEffect(() => {
    if (!api.current || built.current === build) return;
    built.current = build;
    drawAll();
  }, [build, drawAll]);

  useEffect(() => {
    reconcile();
  }, [root, floats, reconcile]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      setBoard(null);
    },
    [],
  );

  const ctx = useMemo(() => ({ scope, popOut, popIn }), [scope, popOut, popIn]);
  const inPop = 'pop' in scope;

  return (
    <Ctx.Provider value={ctx}>
      <div
        ref={host}
        className={s.board}
        data-locked={locked ? '' : undefined}
        onPointerDownCapture={(e) => {
          if (e.target instanceof Element && e.target.closest('.dv-sash')) {
            sashDragging.current = true;
          }
        }}
      >
        <DockviewReact
          className={s.dock}
          theme={DOCK_THEME}
          components={COMPONENTS}
          tabComponents={TABS}
          rightHeaderActionsComponent={GroupActions}
          watermarkComponent={Empty}
          onReady={onReady}
          disableDnd={locked}
          disableFloatingGroups={inPop}
          floatingGroupBounds="boundedWithinViewport"
          floatingGroupDragHandle="tabbar"
          singleTabMode="default"
          disableTabsOverflowList
          scrollbars="native"
        />
        {!locked && <DockCross api={dock} host={host} />}
      </div>
    </Ctx.Provider>
  );
}

// ---------- A window inside its panel ----------

class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** A window as its panel holds it: its kind's component, handed the window's market, colour, settings and size. */
function WindowPanel({ api }: IDockviewPanelProps) {
  const id = api.id;
  const t = useT('workspace');
  const win = useDesk((st) => st.ws?.windows[id]);
  const [size, setSize] = useState({ w: api.width, h: api.height });
  useEffect(() => {
    setSize({ w: api.width, h: api.height });
    const sub = api.onDidDimensionsChange((e) => setSize({ w: Math.round(e.width), h: Math.round(e.height) }));
    return () => sub.dispose();
  }, [api]);
  const onSettings = useCallback((settings: WindowSettings) => useDesk.getState().dispatch({ t: 'settings', id, settings }), [id]);
  const onInstrument = useCallback((instrument: Instrument) => useDesk.getState().dispatch({ t: 'instrument', id, instrument }), [id]);
  if (!win) return null;
  const Win = windowDef(win.type).component;
  return (
    <div className={s.panel} onPointerDownCapture={() => useDesk.getState().focus(id)} data-window={win.type}>
      <Guard fallback={<p className={s.failed}>{t('failed')}</p>}>
        <Win id={id} instrument={win.instrument} link={win.link} settings={win.settings} onSettings={onSettings} onInstrument={onInstrument} size={size} />
      </Guard>
    </div>
  );
}

const COMPONENTS = { [PANEL.content]: WindowPanel };

// ---------- A window's tab ----------

/** The tab of a window: its colour, its kind, its market — each a click away — and its close. */
function WindowTab({ api }: IDockviewPanelHeaderProps) {
  const id = api.id;
  const t = useT('workspace');
  const win = useDesk((st) => st.ws?.windows[id]);
  const focused = useDesk((st) => st.focused === id);
  const open = useUi((st) => st.open);
  if (!win) return null;
  const def = windowDef(win.type);
  const Icon = def.icon;
  const account = ACCOUNT_WINDOWS.includes(win.type);
  return (
    <div
      className={s.tab}
      data-tab-window={id}
      data-account={account ? '' : undefined}
      data-focused={focused ? '' : undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        open({ kind: 'tab', window: id, x: e.clientX, y: e.clientY });
      }}
    >
      <GripGlyph className={s.tabGrip} />
      {!account && (
        <button
          type="button"
          className={s.link}
          data-link={win.link ?? undefined}
          title={win.link ? t('link.is', { color: t(`link.colors.${win.link}`) }) : t('link.alone')}
          aria-label={win.link ? t('link.is', { color: t(`link.colors.${win.link}`) }) : t('link.alone')}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => open({ kind: 'link', window: id, ...below(e.currentTarget) })}
        >
          <LinkGlyph />
        </button>
      )}
      <Icon className={s.tabIcon} />
      <span className={s.tabTitle}>{t(def.title)}</span>
      {!account && <MarketButton id={id} instrument={win.instrument} />}
      <button
        type="button"
        className={s.tabClose}
        aria-label={t('group.close')}
        title={t('group.close')}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          useDesk.getState().dispatch({ t: 'close', id });
        }}
      >
        <CloseGlyph />
      </button>
    </div>
  );
}

/** The window's market on its tab: coin click opens market search; PERP/SPOT pill toggles kind in 1 click! */
function MarketButton({ id, instrument }: { id: string; instrument: Instrument }) {
  const t = useT('workspace');
  const wire = useWire(instrument);
  const open = useUi((st) => st.open);
  const short = instrument.kind === 'spot' ? wire.name : (instrument.dex ? `${instrument.dex}:` : '') + instrument.coin;
  const toggleKind = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const nextKind = instrument.kind === 'perp' ? 'spot' : 'perp';
    /* The same coin in its other kind — or, where the venue has none, a word why and nothing moved: the search is a click
       on the coin, never this flip (a pick there moves the window's whole colour). A HIP-3 perp keeps its dex. */
    if (nextKind === 'spot') {
      const spotState = useSpot.getState();
      if (spotState.read && !hasSpot(instrument.coin, spotState)) return useUi.getState().say(t('market.noSpot', { coin: instrument.coin }));
      useDesk.getState().dispatch({ t: 'instrument', id, instrument: { coin: instrument.coin, kind: 'spot', ...(instrument.dex ? { dex: instrument.dex } : {}) } });
      return;
    }
    const mkt = useMarket.getState();
    const nextPerp: Instrument = { coin: instrument.coin, kind: 'perp', ...(instrument.dex ? { dex: instrument.dex } : {}) };
    if (Object.keys(mkt.known).length > 0 && !mkt.known[perpCoin(nextPerp)]) return useUi.getState().say(t('market.noPerp', { coin: instrument.coin }));
    useDesk.getState().dispatch({ t: 'instrument', id, instrument: nextPerp });
  };
  return (
    <span className={s.marketGroup}>
      <button
        type="button"
        className={s.market}
        aria-label={t('market.change', { market: wire.name })}
        title={t('market.change', { market: wire.name })}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => open({ kind: 'market', window: id, text: '', ...below(e.currentTarget) })}
      >
        <span className={s.marketName}>{short}</span>
      </button>
      <button
        type="button"
        className={s.kindBtn}
        data-kind={instrument.kind}
        data-testid="tab-kind-toggle"
        title={t('kind.toggle')}
        aria-label={`${t(`kind.${instrument.kind}`)} — ${t('kind.toggle')}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={toggleKind}
      >
        {t(`kind.${instrument.kind}`)}
      </button>
    </span>
  );
}

const TABS = { [PANEL.tab]: WindowTab };

// ---------- A stack's own buttons ----------

/** Under this width a stack's buttons fold into one. */
const COMPACT_BELOW = 330;

/** At a stack's right: a window into it, float or dock, out to a new browser window (or back), maximize. */
function GroupActions({ api, containerApi, group, activePanel, panels }: IDockviewHeaderActionsProps) {
  const t = useT('workspace');
  const { scope, popOut, popIn } = useBoard();
  const open = useUi((st) => st.open);
  const [, redraw] = useState(0);
  useEffect(() => {
    const sub = containerApi.onDidLayoutChange(() => redraw((n) => n + 1));
    return () => sub.dispose();
  }, [containerApi]);
  const floating = api.location.type === 'floating';
  const maximized = !floating && api.isMaximized();
  const inPop = 'pop' in scope;
  /* A locked layout takes no new split: «⊞» stands only while it may. */
  const locked = useDesk((st) => st.ws?.locked === true);
  const canSplit = !inPop && !locked;
  const windows = panels.map((p) => p.id);
  // A narrow stack keeps its tab whole: Quick Split + More stay reachable in one click.
  if (api.width < COMPACT_BELOW && activePanel)
    return (
      <div className={s.actions}>
        {canSplit && (
          <button
            type="button"
            className={s.action}
            aria-label={t('split.button')}
            title={t('split.button')}
            data-testid="pane-split"
            onClick={(e) => open({ kind: 'split', window: activePanel.id, ...below(e.currentTarget, true) })}
          >
            <SplitGlyph />
          </button>
        )}
        <button type="button" className={s.action} aria-label={t('group.more')} title={t('group.more')} onClick={(e) => open({ kind: 'tab', window: activePanel.id, ...below(e.currentTarget, true) })}>
          <MoreGlyph />
        </button>
      </div>
    );
  return (
    <div className={s.actions}>
      {canSplit && activePanel && (
        <button
          type="button"
          className={s.action}
          aria-label={t('split.button')}
          title={t('split.button')}
          data-testid="pane-split"
          onClick={(e) => open({ kind: 'split', window: activePanel.id, ...below(e.currentTarget, true) })}
        >
          <SplitGlyph />
        </button>
      )}
      <button type="button" className={s.action} aria-label={t('add.here')} title={t('add.here')} onClick={(e) => open({ kind: 'add', near: activePanel?.id ?? windows[0] ?? null, ...below(e.currentTarget, true) })}>
        <PlusGlyph />
      </button>
      {!inPop && (
        <button
          type="button"
          className={s.action}
          aria-label={floating ? t('group.dock') : t('group.float')}
          title={floating ? t('group.dock') : t('group.float')}
          onClick={() => {
            if (floating) group.api.moveTo({ position: 'right' });
            else containerApi.addFloatingGroup(group, { width: Math.min(560, api.width), height: Math.min(520, api.height) });
          }}
        >
          {floating ? <LayoutGlyph /> : <FloatGlyph />}
        </button>
      )}
      <button
        type="button"
        className={s.action}
        aria-label={inPop ? t('group.popin') : t('group.popout')}
        title={inPop ? t('group.popin') : t('group.popout')}
        onClick={() => (inPop ? popIn() : popOut(windows, activePanel?.id ?? null, { w: api.width, h: api.height }))}
      >
        <OutGlyph />
      </button>
      {!floating && (
        <button
          type="button"
          className={s.action}
          aria-label={maximized ? t('group.restore') : t('group.maximize')}
          title={maximized ? t('group.restore') : t('group.maximize')}
          onClick={() => (maximized ? api.exitMaximized() : api.maximize())}
        >
          {maximized ? <RestoreGlyph /> : <MaxGlyph />}
        </button>
      )}
    </div>
  );
}

// ---------- An empty page ----------

function Empty(_: IWatermarkPanelProps) {
  const t = useT('workspace');
  const open = useUi((st) => st.open);
  return (
    <div className={s.empty}>
      <p className={s.emptyTitle}>{t('empty.title')}</p>
      <p className={s.emptyLine}>{t('empty.line')}</p>
      <div className={s.emptyRow}>
        <button type="button" className={s.primary} onClick={(e) => open({ kind: 'add', near: null, ...below(e.currentTarget) })}>
          <PlusGlyph />
          {t('add.button')}
        </button>
        <button type="button" className={s.quiet} onClick={(e) => open({ kind: 'layouts', ...below(e.currentTarget) })}>
          <LayoutGlyph />
          {t('layouts.button')}
        </button>
      </div>
    </div>
  );
}
