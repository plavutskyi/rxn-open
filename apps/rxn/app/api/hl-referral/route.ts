import { hlReferralCodeOf } from '@/lib/hl-referral/flag';
import { fundNow, fundReadersOf } from '@/lib/hl-referral/fund';
import { fundRoute } from '@/lib/hl-referral/http';
import { HL } from '@/lib/network';

/**
 * The prize fund of RXN's Hyperliquid referral code in JSON — `lib/hl-referral/http.ts` answers. Off unless the
 * server says `RXN_HL_REFERRAL=on` with a code: then a 404, before anything is read.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const answer = () => fundRoute({ code: hlReferralCodeOf(process.env), fund: () => fundNow(fundReadersOf(process.env, HL.info)) });

export const GET = answer;
export const HEAD = answer;
