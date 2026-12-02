'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { DOM_VOLUME_COUNT } from '@/engine/dom';
import { useFormat, useT } from '@/i18n/client';
import { useMarket } from '@/lib/market/store';
import { useDomVolumes, volumesFor } from './dom-hand';
import { deskKeyLabel, useDomKeys, type DomKeyAction } from './dom-keys';
import s from './desk.module.css';

/**
 * A ladder's five working volumes: a chip each with its key (1 to 5), the one a click places lit; a double click on a
 * chip types it anew. The unit — dollars, the same on every market, or coins of this market — switches beside them.
 * The device keeps them all (`useDomVolumes`).
 */
export function DomVolumes({ coin }: { coin: string }) {
  const t = useT('dom');
  const f = useFormat();
  const state = useDomVolumes();
  const keys = useDomKeys((st) => st.keys);
  const szDecimals = useMarket((st) => st.known[coin]?.szDecimals ?? null);
  const price = useMarket((st) => st.mids[coin] ?? st.ctx[coin]?.markPx ?? null);
  useEffect(() => {
    useDomVolumes.getState().load();
    useDomKeys.getState().load();
  }, []);
  const list = volumesFor(state, coin, price, szDecimals);
  const [editing, setEditing] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing !== null) field.current?.select();
  }, [editing]);
  const base = coin.includes(':') ? coin.split(':')[1]! : coin;
  const label = (amount: number) => (state.unit === 'usd' ? f.usd(amount, { notation: amount >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: amount >= 10_000 ? 1 : 0 }) : f.number(amount, { maximumSignificantDigits: 6 }));
  const commit = () => {
    if (editing === null) return;
    const amount = Number(typed.replace(',', '.'));
    if (Number.isFinite(amount) && amount > 0) useDomVolumes.getState().edit(editing, amount, coin, price, szDecimals);
    setEditing(null);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter') commit();
    if (event.key === 'Escape') setEditing(null);
  };
  return (
    <div className={s.volumes} role="radiogroup" aria-label={t('volumesLabel')} data-testid="dom-volumes" data-unit={state.unit}>
      {Array.from({ length: DOM_VOLUME_COUNT }, (_, index) => {
        const amount = list?.[index] ?? null;
        const key = keys[`volume${index + 1}` as DomKeyAction];
        if (editing === index)
          return (
            <input
              key={index}
              ref={field}
              className={s.volumeField}
              inputMode="decimal"
              aria-label={t('volumeEdit', { n: index + 1 })}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              onBlur={commit}
              onKeyDown={onKey}
            />
          );
        return (
          <button
            key={index}
            type="button"
            role="radio"
            aria-checked={state.active === index}
            className={s.volume}
            title={t('volumeHint', { key: deskKeyLabel(key) })}
            onClick={() => useDomVolumes.getState().pick(index)}
            onDoubleClick={() => {
              setTyped(amount !== null ? String(amount) : '');
              setEditing(index);
            }}
            data-testid={`dom-volume-${index + 1}`}
          >
            {key ? <span className={s.volumeKey}>{deskKeyLabel(key)}</span> : null}
            <span translate="no">{amount !== null ? label(amount) : '—'}</span>
          </button>
        );
      })}
      <button type="button" className={s.unit} onClick={() => useDomVolumes.getState().setUnit(state.unit === 'usd' ? 'coin' : 'usd')} title={t('unitHint')} aria-label={t('unitLabel', { unit: state.unit === 'usd' ? '$' : base })} data-testid="dom-unit">
        <span translate="no">{state.unit === 'usd' ? '$' : base}</span>
      </button>
    </div>
  );
}
