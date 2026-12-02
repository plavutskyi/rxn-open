'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { inAndroidApp, walletBrowserUrl } from '@/lib/app-shell';
import { figure } from '@/lib/bar/display';
import { loadPartner } from '@/lib/partners/keep';
import { useDeposit, useWithdraw } from '@/lib/deposit/store';
import { HL, RISK } from '@/lib/network';
import { agentReady } from '@/lib/trading/key';
import { telegramConnectUrl } from '@/lib/trading/link';
import { accessOf, keyEndsAt, useTrading } from '@/lib/trading/store';
import { browsersRowOf, noWalletOf } from '@/lib/wallet/browser';
import { shortAddress } from '@/lib/wallet/providers';
import { useWallet } from '@/lib/wallet/store';
import { WALLET_CONNECT } from '@/lib/wc';
import { WalletBrowsers } from './WalletBrowsers';
import { DepositAsk, useDevice, WalletConnectChoice, WalletProblemText } from './WalletConnect';
import { rich } from '@/i18n/rich';
import type { TradeT } from '@/lib/trading/words';
import { useAccountValue, useTradeT } from './hooks';
import { useT } from '@/i18n/client';
import { usePractice } from '@/lib/practice/store';
import { enterPractice } from '../practice/PracticeFrame';
import c from './connect.module.css';


/** «Export key» for an account opened with a Solana wallet: only in a build that names `RXN_SEEKER_CONNECT`. */
const SeekerExport = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' ? dynamic(() => import('./seeker/ExportRow'), { ssr: false }) : null;

/** «Continue with email», the wallets' window's first rows: only in a build that names `RXN_PRIVY`. */
const EmailRows = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on' ? dynamic(() => import('./privy/Rows'), { ssr: false }) : null;

/** «Export key» for an account opened with an email: only in a build that names `RXN_PRIVY`. */
const KeyRow = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on' ? dynamic(() => import('./privy/KeyRow'), { ssr: false }) : null;

/** The account's risk: its own chunk, fetched only where the build names `RXN_RISK`. */
const RiskMark = dynamic(() => import('./RiskMark').then((m) => m.RiskMark), { ssr: false });

/** Dollars as the account shows them: `$1,234.56`. */
export function usd(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  // The sign is the shown figure's own: «$0.00», never «−$0.00».
  const shown = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return figure(`${value < 0 && Number(shown.replace(/,/g, '')) !== 0 ? '−' : ''}$${shown}`);
}

/** What is left of a key: «6 d 23 h», «23 h», «45 min». */
export function timeLeft(t: TradeT, until: number, now: number = Date.now()): string {
  const minutes = Math.max(0, Math.floor((until - now) / 60_000));
  const days = Math.floor(minutes / 1_440);
  const hours = Math.floor((minutes % 1_440) / 60);
  if (days > 0) return hours > 0 ? t('account.left.daysHours', { d: String(days), h: String(hours) }) : t('account.left.days', { d: String(days) });
  if (hours > 0) return t('account.left.hours', { h: String(hours) });
  return t('account.left.minutes', { m: String(Math.max(1, minutes)) });
}

/** Where the person stands and when the key ends — read again each minute, so «23 h left» and a key's end keep time. */
export function useAccess() {
  const owner = useTrading((st) => st.owner);
  const config = useTrading((st) => st.config);
  const listed = useTrading((st) => st.listed);
  const profile = useTrading((st) => st.profile);
  const agent = useTrading((st) => st.agent);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  // Whether the key here works is the key's and the account's list's alone — paused or not, the person sees it and can turn it off.
  const keyOn = profile ? agentReady(agent, profile.agents, now) : false;
  return { access: accessOf({ owner, config, listed, profile, agent }, now), ends: keyEndsAt({ profile, agent }), keyOn, now };
}

/** The network's name, short and always in sight once a wallet is connected. */
export const NETWORK_LABEL = HL.network === 'testnet' ? 'Testnet' : 'Mainnet';

/** The row's arrow on, and the arrow out of the site. */
const CHEVRON = (
  <svg className={c.chev} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3.5L10.5 8 6 12.5" />
  </svg>
);
const OUT = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <path d="M6 4h6v6M12 4l-7.5 7.5" />
  </svg>
);
/** A wallet with no mark of its own. */
const WALLET = (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <rect x="2.75" y="5.25" width="14.5" height="11" rx="2.25" />
    <path d="M13 9.25h4.25v3.5H13a1.75 1.75 0 0 1 0-3.5z" />
    <path d="M5 5.25l7.15-2.35a1.25 1.25 0 0 1 1.6 1.2v1.15" />
  </svg>
);

/** Where a desk with no wallet gets one: the two the person is likeliest to know, each on its maker's own page. */
const GET = [
  { name: 'Rabby', href: 'https://rabby.io', icon: null },
  { name: 'MetaMask', href: 'https://metamask.io/download/', icon: '/wallets/metamask.svg' },
] as const;

/**
 * Deposit with no wallet: one line where to get one — MetaMask for the EVM networks, Phantom for Solana and
 * EVM alike, each on its maker's own page — and Demo as a quiet line under it, never a second big button. `get` — the
 * line where to get a wallet; a desk with no WalletConnect has its own rows for that above (`GET`).
 */
function GetWalletLine({ onPicked, get }: { onPicked?: () => void; get: boolean }) {
  const w = useT('wallet');
  const practice = usePractice((st) => st.on);
  const out = (href: string) => (words: string) => (
    <a className={c.wcText} href={href} target="_blank" rel="noopener noreferrer">
      {words}
    </a>
  );
  return (
    <>
      {get && (
        <p className={c.noneLine} data-get-wallet="">
          {WALLET}
          <span>{rich(w('connect.noWallet'), { mm: out(GET[1].href), ph: out('https://phantom.com/download') })}</span>
        </p>
      )}
      {!practice && (
        <p className={c.demoQuiet}>
          {rich(w('connect.demoQuiet'), {
            demo: (words) => (
              <button
                type="button"
                className={c.wcText}
                onClick={() => {
                  onPicked?.();
                  enterPractice();
                }}
              >
                {words}
              </button>
            ),
          })}
        </p>
      )}
    </>
  );
}

/** Whether the list offers Demo: not in a page's sign-in, where Demo would sign nothing. */
const DemoOffered = createContext(true);

/**
 * No wallet yet: Demo on the same prices, no wallet needed — not offered to a person already in it. In the window Deposit
 * asked for (`DepositAsk`): where to get a wallet first, Demo a quiet line under it.
 */
function TryDemo({ onPicked }: { onPicked?: () => void }) {
  const w = useT('wallet');
  const deposit = useContext(DepositAsk);
  const offered = useContext(DemoOffered);
  const practice = usePractice((st) => st.on);
  if (practice) return null;
  if (!offered) return null;
  if (deposit) return <GetWalletLine onPicked={onPicked} get={WALLET_CONNECT} />;
  return (
    <>
      <p className={c.or}>{w('connect.or')}</p>
      <button
        type="button"
        className={c.demo}
        onClick={() => {
          onPicked?.();
          enterPractice();
        }}
      >
        {w('connect.demo')}
        <small>{w('connect.demoNote')}</small>
      </button>
    </>
  );
}

/**
 * The wallets of this browser, one big row each, and WalletConnect under them: the code at a desk, the wallet
 * apps on a phone — in RXN for Android too. The row asked shows its spinner while the wallet shows its own window; what
 * went wrong is a plate with «Try again». With no wallet here, a phone offers the wallet apps that open this page in their
 * own browser, where the wallet is (`WalletBrowsers.tsx`): alone in a build without WalletConnect, a second row under it
 * in a build with. A desk without WalletConnect offers where to get a wallet. With none, Demo is the way on — unless
 * `demo` is false: a page's sign-in, where Demo would sign nothing.
 */
export function WalletList({ onPicked, deposit = false, demo = true }: { onPicked?: () => void; deposit?: boolean; demo?: boolean }) {
  return (
    <DepositAsk.Provider value={deposit}>
      <DemoOffered.Provider value={demo}>
        <Wallets onPicked={onPicked} />
      </DemoOffered.Provider>
    </DepositAsk.Provider>
  );
}

/** The list itself; Deposit's ask (`DepositAsk`) is read by Demo's line and WalletConnect's row under it. */
function Wallets({ onPicked }: { onPicked?: () => void }) {
  const t = useTradeT();
  const w = useT('wallet');
  const wallets = useWallet((st) => st.wallets);
  const status = useWallet((st) => st.status);
  const error = useWallet((st) => st.error);
  // The wallet pressed last: its row lit while asked, and «Try again» asks it again.
  const [picked, setPicked] = useState<string | null>(null);
  // Read after the first draw: the server knows nothing of the tab, and the first draw must match its. The wallet's
  // browser opens on the page the person is on, the market with it, and the partner link they came with.
  const [app, setApp] = useState<string | null>(null);
  useEffect(() => {
    const partner = loadPartner();
    setApp(inAndroidApp() ? walletBrowserUrl(location.pathname + location.search, partner && !partner.dismissed ? partner.code : null) : null);
  }, []);
  const device = useDevice();
  const at = { walletConnect: WALLET_CONNECT, inApp: app !== null, wallets: wallets.length };
  const none = wallets.length === 0 ? noWalletOf(device, at) : null;
  const connecting = status === 'connecting';
  const pick = async (id: string) => {
    setPicked(id);
    await useWallet.getState().connect(id);
    if (useWallet.getState().status === 'connected') onPicked?.();
  };
  return (
    <div className={c.list}>
      {EmailRows && <EmailRows onPicked={onPicked} />}
      {none === 'walletConnect' || none === 'wait' ? null : none === 'browsers' ? (
        <WalletBrowsers />
      ) : none === 'inApp' && app ? (
        <div className={c.none}>
          <p className={c.noneLine}>
            {rich(t('account.inApp'), {
              open: (words) => (
                <a className={c.wcText} href={app} rel="noopener noreferrer">
                  {words}
                </a>
              ),
            })}
          </p>
        </div>
      ) : none === 'get' ? (
        <div className={c.none}>
          <p className={c.noneLine}>
            {WALLET}
            {w('connect.none')}
          </p>
          {GET.map((get) => (
            <a key={get.name} className={c.row} href={get.href} target="_blank" rel="noopener noreferrer">
              {get.icon ? <img className={c.icon} src={get.icon} alt="" width={32} height={32} /> : <span className={c.blank}>{WALLET}</span>}
              <span className={c.name}>{w('connect.get', { wallet: get.name })}</span>
              <span className={c.chev}>{OUT}</span>
            </a>
          ))}
        </div>
      ) : (
        wallets.map((wallet) => {
          const busy = connecting && picked === wallet.info.id;
          return (
            <button key={wallet.info.id} type="button" className={c.row} data-busy={busy ? '' : undefined} disabled={connecting} onClick={() => void pick(wallet.info.id)}>
              {wallet.info.icon ? <img className={c.icon} src={wallet.info.icon} alt="" width={32} height={32} /> : <span className={c.blank}>{WALLET}</span>}
              <span className={c.name} translate="no">
                {wallet.info.name}
                {wallet.info.note && <small className={c.note}>{wallet.info.note}</small>}
              </span>
              {busy ? <span className={c.spin} aria-hidden="true" /> : CHEVRON}
            </button>
          );
        })
      )}
      <WalletConnectChoice browserWallets={wallets.length} />
      {browsersRowOf(device, at) && <WalletBrowsers folded />}
      {wallets.length === 0 && none !== 'wait' && <TryDemo onPicked={onPicked} />}
      {connecting && (
        <p className={c.status} role="status">
          {t('panel.confirm')}
        </p>
      )}
      {error && !connecting && (
        <p className={c.problem} role="alert">
          <span>
            <WalletProblemText problem={error} />
          </span>
          {picked && wallets.some((wallet) => wallet.info.id === picked) && (
            <button type="button" className={c.again} onClick={() => void pick(picked)}>
              {w('common.tryAgain')}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** «Copy» beside the address: the whole address to the clipboard, a tick for a moment. */
function CopyAddress({ address }: { address: string }) {
  const w = useT('wallet');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(timer);
  }, [copied]);
  const label = copied ? w('common.copied') : w('account.copyAddress');
  return (
    <button
      type="button"
      className={c.copy}
      data-copied={copied ? '' : undefined}
      aria-label={label}
      title={label}
      onClick={() =>
        void navigator.clipboard
          ?.writeText(address)
          .then(() => setCopied(true))
          .catch(() => {})
      }
    >
      {copied ? (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
          <rect x="5.25" y="5.25" width="8" height="8" rx="1.75" />
          <path d="M10.75 5.25V4a1.25 1.25 0 0 0-1.25-1.25H4A1.25 1.25 0 0 0 2.75 4v5.5A1.25 1.25 0 0 0 4 10.75h1.25" />
        </svg>
      )}
    </button>
  );
}

/**
 * The connected account at a glance: the address with «Copy» and the network; its value on Hyperliquid — the perps and
 * the spot at its prices (`useAccountValue`) — as one big figure; Deposit and Withdraw side by side; the RXN key as one row with its state. What a HIP-3 venue holds of
 * its own folds under one line; then the ways out — trading off, Hyperliquid's page of the account, Telegram, Disconnect.
 */
export function AccountFacts({ onDone }: { onDone?: () => void }) {
  const t = useTradeT();
  const w = useT('wallet');
  const address = useWallet((st) => st.address);
  const wallet = useWallet((st) => st.wallet);
  const value = useAccountValue();
  const accounts = useTrading((st) => st.accounts);
  const busy = useTrading((st) => st.busy);
  const { ends, keyOn, now } = useAccess();
  // The ways in and out this account has: the build's, or a Solana wallet's own (`lib/deposits.ts`: SOL through Unit both ways).
  const depositWays = useDeposit((st) => st.ways);
  const withdrawWays = useWithdraw((st) => st.ways);
  if (!address || !wallet) return null;
  // The Telegram bot, when the build names it: alerts for this address, trades confirmed here.
  const telegram = telegramConnectUrl(process.env.NEXT_PUBLIC_RXN_BOT_URL, address);
  // A unified account's dexes share its spot balance: a dex shows only what it holds of its own.
  const dexes = Object.entries(accounts ?? {})
    .map(([dex, a]) => [dex, a.unified ? a.unified.own : a.accountValue] as const)
    .filter(([dex, own]) => dex !== '' && own > 0);
  const money = depositWays.length > 0 || withdrawWays.length > 0;
  return (
    <div className={c.account}>
      <div className={c.who}>
        <span className={c.walletDot} aria-hidden="true" />
        <span className={c.addr} translate="no">
          {shortAddress(address)}
        </span>
        <CopyAddress address={address} />
        <span className={c.net} data-net={HL.network}>
          {NETWORK_LABEL}
        </span>
      </div>
      <p className={c.value}>
        <b>{usd(value)}</b>
        <small>{t('account.value')}</small>
      </p>
      {/* The account's risk, behind its flag: the Risk card's chip and number, a tap from the card. */}
      {RISK && <RiskMark />}
      {money && (
        <div className={c.pair}>
          {depositWays.length > 0 && (
            <button
              type="button"
              className={c.main}
              onClick={() => {
                useDeposit.getState().show();
                onDone?.();
              }}
            >
              {t('panel.deposit')}
            </button>
          )}
          {/* The way out, beside the way in — where the build offers the bridge, or Unit for a Solana wallet's account. */}
          {withdrawWays.length > 0 && (
            <button
              type="button"
              className={c.second}
              onClick={() => {
                useWithdraw.getState().show();
                onDone?.();
              }}
            >
              {t('panel.withdraw')}
            </button>
          )}
        </div>
      )}
      <div className={c.key}>
        <span>{t('account.key')}</span>
        <span className={c.chip} data-on={keyOn ? '' : undefined}>
          {keyOn && ends !== null ? t('account.keyOn', { left: timeLeft(t, ends, now) }) : t('account.keyOff')}
        </span>
      </div>
      {dexes.length > 0 && (
        <details className={c.dexes}>
          <summary>
            {w('account.venues', { count: dexes.length })}
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4.5 6.5L8 10l3.5-3.5" />
            </svg>
          </summary>
          <dl className={c.dexRows}>
            {dexes.map(([dex, own]) => (
              <div key={dex}>
                <dt>{t('account.onDex', { dex })}</dt>
                <dd>{usd(own)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className={c.links}>
        {keyOn && (
          <button
            type="button"
            className={c.link}
            disabled={busy !== null}
            onClick={() => {
              void useTrading.getState().off(wallet.provider);
              onDone?.();
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M8 2.5v5" />
              <path d="M4.6 4.6a5 5 0 1 0 6.8 0" />
            </svg>
            {busy === 'off' ? t('account.turningOff') : t('account.turnOff')}
          </button>
        )}
        {SeekerExport && <SeekerExport className={c.link} />}
        {KeyRow && <KeyRow className={c.link} />}
        <a className={c.link} href={`${HL.app}/explorer/address/${address.toLowerCase()}`} target="_blank" rel="noopener noreferrer">
          {OUT}
          {t('account.openOnHyperliquid')}
        </a>
        {telegram && (
          <a className={c.link} href={telegram} target="_blank" rel="noopener noreferrer">
            {OUT}
            {t('account.telegram')}
          </a>
        )}
        <button
          type="button"
          className={c.link}
          data-out=""
          onClick={() => {
            useWallet.getState().disconnect();
            onDone?.();
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6.5 2.75H4A1.25 1.25 0 0 0 2.75 4v8A1.25 1.25 0 0 0 4 13.25h2.5M10 5l3 3-3 3M13 8H6.5" />
          </svg>
          {t('account.disconnect')}
        </button>
      </div>
    </div>
  );
}
