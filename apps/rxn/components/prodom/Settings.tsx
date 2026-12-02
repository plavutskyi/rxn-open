'use client';

import { MOUSE_SCHEMES } from '@/engine/prodom-mouse';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAlerts } from '@/lib/pwa/notify';
import { GROUPS, QUICK_MAX_USD, SIGNAL_WITHIN, SIZE_ASK_USD, quickOf, type QuickSize } from '@/engine/prodom';
import { DESK_RISK_BOUNDS, type DeskRisk } from '@/engine/desk-risk';
import { useFormat, useT } from '@/i18n/client';
import { EMPTY_LEVELS, LEVEL_COLORS, useSignalLevels } from '@/lib/desklink/levels';
import {
  CLUSTER_CELLS,
  CLUSTER_COUNT_MAX,
  CLUSTER_SPANS,
  COLUMNS,
  COLUMN_WIDTH,
  DEFAULT_SETTINGS,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  IMBALANCE_RATIOS,
  KEY_ACTIONS,
  KEYS,
  RECENTRE_SHARES,
  ROW_MAX,
  ROW_MIN,
  TAPE_MERGE_CHOICES,
  bindKey,
  type KeyAction,
  type ProDomSettings,
} from '@/lib/prodom/settings';
import { DOM_THEMES, paletteCssVars, resolvePalette, type CustomDomColors, type DomThemeId } from '@/lib/prodom/themes';
import { densityTone, fillTone, levelTone, tapeTone } from './sound';
import d from './prodom.module.css';

/** A key's name as a keyboard prints it: «KeyC» → «C», «Digit1» → «1», «Equal» → «=». */
export function keyName(code: string | undefined): string {
  if (!code) return '—';
  const named: Readonly<Record<string, string>> = {
    Equal: '=',
    Minus: '−',
    Space: 'Space',
    Escape: 'Esc',
    Backquote: '`',
    BracketLeft: '[',
    BracketRight: ']',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Tab: 'Tab',
  };
  return named[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}

function LimitField({ value, label, step, field, onSet }: { value: number | null; label: string; step: number; field: keyof DeskRisk; onSet: (value: number | null) => void }) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  useEffect(() => setDraft(value === null ? '' : String(value)), [value]);
  const [low, high] = DESK_RISK_BOUNDS[field];
  return (
    <input
      className={d.num}
      type="number"
      min={low}
      max={high}
      step={step}
      value={draft}
      placeholder="—"
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const n = Number(draft);
        onSet(draft.trim() === '' || !(n > 0) ? null : n);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      data-testid={`prodom-risk-${field}`}
    />
  );
}

/** The settings pages: Appearance & Themes, Tape & Clusters, Walls & Levels, Orders & Risk, Sound, Mouse, Hotkeys. */
export const GEAR_TABS = ['view', 'clusters', 'large', 'orders', 'sound', 'mouse', 'keys'] as const;
export type GearTab = (typeof GEAR_TABS)[number];

function Row({ label, hint, children, wide }: { label: ReactNode; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`${d.row} ${wide ? d.rowWide : ''}`}>
      <div className={d.rowLabel}>
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </div>
      <div className={d.rowControl}>{children}</div>
    </div>
  );
}

function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: () => void; label: string; id?: string }) {
  return <input type="checkbox" role="switch" className={d.switch} checked={checked} onChange={onChange} aria-label={label} data-testid={id} />;
}

/**
 * Pro Scalper Settings Drawer (RXN Pro Desk v3):
 * Docked cleanly at the right edge with a subtle transparent veil so every theme, color, row-height, wall and
 * cluster change previews LIVE on the order book beside it!
 */

/**
 * A level that pushes reaches the phone only through the browser's notifications: turning one on asks for them, as the
 * desk's alerts window does — the desk then sends the level to them (`bridgePushSignalLevels`).
 */
function pushOn(): void {
  const alerts = useAlerts.getState();
  if (!alerts.on) void alerts.turnOn();
}

export function ProDomSettingsPanel({
  settings,
  coin,
  base,
  midPrice,
  own,
  start,
  onChange: forOne,
  onChangeAll,
  onResetOwn,
  onClose,
  onReset,
  risk,
  onRisk,
}: {
  settings: ProDomSettings;
  coin: string;
  base: string;
  midPrice: number | null;
  own: number;
  start?: GearTab;
  onChange: (patch: Partial<ProDomSettings>) => void;
  onChangeAll: (patch: Partial<ProDomSettings>) => void;
  onResetOwn: () => void;
  onClose: () => void;
  onReset: () => void;
  risk: DeskRisk;
  onRisk: (patch: Partial<DeskRisk>) => void;
}) {
  const t = useT('prodom');
  /* Default to «All books» so picking a theme or pro setting updates the entire terminal immediately; switch to «This book» for per-coin overrides. */
  const [scope, setScope] = useState<'one' | 'all'>('all');
  const onChange = scope === 'all' ? onChangeAll : forOne;
  const [tab, setTab] = useState<GearTab>(start ?? 'view');
  const [binding, setBinding] = useState<KeyAction | null>(null);
  const f = useFormat();
  const [quickDraft, setQuickDraft] = useState(() => settings.quick.map((q) => String(q.value)));
  const [bigAsked, setBigAsked] = useState<{ index: number; value: number } | null>(null);
  useEffect(() => setQuickDraft(settings.quick.map((q) => String(q.value))), [settings.quick]);

  /* Signal levels for this coin, editable directly inside Settings → Walls & Levels. */
  /* One empty list for every coin without levels: a new one each read would make the store's selector change forever. */
  const coinLevels = useSignalLevels((st) => st.byCoin[coin] ?? EMPTY_LEVELS);
  const [lvlPrice, setLvlPrice] = useState('');
  const [lvlLabel, setLvlLabel] = useState('');
  const [lvlColor, setLvlColor] = useState<string>(LEVEL_COLORS[0]);
  const [lvlPush, setLvlPush] = useState(true);

  const anchor = useRef<HTMLSpanElement | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(anchor.current?.ownerDocument.body ?? null), []);
  const bindingRef = useRef(binding);
  bindingRef.current = binding;
  useEffect(() => {
    if (!host) return;
    const page = host.ownerDocument;
    const esc = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || bindingRef.current) return;
      event.preventDefault();
      onClose();
    };
    page.addEventListener('keydown', esc);
    return () => page.removeEventListener('keydown', esc);
  }, [host, onClose]);

  const setQuick = (i: number, next: Partial<QuickSize>) => {
    const was = settings.quick[i]!;
    const q = quickOf({ ...was, ...next });
    if (!q) return;
    onChange({ quick: settings.quick.map((x, j) => (j === i ? q : x)) });
  };

  const listen = (event: KeyboardEvent<HTMLButtonElement>, action: KeyAction) => {
    if (binding !== action) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') return setBinding(null);
    if (event.key === 'Backspace' || event.key === 'Delete') {
      onChange({ keys: bindKey(settings.keys, action, null) });
      return setBinding(null);
    }
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    onChange({ keys: bindKey(settings.keys, action, event.code) });
    setBinding(null);
  };

  const tabName: Readonly<Record<GearTab, string>> = {
    view: t('panel.view'),
    clusters: t('panel.tapeClusters'),
    large: t('panel.density'),
    orders: t('panel.orders'),
    sound: t('panel.sound'),
    mouse: t('panel.mouse'),
    keys: t('panel.keys'),
  };
  const clustersOn = settings.columns.find((c) => c.key === 'clusters')?.on ?? false;
  const activePalette = resolvePalette(settings.theme, settings.customColors);
  const drawerVars = paletteCssVars(activePalette) as CSSProperties;
  const hasCustom = Object.keys(settings.customColors).length > 0;
  const setCustomColor = (slot: keyof CustomDomColors, hex: string) =>
    onChange({ customColors: { ...settings.customColors, [slot]: hex } });

  const addLevelHere = () => {
    const n = Number(lvlPrice.replace(/,/g, '.').trim());
    if (!(n > 0) || !Number.isFinite(n)) return;
    useSignalLevels.getState().add(coin, n, { label: lvlLabel.trim() || undefined, color: lvlColor, push: lvlPush });
    if (lvlPush) pushOn();
    setLvlPrice('');
    setLvlLabel('');
  };

  const view = (
    <>
      <Row label={t('panel.theme')} hint={t('panel.themeHint')} wide>
        <div className={d.themes} role="group" aria-label={t('panel.theme')}>
          {DOM_THEMES.map((id: DomThemeId) => {
            const p = resolvePalette(id);
            return (
              <button
                key={id}
                type="button"
                className={`${d.themeBtn} ${settings.theme === id ? d.on : ''}`}
                aria-pressed={settings.theme === id}
                onClick={() => onChange({ theme: id })}
                data-testid={`prodom-theme-${id}`}
              >
                <span className={d.themeSwatch} style={{ background: p.chromeHead, borderColor: p.accent }}>
                  <i style={{ background: p.bg }} />
                  <i style={{ background: p.buy }} />
                  <i style={{ background: p.sell }} />
                  <i style={{ background: p.accent }} />
                </span>
                <span>{t(`panel.themes.${id}`)}</span>
              </button>
            );
          })}
        </div>
      </Row>
      <Row label={t('panel.customColors')} wide>
        <div className={d.colorRow}>
          {(
            [
              ['bg', activePalette.bg],
              ['bid', activePalette.buy],
              ['ask', activePalette.sell],
              ['wall1', activePalette.wall1],
              ['wall2', activePalette.wall2],
              ['position', activePalette.position],
              ['signalLevel', activePalette.signalLevel],
            ] as const
          ).map(([slot, val]) => (
            <label key={slot} className={d.colorPick}>
              <input
                type="color"
                value={val}
                aria-label={t(`panel.color.${slot}`)}
                onChange={(e) => setCustomColor(slot, e.target.value)}
              />
              <span>{t(`panel.color.${slot}`)}</span>
            </label>
          ))}
          {hasCustom ? (
            <button type="button" className={d.small} onClick={() => onChange({ customColors: {} })}>
              {t('panel.resetColors')}
            </button>
          ) : null}
        </div>
      </Row>
      <Row label={t('panel.columns')} hint={t('panel.columnsHint')} wide>
        <div className={d.chips}>
          {COLUMNS.filter((key) => key !== 'price').map((key) => {
            const on = settings.columns.find((c) => c.key === key)?.on ?? true;
            return (
              <button
                key={key}
                type="button"
                className={`${d.chip} ${on ? d.on : ''}`}
                aria-pressed={on}
                onClick={() => onChange({ columns: settings.columns.map((c) => (c.key === key ? { ...c, on: !on } : c)) })}
                data-testid={`prodom-col-${key}`}
              >
                {t(`cols.${key}`)}
              </button>
            );
          })}
          <button
            type="button"
            className={d.small}
            onClick={() => onChange({ columns: settings.columns.map((c) => ({ ...c, width: COLUMN_WIDTH[c.key] })) })}
          >
            {t('panel.resetWidths')}
          </button>
        </div>
      </Row>
      <Row label={t('panel.rowHeight', { px: settings.rowHeight })}>
        <input type="range" min={ROW_MIN} max={ROW_MAX} value={settings.rowHeight} aria-label={t('panel.rowHeight', { px: settings.rowHeight })} onChange={(e) => onChange({ rowHeight: Number(e.target.value) })} data-testid="prodom-row-height" />
      </Row>
      <Row label={t('panel.fontScale', { pct: Math.round(settings.fontScale * 100) })}>
        <input type="range" min={FONT_SCALE_MIN} max={FONT_SCALE_MAX} step={0.05} value={settings.fontScale} aria-label={t('panel.fontScale', { pct: Math.round(settings.fontScale * 100) })} onChange={(e) => onChange({ fontScale: Number(e.target.value) })} data-testid="prodom-font-scale" />
      </Row>
      <Row label={t('panel.unit')}>
        <span className={d.seg}>
          {(['usd', 'coin'] as const).map((u) => (
            <button key={u} type="button" className={settings.volumeUnit === u ? d.on : ''} aria-pressed={settings.volumeUnit === u} onClick={() => onChange({ volumeUnit: u })}>
              {u === 'usd' ? '$' : base}
            </button>
          ))}
        </span>
      </Row>
      <Row label={t('panel.group')}>
        <span className={d.seg}>
          {GROUPS.map((g) => (
            <button key={g} type="button" className={settings.group === g ? d.on : ''} aria-pressed={settings.group === g} onClick={() => onChange({ group: g })}>
              ×{g}
            </button>
          ))}
        </span>
      </Row>
      <Row label={t('panel.fullBookUsd')} hint={t('panel.fullBookUsdHint')}>
        <input
          className={d.num}
          type="number"
          min={1}
          step={10_000}
          placeholder={t('panel.auto')}
          value={settings.fullBookUsd ?? ''}
          aria-label={t('panel.fullBookUsd')}
          onChange={(e) => onChange({ fullBookUsd: e.target.value.trim() === '' || !(Number(e.target.value) >= 1) ? null : Number(e.target.value) })}
          data-testid="prodom-full-book-usd"
        />
      </Row>
      <Row label={t('panel.autoCenter')}>
        <Switch checked={settings.autoCenter} onChange={() => onChange({ autoCenter: !settings.autoCenter })} label={t('panel.autoCenter')} id="prodom-auto-center" />
      </Row>
      {settings.autoCenter ? (
        <Row label={t('panel.recentreBand')}>
          <span className={d.seg}>
            {RECENTRE_SHARES.map((sh) => (
              <button key={sh} type="button" className={settings.recentreShare === sh ? d.on : ''} aria-pressed={settings.recentreShare === sh} onClick={() => onChange({ recentreShare: sh })}>
                {sh === 0.12 ? t('panel.bandTight') : sh === 0.18 ? t('panel.bandNormal') : t('panel.bandLoose')}
              </button>
            ))}
          </span>
        </Row>
      ) : null}
      <Row label={t('panel.shortSizes')}>
        <Switch checked={settings.shortSizes} onChange={() => onChange({ shortSizes: !settings.shortSizes })} label={t('panel.shortSizes')} id="prodom-short-sizes" />
      </Row>
      <Row label={t('panel.showGrid')}>
        <Switch checked={settings.showGrid} onChange={() => onChange({ showGrid: !settings.showGrid })} label={t('panel.showGrid')} id="prodom-show-grid" />
      </Row>
      <Row label={t('panel.showSpread')}>
        <Switch checked={settings.showSpread} onChange={() => onChange({ showSpread: !settings.showSpread })} label={t('panel.showSpread')} id="prodom-show-spread" />
      </Row>
      <Row label={t('panel.heatmap')} hint={t('panel.heatmapHint')}>
        <Switch checked={settings.heatmap} onChange={() => onChange({ heatmap: !settings.heatmap })} label={t('panel.heatmap')} id="prodom-heatmap" />
      </Row>
      <Row label={t('panel.wallMeta')} hint={t('panel.wallMetaHint')}>
        <Switch checked={settings.wallMeta} onChange={() => onChange({ wallMeta: !settings.wallMeta })} label={t('panel.wallMeta')} id="prodom-wall-meta" />
      </Row>
      <Row label={t('panel.deep')} hint={t('panel.deepHint')}>
        <Switch checked={settings.deep} onChange={() => onChange({ deep: !settings.deep })} label={t('panel.deep')} id="prodom-deep" />
      </Row>
    </>
  );

  const clusters = (
    <>
      <h3 className={d.sub}>{t('cols.tape')}</h3>
      <Row label={t('panel.tapeMinUsd')} hint={t('panel.tapeMinUsdHint')}>
        <input
          className={d.num}
          type="number"
          min={1}
          step={500}
          placeholder={t('panel.auto')}
          value={settings.tapeMinUsd ?? ''}
          aria-label={t('panel.tapeMinUsd')}
          onChange={(e) => onChange({ tapeMinUsd: e.target.value.trim() === '' || !(Number(e.target.value) >= 1) ? null : Number(e.target.value) })}
          data-testid="prodom-tape-min"
        />
      </Row>
      <Row label={t('panel.tapeHideSmall')} hint={t('panel.tapeHideSmallHint')}>
        <Switch checked={settings.tapeHideSmall} onChange={() => onChange({ tapeHideSmall: !settings.tapeHideSmall })} label={t('panel.tapeHideSmall')} id="prodom-tape-hide-small" />
      </Row>
      <Row label={t('panel.tapeBigUsd')} hint={t('panel.tapeBigUsdHint')}>
        <input
          className={d.num}
          type="number"
          min={1}
          step={5_000}
          placeholder={t('panel.auto')}
          value={settings.tapeBigUsd ?? ''}
          aria-label={t('panel.tapeBigUsd')}
          onChange={(e) => onChange({ tapeBigUsd: e.target.value.trim() === '' || !(Number(e.target.value) >= 1) ? null : Number(e.target.value) })}
          data-testid="prodom-tape-big"
        />
      </Row>
      <Row label={t('panel.tapeMergeMs')} hint={t('panel.tapeMergeMsHint')}>
        <span className={d.seg}>
          {TAPE_MERGE_CHOICES.map((ms) => (
            <button key={ms} type="button" className={settings.tapeMergeMs === ms ? d.on : ''} aria-pressed={settings.tapeMergeMs === ms} onClick={() => onChange({ tapeMergeMs: ms })}>
              {ms === 0 ? '0' : `${ms}ms`}
            </button>
          ))}
        </span>
      </Row>
      <h3 className={d.sub}>{t('cols.clusters')}</h3>
      <Row label={t('cols.clusters')}>
        <Switch checked={clustersOn} onChange={() => onChange({ columns: settings.columns.map((c) => (c.key === 'clusters' ? { ...c, on: !c.on } : c)) })} label={t('cols.clusters')} id="prodom-clusters-on" />
      </Row>
      <Row label={t('frame.label')}>
        <span className={d.seg}>
          {CLUSTER_SPANS.map((m) => (
            <button key={m} type="button" className={settings.clusterMin === m ? d.on : ''} aria-pressed={settings.clusterMin === m} onClick={() => onChange({ clusterMin: m })}>
              {m === 60 ? t('frame.hour') : t('panel.minutes', { n: m })}
            </button>
          ))}
        </span>
      </Row>
      <Row label={t('panel.clusterCount', { n: settings.clusterCount })}>
        <input type="range" min={1} max={CLUSTER_COUNT_MAX} value={settings.clusterCount} aria-label={t('panel.clusterCount', { n: settings.clusterCount })} onChange={(e) => onChange({ clusterCount: Number(e.target.value) })} data-testid="prodom-cluster-count" />
      </Row>
      <Row label={t('panel.clusterCell')}>
        <span className={d.seg} role="group" aria-label={t('panel.clusterCell')}>
          {CLUSTER_CELLS.map((cell) => (
            <button key={cell} type="button" className={settings.clusterCell === cell ? d.on : ''} aria-pressed={settings.clusterCell === cell} onClick={() => onChange({ clusterCell: cell })} data-testid={`prodom-cell-${cell}`}>
              {t(`panel.cell.${cell}`)}
            </button>
          ))}
        </span>
      </Row>
      {settings.clusterCell === 'imbalance' ? (
        <Row label={t('panel.imbalanceRatio')}>
          <span className={d.seg}>
            {IMBALANCE_RATIOS.map((r) => (
              <button key={r} type="button" className={settings.imbalanceRatio === r ? d.on : ''} aria-pressed={settings.imbalanceRatio === r} onClick={() => onChange({ imbalanceRatio: r })}>
                {r}×
              </button>
            ))}
          </span>
        </Row>
      ) : null}
      <Row label={t('panel.showPoc')}>
        <Switch checked={settings.showPoc} onChange={() => onChange({ showPoc: !settings.showPoc })} label={t('panel.showPoc')} id="prodom-show-poc" />
      </Row>
      <Row label={t('cols.volume')}>
        <button type="button" className={d.small} onClick={onReset} data-testid="prodom-reset-session">
          {t('panel.resetSession')}
        </button>
      </Row>
    </>
  );

  const large = (
    <>
      <Row label={t('panel.density')} hint={settings.density.mode === 'avg' ? t('panel.densityAvgHint', { times: settings.density.times }) : t('panel.densityUsdHint')}>
        <span className={d.seg}>
          <button type="button" className={settings.density.mode === 'avg' ? d.on : ''} aria-pressed={settings.density.mode === 'avg'} onClick={() => onChange({ density: { mode: 'avg', times: settings.density.mode === 'avg' ? settings.density.times : 5 } })}>
            {t('panel.densityAvg')}
          </button>
          <button type="button" className={settings.density.mode === 'usd' ? d.on : ''} aria-pressed={settings.density.mode === 'usd'} onClick={() => onChange({ density: { mode: 'usd', usd: settings.density.mode === 'usd' ? settings.density.usd : 100_000 } })}>
            {t('panel.densityUsd')}
          </button>
        </span>
        {settings.density.mode === 'avg' ? (
          <input className={d.num} type="number" min={1.5} max={100} step={0.5} value={settings.density.times} aria-label={t('panel.densityTimes')} onChange={(e) => Number(e.target.value) >= 1.5 && onChange({ density: { mode: 'avg', times: Number(e.target.value) } })} />
        ) : (
          <input className={d.num} type="number" min={1} step={1_000} value={settings.density.usd} aria-label={t('panel.densityDollars')} onChange={(e) => Number(e.target.value) >= 1 && onChange({ density: { mode: 'usd', usd: Number(e.target.value) } })} />
        )}
      </Row>
      <Row label={t('panel.densityTwo')} hint={t('panel.densityTwoHint')}>
        <input
          className={d.num}
          type="number"
          min={1}
          step={10_000}
          value={settings.densityTwoUsd ?? ''}
          placeholder="2.5×"
          aria-label={t('panel.densityTwo')}
          onChange={(e) => onChange({ densityTwoUsd: e.target.value.trim() === '' || !(Number(e.target.value) >= 1) ? null : Number(e.target.value) })}
          data-testid="prodom-density-two"
        />
      </Row>
      <Row label={t('panel.signal')}>
        <Switch checked={settings.signal.on} onChange={() => onChange({ signal: { ...settings.signal, on: !settings.signal.on } })} label={t('panel.signal')} id="prodom-signal" />
      </Row>
      <Row label={t('panel.signalFrom')}>
        <input
          className={d.num}
          type="number"
          min={1}
          step={1_000}
          value={settings.signal.usd ?? ''}
          placeholder={t('panel.signalRule')}
          aria-label={t('panel.signalFrom')}
          onChange={(e) => onChange({ signal: { ...settings.signal, usd: e.target.value.trim() === '' || !(Number(e.target.value) >= 1) ? null : Number(e.target.value) } })}
          data-testid="prodom-signal-usd"
        />
      </Row>
      <Row label={t('panel.signalWithin')}>
        <span className={d.seg} role="group" aria-label={t('panel.signalWithin')}>
          {SIGNAL_WITHIN.map((pct) => (
            <button key={pct} type="button" className={settings.signal.withinPct === pct ? d.on : ''} aria-pressed={settings.signal.withinPct === pct} onClick={() => onChange({ signal: { ...settings.signal, withinPct: pct } })}>
              {pct}%
            </button>
          ))}
        </span>
      </Row>

      <h3 className={d.sub}>{t('panel.levelsTitle', { coin: base })}</h3>
      <p className={d.hint}>{t('panel.levelsHint')}</p>
      <div className={d.levelAdd}>
        <input
          className={d.num}
          type="text"
          inputMode="decimal"
          value={lvlPrice}
          placeholder={midPrice ? String(midPrice) : t('cols.price')}
          aria-label={t('cols.price')}
          onChange={(e) => setLvlPrice(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addLevelHere()}
          data-testid="prodom-level-add-price"
        />
        <input
          className={d.levelInput}
          type="text"
          maxLength={24}
          value={lvlLabel}
          placeholder={t('panel.levelLabel')}
          aria-label={t('panel.levelLabel')}
          onChange={(e) => setLvlLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addLevelHere()}
          data-testid="prodom-level-add-label"
        />
        <span className={d.swatches}>
          {LEVEL_COLORS.map((hex) => (
            <button key={hex} type="button" className={lvlColor === hex ? d.on : ''} style={{ background: hex }} aria-label={hex} onClick={() => setLvlColor(hex)} />
          ))}
        </span>
        <button type="button" className={d.small} onClick={() => setLvlPush((v) => !v)} aria-pressed={lvlPush}>
          {lvlPush ? '● Push' : 'Push'}
        </button>
        <button type="button" className={`${d.chip} ${d.on}`} onClick={addLevelHere} data-testid="prodom-level-add-go">
          +
        </button>
      </div>
      {coinLevels.length > 0 ? (
        <div className={d.levelList}>
          {coinLevels.map((lv) => (
            <div key={lv.id} className={d.levelRow}>
              <i style={{ background: lv.color ?? activePalette.signalLevel }} />
              <b>{lv.price}</b>
              <span>{lv.label ?? 'LVL'}</span>
              <button
                type="button"
                className={d.small}
                onClick={() => {
                  if (!lv.push) pushOn();
                  useSignalLevels.getState().update(coin, lv.id, { push: !lv.push });
                }}
              >
                {lv.push ? '● Push' : 'Push'}
              </button>
              <button
                type="button"
                className={d.icon}
                aria-label={t('panel.deleteLevel')}
                onClick={() => useSignalLevels.getState().remove(coin, lv.id)}
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className={d.small} onClick={() => useSignalLevels.getState().clearCoin(coin)}>
            {t('panel.clearLevels')}
          </button>
        </div>
      ) : null}
    </>
  );

  const sound = (
    <>
      <Row label={t('panel.soundVolume', { pct: settings.soundVolume })}>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={settings.soundVolume}
          aria-label={t('panel.soundVolume', { pct: settings.soundVolume })}
          onChange={(e) => onChange({ soundVolume: Number(e.target.value) })}
          data-testid="prodom-sound-volume"
        />
      </Row>
      <Row label={t('panel.sound')} hint={t('panel.signalHint')}>
        <button type="button" className={d.small} onClick={() => densityTone('appeared', true, settings.soundVolume)} data-testid="prodom-sound-test">
          {t('panel.soundTest')}
        </button>
        <Switch
          checked={settings.sound}
          onChange={() => {
            if (!settings.sound) densityTone('appeared', true, settings.soundVolume);
            onChange({ sound: !settings.sound });
          }}
          label={t('panel.sound')}
          id="prodom-sound"
        />
      </Row>
      <Row label={t('panel.levelSound')} hint={t('panel.levelSoundHint')}>
        <button type="button" className={d.small} onClick={() => levelTone(true, settings.soundVolume)}>
          {t('panel.soundTest')}
        </button>
        <Switch
          checked={settings.levelSound}
          onChange={() => {
            if (!settings.levelSound) levelTone(true, settings.soundVolume);
            onChange({ levelSound: !settings.levelSound });
          }}
          label={t('panel.levelSound')}
          id="prodom-level-sound"
        />
      </Row>
      <Row label={t('panel.fillSound')} hint={t('panel.fillSoundHint')}>
        <button type="button" className={d.small} onClick={() => fillTone('fill', true, settings.soundVolume)} data-testid="prodom-fill-sound-test">
          {t('panel.soundTest')}
        </button>
        <Switch
          checked={settings.fillSound}
          onChange={() => {
            if (!settings.fillSound) fillTone('fill', true, settings.soundVolume);
            onChange({ fillSound: !settings.fillSound });
          }}
          label={t('panel.fillSound')}
          id="prodom-fill-sound"
        />
      </Row>
      <Row label={t('panel.tapeSound')} hint={t('panel.tapeSoundHint')}>
        <button type="button" className={d.small} onClick={() => tapeTone('buy', 0.75, settings.soundVolume)}>
          {t('panel.soundTest')}
        </button>
        <Switch
          checked={settings.tapeSound}
          onChange={() => {
            if (!settings.tapeSound) tapeTone('buy', 0.7, settings.soundVolume);
            onChange({ tapeSound: !settings.tapeSound });
          }}
          label={t('panel.tapeSound')}
          id="prodom-tape-sound"
        />
      </Row>
    </>
  );

  const mouse = (
    <>
      <Row label={t('panel.mouse')} hint={t(settings.mouse === 'sides' ? 'panel.mouseSidesHint' : 'panel.mouseAutoHint')} wide>
        <span className={d.seg} data-testid="prodom-mouse">
          {MOUSE_SCHEMES.map((m) => (
            <button key={m} type="button" className={settings.mouse === m ? d.on : ''} aria-pressed={settings.mouse === m} onClick={() => onChange({ mouse: m })} data-testid={`prodom-mouse-${m}`}>
              {t(m === 'sides' ? 'panel.mouseSides' : 'panel.mouseAuto')}
            </button>
          ))}
        </span>
      </Row>
      <Row label={t('panel.mouseHints')} hint={t('panel.mouseHintsHint')}>
        <Switch checked={settings.mouseHints} onChange={() => onChange({ mouseHints: !settings.mouseHints })} label={t('panel.mouseHints')} id="prodom-mouse-hints" />
      </Row>
      <h3 className={d.sub}>{t('panel.gesturesTitle')}</h3>
      <dl className={d.gestures}>
        <div><dt>Shift + Click</dt><dd>{t('trade.mouseDo.shift')}</dd></div>
        <div><dt>V + Click / Middle</dt><dd>{t('trade.mouseDo.middle')}</dd></div>
        <div><dt>E + Click</dt><dd>{t('panel.gestureBracket')}</dd></div>
        <div><dt>Alt + Click</dt><dd>{t('trade.mouseDo.alt')}</dd></div>
        <div><dt>Drag Order / SL / TP</dt><dd>{t('panel.gestureDragOrder')}</dd></div>
        <div><dt>Drag Entry ↑↓</dt><dd>{t('panel.gestureDragEntry')}</dd></div>
        <div><dt>Drag / 2×Click Level</dt><dd>{t('panel.gestureDragLevel')}</dd></div>
        <div><dt>Ctrl / H + Wheel</dt><dd>{t('trade.mouseDo.wheel')}</dd></div>
      </dl>
    </>
  );

  const orders = (
    <>
      <Row label={t('panel.watchOnly')} hint={t('panel.watchOnlyHint')}>
        <Switch checked={settings.watchOnly} onChange={() => forOne({ watchOnly: !settings.watchOnly })} label={t('panel.watchOnly')} id="prodom-watch-only" />
      </Row>
      <Row label={t('panel.confirm')} hint={t('panel.confirmHint')}>
        <Switch checked={settings.askFirst} onChange={() => onChange({ askFirst: !settings.askFirst })} label={t('panel.confirm')} id="prodom-confirm-switch" />
      </Row>
      <Row label={t('panel.cancelOnClose')} hint={t('panel.cancelOnCloseHint')}>
        <Switch checked={settings.cancelOnClose} onChange={() => onChange({ cancelOnClose: !settings.cancelOnClose })} label={t('panel.cancelOnClose')} id="prodom-cancel-on-close" />
      </Row>
      <h3 className={d.sub}>{t('panel.quick')}</h3>
      {settings.quick.map((q, i) => (
        <Row
          key={i}
          label={t('size.one', { n: i + 1 })}
          hint={
            bigAsked?.index === i ? (
              <span role="alert" data-testid={`prodom-quick-big-${i}`}>
                {t('size.big', { usd: f.usd(bigAsked.value, { maximumFractionDigits: 0 }) })}
              </span>
            ) : undefined
          }
        >
          <input
            className={d.num}
            type="number"
            min={0}
            step="any"
            value={quickDraft[i] ?? ''}
            aria-label={t('size.one', { n: i + 1 })}
            onChange={(e) => {
              setBigAsked(null);
              setQuickDraft((all) => all.map((v, j) => (j === i ? e.target.value : v)));
            }}
            onBlur={(e) => {
              const value = Number(e.target.value);
              if (!(value > 0 && (q.unit === 'coin' || value <= QUICK_MAX_USD))) return setQuickDraft(settings.quick.map((x) => String(x.value)));
              if (q.unit === 'usd' && value > SIZE_ASK_USD && value !== q.value) return setBigAsked({ index: i, value });
              setQuick(i, { value });
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const value = Number((e.target as HTMLInputElement).value);
              if (bigAsked && bigAsked.index === i && bigAsked.value === value) {
                setBigAsked(null);
                return setQuick(i, { value });
              }
              (e.target as HTMLInputElement).blur();
            }}
            data-testid={`prodom-quick-${i}`}
          />
          <span className={d.seg}>
            {(['usd', 'coin'] as const).map((u) => (
              <button key={u} type="button" className={q.unit === u ? d.on : ''} aria-pressed={q.unit === u} onClick={() => setQuick(i, { unit: u })}>
                {u === 'usd' ? '$' : base}
              </button>
            ))}
          </span>
        </Row>
      ))}
      <div data-testid="prodom-brackets-panel">
        <h3 className={d.sub}>{t('panel.brackets')}</h3>
        <Row label={t('panel.autoSl')} hint={t('panel.autoBracketsHint')}>
          <input
            className={d.num}
            type="number"
            min={0.05}
            max={50}
            step={0.05}
            placeholder="—"
            value={settings.autoSlPct ?? ''}
            aria-label={t('panel.autoSl')}
            onChange={(e) => onChange({ autoSlPct: e.target.value.trim() === '' || !(Number(e.target.value) >= 0.05) ? null : Number(e.target.value) })}
            data-testid="prodom-auto-sl"
          />
        </Row>
        <Row label={t('panel.autoTp')}>
          <input
            className={d.num}
            type="number"
            min={0.05}
            max={500}
            step={0.1}
            placeholder="—"
            value={settings.autoTpPct ?? ''}
            aria-label={t('panel.autoTp')}
            onChange={(e) => onChange({ autoTpPct: e.target.value.trim() === '' || !(Number(e.target.value) >= 0.05) ? null : Number(e.target.value) })}
            data-testid="prodom-auto-tp"
          />
        </Row>
        <Row label={t('panel.autoBe')} hint={t('panel.autoBeHint')}>
          <input
            className={d.num}
            type="number"
            min={0.05}
            max={50}
            step={0.05}
            placeholder="—"
            value={settings.autoBePct ?? ''}
            aria-label={t('panel.autoBe')}
            onChange={(e) => onChange({ autoBePct: e.target.value.trim() === '' || !(Number(e.target.value) >= 0.05) ? null : Number(e.target.value) })}
            data-testid="prodom-auto-be"
          />
        </Row>
      </div>
      <div data-testid="prodom-risk-panel">
        <h3 className={d.sub}>
          {t('panel.risk')}
          <details className={d.about}>
            <summary aria-label={t('panel.risk')}>i</summary>
            <p>{t('panel.riskHint')}</p>
          </details>
        </h3>
        <Row label={t('panel.riskDayLoss')}>
          <LimitField value={risk.dayLossUsd} label={t('panel.riskDayLoss')} step={50} field="dayLossUsd" onSet={(v) => onRisk({ dayLossUsd: v })} />
        </Row>
        <Row label={t('panel.riskTrades')}>
          <LimitField value={risk.tradesPerDay} label={t('panel.riskTrades')} step={1} field="tradesPerDay" onSet={(v) => onRisk({ tradesPerDay: v })} />
        </Row>
        <Row label={t('panel.riskMax')}>
          <LimitField value={risk.maxPositionUsd} label={t('panel.riskMax')} step={500} field="maxPositionUsd" onSet={(v) => onRisk({ maxPositionUsd: v })} />
        </Row>
      </div>
    </>
  );

  const keys = (
    <>
      <div className={d.keysTop}>
        <p className={d.hint}>{t('panel.keysHint')}</p>
        <button type="button" className={d.small} onClick={() => onChange({ keys: KEYS })}>
          {t('panel.resetKeys')}
        </button>
      </div>
      {KEY_ACTIONS.map((action) => (
        <Row key={action} label={t(`keys.${action}`)}>
          <button
            type="button"
            className={`${d.key} ${binding === action ? d.on : ''}`}
            onClick={() => setBinding(binding === action ? null : action)}
            onKeyDown={(e) => listen(e, action)}
            onBlur={() => binding === action && setBinding(null)}
            data-testid={`prodom-key-${action}`}
          >
            {binding === action ? t('panel.pressKey') : keyName(settings.keys[action])}
          </button>
        </Row>
      ))}
    </>
  );

  const pages: Readonly<Record<GearTab, ReactNode>> = { view, clusters, large, orders, sound, mouse, keys };

  const dialog = (
    <div
      className={`${d.gearVeil} ${activePalette.light ? d.lightTheme : ''}`}
      style={drawerVars}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      data-testid="prodom-settings-veil"
    >
      <div className={d.gear} role="dialog" aria-modal="true" aria-label={t('settings')} data-testid="prodom-settings">
        <header className={d.gearHead}>
          <strong>{t('settings')} · {base}</strong>
          <span className={d.seg} role="group" aria-label={t('panel.scope')} title={t('panel.scope')}>
            <button type="button" className={scope === 'all' ? d.on : ''} aria-pressed={scope === 'all'} onClick={() => setScope('all')} data-testid="prodom-scope-all">
              {t('panel.scopeAll')}
            </button>
            <button type="button" className={scope === 'one' ? d.on : ''} aria-pressed={scope === 'one'} onClick={() => setScope('one')} data-testid="prodom-scope-one">
              {t('panel.scopeOne')}
            </button>
          </span>
          <button type="button" className={d.icon} onClick={onClose} aria-label={t('panel.close')} data-testid="prodom-settings-close">
            ×
          </button>
        </header>
        <nav className={d.gearNav} role="tablist" aria-label={t('settings')}>
          {GEAR_TABS.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? d.on : ''} onClick={() => setTab(key)} data-testid={`prodom-tab-${key}`}>
              {tabName[key]}
            </button>
          ))}
          <div className={d.gearOwn}>
            <span>{own > 0 ? t('panel.own', { n: own }) : t('panel.followsGlobal')}</span>
            {own > 0 ? (
              <button type="button" className={d.small} onClick={onResetOwn} data-testid="prodom-reset-own">
                {t('panel.resetOwn')}
              </button>
            ) : null}
            <button type="button" className={d.small} onClick={() => onChangeAll(DEFAULT_SETTINGS)}>
              {t('panel.resetAll')}
            </button>
          </div>
        </nav>
        <section className={d.gearBody} role="tabpanel" aria-label={tabName[tab]} data-testid={`prodom-page-${tab}`}>
          {pages[tab]}
        </section>
      </div>
    </div>
  );

  return (
    <>
      <span ref={anchor} hidden />
      {host ? createPortal(dialog, host) : null}
    </>
  );
}
