// Written by scripts/locales.mjs from app/(site)/agents/arena/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { ArenaPage, arenaMetadata } from '@/components/agents/ArenaPage';

// rxn.gg/agents/arena: drawn per request under the request's nonce (middleware.ts) — the season's board is read
// on the server for everyone (`lib/agents/arena-read.ts`). Without RXN_ARENA the address is any agent's, as on main.
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return arenaMetadata('vi');
}

export default function Page() {
  return <ArenaPage locale="vi" />;
}
