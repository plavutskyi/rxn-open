/**
 * The few functions of viem the trading stage uses, in one place: the server loads this module only when trading is on
 * (`signer.ts`, `mandate.ts`, `../connect.ts`), so a read-only server never touches viem — and the package's bundle carries only
 * these functions of it, not the whole library.
 */

export { recoverTypedDataAddress } from 'viem';
export { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
