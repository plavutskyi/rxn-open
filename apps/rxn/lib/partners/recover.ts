import { getAddress, recoverMessageAddress } from 'viem';

/** The wallet that signed a message (EIP-191), or null — what `/api/partners` checks a claim, a join and a view with. Server only. */
export async function recoverSigner(message: string, signature: `0x${string}`): Promise<string | null> {
  try {
    return await recoverMessageAddress({ message, signature });
  } catch {
    return null;
  }
}

/** An address in EIP-55, as a sign-in message must carry it. */
export const checksum = (address: string): string => getAddress(address.toLowerCase());
