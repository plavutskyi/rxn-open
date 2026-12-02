/**
 * The `fixtures` mode of `RXN_HL_REFERRAL` (`flag.ts`): a recorded `referral` answer of a made-up code owner, in the shape
 * Hyperliquid's mainnet answers it (field for field as read on mainnet; every address made up, the figures an
 * illustration), served in place of Hyperliquid's `/info` — so the prize fund can be seen on a machine of one's own.
 * Never on a deployment (`hlReferralModeOf`).
 *
 * Pure. Relative imports only.
 */

import { FIXTURE_CODE } from './flag.ts';

export const FIXTURE_OWNER_ANSWER = {
  referredBy: null,
  cumVlm: '12650.5',
  unclaimedRewards: '21.700833',
  claimedRewards: '0.0',
  builderRewards: '0.006203',
  referrerState: {
    stage: 'ready',
    data: {
      code: FIXTURE_CODE,
      nReferrals: 3,
      referralStates: [
        { cumVlm: '80761.38', cumRewardedFeesSinceReferred: '820.68222', cumFeesRewardedToReferrer: '5.062185', timeJoined: 1785238709112, user: '0x1111111111111111111111111111111111111111' },
        { cumVlm: '239794.54', cumRewardedFeesSinceReferred: '991.649648', cumFeesRewardedToReferrer: '16.507441', timeJoined: 1791163731852, user: '0x2222222222222222222222222222222222222222' },
        { cumVlm: '1250.0', cumRewardedFeesSinceReferred: '1.302083', cumFeesRewardedToReferrer: '0.125004', timeJoined: 1793333603650, user: '0x3333333333333333333333333333333333333333' },
      ],
    },
  },
  rewardHistory: [],
} as const;

/**
 * A `fetch` that answers the fund's one read with the recorded answer, under the code the machine's flag carries (the
 * made-up `RXNDEMO`, or the code set beside `fixtures`): the fund reads only its own code's answer.
 */
export const fixtureFetchOf =
  (code: string) =>
  async (): Promise<Response> =>
    new Response(JSON.stringify({ ...FIXTURE_OWNER_ANSWER, referrerState: { ...FIXTURE_OWNER_ANSWER.referrerState, data: { ...FIXTURE_OWNER_ANSWER.referrerState.data, code } } }), { status: 200, headers: { 'content-type': 'application/json' } });
