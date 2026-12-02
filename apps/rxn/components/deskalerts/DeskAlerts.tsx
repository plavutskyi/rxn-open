'use client';

import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/client';
import { SIGNAL_KINDS, boundOf, wayOf, type AlertRule, type Fired, type SignalKind } from '@/engine/screen';
import { askNotify, notifyPermission, setSayFired, startAlerts, useDeskAlerts } from '@/lib/desklink/alerts';
import { LEVEL_COLORS, MAX_TOTAL_LEVELS, useSignalLevels, type SignalLevel } from '@/lib/desklink/levels';
import { instrumentOfQuote, quoteOf as quoteOfMarket } from '@/lib/desklink/link';
import { useAlerts } from '@/lib/pwa/notify';
import type { WindowProps } from '@/lib/workspace/contract';
import { BellGlyph, CrossGlyph, SoundGlyph } from '../quotes/glyphs';
import { KindTag, linkStyle, useFigures } from '../quotes/parts';
import { CoinSwitch } from '../quotes/Switch';
import { useQuotes } from '../quotes/useQuotes';
import { useSignalLine } from '../deskscreener/lines';
import s from '../quotes/desk.module.css';

/**
 * The desk's alerts window (Cloud Signal Levels):
 * - Triggered: alerts that fired, newest first;
 * - Active: local price, wall density, and screener alert rules;
 * - Levels: synced Chart ↔ DOM ↔ Phone horizontal signal levels (up to 100 across coins) with inline price/color/label
 *   editing, 1-click jump to market, and per-level server Web Push toggle.
 */

type Tab = 'triggered' | 'active' | 'levels';
type Kind = AlertRule['kind'];
const KINDS: readonly Kind[] = ['price', 'density', 'signal'];
/** The walls an alert waits for: the desk's bars a book tells crossings of (`WALL_TIERS`). */
const WALLS = [250_000, 500_000, 1_000_000, 5_000_000, 10_000_000];

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function DeskAlerts({ instrument, link, onInstrument }: WindowProps) {
  const t = useT('quotes');
  const fig = useFigures();
  const signalLine = useSignalLine();
  const { quotes, catalog } = useQuotes();
  const st = useDeskAlerts();
  const byCoin = useSignalLevels((l) => l.byCoin);
  const [tab, setTab] = useState<Tab>('triggered');
  const [kind, setKind] = useState<Kind>('price');
  /* The market a new alert is made on, by the list's own name of it («@142»): the group's, until another is picked. */
  const groupCoin = quoteOfMarket(instrument, catalog)?.coin ?? null;
  const [market, setMarket] = useState<string | null>(groupCoin);
  const [anyMarket, setAnyMarket] = useState(false);
  const [level, setLevel] = useState('');
  const [lvlLabel, setLvlLabel] = useState('');
  const [lvlColor, setLvlColor] = useState<string>(LEVEL_COLORS[0]);
  const [lvlPush, setLvlPush] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editColor, setEditColor] = useState<string>(LEVEL_COLORS[0]);
  const [wall, setWall] = useState(500_000);
  const [wallOn, setWallOn] = useState<'appear' | 'vanish' | 'both'>('both');
  const [signal, setSignal] = useState<SignalKind | 'any'>('any');
  const [wrong, setWrong] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => startAlerts(), []);
  useEffect(() => useSignalLevels.getState().load(), []);
  useEffect(() => {
    if (groupCoin) setMarket(groupCoin);
  }, [groupCoin]);
  const quoteOf = (coin: string | null) => (coin ? catalog.byCoin.get(coin) : undefined);
  const nameOf = (coin: string | null, base: string | null) => quoteOf(coin)?.base ?? base ?? coin ?? '';
  const priceText = (coin: string, price: number) => {
    const q = quoteOf(coin);
    return q ? fig.price({ price, pxSz: q.pxSz }) : fig.number(price);
  };

  const firedText = (f: Fired): string => {
    const coin = nameOf(f.coin, f.base);
    if (f.kind === 'price') return t(f.detail === 'above' ? 'alerts.fired.above' : 'alerts.fired.below', { coin, price: priceText(f.coin, f.value) });
    if (f.kind === 'density') {
      const [side, state] = f.detail.split(':');
      const key = `alerts.fired.${state === 'vanish' ? 'vanish' : 'appear'}${side === 'ask' ? 'Ask' : 'Bid'}` as const;
      return t(key, { usd: fig.usd(f.value), price: f.price === null ? '—' : priceText(f.coin, f.price) });
    }
    const [kind, minutes, side] = f.detail.split(':');
    return signalLine({ kind: kind as SignalKind, value: f.value, minutes: minutes ? Number(minutes) : null, side: side === 'buy' || side === 'sell' ? side : null });
  };

  // The browser's notification reads a firing in the person's language.
  useEffect(() => {
    setSayFired((f) => ({ title: t('alerts.notifyTitle', { coin: nameOf(f.coin, f.base) }), body: firedText(f) }));
    return () => setSayFired(null);
  });

  /** A firing's colour in the desk's language: a rise and a bid in the buy's, a fall and an ask in the sell's. */
  const toneOf = (f: Fired): string => {
    if (f.kind === 'price') return f.detail === 'above' ? s.buy : s.sell;
    if (f.kind === 'density') return f.detail.startsWith('ask') ? s.sell : s.buy;
    const side = f.detail.split(':')[2];
    return side === 'buy' ? s.buy : side === 'sell' ? s.sell : '';
  };

  const ruleText = (r: AlertRule): string => {
    if (r.kind === 'price') return t(r.way === 'above' ? 'alerts.rule.above' : 'alerts.rule.below', { coin: nameOf(r.coin, r.base), price: priceText(r.coin, r.level) });
    if (r.kind === 'density') return t(r.coin ? 'alerts.rule.density' : 'alerts.rule.densityAny', { coin: nameOf(r.coin, r.base), usd: fig.usd(r.minUsd), on: t(`alerts.on.${r.on}`) });
    const said = r.signal === 'any' ? t('alerts.anySignal') : t(`screener.rules.${r.signal}`);
    return t(r.coin ? 'alerts.rule.signal' : 'alerts.rule.signalAny', { coin: nameOf(r.coin, r.base), signal: said });
  };

  const current = market ? quoteOf(market) : undefined;
  const add = () => {
    const made = Date.now();
    if (kind === 'price') {
      const n = boundOf(level);
      if (!current || n === null || !(n > 0) || current.price === null) {
        setWrong(true);
        return;
      }
      st.add({ id: newId(), kind: 'price', coin: current.coin, market: current.kind, base: current.base, level: n, way: wayOf(n, current.price), made });
      setLevel('');
    } else if (kind === 'density') {
      st.add({
        id: newId(),
        kind: 'density',
        coin: anyMarket || !current ? null : current.coin,
        market: anyMarket || !current ? null : current.kind,
        base: anyMarket || !current ? null : current.base,
        minUsd: wall,
        on: wallOn,
        made,
      });
    } else {
      st.add({ id: newId(), kind: 'signal', signal, coin: anyMarket || !current ? null : current.coin, base: anyMarket || !current ? null : current.base, made });
    }
    setWrong(false);
    setTab('active');
  };

  const addSignalLevel = async () => {
    const n = boundOf(level);
    if (!current || n === null || !(n > 0)) {
      setWrong(true);
      return;
    }
    const created = useSignalLevels.getState().add(current.coin, n, { label: lvlLabel || undefined, color: lvlColor, push: lvlPush });
    if (created && lvlPush && current.price) {
      const alerts = useAlerts.getState();
      if (alerts.on) void alerts.addPrice(current.coin, n, current.price);
    }
    setLevel('');
    setLvlLabel('');
    setWrong(false);
  };

  const toggleLevelPush = async (lv: SignalLevel) => {
    const nextPush = !lv.push;
    if (nextPush) {
      const alerts = useAlerts.getState();
      const q = quoteOf(lv.coin);
      if (!alerts.on) await alerts.turnOn();
      if (useAlerts.getState().on && q?.price) void useAlerts.getState().addPrice(lv.coin, lv.price, q.price);
    }
    useSignalLevels.getState().update(lv.coin, lv.id, { push: nextPush });
  };

  const startEdit = (lv: SignalLevel) => {
    setEditId(lv.id);
    setEditPrice(String(lv.price));
    setEditLabel(lv.label ?? '');
    setEditColor(lv.color ?? LEVEL_COLORS[0]);
  };

  const commitEdit = (lv: SignalLevel) => {
    const n = boundOf(editPrice);
    if (n !== null && n > 0) {
      useSignalLevels.getState().update(lv.coin, lv.id, { price: n, label: editLabel, color: editColor });
    }
    setEditId(null);
  };

  /* A line's market to the window's group: the window contract's own way, the desk moves the group. */
  const pick = (coin: string | null) => {
    const q = quoteOf(coin);
    if (q) onInstrument(instrumentOfQuote(q));
  };

  const toggleNotify = async () => {
    if (st.notify) return st.setNotify(false);
    const ok = await askNotify();
    setBlocked(!ok);
    if (ok) st.setNotify(true);
  };

  useEffect(() => {
    if (tab === 'triggered') st.seen();
  }, [tab, st.fired.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = useMemo(() => [...st.rules].sort((a, b) => b.made - a.made), [st.rules]);
  const allLevels = useMemo(() => {
    const list: SignalLevel[] = [];
    for (const arr of Object.values(byCoin)) list.push(...arr);
    list.sort((a, b) => {
      const ta = a.triggeredAt ? 1 : 0;
      const tb = b.triggeredAt ? 1 : 0;
      if (ta !== tb) return ta - tb;
      return b.updatedAt - a.updatedAt;
    });
    return list;
  }, [byCoin]);
  const ready = quotes.length > 0;

  return (
    <div className={s.win} style={linkStyle(link)}>
      <div className={s.bar}>
        <div className={s.tabs} role="tablist" aria-label={t('windows.alerts')}>
          <button type="button" role="tab" className={s.tab} aria-selected={tab === 'triggered'} onClick={() => setTab('triggered')}>
            {t('alerts.tabs.triggered')}
            {st.unseen > 0 && tab !== 'triggered' && <span className={s.count}>{st.unseen}</span>}
          </button>
          <button type="button" role="tab" className={s.tab} aria-selected={tab === 'active'} onClick={() => setTab('active')}>
            {t('alerts.tabs.active')}
            <span className={s.faint} style={{ marginLeft: 4 }}>
              {st.rules.length}
            </span>
          </button>
          <button type="button" role="tab" className={s.tab} aria-selected={tab === 'levels'} onClick={() => setTab('levels')} data-testid="desk-alerts-levels-tab">
            {t('alerts.tabs.levels')}
            <span className={s.faint} style={{ marginLeft: 4 }}>
              {allLevels.length}/{MAX_TOTAL_LEVELS}
            </span>
          </button>
          <button type="button" className={s.tab} disabled={!st.fired.length} onClick={() => st.clearFired()}>
            {t('alerts.tabs.clear')}
          </button>
        </div>
        <span className={s.grow} />
        <button type="button" className={s.icon} aria-pressed={st.sound} aria-label={t('alerts.sound')} title={t('alerts.sound')} onClick={() => st.setSound(!st.sound)}>
          <SoundGlyph on={st.sound} />
        </button>
        <button
          type="button"
          className={s.icon}
          aria-pressed={st.notify}
          aria-label={t('alerts.notify')}
          title={blocked || notifyPermission() === 'denied' ? t('alerts.notifyBlocked') : t('alerts.notify')}
          disabled={notifyPermission() === 'none'}
          onClick={toggleNotify}
        >
          <BellGlyph />
        </button>
      </div>
      {tab === 'active' && (
        <div className={s.panel} style={{ gap: 8 }}>
          <div className={s.pair} style={{ flexWrap: 'wrap' }}>
            <span className={s.seg} role="group" aria-label={t('windows.alerts')}>
              {KINDS.map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {t(`alerts.kinds.${k}`)}
                </button>
              ))}
            </span>
            {(kind === 'price' || !anyMarket) && <CoinSwitch quote={current ?? null} onPick={(q) => setMarket(q.coin)} />}
            {kind !== 'price' && (
              <span className={s.seg} role="group">
                <button type="button" aria-pressed={!anyMarket} onClick={() => setAnyMarket(false)}>
                  {t('alerts.thisMarket')}
                </button>
                <button type="button" aria-pressed={anyMarket} onClick={() => setAnyMarket(true)}>
                  {t('alerts.anyMarket')}
                </button>
              </span>
            )}
          </div>
          <div className={s.pair} style={{ flexWrap: 'wrap' }}>
            {kind === 'price' && (
              <input
                className={s.field}
                style={{ width: 120 }}
                inputMode="decimal"
                value={level}
                placeholder={current?.price ? fig.price(current) : t('alerts.level')}
                aria-label={t('alerts.level')}
                aria-invalid={wrong || undefined}
                title={wrong ? t('alerts.levelWrong') : undefined}
                onChange={(e) => {
                  setLevel(e.target.value);
                  setWrong(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') add();
                }}
              />
            )}
            {kind === 'density' && (
              <>
                <span className={s.label}>{t('alerts.minUsd')}</span>
                <span className={s.chips}>
                  {WALLS.map((v) => (
                    <button key={v} type="button" className={s.chip} aria-pressed={wall === v} onClick={() => setWall(v)}>
                      {fig.usd(v)}
                    </button>
                  ))}
                </span>
                <span className={s.seg} role="group">
                  {(['appear', 'vanish', 'both'] as const).map((o) => (
                    <button key={o} type="button" aria-pressed={wallOn === o} onClick={() => setWallOn(o)}>
                      {t(`alerts.on.${o}`)}
                    </button>
                  ))}
                </span>
              </>
            )}
            {kind === 'signal' && (
              <span className={s.chips}>
                {(['any', ...SIGNAL_KINDS] as const).map((k) => (
                  <button key={k} type="button" className={s.chip} aria-pressed={signal === k} onClick={() => setSignal(k)}>
                    {k === 'any' ? t('alerts.anySignal') : t(`screener.rules.${k}`)}
                  </button>
                ))}
              </span>
            )}
            <button type="button" className={s.chip} style={{ borderColor: 'var(--edge-focus)', color: 'var(--text)' }} disabled={!ready} onClick={add}>
              {t('alerts.add')}
            </button>
            {wrong && <span className={s.sell}>{t('alerts.levelWrong')}</span>}
          </div>
        </div>
      )}
      {tab === 'levels' && (
        <div className={s.panel} style={{ gap: 8 }}>
          <div className={s.pair} style={{ flexWrap: 'wrap' }}>
            <CoinSwitch quote={current ?? null} onPick={(q) => setMarket(q.coin)} />
            <input
              className={s.field}
              style={{ width: 100 }}
              inputMode="decimal"
              value={level}
              placeholder={current?.price ? fig.price(current) : t('alerts.level')}
              aria-label={t('alerts.level')}
              aria-invalid={wrong || undefined}
              onChange={(e) => {
                setLevel(e.target.value);
                setWrong(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void addSignalLevel();
              }}
            />
            <input
              className={s.field}
              style={{ width: 92 }}
              maxLength={32}
              value={lvlLabel}
              placeholder={t('alerts.levelNote')}
              aria-label={t('alerts.levelNote')}
              onChange={(e) => setLvlLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void addSignalLevel();
              }}
            />
            <span className={s.levelSwatches} role="group">
              {LEVEL_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`${s.levelDot} ${lvlColor === hex ? s.levelDotOn : ''}`}
                  style={{ background: hex }}
                  aria-pressed={lvlColor === hex}
                  aria-label={hex}
                  onClick={() => setLvlColor(hex)}
                />
              ))}
            </span>
            <button
              type="button"
              className={`${s.icon} ${lvlPush ? s.levelPushOn : ''}`}
              aria-pressed={lvlPush}
              title={t('alerts.levelPush')}
              aria-label={t('alerts.levelPush')}
              onClick={() => setLvlPush((v) => !v)}
            >
              <BellGlyph />
            </button>
            <button type="button" className={s.chip} style={{ borderColor: 'var(--edge-focus)', color: 'var(--text)' }} disabled={!ready} onClick={() => void addSignalLevel()}>
              {t('alerts.add')}
            </button>
          </div>
        </div>
      )}
      <div className={s.list} role="list">
        {tab === 'triggered' &&
          (st.fired.length ? (
            st.fired.map((f) => {
              const q = quoteOf(f.coin);
              return (
                <div
                  key={f.id}
                  role="listitem"
                  tabIndex={0}
                  className={s.row}
                  style={{ gridTemplateColumns: '62px minmax(84px, auto) minmax(0, 1fr)' }}
                  onClick={() => pick(f.coin)}
                  onKeyDown={(e) => e.key === 'Enter' && pick(f.coin)}
                >
                  <span className={`${s.cell} ${s.faint}`}>{fig.time(f.at)}</span>
                  <span className={s.cell}>
                    <span className={s.coin}>
                      <span className={s.base}>{nameOf(f.coin, f.base)}</span>
                      {q && <KindTag quote={q} />}
                    </span>
                  </span>
                  <span className={`${s.cell} ${toneOf(f)}`}>{firedText(f)}</span>
                </div>
              );
            })
          ) : (
            <div className={s.empty}>{t('alerts.emptyTriggered')}</div>
          ))}
        {tab === 'active' &&
          (sorted.length ? (
            sorted.map((r) => (
              <div key={r.id} role="listitem" className={s.row} style={{ gridTemplateColumns: 'minmax(0, 1fr) 30px', cursor: r.coin ? 'pointer' : 'default' }} onClick={() => pick(r.coin)}>
                <span className={s.cell}>
                  <span className={s.tag} style={{ marginRight: 6 }}>
                    {t(`alerts.kinds.${r.kind}`)}
                  </span>
                  {ruleText(r)}
                </span>
                <button
                  type="button"
                  className={s.icon}
                  aria-label={t('alerts.remove')}
                  title={t('alerts.remove')}
                  onClick={(e) => {
                    e.stopPropagation();
                    st.remove(r.id);
                  }}
                >
                  <CrossGlyph />
                </button>
              </div>
            ))
          ) : (
            <div className={s.empty}>{t('alerts.emptyActive')}</div>
          ))}
        {tab === 'levels' &&
          (allLevels.length ? (
            allLevels.map((lv) => {
              const q = quoteOf(lv.coin);
              const isEdit = editId === lv.id;
              return (
                <div
                  key={lv.id}
                  role="listitem"
                  className={s.row}
                  style={{ gridTemplateColumns: isEdit ? 'minmax(0, 1fr) auto' : '16px minmax(64px, auto) minmax(0, 1fr) 26px 26px 26px', cursor: 'pointer' }}
                  onClick={() => !isEdit && pick(lv.coin)}
                  data-testid="desk-level-row"
                >
                  {isEdit ? (
                    <>
                      <span className={s.levelEditRow} onClick={(e) => e.stopPropagation()}>
                        <input className={s.field} style={{ width: 84 }} inputMode="decimal" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commitEdit(lv)} />
                        <input className={s.field} style={{ width: 84 }} maxLength={32} value={editLabel} placeholder={t('alerts.levelNote')} onChange={(e) => setEditLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commitEdit(lv)} />
                        <span className={s.levelSwatches}>
                          {LEVEL_COLORS.map((hex) => (
                            <button key={hex} type="button" className={`${s.levelDot} ${editColor === hex ? s.levelDotOn : ''}`} style={{ background: hex }} onClick={() => setEditColor(hex)} />
                          ))}
                        </span>
                      </span>
                      <span className={s.pair} onClick={(e) => e.stopPropagation()}>
                        <button type="button" className={s.chip} onClick={() => commitEdit(lv)}>
                          OK
                        </button>
                        <button type="button" className={s.icon} onClick={() => setEditId(null)}>
                          <CrossGlyph />
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className={s.levelBar} style={{ background: lv.color ?? LEVEL_COLORS[0] }} />
                      <span className={s.cell}>
                        <span className={s.coin}>
                          <span className={s.base}>{nameOf(lv.coin, null)}</span>
                          {q && <KindTag quote={q} />}
                        </span>
                      </span>
                      <span className={s.cell}>
                        <strong>{priceText(lv.coin, lv.price)}</strong>
                        {lv.label ? <span className={s.faint} style={{ marginLeft: 6 }}>{lv.label}</span> : null}
                        {lv.triggeredAt ? <span className={s.tag} style={{ marginLeft: 6 }}>{fig.time(lv.triggeredAt)}</span> : null}
                      </span>
                      <button
                        type="button"
                        className={`${s.icon} ${lv.push ? s.levelPushOn : ''}`}
                        aria-pressed={Boolean(lv.push)}
                        title={t('alerts.levelPush')}
                        aria-label={t('alerts.levelPush')}
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleLevelPush(lv);
                        }}
                      >
                        <BellGlyph />
                      </button>
                      <button
                        type="button"
                        className={s.icon}
                        title={t('alerts.levelEdit')}
                        aria-label={t('alerts.levelEdit')}
                        onClick={(e) => {
                          e.stopPropagation();
                          startEdit(lv);
                        }}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className={s.icon}
                        aria-label={t('alerts.remove')}
                        title={t('alerts.remove')}
                        onClick={(e) => {
                          e.stopPropagation();
                          useSignalLevels.getState().remove(lv.coin, lv.id);
                        }}
                      >
                        <CrossGlyph />
                      </button>
                    </>
                  )}
                </div>
              );
            })
          ) : (
            <div className={s.empty}>{t('alerts.emptyLevels')}</div>
          ))}
      </div>
    </div>
  );
}
