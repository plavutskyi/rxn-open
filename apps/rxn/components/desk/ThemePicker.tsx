'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { DEFAULT_THEME, themeOf, THEMES, useTheme, type ThemeId } from '@/lib/theme/themes';
import s from './desk.module.css';

/**
 * Compact color-orb theme switcher in the desk header: the terminal's six color themes (`lib/theme/themes.ts`), each by
 * its name in the reader's language, with a live preview and 1-click persistence; the page's first script puts the
 * chosen one on before the first frame (`lib/theme/early.ts`).
 */
export function ThemePicker() {
  const t = useT('desk');
  const theme = useTheme((st) => st.theme);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const active = themeOf(theme);
  const nameOf = (id: ThemeId) => t(`theme.name.${id}`);

  useEffect(() => {
    useTheme.getState().load();
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const choose = (id: ThemeId) => {
    useTheme.getState().set(id);
    setOpen(false);
  };

  return (
    <div ref={box} className={s.menuWrap}>
      <button
        type="button"
        className={`${s.iconButton} ${s.themeBtn} ${open ? s.layoutOpen : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('theme.label')}: ${nameOf(active.id)}`}
        title={`${t('theme.label')} · ${nameOf(active.id)}`}
        data-testid="theme-picker-btn"
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className={s.themeOrb}
          style={{ background: `linear-gradient(135deg, ${active.swatches[2]} 0%, ${active.swatches[3]} 55%, ${active.swatches[1]} 100%)` }}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className={`${s.menu} ${s.themeMenu}`} role="menu" aria-label={t('theme.label')} data-testid="theme-menu">
          <p className={s.menuHead}>{t('theme.label')}</p>
          <div className={s.themeGrid}>
            {THEMES.map((item) => {
              const on = item.id === theme;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={on}
                  data-theme-choice={item.id}
                  className={`${s.themeItem} ${on ? s.themeItemOn : ''}`}
                  onClick={() => choose(item.id)}
                >
                  <span className={s.themePreview} style={{ background: item.swatches[0], borderColor: item.swatches[2] }} aria-hidden="true">
                    <span className={s.themeBar} style={{ background: item.swatches[1] }} />
                    <span className={s.themeDots}>
                      <i style={{ background: item.swatches[2] }} />
                      <i style={{ background: item.swatches[3] }} />
                      <i style={{ background: item.swatches[4] }} />
                    </span>
                  </span>
                  <span className={s.themeName}>
                    {nameOf(item.id)}
                    {item.id === DEFAULT_THEME && <small>{t('theme.default')}</small>}
                  </span>
                  {on && (
                    <span className={s.check} aria-hidden="true">
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M3.5 8.5l3 3 6-7" />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
