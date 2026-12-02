'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { useDeposit } from '@/lib/deposit/store';
import { SOLANA_WAYS } from '@/lib/deposits';
import { useTrading } from '@/lib/trading/store';
import { moneyState } from '@/lib/wallet/solana/money';
import { isSolanaAccount, seekerSession, useSeeker, type Phase } from '@/lib/wallet/solana/store';
import { useWallet } from '@/lib/wallet/store';
import { CROSS } from '../ConnectWindow';
import c from '../connect.module.css';
import s from '../trading.module.css';
import k from './seeker.module.css';

const PHASES: readonly Phase[] = ['connect', 'key', 'money'];

const ALERT = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 2.2l6.2 11H1.8z" />
    <path d="M8 6.5v3M8 11.6v.1" />
  </svg>
);

/**
 * The Seeker's sign-in, step by step: over the wallets' window, a sheet that names the three asks of the
 * person's wallet before the first trade — connect, the account's key, money — and stands on the one now. Before the
 * wallet is asked to sign the text, the sheet shows the text itself, what it makes and the one warning that matters, and
 * waits for the person's press: everything is seen before the signature, and a phone opens the wallet only from a press.
 * A later master action whose key is no longer held asks the same text the same way, alone.
 */
export function Steps() {
  const t = useT('seeker');
  const open = useSeeker((st) => st.open);
  const flow = useSeeker((st) => st.flow);
  const phase = useSeeker((st) => st.phase);
  const busy = useSeeker((st) => st.busy);
  const ask = useSeeker((st) => st.ask);
  const choose = useSeeker((st) => st.choose);
  const problem = useSeeker((st) => st.problem);
  const address = useWallet((st) => (isSolanaAccount(st.wallet?.info.id) ? st.address : null));
  // The money step says what it knows: nothing of the money until the account is read — «add money» to a funded
  // account, or «ready» to an empty one, would be a guess. A read that keeps failing is said, with a way to try again and
  // the ways in meanwhile; while the read asked again is under way, it reads.
  const read = useTrading((st) => moneyState({ address, owner: st.owner, profile: st.profile, misses: st.startMisses }));
  const [trying, setTrying] = useState(false);
  const money = read === 'unread' && trying ? 'reading' : read;
  const funded = money === 'funded';
  const readAgain = () => {
    setTrying(true);
    void useTrading
      .getState()
      .readAgain()
      .finally(() => setTrying(false));
  };
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = useSeeker.getState().close;

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const at = PHASES.indexOf(phase);
  const stateOf = (i: number) => (i < at || (i === 2 && funded) ? 'done' : i === at ? 'now' : 'next');
  // Money in: first the wallet signs the text once more and must give the same account (`confirmSame`) — asked once an
  // account, on this press. A «no» there leaves the person on this step; a mismatch is said on the sheet.
  const addMoney = async (way?: 'route' | 'unit') => {
    try {
      if (!(await seekerSession().confirmSame())) return;
    } catch {
      return;
    }
    if (way === 'unit') useDeposit.getState().pickAsset('sol');
    useDeposit.getState().show(way);
    close();
  };
  // This account's own ways in — the ones a Solana wallet can pay (`lib/deposits.ts`), whatever the build's window shows
  // an EVM wallet. Neither of the two named: the window itself, with what it has (an exchange's withdrawal).
  const usdc = SOLANA_WAYS.includes('route');
  const sol = SOLANA_WAYS.includes('unit');
  const other = !usdc && !sol && SOLANA_WAYS.length > 0;
  // The money step's card, while nothing else stands in its place.
  const moneyStep = !choose && !ask && !busy && !problem && flow === 'setup' && phase === 'money';
  // What the window says now — the wallet's window open, or the money step's word — in one line that stays in the window
  // from its opening: a screen reader hears each new word, the account read too, not only the first. Nothing to
  // say, it takes no room.
  const said = !choose && !ask && busy
    ? { text: t('steps.inWallet'), look: c.status }
    : !moneyStep
      ? null
      : money === 'reading'
        ? { text: t('money.reading'), look: c.status }
        : money === 'unread'
          ? { text: t('money.unread'), look: k.lead }
          : funded
            ? { text: t('money.ready'), look: k.ready }
            : usdc || sol
              ? { text: t('money.lead'), look: k.lead }
              : null;
  // The ways in: for an account read empty, and for one that could not be read — money in never waits on the read.
  const ways = (
    <div className={usdc && sol ? k.pair : k.buttons}>
      {other && (
        <button type="button" className={`${s.act} ${k.go}`} onClick={() => void addMoney()}>
          {t('steps.money')}
        </button>
      )}
      {usdc && (
        <button type="button" className={`${s.act} ${k.go}`} onClick={() => void addMoney('route')}>
          {/* Relay's route alone: SOL or USDC from the wallet, USDC on the account — «Add money», not a coin. */}
          {sol ? t('money.usdc') : t('steps.money')}
        </button>
      )}
      {sol && (
        <button type="button" className={`${s.act} ${k.go}`} onClick={() => void addMoney('unit')}>
          {t('money.sol')}
        </button>
      )}
    </div>
  );
  const later = (
    <button type="button" className={k.quiet} onClick={close}>
      {t('money.later')}
    </button>
  );

  return (
    <dialog ref={box} className={c.window} aria-labelledby={titleId} onClose={close} onCancel={close}>
      {open && (
        <div className={c.body}>
          <span className={c.handle} aria-hidden="true" />
          <div className={c.head}>
            <h2 id={titleId} className={c.title}>
              {flow === 'setup' ? t('steps.title') : t('sign.titleAction')}
            </h2>
            <button type="button" className={c.close} aria-label={t('steps.close')} onClick={close}>
              {CROSS}
            </button>
          </div>
          {flow === 'setup' && (
            <ol className={k.steps}>
              {PHASES.map((p, i) => (
                <li key={p} className={k.step} data-state={stateOf(i)} aria-current={stateOf(i) === 'now' ? 'step' : undefined} aria-label={stateOf(i) === 'done' ? `${t(`steps.${p}`)} · ${t('steps.done')}` : undefined}>
                  {t(`steps.${p}`)}
                </li>
              ))}
            </ol>
          )}
          <p className={said ? `${k.said} ${said.look}` : k.said} role="status" data-money={moneyStep ? money : undefined}>
            {said?.text}
          </p>
          {choose ? (
            <div className={c.list} role="group" aria-label={t('choose')}>
              <p className={k.lead}>{t('choose')}</p>
              {choose.map((signer) => (
                <button key={signer.id} type="button" className={c.row} onClick={() => useSeeker.getState().pick(signer)}>
                  {signer.icon ? <img className={c.icon} src={signer.icon} alt="" width={32} height={32} /> : <span className={c.blank} />}
                  <span className={c.name} translate="no">
                    {signer.name}
                  </span>
                </button>
              ))}
            </div>
          ) : ask ? (
            <div className={k.card}>
              {flow === 'setup' && <h3 className={c.title}>{t('sign.titleCreate')}</h3>}
              <p className={k.lead}>{ask.why === 'create' ? t('sign.leadCreate') : ask.why === 'check' ? t('sign.leadCheck') : t('sign.leadAction')}</p>
              <p className={k.warn}>
                {ALERT}
                <span>{t('sign.warn')}</span>
              </p>
              <figure className={k.textBox}>
                <figcaption>{t('sign.textLabel')}</figcaption>
                <pre className={k.text} translate="no" lang="en">
                  {ask.text}
                </pre>
              </figure>
              <div className={k.buttons}>
                <button type="button" className={`${s.act} ${k.go}`} onClick={() => useSeeker.getState().answer(true)}>
                  {t('sign.go')}
                </button>
                <button type="button" className={k.quiet} onClick={() => useSeeker.getState().answer(false)}>
                  {t('sign.notNow')}
                </button>
              </div>
            </div>
          ) : moneyStep ? (
            money === 'reading' ? (
              <div className={k.card}>{later}</div>
            ) : money === 'unread' ? (
              <div className={k.card}>
                {ways}
                <div className={k.pair}>
                  <button type="button" className={k.quiet} onClick={readAgain} data-money-again="">
                    {t('money.again')}
                  </button>
                  {later}
                </div>
              </div>
            ) : funded ? (
              <div className={k.card}>
                <button type="button" className={`${s.act} ${k.go}`} onClick={close}>
                  {t('money.done')}
                </button>
              </div>
            ) : (
              <div className={k.card}>
                {ways}
                {later}
              </div>
            )
          ) : null}
          {problem && (
            <p className={c.problem} role="alert">
              <span>{t(`problems.${problem}`)}</span>
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}
