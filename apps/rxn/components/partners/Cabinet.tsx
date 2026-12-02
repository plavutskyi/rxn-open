'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { codeOf } from '@/lib/partners/code';
import { readPartners, signAndSend, type PartnerView, type Sent } from '@/lib/partners/client';
import { forgetMine, rememberMine } from '@/lib/partners/mine';
import { PARTNER } from '@/lib/partners/rules';
import { useFormat, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import type { T } from '@/i18n/t';
import { Connect } from '../account/Connect';
import { ConnectWallet } from '../ConnectWallet';
import { Board, usd } from './Board';
import { PartnerDesk } from './PartnerDesk';
import { PayClaim } from './PayClaim';
import { ShareLinks } from './ShareLinks';
import { useAccount, type Whose } from '../account/useAccount';
import { Widgets, type WidgetWords } from './Widgets';
import s from '../account/page.module.css';
import r from './referrals.module.css';

/** A refusal in the page's words where the page knows why; else the server's own. */
const errorOf = (t: T<'referrals'>, sent: Extract<Sent, { ok: false }>) => (sent.code ? t(sent.code) : sent.error);

/**
 * The person's referrals — the figures first, then the link: connect the wallet that holds it; sign in
 * to see it (a partner's figures are theirs alone) or pick its word and sign for it; then the link and the code, each
 * copied in one tap, «Share on X», and the payouts. Nothing here moves money: the wallet signs words, never a transaction.
 *
 * Whose account: the page's account hook (`../account/useAccount.ts` — the discovery half of `lib/wallet`); a signature
 * needs that wallet itself, so an account the terminal only remembered asks for its wallet here.
 */

type Signing = Readonly<{ address: string; wallet: NonNullable<Whose['wallet']> }>;

const count = (f: Format, n: number) => f.number(n);
const dayOf = (f: Format, day: string | number) => f.date(typeof day === 'number' ? day : `${day}T00:00:00Z`, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const TX = /^0x[0-9a-f]{64}$/i;

function Copy({ text, label, children }: { text: string; label: string; children?: ReactNode }) {
  const t = useT('referrals');
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.ghost}
      aria-label={label}
      onClick={() => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1_600);
          })
          .catch(() => {});
      }}
    >
      {done ? t('copied') : (children ?? t('copy'))}
    </button>
  );
}

/** The programme's terms over the page, before a partner signs in; after, the board's own figures. */
function Tiles({ months }: { months: number }) {
  const t = useT('referrals');
  const f = useFormat();
  const items: readonly (readonly [string, string])[] = [
    [f.percent(PARTNER.shareBps / 10_000), t('termShare')],
    [t('termMonths', { months }), t('termMonthsLine')],
    [t('termMondays'), t('termMondaysLine', { min: usd(f, PARTNER.payoutMinMicro) })],
  ];
  return (
    <dl className={`${r.tiles} ${r.terms}`}>
      {items.map(([figure, what]) => (
        <div key={what} className={`${s.card} ${r.tile}`}>
          <dt>{what}</dt>
          <dd>{figure}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A browser with no wallet of its own. On a phone a signature needs the wallet app, so the page opens in its own browser
 * (MetaMask's and Coinbase Wallet's links). On a computer: a wallet to add to the browser, a tap away.
 */
function WalletApps() {
  const t = useT('referrals');
  const [phone, setPhone] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => setPhone(window.matchMedia('(pointer: coarse)').matches), []);
  const here = 'rxn.gg/referrals';
  if (phone === null) return null;
  if (!open) return <ConnectWallet onClick={() => setOpen(true)} />;
  return (
    <div className={r.apps}>
      {phone ? (
        <>
          <a className={s.ghost} href={`https://metamask.app.link/dapp/${here}`}>
            MetaMask
          </a>
          <a className={s.ghost} href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`https://${here}`)}`}>
            Coinbase Wallet
          </a>
        </>
      ) : (
        <>
          <a className={s.ghost} href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
            MetaMask ↗
          </a>
          <a className={s.ghost} href="https://rabby.io/" target="_blank" rel="noopener noreferrer">
            Rabby ↗
          </a>
        </>
      )}
      <p className={r.fine} style={{ flexBasis: '100%' }}>
        {phone ? t('otherApp') : t('addWallet')}
      </p>
    </div>
  );
}

function Linked({ view }: { view: PartnerView }) {
  const t = useT('referrals');
  const f = useFormat();
  const partner = view.partner!;
  return (
    <>
      <div className={r.head}>
        <h2 className={r.h2}>{t('link')}</h2>
        <span className={s.tag}>{`${partner.shareBps / 100}%`}</span>
      </div>
      {partner.revoked && <p className={s.wrong}>{t('revoked')}</p>}
      <div className={r.linkRow}>
        <span className={r.link}>{partner.link.replace(/^https:\/\//, '')}</span>
        <Copy text={partner.link} label={t('copyLink')} />
      </div>
      <div className={r.codeRow}>
        <span className={s.dim}>{t('code')}</span>
        <b>{partner.code}</b>
        <Copy text={partner.code} label={t('copyCode')} />
      </div>
      <ShareLinks link={partner.link} />
      <details className={r.more}>
        <summary>
          <span className={s.i} aria-hidden="true">
            i
          </span>
          {t('details')}
        </summary>
        <p>{view.stats ? `${t('through', { day: dayOf(f, view.stats.through) })} · ${t('activeOf', { n: count(f, view.stats.traders), count: view.stats.traders })} · ${t('clicks', { n: count(f, view.counts?.clicks ?? 0) })}` : t('noStatement')}</p>
      </details>
    </>
  );
}

function Payouts({ view, address, onView }: { view: PartnerView; address: string; onView: (view: PartnerView) => void }) {
  const t = useT('referrals');
  const f = useFormat();
  const list = view.payouts ?? [];
  const owed = view.stats && !view.partner?.revoked ? view.stats.owedMicro : 0;
  return (
    <section className={`${s.card} ${r.payouts}`}>
      <div className={r.head}>
        <h2 className={r.h2}>{t('payouts')}</h2>
      </div>
      {owed >= PARTNER.payoutMinMicro && (
        <div className={r.next}>
          <span>{t('nextPayout')}</span>
          <b>{usd(f, owed)}</b>
        </div>
      )}
      <PayClaim view={view} address={address} onAsked={(asked) => onView({ ...view, asked })} />
      {list.length ? (
        <ol className={r.list}>
          {list.map((p) => (
            <li key={p.tx}>
              <span>{dayOf(f, p.at)}</span>
              <b>{usd(f, p.micro)}</b>
              {TX.test(p.tx) ? (
                <a className={s.dim} href={`https://app.hyperliquid.xyz/explorer/tx/${p.tx}`} target="_blank" rel="noopener noreferrer">
                  {t('paidOn')} ↗
                </a>
              ) : (
                <span className={s.dim}>{t('paidOn')}</span>
              )}
            </li>
          ))}
        </ol>
      ) : owed < PARTNER.payoutMinMicro ? (
        <p className={r.fine}>{t('noPayouts', { min: usd(f, PARTNER.payoutMinMicro) })}</p>
      ) : null}
    </section>
  );
}

function Claim({ who, onClaimed }: { who: Signing; onClaimed: (view: PartnerView) => void }) {
  const t = useT('referrals');
  const p = useT('partners');
  const [word, setWord] = useState('');
  const [free, setFree] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = codeOf(word);

  useEffect(() => {
    setFree(null);
    if (!code) return;
    let live = true;
    const timer = setTimeout(() => {
      void readPartners(`?code=${code}`)
        .then((v) => live && setFree(v.free === true))
        .catch(() => {});
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [code]);

  const hint = !word ? t('claimHint') : !code ? t('claimBad') : free === false ? t('taken') : free ? t('free') : ' ';
  const claim = async () => {
    if (!code) return;
    setBusy(true);
    setError(null);
    const result = await signAndSend(who.wallet.provider, 'claim', code, who.address);
    setBusy(false);
    if (result.ok && result.view) onClaimed(result.view);
    else if (result.ok) setError(t('noAnswer'));
    else setError(errorOf(t, result));
  };

  return (
    <>
      <div className={r.head}>
        <h2 className={r.h2}>{t('claimTitle')}</h2>
        <span className={s.chip}>{`${who.address.slice(0, 6)}…${who.address.slice(-4)}`}</span>
      </div>
      <form
        className={r.claim}
        onSubmit={(e) => {
          e.preventDefault();
          void claim();
        }}
      >
        <label className={r.field}>
          <span className={r.prefix}>rxn.gg/r/</span>
          <input value={word} onChange={(e) => setWord(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20))} placeholder={p('card.exampleWord')} autoComplete="off" spellCheck={false} aria-label={t('wordLabel')} />
        </label>
        <button type="submit" className={s.go} disabled={!code || free === false || busy}>
          {busy ? t('checkWallet') : t('claim')}
        </button>
      </form>
      <p className={free === false || (word && !code) ? s.wrong : r.fine}>{hint}</p>
      {error && <p className={s.wrong}>{error}</p>}
      <p className={r.fine}>
        {t('fine')} {t('payoutsTo')}
      </p>
    </>
  );
}

function SignIn({ who, onView }: { who: Signing; onView: (view: PartnerView) => void }) {
  const t = useT('referrals');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    const result = await signAndSend(who.wallet.provider, 'view', '', who.address);
    setBusy(false);
    if (result.ok && result.view) onView(result.view);
    else setError(result.ok ? t('noAnswer') : errorOf(t, result));
  };
  return (
    <div className={r.center}>
      <h2 className={r.h2}>{t('signTitle')}</h2>
      <p className={s.sub}>{t('signLine')}</p>
      <button type="button" className={s.go} disabled={busy} onClick={() => void go()}>
        {busy ? t('checkWallet') : t('signIn')}
      </button>
      {error && <p className={s.wrong}>{error}</p>}
      <p className={r.fine}>{t('fine')}</p>
    </div>
  );
}

export function Cabinet({ open, months = PARTNER.months, widgets = null }: { open: boolean; months?: number; widgets?: Readonly<{ words: WidgetWords; arena: boolean }> | null }) {
  const t = useT('referrals');
  const p = useT('partners');
  const account = useAccount();
  const whose = account.whose;
  const who: Signing | null = whose?.how === 'wallet' && whose.wallet ? { address: whose.address, wallet: whose.wallet } : null;
  const [view, setView] = useState<PartnerView | null>(null);

  // Another account is another partner: its page needs its own signature.
  useEffect(() => setView(null), [who?.address]);
  // The link, once shown, is kept for this wallet: the terminal's menu offers to copy it — and dropped once the
  // server says the wallet has none, or RXN took it back.
  const link = view?.partner && !view.partner.revoked ? view.partner.link : null;
  useEffect(() => {
    if (!who || !view) return;
    if (link) rememberMine(who.address, link);
    else forgetMine(who.address);
  }, [who, view, link]);

  if (!open) {
    return (
      <>
        <Tiles months={months} />
        <section className={`${s.card} ${r.card}`}>
          <div className={r.center}>
            <h2 className={r.h2}>{t('closedTitle')}</h2>
            <p className={s.sub}>{t('closedLine')}</p>
            <p className={r.example}>
              rxn.gg/r/<em>{p('card.exampleWord')}</em>
            </p>
          </div>
        </section>
      </>
    );
  }

  const card = (
    <div className={view?.partner ? r.two : undefined}>
      <section className={`${s.card} ${r.card}`} aria-label={t('link')}>
        {!account.ready ? (
          <div className={s.wait} style={{ height: 180, margin: 0 }} />
        ) : !who ? (
          <Connect
            account={account}
            lookup={false}
            noWallet={<WalletApps />}
            words={{ title: t('connectTitle'), line: t('connectLine'), with: (name) => t('connectWith', { name }), terminal: t('connectTerminal'), or: '', lookUp: '', notAddress: '', fine: t('fine') }}
          />
        ) : !view ? (
          <SignIn who={who} onView={setView} />
        ) : view.partner ? (
          <Linked view={view} />
        ) : (
          <Claim who={who} onClaimed={setView} />
        )}
      </section>
      {view?.partner && who && <Payouts view={view} address={who.address} onView={setView} />}
    </div>
  );
  // Signed in with a link where the desk is on: its three figures and the link first, the rest a row each — the board
  // and the widgets' builder among them.
  if (view?.partner && view.desk !== undefined && who)
    return <PartnerDesk view={view} who={{ address: who.address, provider: who.wallet.provider }} onView={setView} widgets={widgets && !view.partner.revoked ? <Widgets code={view.partner.code} words={widgets.words} arena={widgets.arena} /> : null} />;
  // Signed in with a link: the board — the period's figures over the link, then the chart, the referrals, the
  // sources — and, where the build has them, the builder of the partner's widgets, each carrying their code.
  if (view?.partner)
    return (
      <>
        <Board view={view}>{card}</Board>
        {widgets && !view.partner.revoked && <Widgets code={view.partner.code} words={widgets.words} arena={widgets.arena} />}
      </>
    );
  return (
    <>
      <Tiles months={months} />
      {card}
    </>
  );
}
