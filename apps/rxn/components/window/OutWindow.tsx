'use client';

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import { comeBack, pipWindowOf } from '@/lib/window/out';
import { useWindows, type WindowSpec } from '@/lib/window/store';
import { Body } from './WindowFrame';
import { BackGlyph } from './glyphs';
import s from './window.module.css';

/**
 * A block of the desk on another monitor: the same head as on the desk — the glyph, the title — with one quiet button
 * that brings it back, and the block's own contents filling the rest. In Picture-in-Picture a signature asked from
 * inside says, in one line, where the wallet asks.
 */
export function OutWindow({ spec, onBack, pip }: { spec: WindowSpec; onBack: () => void; pip: boolean }) {
  const t = useT('pwa');
  const titleId = useId();
  return (
    <div className={s.out} role="region" aria-labelledby={titleId} data-window={spec.id} data-window-out={pip ? 'pip' : 'tab'}>
      <div className={s.outHead}>
        {spec.icon && <span className={s.icon}>{spec.icon}</span>}
        <h2 id={titleId} className={s.title}>
          {spec.title}
        </h2>
        <div className={s.tools}>
          {/* A signature out holds the block where it is, as the frame's «Close» waits on the desk. */}
          <button type="button" className={s.tool} aria-label={t('window.backToDesk')} title={t('window.backToDesk')} disabled={Boolean(spec.held)} onClick={onBack}>
            <BackGlyph />
          </button>
        </div>
      </div>
      {pip && spec.held && (
        <p className={s.outHeld} role="status">
          <span className={s.outDot} aria-hidden="true" />
          {t('window.confirmInWallet')}
        </p>
      )}
      <div className={s.body}>
        <Body render={spec.render} />
      </div>
    </div>
  );
}

/** Every block out in Picture-in-Picture, its contents drawn there by the desk's own React: one tree, one store. */
export function OutHosts() {
  const ids = useWindows((st) =>
    Object.entries(st.out)
      .filter(([, out]) => out.via === 'pip')
      .map(([id]) => id)
      .join(' '),
  );
  return ids ? ids.split(' ').map((id) => <PipHost key={id} id={id} />) : null;
}

function PipHost({ id }: { id: string }) {
  const spec = useWindows((st) => st.specs[id]);
  const [root, setRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const win = pipWindowOf(id);
    if (!win) return;
    // The page's own root classes: the desk's colours, type and fonts.
    const main = win.document.createElement('main');
    main.className = s.outPage!;
    win.document.documentElement.setAttribute('style', document.documentElement.getAttribute('style') ?? '');
    win.document.body.append(main);
    setRoot(main);
    return () => {
      main.remove();
      setRoot(null);
    };
  }, [id]);

  useEffect(() => {
    const win = pipWindowOf(id);
    if (win && spec) win.document.title = `${spec.title} · RXN`;
  }, [id, spec]);

  if (!root || !spec) return null;
  return createPortal(<OutWindow spec={spec} pip onBack={() => comeBack(id)} />, root);
}

/**
 * On the desk, the blocks that are out: one quiet button each in the bar of views — the block's glyph and the arrow
 * home; a tap brings that block back where it stood.
 */
export function OutTray() {
  const t = useT('pwa');
  const out = useWindows((st) => st.out);
  const specs = useWindows((st) => st.specs);
  const desk = useWindows((st) => st.desk);
  const ids = Object.keys(out).filter((id) => specs[id]);
  if (!desk || !ids.length) return null;
  return (
    <div className={s.tray} role="group" aria-label={t('window.outTray')}>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          className={s.trayItem}
          aria-label={t('window.bringBack', { title: specs[id]!.title })}
          title={t('window.bringBack', { title: specs[id]!.title })}
          disabled={Boolean(specs[id]!.held)}
          onClick={() => comeBack(id)}
        >
          {specs[id]!.icon && <span className={s.icon}>{specs[id]!.icon}</span>}
          <BackGlyph />
        </button>
      ))}
    </div>
  );
}
