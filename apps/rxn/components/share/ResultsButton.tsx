'use client';

import dynamic from 'next/dynamic';
import { Component, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import type { ResultsSource } from './ResultsDialog';
import { ShareGlyph } from './ShareButton';
import s from './share.module.css';

/** The window and its drawing come only when a card is asked for. */
const ResultsDialog = dynamic(() => import('./ResultsDialog'), { ssr: false });

/** A card that cannot come (a tab open across a new deployment: its chunk is gone) closes and stays that small. */
class Guard extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onFail();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * «Results»: one tap opens the results card of a period — the account's, an algorithm's in it, the practice
 * account's or an agent's — drawn into the document the tap was in (a block's Picture-in-Picture window too).
 */
export function ResultsButton({ source, className }: { source: ResultsSource; className?: string }) {
  const t = useT('results');
  const [doc, setDoc] = useState<Document | null>(null);
  return (
    <>
      <button type="button" className={`${s.results} ${className ?? ''}`} aria-haspopup="dialog" aria-label={t('dialog.openLabel')} title={t('dialog.openLabel')} onClick={(event) => setDoc(event.currentTarget.ownerDocument)}>
        <ShareGlyph />
        <span>{t('dialog.open')}</span>
      </button>
      {doc &&
        createPortal(
          <Guard onFail={() => setDoc(null)}>
            <ResultsDialog source={source} onClose={() => setDoc(null)} />
          </Guard>,
          doc.body,
        )}
    </>
  );
}
