/**
 * Hyperliquid's own withdrawal to Arbitrum from the page: what the account can send out, read from Hyperliquid,
 * and the `withdraw3` the person's wallet signs. What can go out, the fee and the action are the engine's
 * (`engine/withdraw.ts`); here only the reads and the one send.
 *
 * The wallet signs as itself, and its signature is proven the account's own before anything is sent
 * (`signWalletAction`): Hyperliquid moves the money of whoever signed. The money goes to that same address on Arbitrum.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { readDefaultOutcome } from '../../engine/market.ts';
import { withdrawAction, withdrawFunds, type WithdrawFunds } from '../../engine/withdraw.ts';
import { HL } from '../network.ts';
import { readAccountAt, readSpot, USDC_TOKEN } from '../trading/account.ts';
import { nextNonce, signWalletAction, walletChainId, walletRefusal, type Outcome } from '../trading/approvals.ts';
import { postExchange, VenueSilentError } from '../trading/venue.ts';
import type { Eip1193 } from '../wallet/providers.ts';

/** What the account can send out now: its perps (standard) or its spot USDC (unified); null when Hyperliquid did not answer. */
export async function readWithdrawFunds(owner: string, unified: boolean): Promise<WithdrawFunds | null> {
  try {
    if (unified) {
      const spot = await readSpot(owner);
      const usdc = spot.balances.get(USDC_TOKEN);
      return withdrawFunds({ unified, perps: null, spotUsdc: usdc ? { total: usdc.total, hold: usdc.hold } : { total: 0, hold: 0 } });
    }
    const { account } = await readAccountAt(owner, '');
    return withdrawFunds({ unified, perps: account, spotUsdc: null });
  } catch {
    return null;
  }
}

/** `cents` of USDC from the account to the same address on Arbitrum: the wallet signs, Hyperliquid answers. */
export async function sendWithdraw(input: Readonly<{ provider: Eip1193; owner: string; cents: number }>): Promise<Outcome> {
  const owner = input.owner.toLowerCase();
  let action: ReturnType<typeof withdrawAction>;
  let signature: Awaited<ReturnType<typeof signWalletAction>>;
  try {
    action = withdrawAction({ destination: owner, cents: input.cents, signatureChainId: await walletChainId(input.provider), time: nextNonce(), chain: HL.chain });
    signature = await signWalletAction(input.provider, owner, 'withdraw', action);
  } catch (error) {
    return { ok: false, reason: walletRefusal(error) };
  }
  try {
    const answer = readDefaultOutcome(await postExchange({ action, nonce: action.time, signature }));
    return answer.ok ? { ok: true, value: undefined } : { ok: false, reason: 'REFUSED', detail: answer.detail };
  } catch (error) {
    if (error instanceof VenueSilentError) return { ok: false, reason: 'SILENT' };
    throw error;
  }
}
