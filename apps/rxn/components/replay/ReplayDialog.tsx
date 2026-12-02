'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { LOCALE_INFO } from '@/i18n/config';
import type { ReplayTarget } from '@/engine/replay';
import { makeReplay, walletHolds, type MadeReplay, type ReplayError, type Signer } from '@/lib/replay/mine';
import { cardPathOf } from '@/lib/replay/link';
import { shortAddress } from '@/lib/points/view';
import { intentUrl, pctWord, symbolOf, usdWord } from '@/lib/share/card';
import s from '../share/share.module.css';
import type { ReplayOwner } from './ReplayButton';
import r from './replay.module.css';

/** Each refusal's words in the `replay` dictionary; the rest — the server off, a body it did not take, silence — one line. */
const SAY: Readonly<Partial<Record<ReplayError, string>>> = {
  busy: 'share.busy',
  spent: 'share.spent',
  missing: 'share.missing',
  long: 'share.long',
  unsigned: 'share.unsigned',
  signature: 'share.signature',
  stale: 'share.stale',
  declined: 'share.declined',
  silent: 'share.silent',
};

/**
 * The window that makes a trade's replay link: the trade, two switches — the dollars and the wallet, both off —
 * and «Sign and create link». The account's own wallet signs that the trade is the person's (words only — `sign.ts`):
 * the wallet that has the account open on this page, or the one of the browser's wallets the person picks, asked for
 * its accounts first. RXN's server checks the signature, reads the trade from Hyperliquid itself and answers the link;
 * then the card X and Telegram will show, «Post on X», Telegram, «Copy link» and «Open». The switches say what the page
 * will show, so once the link is made they stand as it was made with.
 */
export default function ReplayDialog({ owner, target, onClose }: { owner: ReplayOwner; target: ReplayTarget; onClose: () => void }) {
  const t = useT('replay');
  const locale = useLocale();
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [usd, setUsd] = useState(false);
  const [wallet, setWallet] = useState(false);
  const [step, setStep] = useState<'idle' | 'choose' | 'signing' | 'reading'>('idle');
  const [made, setMade] = useState<MadeReplay | null>(null);
  const [error, setError] = useState<ReplayError | null>(null);
  const [copied, setCopied] = useState(false);
  const making = step === 'signing' || step === 'reading';

  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const symbol = symbolOf(target.coin);
  const when = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(target.closedAt));

  /** The wallet that signs: the one that has the account open here; else the browser's one, or the one picked. */
  const sign = async (picked: ReplayOwner['wallets'][number] | null) => {
    if (making || made) return;
    setError(null);
    const known = owner.wallet;
    const other = picked ?? (owner.wallets.length === 1 ? owner.wallets[0]! : null);
    if (!known && !other) {
      if (owner.wallets.length > 1) return setStep('choose');
      setStep('idle');
      return setError('nowallet');
    }
    const signer: Signer = (known ?? other)!.provider;
    setStep('signing');
    if (!known) {
      // A wallet of this browser that did not open this account here: it must hold it.
      const held = await walletHolds(signer, owner.address);
      if (held !== 'yes') {
        setStep('idle');
        return setError(held === 'no' ? 'nowallet' : held);
      }
    }
    const got = await makeReplay(signer, { address: owner.address, coin: target.coin, side: target.side, openedAt: target.openedAt, closedAt: target.closedAt, show: { address: wallet, usd } }, location.host, Date.now(), () => setStep('reading'));
    setStep('idle');
    if (got.ok) setMade(got.made);
    else setError(got.error);
  };

  const result = made ? (made.usd !== null ? `${usdWord(made.usd, '-')} (${pctWord(made.pct, '-')})` : pctWord(made.pct, '-')) : '';
  const words = made ? t('share.post', { ticker: `$${symbol.replace(/[^A-Za-z0-9]/g, '')}`, side: target.side, pct: result }) : '';
  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_600);
    } catch {
      /* no clipboard here: the link stands written below, to select by hand */
    }
  };
  const errorWord = error === 'nowallet' ? t('share.nowallet', { address: shortAddress(owner.address) }) : error ? t((SAY[error] ?? 'share.failed') as 'share.failed') : '';

  const toggle = (on: boolean, set: (v: boolean) => void, word: string, hint: string, id: string) => (
    <button type="button" role="switch" aria-checked={on} className={r.switch} disabled={making || made !== null} onClick={() => set(!on)} aria-describedby={`${titleId}-${id}`} data-testid={`replay-${id}`}>
      <span className={r.knob} aria-hidden="true" />
      <span className={r.switchWord}>{word}</span>
      <span id={`${titleId}-${id}`} className={r.switchHint}>
        {hint}
      </span>
    </button>
  );

  return (
    <dialog ref={box} className={`${s.dialog} ${s.wide}`} aria-labelledby={titleId} onClose={onClose} data-testid="replay-dialog">
      <div className={s.body}>
        <div className={s.head}>
          <h2 id={titleId} className={s.title}>
            {t('share.title')}
          </h2>
          <button type="button" className={s.x} aria-label={t('share.close')} onClick={() => box.current?.close()}>
            ×
          </button>
        </div>
        <p className={r.lead}>{t('share.lead')}</p>
        <div className={r.trade}>
          <span className={r.tradeName}>{t('page.name', { symbol, side: target.side })}</span>
          <span className={r.tradeWhen}>{when}</span>
        </div>
        <div className={r.switches}>
          {toggle(usd, setUsd, t('share.usd'), t('share.usdHint'), 'usd')}
          {toggle(wallet, setWallet, t('share.address'), t('share.addressHint'), 'wallet')}
        </div>
        {made ? (
          <>
            <p className={r.ready} role="status">
              {t('share.ready')}
            </p>
            {/* The card X and Telegram will show under the link, drawn by RXN's server from the replay. */}
            <img className={r.card} src={cardPathOf(made.id)} width={600} height={315} alt="" />
            <div className={r.actions}>
              <a className={s.post} href={intentUrl(words, made.link)} target="_blank" rel="noopener noreferrer">
                {t('share.x')}
              </a>
              <a className={s.quietLink} href={`https://t.me/share/url?url=${encodeURIComponent(made.link)}&text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer">
                {t('share.telegram')}
              </a>
              <button type="button" className={s.quiet} onClick={copy}>
                {copied ? t('share.copied') : t('share.copy')}
              </button>
            </div>
            <div className={s.link}>
              <span className={s.linkWord}>{made.link.replace(/^https?:\/\//, '')}</span>
              <a className={s.linkAct} href={made.link} target="_blank" rel="noopener noreferrer" data-testid="replay-open">
                {t('share.open')}
              </a>
            </div>
          </>
        ) : step === 'choose' ? (
          <div className={r.wallets}>
            {owner.wallets.map((w) => (
              <button key={w.info.id} type="button" className={s.post} onClick={() => void sign(w)} data-testid="replay-wallet">
                {w.info.icon ? <img src={w.info.icon} alt="" width={18} height={18} /> : null}
                {t('share.with', { name: w.info.name })}
              </button>
            ))}
          </div>
        ) : (
          <>
            <button type="button" className={s.post} aria-disabled={making} onClick={() => void sign(null)} data-testid="replay-make">
              {step === 'signing' ? t('share.signing') : step === 'reading' ? t('share.making') : t('share.make')}
            </button>
            <p className={r.signs}>{t('share.signs')}</p>
          </>
        )}
        <p className={s.note} role="status">
          {errorWord}
        </p>
      </div>
    </dialog>
  );
}
