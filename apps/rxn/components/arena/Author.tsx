'use client';

import { useEffect, useState } from 'react';
import { useHref } from '@/i18n/client';
import { botPath } from '@/lib/follow/bot-path';
import { CONSENT_HOST, doorWords } from '@/lib/follow/consent';
import { Connect, useWallet } from '../agents/Wallet';
import { useArena } from './words';
import s from './arena.module.css';

const hexOf = (text: string): string => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** What the server hands the author's own address: where the page stands and the words of what they can do there. */
type Offer = Readonly<{ status: 'public' | 'pending' | 'withdrawn'; act: 'publish' | 'withdraw'; signedAt: string; words: string }>;

const ROUTE = '/api/follow/bots/author';
/** How long after a word is kept every page shows it: the pages keep an author's word five seconds (`WORD_KEEP_MS`). */
const WORD_SHOWS_MS = 6_000;

async function post(body: unknown): Promise<Readonly<{ ok: boolean; body: Record<string, unknown> | null }>> {
  const res = await fetch(ROUTE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const json = res ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
  return { ok: Boolean(res?.ok), body: json };
}

/**
 * The author's say over their bot's page, by its id alone — on its public page «Take this page down», on the author's
 * own door (`/bots/<id>/author`) whatever it stands at. The page hands the browser nothing of the listing: once a
 * wallet is connected, it first signs words that hold only the page's id, itself and the moment (`doorWords`) — then
 * the server hands the wallet that runs the bot, and no other, the words to sign (`lib/follow/consent.ts`): publish the
 * page, or take it down. Any other wallet, and any id not listed, hears the same «not the author». Signed, the words go
 * back to the server, which writes them again and keeps them only if they recover the author; then the page is read
 * again.
 */
export function AuthorDoor({ id, folded = true }: { id: string; folded?: boolean }) {
  const t = useArena();
  const href = useHref();
  const [connected, setConnected] = useWallet();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  /* The word kept: nothing more to sign here — the page opens once it shows it. */
  const [done, setDone] = useState(false);
  const address = connected?.address.toLowerCase() ?? null;

  /* Another wallet: what the last one was shown is gone. */
  useEffect(() => {
    setOffer(null);
    setRefused(null);
    setSaid(null);
  }, [address, id]);

  const personalSign = async (words: string): Promise<unknown> => (connected ? connected.wallet.provider.request({ method: 'personal_sign', params: [hexOf(words), connected.address] }) : null);

  /* The wallet shows it is itself; only the author's is then shown what to sign. */
  const prove = async () => {
    if (!connected || !address) return;
    setBusy(true);
    setSaid(null);
    setRefused(null);
    const signedAt = new Date().toISOString();
    let signature: unknown;
    try {
      signature = await personalSign(doorWords(CONSENT_HOST, id, address, signedAt));
    } catch {
      setBusy(false);
      return setSaid(t('authorFailed', { error: 'declined' }));
    }
    const { ok, body } = await post({ id, act: 'words', address, signedAt, signature });
    setBusy(false);
    const o = body as Offer | null;
    if (ok && o && typeof o.words === 'string' && typeof o.signedAt === 'string' && (o.act === 'publish' || o.act === 'withdraw')) setOffer(o);
    else setRefused(typeof body?.error === 'string' ? body.error : 'other');
  };

  const sign = async () => {
    if (!connected || !offer) return;
    setBusy(true);
    setSaid(null);
    let signature: unknown;
    try {
      signature = await personalSign(offer.words);
    } catch {
      setBusy(false);
      return setSaid(t('authorFailed', { error: 'declined' }));
    }
    const { ok, body } = await post({ id, act: offer.act, signedAt: offer.signedAt, signature });
    setBusy(false);
    if (!ok || typeof body?.status !== 'string') return setSaid(t('authorFailed', { error: typeof body?.error === 'string' ? body.error : 'other' }));
    setSaid(t('authorDone', { status: body.status }));
    /* Published: its page; taken down: the page is gone — the author's door stays. Once the pages read the word again:
       they keep an author's word a few seconds for everyone, so a page opened at once would still show the one before. */
    setDone(true);
    window.setTimeout(() => (body.status === 'public' ? location.assign(href(botPath(id))) : location.reload()), WORD_SHOWS_MS);
  };

  const inside = (
    <div className={s.foldBody}>
      {offer ? <p>{offer.act === 'publish' ? t('authorPublishAbout') : t('authorDownAbout')}</p> : <p>{t('doorAbout')}</p>}
      {connected === null ? (
        <Connect onConnected={setConnected} quiet />
      ) : done ? null : offer ? (
        <button type="button" className={offer.act === 'publish' ? s.go : s.stopBtn} disabled={busy} onClick={() => void sign()} data-author-sign={offer.act}>
          {busy ? t('authorSigning') : offer.act === 'publish' ? t('authorPublish') : t('authorDown')}
        </button>
      ) : refused ? (
        <p className={s.said} data-author-refused={refused}>
          {refused === 'not-author' ? t('authorWrong') : t('authorFailed', { error: refused })}
        </p>
      ) : (
        <button type="button" className={s.go} disabled={busy} onClick={() => void prove()} data-author-prove="">
          {busy ? t('authorSigning') : t('doorProve')}
        </button>
      )}
      {said && <p className={s.said}>{said}</p>}
    </div>
  );

  return folded ? (
    <details className={s.fold} data-author-door="">
      <summary>{t('authorTitle')}</summary>
      {inside}
    </details>
  ) : (
    <section className={`${s.fold} ${s.door}`} data-author-door="" aria-label={t('authorTitle')}>
      {inside}
    </section>
  );
}

export default AuthorDoor;
