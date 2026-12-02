'use client';

import dynamic from 'next/dynamic';
import { Component, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useShare } from '@/lib/share/store';

/** The window and its drawing come only when a card is asked for. */
const ShareDialog = dynamic(() => import('./ShareDialog'), { ssr: false });

/**
 * A card that cannot come (a tab open across a new deployment: its chunk is gone) closes itself and stays that small: the
 * terminal, with the person's positions on it, never falls with it.
 */
class CardGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    useShare.getState().hide();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Where the card's window lives: once, at the terminal's root, drawn into the document «Share» was tapped in — outside
 * every block, so no block's styles or keys reach it and it outlives the row it came from.
 */
export function ShareHost() {
  const open = useShare((st) => st.open);
  if (!open) return null;
  const key = `${open.view.coin}:${open.view.openedAt}:${open.view.at}`;
  return createPortal(
    <CardGuard key={key}>
      <ShareDialog view={open.view} onClose={() => useShare.getState().hide()} />
    </CardGuard>,
    open.doc.body,
  );
}
