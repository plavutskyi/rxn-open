'use client';

import { useT } from '@/i18n/client';
import type { ShareView } from '@/lib/share/card';
import { useShare } from '@/lib/share/store';
import s from './share.module.css';

/** The share glyph: a tray and an arrow leaving it. */
export function ShareGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 10.5V2.5M5 5.2 8 2.2l3 3" />
      <path d="M3 8.5v4.3c0 .4.3.7.7.7h8.6c.4 0 .7-.3.7-.7V8.5" />
    </svg>
  );
}

/**
 * «Share» on a trade: on a tap, the trade as it stands then — the fills read, the mark now — becomes a card, opened by
 * `ShareHost` in the document of the tap. `make` answers null when the trade cannot be told whole; then nothing opens.
 */
export function ShareButton({ make, label, tone = 'live', word = false, compact = false }: { make: () => ShareView | null; label: string; tone?: 'live' | 'practice'; word?: boolean; compact?: boolean }) {
  const t = useT('share');
  return (
    <button
      type="button"
      className={`${s.share} ${tone === 'practice' ? s.sharePractice : ''} ${word ? s.shareWord : ''} ${compact ? s.shareCompact : ''}`}
      aria-label={label}
      aria-haspopup="dialog"
      title={t('dialog.share')}
      onClick={(event) => {
        const view = make();
        if (view) useShare.getState().show(view, event.currentTarget.ownerDocument);
      }}
    >
      <ShareGlyph />
      {word && <span>{t('dialog.share')}</span>}
    </button>
  );
}
