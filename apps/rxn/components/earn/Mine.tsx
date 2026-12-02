'use client';

import { useEffect, useState } from 'react';
import { useFormat, useHref } from '@/i18n/client';
import { askConnect } from '@/lib/connect';
import { readMine } from '@/lib/earn/mine';
import { hlFetch } from '@/lib/market/info';
import { HL, TRADING } from '@/lib/network';
import { TERMINAL } from '@/lib/places';
import type { EarnTiles } from '../../engine/vault';
import { Info } from '../Info';
import { useAccount } from '../account/useAccount';
import a from '../account/page.module.css';
import s from './earn.module.css';

export type MineWords = Readonly<{
  deposits: string;
  earned: string;
  withdrawNow: string;
  withdrawNote: string;
  connectLine: string;
  readOnly: string;
  nothing: string;
  partial: string;
  failed: string;
}>;

/** How often the person's figures are read again while the page is open. */
const REFRESH_MS = 60_000;

/** One read of Hyperliquid's public `/info`, through the page's one reader (`hlFetch`): its budget, its pauses. */
async function info(body: unknown): Promise<unknown> {
  const response = await hlFetch(HL.info, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000), cache: 'no-store' });
  if (!response.ok) throw new Error(`hyperliquid info ${response.status}`);
  return response.json();
}

/**
 * The person's three tiles on rxn.gg/earn — Your deposits · Earned · Can withdraw now — read by the browser
 * from Hyperliquid's public reads of the connected address (`lib/earn/mine.ts`) and summed by the engine. Only a
 * connected wallet has them: without one, one quiet line asks to connect, and the pools under it stay the first
 * screen. The line holds its place from the server's first draw, so a guest's page does not jump. Nothing here signs.
 */
export function Mine({ words }: { words: MineWords }) {
  const f = useFormat();
  const href = useHref();
  const account = useAccount();
  const address = account.whose?.address ?? null;
  const [tiles, setTiles] = useState<EarnTiles | null>(null);
  const [state, setState] = useState<'idle' | 'reading' | 'read' | 'failed'>('idle');

  useEffect(() => {
    if (!address) {
      setTiles(null);
      setState('idle');
      return;
    }
    let live = true;
    const read = () => {
      void readMine(address, info, Date.now())
        .then((next) => {
          if (!live) return;
          setTiles(next);
          setState(next ? 'read' : 'failed');
        })
        .catch(() => live && setState('failed'));
    };
    setState((now) => (now === 'read' ? now : 'reading'));
    read();
    const timer = setInterval(read, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [address]);

  const money = (usd: number | undefined, sign = false) => {
    if (usd === undefined) return '—';
    const said = f.usd(Math.abs(usd), { maximumFractionDigits: 2, minimumFractionDigits: 2 });
    return sign && usd !== 0 ? `${usd > 0 ? '+' : '−'}${said}` : said;
  };
  const shown = state === 'read' ? tiles : null;
  const connect = () => {
    if (TRADING) askConnect();
    else if (account.wallets[0]) void account.connect(account.wallets[0]);
    // No wallet in this browser (a phone's own browser): the terminal, where one pairs by QR.
    else window.location.assign(href(TERMINAL));
  };
  const empty = shown && shown.deposits === 0 && shown.earned === 0 && !shown.partial;

  // No wallet — or the browser has not said yet: the one quiet line, kept in its place but unseen until the browser knows.
  if (!address) {
    return (
      <p className={s.connectLine} aria-hidden={account.ready ? undefined : true} data-ready={account.ready ? '' : undefined}>
        <button type="button" className={s.connectQuiet} onClick={connect} title={words.readOnly} tabIndex={account.ready ? undefined : -1}>
          {words.connectLine}
        </button>
      </p>
    );
  }

  return (
    <section className={s.mine} aria-live="polite">
      <div className={s.tiles}>
        <div className={`${a.card} ${s.tile}`}>
          <p className={a.label}>{words.deposits}</p>
          <p className={s.tileFigure}>{money(shown?.deposits)}</p>
        </div>
        <div className={`${a.card} ${s.tile}`}>
          <p className={a.label}>{words.earned}</p>
          <p className={`${s.tileFigure} ${shown ? (shown.earned > 0 ? a.up : shown.earned < 0 ? a.down : '') : ''}`}>{money(shown?.earned, true)}</p>
        </div>
        <div className={`${a.card} ${s.tile}`}>
          <p className={a.label}>
            {words.withdrawNow}
            <Info label={words.withdrawNow} align="end">
              {words.withdrawNote}
            </Info>
          </p>
          <p className={s.tileFigure}>{money(shown?.withdrawNow)}</p>
        </div>
      </div>
      {state === 'failed' && <p className={s.note}>{words.failed}</p>}
      {shown?.partial && <p className={s.note}>{words.partial}</p>}
      {empty && <p className={s.note}>{words.nothing}</p>}
    </section>
  );
}
