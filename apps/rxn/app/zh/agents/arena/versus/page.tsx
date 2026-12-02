// Written by scripts/locales.mjs from app/(site)/agents/arena/versus/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { VersusPage, versusMetadata } from '@/components/agents/VersusPage';

// rxn.gg/agents/arena/versus: drawn per request under the request's nonce (middleware.ts) — the week's board is
// read on the server for everyone (`lib/versus/board.ts`). Without RXN_VERSUS the address is the site's 404.
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const weekOf = (value: string | string[] | undefined) => (typeof value === 'string' ? value : undefined);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return versusMetadata('zh', weekOf((await searchParams).week));
}

export default async function Page({ searchParams }: Props) {
  return <VersusPage locale="zh" week={weekOf((await searchParams).week)} />;
}
