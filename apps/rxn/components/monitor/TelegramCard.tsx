'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { linkTelegram, plainConnectPath, revokeTelegram, type LinkError } from '@/lib/monitor/connect';
import { deviceZone } from '@/lib/monitor/zone';
import { shortAddress } from '@/lib/points/view';
import type { AccountState } from '../account/useAccount';
import { Info } from '../Info';
import s from './monitor.module.css';

const TELEGRAM_GLYPH = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M21.4 4.2 2.9 11.3c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.5-1.4ZM8.9 14.1l9.7-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4-1.7-4.9Z" />
  </svg>
);

type Step = Readonly<
  | { kind: 'idle' }
  | { kind: 'choose' }
  /** A wallet asked for its address through the page's own hook; the signature follows once it gives one. */
  | { kind: 'connecting'; wallet: string }
  | { kind: 'busy' }
  | { kind: 'linked'; url: string; address: string }
  | { kind: 'failed'; why: LinkError }
  /** The page's hook said why the wallet gave no address, in the page's language. */
  | { kind: 'refused'; text: string }
>;

/** The quiet second action: the address's owner takes back every chat linked with a signature. */
type Revoke = Readonly<{ kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; revoked: number } | { kind: 'failed'; why: LinkError }>;

/**
 * «Alerts in Telegram» on rxn.gg/portfolio: the Monitor's Guard, liquidation risk and funding for this account in
 * a chat. One tap: the wallet signs the bot's words once (no transaction), and rxn.gg hands back the bot's link with a
 * one-time code — the chat is bound when the person taps Start there, and only a chat bound so takes the commands that
 * touch their bots (`/stopall`). With no wallet in the browser, the plain link of alerts only. The device's zone
 * goes along for the quiet hours. The same wallet takes it back — «Revoke signed chats», signed: every chat linked to the
 * address with a signature keeps alerts and can no longer pause bots (a chat linked from a phishing page included).
 *
 * The wallet comes through the account pages' hook (`useAccount`: discovery and an address); the one signature is
 * `lib/monitor/connect.ts`'s `personal_sign` of words. Drawn only where the Monitor is live (`lib/monitor/live.ts`,
 * `RXN_MONITOR=on`). Nothing here trades or holds a key.
 */
export function TelegramCard({ account }: { account: AccountState }) {
  const t = useT('monitor');
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [revoke, setRevoke] = useState<Revoke>({ kind: 'idle' });
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => setZone(deviceZone()), []);
  const whose = account.whose;

  const sign = async (provider: Parameters<typeof linkTelegram>[0], address: string) => {
    setStep({ kind: 'busy' });
    const linked = await linkTelegram(provider, address, zone);
    setStep(linked.ok ? { kind: 'linked', url: linked.url, address: linked.address } : { kind: 'failed', why: linked.why });
  };

  // A wallet asked for its address: once the hook has it, the same wallet signs; if it gave none, the hook's words say why.
  useEffect(() => {
    if (step.kind !== 'connecting' || account.busy) return;
    if (whose?.how === 'wallet' && whose.wallet?.info.id === step.wallet) void sign(whose.wallet.provider, whose.address);
    else setStep(account.error ? { kind: 'refused', text: account.error } : { kind: 'idle' });
    // `sign` is this render's; the step and the hook's answer are what the effect waits on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, account.busy, account.error, whose]);

  if (!whose) return null;
  const own = whose.how === 'wallet' && whose.wallet ? whose.wallet : null;
  const connect = (id: string) => {
    const wallet = account.wallets.find((w) => w.info.id === id);
    if (!wallet) return;
    setStep({ kind: 'connecting', wallet: id });
    void account.connect(wallet);
  };
  const start = () => {
    if (own) return void sign(own.provider, whose.address);
    if (account.wallets.length === 1) return connect(account.wallets[0]!.info.id);
    setStep({ kind: 'choose' });
  };
  const plain = plainConnectPath(whose.address, zone);
  const canSign = own !== null || account.wallets.length > 0;
  const waiting = step.kind === 'busy' || step.kind === 'connecting' || revoke.kind === 'busy';
  // Only the address's own wallet can sign a revoke: offered once the page has it.
  const takeBack = async () => {
    if (!own) return;
    setRevoke({ kind: 'busy' });
    const done = await revokeTelegram(own.provider, whose.address);
    setRevoke(done.ok ? { kind: 'done', revoked: done.revoked } : { kind: 'failed', why: done.why });
  };

  return (
    <section className={s.card} data-testid="monitor-telegram">
      <div className={s.top}>
        <span className={s.glyph}>{TELEGRAM_GLYPH}</span>
        <div>
          <h2 className={s.title}>
            {t('title')}{' '}
            {/* What the signature is and when the chat stays quiet: behind «i», never two more lines on the card. */}
            <Info label={t('about')} side="under" wide>
              {canSign && step.kind !== 'linked' ? (
                <>
                  {t('signs')}
                  {zone ? <br /> : null}
                </>
              ) : null}
              {zone ? t('quiet', { zone }) : null}
            </Info>
          </h2>
          <p className={s.line}>{t('line')}</p>
        </div>
      </div>
      <div className={s.act}>
        {step.kind === 'linked' ? (
          <>
            <a className={s.button} href={step.url} target="_blank" rel="noopener noreferrer" data-testid="monitor-open">
              {TELEGRAM_GLYPH}
              {t('open')}
            </a>
            <p className={s.note} role="status">
              {t('linked', { address: shortAddress(step.address) })}
            </p>
          </>
        ) : canSign ? (
          <>
            {step.kind === 'choose' ? (
              <div className={s.choose}>
                {account.wallets.map((w) => (
                  <button key={w.info.id} type="button" className={s.button} onClick={() => connect(w.info.id)}>
                    {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
                    {t('with', { name: w.info.name })}
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" className={s.button} disabled={waiting} onClick={start} data-testid="monitor-connect">
                {TELEGRAM_GLYPH}
                {waiting ? t('busy') : t('connect')}
              </button>
            )}
            {(step.kind === 'failed' || step.kind === 'refused') && (
              <p className={s.error} role="alert">
                {step.kind === 'failed' ? t(`errors.${step.why}`) : step.text}
              </p>
            )}
          </>
        ) : (
          plain && (
            <>
              <a className={s.button} href={plain} target="_blank" rel="noopener noreferrer" data-testid="monitor-plain">
                {TELEGRAM_GLYPH}
                {t('plain')}
              </a>
              <p className={s.note}>{t('plainNote')}</p>
            </>
          )
        )}
      </div>
      {own && (
        <div className={s.revoke}>
          <button type="button" className={s.quietButton} disabled={waiting} onClick={() => void takeBack()} data-testid="monitor-revoke">
            {revoke.kind === 'busy' ? t('busy') : t('revoke')}
          </button>
          {revoke.kind === 'done' && (
            <p className={s.note} role="status">
              {revoke.revoked > 0 ? t('revoked', { count: revoke.revoked }) : t('revokedNone')}
            </p>
          )}
          {revoke.kind === 'failed' && (
            <p className={s.error} role="alert">
              {t(`errors.${revoke.why}`)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
