'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { askConnect } from '@/lib/connect';
import { useSignalLevels } from '@/lib/desklink/levels';
import { useMarket } from '@/lib/market/store';
import { TRADING } from '@/lib/network';
import { useAlerts } from '@/lib/pwa/notify';
import { walletHolds } from '@/lib/replay/mine';
import { bridgePushSignalLevels, useDeskCloud, type DeskSigner } from '@/lib/workspace/cloud-client';
import { useAccount } from '../account/useAccount';
import { useTerminalSigner } from '../cup/signer';
import { CloudGlyph } from './glyphs';
import { useUi } from './ui';
import s from './workspace.module.css';

async function resolveSigner(account: ReturnType<typeof useAccount>, address: string): Promise<DeskSigner | null> {
  const term = useTerminalSigner.getState();
  if (term.provider && term.address?.toLowerCase() === address.toLowerCase()) return term.provider;
  if (account.whose?.wallet) return account.whose.wallet.provider;
  for (const w of account.wallets) {
    if ((await walletHolds(w.provider, address)) === 'yes') return w.provider;
  }
  return null;
}

/**
 * The sync's cloud in the Desk header: an icon with a dot of its state, its words in the hint and for a screen reader.
 * It:
 * - Connects cross-device sync (Desktop ↔ Web ↔ Phone) with 1 wallet `personal_sign` signature (no login or API keys);
 * - Automatically syncs signal levels, global DOM presets & saved layouts;
 * - Mirrors Push-enabled signal levels into RXN's existing Web Push watch (`/api/push`).
 */
export function CloudSyncPill() {
  const t = useT('workspace');
  const account = useAccount();
  const termAddr = useTerminalSigner((st) => st.address);
  const address = termAddr ?? account.whose?.address ?? null;
  const status = useDeskCloud((st) => st.status);
  const initForAccount = useDeskCloud((st) => st.initForAccount);
  const connect = useDeskCloud((st) => st.connect);
  const syncNow = useDeskCloud((st) => st.syncNow);
  const levelsRev = useSignalLevels((st) => st.revision);
  const byCoin = useSignalLevels((st) => st.byCoin);
  const alertsOn = useAlerts((st) => st.on);

  useEffect(() => {
    initForAccount(address);
  }, [address, initForAccount]);

  useEffect(() => {
    if (!alertsOn) return;
    bridgePushSignalLevels((coin) => {
      const ctx = useMarket.getState().ctx[coin];
      const mid = ctx?.midPx ?? ctx?.markPx ?? null;
      return typeof mid === 'number' && Number.isFinite(mid) && mid > 0 ? mid : null;
    });
  }, [alertsOn, levelsRev, byCoin]);

  const onClick = async () => {
    if (status === 'asking') return;
    if (status === 'synced' || status === 'syncing') {
      await syncNow(true);
      return;
    }
    if (!address) {
      if (TRADING) askConnect();
      return;
    }
    /* The sync's key is signed by an EVM wallet: a Solana one would sign and then be turned away — it is told why first. */
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return useUi.getState().say(t('cloud.evmOnly'));
    const signer = await resolveSigner(account, address);
    if (!signer) {
      if (TRADING) askConnect();
      return;
    }
    await connect(address, signer);
  };

  const label =
    status === 'synced'
      ? t('cloud.synced')
      : status === 'syncing' || status === 'asking'
        ? t('cloud.syncing')
        : status === 'offline'
          ? t('cloud.local')
          : t('cloud.sync');

  const title =
    status === 'synced'
      ? t('cloud.syncedHint')
      : status === 'declined'
        ? t('cloud.declined')
        : status === 'offline'
          ? t('cloud.offlineHint')
          : status === 'error'
            ? t('cloud.error')
            : t('cloud.hint');

  return (
    <button
      type="button"
      className={`${s.cloudPill} ${status === 'synced' ? s.cloudOn : status === 'syncing' || status === 'asking' ? s.cloudBusy : ''}`}
      onClick={() => void onClick()}
      title={`${label} — ${title}`}
      aria-label={label}
      data-testid="desk-cloud-pill"
      data-state={status}
    >
      <CloudGlyph />
      <i aria-hidden="true" />
    </button>
  );
}
