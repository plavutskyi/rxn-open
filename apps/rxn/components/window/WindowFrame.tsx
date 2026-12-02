'use client';

import {
  memo,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { fullRect, type Handle } from '@/lib/window/geometry';
import { dropAt, dropIn, moveIn, placed, resizeIn, type Drop } from '@/lib/window/layout';
import { canGoOut, goOut } from '@/lib/window/out';
import { useWindows } from '@/lib/window/store';
import { useT } from '@/i18n/client';
import { Mark } from '../Mark';
import { CloseGlyph, FullGlyph, OutGlyph } from './glyphs';
import s from './window.module.css';

const HANDLES: readonly Handle[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];
const HANDLE_CLASS: Record<Handle, string> = {
  n: s.handleN!,
  s: s.handleS!,
  e: s.handleE!,
  w: s.handleW!,
  nw: s.handleNw!,
  ne: s.handleNe!,
  sw: s.handleSw!,
  se: s.handleSe!,
};

/**
 * One block on the desk on a computer: the head with its title and its buttons, dragged by the head and stretched by
 * every edge and corner; on the whole screen, a head of its own with «Exit full screen». The block in front has the
 * keyboard and the orange corners. Locked, the block holds where it stands: no drag, no stretch, no close. What is
 * inside comes from the block's own `render` and is not drawn again while the frame moves.
 */
export function WindowFrame({ id, z }: { id: string; z: number }) {
  const t = useT('pwa');
  const spec = useWindows((st) => st.specs[id]);
  const win = useWindows((st) => placed(st.layout, id));
  const full = useWindows((st) => st.layout.full === id);
  const front = useWindows((st) => st.layout.windows.at(-1)?.id === id);
  const locked = useWindows((st) => st.locked);
  const dragging = useWindows((st) => st.dragging === id);
  const viewport = useWindows((st) => st.viewport);
  const frame = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const begin = useDrag(id);

  // The block takes the keyboard when it takes or gives back the whole screen.
  useEffect(() => {
    const node = frame.current;
    if (node && full && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
  }, [full]);

  if (!spec || !win) return null;
  const rect = full ? fullRect(viewport) : win.rect;
  const actions = useWindows.getState();
  // Onto another monitor: a block that says how to open on its own, in a browser that can.
  const out = spec.detach && canGoOut() ? (
    <button type="button" className={s.tool} aria-label={t('window.goOut')} title={t('window.goOut')} onClick={() => void goOut(id)}>
      <OutGlyph />
    </button>
  ) : null;

  return (
    <div
      ref={frame}
      className={`${s.window} ${full ? s.full : ''} ${front ? s.front : ''} ${locked ? s.locked : ''} ${dragging ? s.dragging : ''}`}
      style={{ transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`, width: rect.width, height: rect.height, zIndex: full ? 1000 : 2 * (z + 1) }}
      role="region"
      aria-labelledby={titleId}
      tabIndex={-1}
      data-window={id}
      data-window-full={full ? '' : undefined}
      onPointerDownCapture={() => actions.raise(id)}
      onFocusCapture={() => !full && actions.raise(id)}
      onKeyDown={full ? trapFocus : undefined}
    >
      <div className={s.panel}>
        {full ? (
          <div className={`${s.head} ${s.headFull}`}>
            <span className={s.brand}>
              <Mark size={26} />
              <span className={s.word}>RXN</span>
            </span>
            <h2 id={titleId} className={`${s.title} ${s.titleFull}`}>
              {spec.title}
            </h2>
            <div className={s.tools}>
              {out}
              <button type="button" className={s.exit} onClick={() => actions.exitFull()}>
                <CloseGlyph />
                {t('window.exitFull')}
              </button>
            </div>
          </div>
        ) : (
          <div
            className={s.head}
            onPointerDown={(event) => !locked && !isControl(event) && begin(event, 'move')}
            onDoubleClick={(event) => !isControl(event) && actions.full(id)}
          >
            {spec.icon && <span className={s.icon}>{spec.icon}</span>}
            <h2 id={titleId} className={s.title}>
              {spec.title}
            </h2>
            <div className={s.tools}>
              <button type="button" className={s.tool} aria-label={t('window.full')} title={t('window.full')} onClick={() => actions.full(id)}>
                <FullGlyph />
              </button>
              {out}
              {!locked && (
                <button type="button" className={s.tool} aria-label={t('window.close')} title={t('window.close')} disabled={spec.held} onClick={() => actions.dismiss(id)}>
                  <CloseGlyph />
                </button>
              )}
            </div>
          </div>
        )}
        <div className={s.body}>
          <Body render={spec.render} />
        </div>
      </div>
      {!full && !locked && HANDLES.map((handle) => (
        <span
          key={handle}
          className={`${s.handle} ${HANDLE_CLASS[handle]}`}
          aria-hidden="true"
          data-handle={handle}
          onPointerDown={(event) => begin(event, handle)}
          onPointerEnter={() => actions.setEdge(edgeOf(rect, handle))}
          onPointerLeave={() => actions.setEdge(null)}
        />
      ))}
      {!full && (
        <>
          <span className={`${s.bracket} ${s.bracketNw}`} aria-hidden="true" />
          <span className={`${s.bracket} ${s.bracketNe}`} aria-hidden="true" />
          <span className={`${s.bracket} ${s.bracketSw}`} aria-hidden="true" />
          <span className={`${s.bracket} ${s.bracketSe}`} aria-hidden="true" />
        </>
      )}
    </div>
  );
}

/** The seam line an edge handle stands on: the middle of the seam beside that edge; none for a corner. */
function edgeOf(r: { x: number; y: number; width: number; height: number }, handle: Handle): { axis: 'x' | 'y'; at: number } | null {
  if (handle === 'e') return { axis: 'x', at: r.x + r.width + 4 };
  if (handle === 'w') return { axis: 'x', at: r.x - 4 };
  if (handle === 's') return { axis: 'y', at: r.y + r.height + 4 };
  if (handle === 'n') return { axis: 'y', at: r.y - 4 };
  return null;
}

/** The block's contents: drawn when the block opens or its `render` changes, never because the frame moved. */
export const Body = memo(function Body({ render }: { render: () => ReactNode }) {
  return <>{render()}</>;
});

const isControl = (event: ReactPointerEvent | ReactMouseEvent) => Boolean((event.target as HTMLElement).closest('button, a, input, select, textarea'));

/** On the whole screen the keyboard stays in the block: Tab past the last control comes back to the first. */
function trapFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return;
  const box = event.currentTarget;
  const stops = [...box.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
    (node) => node.offsetParent !== null,
  );
  if (!stops.length) return event.preventDefault();
  const first = stops[0]!;
  const last = stops.at(-1)!;
  const at = document.activeElement;
  if (event.shiftKey && (at === first || at === box)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (at === last || at === box)) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * A drag by the head (`move`) or by an edge or corner: every step is worked out from where the blocks stood when the
 * pointer went down, at most once a frame; the layout is remembered when the pointer lets go. Dragged by the head over
 * another block, or back over its own place, the block shows where it will snap and snaps there when let go.
 */
function useDrag(id: string) {
  return (event: ReactPointerEvent<HTMLElement>, kind: 'move' | Handle) => {
    if (event.button !== 0) return;
    const store = useWindows.getState();
    const start = store.layout;
    const own = placed(start, id);
    if (!store.desk || store.locked || start.full === id || !own) return;
    event.preventDefault();
    event.stopPropagation();
    const x0 = event.clientX;
    const y0 = event.clientY;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    let last: PointerEvent | null = null;
    let frame = 0;
    let drop: Drop | null = null;
    const apply = () => {
      frame = 0;
      if (!last) return;
      const dx = last.clientX - x0;
      const dy = last.clientY - y0;
      const next = kind === 'move' ? moveIn(start, id, own.rect, dx, dy) : resizeIn(start, id, kind, dx, dy);
      // A drop needs a real move: a click on the head is not a drag home.
      drop = kind === 'move' && Math.hypot(dx, dy) > 6 ? dropAt(start, id, own.rect, last.clientX, last.clientY) : null;
      useWindows.getState().drag(next.layout, drop ? [] : next.guides, { id, drop, from: kind === 'move' ? own.rect : undefined });
    };
    const onMove = (move: PointerEvent) => {
      last = move;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onUp = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        apply();
      }
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      document.documentElement.removeAttribute('data-window-drag');
      useWindows.getState().settle(drop ? dropIn(start, id, own.rect, drop) : undefined);
    };
    // While a block moves, nothing under the pointer takes the drag.
    document.documentElement.setAttribute('data-window-drag', kind);
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };
}
