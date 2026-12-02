'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { CHANNELS, ROUTE_KINDS, SIMPLE, delivers, kindsOn, type Channel, type RouteKind } from '../../engine/alerts-routes.ts';
import { linkTelegram, lookAfter, plainTelegram, telegramOpen, telegramSettings, unlinkTelegram, type BellAlert, type LinkError } from '@/lib/monitor/connect';
import { deviceZone } from '@/lib/monitor/zone';
import { shortAddress } from '@/lib/points/view';
import { useAlerts } from '@/lib/pwa/notify';
import { PUSH_ON } from '@/lib/pwa/push';
import { useRoutes } from '@/lib/pwa/routes';
import { useAccount } from '../account/useAccount';
import { Info } from '../Info';
import { AlertsRow } from './DeviceRows';
import { closeNotify } from './notify-open';
import s from './notify.module.css';

const TELEGRAM_GLYPH = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M21.4 4.2 2.9 11.3c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.5-1.4ZM8.9 14.1l9.7-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4-1.7-4.9Z" />
  </svg>
);

const CHECK_GLYPH = (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
  </svg>
);

/**
 * A code waits this long for Start in the chat (the bot's own `codeTtlMs`); the screen looks meanwhile, less and less often
 * (`lookAfter`), and at once when the person comes back to the page. A chat bound before waits for «Apply» in it ten
 * minutes more.
 */
const WAIT_MS = 25 * 60_000;
/** Coming back to the page looks at once — but not more often than this. */
const LOOK_BACK_MS = 3_000;
/** The bell's alerts go to the bot a few at a time: each ask stays small. */
const ALERTS_AT_ONCE = 8;

type Tg = Readonly<
  | { kind: 'idle' }
  /** A wallet asked for its address; the link follows once it gives one. */
  | { kind: 'connecting'; wallet: string }
  | { kind: 'choose' }
  | { kind: 'busy' }
  /** The link is out: Start in the chat binds it (`url` — only while this page made it; `again` — a chat bound before asks «Apply»). */
  | { kind: 'waiting'; url: string | null; since: number; again?: boolean }
  /** «Disconnect Telegram» asked once more before the chat stops — or, linked without a wallet, the way to /stop. */
  | { kind: 'unlinking' }
  | { kind: 'unlinked' }
  /** Linked without a wallet: the page let go of the chat, which keeps its notifications until /stop in it. */
  | { kind: 'forgot' }
  | { kind: 'failed'; why: LinkError | 'noAccount' | 'expired' }
>;

const bellAlerts = (): readonly BellAlert[] => useAlerts.getState().prices.map((p) => ({ id: p.id, coin: p.coin, op: p.op, level: p.level }));

/**
 * The notifications screen: Telegram linked once, at the top — the screen's one orange action until it is — and
 * a switch for each kind of notification in each place it can go: the open terminal, push with RXN closed, Telegram. Two
 * rows first (liquidation risk, fills), the whole list one tap away. A desk's dialog, a phone's sheet from the bottom.
 * It reads and chooses only: nothing here trades or holds a key; the wallet signs words once, with no transaction.
 */
export function NotifyScreen() {
  const t = useT('notify');
  const tm = useT('monitor');
  const routes = useRoutes((st) => st.routes);
  const link = useRoutes((st) => st.telegram);
  const permission = useAlerts((st) => st.permission);
  const alertsOn = useAlerts((st) => st.on);
  const account = useAccount();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<boolean | null>(null);
  const [linked, setLinked] = useState(false);
  const [tg, setTg] = useState<Tg>({ kind: 'idle' });
  const [zone, setZone] = useState<string | null>(null);
  const sentAlerts = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setZone(deviceZone()), []);

  // Escape closes; the keyboard comes into the screen and goes back where it was.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      closeNotify();
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, []);

  /**
   * How the chat linked from here stands: the bot's word over this device's copy — what it gets, and whether this key may
   * change it; a key it no longer knows is forgotten. `done` — no more looks; `busy` — the bot asked to look less often.
   */
  const look = useCallback(async (): Promise<'done' | 'wait' | 'busy'> => {
    const kept = useRoutes.getState().telegram;
    if (!kept) return 'done';
    const state = await telegramSettings({ key: kept.key });
    if (state.ok && state.linked) {
      setLinked(true);
      useRoutes.getState().fromBot(state.kinds);
      if (kept.manage !== state.manage) useRoutes.getState().setTelegram({ ...kept, manage: state.manage });
      setTg((now) => (now.kind === 'unlinking' ? now : { kind: 'idle' }));
      return 'done';
    }
    if (state.ok && state.waiting) {
      setTg((now) => (now.kind === 'waiting' ? now : { kind: 'waiting', url: null, since: kept.at }));
      return 'wait';
    }
    if ((state.ok && !state.waiting) || (!state.ok && state.why === 'key')) {
      useRoutes.getState().setTelegram(null);
      setLinked(false);
      setTg({ kind: 'failed', why: 'expired' });
      return 'done';
    }
    return !state.ok && state.why === 'busy' ? 'busy' : 'wait';
  }, []);

  // Whether this deployment links Telegram at all; then the chat linked from here, once.
  useEffect(() => {
    let live = true;
    void telegramOpen().then((yes) => {
      if (!live) return;
      setOpen(yes);
      if (yes) void look();
    });
    return () => {
      live = false;
    };
  }, [look]);

  // Waiting for Start: looks less and less often while the code lives, and at once on coming back from Telegram.
  const since = tg.kind === 'waiting' ? tg.since : null;
  useEffect(() => {
    if (since === null) return;
    let done = false;
    let looks = 0;
    let lastAt = 0;
    // A look under way; one asked meanwhile (coming back to the page) follows it soon after.
    let asking = false;
    let again = false;
    const step = async () => {
      if (done) return;
      if (asking) {
        again = true;
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      if (Date.now() - since > WAIT_MS) {
        useRoutes.getState().setTelegram(null);
        setTg({ kind: 'failed', why: 'expired' });
        return;
      }
      asking = true;
      lastAt = Date.now();
      const said = await look().finally(() => (asking = false));
      if (said === 'done' || done) return;
      const soon = again;
      again = false;
      timer.current = setTimeout(() => void step(), soon ? LOOK_BACK_MS : lookAfter(looks++, said === 'busy'));
    };
    // Back on the page: a look now — or, right after one, as soon as the pause allows (never skipped).
    const back = () => {
      if (done || document.visibilityState !== 'visible') return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void step(), Math.max(0, LOOK_BACK_MS - (Date.now() - lastAt)));
    };
    timer.current = setTimeout(() => void step(), lookAfter(looks++));
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      done = true;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [since, look]);

  const send = useCallback(async (address: string, wallet: (typeof account.wallets)[number] | null) => {
    setTg({ kind: 'busy' });
    const kinds = kindsOn(useRoutes.getState().routes, 'telegram');
    const made = wallet ? await linkTelegram(wallet.provider, address, zone, fetch, kinds) : await plainTelegram(address, zone, kinds);
    if (!made.ok) return setTg({ kind: 'failed', why: made.why });
    const at = Date.now();
    // A chat linked from here before asks «Apply» in it: until then the new key waits, the old one is let go.
    const again = useRoutes.getState().telegram !== null;
    if (made.key) useRoutes.getState().setTelegram({ key: made.key, address: made.address, at, manage: Boolean(wallet) });
    setLinked(false);
    sentAlerts.current = false;
    setTg({ kind: 'waiting', url: made.url, since: at, again });
  }, [zone]);

  // A wallet asked for its address: once the account has it, the same wallet signs.
  useEffect(() => {
    if (tg.kind !== 'connecting' || account.busy) return;
    const whose = account.whose;
    if (whose?.how === 'wallet' && whose.wallet?.info.id === tg.wallet) void send(whose.address, whose.wallet);
    else setTg(account.error ? { kind: 'failed', why: 'declined' } : { kind: 'idle' });
  }, [tg, account.busy, account.error, account.whose, send]);

  // Bound with a key that may set them: the bell's alerts reach the bot once, when price alerts go to Telegram.
  useEffect(() => {
    if (!linked || !link || link.manage !== true || sentAlerts.current || !routes.price.telegram) return;
    sentAlerts.current = true;
    const list = bellAlerts();
    for (let i = 0; i < list.length; i += ALERTS_AT_ONCE) void telegramSettings({ key: link.key, add: list.slice(i, i + ALERTS_AT_ONCE) });
  }, [linked, link, routes.price.telegram]);

  const connectWallet = (id: string) => {
    const wallet = account.wallets.find((w) => w.info.id === id);
    if (!wallet) return;
    setTg({ kind: 'connecting', wallet: id });
    void account.connect(wallet);
  };
  /** A chat linked without a wallet: linked again with one, so this screen may change what it gets. */
  const reconnect = () => {
    const whose = account.whose;
    if (whose?.how === 'wallet' && whose.wallet) return void send(whose.address, whose.wallet);
    if (account.wallets.length === 1) return connectWallet(account.wallets[0]!.info.id);
    setTg({ kind: 'choose' });
  };
  /**
   * «Disconnect Telegram»: with a key the wallet signed, the chat stops, as /stop does in it. A chat linked without a
   * wallet only /stop in it disconnects — anyone can make such a link for a public address — so the page lets go of it,
   * and says the chat keeps its notifications. A key the bot no longer knows is forgotten all the same.
   */
  const unlink = async () => {
    const kept = useRoutes.getState().telegram;
    if (!kept) return;
    const done = await unlinkTelegram(kept.key);
    if (!done.ok && done.why !== 'key') return setTg({ kind: 'failed', why: done.why === 'busy' ? 'busy' : done.why === 'off' ? 'off' : 'noAnswer' });
    const wasLinked = linked;
    useRoutes.getState().setTelegram(null);
    setLinked(false);
    sentAlerts.current = false;
    setTg(done.ok && !done.unlinked && wasLinked ? { kind: 'forgot' } : { kind: 'unlinked' });
  };
  const connect = () => {
    const whose = account.whose;
    if (whose) return void send(whose.address, whose.how === 'wallet' ? whose.wallet : null);
    if (account.wallets.length === 1) return connectWallet(account.wallets[0]!.info.id);
    if (account.wallets.length > 1) return setTg({ kind: 'choose' });
    setTg({ kind: 'failed', why: 'noAccount' });
  };

  /** The Telegram column, told to the bot a moment after the last change: one ask for a run of taps. */
  const tell = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toBot = () => {
    if (tell.current) clearTimeout(tell.current);
    tell.current = setTimeout(() => {
      const kept = useRoutes.getState().telegram;
      if (!kept) return;
      void telegramSettings({ key: kept.key, kinds: kindsOn(useRoutes.getState().routes, 'telegram') }).then((state) => {
        if (state.ok && state.linked) useRoutes.getState().fromBot(state.kinds);
      });
    }, 600);
  };
  useEffect(() => () => void (tell.current && clearTimeout(tell.current)), []);

  const flip = (kind: RouteKind, channel: Channel) => {
    const on = !useRoutes.getState().routes[kind][channel];
    if (channel !== 'telegram') useRoutes.getState().set(kind, channel, on);
    if (channel === 'telegram') {
      // A chat linked without a wallet is changed in the chat: its switches here only show it.
      if (linked && link && link.manage !== true) return;
      useRoutes.getState().set(kind, channel, on);
      if (link) toBot();
      if (kind === 'price' && on && linked && link) {
        const list = bellAlerts();
        for (let i = 0; i < list.length; i += ALERTS_AT_ONCE) void telegramSettings({ key: link.key, add: list.slice(i, i + ALERTS_AT_ONCE) });
      }
      return;
    }
    // This device's notifications: a switch turned on here asks the browser once, if it was not asked.
    if (on && !useAlerts.getState().on) void useAlerts.getState().turnOn();
    if (channel === 'push') useAlerts.getState().sync();
  };

  const device = permission !== 'unsupported';
  const columns: readonly Channel[] = CHANNELS.filter((c) => (c === 'telegram' ? open === true : c === 'push' ? device && PUSH_ON : device));
  const reach = { monitor: open === true };
  const rows = all ? ROUTE_KINDS : SIMPLE;
  const busy = tg.kind === 'busy' || tg.kind === 'connecting';
  const fail = tg.kind === 'failed' ? (tg.why === 'noAccount' ? t('telegram.noAccount') : tg.why === 'expired' ? t('telegram.expired') : tm(`errors.${tg.why}`)) : null;
  const readOnly = linked && link !== null && link.manage !== true;
  // What the chat gets, by name, in one line: the switches below show only the simple rows until the list opens.
  const toChat = ROUTE_KINDS.filter((kind) => routes[kind].telegram && delivers('telegram', kind, reach)).map((kind) => t(`kinds.${kind}`));
  // Rows of the full list, closed, that are on somewhere: said on its button, so nothing on is out of sight.
  const hiddenOn = all ? 0 : ROUTE_KINDS.filter((kind) => !SIMPLE.includes(kind) && columns.some((c) => routes[kind][c] && delivers(c, kind, reach))).length;

  return (
    <div className={s.layer} data-testid="notify-screen">
      <div className={s.scrim} aria-hidden="true" onClick={closeNotify} />
      <div ref={box} className={s.screen} role="dialog" aria-modal="true" aria-labelledby="notify-title" tabIndex={-1}>
        <div className={s.grab} aria-hidden="true" />
        <header className={s.head}>
          <div>
            <h2 id="notify-title" className={s.title}>
              {t('title')}
            </h2>
            <p className={s.lead}>
              {t('lead')}{' '}
              <Info label={t('title')} side="under" wide>
                {columns.map((c, i) => (
                  <span key={c}>
                    {i > 0 && <br />}
                    <b>{t(`channels.${c}`)}</b> — {t(`when.${c}`)}
                  </span>
                ))}
              </Info>
            </p>
          </div>
          <button type="button" className={s.close} aria-label={t('close')} onClick={closeNotify}>
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
            </svg>
          </button>
        </header>

        {open && (
          <section className={s.telegram} data-testid="notify-telegram">
            <span className={s.glyph}>{TELEGRAM_GLYPH}</span>
            {linked && link ? (
              <div className={s.act}>
                <p className={s.linked} role="status">
                  {CHECK_GLYPH}
                  {t('telegram.linked', { address: shortAddress(link.address) })}
                </p>
                <p className={s.gets} data-testid="notify-gets">
                  {toChat.length ? t('telegram.gets', { list: toChat.join(' · ') }) : t('telegram.getsNone')}
                </p>
                {readOnly && tg.kind !== 'unlinking' && <p className={s.note}>{t('telegram.readOnly')}</p>}
                {tg.kind === 'unlinking' && readOnly ? (
                  <div className={s.row}>
                    <span className={s.note}>{t('telegram.unlinkStop')}</span>
                    <button type="button" className={s.quiet} onClick={() => void unlink()} data-testid="notify-forget">
                      {t('telegram.forget')}
                    </button>
                    <button type="button" className={s.quiet} onClick={() => setTg({ kind: 'idle' })}>
                      {t('telegram.unlinkNo')}
                    </button>
                  </div>
                ) : tg.kind === 'unlinking' ? (
                  <div className={s.row}>
                    <span className={s.note}>{t('telegram.unlinkAsk')}</span>
                    <button type="button" className={s.quiet} onClick={() => void unlink()} data-testid="notify-unlink-yes">
                      {t('telegram.unlinkYes')}
                    </button>
                    <button type="button" className={s.quiet} onClick={() => setTg({ kind: 'idle' })}>
                      {t('telegram.unlinkNo')}
                    </button>
                  </div>
                ) : (
                  <div className={s.row}>
                    {readOnly && account.wallets.length > 0 && (
                      <button type="button" className={s.quiet} onClick={reconnect} data-testid="notify-with-wallet">
                        {t('telegram.withWallet')}
                      </button>
                    )}
                    <button type="button" className={s.quiet} onClick={() => setTg({ kind: 'unlinking' })} data-testid="notify-unlink">
                      {t('telegram.unlink')}
                    </button>
                  </div>
                )}
                {fail && (
                  <p className={s.error} role="alert">
                    {fail}
                  </p>
                )}
              </div>
            ) : tg.kind === 'waiting' ? (
              <div className={s.act}>
                {tg.url ? (
                  <a className={s.primary} href={tg.url} target="_blank" rel="noopener noreferrer" data-testid="notify-open-telegram">
                    {t('telegram.open')}
                  </a>
                ) : (
                  <button type="button" className={s.primary} onClick={connect}>
                    {t('telegram.connect')}
                  </button>
                )}
                <p className={s.note} role="status">
                  {tg.again ? t('telegram.apply') : t('telegram.waiting')}
                </p>
              </div>
            ) : tg.kind === 'choose' ? (
              <div className={s.choose}>
                {account.wallets.map((w) => (
                  <button key={w.info.id} type="button" className={s.quiet} onClick={() => connectWallet(w.info.id)}>
                    {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
                    {tm('with', { name: w.info.name })}
                  </button>
                ))}
              </div>
            ) : (
              <div className={s.act}>
                <button type="button" className={s.primary} disabled={busy} onClick={connect} data-testid="notify-connect">
                  {busy ? t('telegram.busy') : t('telegram.connect')}
                </button>
                {fail ? (
                  <p className={s.error} role="alert">
                    {fail}
                  </p>
                ) : tg.kind === 'unlinked' ? (
                  <p className={s.note} role="status">
                    {t('telegram.unlinked')}
                  </p>
                ) : tg.kind === 'forgot' ? (
                  <p className={s.note} role="status">
                    {t('telegram.forgot')}
                  </p>
                ) : (
                  <p className={s.note}>{t('telegram.signs')}</p>
                )}
              </div>
            )}
          </section>
        )}

        {device && (
          <div className={s.device}>
            <AlertsRow />
          </div>
        )}

        <table className={s.grid}>
          <thead>
            <tr>
              <th scope="col" className={s.what}>
                <span className={s.hidden}>{t('title')}</span>
              </th>
              {columns.map((c) => (
                <th key={c} scope="col" className={s.col} title={t(`when.${c}`)}>
                  {t(`channels.${c}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((kind) => (
              <tr key={kind}>
                <th scope="row" className={s.what}>
                  <span className={s.name}>{t(`kinds.${kind}`)}</span>
                  <span className={s.hint}>{t(`hints.${kind}`)}</span>
                </th>
                {columns.map((c) => {
                  const label = t('cell', { kind: t(`kinds.${kind}`), channel: t(`channels.${c}`) });
                  if (!delivers(c, kind, reach)) {
                    return (
                      <td key={c} className={s.cell}>
                        <span className={s.dash} title={t('none', { channel: t(`channels.${c}`) })} aria-label={t('none', { channel: t(`channels.${c}`) })}>
                          —
                        </span>
                      </td>
                    );
                  }
                  const on = routes[kind][c];
                  const dim = (c !== 'telegram' && on && !alertsOn) || (c === 'telegram' && readOnly);
                  return (
                    <td key={c} className={s.cell}>
                      <button type="button" role="switch" aria-checked={on} aria-label={label} aria-disabled={c === 'telegram' && readOnly ? true : undefined} title={c === 'telegram' && readOnly ? t('telegram.readOnly') : undefined} className={`${s.switch} ${on ? s.on : ''} ${dim ? s.dim : ''}`} onClick={() => flip(kind, c)} data-testid={`notify-${kind}-${c}`}>
                        <span aria-hidden="true" />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <button type="button" className={s.more} aria-expanded={all} onClick={() => setAll((v) => !v)} data-testid="notify-more">
          {all ? t('less') : hiddenOn > 0 ? t('moreOn', { count: hiddenOn }) : t('more')}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      </div>
    </div>
  );
}
