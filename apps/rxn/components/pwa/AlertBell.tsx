'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useT } from '@/i18n/client';
import { watchClose } from '@/lib/close-watcher';
import { telegramSettings } from '@/lib/monitor/connect';
import { useMarket } from '@/lib/market/store';
import { NOTIFY } from '@/lib/network';
import { alertPrice, coinWords, deviceDecimal, levelOf, priceWords } from '@/lib/pwa/notes';
import { useInstallWay } from '@/lib/pwa/install';
import { useAlerts } from '@/lib/pwa/notify';
import { useRoutes } from '@/lib/pwa/routes';
import { AlertsRow, BELL_GLYPH, InstallRow, PushRefused } from './DeviceRows';
import { openNotify } from './notify-open';
import s from './pwa.module.css';

/** A price as the field starts with it: the figures without grouping, so it reads back as typed. */
const plain = (price: number) => String(Number(price.toPrecision(6)));

/**
 * The bell's alert to the Telegram chat linked on the notifications screen, where price alerts go there: set
 * and taken back by the person — one said on this device stays the chat's until the bot says it too.
 */
function toTelegram(change: Readonly<{ add?: Readonly<{ id: string; coin: string; op: 'above' | 'below'; level: number }>; remove?: string }>): void {
  if (!NOTIFY) return;
  const { telegram, routes } = useRoutes.getState();
  // Only a key the wallet signed for sets the chat's alerts; a chat linked without one is set in the chat.
  if (!telegram || telegram.manage !== true || !routes.price.telegram) return;
  void telegramSettings({ key: telegram.key, ...(change.add ? { add: [change.add] } : {}), ...(change.remove ? { remove: [change.remove] } : {}) });
}

/**
 * The bell beside the market: a price alert on this market in one step — the level, «Add» — and the ones set,
 * each with ×. The first «Add» asks the browser for notifications. On an iPhone in the browser, alerts come to RXN on the
 * home screen: the bell says how to put it there. With the notifications screen its last row opens the screen —
 * Telegram and every kind of notification — and an alert set or taken back here reaches the Telegram chat linked there.
 */
export function AlertBell() {
  const t = useT('pwa');
  const tn = useT('notify');
  const coin = useMarket((st) => st.coin);
  // The same price the watch reads (`PriceWatch`), so «above» and «below» are judged as the alert will be.
  const price = useMarket((st) => alertPrice(st, coin));
  const all = useAlerts((st) => st.prices);
  const permission = useAlerts((st) => st.permission);
  const way = useInstallWay();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const prices = all.filter((p) => p.coin === coin).sort((a, b) => b.level - a.level);

  // Opened, the field starts at the price now, and the keyboard goes into the dialog (the field itself only on a
  // desk: on a phone that would raise the keyboard over the market).
  useEffect(() => {
    if (!open) return;
    setText(price !== null ? plain(price) : '');
    const field = pop.current?.querySelector<HTMLInputElement>('input');
    if (field && matchMedia('(pointer: fine)').matches) field.focus();
    else pop.current?.focus();
    // Only the opening sets it: the price moving does not overwrite what the person types.
  }, [open, coin]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    const stopClose = watchClose(() => setOpen(false));
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
      stopClose();
    };
  }, [open]);

  // Nothing this browser can do: no notifications, and no way to install RXN where they would come.
  if (permission === 'unsupported' && way !== 'share') return null;

  const level = levelOf(text, deviceDecimal());
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (level === null || price === null) return;
    const added = await useAlerts.getState().addPrice(coin, level, price);
    if (!added) return;
    setText(plain(price));
    toTelegram({ add: { id: added.id, coin: added.coin, op: added.op, level: added.level } });
  };
  const drop = (id: string) => {
    useAlerts.getState().removePrice(id);
    toTelegram({ remove: id });
  };

  return (
    <div ref={box} className={s.anchor}>
      <button type="button" className={s.bell} aria-label={t('bell.title', { coin: coinWords(coin) })} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {BELL_GLYPH}
        {prices.length > 0 && <span className={s.dot} aria-hidden="true" />}
      </button>
      {open && (
        <div ref={pop} className={s.pop} role="dialog" aria-label={t('bell.title', { coin: coinWords(coin) })} tabIndex={-1}>
          <p className={s.head}>{t('bell.title', { coin: coinWords(coin) })}</p>
          {permission === 'unsupported' ? (
            <div className={s.rows}>
              <InstallRow />
            </div>
          ) : (
            <>
              <form className={s.form} onSubmit={add}>
                <input
                  className={s.level}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onFocus={(event) => event.target.select()}
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={t('bell.field', { coin: coinWords(coin) })}
                />
                <button type="submit" className={s.add} disabled={level === null || price === null || level === price || permission === 'denied'}>
                  {t('bell.add')}
                </button>
              </form>
              {permission === 'denied' && (
                <div className={s.rows}>
                  <AlertsRow />
                </div>
              )}
              <PushRefused inBell />
              {prices.length === 0 && permission !== 'denied' && <p className={s.none}>{t('bell.none', { coin: coinWords(coin) })}</p>}
              {prices.length > 0 && (
                <ul className={s.list}>
                  {prices.map((p) => (
                    <li key={p.id} className={s.item}>
                      <span>
                        <span className={s.op}>{t('bell.side', { op: p.op })}</span> {priceWords(p.level)}
                      </span>
                      <button type="button" className={s.drop} aria-label={t('bell.remove', { op: p.op, price: priceWords(p.level) })} onClick={() => drop(p.id)}>
                        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                          <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {NOTIFY && (
            <button
              type="button"
              className={s.toScreen}
              aria-haspopup="dialog"
              onClick={() => {
                setOpen(false);
                openNotify();
              }}
              data-testid="bell-notify"
            >
              <span>{tn('bell')}</span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M6 3.5L10.5 8 6 12.5" />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
