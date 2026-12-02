'use client';

import { useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { useInstall, useInstallWay } from '@/lib/pwa/install';
import { useAlerts } from '@/lib/pwa/notify';
import s from './pwa.module.css';

const INSTALL_GLYPH = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <rect x="4" y="1.5" width="8" height="13" rx="1.5" />
    <path d="M8 4.5v5M5.8 7.6 8 9.8l2.2-2.2M7 12.5h2" />
  </svg>
);

export const BELL_GLYPH = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M4 6.6a4 4 0 0 1 8 0v2.6l1.2 2H2.8L4 9.2z" />
    <path d="M6.6 13.2a1.5 1.5 0 0 0 2.8 0" />
  </svg>
);

/** The iPhone's Share button, beside the word that names it. */
const SHARE_GLYPH = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M8 1.8v8.4M5.4 4.3 8 1.8l2.6 2.5" />
    <path d="M5.5 6.5H4v7.7h8V6.5h-1.5" />
  </svg>
);

/** A row whose few words open under it: the «i» at its end says so. */
function Unfolding({ glyph, label, children }: { glyph: ReactNode; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={s.row} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {glyph}
        <span className={s.label}>{label}</span>
        <span className={s.mark} aria-hidden="true">
          i
        </span>
      </button>
      {open && (
        <p className={s.hint} role="note">
          {children}
        </p>
      )}
    </>
  );
}

/** «Install RXN»: the browser's own dialog, or on an iPhone the way through Share. Nothing once installed. */
export function InstallRow() {
  const t = useT('pwa');
  const way = useInstallWay();
  if (way === 'prompt') {
    return (
      <button type="button" className={s.row} onClick={() => void useInstall.getState().install()}>
        {INSTALL_GLYPH}
        <span className={s.label}>{t('install.go')}</span>
      </button>
    );
  }
  if (way === 'share') {
    return (
      <Unfolding glyph={INSTALL_GLYPH} label={t('install.go')}>
        {rich(t('install.share'), { icon: () => SHARE_GLYPH })}
      </Unfolding>
    );
  }
  return null;
}

/**
 * When RXN's server could not take this device for alerts with RXN closed (Web Push, no room, the account's
 * devices, too many new ones from here): one line that says so — never «on» for alerts the server will not send. Under
 * «Alerts» and in the bell, where a first alert turns push on.
 */
export function PushRefused({ inBell = false }: { inBell?: boolean }) {
  const t = useT('pwa');
  const on = useAlerts((st) => st.on);
  const push = useAlerts((st) => st.push);
  const refused = on && (push === 'full' || push === 'account' || push === 'busy') ? push : null;
  if (!refused) return null;
  return (
    <p className={inBell ? s.refused : `${s.hint} ${s.wraps}`} role="status" data-testid="push-refused">
      {t(`alerts.${refused}`)}
    </p>
  );
}

/** «Alerts»: on or off on this device, one tap; blocked in the browser — where to allow them; push refused — why. */
export function AlertsRow() {
  const t = useT('pwa');
  const permission = useAlerts((st) => st.permission);
  const on = useAlerts((st) => st.on);
  if (permission === 'unsupported') return null;
  if (permission === 'denied') {
    return (
      <Unfolding glyph={BELL_GLYPH} label={t('alerts.blocked')}>
        {t('alerts.allow')}
      </Unfolding>
    );
  }
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={`${s.row} ${on ? s.on : ''}`}
        onClick={() => (on ? useAlerts.getState().turnOff() : void useAlerts.getState().turnOn())}
      >
        {BELL_GLYPH}
        <span className={s.label}>{t('alerts.on')}</span>
        <span className={s.switch} aria-hidden="true" />
      </button>
      <PushRefused />
    </>
  );
}

/**
 * The device's rows under the account: install RXN, and its alerts — the Guard, liquidation risk, price and
 * funding. Quiet rows, never a banner; none where the device offers neither.
 */
export function DeviceRows() {
  const way = useInstallWay();
  const permission = useAlerts((st) => st.permission);
  if (!way && permission === 'unsupported') return null;
  return (
    <div className={s.rows}>
      <InstallRow />
      <AlertsRow />
    </div>
  );
}
