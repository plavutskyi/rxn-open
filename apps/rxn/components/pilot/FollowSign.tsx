'use client';

import { useState } from 'react';
import type { SignedCopyable } from '@/engine/copyable';
import { draftFollow } from '@/engine/follow';
import { newRunId } from '@/engine/mandate';
import { useT } from '@/i18n/client';
import type { FollowRates } from '@/lib/follow/config';
import type { FollowSignInput } from '@/lib/follow/window';
import { FOLLOW, NETWORK, PILOT } from '@/lib/network';
import { useFollow } from '@/lib/pilot/follow-store';
import { signPilotMandate } from '@/lib/pilot/sign';
import { usePilot } from '@/lib/pilot/store';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import w from '../agents/follow.module.css';
import s from '../agents/agents.module.css';

const DAY = 86_400_000;

/**
 * The signature of «Follow», behind the trading door: the follower's mandate drafted for their account and the RXN
 * key that signs (`engine/follow.ts`, `draftFollow`), signed in their own wallet — EIP-712, no gas — then started by the
 * autopilot's copy executor (`lib/pilot/follow-store.ts`), which checks it all again. Only in the desktop app, where the
 * autopilot drives; elsewhere the button says where a copy runs.
 */
export default function FollowSign({ ready, name, copyable, rates, input }: { ready: boolean; name: string | null; copyable: SignedCopyable; rates: FollowRates; input: FollowSignInput }) {
  const t = useT('follow');
  const owner = useTrading((st) => st.owner);
  const agent = useTrading((st) => st.agent);
  const wallet = useWallet((st) => st.wallet);
  const driving = usePilot((st) => st.driving);
  const host = usePilot((st) => st.host);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const here = FOLLOW && PILOT && driving && host === 'desktop';
  const can = ready && here && Boolean(owner && agent && wallet) && !busy;

  const go = async () => {
    if (!can || !owner || !agent || !wallet) return;
    setBusy(true);
    setSaid(null);
    const now = Date.now();
    const { mandate, params } = draftFollow({
      account: owner,
      key: agent.address,
      network: NETWORK,
      chainId: 1,
      runId: newRunId(),
      now,
      keyValidUntil: agent.validUntil ?? now + 30 * DAY,
      leader: copyable.leader,
      agent: copyable.agent,
      budgetUsd: input.budgetUsd,
      maxLossUsd: input.maxLossUsd,
      maxLeverage: input.leverage,
      markets: input.markets,
      days: input.days,
      rateTenths: rates.rateTenths,
      authorBps: rates.authorBps,
    });
    const { chainId: _, ...draft } = mandate;
    const signed = await signPilotMandate(wallet.provider, owner, draft);
    if (!signed.ok) {
      setBusy(false);
      return setSaid(t('refused', { words: signed.reason }));
    }
    const started = await useFollow.getState().start({ name, params, mandate: signed.signed, copyable });
    setBusy(false);
    setSaid(started.ok ? t('started') : t('refused', { words: started.words }));
  };

  return (
    <div className={w.sign}>
      <button type="button" className={s.go} disabled={!can} onClick={() => void go()} data-testid="follow-sign">
        {busy ? t('signing') : t('sign')}
      </button>
      <p className={w.note} role="status">
        {said ?? (!owner || !agent ? t('connect') : !here ? t('desktop') : null)}
      </p>
    </div>
  );
}
