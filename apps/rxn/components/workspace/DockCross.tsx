'use client';

import type { DockviewApi } from 'dockview-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent as ReactDragEvent, type RefObject } from 'react';
import { useT } from '@/i18n/client';
import { ARM_CELL, ARM_GAP, armSize, deskLanding, deskShare, docks, docksDesk, landing, sideDirection, SIDES, type Arm, type Box, type Carried, type DeskRoot, type Side } from '@/lib/workspace/cross';
import s from './workspace.module.css';

type Over = Readonly<{ group: string; floating: boolean; box: Box }>;
type Aim = Readonly<{ on: 'stack' | 'desk'; arm: Arm }>;

const same = (a: Box, b: Box) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;

/** A window with the place it will take filled: the picture on an arm. */
function ArmGlyph({ arm }: { arm: Arm }) {
  const fill = { left: { x: 3, y: 4, width: 7, height: 12 }, right: { x: 10, y: 4, width: 7, height: 12 }, top: { x: 3, y: 4, width: 14, height: 6 }, bottom: { x: 3, y: 10, width: 14, height: 6 }, center: { x: 3, y: 7, width: 14, height: 9 } }[arm];
  return (
    <svg viewBox="0 0 20 20" width="60%" height="60%" aria-hidden="true">
      <rect x="3" y="4" width="14" height="12" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <rect {...fill} rx="1" fill="currentColor" opacity={arm === 'center' ? 0.75 : 1} />
      {arm === 'center' && <path d="M3.6 5.6h4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
    </svg>
  );
}

/**
 * The cross a carried window is docked by (`lib/workspace/cross.ts`): drawn over the board only while a window or a
 * stack is carried by the mouse — five places on the stack under the pointer, one on each side of the desk — beside the
 * layout library's own places at a stack's edges, which stay as they were. A place aimed at shows where the window will
 * stand; let go there, the window is moved by the library's own move, and the board tells the desk as after any drag.
 */
export function DockCross({ api, host }: { api: DockviewApi | null; host: RefObject<HTMLDivElement | null> }) {
  const t = useT('workspace');
  const [carried, setCarried] = useState<Carried | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const [desk, setDesk] = useState<Box | null>(null);
  const live = useRef<{ carried: Carried | null; over: Over | null }>({ carried: null, over: null });
  live.current = { carried, over };

  const end = useCallback(() => {
    setCarried(null);
    setOver(null);
    setAim(null);
  }, []);

  // A window or a stack taken by the mouse: the cross stands until it is let go.
  useEffect(() => {
    if (!api) return;
    const start = (next: Carried, native: unknown) => {
      // Carried by a finger the library moves the window by its own places: the cross is the mouse's.
      if (typeof DragEvent === 'undefined' || !(native instanceof DragEvent)) return;
      const box = host.current?.getBoundingClientRect();
      setDesk(box ? { x: 0, y: 0, w: box.width, h: box.height } : null);
      setAim(null);
      setOver(null);
      setCarried(next);
    };
    const subs = [
      api.onWillDragPanel((e) => start({ kind: 'panel', id: e.panel.id, from: e.panel.group.id, alone: e.panel.group.panels.length < 2 }, e.nativeEvent)),
      api.onWillDragGroup((e) => start({ kind: 'group', id: e.group.id, from: e.group.id, alone: false }, e.nativeEvent)),
    ];
    return () => {
      for (const sub of subs) sub.dispose();
    };
  }, [api, host]);

  // While carried: the stack under the pointer, and the end of the carry wherever it is let go.
  useEffect(() => {
    if (!carried || !api) return;
    const onOver = (e: DragEvent) => {
      const box = host.current;
      const el = e.target instanceof Element ? e.target.closest('.dv-groupview') : null;
      if (!box || !el || !box.contains(el)) return;
      const group = api.groups.find((g) => g.element === el);
      if (!group) return;
      const frame = box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const next: Over = { group: group.id, floating: group.api.location.type !== 'grid', box: { x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height } };
      const was = live.current.over;
      if (was && was.group === next.group && same(was.box, next.box)) return;
      setOver(next);
    };
    const onEnd = () => setTimeout(end, 0);
    document.addEventListener('dragover', onOver, true);
    document.addEventListener('dragend', onEnd, true);
    document.addEventListener('drop', onEnd, true);
    return () => {
      document.removeEventListener('dragover', onOver, true);
      document.removeEventListener('dragend', onEnd, true);
      document.removeEventListener('drop', onEnd, true);
    };
  }, [carried, api, host, end]);

  const land = useCallback(
    (on: Aim['on'], arm: Arm) => {
      const { carried: c, over: o } = live.current;
      try {
        if (!api || !c) return;
        const stack = (id: string) => api.groups.find((g) => g.id === id);
        if (on === 'stack') {
          const to = o ? stack(o.group) : undefined;
          if (!to || !docks(c, { group: to.id, floating: o!.floating }, arm)) return;
          if (c.kind === 'panel') api.getPanel(c.id)?.api.moveTo({ group: to, position: arm });
          else stack(c.id)?.api.moveTo({ group: to, position: arm });
          return;
        }
        if (arm === 'center' || !docksDesk(c, api.groups.length)) return;
        if (c.kind === 'group') {
          stack(c.id)?.api.moveTo({ position: arm });
          return;
        }
        const panel = api.getPanel(c.id);
        if (!panel) return;
        const fresh = api.addGroup({ direction: sideDirection(arm) });
        panel.api.moveTo({ group: fresh, position: 'center' });
      } catch {
        // A move the library refused leaves the desk as it stood.
      } finally {
        end();
      }
    },
    [api, end],
  );

  if (!carried || !desk) return null;

  const place = (on: Aim['on'], arm: Arm, open: boolean, style: CSSProperties) => {
    const aimed = aim?.on === on && aim.arm === arm;
    const over_ = (e: ReactDragEvent) => {
      if (!open) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (!aimed) setAim({ on, arm });
    };
    const labelKey = on === 'desk' ? (`dock.desk_${arm}` as const) : (`dock.${arm}` as const);
    return (
      <div
        key={`${on}-${arm}`}
        className={s.crossArm}
        data-on={on}
        data-arm={arm}
        data-aimed={aimed ? '' : undefined}
        data-off={open ? undefined : ''}
        data-testid={`dock-${on}-${arm}`}
        title={t(labelKey as 'dock.center')}
        style={style}
        onDragEnter={over_}
        onDragOver={over_}
        onDragLeave={() => setAim((was) => (was && was.on === on && was.arm === arm ? null : was))}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          land(on, arm);
        }}
      >
        <ArmGlyph arm={arm} />
      </div>
    );
  };

  const target = over ? { group: over.group, floating: over.floating } : null;
  const size = over ? armSize(over.box) : 0;
  const stackArms = over && target && size > 0 ? (Object.keys(ARM_CELL) as Arm[]).map((arm) => ({ arm, open: docks(carried, target, arm) })) : [];
  const hub = stackArms.some((a) => a.open);
  const deskOpen = docksDesk(carried, api?.groups.length ?? 0);
  /* A side of the desk: the share the layout library will give the window there, read from how the desk is split now. */
  const deskRoot = ((): DeskRoot | null => {
    if (!api || aim?.on !== 'desk') return null;
    const grid = api.toJSON().grid as { orientation?: string; root?: { type?: string; data?: unknown } } | undefined;
    if (grid?.orientation !== 'HORIZONTAL' && grid?.orientation !== 'VERTICAL') return null;
    return { orientation: grid.orientation, parts: grid.root?.type === 'branch' && Array.isArray(grid.root.data) ? grid.root.data.length : 1 };
  })();
  const shown = aim ? (aim.on === 'stack' ? (over ? landing(over.box, aim.arm) : null) : aim.arm === 'center' ? null : deskLanding(desk, aim.arm, deskShare(deskRoot, aim.arm, carried.kind === 'group' || carried.alone))) : null;
  const aimLabel = aim ? t((aim.on === 'desk' ? `dock.desk_${aim.arm}` : `dock.${aim.arm}`) as 'dock.center') : null;
  const edge: Record<Side, CSSProperties> = { top: { left: '50%', top: 10, marginLeft: -22 }, bottom: { left: '50%', bottom: 10, marginLeft: -22 }, left: { top: '50%', left: 10, marginTop: -22 }, right: { top: '50%', right: 10, marginTop: -22 } };

  return (
    <div className={s.cross} aria-hidden="true" data-testid="dock-cross">
      {shown && (
        <div className={s.crossLand} data-testid="dock-landing" style={{ left: shown.x, top: shown.y, width: shown.w, height: shown.h }}>
          {aimLabel ? <span className={s.crossLandTag}>{aimLabel}</span> : null}
        </div>
      )}
      {over && hub && (
        <div className={s.crossHub} style={{ left: over.box.x + over.box.w / 2, top: over.box.y + over.box.h / 2, gridTemplateColumns: `repeat(3, ${size}px)`, gridTemplateRows: `repeat(3, ${size}px)`, gap: ARM_GAP }}>
          {stackArms.map(({ arm, open }) => place('stack', arm, open, { gridRow: ARM_CELL[arm][0], gridColumn: ARM_CELL[arm][1] }))}
        </div>
      )}
      {deskOpen && SIDES.map((side) => place('desk', side, true, edge[side]))}
    </div>
  );
}
