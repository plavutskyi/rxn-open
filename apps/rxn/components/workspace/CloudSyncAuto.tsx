'use client';

import { useEffect } from 'react';
import { PRO_DESK } from '@/lib/network';
import { useDeskCloud } from '@/lib/workspace/cloud-client';
import { useAccount } from '../account/useAccount';
import { useTerminalSigner } from '../cup/signer';

/**
 * Silent zero-pixel sync activator mounted across Screener, Terminal & Journal so any device
 * that already authorized RXN Cloud Sync (`POST /api/desk/key`) automatically keeps Day Plan (`★`),
 * Custom Strategies, Journal Strategy Tags, Screener Alerts, and Signal Levels synchronized
 * across Desktop ↔ Web ↔ Phone without opening `/desk`.
 */
export function CloudSyncAuto() {
  const account = useAccount();
  const termAddr = useTerminalSigner((st) => st.address);
  const address = termAddr ?? account.whose?.address ?? null;
  const initForAccount = useDeskCloud((st) => st.initForAccount);

  useEffect(() => {
    if (!PRO_DESK) return;
    initForAccount(address);
  }, [address, initForAccount]);

  return null;
}
