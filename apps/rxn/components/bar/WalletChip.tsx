'use client';

import { useEffect, useState } from 'react';
import { WALLET_GLYPH } from '@/lib/bar/html';
import { ACCOUNT_IN_TERMINAL } from '@/lib/bar/nav';
import { PORTFOLIO_PATH } from '@/lib/places';
import { loadMe, useMe } from '@/lib/points/me';
import { shortAddress } from '@/lib/points/view';

/** The wallet's glyph, drawn where the bar has no room for the address. */
const GLYPH = { __html: WALLET_GLYPH };

/**
 * The wallet's place in the bar on a page with no wallet of its own: Connect, which opens the terminal's wallet
 * window; once a wallet has connected in this browser, its address, which opens the person's account. Where the bar has no
 * room for the address (`data-room`, `lib/bar/room.ts`), the wallet's glyph with its dot stands for it.
 */
export function WalletChip({ connect }: { connect: string }) {
  const address = useMe((st) => st.address);
  const [markup] = useState(() => ({ __html: connect }));
  useEffect(loadMe, []);
  if (!address) return <span className="rb-slot" dangerouslySetInnerHTML={markup} />;
  return (
    <a className="rb-chip" href={PORTFOLIO_PATH ?? ACCOUNT_IN_TERMINAL} title={address}>
      <span className="rb-dot" aria-hidden="true" />
      <span className="rb-cw">{shortAddress(address)}</span>
      <span className="rb-cf" dangerouslySetInnerHTML={GLYPH} />
    </a>
  );
}
