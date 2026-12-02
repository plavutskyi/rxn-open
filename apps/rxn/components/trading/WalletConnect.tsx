'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { encode } from 'uqr';
import { useT } from '@/i18n/client';
import { WALLET_CONNECT } from '@/lib/wc';
import { deviceOf, WALLET_APPS, type Device } from '@/lib/wallet/apps';
import { problemText, useWallet, type WalletProblem } from '@/lib/wallet/store';
import s from './connect.module.css';

/**
 * The wallets' window asked for by Deposit: its list says where to get a wallet, Demo is a quiet line, and at a
 * desk WalletConnect's code waits behind its row. False everywhere else.
 */
export const DepositAsk = createContext(false);

/** How often a shown pairing is looked at: one grown old is made again. */
const FRESH_MS = 5_000;

/** The device, read after the first draw: the server knows nothing of it, and the first draw must match its. */
export function useDevice(): Device | null {
  const [device, setDevice] = useState<Device | null>(null);
  useEffect(() => setDevice(deviceOf(navigator)), []);
  return device;
}

/** A pairing offered while this is on screen, made again as it grows old. */
function usePairing(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const offer = () => void useWallet.getState().pair();
    offer();
    const timer = setInterval(offer, FRESH_MS);
    return () => clearInterval(timer);
  }, [on]);
  return useWallet((st) => st.pairing);
}

/** The pairing as a code to scan: dark on light, as every wallet's camera reads it. */
function Code({ uri }: { uri: string }) {
  const t = useT('wallet');
  const path = useMemo(() => {
    const { size, data } = encode(uri, { ecc: 'M', border: 0 });
    let d = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y][x]) d += `M${x} ${y}h1v1h-1z`;
    return { size, d };
  }, [uri]);
  return (
    <svg className={s.wcCode} viewBox={`-2 -2 ${path.size + 4} ${path.size + 4}`} role="img" aria-label={t('walletConnect.code')} shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={path.size + 4} height={path.size + 4} fill="#fff" />
      <path d={path.d} fill="#080d13" />
    </svg>
  );
}

/** «Copy link»: the pairing — or, under the wallets' browsers (`WalletBrowsers.tsx`), this page's address. */
export function CopyLink({ uri }: { uri: string | null }) {
  const t = useT('wallet');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className={s.wcText}
      disabled={!uri}
      onClick={() => {
        if (!uri) return;
        void navigator.clipboard
          ?.writeText(uri)
          .then(() => setCopied(true))
          .catch(() => {});
      }}
    >
      {copied ? t('common.copied') : t('walletConnect.copyLink')}
    </button>
  );
}

function Failed() {
  const t = useT('wallet');
  return (
    <p className={s.problem} role="alert">
      <span>{t('walletConnect.failed')}</span>
      <button type="button" className={s.again} onClick={() => void useWallet.getState().pair(true)}>
        {t('common.tryAgain')}
      </button>
    </p>
  );
}

/** At a desk: the code to scan with a phone's wallet. */
function DeskCode() {
  const t = useT('wallet');
  const pairing = usePairing(true);
  if (pairing?.failed) return <Failed />;
  return (
    <div className={s.wcBox}>
      {pairing?.uri ? <Code uri={pairing.uri} /> : <span className={`${s.wcCode} ${s.wcWait}`} role="status" aria-label={t('walletConnect.preparing')} />}
      <p className={s.wcFoot}>
        <span>{t('walletConnect.scan')}</span>
        <CopyLink uri={pairing?.uri ?? null} />
      </p>
    </div>
  );
}

/** On a phone: the wallet apps, each opened straight into the connection. */
function PhoneApps({ device }: { device: Device }) {
  const t = useT('wallet');
  const pairing = usePairing(true);
  if (pairing?.failed) return <Failed />;
  const uri = pairing?.uri ?? null;
  return (
    <div className={s.wcBox}>
      <ul className={s.wcApps}>
        {WALLET_APPS.map((app) => (
          <li key={app.id}>
            <a className={s.wcApp} href={uri ? app.link(uri) : undefined} aria-disabled={!uri} rel="noopener noreferrer">
              <img src={app.icon} alt="" width={48} height={48} />
              <span>{app.name}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className={s.wcFoot}>
        {/* Android opens whichever wallet takes the pairing itself; elsewhere the link is pasted into it. */}
        {device === 'android' ? (
          <a className={s.wcText} href={uri ?? undefined} aria-disabled={!uri}>
            {t('walletConnect.otherWallet')}
          </a>
        ) : (
          <span />
        )}
        <CopyLink uri={uri} />
      </p>
    </div>
  );
}

/**
 * WalletConnect in the wallets' window, under the wallets of the browser: at a desk the code to scan, on a
 * phone the wallet apps — at once when the browser has no wallet, behind one row when it has (a wallet's own browser:
 * nothing is loaded for WalletConnect until the person asks). Nothing at all on a build without the operator's project id.
 * In the window Deposit asked for (`DepositAsk`) the code at a desk stays behind the row even when the browser
 * has no wallet: a bare code says nothing of a deposit.
 */
export function WalletConnectChoice({ browserWallets }: { browserWallets: number }) {
  const t = useT('wallet');
  const device = useDevice();
  const folded = useContext(DepositAsk);
  const [open, setOpen] = useState(false);
  if (!WALLET_CONNECT || device === null) return null;
  if ((browserWallets === 0 && !(folded && device === 'desk')) || open) return device === 'desk' ? <DeskCode /> : <PhoneApps device={device} />;
  return (
    <button type="button" className={s.row} aria-expanded={open} onClick={() => setOpen(true)}>
      <img className={s.icon} src="/wallets/walletconnect.svg" alt="" width={32} height={32} />
      <span className={s.name}>WalletConnect</span>
      <span className={s.hint}>{device === 'desk' ? t('walletConnect.hintPhone') : t('walletConnect.hintOtherApp')}</span>
    </button>
  );
}

/** What went wrong with a wallet (`useWallet`'s `error`), in the page's words — for the wallets' list (`parts.tsx`). */
export function WalletProblemText({ problem }: { problem: WalletProblem }) {
  const t = useT('wallet');
  return <>{problemText(t, problem)}</>;
}

/**
 * While a wallet on WalletConnect is asked to sign: its name, above everything on the page — the person's wallet is
 * on another screen — and on a phone the way back to it. In the top layer, so a window open meanwhile does not hide it.
 */
export function WalletAsk() {
  const t = useT('wallet');
  const asking = useWallet((st) => st.asking);
  const device = useDevice();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    // A browser without popovers (iOS before 17) shows it by its class alone, fixed over the page.
    if (!el || typeof el.showPopover !== 'function') return;
    try {
      if (asking) {
        // Shown again, so it stands over a window opened after it.
        if (el.matches(':popover-open')) el.hidePopover();
        el.showPopover();
      } else if (el.matches(':popover-open')) el.hidePopover();
    } catch {
      /* Not in the page yet. */
    }
  }, [asking]);
  return (
    <div ref={box} popover="manual" className={`${s.wcAsk} ${asking ? s.wcAskOn : ''}`} role="status">
      {asking && (
        <>
          <span className={s.wcDot} aria-hidden="true" />
          <span>{t('walletConnect.confirmIn', { wallet: asking.name })}</span>
          {device !== 'desk' && asking.open && (
            <a className={s.wcOpen} href={asking.open}>
              {t('walletConnect.open')}
            </a>
          )}
        </>
      )}
    </div>
  );
}
