'use client';

import { useEffect, useState } from 'react';
import type { ProRow } from '@/engine/screener-pro';
import {
  DEFAULT_STRATEGIES,
  type FiredScreenerAlert,
  type ScreenerAlertKind,
  type ScreenerAlertPresetId,
  type ScreenerAlertRule,
  type UserStrategy,
} from '@/engine/strategies';
import { useHref, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useScreenerAlerts, useStrategies } from '@/lib/movers/strategies';
import { checkTelegramBridgeStatus, mirrorPriceAlertToTelegram, type TelegramBridgeStatus } from '@/lib/movers/telegram-bridge-client';
import { permissionNow, useAlerts } from '@/lib/pwa/notify';
import { useDeskCloud } from '@/lib/workspace/cloud-client';
import v from './screener-v2.module.css';

const BUILTIN_NAMES = new Set(DEFAULT_STRATEGIES.map((s) => s.name));
const PRESETS: readonly ScreenerAlertPresetId[] = ['scalp_burst', 'swing_level', 'funding_squeeze'];

/**
 * Clean Obsidian Glass Screener Alerts Drawer:
 * - 1-click Scalp / Swing / Funding Squeeze presets + price-cross, near-level, burst, and strategy-match alerts.
 * - Price crossings mirror straight to RXN Web Push (`useAlerts().addPrice`) so alerts arrive even with the tab closed.
 * - Direct link to Telegram Bot notifications on `/portfolio#telegram`.
 */
export function AlertsDrawer({
  open,
  coinRow,
  suggestedLevel,
  onClose,
  onSelectCoin,
}: {
  open: boolean;
  coinRow: ProRow | null;
  suggestedLevel: number | null;
  onClose: () => void;
  onSelectCoin: (coin: string) => void;
}) {
  const t = useT('movers');
  const href = useHref();
  const rules = useScreenerAlerts((s) => s.rules);
  const fired = useScreenerAlerts((s) => s.fired);
  const unseen = useScreenerAlerts((s) => s.unseen);
  const sound = useScreenerAlerts((s) => s.sound);
  const browserNotify = useScreenerAlerts((s) => s.browserNotify);
  const telegramNotify = useScreenerAlerts((s) => s.telegramNotify);
  const addRule = useScreenerAlerts((s) => s.addRule);
  const addPreset = useScreenerAlerts((s) => s.addPreset);
  const toggleRule = useScreenerAlerts((s) => s.toggleRule);
  const removeRule = useScreenerAlerts((s) => s.removeRule);
  const clearFired = useScreenerAlerts((s) => s.clearFired);
  const markSeen = useScreenerAlerts((s) => s.markSeen);
  const setSound = useScreenerAlerts((s) => s.setSound);
  const setBrowserNotify = useScreenerAlerts((s) => s.setBrowserNotify);
  const setTelegramNotify = useScreenerAlerts((s) => s.setTelegramNotify);
  const cloudAccount = useDeskCloud((s) => s.account);
  const [tgStatus, setTgStatus] = useState<TelegramBridgeStatus | null>(null);

  const strategies = useStrategies((s) => s.strategies);
  const pwaOn = useAlerts((s) => s.on);
  const pwaTurnOn = useAlerts((s) => s.turnOn);
  const pwaAddPrice = useAlerts((s) => s.addPrice);

  const [tab, setTab] = useState<'rules' | 'fired'>('rules');
  const [kind, setKind] = useState<ScreenerAlertKind>('price_cross');
  const [thisCoinOnly, setThisCoinOnly] = useState(true);
  const [priceInput, setPriceInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState('2.5');
  const [strategyId, setStrategyId] = useState<string>(strategies[0]?.id ?? DEFAULT_STRATEGIES[0]!.id);
  const [syncPush, setSyncPush] = useState(true);
  const [denied, setDenied] = useState(false);

  const strategyTitle = (s: UserStrategy) =>
    s.builtin && BUILTIN_NAMES.has(s.name)
      ? t(`v2.strategy.templates.${s.name}` as Parameters<typeof t>[0])
      : s.name;

  useEffect(() => {
    if (!open) return;
    if (coinRow?.price) {
      const target = suggestedLevel ?? coinRow.nearLevel?.price ?? coinRow.price;
      setPriceInput(String(Number(target.toPrecision(6))));
      setThisCoinOnly(true);
    } else {
      setThisCoinOnly(false);
    }
    if (useScreenerAlerts.getState().unseen > 0) setTab('fired');
  }, [open, coinRow?.coin, coinRow?.price, coinRow?.nearLevel?.price, suggestedLevel]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void checkTelegramBridgeStatus(cloudAccount).then((st) => {
      if (alive) setTgStatus(st);
    });
    return () => {
      alive = false;
    };
  }, [open, cloudAccount]);

  useEffect(() => {
    if (open && tab === 'fired') markSeen();
  }, [open, tab, markSeen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const enableBrowserPush = async () => {
    if (browserNotify && pwaOn) {
      setBrowserNotify(false);
      return;
    }
    const ok = await pwaTurnOn();
    if (ok) {
      setBrowserNotify(true);
      setDenied(false);
    } else if (permissionNow() === 'denied') {
      setDenied(true);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCoin = thisCoinOnly && coinRow ? coinRow.coin : null;
    if (kind === 'price_cross') {
      const px = Number(priceInput);
      if (!coinRow || !Number.isFinite(px) || px <= 0 || coinRow.price === null) return;
      const way: 'above' | 'below' = px >= coinRow.price ? 'above' : 'below';
      const created = addRule({
        kind: 'price_cross',
        coin: coinRow.coin,
        label: `${coinRow.symbol} ${way === 'above' ? '≥' : '≤'} ${formatPrice(px, coinRow.szDecimals)}`,
        price: px,
        way,
        push: syncPush,
        enabled: true,
        cooldownSec: 600,
      });
      // Mirror price crossing to RXN server Web Push & Telegram Bot so it fires even with the tab closed.
      if (syncPush && (pwaOn || browserNotify)) {
        void pwaAddPrice(coinRow.coin, px, coinRow.price);
      }
      if (created && telegramNotify) {
        void mirrorPriceAlertToTelegram({ id: created.id, coin: coinRow.coin, op: way, level: px });
      }
      return;
    }

    if (kind === 'strategy_match') {
      const st = strategies.find((s) => s.id === strategyId);
      if (!st) return;
      addRule({
        kind: 'strategy_match',
        coin: targetCoin,
        label: strategyTitle(st),
        strategyId: st.id,
        minVolumeUsd: st.entry.minVolumeUsd ?? 2_000_000,
        push: false,
        enabled: true,
        cooldownSec: 900,
      });
      return;
    }

    const th = Number(thresholdInput);
    const fallback = kind === 'near_level' ? 0.7 : kind === 'volume_burst' ? 2.5 : 2.5;
    addRule({
      kind,
      coin: targetCoin,
      label: targetCoin ? `${coinRow?.symbol ?? targetCoin}` : t('v2.alerts.allCoins'),
      threshold: Number.isFinite(th) && th > 0 ? th : fallback,
      minVolumeUsd: targetCoin ? null : 5_000_000,
      push: false,
      enabled: true,
      cooldownSec: kind === 'funding_extreme' ? 1800 : 600,
    });
  };

  const ruleSummary = (r: ScreenerAlertRule): string => {
    const scope = r.coin ? r.coin.split(':').pop() ?? r.coin : t('v2.alerts.allCoins');
    if (r.kind === 'price_cross') return r.label || `${scope} ${r.way === 'below' ? '≤' : '≥'} ${r.price ?? ''}`;
    if (r.kind === 'near_level') return `${scope} · ${t('v2.alerts.kind.near_level')} ≤ ${r.threshold ?? 0.7}%`;
    if (r.kind === 'volume_burst') return `${scope} · ${t('v2.alerts.kind.volume_burst')} ×${r.threshold ?? 2.5}`;
    if (r.kind === 'funding_extreme') return `${scope} · ${t('v2.alerts.kind.funding_extreme')} ≥ ${((r.threshold ?? 2.5) / 100).toFixed(3)}%`;
    const st = strategies.find((s) => s.id === r.strategyId);
    return `${scope} · ${st ? strategyTitle(st) : r.label}`;
  };

  const firedSummary = (f: FiredScreenerAlert): string => {
    if (f.kind === 'price_cross') return `${f.symbol} ${f.way === 'below' ? '≤' : '≥'} ${formatPrice(f.value, f.szDecimals)}`;
    if (f.kind === 'near_level') return `${f.symbol} · ${t('v2.alerts.fired.near_level', { pct: f.value.toFixed(2) })}`;
    if (f.kind === 'volume_burst') return `${f.symbol} · ${t('v2.alerts.fired.volume_burst', { x: f.value.toFixed(1) })}`;
    if (f.kind === 'funding_extreme') return `${f.symbol} · ${t('v2.alerts.fired.funding_extreme', { bps: (f.value / 100).toFixed(3) })}`;
    return `${f.symbol} · ${t('v2.alerts.fired.strategy_match', { passed: String(f.value), total: String(f.total ?? f.value) })}`;
  };

  return (
    <div className={v.customScrim} onClick={onClose} role="dialog" aria-modal="true" aria-label={t('v2.alerts.title')} data-testid="alerts-drawer">
      <div className={`${v.customPanel} ${v.alertsPanel}`} onClick={(e) => e.stopPropagation()}>
        <div className={v.customHead}>
          <h3>🔔 {t('v2.alerts.title')}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className={`${v.headActionBtn} ${sound ? v.headActionActive : ''}`}
              onClick={() => setSound(!sound)}
              title={t('v2.alerts.sound')}
            >
              {sound ? '🔊' : '🔇'}
            </button>
            <button
              type="button"
              className={`${v.headActionBtn} ${pwaOn || browserNotify ? v.headActionActive : ''}`}
              onClick={() => void enableBrowserPush()}
              title={denied ? t('v2.alerts.pushDenied') : t('v2.alerts.pushTitle')}
            >
              {pwaOn || browserNotify ? `✓ ${t('v2.alerts.pushOn')}` : t('v2.alerts.pushOff')}
            </button>
            <button
              type="button"
              className={`${v.headActionBtn} ${telegramNotify ? v.headActionActive : ''}`}
              onClick={() => setTelegramNotify(!telegramNotify)}
              aria-pressed={telegramNotify}
              title="Telegram (@rxn_gg_bot)"
              data-testid="alert-tg-toggle"
            >
              {telegramNotify ? '✓ ✈ TG' : '✈ TG'}
            </button>
            <button type="button" className={v.iconBtn} onClick={onClose} aria-label={t('v2.inspect.close')}>
              ×
            </button>
          </div>
        </div>

        {/* Mode tabs */}
        <div className={v.seg} role="tablist">
          <button type="button" role="tab" className={v.segBtn} aria-selected={tab === 'rules'} aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>
            {t('v2.alerts.tabRules')} ({rules.length})
          </button>
          <button type="button" role="tab" className={v.segBtn} aria-selected={tab === 'fired'} aria-pressed={tab === 'fired'} onClick={() => setTab('fired')}>
            {t('v2.alerts.tabFired')} ({fired.length})
          </button>
        </div>

        {tab === 'rules' ? (
          <>
            {/* 1-click presets */}
            <div className={v.stratSection}>
              <span className={v.customLabel}>{t('v2.alerts.presetsTitle')}</span>
              <div className={v.customChips}>
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={v.customChip}
                    onClick={() => addPreset(p, null)}
                    data-testid={`alert-preset-${p}`}
                  >
                    + {t(`v2.alerts.presets.${p}` as Parameters<typeof t>[0])}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact rule builder */}
            <form className={v.alertForm} onSubmit={(e) => void handleAdd(e)}>
              <div className={v.stratGrid2}>
                <select
                  className={v.stratSelect}
                  value={kind}
                  onChange={(e) => {
                    const next = e.target.value as ScreenerAlertKind;
                    setKind(next);
                    if (next === 'near_level') setThresholdInput('0.7');
                    else if (next === 'volume_burst') setThresholdInput('2.5');
                    else if (next === 'funding_extreme') setThresholdInput('2.5');
                  }}
                >
                  {coinRow && <option value="price_cross">{t('v2.alerts.kind.price_cross')}</option>}
                  <option value="near_level">{t('v2.alerts.kind.near_level')}</option>
                  <option value="volume_burst">{t('v2.alerts.kind.volume_burst')}</option>
                  <option value="funding_extreme">{t('v2.alerts.kind.funding_extreme')}</option>
                  <option value="strategy_match">{t('v2.alerts.kind.strategy_match')}</option>
                </select>

                {kind === 'price_cross' && coinRow ? (
                  <input
                    type="number"
                    step="any"
                    className={v.stratInput}
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder={coinRow.price !== null ? String(coinRow.price) : ''}
                    required
                  />
                ) : kind === 'strategy_match' ? (
                  <select className={v.stratSelect} value={strategyId} onChange={(e) => setStrategyId(e.target.value)}>
                    {strategies.map((st) => (
                      <option key={st.id} value={st.id}>
                        {strategyTitle(st)} ({st.version})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className={v.stratInput}
                    value={thresholdInput}
                    onChange={(e) => setThresholdInput(e.target.value)}
                  />
                )}
              </div>

              <div className={v.alertFormRow}>
                {coinRow && kind !== 'price_cross' && (
                  <label className={v.alertCheck}>
                    <input type="checkbox" checked={thisCoinOnly} onChange={(e) => setThisCoinOnly(e.target.checked)} />
                    <span>{t('v2.alerts.onlyCoin', { coin: coinRow.symbol })}</span>
                  </label>
                )}
                {kind === 'price_cross' && (
                  <label className={v.alertCheck}>
                    <input type="checkbox" checked={syncPush} onChange={(e) => setSyncPush(e.target.checked)} />
                    <span>{t('v2.alerts.syncPush')}</span>
                  </label>
                )}
                <button type="submit" className={v.briefTradePrimary} style={{ marginLeft: 'auto' }} data-testid="alert-add-btn">
                  + {t('v2.alerts.addBtn')}
                </button>
              </div>
            </form>

            {/* Active Rules List */}
            <div className={v.alertList}>
              {rules.length === 0 ? (
                <p className={v.alertEmpty}>{t('v2.alerts.emptyRules')}</p>
              ) : (
                rules.map((r) => (
                  <div key={r.id} className={`${v.alertItem} ${!r.enabled ? v.alertItemOff : ''}`}>
                    <button
                      type="button"
                      className={v.alertToggle}
                      aria-pressed={r.enabled}
                      onClick={() => toggleRule(r.id)}
                      title={r.enabled ? 'ON' : 'OFF'}
                    >
                      {r.enabled ? '●' : '○'}
                    </button>
                    <div className={v.alertItemBody}>
                      <span>{ruleSummary(r)}</span>
                      {r.push && <small className={v.alertPushTag}>Push</small>}
                    </div>
                    <button type="button" className={v.iconBtn} onClick={() => removeRule(r.id)} aria-label="×">
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div className={v.alertList}>
            {fired.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className={v.headActionBtn} onClick={clearFired}>
                  {t('v2.alerts.clearLog')}
                </button>
              </div>
            )}
            {fired.length === 0 ? (
              <p className={v.alertEmpty}>{t('v2.alerts.emptyFired')}</p>
            ) : (
              fired.map((f) => (
                <div key={f.id} className={v.alertItem}>
                  <div className={v.alertItemBody}>
                    <span>{firedSummary(f)}</span>
                    <small>{new Date(f.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
                  </div>
                  <button
                    type="button"
                    className={v.headActionBtn}
                    onClick={() => {
                      onSelectCoin(f.coin);
                      onClose();
                    }}
                  >
                    {t('v2.inspect.button')}
                  </button>
                  <a className={v.briefTradePrimary} href={href(`/trade?market=${encodeURIComponent(f.coin)}`)}>
                    ↗
                  </a>
                </div>
              ))
            )}
          </div>
        )}

        {/* Delivery Channels Footer: Web Push + Telegram Bot */}
        <div className={v.alertFooter}>
          <span>{t('v2.alerts.channelsHint')}</span>
          <a
            className={`${v.headActionBtn} ${tgStatus === 'linked' ? v.headActionActive : ''}`}
            href={href('/portfolio#telegram')}
            style={{ textDecoration: 'none' }}
            data-testid="alert-tg-link"
          >
            {tgStatus === 'linked' ? '✓ ✈ Telegram' : '✈ Telegram ↗'}
          </a>
        </div>
      </div>
    </div>
  );
}
