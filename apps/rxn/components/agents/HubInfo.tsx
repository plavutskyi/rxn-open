import type { ReactNode } from 'react';
import h from './hub.module.css';

/**
 * An explanation kept closed under one icon: the page stays clean, and whoever wants the words opens them. No
 * script — a disclosure the browser keeps; its touch area is 44 px.
 */
export function HubInfo({ label, children, align = 'end' }: { label: string; children: ReactNode; align?: 'start' | 'end' }) {
  return (
    <details className={`${h.info} ${align === 'start' ? h.infoStart : ''}`}>
      <summary aria-label={label} title={label}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.5v.5" />
        </svg>
      </summary>
      <div className={h.infoBody}>{children}</div>
    </details>
  );
}
