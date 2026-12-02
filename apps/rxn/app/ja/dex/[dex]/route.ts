// Written by scripts/locales.mjs from app/dex/[dex]/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { depsOf, serveDex } from '@/lib/dex/serve';

// A HIP-3 venue's page is written whole by the server and cached on the CDN with its own policy (lib/dex/serve.ts).
export const dynamic = 'force-dynamic';

/** rxn.gg/dex/<name>: `xyz`, `flx`; `XYZ` leads there; a venue with no market that trades — or `RXN_DEX` off — is 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ dex: string }> }) {
  const raw = (await params).dex;
  let dex = raw;
  try {
    dex = decodeURIComponent(raw);
  } catch {
    // Not an address of a venue: serveDex answers 404.
  }
  return serveDex(dex, depsOf(), 'ja');
}
