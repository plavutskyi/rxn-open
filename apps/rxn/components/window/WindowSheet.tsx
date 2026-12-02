'use client';

import { useEffect, useId, useRef } from 'react';
import { useT } from '@/i18n/client';
import { watchClose } from '@/lib/close-watcher';
import { useWindows } from '@/lib/window/store';
import { Body } from './WindowFrame';
import { CloseGlyph, ExitFullGlyph, FullGlyph } from './glyphs';
import s from './window.module.css';

/**
 * The blocks on a phone: the front block is a bottom sheet that can take the whole screen; nothing floats or sticks.
 * With more than one open, a row of tabs under the head switches between them.
 */
export function WindowSheet() {
  const t = useT('pwa');
  const windows = useWindows((st) => st.layout.windows);
  const fullId = useWindows((st) => st.layout.full);
  const specs = useWindows((st) => st.specs);
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const active = windows.at(-1) ?? null;
  const full = Boolean(active && fullId === active.id);

  useEffect(() => {
    const node = sheet.current;
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
  }, [active?.id, full]);

  const spec = active ? specs[active.id] : undefined;
  const activeId = active && spec ? active.id : null;
  const held = Boolean(spec?.held);
  const locked = useWindows((st) => st.locked);
  // Android's Back (and Escape) closes the sheet in front — the whole screen first steps back to a sheet — and never
  // leaves the page with a ticket half typed. A sheet that may not be closed just now (held, or the windows locked) is
  // left to stand, and no «close» is taken for it: one taken and not answered would be lost.
  useEffect(() => {
    if (!activeId || held || locked) return;
    return watchClose(() => {
      const st = useWindows.getState();
      if (st.layout.full === activeId) st.exitFull();
      else st.dismiss(activeId);
    });
  }, [activeId, held, locked, full]);

  if (!active || !spec) return null;
  const actions = useWindows.getState();
  const tabs = [...windows].sort((a, b) => a.seq - b.seq);
  // Switching tabs on the whole screen keeps the whole screen.
  const show = (id: string) => (full ? actions.full(id) : actions.raise(id));

  return (
    <>
      <div className={s.sheetScrim} aria-hidden="true" onClick={() => actions.close(active.id)} />
      <div
        ref={sheet}
        className={`${s.sheet} ${full ? s.sheetFull : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-window={active.id}
        data-window-full={full ? '' : undefined}
      >
        <div className={s.sheetHead}>
          {spec.icon && <span className={s.icon}>{spec.icon}</span>}
          <h2 id={titleId} className={s.title}>
            {spec.title}
          </h2>
          <div className={s.tools}>
            <button
              type="button"
              className={`${s.tool} ${s.toolTouch}`}
              aria-label={full ? t('window.exitFull') : t('window.full')}
              onClick={() => (full ? actions.exitFull() : actions.full(active.id))}
            >
              {full ? <ExitFullGlyph /> : <FullGlyph />}
            </button>
            <button type="button" className={`${s.tool} ${s.toolTouch}`} aria-label={t('window.close')} disabled={spec.held} onClick={() => actions.dismiss(active.id)}>
              <CloseGlyph />
            </button>
          </div>
        </div>
        {tabs.length > 1 && (
          <div className={s.tabs} role="tablist" aria-label={t('window.openWindows')}>
            {tabs.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={x.id === active.id} className={s.tab} onClick={() => show(x.id)}>
                {specs[x.id]?.title ?? x.id}
              </button>
            ))}
          </div>
        )}
        {/* Every open block keeps its contents while another tab is in front: what was typed is still there. */}
        {tabs.map((x) => {
          const own = specs[x.id];
          return own ? (
            <div key={x.id} className={s.body} hidden={x.id !== active.id}>
              <Body render={own.render} />
            </div>
          ) : null;
        })}
      </div>
    </>
  );
}
