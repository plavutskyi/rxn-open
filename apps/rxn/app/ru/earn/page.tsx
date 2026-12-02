// Written by scripts/locales.mjs from app/(site)/earn/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EarnPage, earnMetadata } from '@/components/earn/EarnPage';
import { earnOn } from '@/lib/earn/switch';

// rxn.gg/earn: drawn per request under the request's nonce (middleware.ts) — the switch is read on the server
// and the pools' figures are kept a few minutes (lib/earn/cached.ts); the person's own tiles are read by the browser.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return earnMetadata('ru');
}

/** The pools a person puts money into, behind their own switch (`RXN_EARN`): off — the site's 404. */
export default function Page() {
  if (!earnOn(process.env)) notFound();
  return <EarnPage locale="ru" />;
}
