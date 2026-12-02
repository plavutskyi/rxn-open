'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { seamsIn } from '@/lib/window/layout';
import { startOut } from '@/lib/window/out';
import { useWindows } from '@/lib/window/store';
import type { Guide } from '@/lib/window/geometry';
import { Away } from '../away';
import { OutHosts } from './OutWindow';
import { WindowFrame } from './WindowFrame';
import { WindowSheet } from './WindowSheet';
import s from './window.module.css';

/** A modal window stands open over the page (`showModal`): its Escape is its own. A browser without `:modal` says none. */
function modalOpen(): boolean {
  try {
    return document.querySelector('dialog:modal') !== null;
  } catch {
    return false;
  }
}

/**
 * The desk's blocks: on a computer the frames, the seams' grips and the orange guides of a drag; on a phone the bottom
 * sheet. Escape brings a block back from the whole screen. A block out on another monitor is drawn there; the bar of
 * views has the quiet button that brings it back (`OutTray`). `away` — the desk's blocks are kept unseen (`../away`);
 * `showcase` — the landing's live desk, out of reach: it watches no monitor and hears no Escape.
 */
export function WindowLayer({ away = false, showcase = false }: { away?: boolean; showcase?: boolean }) {
  const desk = useWindows((st) => st.desk);
  const count = useWindows((st) => st.layout.windows.length);

  useEffect(() => {
    const measure = () => useWindows.getState().setViewport({ width: window.innerWidth, height: window.innerHeight });
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // The blocks out on another monitor: their browser windows are watched from here.
  useEffect(() => (showcase ? undefined : startOut()), [showcase]);

  // Escape gives the whole screen back before anything else hears it: heard first and marked as taken, so a block's own
  // Escape closes nothing with the same press.
  useEffect(() => {
    if (showcase) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // A modal window over the block (a confirmation, a position's TP/SL) closes first: the screen is given back after it.
      if (modalOpen()) return;
      const { layout, exitFull } = useWindows.getState();
      if (!layout.full) return;
      const id = layout.full;
      event.preventDefault();
      exitFull();
      // The keyboard stays in the block that gave the screen back.
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-window="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showcase]);

  return (
    <>
      <Away.Provider value={away}>{count > 0 && (desk ? <Desk /> : <WindowSheet />)}</Away.Provider>
      {!showcase && <OutHosts />}
    </>
  );
}

function Desk() {
  // Ids in the order they were opened: the frames keep their place in the page and only their depth changes, so a
  // live block inside is never moved in the page when another block comes to the front.
  const order = useWindows((st) => [...st.layout.windows].sort((a, b) => a.seq - b.seq).map((x) => x.id).join(' '));
  const depth = useWindows((st) => st.layout.windows.map((x) => x.id).join(' '));
  const full = useWindows((st) => st.layout.full);
  const ids = order ? order.split(' ') : [];
  const z = depth ? depth.split(' ') : [];
  return (
    <div className={`${s.layer} ${full ? s.layerFull : ''}`}>
      {full && <div className={s.scrim} aria-hidden="true" />}
      {!full && <Seams />}
      {ids.map((id) => (
        <WindowFrame key={id} id={id} z={z.indexOf(id)} />
      ))}
      <DropZone under={2 * ids.length - 1} over={2 * ids.length + 1} />
      <Guides />
    </div>
  );
}

/** The orange grip on the seam under the pointer: what to pull to stretch both blocks it joins. */
function Seams() {
  const key = useWindows((st) => JSON.stringify(seamsIn(st.layout)));
  const dragging = useWindows((st) => st.guides.length > 0 || st.dragging !== null);
  const locked = useWindows((st) => st.locked);
  const edge = useWindows((st) => st.edge);
  if (dragging || locked || !edge) return null;
  return (
    <>
      {(JSON.parse(key) as Guide[]).filter((g) => g.axis === edge.axis && Math.abs(g.at - edge.at) <= 1).map((g) => (
        <span key={`${g.axis}${g.at}:${g.from}`} className={`${s.grip} ${g.axis === 'x' ? s.gripUpright : s.gripLevel}`} style={gripAt(g)} aria-hidden="true" />
      ))}
    </>
  );
}

function gripAt(g: Guide) {
  const middle = (g.from + g.to) / 2;
  return g.axis === 'x' ? { left: g.at, top: middle } : { left: middle, top: g.at };
}

/** Where the dragged block snaps when let go: the place lit in orange just under the block in the hand, its word above it. */
function DropZone({ under, over }: { under: number; over: number }) {
  const t = useT('pwa');
  const drop = useWindows((st) => st.drop);
  const from = useWindows((st) => st.from);
  const home = from && drop?.kind !== 'home' ? <div className={s.home} style={{ transform: `translate3d(${from.x}px, ${from.y}px, 0)`, width: from.width, height: from.height, zIndex: under }} aria-hidden="true" /> : null;
  if (!drop) return home;
  const r = drop.rect;
  const box = { transform: `translate3d(${r.x}px, ${r.y}px, 0)`, width: r.width, height: r.height };
  return (
    <>
      {home}
      <div className={s.drop} style={{ ...box, zIndex: under }} aria-hidden="true" />
      <div className={s.dropWord} style={{ ...box, zIndex: over }} aria-hidden="true">
        <span className={s.dropLabel}>{t('window.snap')}</span>
      </div>
    </>
  );
}

/** The orange lines of the edges a dragged block sticks to. */
function Guides() {
  const guides = useWindows((st) => st.guides);
  return (
    <>
      {guides.map((g) => (
        <span
          key={`${g.axis}${g.at}:${g.from}:${g.to}`}
          className={`${s.guide} ${g.axis === 'x' ? s.guideUpright : s.guideLevel}`}
          style={g.axis === 'x' ? { left: g.at, top: g.from, height: g.to - g.from } : { top: g.at, left: g.from, width: g.to - g.from }}
          aria-hidden="true"
        />
      ))}
    </>
  );
}
