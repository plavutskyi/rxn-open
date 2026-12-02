'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import s from './info.module.css';

/** How far a note keeps from the screen's edge, and from its «i». */
const EDGE = 8;
const GAP = 10;

type Place = Readonly<{ left: number; top: number; room: number }>;

/**
 * The «i»: the details that stay off the screen until asked. A tap or the keyboard opens a short note beside it; Escape,
 * a second tap or a tap elsewhere closes it. The note stands over the whole page, kept on the
 * screen, so a block's edge or a low band never cuts it; a scroll or a resize under it closes it. `side` keeps the note off
 * the figure it explains: `under` opens below a header's label and its figure both, `above` over what stands above a line
 * pinned low; either goes the other way when only that way has the room. `wide` — a note of several lines.
 */
export function Info({ label, children, side = 'below', align = 'start', wide = false }: { label: string; children: ReactNode; side?: 'below' | 'under' | 'above'; align?: 'start' | 'end'; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const page = box.current?.ownerDocument ?? document;
    const view = page.defaultView ?? window;
    const inside = (node: EventTarget | null) => box.current?.contains(node as Node) || note.current?.contains(node as Node);
    const away = (event: PointerEvent) => {
      if (!inside(event.target)) setOpen(false);
    };
    // Escape closes the note first. One the whole screen took (`WindowLayer`) moved the «i» away: the note goes with it.
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
    };
    // Only what moves the «i»: a list elsewhere on the desk scrolling by itself leaves the note where it is.
    const scroll = (event: Event) => {
      if ((event.target as Node).contains?.(box.current)) setOpen(false);
    };
    const resize = () => setOpen(false);
    page.addEventListener('pointerdown', away);
    page.addEventListener('keydown', key);
    page.addEventListener('scroll', scroll, { capture: true, passive: true });
    view.addEventListener('resize', resize);
    return () => {
      page.removeEventListener('pointerdown', away);
      page.removeEventListener('keydown', key);
      page.removeEventListener('scroll', scroll, { capture: true });
      view.removeEventListener('resize', resize);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return setPlace(null);
    const view = box.current?.ownerDocument.defaultView;
    if (!box.current || !note.current || !view) return;
    const i = box.current.getBoundingClientRect();
    const { width, height } = note.current.getBoundingClientRect();
    const drop = side === 'under' ? 30 : GAP;
    const below = view.innerHeight - i.bottom - drop - EDGE;
    const above = i.top - GAP - EDGE;
    const up = side === 'above' ? above >= height || above >= below : below < height && above > below;
    const room = up ? above : below;
    const left = Math.max(EDGE, Math.min(align === 'end' ? i.right + GAP - width : i.left - GAP, view.innerWidth - width - EDGE));
    setPlace({ left, room, top: up ? i.top - GAP - Math.min(height, room) : i.bottom + drop });
  }, [open, side, align]);

  return (
    <span ref={box} className={s.wrap}>
      <button type="button" className={s.i} aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        i
      </button>
      {open &&
        box.current &&
        createPortal(
          <span
            ref={note}
            id={id}
            role="note"
            className={`${s.note} ${wide ? s.wide : ''}`}
            style={place ? { left: place.left, top: place.top, maxHeight: place.room } : { left: 0, top: 0, visibility: 'hidden' }}
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
          >
            {children}
          </span>,
          // Over a modal too: what stands outside an open dialog cannot be seen from it.
          box.current.closest('dialog') ?? box.current.ownerDocument.body,
        )}
    </span>
  );
}
