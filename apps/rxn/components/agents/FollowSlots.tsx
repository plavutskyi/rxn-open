'use client';

import type { SignedCopyable } from '@/engine/copyable';
import { useT } from '@/i18n/client';
import type { FollowRates } from '@/lib/follow/config';
import type { FollowSignInput } from '@/lib/follow/window';
import { FollowRunsDoor, FollowSignDoor } from '../trading/door';
import w from './follow.module.css';

/**
 * «Follow»'s trading parts through the one door to trading code: a build that does not trade, or names neither
 * `RXN_FOLLOW` nor the autopilot's `RXN_PILOT`, carries none of them — the window shows its numbers and says where a copy
 * runs instead of a button to sign.
 */
export function FollowSignSlot(props: { ready: boolean; name: string | null; copyable: SignedCopyable; rates: FollowRates; input: FollowSignInput }) {
  const t = useT('follow');
  return FollowSignDoor ? <FollowSignDoor {...props} /> : <p className={w.note}>{t('desktop')}</p>;
}

export function FollowRunsSlot() {
  return FollowRunsDoor ? <FollowRunsDoor /> : null;
}

/** On an agent's page: the person's own «Copyable» as that agent's runner — so the agent's list of leaders can fill. */
export function FollowLeaderSlot({ agent, name }: { agent: number; name: string }) {
  return FollowRunsDoor ? <FollowRunsDoor leaderOf={{ agent, name }} /> : null;
}
