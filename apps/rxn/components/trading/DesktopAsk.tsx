'use client';

import { useEffect, useState } from 'react';
import { Mark } from '@/components/Mark';
import { WayBack } from '@/components/WayBack';
import { useT } from '@/i18n/client';
import { answerUrl, askOf, chainToSign, refusalOf, shownOf, type DesktopAnswer, type DesktopAsk as Ask } from '@/lib/wallet/desktop';
import { shortAddress } from '@/lib/wallet/providers';
import { problemText, useWallet } from '@/lib/wallet/store';
import s from './desktop.module.css';

type Phase = 'ready' | 'working' | 'sent';

/**
 * rxn.gg/desktop in the person's browser: what RXN desktop asks their wallet — connect, or sign — in plain words, their
 * own wallet answering it, and the answer handed back to the app through the system (`rxn://wallet`). Nothing is sent
 * anywhere else; the ask came in the address's fragment, which no server sees. Reached through the door
 * (`DesktopDoor`): a build that does not trade keeps «Trading opens soon» here too.
 */
export default function DesktopAsk() {
  const t = useT('wallet');
  const tp = useT('pwa');
  const [ask, setAsk] = useState<Ask | null | undefined>(undefined);
  const [inApp, setInApp] = useState(false);
  const [phase, setPhase] = useState<Phase>('ready');
  const [failed, setFailed] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const wallets = useWallet((st) => st.wallets);
  const status = useWallet((st) => st.status);
  const wallet = useWallet((st) => st.wallet);
  const address = useWallet((st) => st.address);
  const walletError = useWallet((st) => st.error);

  useEffect(() => {
    setInApp(Boolean((window as { __RXN_DESKTOP__?: unknown }).__RXN_DESKTOP__));
    setAsk(askOf(window.location.hash));
    return useWallet.getState().start();
  }, []);

  /** The answer to the app: the system opens RXN desktop with it. */
  const send = (answer: DesktopAnswer) => {
    if (!ask) return;
    const url = answerUrl(ask.id, answer);
    setBack(url);
    setPhase('sent');
    window.location.href = url;
  };

  const answer = async () => {
    if (!ask || !wallet || !address || phase !== 'ready') return;
    setFailed(null);
    if (ask.method === 'eth_requestAccounts') {
      const chain = await wallet.provider.request({ method: 'eth_chainId' }).catch(() => null);
      send({ result: [address], chain: typeof chain === 'string' ? chain : '0xa4b1' });
      return;
    }
    setPhase('working');
    try {
      const chain = chainToSign(ask);
      if (chain) {
        const now = await wallet.provider.request({ method: 'eth_chainId' }).catch(() => null);
        if (typeof now !== 'string' || now.toLowerCase() !== chain) await wallet.provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chain }] });
      }
      const result = await wallet.provider.request({ method: ask.method, params: [...ask.params] });
      if (typeof result !== 'string') throw new Error('No signature');
      send({ result });
    } catch (error) {
      const refused = refusalOf(error);
      if ('error' in refused && refused.error.code === 4001) {
        send(refused);
        return;
      }
      setPhase('ready');
      setFailed(t('desktop.notSigned'));
    }
  };

  const shown = ask ? shownOf(ask) : null;
  // Connecting takes whichever account the person picks; a signature is the known account's only.
  const wrongAccount = Boolean(ask && ask.method !== 'eth_requestAccounts' && ask.account && address && ask.account.toLowerCase() !== address.toLowerCase());
  const connected = status === 'connected' && wallet && address;

  return (
    <main className={s.page}>
      <div className={s.card}>
        <Mark size={48} />
        {inApp ? (
          <>
            <h1 className={s.title}>{t('desktop.inApp.title')}</h1>
            <p className={s.quiet}>{t('desktop.inApp.line')}</p>
          </>
        ) : ask === undefined ? null : !ask || !shown ? (
          <>
            <h1 className={s.title}>{t('desktop.nothing.title')}</h1>
            <p className={s.quiet}>{t('desktop.nothing.line')}</p>
            <WayBack t={tp} />
          </>
        ) : phase === 'sent' ? (
          <>
            <h1 className={s.title}>{t('desktop.sent.title')}</h1>
            <p className={s.quiet}>{t('desktop.sent.line')}</p>
            {back && (
              // A button, not a link: the answer is handed to the app only, never left on the page to be copied.
              <button type="button" className={s.secondary} onClick={() => void (window.location.href = back)}>
                {t('desktop.sent.open')}
              </button>
            )}
          </>
        ) : (
          <>
            <h1 className={s.title}>{t(`desktop.titles.${shown.title}`, { kind: shown.kind ?? '' })}</h1>
            {(shown.message !== null || shown.lines.length > 0) && (
              <dl className={s.facts}>
                {shown.message !== null && (
                  <div className={s.fact}>
                    <dt>{t('desktop.message')}</dt>
                    <dd>{shown.message}</dd>
                  </div>
                )}
                {shown.lines.map(([name, value]) => (
                  <div key={name} className={s.fact}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {!connected ? (
              <div className={s.wallets}>
                {wallets.length === 0 ? (
                  <p className={s.quiet}>
                    {t('desktop.noWallet')}{' '}
                    <a className={s.link} href="https://rabby.io" target="_blank" rel="noopener noreferrer">
                      {t('desktop.getRabby')}
                    </a>
                  </p>
                ) : (
                  wallets.map((w) => (
                    <button key={w.info.id} type="button" className={s.wallet} disabled={status === 'connecting'} onClick={() => void useWallet.getState().connect(w.info.id)}>
                      {w.info.icon ? <img src={w.info.icon} alt="" width={22} height={22} /> : <span className={s.blank} aria-hidden="true" />}
                      {w.info.name}
                    </button>
                  ))
                )}
                {status === 'connecting' && <p className={s.quiet}>{t('common.confirmInWallet')}</p>}
                {walletError && <p className={s.bad}>{problemText(t, walletError)}</p>}
              </div>
            ) : (
              <>
                <p className={s.account}>
                  {wallet.info.name} · <span className={s.mono}>{shortAddress(address)}</span>
                </p>
                {wrongAccount && ask.account && <p className={s.bad}>{t('desktop.wrongAccount', { address: shortAddress(ask.account) })}</p>}
                <button type="button" className={s.primary} disabled={wrongAccount || phase !== 'ready'} onClick={() => void answer()}>
                  {ask.method === 'eth_requestAccounts' ? t('desktop.connectApp') : phase === 'working' ? t('common.confirmInWallet') : t('desktop.sign')}
                </button>
              </>
            )}
            {failed && <p className={s.bad}>{failed}</p>}
            {/* The refusal's message is the app's protocol (EIP-1193's words, read by RXN desktop), not the page's: it stays English. */}
            <button type="button" className={s.decline} disabled={phase !== 'ready'} onClick={() => send({ error: { code: 4001, message: 'You declined in your browser.' } })}>
              {t('desktop.decline')}
            </button>
            <p className={s.fine}>{t('desktop.fine')}</p>
          </>
        )}
      </div>
    </main>
  );
}
