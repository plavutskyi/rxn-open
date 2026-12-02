'use client';

import { useEffect, useState } from 'react';
import { useHref, useLocale } from '@/i18n/client';
import { DEPOSIT_HREF } from '@/lib/bar/groups';
import { askConnect } from '@/lib/connect';
import { signCompetition, type JoinError } from '@/lib/competitions/client';
import { lookPlace, type CupError } from '@/lib/cup/client';
import type { JoinWords } from '@/lib/cup/page';
import type { PlaceView } from '@/lib/cup/view';
import { TERMINAL } from '@/lib/places';
import { Connect } from '../account/Connect';
import { useAccount } from '../account/useAccount';
import { CupSignerDoor } from '../trading/door';
import s from '../account/page.module.css';
import k from '../competitions/community.module.css';
import c from './cup.module.css';
import { useTerminalSigner } from './signer';

const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * The one action of a team's page, by where the person stands: connect (on a phone, the terminal's own wallet
 * window — WalletConnect and the rest, not two links) → deposit, when the account on Hyperliquid is empty, instead of a
 * refusal → join with one signature, which joins the team and credits its captain's link at once → in: trade, and the
 * person's own place and gates. Every word and figure is the server's (`lib/cup/page.ts`, `/api/cup`).
 */

type Busy = 'join' | 'leave' | null;

/** A wallet to add, or the wallet app's own browser on a phone: in a build with no trading code to pair one. */
function NoWallet({ code, words }: { code: string; words: JoinWords }) {
  const [phone, setPhone] = useState<boolean | null>(null);
  useEffect(() => setPhone(window.matchMedia('(pointer: coarse)').matches), []);
  const here = `rxn.gg/c/${code}`;
  if (phone === null) return null;
  return (
    <div className={k.apps}>
      {phone ? (
        <>
          <a className={s.go} href={`https://metamask.app.link/dapp/${here}`}>
            MetaMask
          </a>
          <a className={s.ghost} href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`https://${here}`)}`}>
            Coinbase Wallet
          </a>
        </>
      ) : (
        <a className={s.go} href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
          MetaMask ↗
        </a>
      )}
      <p className={k.fine}>{words.noWallet}</p>
    </div>
  );
}

/** A person's place: their own row and gates when in, or where their open history would put them. */
export function PlaceCard({ place, loading }: { place: PlaceView | null; loading: string | null }) {
  if (!place) return loading ? <p className={c.placeLine} style={{ color: 'var(--text-faint)' }}>{loading}</p> : null;
  return (
    <div className={c.place}>
      <p className={c.placeTitle}>{place.title}</p>
      {place.lines.map((line) => (
        <p key={line} className={c.placeLine}>
          {line}
        </p>
      ))}
      {place.checks.length > 0 && (
        <ul className={c.checks}>
          {place.checks.map((g) => (
            <li key={g.label} className={c[g.state]}>
              {g.label}
            </li>
          ))}
        </ul>
      )}
      {place.fine && <p className={k.fine}>{place.fine}</p>}
    </div>
  );
}

export function CupJoin({ code, words, block, members }: { code: string; words: JoinWords; block: 'closed' | 'over' | 'held' | null; members: readonly string[] }) {
  const href = useHref();
  const locale = useLocale();
  const account = useAccount();
  const whose = account.whose;
  const terminal = useTerminalSigner();
  const address = whose?.address.toLowerCase() ?? null;
  const signer = whose?.how === 'wallet' && whose.wallet ? whose.wallet.provider : terminal.provider && address && terminal.address === address ? terminal.provider : null;
  const short = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : null;
  const listed = short !== null && members.includes(short);
  const [place, setPlace] = useState<PlaceView | null>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<JoinError | CupError | null>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    setError(null);
    setEmpty(false);
    setPlace(null);
    if (!address) return;
    let gone = false;
    setLooking(true);
    void lookPlace(address, locale).then((got) => {
      if (gone) return;
      setLooking(false);
      if (got.ok) {
        setPlace(got.place);
        setEmpty(!got.place.joined && got.place.empty);
      }
    });
    return () => {
      gone = true;
    };
  }, [address, locale]);

  const act = async (kind: 'join' | 'leave') => {
    if (!signer || !address) return;
    setBusy(kind);
    setError(null);
    const sent = await signCompetition(signer, kind, code, address);
    setBusy(null);
    if (!sent.ok) {
      // An empty account is not a dead end: the card turns to the deposit.
      if (sent.error === 'empty') return setEmpty(true);
      return setError(sent.error);
    }
    location.reload();
  };

  const connect = TRADES ? (
    <Connect account={account} lookup={false} onConnect={askConnect} words={{ title: words.connectTitle, line: words.connectLine, with: (name) => words.connectWith.replace('{name}', name), terminal: words.openTerminal, or: '', lookUp: '', notAddress: '', fine: words.fine }} />
  ) : (
    <Connect account={account} lookup={false} noWallet={<NoWallet code={code} words={words} />} words={{ title: words.connectTitle, line: words.connectLine, with: (name) => words.connectWith.replace('{name}', name), terminal: words.openTerminal, or: '', lookUp: '', notAddress: '', fine: words.fine }} />
  );
  const placeCard = <PlaceCard place={place} loading={looking ? words.placeLoading : null} />;
  const elsewhere = place?.joined && place.team !== code ? place : null;
  const joined = listed || (place?.joined && place.team === code);

  let card;
  if (!account.ready) card = <div className={s.wait} style={{ height: 120, margin: 0 }} />;
  // A cup that did not start has nothing to join or look up: the head says why.
  else if (!whose && block === 'held') card = <div className={k.center}><h2 className={k.h2}>{words.closed}</h2></div>;
  else if (!whose) card = connect;
  else if (joined)
    card = (
      <div className={k.center}>
        <h2 className={k.h2}>{words.joined}</h2>
        <p className={s.sub}>{block === 'over' ? words.over : words.joinedLine}</p>
        <div className={k.actions}>
          {block !== 'over' && (
            <a className={s.go} href={href(TERMINAL)} data-ref>
              {words.trade}
            </a>
          )}
          {signer && block !== 'over' && (
            <button type="button" className={s.ghost} disabled={busy !== null} onClick={() => void act('leave')}>
              {busy === 'leave' ? words.check : words.leave}
            </button>
          )}
        </div>
        {block !== 'over' && <p className={k.fine}>{words.leaveLine}</p>}
        {placeCard}
      </div>
    );
  else if (elsewhere)
    card = (
      <div className={k.center}>
        <h2 className={k.h2}>{words.otherTeam.replace('{team}', elsewhere.teamName ?? '')}</h2>
        <div className={k.actions}>
          <a className={s.go} href={href(`/c/${elsewhere.team}`)}>
            {elsewhere.teamName}
          </a>
        </div>
        {placeCard}
      </div>
    );
  else if (block)
    card = (
      <div className={k.center}>
        <h2 className={k.h2}>{block === 'over' ? words.over : words.closed}</h2>
        {placeCard}
      </div>
    );
  else if (empty)
    card = (
      <div className={k.center}>
        <h2 className={k.h2}>{words.depositTitle}</h2>
        <p className={s.sub}>{words.depositLine}</p>
        <a className={`${s.go} ${k.join}`} href={href(DEPOSIT_HREF)} data-ref>
          {words.deposit}
        </a>
        {placeCard}
      </div>
    );
  else
    card = (
      <div className={k.center}>
        <h2 className={k.h2}>{words.title}</h2>
        <p className={s.sub}>{words.line}</p>
        {signer ? (
          <button type="button" className={`${s.go} ${k.join}`} disabled={busy !== null} onClick={() => void act('join')}>
            {busy === 'join' ? words.check : words.go}
          </button>
        ) : (
          <button type="button" className={`${s.go} ${k.join}`} onClick={() => (TRADES ? askConnect() : account.wallets[0] && void account.connect(account.wallets[0]))}>
            {words.connect}
          </button>
        )}
        <p className={k.fine}>{words.final}</p>
        {words.captainLine && <p className={k.fine}>{words.captainLine}</p>}
        {placeCard}
      </div>
    );

  return (
    <section className={`${s.card} ${c.joinCard}`} aria-label={words.title}>
      {CupSignerDoor && <CupSignerDoor />}
      {card}
      {error && (
        <p className={s.wrong} role="alert" style={{ textAlign: 'center' }}>
          {words.errors[error] ?? words.errors.noAnswer}
        </p>
      )}
    </section>
  );
}
