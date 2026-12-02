'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { reconnectDesktopSockets } from '@/lib/workspace/desktop-ws';
import { freezeDesk } from '@/lib/workspace/store';
import {
  DEFAULT_NET_CONFIG,
  desktopNet,
  exportDeskBundle,
  importDeskBundle,
  LIMITED,
  parseProxyLine,
  probeHyperliquidPing,
  sanitizeNetConfig,
  type NetConfig,
  type NetMode,
  type PingResult,
} from '@/lib/workspace/network';
import s from './workspace.module.css';

/**
 * Network, Proxy & Profile Dialog (RXN Pro Desk v2):
 * - Live Hyperliquid ping monitor & route selector (Direct / HTTP / SOCKS5 / Custom Tokyo RPC/WS).
 * - Quick paste for `ip:port:user:pass` (CScalp / Vataga / Tiger.Trade / Fast Ping format).
 * - Inside RXN Desktop: drives the native Rust proxy router directly; on Web: shows live WS/API RTT + Desktop CTA.
 * - One-click Export / Import of the entire Desk layout, DOM themes, hotkeys & signal levels.
 */
export function NetworkDialog({ onClose, onPing }: { onClose: () => void; onPing: (r: PingResult) => void }) {
  const t = useT('workspace');
  const locale = useLocale();
  const bridge = desktopNet();
  const [cfg, setCfg] = useState<NetConfig>(DEFAULT_NET_CONFIG);
  const [quickLine, setQuickLine] = useState('');
  const [ping, setPing] = useState<PingResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    if (bridge) {
      void bridge.getConfig().then((loaded) => alive && setCfg(sanitizeNetConfig(loaded))).catch(() => undefined);
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', esc);
    return () => {
      alive = false;
      window.removeEventListener('keydown', esc);
    };
  }, [bridge, onClose]);

  const runTest = async (target: NetConfig = cfg) => {
    setTesting(true);
    setNote(null);
    const res = await probeHyperliquidPing(target);
    setPing(res);
    onPing(res);
    setTesting(false);
  };

  const applyQuick = (val: string) => {
    setQuickLine(val);
    const parsed = parseProxyLine(val);
    if (!parsed) return;
    setCfg((was) => ({
      ...was,
      mode: parsed.mode ?? (was.mode === 'direct' ? 'socks5' : was.mode),
      host: parsed.host ?? was.host,
      port: parsed.port ?? was.port,
      username: parsed.username ?? was.username,
      password: parsed.password ?? was.password,
    }));
  };

  const saveDesktop = async () => {
    if (!bridge) return;
    try {
      const saved = await bridge.setConfig(cfg);
      setCfg(sanitizeNetConfig(saved));
      reconnectDesktopSockets();
      setNote(t('net.saved'));
      await runTest(saved);
    } catch (err) {
      setNote(err instanceof Error ? err.message : t('net.saveError'));
    }
  };

  const doExport = () => {
    const json = exportDeskBundle();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rxn-desk-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNote(t('net.exported'));
  };

  const doImport = async (file: File) => {
    try {
      const text = await file.text();
      /* The desk of now must not write itself back over the imported pages before the reload opens them. */
      const thaw = freezeDesk();
      let count = 0;
      try {
        count = importDeskBundle(text);
      } finally {
        if (count === 0) thaw();
      }
      if (count > 0) {
        setNote(t('net.imported', { n: count }));
        setTimeout(() => window.location.reload(), 650);
      } else setNote(t('net.importEmpty'));
    } catch {
      setNote(t('net.importError'));
    }
  };

  const modes: readonly NetMode[] = ['direct', 'socks5', 'http', 'custom'];

  return createPortal(
    <div className={s.netVeil} onPointerDown={(e) => e.target === e.currentTarget && onClose()} data-testid="desk-net-dialog">
      <div className={s.netCard} role="dialog" aria-modal="true" aria-label={t('net.title')}>
        <header className={s.netHead}>
          <strong>{t('net.title')}</strong>
          <span className={s.netBadge}>{bridge ? t('net.nativeEngine') : t('net.webEngine')}</span>
          <button type="button" className={s.headIcon} onClick={onClose} aria-label={t('net.close')}>
            ×
          </button>
        </header>

        <div className={s.netBody}>
          {/* Live Ping row */}
          <div className={s.netPingRow}>
            <div>
              <div className={s.netLabel}>{t('net.latency')}</div>
              <div className={s.netPingVal}>
                {ping ? (ping.ok && ping.ms !== null ? `${ping.ms} ms · ${ping.route}` : ping.error === LIMITED ? t('net.pillLimited') : (ping.error ?? t('net.offline'))) : t('net.untested')}
              </div>
            </div>
            <button type="button" className={s.netBtn} disabled={testing} onClick={() => void runTest()} data-testid="desk-net-ping">
              {testing ? t('net.testing') : t('net.testNow')}
            </button>
          </div>

          {/* Proxy & Custom Endpoint config */}
          <div className={s.netSection}>
            <div className={s.netLabel}>{t('net.route')}</div>
            <div className={s.netModes} role="group">
              {modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`${s.netModeBtn} ${cfg.mode === m ? s.netModeOn : ''}`}
                  disabled={!bridge && m !== 'direct'}
                  onClick={() => setCfg((was) => ({ ...was, mode: m }))}
                  data-testid={`desk-net-mode-${m}`}
                >
                  {t(`net.modes.${m}`)}
                </button>
              ))}
            </div>

            {!bridge ? (
              <div className={s.netPromo}>
                <p>{t('net.desktopPromo')}</p>
                <a className={s.netPrimary} href={localePath(locale, '/apps')}>
                  {t('net.downloadDesktop')}
                </a>
              </div>
            ) : (
              <>
                <p className={s.netScope} data-testid="desk-net-scope">
                  {t('net.tunnelScope')}
                </p>
                {(cfg.mode === 'socks5' || cfg.mode === 'http') && (
                  <div className={s.netFields}>
                    <label className={s.netField}>
                      <span>{t('net.quickPaste')}</span>
                      <input
                        type="text"
                        value={quickLine}
                        placeholder="ip:port:login:password"
                        onChange={(e) => applyQuick(e.target.value)}
                        data-testid="desk-net-quick"
                      />
                    </label>
                    <div className={s.netGrid2}>
                      <label className={s.netField}>
                        <span>{t('net.host')}</span>
                        <input type="text" value={cfg.host} onChange={(e) => setCfg({ ...cfg, host: e.target.value })} placeholder="45.12.88.10" />
                      </label>
                      <label className={s.netField}>
                        <span>{t('net.port')}</span>
                        <input
                          type="number"
                          min={1}
                          max={65535}
                          value={cfg.port ?? ''}
                          onChange={(e) => setCfg({ ...cfg, port: e.target.value ? Number(e.target.value) : null })}
                          placeholder="1080"
                        />
                      </label>
                    </div>
                    <div className={s.netGrid2}>
                      <label className={s.netField}>
                        <span>{t('net.user')}</span>
                        <input type="text" value={cfg.username} onChange={(e) => setCfg({ ...cfg, username: e.target.value })} />
                      </label>
                      <label className={s.netField}>
                        <span>{t('net.pass')}</span>
                        <input type="password" value={cfg.password} onChange={(e) => setCfg({ ...cfg, password: e.target.value })} />
                      </label>
                    </div>
                  </div>
                )}

                {cfg.mode === 'custom' && (
                  <div className={s.netFields}>
                    <label className={s.netField}>
                      <span>Hyperliquid Exchange URL</span>
                      <input
                        type="url"
                        value={cfg.customExchangeUrl}
                        placeholder="https://api.hyperliquid.xyz/exchange"
                        onChange={(e) => setCfg({ ...cfg, customExchangeUrl: e.target.value })}
                      />
                    </label>
                    <label className={s.netField}>
                      <span>Hyperliquid Info URL</span>
                      <input
                        type="url"
                        value={cfg.customInfoUrl}
                        placeholder="https://api.hyperliquid.xyz/info"
                        onChange={(e) => setCfg({ ...cfg, customInfoUrl: e.target.value })}
                      />
                    </label>
                    <label className={s.netField}>
                      <span>Hyperliquid WebSocket URL</span>
                      <input
                        type="url"
                        value={cfg.customWsUrl}
                        placeholder="wss://api.hyperliquid.xyz/ws"
                        onChange={(e) => setCfg({ ...cfg, customWsUrl: e.target.value })}
                      />
                    </label>
                  </div>
                )}

                <div className={s.netActions}>
                  <button type="button" className={s.netPrimary} onClick={() => void saveDesktop()} data-testid="desk-net-save">
                    {t('net.apply')}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Profile Export / Import */}
          <div className={s.netSection}>
            <div className={s.netLabel}>{t('net.profile')}</div>
            <p className={s.netHint}>{t('net.profileHint')}</p>
            <div className={s.netActions}>
              <button type="button" className={s.netBtn} onClick={doExport} data-testid="desk-profile-export">
                {t('net.export')}
              </button>
              <button type="button" className={s.netBtn} onClick={() => fileRef.current?.click()} data-testid="desk-profile-import">
                {t('net.import')}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void doImport(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {note ? <p className={s.netNote}>{note}</p> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
