// Written by scripts/locales.mjs from app/(site)/cup/[code]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CupPoolPage } from '@/components/cup-pool/CupPool';
import { cupPoolOn } from '@/lib/cup-pool/flag';
import { cupPoolMetadata, cupPoolPage } from '@/lib/cup-pool/page';

// rxn.gg/cup/<code>: a community's own RXN Cup — the traders its partner's code brought, its own pool from the
// fees RXN earned on their fills. While RXN_CUP_POOL is off, or the code is not a community's cup, the site's 404.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return cupPoolOn(process.env) ? cupPoolMetadata('es', code.toLowerCase()) : {};
}

export default async function Page({ params }: Props) {
  const { code } = await params;
  if (!cupPoolOn(process.env)) notFound();
  const pool = await cupPoolPage(code.toLowerCase());
  if (!pool) notFound();
  return <CupPoolPage {...pool} locale="es" />;
}
