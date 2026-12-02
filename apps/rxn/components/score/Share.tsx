'use client';

import { useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { codeOf } from '@/lib/partners/code';
import { linkFor, siteSnippet, tgShare, xIntent, type Channel } from '@/lib/score/share';
import a from '../account/page.module.css';
import s from './score.module.css';

/**
 * The trader score's share window: the card, and where to take it — X, Telegram, a link for a message, a
 * snippet for a site. A partner code goes with Telegram, messages and sites, never with X: a post with a referral code
 * on X is a paid partnership. Where the place allows it (`codeOnX`: not the EU, not Australia, the place known), the
 * person may add the code on X too, and the window says to turn on X's Paid partnership label. RXN posts nothing: each
 * button opens the channel's own window, or copies. The code is typed each time and kept nowhere, not even in this browser.
 */
export function Share({ url, card, text, codeOnX }: { url: string; card: string; text: string; codeOnX: boolean }) {
  const t = useT('score');
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState('');
  const [onX, setOnX] = useState(false);
  const [copied, setCopied] = useState<Channel | null>(null);
  const valid = codeOf(code);
  const bad = code.trim() !== '' && !valid;
  const link = (channel: Channel) => linkFor(url, channel, valid, codeOnX && onX);
  const copy = async (channel: Channel, words: string) => {
    try {
      await navigator.clipboard.writeText(words);
      setCopied(channel);
      setTimeout(() => setCopied(null), 1_600);
    } catch {
      /* No clipboard: the link stays on the page to copy by hand. */
    }
  };
  return (
    <>
      <button type="button" className={a.go} onClick={() => dialog.current?.showModal()}>
        {t('share.open')}
      </button>
      <dialog ref={dialog} className={s.dialog} aria-labelledby="score-share-title">
        <div className={s.dialogIn}>
          <div className={s.dialogHead}>
            <h2 id="score-share-title" className={s.dialogTitle}>
              {t('share.title')}
            </h2>
            <button type="button" className={s.close} aria-label={t('share.close')} onClick={() => dialog.current?.close()}>
              ×
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- the card is drawn on request by its own route */}
          <img className={s.preview} src={card} alt="" width={1200} height={630} loading="lazy" />
          <div className={s.channels}>
            <a className={a.ghost} href={xIntent(text, link('x'))} target="_blank" rel="noopener noreferrer">
              {t('share.x')}
            </a>
            <a className={a.ghost} href={tgShare(text, link('tg'))} target="_blank" rel="noopener noreferrer">
              {t('share.tg')}
            </a>
            <button type="button" className={a.ghost} onClick={() => copy('dm', link('dm'))}>
              {copied === 'dm' ? t('share.copied') : t('share.copy')}
            </button>
            <button type="button" className={a.ghost} onClick={() => copy('site', siteSnippet(link('site'), card, text))}>
              {copied === 'site' ? t('share.copied') : t('share.site')}
            </button>
          </div>
          <label className={a.label} htmlFor="score-code">
            {t('share.code')}
          </label>
          <input
            id="score-code"
            className={a.input}
            value={code}
            maxLength={20}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={bad || undefined}
            onChange={(e) => setCode(e.target.value)}
          />
          <p className={bad ? s.bad : s.quiet}>{bad ? t('share.codeBad') : t('share.codeHint')}</p>
          {codeOnX && valid ? (
            <>
              <label className={s.check}>
                <input type="checkbox" checked={onX} onChange={(e) => setOnX(e.target.checked)} />
                {t('share.codeOnX')}
              </label>
              {onX ? <p className={s.paid}>{t('share.paid')}</p> : null}
            </>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
